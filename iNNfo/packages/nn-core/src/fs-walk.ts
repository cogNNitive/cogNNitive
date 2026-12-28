/**
 * The one directory walk behind model discovery. Each discovery site declares its own
 * {@link DirSkipPolicy}; the differences between them are pinned by
 * `tests/discovery-skip-policy.test.ts`. Node only.
 */
import type { Dirent } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { isDomainRoot } from './scope/root.js'

/** Which directories a walk does not enter. The walked root itself is always read. */
export interface DirSkipPolicy {
  /** Directory names skipped at any depth. */
  names: readonly string[]
  /** Compare `names` with the lower-cased directory name (write `names` in lower case). */
  ignoreCase?: boolean
  /** Skip every dot-prefixed directory. */
  hidden?: boolean
  /** Lower-case names skipped, in any casing, only as direct children of the walked root. */
  rootNames?: readonly string[]
  /** Skip a nested domaiNN: it is its own root. */
  nestedDomains?: boolean
}

/**
 * Every regular file under `rootDir`, depth first in listing order (symlinks are not
 * followed). A directory that cannot be read contributes nothing; `onReadError` hears of it.
 */
export async function walkFiles(
  rootDir: string,
  policy: DirSkipPolicy,
  onReadError?: (dir: string, err: unknown) => void,
): Promise<string[]> {
  const names = new Set(policy.names)
  const rootNames = new Set(policy.rootNames)
  const files: string[] = []

  const skips = (name: string, path: string, atRoot: boolean): boolean =>
    (policy.hidden === true && name.startsWith('.')) ||
    names.has(policy.ignoreCase ? name.toLowerCase() : name) ||
    (atRoot && rootNames.has(name.toLowerCase())) ||
    (policy.nestedDomains === true && isDomainRoot(path))

  async function walk(dir: string, atRoot: boolean): Promise<void> {
    let entries: Dirent[]
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch (err) {
      onReadError?.(dir, err)
      return
    }
    for (const entry of entries) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!skips(entry.name, path, atRoot)) await walk(path, false)
      } else if (entry.isFile()) {
        files.push(path)
      }
    }
  }

  await walk(rootDir, true)
  return files
}
