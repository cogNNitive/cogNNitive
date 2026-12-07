/**
 * scripts/lib/blueprint-repo-check.js
 *
 * The pull-request gate of a bluepriNNt distribution repository (blueprint-distribution plan, F5).
 *
 * A package directory is `<name>/` holding `versions.json`. Against the PR's base commit:
 *   - every archive an index lists exists and its sha256 matches the index digest;
 *   - a package the PR touches names itself in `versions.json` (`name` equals the directory);
 *   - a version already published keeps its archive file and digest, and stays in the index:
 *     a published archive is immutable, so a new build is a new version.
 * Packages the PR does not touch are held only to the digest rule, so an older index without
 * `name` does not fail an unrelated PR.
 */

'use strict'

const fs = require('fs')
const path = require('path')
const { createHash } = require('crypto')
const { execFileSync } = require('child_process')

const INDEX = 'versions.json'

const sha256 = (bytes) => 'sha256:' + createHash('sha256').update(bytes).digest('hex')

/** @param {string} repoDir @param {string[]} args */
const git = (repoDir, args) =>
  execFileSync('git', args, {
    cwd: repoDir,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

/** Package directories in the working tree: top-level folders holding an index. */
function packageDirs(repoDir) {
  return fs
    .readdirSync(repoDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(repoDir, e.name, INDEX)))
    .map((e) => e.name)
    .sort()
}

/** The index of `name` at `ref`, or null when it did not exist there. */
function indexAt(repoDir, ref, name) {
  try {
    return JSON.parse(git(repoDir, ['show', `${ref}:${name}/${INDEX}`]))
  } catch {
    return null
  }
}

/** Package directories that held an index at `ref`. */
function packageDirsAt(repoDir, ref) {
  return git(repoDir, ['ls-tree', '-r', '--name-only', ref])
    .split(/\r?\n/)
    .filter((f) => /^[^/]+\/versions\.json$/.test(f))
    .map((f) => f.split('/')[0])
}

/** Package directories with any file changed between `baseRef` and the working tree. */
function changedPackages(repoDir, baseRef) {
  const names = new Set(packageDirs(repoDir))
  const changed = new Set()
  for (const line of git(repoDir, ['diff', '--name-only', baseRef, '--']).split(/\r?\n/)) {
    const top = line.split('/')[0]
    if (line.includes('/') && names.has(top)) changed.add(top)
  }
  return [...changed].sort()
}

/**
 * Run the gate. Returns the violations (empty when the PR may merge) and the packages it touched.
 *
 * @param {string} repoDir
 * @param {{ baseRef: string }} options
 * @returns {{ errors: string[], changed: string[] }}
 */
function verifyRepo(repoDir, { baseRef }) {
  const errors = []
  const changed = changedPackages(repoDir, baseRef)

  const present = new Set(packageDirs(repoDir))
  for (const name of [...new Set([...present, ...packageDirsAt(repoDir, baseRef)])].sort()) {
    // A package the PR deleted has no index now: every published version then reports as removed.
    const index = present.has(name)
      ? JSON.parse(fs.readFileSync(path.join(repoDir, name, INDEX), 'utf8'))
      : {}
    const entries = Array.isArray(index.versions) ? index.versions : []
    for (const entry of entries) {
      const file = path.join(repoDir, name, entry.file)
      if (!fs.existsSync(file)) {
        errors.push(
          `${name}/${entry.file}: missing (listed in ${name}/${INDEX} as ${entry.version})`,
        )
        continue
      }
      const actual = sha256(fs.readFileSync(file))
      if (actual !== entry.digest)
        errors.push(
          `${name}/${entry.file}: digest ${actual} does not match the index (${entry.digest})`,
        )
    }

    if (present.has(name) && changed.includes(name)) {
      if (index.name === undefined)
        errors.push(`${name}/${INDEX}: has no "name"; a package this PR changes must name itself`)
      else if (index.name !== name)
        errors.push(`${name}/${INDEX}: names "${index.name}" but lives in ${name}/`)
    }

    const before = indexAt(repoDir, baseRef, name)
    for (const old of before?.versions ?? []) {
      const now = entries.find((e) => e.version === old.version)
      if (!now) {
        errors.push(`${name} ${old.version}: removed from the index; a published version stays`)
      } else if (now.file !== old.file || now.digest !== old.digest) {
        errors.push(
          `${name} ${old.version}: the archive of an existing version changed; publish a new version instead`,
        )
      }
    }
  }
  return { errors, changed }
}

module.exports = { verifyRepo, changedPackages, packageDirs }
