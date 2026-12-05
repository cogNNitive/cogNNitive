import { readFile, rm, rmdir, mkdir, stat, rename, open } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { displayStem } from '@cognnitive/nn-core'

/**
 * Phase 2 of `apply_change`: durable writes and the rollback that undoes them.
 *
 * Everything that touches the filesystem in a way a failure must reverse lives here:
 * the fsynced staging write, the atomic install, the folder bookkeeping, the record
 * of relocations, and the cross-model rollback (#188). `apply-change.ts` decides WHAT
 * to write; this module owns HOW it is written and how a failed run is put back.
 */

/**
 * Writes data to a temporary file and fsyncs it to disk before returning,
 * ensuring all bytes and metadata are flushed before rename (#188).
 */
export async function writeAndSync(filePath: string, data: string): Promise<void> {
  const handle = await open(filePath, 'w')
  try {
    await handle.writeFile(data, 'utf-8')
    await handle.sync()
  } finally {
    await handle.close()
  }
}

/**
 * Replaces `livePath` with the already-written `stagingPath` by an atomic rename.
 * The live file is never removed, moved or copied first, so at every instant (and
 * after a crash) the live path holds a complete model — the old one or the new one.
 * On Windows, handles transient EPERM/EBUSY locks with backoff retries (#188).
 * If the rename fails, the staging file is removed and the live file is untouched.
 */
export async function persistAtomic(stagingPath: string, livePath: string): Promise<void> {
  const MAX_RETRIES = 5
  let attempt = 0
  while (true) {
    try {
      await rename(stagingPath, livePath)
      return
    } catch (err: any) {
      const isLockError = err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES'
      if (isLockError && attempt < MAX_RETRIES) {
        attempt++
        await new Promise((r) => setTimeout(r, attempt * 25))
        continue
      }
      await rm(stagingPath, { force: true }).catch(() => {})
      throw err
    }
  }
}

/** The part of a loaded model the journal reads. The live entry is read at rollback time. */
export interface JournalEntry {
  filePath: string
  mutated: boolean
  created: boolean
  removed?: boolean
  /** `move_model`: the file path this entry had before the move. */
  movedFrom?: string
  /** `move_model`: where the file will live once Phase 2 relocates it. */
  plannedPath?: string
}

export interface PerformedMove {
  fromPath: string
  toPath: string
}

/** What a run did to the filesystem, and how to reverse it. */
export interface PersistenceJournal {
  /**
   * Pre-records the original content of every existing model the run will rewrite or
   * remove. Refuses (throws) before the first write when a backup cannot be read.
   */
  backupOriginals(): Promise<void>
  /** `mkdir -p`, remembering exactly the folders this run created. */
  ensureDirectory(dir: string): Promise<void>
  /** A model folder/file relocation the run performed, in order. */
  recordMove(move: PerformedMove): void
  /** A source file the run relocated (`move_source`). */
  recordSourceMove(move: PerformedMove): void
  /** A file whose live content the run replaced or deleted: rollback restores it from the backup. */
  markPersisted(filePath: string): void
  /**
   * Puts the workspace back: reverses relocations, deletes created models, restores
   * modified ones, drops staging files, and prunes folders this run created.
   */
  rollback(): Promise<void>
}

