/**
 * scripts/lib/blueprint-provenance.js
 *
 * Provenance for installed bluepriNNts (blueprints-distribution plan, P1).
 *
 * Two facts and one fetch, and never a catalog:
 *
 *   installed  — `.blueprint-lock.json` in the blueprints directory, written by
 *                the installer beside the managed layer and committed with the
 *                domain (C5). It holds the resolved tag, the resolved commit and
 *                a digest of every installed file (S3, S7).
 *   published  — `<distribution_url>/versions.json`, a HINT only: the commit it
 *                names is what gets verified, by fetching that commit's tree and
 *                reading the `blueprint.json` shipped in it (C3).
 *   verdict    — a named outcome. "Up to date" is never a fallback for "I could
 *                not tell" (P1 constraint 3).
 *
 * `distribution_url` is the mutable, fetchable base of the published blueprint
 * directory, in `raw.githubusercontent.com` shape:
 *
 *   <origin>/<owner>/<repo>/<ref>/<path/to/blueprint>
 *
 * The ref segment is what gets replaced by a verified commit, which is why the
 * address has to carry it: a channel entry is `{ name, distribution_url }` and
 * nothing else (D4), so the repo and the in-repo path cannot come from anywhere
 * else, and C3 puts `versions.json` at this same address.
 */

'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')
const crypto = require('crypto')

const { fetchString, downloadFile } = require('./github-client.js')
const { saveJsonAtomic } = require('./atomic-fs.js')
const { MAX_ARCHIVE_BYTES } = require('./zip-read.js')

const LOCK_FILE = '.blueprint-lock.json'
const LOCK_FORMAT_VERSION = 1
const MANIFEST_FILE = 'blueprint.json'
const MANIFEST_FIELDS = ['name', 'version', 'format_version', 'distribution_url']

/**
 * A package member an installed copy never carries (issue #52): a package ships no
 * samples, and a retired sample is a complete Level-3 document that a domaiNN would
 * read as one of its own models. Mirrors `isExcludedPackageMember` in
 * `iNNfo/packages/nn-core/src/changeset/engine/resolver-node.ts`; pinned by
 * `iNNfo/packages/nn-core/tests/blueprint-lock-parity.test.ts`.
 *
 * @param {string} relPath a POSIX or native relative path
 * @returns {boolean}
 */
function isExcludedPackageMember(relPath) {
  return relPath
    .split(/[\\/]/)
    .filter((s) => s !== '')
    .some((s) => s.toLowerCase() === 'samples')
}

/**
 * @param {string} blueprintsDir
 * @returns {string}
 */
function lockFilePath(blueprintsDir) {
  return path.join(blueprintsDir, LOCK_FILE)
}

/**
 * Reads the lock. A missing file is an empty lock — every unit installed before
 * provenance existed. An unreadable file is NOT an empty lock: it is reported so
 * the caller can name it instead of pretending nothing is installed.
 *
 * @param {string} blueprintsDir
 * @returns {{ ok: boolean, reason: string|null, blueprints: Record<string, any> }}
 */
function readLock(blueprintsDir) {
  const file = lockFilePath(blueprintsDir)
  if (!fs.existsSync(file)) return { ok: true, reason: null, blueprints: {} }
  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf-8'))
  } catch (err) {
    return { ok: false, reason: `${file}: ${err.message}`, blueprints: {} }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: `${file}: not a JSON object`, blueprints: {} }
  }
  if (
    parsed.blueprints !== undefined &&
    (typeof parsed.blueprints !== 'object' || Array.isArray(parsed.blueprints))
  ) {
    return { ok: false, reason: `${file}: "blueprints" is not an object`, blueprints: {} }
  }
  return { ok: true, reason: null, blueprints: parsed.blueprints || {} }
}

/**
 * @param {string} blueprintsDir
 * @param {{ blueprints: Record<string, any> }} lock
 * @returns {void}
 */
function writeLock(blueprintsDir, lock) {
  saveJsonAtomic(lockFilePath(blueprintsDir), {
    format_version: LOCK_FORMAT_VERSION,
    blueprints: lock.blueprints || {},
  })
}

/**
 * Records one installed unit. Normalises the record so a tag can never be stored
 * in the commit field again: `commit` is a 40-hex sha or it is null.
 *
 * @param {string} blueprintsDir
 * @param {string} name
 * @param {{ version?: string|null, tag?: string|null, commit?: string|null, distribution_url?: string|null, digests?: Record<string, string>, source?: string|null, archive_digest?: string|null }} entry
 * @returns {{ version: string|null, tag: string|null, commit: string|null, distribution_url: string|null, digests: Record<string, string>, source?: string|null, archive_digest?: string|null }}
 */
