/**
 * The bluepriNNt lock, `.blueprint-lock.json`, read and written by the engine.
 *
 * The lock lives in a blueprints directory (`<domain>/specs/bluepriNNts/` for a domaiNN,
 * `~/.agents/bluepriNNts/` for the global store) and records, per installed unit, where it
 * came from and a digest of every file it carries. A unit with an entry is INSTALLED (a
 * copy of a published unit); a folder with no entry is OWNED (authored in place).
 *
 * KEEP IN STEP with `scripts/lib/blueprint-provenance.js`: the skills-manager writes the
 * same file through that module, and both runtimes read what the other wrote. The shape,
 * key order, serialization (two-space JSON, no trailing newline) and digest algorithm
 * here are byte-for-byte those of the JS module, pinned by
 * `tests/blueprint-lock-parity.test.ts`. Neither runtime can import the other today
 * (the scripts may not depend on the regenerated nn-core bundle), so the two copies stay
 * until one of them can consume the other.
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { isExcludedPackageMember } from './resolver-node.js'

export const LOCK_FILE = '.blueprint-lock.json'
export const LOCK_FORMAT_VERSION = 1
const MANIFEST_FILE = 'blueprint.json'
const MANIFEST_FIELDS = ['name', 'version', 'format_version', 'distribution_url']

export interface LockEntry {
  version: string | null
  tag: string | null
  commit: string | null
  distribution_url: string | null
  digests: Record<string, string>
  source?: string | null
  archive_digest?: string | null
}

export interface LockRead {
  ok: boolean
  reason: string | null
  blueprints: Record<string, LockEntry>
}

export function lockFilePath(blueprintsDir: string): string {
  return join(blueprintsDir, LOCK_FILE)
}

/**
 * A missing file is an empty lock. An unreadable one is NOT: it is reported, so a caller
 * never mistakes "I could not read what is installed" for "nothing is installed".
 */
export function readLock(blueprintsDir: string): LockRead {
  const file = lockFilePath(blueprintsDir)
  if (!existsSync(file)) return { ok: true, reason: null, blueprints: {} }
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(file, 'utf-8'))
  } catch (err) {
    return { ok: false, reason: `${file}: ${(err as Error).message}`, blueprints: {} }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: `${file}: not a JSON object`, blueprints: {} }
  }
  const blueprints = (parsed as { blueprints?: unknown }).blueprints
  if (blueprints !== undefined && (typeof blueprints !== 'object' || Array.isArray(blueprints))) {
    return { ok: false, reason: `${file}: "blueprints" is not an object`, blueprints: {} }
  }
  return {
    ok: true,
    reason: null,
    blueprints: (blueprints as Record<string, LockEntry> | null | undefined) || {},
  }
}

