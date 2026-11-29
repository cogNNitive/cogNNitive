const fs = require('fs')
const path = require('path')
const {
  familyOf,
  isExcludedPath,
  parseName,
  rawPathOfSidecar,
  sidecarPathOf,
} = require('./nn-core.generated.cjs')

/** The two folders whose raw files are sources. */
const SOURCE_ROOTS = ['sources/import', 'sources/conversations']

const toPosix = (p) => String(p).replace(/\\/g, '/')

/** Same directory, key and extension: the members of one write-once family. */
function familyKey(rel) {
  const f = familyOf(rel)
  return f ? JSON.stringify([f.dir, f.key, f.ext]) : null
}

/** Workspace-relative posix paths of every raw (non-sidecar) file under the source roots. */
function listSourceFiles(projectDir) {
  const out = []
  const walk = (rel) => {
    const abs = path.join(projectDir, rel)
    if (!fs.existsSync(abs)) return
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const entRel = `${rel}/${ent.name}`
      if (isExcludedPath(entRel)) continue
      if (ent.isDirectory()) walk(entRel)
      else if (ent.isFile() && parseName(ent.name).kind === 'file') out.push(entRel)
    }
  }
  for (const root of SOURCE_ROOTS) walk(root)
  return out
}

/**
 * Resolves the target to exactly one family key, or explains why it cannot.
 * A target is either an exact workspace-relative path under a source root, or a
 * source id (a basename such as `report.pdf`, or a family key such as `report`)
 * that names exactly one family. Nothing is ever matched by substring.
 */
function resolveFamily(projectDir, target, sources) {
  if (typeof target !== 'string' || target.trim() === '') {
    return { error: 'Refused: --unlink needs a source path or id; the target is empty.' }
  }
  let clean = toPosix(target.trim()).replace(/^\.\//, '')
  const raw = rawPathOfSidecar(clean)
  if (raw) clean = raw

  if (clean.includes('/')) {
    const normalized = path.posix.normalize(clean)
    if (normalized !== clean || !SOURCE_ROOTS.some((r) => clean.startsWith(`${r}/`))) {
      return { error: `Refused: "${target}" is not a path under ${SOURCE_ROOTS.join('/ or ')}/.` }
    }
    const abs = path.join(projectDir, clean)
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      return { error: `Refused: "${target}" is not a source file (directories are never removed).` }
    }
    const key = familyKey(clean)
    if (!key || !sources.includes(clean))
      return { error: `Refused: "${target}" is not a source file.` }
    return { key }
  }

  const parsed = parseName(clean)
  if (parsed.kind !== 'file' || !/[A-Za-z0-9]/.test(parsed.key)) {
    return { error: `Refused: "${target}" names no source.` }
  }
  const keys = new Set()
  for (const rel of sources) {
    const name = rel.slice(rel.lastIndexOf('/') + 1)
    const p = parseName(name)
    if (name === clean || (p.key === clean && p.kind === 'file')) keys.add(familyKey(rel))
  }
  if (keys.size === 0) return { error: `No source matches "${target}". Nothing was deleted.` }
  if (keys.size > 1) {
    const candidates = sources.filter((rel) => keys.has(familyKey(rel)))
    return {
      error: `Refused: "${target}" is ambiguous; give the exact path of one of:\n${candidates.map((c) => `  ${c}`).join('\n')}`,
    }
  }
  return { key: [...keys][0] }
}

/**
 * Removes one source family: its raw members and each member's sidecar. A dry
 * run (no `yes`) only lists what would go.
 *
 * @param {string} projectDir
 * @param {unknown} target exact path under sources/import|conversations, or a source id with one match
 * @param {{ yes?: boolean }} [options]
 * @returns {{ error?: string, matches: string[], deleted: string[] }} workspace-relative posix paths
 */
function unlinkSource(projectDir, target, options = {}) {
  const sources = listSourceFiles(projectDir)
  const { key, error } = resolveFamily(projectDir, target, sources)
  if (error) return { error, matches: [], deleted: [] }

  const matches = []
  for (const rel of sources.filter((r) => familyKey(r) === key).sort()) {
    matches.push(rel)
    if (fs.existsSync(path.join(projectDir, sidecarPathOf(rel)))) matches.push(sidecarPathOf(rel))
  }
  if (!options.yes) return { matches, deleted: [] }

  const deleted = []
  for (const rel of matches) {
    fs.unlinkSync(path.join(projectDir, rel))
    deleted.push(rel)
  }
  return { matches, deleted }
}

module.exports = { unlinkSource }