function recordProvenance(blueprintsDir, name, entry) {
  const lock = readLock(blueprintsDir)
  const commit =
    typeof entry.commit === 'string' && /^[0-9a-f]{40}$/i.test(entry.commit)
      ? entry.commit.toLowerCase()
      : null
  const record = {
    version: entry.version || null,
    tag: entry.tag || null,
    commit,
    distribution_url: entry.distribution_url || null,
    digests: entry.digests || {},
  }
  // Only a package installed from an archive (`file`, `url`, `channel`) carries a source:
  // every other record keeps the exact shape it had before this field existed.
  if (entry.source) record.source = entry.source
  // The sha256 of the archive an install came from: `status` compares the digest a publisher
  // lists against it instead of downloading the archive again to prove the same bytes.
  if (entry.archive_digest) record.archive_digest = String(entry.archive_digest).toLowerCase()
  lock.blueprints[name] = record
  writeLock(blueprintsDir, lock)
  return record
}

/**
 * @param {string} blueprintsDir
 * @param {string} name
 * @returns {{ ok: boolean, reason: string|null, entry: any|null }}
 */
function readProvenance(blueprintsDir, name) {
  const lock = readLock(blueprintsDir)
  if (!lock.ok) return { ok: false, reason: lock.reason, entry: null }
  const entry = lock.blueprints[name]
  if (!entry || typeof entry !== 'object') {
    return { ok: true, reason: null, entry: null }
  }
  return { ok: true, reason: null, entry }
}

/**
 * Reads `<installed>/blueprint.json`, the unit's own declaration (S1). A unit
 * that ships none has no provenance to record — which the caller reports, never
 * guesses around.
 *
 * @param {string} installedDir
 * @returns {{ ok: boolean, reason: string|null, value: any|null }}
 */
function readBlueprintManifest(installedDir) {
  const file = path.join(installedDir, MANIFEST_FILE)
  if (!fs.existsSync(file)) {
    return { ok: false, reason: `${file}: missing`, value: null }
  }
  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf-8'))
  } catch (err) {
    return { ok: false, reason: `${file}: ${err.message}`, value: null }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: `${file}: not a JSON object`, value: null }
  }
  const missing = MANIFEST_FIELDS.filter(
    (field) => typeof parsed[field] !== 'string' || parsed[field].trim() === '',
  )
  if (missing.length > 0) {
    return { ok: false, reason: `${file}: missing ${missing.join(', ')}`, value: null }
  }
  return { ok: true, reason: null, value: parsed }
}

/**
 * SHA-256 of every file below a directory, keyed by repository-relative POSIX
 * path. Symlinks are hashed by their target so a link cannot hide a change.
 *
 * @param {string} dir
 * @returns {Record<string, string>}
 */
function digestTree(dir) {
  /** @type {Record<string, string>} */
  const out = {}
  const root = path.resolve(dir)
  if (!fs.existsSync(root)) return out

  /** @param {string} current */
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const abs = path.join(current, entry.name)
      const rel = path.relative(root, abs).split(path.sep).join('/')
      if (rel === LOCK_FILE) continue
      if (entry.name.includes('.tmp-') || entry.name.includes('.staging-')) continue
      if (isExcludedPackageMember(rel)) continue
      if (entry.isDirectory()) {
        walk(abs)
      } else if (entry.isSymbolicLink()) {
        const target = fs.readlinkSync(abs)
        out[rel] = crypto.createHash('sha256').update(`symlink:${target}`).digest('hex')
      } else if (entry.isFile()) {
        out[rel] = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex')
      }
    }
  }

  walk(root)
  return out
}

/**
 * Compares files in installedDir with the recorded digests from the lock.
 * Returns whether any files were modified, missing, or added.
 *
 * @param {string} installedDir
 * @param {Record<string, string>|null|undefined} recordedDigests
 * @returns {{ modified: boolean, differing: string[] }}
 */
