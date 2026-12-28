/** Phase 2: atomic persistence of the touched models. */
import { rm, rmdir, stat, rename, readdir } from 'node:fs/promises'
import { basename, dirname, join, relative } from 'node:path'
import { serializeKnowledge, displayStem } from '../../../index.js'
import { isInsideRoot } from '../path-guard.js'
import {
  createPersistenceJournal,
  persistAtomic,
  writeAndSync,
} from '../apply-change-persistence.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** Relocates, writes and removes model files, rolling back on failure. */
export async function persistModels(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const {
    rootDir,
    rejectPhase1,
    sourceMovePlans,
    movePlans,
    loadedModels,
    modelsTransitionMap,
    removalLeftovers,
  } = ctx

  // Phase 2: Atomic Persistence (touched models ONLY). No snapshot is written.
  // A created model must still be absent: re-check inside the lock, before any write.
  for (const [, entry] of loadedModels) {
    if (!entry.created) continue
    if (
      await stat(entry.filePath).then(
        () => true,
        () => false,
      )
    ) {
      return rejectPhase1(
        'MODEL_EXISTS',
        entry.modelSlug,
        `model "${entry.modelSlug}" appeared while the changeset was being applied`,
      )
    }
  }

  // Durable writes and the rollback that undoes them live in apply-change-persistence.ts.
  const journal = createPersistenceJournal(loadedModels)
  ctx.journal = journal
  // Pre-record original content of existing mutated models for full cross-model rollback (#188)
  await journal.backupOriginals()

  try {
    // Relocate every moved model first: the folder rename carries descendants and
    // assets, and a slug change also renames the file stem (design A10).
    for (const plan of movePlans.values()) {
      const entry = loadedModels.get(plan.fromId.toLowerCase())
      if (!entry || entry.filePath === plan.toPath) continue
      const oldPath = entry.filePath
      const oldDir = dirname(oldPath)
      const newDir = dirname(plan.toPath)
      if (oldDir !== newDir) {
        await journal.ensureDirectory(dirname(newDir))
        await rename(oldDir, newDir)
      }
      const relocated = oldDir === newDir ? oldPath : join(newDir, basename(oldPath))
      if (relocated !== plan.toPath) await rename(relocated, plan.toPath)
      journal.recordMove({ fromPath: oldPath, toPath: plan.toPath })
      entry.filePath = plan.toPath
      entry.movedFrom = oldPath
    }

    // A recorded source move relocates its file here, after every model move and
    // before any model write: the register and the filesystem travel together.
    for (const plan of sourceMovePlans.values()) {
      await journal.ensureDirectory(dirname(plan.toPath))
      await rename(plan.fromPath, plan.toPath)
      journal.recordSourceMove({ fromPath: plan.fromPath, toPath: plan.toPath })
    }

    for (const [, entry] of loadedModels) {
      if (!entry.mutated) continue

      modelsTransitionMap[entry.movedTo ?? entry.modelSlug] = entry.created
        ? { result_version: entry.nextVersion }
        : { base_version: entry.baseVersion, result_version: entry.nextVersion }

      const modelFile = entry.filePath
      const modelStem = displayStem(basename(modelFile))
      const stagingPath = join(dirname(modelFile), `${modelStem}.tmp`)

      // An instance model may live in folders that do not exist yet (design A9).
      await journal.ensureDirectory(dirname(modelFile))
      const serialized = serializeKnowledge(entry.model)
      await writeAndSync(stagingPath, serialized)
      await persistAtomic(stagingPath, modelFile)
      journal.markPersisted(modelFile)
      // A moved model was backed up under its OLD path: once the move is reversed
      // the rollback restores the original content there.
      if (entry.movedFrom) journal.markPersisted(entry.movedFrom)
    }

    // Removals last: a removed file is deleted inside the same atomic step, and
    // marked as persisted so the rollback restores it from the backup. A folder
    // the removal emptied is pruned upward, stopping at the first folder that is
    // not empty and never removing the canonical kNNowledge/ or the domaiNN root.
    for (const [, entry] of loadedModels) {
      if (!entry.removed) continue
      await rm(entry.filePath, { force: true })
      journal.markPersisted(entry.filePath)
      const knowledgeRoot = join(rootDir, 'kNNowledge')
      let dir = dirname(entry.filePath)
      const ownFolder = dir
      while (dir !== rootDir && dir !== knowledgeRoot && isInsideRoot(rootDir, dir)) {
        const left = await readdir(dir).catch(() => null)
        if (left && left.length > 0 && dir === ownFolder) {
          // Never deleted here (a render, an asset may be the user's), but never silent.
          const rel = relative(rootDir, dir).replace(/\\/g, '/')
          removalLeftovers.push({
            path: entry.modelSlug,
            message: `remove_model left ${left.length} file(s) in ${rel}/: ${left.slice(0, 10).join(', ')}${left.length > 10 ? ', ...' : ''}; the folder is kept, delete them if they are not needed`,
          })
        }
        if (!left || left.length > 0) break
        if (
          !(await rmdir(dir).then(
            () => true,
            () => false,
          ))
        )
          break
        dir = dirname(dir)
      }
    }
  } catch (err) {
    await journal.rollback()
    throw err
  }
}