export function createPersistenceJournal(
  loadedModels: ReadonlyMap<string, JournalEntry>,
): PersistenceJournal {
  const originalModelsBackup = new Map<string, string>()
  const persistedFiles = new Set<string>()
  /** Folders this run created, deepest last: a failed persist removes exactly these. */
  const createdDirectories: string[] = []
  /** Moves this run performed, in order: rollback reverses them. */
  const performedMoves: PerformedMove[] = []
  /** Source files this run relocated (`move_source`): rollback renames each one back. */
  const performedSourceMoves: PerformedMove[] = []

  const ensureDirectory = async (dir: string): Promise<void> => {
    const missing: string[] = []
    let current = dir
    for (;;) {
      const present = await stat(current).then(
        (s) => s.isDirectory(),
        () => false,
      )
      if (present) break
      missing.push(current)
      const parent = dirname(current)
      if (parent === current) break
      current = parent
    }
    for (const path of missing.reverse()) {
      await mkdir(path)
      createdDirectories.push(path)
    }
  }

  const backupOriginals = async (): Promise<void> => {
    for (const [, entry] of loadedModels) {
      if ((entry.mutated || entry.removed) && !entry.created) {
        try {
          const content = await readFile(entry.filePath, 'utf-8')
          originalModelsBackup.set(entry.filePath, content)
        } catch (err) {
          // Not on disk: nothing to restore. Any other failure (a file locked on
          // Windows, a permission error) would leave the rollback with no backup, so
          // refuse before the first write instead of persisting without one.
          if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') continue
          throw new Error(
            `[apply-change] cannot read the rollback backup of "${entry.filePath}" (${err}); nothing was written`,
          )
        }
      }
    }
  }

  // A failure while persisting must rollback all touched models (created AND modified),
  // guaranteeing cross-model atomicity and leaving no orphan staging files (#188).
  const rollback = async (): Promise<void> => {
    // 0. Reverse every folder/file relocation first, so the original content can be
    // installed at the original path (the moved id resolves again).
    for (const move of [...performedMoves].reverse()) {
      const oldDir = dirname(move.fromPath)
      const newDir = dirname(move.toPath)
      try {
        if (oldDir !== newDir) await rename(newDir, oldDir)
        const movedFile = oldDir === newDir ? move.toPath : join(oldDir, basename(move.toPath))
        if (movedFile !== move.fromPath) await rename(movedFile, move.fromPath)
      } catch (rollbackErr) {
        console.warn(
          `[apply-change] Failed to reverse the move of "${move.fromPath}": ${rollbackErr}`,
        )
      }
    }
    // 0b. Reverse every source relocation. A single file moves, so the reversal is
    // the rename back; the folders this run created are pruned in step 4.
    for (const move of [...performedSourceMoves].reverse()) {
      try {
        await rename(move.toPath, move.fromPath)
      } catch (rollbackErr) {
        console.warn(
          `[apply-change] Failed to reverse the source move of "${move.fromPath}": ${rollbackErr}`,
        )
      }
    }
    // 1. Rollback created models (delete them and their staging files)
    for (const [, entry] of loadedModels) {
      if (!entry.created) continue
      const stem = displayStem(basename(entry.filePath))
      await rm(entry.filePath, { force: true }).catch(() => {})
      await rm(join(dirname(entry.filePath), `${stem}.tmp`), { force: true }).catch(() => {})
    }
    // 2. Rollback modified models that were already written to disk
    for (const [filePath, originalText] of originalModelsBackup) {
      if (!persistedFiles.has(filePath)) continue
      try {
        const stem = displayStem(basename(filePath))
        const stagingPath = join(dirname(filePath), `${stem}.rollback.tmp`)
        await writeAndSync(stagingPath, originalText)
        await persistAtomic(stagingPath, filePath)
      } catch (rollbackErr) {
        console.warn(`[apply-change] Failed to rollback model "${filePath}": ${rollbackErr}`)
      }
    }
    // 3. Clean up any remaining .tmp or .rollback.tmp files. A moved entry has
    // staged under the new path; both are cleaned so nothing survives.
    for (const [, entry] of loadedModels) {
      for (const filePath of [entry.filePath, entry.movedFrom, entry.plannedPath]) {
        if (!filePath) continue
        const stem = displayStem(basename(filePath))
        await rm(join(dirname(filePath), `${stem}.tmp`), { force: true }).catch(() => {})
        await rm(join(dirname(filePath), `${stem}.rollback.tmp`), { force: true }).catch(() => {})
      }
    }
    // 4. Remove the folders this run created, deepest first, and only when the
    // rollback left them empty: a folder that already held files stays.
    for (const path of [...createdDirectories].sort((a, b) => b.length - a.length)) {
      await rmdir(path).catch(() => {})
    }
  }

  return {
    backupOriginals,
    ensureDirectory,
    recordMove: (move) => void performedMoves.push(move),
    recordSourceMove: (move) => void performedSourceMoves.push(move),
    markPersisted: (filePath) => void persistedFiles.add(filePath),
    rollback,
  }
}