function diffBlueprintTree(installedDir, recordedDigests) {
  if (
    !installedDir ||
    !fs.existsSync(installedDir) ||
    !recordedDigests ||
    typeof recordedDigests !== 'object'
  ) {
    return { modified: false, differing: [] }
  }
  const recordedKeys = Object.keys(recordedDigests)
  if (recordedKeys.length === 0) return { modified: false, differing: [] }

  const current = digestTree(installedDir)
  /** @type {string[]} */
  const differing = []

  for (const rel of recordedKeys) {
    if (isExcludedPackageMember(rel)) continue
    if (!(rel in current)) {
      differing.push(`${rel} (missing)`)
    } else if (current[rel] !== recordedDigests[rel]) {
      differing.push(`${rel} (modified)`)
    }
  }

  for (const rel of Object.keys(current)) {
    if (!(rel in recordedDigests)) {
      differing.push(`${rel} (added)`)
    }
  }

  differing.sort()
  return {
    modified: differing.length > 0,
    differing,
  }
}

/**
 * The files a unit carries that its recorded digests do not describe.
 *
 * Returns `null` when nothing differs, so a caller reads "no drift" as one value
 * instead of deriving it from an empty list. When the copy on disk also DECLARES a
 * version the lock does not record, the detail says so: that is the shape an install
 * leaves behind when it placed a newer published tree and failed before recording the
 * digests, and calling it a hand edit sends the reader looking for an edit nobody made.
 *
 * @param {string} installedDir
 * @param {Record<string, string>|null|undefined} recordedDigests
 * @param {string|null|undefined} recordedVersion
 * @returns {{ declared: string|null, recorded: string|null, differing: string[], detail: string }|null}
 */
