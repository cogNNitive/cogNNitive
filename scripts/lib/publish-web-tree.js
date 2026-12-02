/**
 * scripts/lib/publish-web-tree.js
 *
 * Tree replacement and file preservation for public-web site publication.
 * Preserves public-owned files (.nojekyll, CNAME) and release-owned paths
 * (manifests, snapshots, CDN bundles, CDN manifest).
 */

const fs = require('node:fs')
const path = require('node:path')
const { RELEASE_OWNED_GLOBS } = require('../release/release-keys.js')

const DEFAULT_PRESERVE = ['.nojekyll', 'CNAME']

/**
 * Compiles a `*`-glob (single-segment wildcard, no `**`) into an anchored regex.
 * The release-owned surface is derived from RELEASE_OWNED_GLOBS so the workflow
 * triggers, the globs and this predicate cannot drift apart (design D5).
 * @param {string} glob
 * @returns {RegExp}
 */
function globToRegExp(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')
  return new RegExp(`^${escaped}$`)
}

const RELEASE_OWNED_RES = RELEASE_OWNED_GLOBS.map(globToRegExp)

/**
 * Checks if a relative path (relative to docs/ site root) is owned by the release workflow.
 * @param {string} relPath
 * @returns {boolean}
 */
function isReleaseOwnedPath(relPath) {
  const norm = relPath.replace(/\\/g, '/').replace(/^\/+/, '')
  return RELEASE_OWNED_RES.some((re) => re.test(norm))
}

/**
 * Collects all relative file paths under a directory.
 * @param {string} dir
 * @param {string} [base='']
 * @returns {string[]}
 */
function collectFiles(dir, base = '') {
  const results = []
  if (!fs.existsSync(dir)) return results
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    const rel = base ? `${base}/${entry.name}` : entry.name
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, rel))
    } else if (entry.isFile() || entry.isSymbolicLink()) {
      results.push(rel)
    }
  }
  return results
}

/**
 * Enforces that a build artifact does not contain release-owned paths.
 * In PR 2, guards versioned CDN bundles and release snapshots.
 * Upgraded to full strict guard (including stable manifest) in PR 4 (task 4.3).
 * @param {string} srcDir - Built site artifact directory
 */
function assertNoReleaseOwnedInArtifact(srcDir) {
  const files = collectFiles(srcDir)
  for (const file of files) {
    const norm = file.replace(/\\/g, '/').replace(/^\/+/, '')
    if (isReleaseOwnedPath(norm)) {
      throw new Error(
        `Main build artifact contains release-owned path "${file}". Release-owned paths must not be published by push-to-main CI.`,
      )
    }
  }
}

/**
 * Replaces the site tree at `dstDir` with content from `srcDir`, preserving
 * specified public-owned files (.nojekyll, CNAME) and release-owned paths unless provided by the artifact.
 *
 * @param {string} srcDir - Built site directory
 * @param {string} dstDir - Destination site directory inside the repo checkout
 * @param {object} [options]
 * @param {string[]} [options.preserve]
 */
function replaceSiteTree(srcDir, dstDir, options = {}) {
  const preserveList = options.preserve || DEFAULT_PRESERVE
  const savedFiles = new Map()

  if (fs.existsSync(dstDir)) {
    const existingFiles = collectFiles(dstDir)
    for (const relFile of existingFiles) {
      if (preserveList.includes(relFile) || isReleaseOwnedPath(relFile)) {
        const targetPath = path.join(dstDir, relFile)
        savedFiles.set(relFile, fs.readFileSync(targetPath))
      }
    }
    fs.rmSync(dstDir, { recursive: true, force: true })
  }

  fs.mkdirSync(dstDir, { recursive: true })
  if (fs.existsSync(srcDir)) {
    fs.cpSync(srcDir, dstDir, { recursive: true })
  }

  // Restore preserved files if not provided by the source artifact
  for (const [file, content] of savedFiles) {
    const srcPath = path.join(srcDir, file)
    const dstPath = path.join(dstDir, file)
    if (!fs.existsSync(srcPath)) {
      fs.mkdirSync(path.dirname(dstPath), { recursive: true })
      fs.writeFileSync(dstPath, content)
    }
  }
}