/** Same bytes as `saveJsonAtomic` in `scripts/lib/atomic-fs.js`: sibling temp file, rename. */
export function writeLock(
  blueprintsDir: string,
  lock: { blueprints?: Record<string, LockEntry> },
): void {
  const file = lockFilePath(blueprintsDir)
  const dir = dirname(file)
  mkdirSync(dir, { recursive: true })
  const tmp = join(
    dir,
    `.${basename(file)}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  )
  const data = { format_version: LOCK_FORMAT_VERSION, blueprints: lock.blueprints || {} }
  try {
    writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8')
    renameSync(tmp, file)
  } catch (err) {
    try {
      if (existsSync(tmp)) unlinkSync(tmp)
    } catch {
      /* the original error is the one worth reporting */
    }
    throw err
  }
}

/**
 * Records one installed unit. `commit` is a 40-hex sha or null, never a tag; `source` and
 * `archive_digest` are present only when known, so a record keeps the JS module's shape.
 */
export function recordProvenance(
  blueprintsDir: string,
  name: string,
  entry: {
    version?: string | null
    tag?: string | null
    commit?: string | null
    distribution_url?: string | null
    digests?: Record<string, string>
    source?: string | null
    archive_digest?: string | null
  },
): LockEntry {
  const lock = readLock(blueprintsDir)
  if (!lock.ok) throw new Error(`cannot record ${name}: ${lock.reason}`)
  const commit =
    typeof entry.commit === 'string' && /^[0-9a-f]{40}$/i.test(entry.commit)
      ? entry.commit.toLowerCase()
      : null
  const record: LockEntry = {
    version: entry.version || null,
    tag: entry.tag || null,
    commit,
    distribution_url: entry.distribution_url || null,
    digests: entry.digests || {},
  }
  if (entry.source) record.source = entry.source
  if (entry.archive_digest) record.archive_digest = String(entry.archive_digest).toLowerCase()
  lock.blueprints[name] = record
  writeLock(blueprintsDir, lock)
  return record
}

export function readProvenance(
  blueprintsDir: string,
  name: string,
): { ok: boolean; reason: string | null; entry: LockEntry | null } {
  const lock = readLock(blueprintsDir)
  if (!lock.ok) return { ok: false, reason: lock.reason, entry: null }
  const entry = lock.blueprints[name]
  if (!entry || typeof entry !== 'object') return { ok: true, reason: null, entry: null }
  return { ok: true, reason: null, entry }
}

/**
 * SHA-256 of every file below a directory, keyed by POSIX relative path. Symlinks are
 * hashed by their target so a link cannot hide a change.
 *
 * A package member an installed copy never carries (a `samples/` folder, issue #52) is
 * not digested: the lock describes what hydration copies, so an older lock cannot keep
 * calling a retired sample a file the domaiNN owns.
 */
export function digestTree(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  const root = resolve(dir)
  if (!existsSync(root)) return out
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const abs = join(current, entry.name)
      const rel = relative(root, abs).split(sep).join('/')
      if (rel === LOCK_FILE) continue
      if (entry.name.includes('.tmp-') || entry.name.includes('.staging-')) continue
      if (isExcludedPackageMember(rel)) continue
      if (entry.isDirectory()) {
        walk(abs)
      } else if (entry.isSymbolicLink()) {
        const target = readlinkSync(abs)
        out[rel] = createHash('sha256').update(`symlink:${target}`).digest('hex')
      } else if (entry.isFile()) {
        out[rel] = createHash('sha256').update(readFileSync(abs)).digest('hex')
      }
    }
  }
  walk(root)
  return out
}

/**
 * The files of `installedDir` that differ from the recorded digests, sorted.
 *
 * A recorded digest for a path the copy no longer carries because it is excluded from
 * the copy is not drift: it is what a lock written before the rule existed looks like.
 * Counting it would refuse every hydration of an already-installed package forever, so
 * the caller can migrate the entry instead of blocking the domaiNN.
 */
export function diffBlueprintTree(
  installedDir: string,
  recordedDigests: Record<string, string> | null | undefined,
): { modified: boolean; differing: string[] } {
  if (
    !installedDir ||
    !existsSync(installedDir) ||
    !recordedDigests ||
    typeof recordedDigests !== 'object'
  ) {
    return { modified: false, differing: [] }
  }
  const recordedKeys = Object.keys(recordedDigests)
  if (recordedKeys.length === 0) return { modified: false, differing: [] }
  const current = digestTree(installedDir)
  return diffDigestMaps(current, recordedDigests)
}

/** The version `blueprint.json` declares, only when the manifest is complete (as in JS). */
function declaredVersion(installedDir: string): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(join(installedDir, MANIFEST_FILE), 'utf-8'))
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const manifest = parsed as Record<string, unknown>
  const complete = MANIFEST_FIELDS.every(
    (field) => typeof manifest[field] === 'string' && (manifest[field] as string).trim() !== '',
  )
  return complete ? (manifest.version as string) : null
}

/**
 * Pure digest comparison shared by the tree walk and the package-vs-lock check: the same
 * drift rules (excluded members ignored, added/missing/modified reported) with no I/O.
 * Returns `null` when there is nothing to compare, so a lock without digests is not drift.
 */
export function diffDigestMaps(
  current: Record<string, string>,
  recorded: Record<string, string> | null | undefined,
): { modified: boolean; differing: string[] } {
  if (!recorded || typeof recorded !== 'object') return { modified: false, differing: [] }
  const recordedKeys = Object.keys(recorded)
  if (recordedKeys.length === 0) return { modified: false, differing: [] }
  const differing: string[] = []
  for (const rel of recordedKeys) {
    if (isExcludedPackageMember(rel)) continue
    if (!(rel in current)) differing.push(`${rel} (missing)`)
    else if (current[rel] !== recorded[rel]) differing.push(`${rel} (modified)`)
  }
  for (const rel of Object.keys(current)) {
    if (!(rel in recorded)) differing.push(`${rel} (added)`)
  }
  differing.sort()
  return { modified: differing.length > 0, differing }
}

/**
 * True when the package a hydration would install carries exactly the files the lock
 * recorded. Tells "same version, same package" from "same version, newer package": a
 * blueprint republished under an unchanged version is a real content change (issue #1490).
 */
export function sameDigestTree(
  installed: Record<string, string>,
  recorded: Record<string, string> | null | undefined,
): boolean {
  return !diffDigestMaps(installed, recorded).modified
}

/**
 * True when the package a hydration would install carries exactly the files the lock
 * recorded. Tells "same version, same package" from "same version, newer package": a
 * blueprint republished under an unchanged version is a real content change (issue #1490).
 *
 * The lock describes what hydration COPIES, so the comparison walks the source package with
 * the same filter: a member the copy excludes (a `samples/` folder) is never a difference.
 */
export function samePackageTree(
  packageDir: string,
  filter: (rel: string) => boolean,
  recorded: Record<string, string> | null | undefined,
): boolean {
  const current: Record<string, string> = {}
  const root = resolve(packageDir)
  if (!existsSync(root)) return false
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name)
      const rel = relative(root, abs).split(sep).join('/')
      if (rel === LOCK_FILE) continue
      if (entry.name.includes('.tmp-') || entry.name.includes('.staging-')) continue
      if (!filter(rel)) continue
      if (entry.isDirectory()) walk(abs)
      else if (entry.isFile()) {
        current[rel] = createHash('sha256').update(readFileSync(abs)).digest('hex')
      }
    }
  }
  walk(root)
  return sameDigestTree(current, recorded)
}

export interface LocalDrift {
  declared: string | null
  recorded: string | null
  differing: string[]
  detail: string
}

/**
 * The files a unit carries that its recorded digests do not describe, or `null` when
 * nothing differs. Mirrors `localDrift` in the JS module.
 */
export function localDrift(
  installedDir: string,
  recordedDigests: Record<string, string> | null | undefined,
  recordedVersion: string | null | undefined,
): LocalDrift | null {
  const diff = diffBlueprintTree(installedDir, recordedDigests)
  if (!diff.modified) return null
  const declared = declaredVersion(installedDir)
  const recorded = typeof recordedVersion === 'string' ? recordedVersion : null
  const versionNote =
    declared && recorded && declared !== recorded
      ? `the copy declares ${declared} while the lock recorded ${recorded}: `
      : ''
  return {
    declared,
    recorded,
    differing: diff.differing,
    detail: `${versionNote}${diff.differing.join(', ')}`,
  }
}