function localDrift(installedDir, recordedDigests, recordedVersion) {
  const diff = diffBlueprintTree(installedDir, recordedDigests)
  if (!diff.modified) return null
  const shipped = readBlueprintManifest(installedDir)
  const declared =
    shipped.ok && typeof shipped.value.version === 'string' ? shipped.value.version : null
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

/**
 * The one refusal sentence for a unit whose files differ from its recorded digests.
 *
 * A drift whose declared version moved is named as such: that is the shape an install
 * leaves behind when it placed a newer published tree and stopped before recording the
 * digests, and reporting it as a hand edit sends the reader looking for an edit nobody
 * made. `--force` is the one way past it, so every refusal names it.
 *
 * @param {string} name
 * @param {{ declared: string|null, recorded: string|null, differing: string[] }} drift
 * @returns {string}
 */
function localModificationRefusal(name, drift) {
  const moved =
    drift.declared && drift.recorded && drift.declared !== drift.recorded
      ? ` The copy declares ${drift.declared} while the lock recorded ${drift.recorded}, which is what an install that stopped before recording its digests leaves behind.`
      : ''
  return (
    `refusing to update blueprint '${name}': locally modified (${drift.differing.join(', ')}).` +
    `${moved} Update will not overwrite hand edits; re-run with --force to replace it.`
  )
}

/**
 * Forgets one unit. Used when an install places a tree and then has to remove it:
 * a lock entry that outlives its directory is stale metadata `status` would report.
 *
 * @param {string} blueprintsDir
 * @param {string} name
 * @returns {boolean} whether an entry was removed
 */
function deleteProvenance(blueprintsDir, name) {
  const lock = readLock(blueprintsDir)
  if (!lock.ok || !lock.blueprints[name]) return false
  delete lock.blueprints[name]
  writeLock(blueprintsDir, lock)
  return true
}

/**
 * Parses `V_x-y-z`. Returns null for anything else, so an unparseable version
 * can never be treated as "newest".
 *
 * @param {unknown} value
 * @returns {[number, number, number]|null}
 */
function parseVersion(value) {
  if (typeof value !== 'string') return null
  const match = /^V_(\d+)-(\d+)-(\d+)$/i.exec(value.trim())
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

/**
 * @param {unknown} left
 * @param {unknown} right
 * @returns {number|null} negative when left < right, null when either is unparseable
 */
function compareVersions(left, right) {
  const a = parseVersion(left)
  const b = parseVersion(right)
  if (!a || !b) return null
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1
  }
  return 0
}

/**
 * Splits a `distribution_url` into the parts a commit fetch needs.
 *
 * @param {unknown} url
 * @returns {{ origin: string, repo: string, ref: string, blueprintPath: string }|null}
 */
function distributionUrlParts(url) {
  if (typeof url !== 'string' || url.trim() === '') return null
  let parsed
  try {
    parsed = new URL(url.trim())
  } catch (_) {
    return null
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
  const segments = parsed.pathname.split('/').filter(Boolean)
  if (segments.length < 4) return null
  return {
    origin: parsed.origin,
    repo: `${segments[0]}/${segments[1]}`,
    ref: segments[2],
    blueprintPath: segments.slice(3).join('/'),
  }
}

/**
 * The URL of the same published directory at a verified commit.
 *
 * @param {unknown} url
 * @param {string} commit
 * @returns {string|null}
 */
function commitUrlFor(url, commit) {
  const parts = distributionUrlParts(url)
  if (!parts || !/^[0-9a-f]{40}$/i.test(String(commit || ''))) return null
  return `${parts.origin}/${parts.repo}/${String(commit).toLowerCase()}/${parts.blueprintPath}`
}

/**
 * The pin a `versions.json` entry carries. A core-published blueprint pins a git commit; a
 * third party pins the bytes, because their package has no repository to point at. One entry
 * is trusted only when it declares one of the two in a known shape — never both guessed at.
 *
 * @param {any} item
 * @returns {{ version: string, tag: string|null, commit: string } | { version: string, tag: string|null, digest: string, file: string } | null}
 */
function publishedVersionOf(item) {
  if (!item || typeof item !== 'object' || typeof item.version !== 'string') return null
  const version = item.version.trim()
  if (version === '') return null
  const tag = typeof item.tag === 'string' && item.tag.trim() !== '' ? item.tag : null

  if (/^[0-9a-f]{40}$/i.test(String(item.commit || ''))) {
    return { version, tag, commit: String(item.commit).toLowerCase() }
  }
  if (
    /^sha256:[0-9a-f]{64}$/i.test(String(item.digest || '')) &&
    typeof item.file === 'string' &&
    item.file.trim() !== ''
  ) {
    return {
      version,
      tag,
      digest: String(item.digest).toLowerCase(),
      file: item.file.trim(),
    }
  }
  return null
}

/**
 * Fetches `<distribution_url>/versions.json`. The body is a hint: a commit is not trusted
 * until `verifyCommit` has looked at the tree it names, and a digest is not trusted until the
 * archive that names it has been hashed.
 *
 * @param {string} distributionUrl
 * @param {{ fetchString: (url: string) => Promise<string> }} deps
 * @returns {Promise<{ ok: boolean, versions: Array<{ version: string, tag: string|null, commit?: string, digest?: string, file?: string }>, reason: string|null }>}
 */
async function fetchPublishedVersions(distributionUrl, deps) {
  const url = `${String(distributionUrl).replace(/\/+$/, '')}/versions.json`
  let text
  try {
    text = await deps.fetchString(url)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const statusMatch = /status: (\d{3})/.exec(message)
    if (statusMatch && statusMatch[1] === '404') {
      return { ok: false, versions: [], reason: `${url}: versions.json is not published (404)` }
    }
    return { ok: false, versions: [], reason: `${url}: ${message}` }
  }

  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (err) {
    return {
      ok: false,
      versions: [],
      reason: `${url}: ${err instanceof Error ? err.message : String(err)}`,
    }
  }
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.versions)
      ? parsed.versions
      : null
  if (!list) {
    return {
      ok: false,
      versions: [],
      reason: `${url}: expected { "versions": [ { version, tag, commit } ] }`,
    }
  }
  const versions = list.map(publishedVersionOf).filter(Boolean)
  if (versions.length === 0) {
    return {
      ok: false,
      versions: [],
      reason: `${url}: no entry carries a verifiable commit or digest`,
    }
  }
  return { ok: true, versions, reason: null }
}

/**
 * Verifies that the commit a hint names really publishes the version it claims,
 * by fetching that commit's tree and reading the shipped `blueprint.json`.
 *
 * @param {{ distributionUrl: string, name: string, entry: { version: string, commit: string } }} candidate
 * @param {{ fetchString: (url: string) => Promise<string> }} deps
 * @returns {Promise<{ ok: boolean, reason: string|null }>}
 */
async function verifyCommit(candidate, deps) {
  const base = commitUrlFor(candidate.distributionUrl, candidate.entry.commit)
  if (!base) {
    return {
      ok: false,
      reason: `${candidate.distributionUrl}: cannot address a commit's tree (expected <origin>/<owner>/<repo>/<ref>/<blueprint path>)`,
    }
  }
  const url = `${base}/${MANIFEST_FILE}`
  let text
  try {
    text = await deps.fetchString(url)
  } catch (err) {
    return { ok: false, reason: `${url}: ${err instanceof Error ? err.message : String(err)}` }
  }
  let manifest
  try {
    manifest = JSON.parse(text)
  } catch (err) {
    return { ok: false, reason: `${url}: ${err instanceof Error ? err.message : String(err)}` }
  }
  if (!manifest || typeof manifest !== 'object') {
    return { ok: false, reason: `${url}: not a JSON object` }
  }
  if (manifest.version !== candidate.entry.version) {
    return {
      ok: false,
      reason: `${url}: declares version ${JSON.stringify(manifest.version)} but versions.json lists ${JSON.stringify(candidate.entry.version)}`,
    }
  }
  if (manifest.name !== candidate.name) {
    return {
      ok: false,
      reason: `${url}: declares name ${JSON.stringify(manifest.name)} but the installed unit is ${JSON.stringify(candidate.name)}`,
    }
  }
  return { ok: true, reason: null }
}

/**
 * Verifies one `versions.json` entry.
 *
 * A commit entry is proven by reading the tree that commit publishes. A digest entry has no
 * tree to read — a third party's package carries its own bytes — so it is proven by fetching
 * the archive and hashing it, which is exactly the guarantee `digest` makes.
 *
 * @param {{ distributionUrl: string, name: string, entry: any }} candidate
 * @param {{ fetchString: (url: string) => Promise<string>, downloadFile?: (url: string, dest: string) => Promise<void> }} deps
 * @returns {Promise<{ ok: boolean, reason: string|null, code?: string, archive?: Buffer|null, archiveUrl?: string, download?: string }>}
 */
async function verifyPublishedEntry(candidate, deps) {
  const entry = candidate.entry || {}
  if (!entry.commit) {
    return verifyDigestEntry(candidate, deps)
  }
  return verifyCommit(candidate, deps)
}

/** The archive URL a digest entry names, resolved against its package address. */
function archiveUrlFor(distributionUrl, file) {
  const base = String(distributionUrl).replace(/\/+$/, '')
  return new URL(file, base + '/').toString()
}

/**
 * Proves a digest entry: the archive at `file` must hash to `digest`.
 *
 * Same download-then-hash shape the installer uses, and the same rule: the bytes are checked
 * before anything reads them as a package. The verified bytes are returned (`archive`), so an
 * installer that asked for this proof installs exactly what was proven instead of downloading
 * the archive a second time. The download is bounded by `MAX_ARCHIVE_BYTES`.
 *
 * `deps.knownDigest` is the digest an earlier install already verified (the lock's
 * `archive_digest`): an entry declaring exactly that digest names bytes that were proven, so it
 * is accepted without a download, which is what keeps `status` from fetching every archive.
 *
 * @param {{ distributionUrl: string, name: string, entry: any }} candidate
 * @param {{ downloadFile?: (url: string, dest: string, options?: object) => Promise<void>, scratchRoot?: string, knownDigest?: string|null }} deps
 * @returns {Promise<{ ok: boolean, reason: string|null, code?: string, archive?: Buffer|null, archiveUrl?: string, download?: string }>}
 */
async function verifyDigestEntry(candidate, deps) {
  const base = String(candidate.distributionUrl).replace(/\/+$/, '')
  let archiveUrl
  try {
    archiveUrl = archiveUrlFor(base, candidate.entry.file)
  } catch (err) {
    return {
      ok: false,
      code: 'DOWNLOAD_FAILED',
      reason: `${base}: ${err instanceof Error ? err.message : String(err)}`,
    }
  }
  const declared = String(candidate.entry.digest).toLowerCase()
  if (deps.knownDigest && String(deps.knownDigest).toLowerCase() === declared) {
    return { ok: true, reason: null, archive: null, archiveUrl }
  }
  if (!deps.downloadFile) {
    return {
      ok: false,
      code: 'DOWNLOAD_FAILED',
      reason: `${archiveUrl}: cannot verify a digest without a downloader`,
    }
  }

  const root = deps.scratchRoot || os.tmpdir()
  fs.mkdirSync(root, { recursive: true })
  const scratch = fs.mkdtempSync(path.join(root, 'bp-digest-'))
  const dest = path.join(scratch, 'package.zip')
  try {
    try {
      await deps.downloadFile(archiveUrl, dest, { maxBytes: MAX_ARCHIVE_BYTES })
    } catch (err) {
      return {
        ok: false,
        code: 'DOWNLOAD_FAILED',
        reason: `${archiveUrl}: ${err instanceof Error ? err.message : String(err)}`,
        download: dest,
      }
    }
    const archive = fs.readFileSync(dest)
    const actual = 'sha256:' + crypto.createHash('sha256').update(archive).digest('hex')
    if (actual !== declared) {
      return {
        ok: false,
        code: 'DIGEST_MISMATCH',
        reason: `${archiveUrl}: hashes to ${actual}, but versions.json declares ${candidate.entry.digest}`,
        download: dest,
      }
    }
    return { ok: true, reason: null, archive, archiveUrl, download: dest }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true })
  }
}

