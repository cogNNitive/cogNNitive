/**
 * scripts/lib/blueprint-layout.js
 *
 * Brings an installed bluepriNNts directory onto the current layout (S6):
 *
 *   current   <blueprintsDir>/<name>/spec_NN.md           one version, the installed one
 *   old       <blueprintsDir>/<name>/V_x-y-z/spec_NN.md   one directory per version
 *
 * It also moves out the two meta-specifications that were installed as if they were
 * blueprints. `defiNNition` and `iNNfo` are the ancestors every blueprint resolves up to; they
 * live flat in `<root>/specs/`, next to `bluepriNNts/`.
 *
 * Nothing is deleted. A version that is not kept, and a directory that was moved out, go to
 * `<blueprintsDir>/.legacy-layout/` so the maintainer can still read them; a dot directory is
 * invisible to the resolver and the lock. A unit the lock records is never touched: its recorded
 * digests describe the files where they are.
 */

'use strict'

const fs = require('fs')
const path = require('path')

const { readLock, parseVersion, compareVersions } = require('./blueprint-provenance.js')

const LEGACY_DIR = '.legacy-layout'
const VERSION_DIR = /^V_\d+-\d+-\d+$/
const ANCESTORS = new Set(['definnition', 'innfo'])

/** @param {string} dir @returns {fs.Dirent[]} */
function subdirs(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory())
  } catch (_) {
    return []
  }
}

/** Moves `from` to `<legacy>/<rel>`, never overwriting what is already kept there. */
function keepAside(blueprintsDir, rel, from) {
  let dest = path.join(blueprintsDir, LEGACY_DIR, rel)
  for (let n = 2; fs.existsSync(dest); n += 1) {
    dest = path.join(blueprintsDir, LEGACY_DIR, `${rel}.${n}`)
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.renameSync(from, dest)
}

/** The `spec_version` a meta-specification declares, or null. */
function declaredSpecVersion(specFile) {
  try {
    const head = fs.readFileSync(specFile, 'utf-8').slice(0, 2000)
    const match = /^spec_version:\s*["']?(V_\d+-\d+-\d+)["']?\s*$/m.exec(head)
    return match ? match[1] : null
  } catch (_) {
    return null
  }
}

/**
 * Flattens one unit onto its highest version. Returns the migration, or why it was skipped.
 * @returns {{ migrated: { name: string, version: string, kept: string[] } } | { skipped: { name: string, reason: string } } | null}
 */
function flattenUnit(blueprintsDir, name, locked) {
  const unit = path.join(blueprintsDir, name)
  const versions = subdirs(unit).filter((e) => VERSION_DIR.test(e.name))
  if (versions.length === 0) return null
  if (locked.has(name)) return { skipped: { name, reason: 'the lock records this unit' } }
  if (fs.existsSync(path.join(unit, 'spec_NN.md'))) {
    return { skipped: { name, reason: 'already has the current layout beside its version dirs' } }
  }

  const best = versions
    .map((e) => e.name)
    .filter((v) => parseVersion(v) && fs.existsSync(path.join(unit, v, 'spec_NN.md')))
    .sort((a, b) => compareVersions(b, a))[0]
  if (!best) return { skipped: { name, reason: 'no version dir holds a spec_NN.md' } }

  const source = path.join(unit, best)
  const children = fs.readdirSync(source)
  const clash = children.find((child) => fs.existsSync(path.join(unit, child)))
  if (clash) return { skipped: { name, reason: `${clash} exists beside the version dirs` } }

  for (const child of children) fs.renameSync(path.join(source, child), path.join(unit, child))
  fs.rmdirSync(source)
  const kept = []
  for (const other of versions) {
    if (other.name === best) continue
    keepAside(blueprintsDir, path.join(name, other.name), path.join(unit, other.name))
    kept.push(other.name)
  }
  return { migrated: { name, version: best, kept } }
}

/**
 * @param {string} blueprintsDir
 * @returns {{ migrated: Array<{ name: string, version: string, kept: string[] }>, ancestors: Array<{ name: string, file: string }>, skipped: Array<{ name: string, reason: string }> }}
 */
function migrateBlueprintLayout(blueprintsDir) {
  const result = { migrated: [], ancestors: [], skipped: [] }
  if (!fs.existsSync(blueprintsDir)) return result
  const lock = readLock(blueprintsDir)
  // An unreadable lock cannot say which units it manages, so nothing is moved.
  if (!lock.ok) return result
  const locked = new Set(Object.keys(lock.blueprints))
  const specsDir = path.dirname(blueprintsDir)
  const keepsAncestors =
    path.basename(blueprintsDir) === 'bluepriNNts' && path.basename(specsDir) === 'specs'

  for (const entry of subdirs(blueprintsDir)) {
    if (entry.name.startsWith('.')) continue
    const flat = flattenUnit(blueprintsDir, entry.name, locked)
    if (flat && 'migrated' in flat) result.migrated.push(flat.migrated)
    if (flat && 'skipped' in flat) result.skipped.push(flat.skipped)

    if (!ANCESTORS.has(entry.name.toLowerCase()) || !keepsAncestors || locked.has(entry.name)) {
      continue
    }
    const version = declaredSpecVersion(path.join(blueprintsDir, entry.name, 'spec_NN.md'))
    if (!version) continue
    const file = `${entry.name}_${version}_NN.md`
    const target = path.join(specsDir, file)
    if (!fs.existsSync(target)) {
      fs.copyFileSync(path.join(blueprintsDir, entry.name, 'spec_NN.md'), target)
    }
    keepAside(blueprintsDir, entry.name, path.join(blueprintsDir, entry.name))
    result.ancestors.push({ name: entry.name, file })
  }
  return result
}

module.exports = { migrateBlueprintLayout, LEGACY_DIR }
