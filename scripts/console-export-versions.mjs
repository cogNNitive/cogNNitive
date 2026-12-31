/**
 * scripts/console-export-versions.mjs, part of `export-console.mjs`.
 *
 * About dialog version data: the bluepriNNt version rows and the installation record.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import {
  repoRoot,
  req,
  consolePackagesDir,
  byCodeUnits,
  frontmatterOf,
} from './console-export-assets.mjs'

/**
 * The bluepriNNt version classifier the preflight already ships (`classifyAgainstCatalog`),
 * from the repo checkout or the installed skills. Null when neither is present.
 */
function loadVersionStatus() {
  const rel = join('skills', 'nn-preflight', 'scripts', 'lib', 'version-status.generated.cjs')
  for (const file of [join(repoRoot, rel), join(homedir(), '.agents', rel)]) {
    if (!existsSync(file)) continue
    try {
      return req(file)
    } catch {
      // A broken install reads as "no classifier": every bluepriNNt shows unknown.
    }
  }
  return null
}

/**
 * The bluepriNNt catalog: `$INNFO_CATALOG` when set (and nothing else), else the
 * domaiNN's own `specs/bluepriNNts/catalog.json` (the offline lookup nn-mcp uses too),
 * else the one beside the bluepriNNt packages.
 */
function loadBlueprintCatalog(consoleDir, root) {
  const files = process.env.INNFO_CATALOG
    ? [process.env.INNFO_CATALOG]
    : [
        join(root, 'specs', 'bluepriNNts', 'catalog.json'),
        join(consolePackagesDir(consoleDir), 'catalog.json'),
      ]
  for (const file of files) {
    if (!existsSync(file)) continue
    try {
      return JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      return null
    }
  }
  return null
}

/**
 * One row per bluepriNNt the exported models follow: the models that use it, the
 * pinned and latest versions and the catalog status. Only the versions of the
 * bluepriNNts in use are read, so the artifact changes only when one of them does.
 */
export function blueprintVersionRows(uses, consoleDir, root) {
  const lib = loadVersionStatus()
  const catalog = lib ? loadBlueprintCatalog(consoleDir, root) : null
  const byName = new Map()
  for (const use of uses) {
    const c = catalog
      ? lib.classifyAgainstCatalog(use.url || null, catalog)
      : { status: 'unknown', template: null, pinned: null, adopted: null, gap: null }
    const name = c.template || use.name
    if (!name) continue
    const row = byName.get(name) || {
      name,
      models: [],
      pinned: c.pinned || null,
      adopted: c.adopted || null,
      status: c.status,
      gap: c.gap || null,
    }
    if (row.models.indexOf(use.modelId) < 0) row.models.push(use.modelId)
    byName.set(name, row)
  }
  return {
    catalog: catalog ? 'available' : 'unavailable',
    blueprints: Array.from(byName.values()).sort((a, b) => byCodeUnits(a.name, b.name)),
  }
}

/**
 * The bluepriNNt the domaiNN's changesets follow (normally `changes`), read from each
 * changeset's own frontmatter, so the About dialog lists it like a model's bluepriNNt.
 */
export function changesetBlueprintUses(root, changesets) {
  const uses = []
  for (const cs of Array.isArray(changesets) ? changesets : []) {
    let fm = null
    try {
      fm = frontmatterOf(readFileSync(join(root, cs.path), 'utf8'))
    } catch {
      continue
    }
    const spec = fm && fm.parent_spec
    const name =
      spec && typeof spec === 'object' ? spec.name : typeof spec === 'string' ? spec : null
    if (!name) continue
    uses.push({ modelId: 'changes', name: String(name), url: (spec && spec.url) || null })
  }
  return uses
}

const INSTALL_KINDS = [
  ['skills', 'skill'],
  ['blueprints', 'bluepriNNt'],
  ['mcp', 'MCP server'],
  ['console', 'console'],
  ['cli', 'CLI'],
]

/**
 * What is installed, from the skills-manager state: `$INNFO_STATE_FILE` when set (and
 * nothing else), else the domaiNN's own `.agents/bootstrap-state.json`, else the user's.
 */
export function installationRecord(root) {
  const candidates = process.env.INNFO_STATE_FILE
    ? [['file', process.env.INNFO_STATE_FILE]]
    : [
        ['domain', join(root, '.agents', 'bootstrap-state.json')],
        ['user', join(homedir(), '.agents', 'bootstrap-state.json')],
      ]
  for (const [scope, file] of candidates) {
    if (!existsSync(file)) continue
    let state
    try {
      state = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      continue
    }
    const components = []
    for (const [key, kind] of INSTALL_KINDS) {
      const section = state && typeof state[key] === 'object' && state[key] ? state[key] : {}
      for (const name of Object.keys(section).sort(byCodeUnits)) {
        const entry = section[name] || {}
        components.push({
          kind,
          name,
          version: entry.version || (entry.commit ? String(entry.commit).slice(0, 7) : null),
          updatedAt: entry.updated_at ? String(entry.updated_at).slice(0, 10) : null,
        })
      }
    }
    return { scope, components }
  }
  return null
}

export function parseConsoleCdnRef(bundleText) {
  const m = bundleText && bundleText.match(/\bVersion (\d+\.\d+\.\d+)\./)
  return m ? `nn-console-v${m[1]}` : null
}