/**
 * Whether a version entry's archive belongs to the package being read. An index that more than
 * one package wrote into (the old shared `_packages/` folder) can list another package's archive
 * under the name `generate` gives it, `<slug>_<version>.zip`; such an entry is ignored, never
 * installed. Any other file name (a channel's own naming, or no `file` at all because the entry
 * pins a commit) says nothing about ownership, and so does an unknown package name.
 */
function archiveBelongsTo(entry, name) {
  const file = entry && typeof entry.file === 'string' ? entry.file.trim() : ''
  const slug = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!file || !slug || !entry.version) return true
  const suffix = `_${entry.version}.zip`
  if (!file.endsWith(suffix)) return true
  return file.slice(0, -suffix.length).toLowerCase() === slug
}

/**
 * Resolves what is published for one unit: the highest version that can be
 * parsed AND whose pin verifies — a commit's tree, or a digest's bytes.
 *
 * This is the ONE selection rule. `status`, the channel resolver, the consent menu and every
 * installer read it, so the version a user is shown is the version that gets installed.
 *
 * `options.accept` narrows which entries count (a URL install takes digest entries only);
 * `options.knownDigest` is forwarded to `verifyDigestEntry`. A digest hit carries the bytes it
 * verified (`archive`, null when accepted through `knownDigest`); `rejected` names every
 * version that did not verify, highest first, with a code when one applies.
 *
 * @param {{ distributionUrl: string, name: string }} target
 * @param {{ fetchString: (url: string) => Promise<string>, downloadFile?: (url: string, dest: string, options?: object) => Promise<void>, scratchRoot?: string }} deps
 * @param {{ accept?: (entry: any) => boolean, knownDigest?: string|null }} [options]
 * @returns {Promise<{ ok: boolean, code?: string, reason: string|null, entry: { version: string, tag: string|null, commit?: string, digest?: string, file?: string }|null, archive?: Buffer|null, archiveUrl?: string|null, download?: string|null, rejected?: Array<{ version: string, code: string|null, reason: string, download?: string }> }>}
 */