/**
 * Copies a distribution path from the repository root into the working clone.
 *
 * `preserve` names repo-relative files the destination may hold and whose bytes must survive
 * the copy. They are snapshotted before the destination is replaced and written back after the
 * copy, and they are excluded from the parity check — a path that is release-owned state (the
 * blueprint `versions.json` accumulators, the release-stamped catalog) must survive a republish
 * instead of being wiped or overwritten by the next copying job. The source may carry the same
 * path; its bytes lose either way.
 *
 * @param {string} repoRoot
 * @param {string} relPath
 * @param {string} workDir
 * @param {object} [options]
 * @param {string[]} [options.preserve] repo-relative paths to keep from the destination
 * @returns {boolean} True if copied, false if source did not exist
 */
/**
 * Asserts that the destination reproduces the source: same file list, same byte size for
 * every file. A wholesale copy that silently lost files (a filtered directory, a rename, a
 * partial write) is invisible without this — the release would publish a tree that is not
 * the tag's tree, and nothing downstream compares the two (handoff item 3, 2026-11-26).
 *
 * Sizes rather than hashes: the point is to catch a mirror that stopped carrying files, and
 * hashing every byte of `iNNfo/specs` on every release buys nothing over a size check for
 * that class of failure.
 *
 * `options.ignore` excludes a repo-relative path from the comparison on both sides: a
 * preserved file is restored from the target, so its bytes are deliberately not the source's,
 * and the source may still carry it (the release-stamped catalog does).
 * @param {string} from source directory
 * @param {string} to destination directory
 * @param {string} label repo-relative path, for the message
 */
function assertMirrored(from, to, label, options = {}) {
  // A key may distribute a single file (`scripts/export-console.mjs`), not only a directory.
  if (fs.statSync(from).isFile()) {
    if (!fs.existsSync(to)) {
      throw new Error(`mirror parity failed for ${label}: the file was not copied`)
    }
    const sourceSize = fs.statSync(from).size
    const destSize = fs.statSync(to).size
    if (sourceSize !== destSize) {
      throw new Error(`mirror parity failed for ${label}: ${sourceSize} vs ${destSize} bytes`)
    }
    return
  }

  const ignored = new Set(options.ignore || [])
  const listOf = (dir) =>
    collectFiles(dir)
      .filter((rel) => !rel.split('/').includes('node_modules'))
      .filter((rel) => !ignored.has(rel))

  const source = listOf(from).sort()
  const dest = listOf(to).sort()

  const missing = source.filter((rel) => !dest.includes(rel))
  const extra = dest.filter((rel) => !source.includes(rel))
  const wrongSize = []
  for (const rel of source) {
    if (!dest.includes(rel)) continue
    const a = fs.statSync(path.join(from, rel)).size
    const b = fs.statSync(path.join(to, rel)).size
    if (a !== b) wrongSize.push(`${rel} (${a} vs ${b} bytes)`)
  }

  const problems = []
  if (missing.length)
    problems.push(`${missing.length} file(s) missing: ${missing.slice(0, 5).join(', ')}`)
  if (extra.length)
    problems.push(`${extra.length} file(s) not in the source: ${extra.slice(0, 5).join(', ')}`)
  if (wrongSize.length)
    problems.push(
      `${wrongSize.length} file(s) with a different size: ${wrongSize.slice(0, 5).join(', ')}`,
    )

  if (problems.length) {
    throw new Error(`mirror parity failed for ${label}: ${problems.join('; ')}`)
  }
}

function copyDistributionPath(repoRoot, relPath, workDir, options = {}) {
  const from = path.join(repoRoot, relPath)
  if (!fs.existsSync(from)) return false

  const to = path.join(workDir, relPath)
  const inScope = (rel) => rel === relPath || rel.startsWith(`${relPath.replace(/\\/g, '/')}/`)
  const saved = (options.preserve || [])
    .filter(inScope)
    .map((rel) => ({ rel, abs: path.join(workDir, rel) }))
    .filter((item) => fs.existsSync(item.abs))
    .map((item) => ({ rel: item.rel, body: fs.readFileSync(item.abs) }))

  fs.rmSync(to, { recursive: true, force: true })
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.cpSync(from, to, {
    recursive: true,
    filter: (src) => !src.split(path.sep).includes('node_modules'),
  })

  for (const item of saved) {
    const abs = path.join(workDir, item.rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, item.body)
  }

  const ignore = saved.map((item) =>
    path.relative(to, path.join(workDir, item.rel)).split(path.sep).join('/'),
  )
  assertMirrored(from, to, relPath, { ignore })
  return true
}

module.exports = {
  DEFAULT_PRESERVE,
  isReleaseOwnedPath,
  assertNoReleaseOwnedInArtifact,
  replaceSiteTree,
  copyDistributionPath,
  assertMirrored,
}
