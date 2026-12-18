/**
 * Filesystem-backed SourceResolver for console subsystem and CLI export.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, isAbsolute } from 'node:path'
import { isInsideRoot } from '../path-guard.js'
import { extractHeadings, levenshteinDistance } from '../sourceRef.js'
import type { SourceResolver } from '../index.js'
import type { SourceLocator } from './citations.js'
import type { SourceMove } from '../changelog/fold.js'

/** Options of a disk-backed resolver. */
export interface FsSourceResolverOptions {
  /**
   * The recorded `move_source` changes (move-source-relink), in canonical order.
   * A citation whose path is no longer where it says resolves through this chain:
   * the register, not a rewritten citation, is what makes the old path readable.
   */
  moves?: readonly SourceMove[]
}

/**
 * Walks the recorded moves forward: the first move a path matches renames it and a
 * later move of the new path keeps going. An unmoved path answers `undefined`.
 */
export function resolveRecordedSourceMove(
  path: string,
  moves: readonly SourceMove[],
): string | undefined {
  let current = path
  let moved = false
  for (const move of moves) {
    if (current !== move.from) continue
    current = move.to
    moved = true
  }
  return moved ? current : undefined
}

/** The directories a path is looked up under: the referring document's `sources/` ancestors, then the root. */
function candidateDirsOf(rootDir: string, referringPath: string | undefined): string[] {
  const rootResolved = resolve(rootDir)
  const candidateDirs: string[] = []

  if (referringPath) {
    const absReferring = isAbsolute(referringPath) ? referringPath : resolve(rootDir, referringPath)
    let cur = dirname(absReferring)
    while (true) {
      const sourcesDir = join(cur, 'sources')
      if (existsSync(sourcesDir)) {
        candidateDirs.push(cur)
      }
      if (cur === rootResolved || dirname(cur) === cur) {
        break
      }
      if (!isInsideRoot(rootResolved, cur)) {
        break
      }
      cur = dirname(cur)
    }
  }

  if (!candidateDirs.includes(rootResolved)) {
    candidateDirs.push(rootResolved)
  }
  return candidateDirs
}

/**
 * Creates a disk-backed SourceResolver that resolves sources relative to the referring
 * document by walking ancestor directories up to rootDir looking for sources/ directories,
 * with strict containment guards preventing path traversal, and reports parent directory
 * existence and fuzzy suggestions on failure.
 *
 * A path with a recorded `move_source` resolves at its current location first: the change
 * log is the authority, so a citation that still spells the previous path keeps resolving
 * after the file moved. A registered move whose destination is not on disk yet falls back
 * to the path as written, so recording a move before the file travels is not a dangling
 * citation.
 */
export function createFsSourceResolver(
  rootDir: string,
  options: FsSourceResolverOptions = {},
): SourceResolver {
  const rootResolved = resolve(rootDir)
  const moves = options.moves ?? []

  /** The content of `refPath` under any candidate directory, first hit wins. */
  const readUnder = (
    candidateDirs: string[],
    refPath: string,
  ): { found: true; content: string } | { found: false } => {
    for (const dir of candidateDirs) {
      const abs = resolve(dir, refPath)
      if (!isInsideRoot(dir, abs)) continue
      if (!existsSync(abs)) continue
      try {
        return { found: true, content: readFileSync(abs, 'utf-8') }
      } catch {
        return { found: false }
      }
    }
    return { found: false }
  }

  return (refPath, referringPath) => {
    const candidateDirs = candidateDirsOf(rootDir, referringPath)

    // The recorded move wins when its destination is readable: the register says where
    // the file is now, whatever path the citation still spells.
    const movedTo = moves.length > 0 ? resolveRecordedSourceMove(refPath, moves) : undefined
    if (movedTo !== undefined) {
      const moved = readUnder(candidateDirs, movedTo)
      if (moved.found) {
        return {
          exists: true,
          movedTo,
          headings: extractHeadings(moved.content).map((h) => h.slug),
          content: moved.content,
        }
      }
    }

    const hit = readUnder(candidateDirs, refPath)
    if (hit.found) {
      return {
        exists: true,
        headings: extractHeadings(hit.content).map((h) => h.slug),
        content: hit.content,
      }
    }

    const primaryDir = candidateDirs[0] ?? rootResolved
    const targetAbs = resolve(primaryDir, refPath)
    const targetParent = dirname(targetAbs)
    const parentExists = existsSync(targetParent)

    if (!parentExists) {
      return { exists: false, parentExists: false }
    }

    let suggestions: string[] | undefined
    try {
      const entries = readdirSync(targetParent, { withFileTypes: true })
      const targetBase = basename(refPath)
      const targetStem = targetBase.replace(/\.[^.]+$/, '')
      const files = entries.filter((e) => e.isFile()).map((e) => e.name)
      const maxAllowed = Math.max(1, Math.min(3, Math.floor(targetStem.length / 3)))
      const scored = files
        .map((name) => {
          const candStem = name.replace(/\.[^.]+$/, '')
          return { name, dist: levenshteinDistance(targetStem, candStem) }
        })
        .filter((item) => item.dist > 0 && item.dist <= maxAllowed)
        .sort((a, b) => a.dist - b.dist)
      if (scored.length > 0) {
        suggestions = scored.map((s) => s.name)
      }
    } catch {
      // directory read error
    }

    return {
      exists: false,
      parentExists: true,
      suggestions,
    }
  }
}

/**
 * Creates a disk-backed SourceLocator: where a cited path is, never what is in it.
 * It shares the resolver's lookup order and its recorded `move_source` chain but only
 * asks `existsSync`, so a citation of any size costs a stat, not a read.
 */
export function createFsSourceLocator(
  rootDir: string,
  options: FsSourceResolverOptions = {},
): SourceLocator {
  const moves = options.moves ?? []
  const present = (dirs: string[], path: string): boolean =>
    dirs.some((dir) => {
      const abs = resolve(dir, path)
      return isInsideRoot(dir, abs) && existsSync(abs)
    })

  return (refPath, referringPath) => {
    const dirs = candidateDirsOf(rootDir, referringPath)
    const movedTo = moves.length > 0 ? resolveRecordedSourceMove(refPath, moves) : undefined
    if (movedTo !== undefined && present(dirs, movedTo)) return { exists: true, movedTo }
    return { exists: present(dirs, refPath) }
  }
}