async function resolvePublished(target, deps, options = {}) {
  const fetched = await fetchPublishedVersions(target.distributionUrl, deps)
  if (!fetched.ok) return { ok: false, reason: fetched.reason, entry: null }

  const accept = typeof options.accept === 'function' ? options.accept : () => true
  const accepted = fetched.versions.filter((entry) => accept(entry))
  const foreign = accepted
    .filter((entry) => !archiveBelongsTo(entry, target.name))
    .map((entry) => String(entry.file).trim())
  const ordered = accepted
    .filter((entry) => archiveBelongsTo(entry, target.name))
    .map((entry) => ({ entry, parts: parseVersion(entry.version) }))
    .filter((item) => item.parts)
    .sort((a, b) => {
      for (let i = 0; i < 3; i += 1) {
        if (a.parts[i] !== b.parts[i]) return b.parts[i] - a.parts[i]
      }
      return 0
    })

  if (ordered.length === 0 && foreign.length > 0) {
    return {
      ok: false,
      code: 'PACKAGE_MISMATCH',
      reason: `${target.distributionUrl}: versions.json lists only archives of another package (${foreign.join(', ')})`,
      entry: null,
    }
  }
  if (ordered.length === 0) {
    return {
      ok: false,
      reason: `${target.distributionUrl}: versions.json lists no parsable version`,
      entry: null,
    }
  }

  const rejected = []
  const verifyDeps = { ...deps, knownDigest: options.knownDigest || null }
  for (const item of ordered) {
    const verified = await verifyPublishedEntry(
      { distributionUrl: target.distributionUrl, name: target.name, entry: item.entry },
      verifyDeps,
    )
    if (verified.ok) {
      return {
        ok: true,
        reason: null,
        entry: item.entry,
        archive: verified.archive || null,
        archiveUrl: verified.archiveUrl || null,
        download: verified.download || null,
      }
    }
    rejected.push({
      version: item.entry.version,
      code: verified.code || null,
      reason: String(verified.reason),
      download: verified.download,
    })
  }
  return {
    ok: false,
    reason: `no published version could be verified — ${rejected
      .map((r) => `${r.version}: ${r.reason}`)
      .join('; ')}`,
    entry: null,
    rejected,
  }
}

/**
 * Sources that have no update channel: a local archive. A third party's URL is not one of them:
 * the URL it was installed from is its update source (S5), compared by digest.
 */
const OFF_CHANNEL_SOURCES = new Set(['file'])

/** A `versions.json` entry a URL install can follow: pinned by digest, naming its archive. */
function isDigestEntry(entry) {
  return (
    Boolean(entry) &&
    !entry.commit &&
    /^sha256:[0-9a-f]{64}$/i.test(String(entry.digest || '')) &&
    typeof entry.file === 'string' &&
    entry.file.trim() !== ''
  )
}

/** What a unit's recorded source lets `resolvePublished` accept: a URL install follows digests only. */
const acceptFor = (entry) => (entry.source === 'url' ? { accept: isDigestEntry } : {})

/**
 * The verdict for one installed unit.
 *
 * Statuses: `current`, `update-available`, `ahead`, `unknown`, `unreachable`,
 * `no-versions`, `unverifiable`, `modified locally`, `lock-unreadable`.
 *
 * @param {{ blueprintsDir: string, installedDir: string, name: string }} target
 * @param {{ fetchString?: (url: string) => Promise<string>, downloadFile?: (url: string, dest: string) => Promise<void> }} [deps]
 * @returns {Promise<{ status: string, recorded: boolean, installed: string|null, published: string|null, commit: string|null, tag: string|null, detail: string|null, differing?: string[], drift?: { declared: string|null, recorded: string|null, differing: string[], detail: string } }>}
 */
async function blueprintVerdict(target, deps = {}) {
  const resolvedDeps = {
    fetchString: deps.fetchString || fetchString,
    downloadFile: deps.downloadFile || downloadFile,
  }
  const provenance = readProvenance(target.blueprintsDir, target.name)

  if (!provenance.ok) {
    return {
      status: 'lock-unreadable',
      recorded: false,
      installed: null,
      published: null,
      commit: null,
      tag: null,
      detail: `the provenance lock could not be read: ${provenance.reason}`,
    }
  }
  if (!provenance.entry) {
    return {
      status: 'unknown',
      recorded: false,
      installed: null,
      published: null,
      commit: null,
      tag: null,
      detail: `no provenance recorded for ${target.name} (installed before provenance was recorded); run: install --blueprint ${target.name} --yes or update --blueprint ${target.name}`,
    }
  }

  const entry = provenance.entry
  const installed = typeof entry.version === 'string' ? entry.version : null
  const recordedTag = typeof entry.tag === 'string' ? entry.tag : null

  // P3: Digest verification against local modification (D9)
  const localDiff = localDrift(target.installedDir, entry.digests, installed)
  if (localDiff) {
    let publishedVersion = null
    let publishedCommit = entry.commit || null
    let publishedTag = recordedTag
    if (entry.distribution_url && !OFF_CHANNEL_SOURCES.has(entry.source)) {
      try {
        const resolved = await resolvePublished(
          { distributionUrl: entry.distribution_url, name: target.name },
          resolvedDeps,
          { ...acceptFor(entry), knownDigest: entry.archive_digest || null },
        )
        if (resolved.ok && resolved.entry) {
          publishedVersion = resolved.entry.version
          publishedCommit = resolved.entry.commit
          publishedTag = resolved.entry.tag || recordedTag
        }
      } catch (_) {}
    }
    return {
      status: 'modified-locally',
      recorded: true,
      installed,
      published: publishedVersion,
      commit: publishedCommit,
      tag: publishedTag,
      detail: `the installed unit has been modified locally: ${localDiff.detail}; update is refused to protect local edits`,
      differing: localDiff.differing,
      drift: localDiff,
    }
  }

  // A file or URL install has no update channel (S12, S17): its address is recorded so the unit
  // can be linked to it, never polled. Nothing is fetched for it.
  if (OFF_CHANNEL_SOURCES.has(entry.source)) {
    return {
      status: 'unknown',
      recorded: true,
      installed,
      published: null,
      commit: entry.commit || null,
      tag: recordedTag,
      detail: `installed from ${entry.source === 'url' ? 'a URL' : 'a file'}; there is no update source to check ${target.name} against`,
    }
  }

  if (!entry.distribution_url) {
    return {
      status: 'unknown',
      recorded: true,
      installed,
      published: null,
      commit: entry.commit || null,
      tag: recordedTag,
      detail: `the installed copy declares no distribution_url (no ${MANIFEST_FILE} beside spec_NN.md), so there is nothing to check ${target.name} against`,
    }
  }

  const resolved = await resolvePublished(
    { distributionUrl: entry.distribution_url, name: target.name },
    resolvedDeps,
    { ...acceptFor(entry), knownDigest: entry.archive_digest || null },
  )
  if (!resolved.ok) {
    const status =
      /versions\.json is not published|lists no parsable version|expected \{ "versions"/.test(
        String(resolved.reason),
      )
        ? 'no-versions'
        : /could be verified|declares (version|name)|not a JSON object|cannot address a commit/.test(
              String(resolved.reason),
            )
          ? 'unverifiable'
          : 'unreachable'
    return {
      status,
      recorded: true,
      installed,
      published: null,
      commit: entry.commit || null,
      tag: recordedTag,
      detail: resolved.reason,
    }
  }

  const published = resolved.entry
  const comparison = installed ? compareVersions(installed, published.version) : null
  const executable = 'update --blueprint ' + target.name

  // A URL install is compared by what it was verified against: the digest of the archive the
  // lock recorded. The same digest is the same bytes, whatever version the URL calls them; a
  // different one is a new archive, even under the version already installed.
  if (entry.source === 'url' && entry.archive_digest && published.digest) {
    const same = String(published.digest).toLowerCase() === String(entry.archive_digest)
    if (same) {
      return {
        status: 'current',
        recorded: true,
        installed,
        published: published.version,
        commit: null,
        tag: recordedTag,
        detail: null,
      }
    }
    if (comparison === null || comparison <= 0) {
      return {
        status: 'update-available',
        recorded: true,
        installed,
        published: published.version,
        commit: null,
        tag: recordedTag,
        detail: `installed ${installed}, ${entry.distribution_url} now publishes ${published.version} with digest ${published.digest} (installed archive ${entry.archive_digest}); run: ${executable}`,
      }
    }
  }

  if (comparison === null) {
    return {
      status: 'unverifiable',
      recorded: true,
      installed,
      published: published.version,
      commit: entry.commit || null,
      tag: recordedTag,
      detail: installed
        ? `the installed version ${JSON.stringify(installed)} is not a V_x-y-z version, so it cannot be compared with ${published.version}`
        : `the installed copy records no version, so it cannot be compared with ${published.version}; run: ${executable}`,
    }
  }
  if (comparison < 0) {
    return {
      status: 'update-available',
      recorded: true,
      installed,
      published: published.version,
      commit: published.commit,
      tag: published.tag,
      detail: `installed ${installed}, published ${published.version} (${published.tag || published.commit.slice(0, 7)}); run: ${executable}`,
    }
  }
  if (comparison > 0) {
    return {
      status: 'ahead',
      recorded: true,
      installed,
      published: published.version,
      commit: entry.commit || null,
      tag: recordedTag,
      detail: `installed ${installed} is newer than the highest published version (${published.version}) at ${entry.distribution_url}`,
    }
  }
  return {
    status: 'current',
    recorded: true,
    installed,
    published: published.version,
    commit: entry.commit || null,
    tag: recordedTag,
    detail: null,
  }
}

module.exports = {
  LOCK_FILE,
  LOCK_FORMAT_VERSION,
  MANIFEST_FILE,
  MANIFEST_FIELDS,
  lockFilePath,
  readLock,
  writeLock,
  recordProvenance,
  readProvenance,
  readBlueprintManifest,
  digestTree,
  diffBlueprintTree,
  localDrift,
  localModificationRefusal,
  deleteProvenance,
  parseVersion,
  compareVersions,
  distributionUrlParts,
  commitUrlFor,
  fetchPublishedVersions,
  verifyCommit,
  verifyDigestEntry,
  archiveUrlFor,
  resolvePublished,
  blueprintVerdict,
  isDigestEntry,
}
