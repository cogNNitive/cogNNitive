/**
 * scripts/console-export-scan.mjs, part of `export-console.mjs`.
 *
 * Discovery: the scan diagnostics, the model files of a workspace, the installed bluepriNNt
 * packages and the domain index.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { readdir, readFile } from 'node:fs/promises'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, basename } from 'node:path'
import { createHash } from 'node:crypto'
import { payloadHelper, frontmatterOf, viewsLibOnce } from './console-export-assets.mjs'
import { writeExportWarning } from './console-export-output.mjs'

/* ── Scan diagnostics ──────────────────────────────────────────── */

// Every scan and console diagnostic reaches `writeExportWarning` through the sink its
// function takes (`onWarning`, or `warn` on the console writer). There is no second
// channel.

/**
 * The message for a filesystem failure during a scan, or null when nothing
 * failed: `ENOENT`/`ENOTDIR` mean "this optional path is not there", which is a
 * normal workspace (a domain without `evidence/`, a folder that was never
 * created). Every other code means part of the workspace exists but could not be
 * read, so the inventory would shrink in silence; name the path and operation.
 */
export function scanReadWarning(operation, target, err) {
  if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') return null
  return `cannot ${operation} ${target}: ${err?.code ?? err?.message ?? err}`
}

/** Recursively find every non-sidecar `*_NN.md` file under `dir`, skipping heavy dirs. */
async function findModelFiles(dir, onWarning = writeExportWarning) {
  const out = []
  // `tests` is skipped like the retired-vocabulary scan skips it: a blueprint's test
  // tree holds frozen golden fixtures written in retired grammar on purpose, and walking
  // it turns a fixture into a live Level-3 model (UNFROZEN_MODEL).
  const skip = new Set([
    'node_modules',
    '.git',
    '.cogNNitive',
    'artifacts',
    'dist',
    'docs',
    'tests',
  ])
  async function walk(d) {
    let entries
    try {
      entries = await readdir(d, { withFileTypes: true })
    } catch (err) {
      // A subtree that cannot be read would silently drop every model under it.
      const problem = scanReadWarning('read directory', d, err)
      if (problem) onWarning(problem)
      return
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        const next = join(d, e.name)
        if (skip.has(e.name)) continue
        await walk(next)
      } else if (
        e.isFile() &&
        payloadHelper.isNNName(e.name) &&
        !payloadHelper.isSidecarName(e.name)
      ) {
        out.push(join(d, e.name))
      }
    }
  }
  await walk(dir)
  return out
}

/**
 * Core-blueprint catalog documents the domain console surfaces as models for the
 * administrator: the Sources, Artifacts and Procedures catalogs. Expressed as an
 * EXPLICIT allowlist on purpose — the core blueprint set is a stable product
 * contract, so we do not key off the `catalog` role (which would also drag in
 * workspace documents). Add a name here only when a new core blueprint ships.
 *
 * The domain entrypoint (`domaiNN_NN.md`) is deliberately NOT included: its
 * structural elements (Workspace, Models) carry no `slug::`, and the console
 * model pipeline requires a frozen slug on every element — the same invariant
 * that governs every other model.
 */
const CONSOLE_CORE_BLUEPRINTS = new Set(['sources', 'artifacts', 'procedures'])

/** Blueprint name of a `parent_spec` name: trimmed, without a trailing `_V_x-y-z`, lowercased. */
export function coreBlueprintOf(parentSpecName) {
  // Deliberately a local copy of `parseSpecName`'s rule, not an import: the exporter
  // must keep loading when `console-views.mjs` is not next to it, which is the
  // distributed-asset-set case the CLI test pins. The parity with `parseSpecName` is
  // asserted by "one spec-name rule for both call sites" in test/console-views-lib.
  return String(parentSpecName || '')
    .trim()
    .replace(/_V_\d+-\d+-\d+$/i, '')
    .toLowerCase()
}

/**
 * A console model is a `knowledge` model or a procedure document, wherever it lives. See
 * `isConsoleModel` in the naming contract.
 *
 * On top of that, the administrator's core-blueprint catalogs are surfaced too
 * (same console mechanism as any other model): the allowlisted `catalog`-role
 * documents (Sources, Artifacts, Procedures). The core predicate filters these
 * out by role, so the console opts them back in here.
 */
function isModelDocument(relPath, content) {
  const frontmatter = frontmatterOf(content)
  // Notes without a YAML header are not models.
  if (!frontmatter) return false
  if (payloadHelper.isConsoleModel({ path: relPath, frontmatter })) return true
  const parentName = payloadHelper.parentSpecNameOf(frontmatter)
  const role = payloadHelper.roleOf({ path: relPath, parentSpecName: parentName })
  if (role === 'catalog') return CONSOLE_CORE_BLUEPRINTS.has(coreBlueprintOf(parentName))
  return false
}

function isLevel3(content) {
  const fm = frontmatterOf(content)
  const lvl = fm.level
  return lvl === undefined || Number(lvl) === 3
}

/** Workspace-relative members of the family `(dir, key, ext)`, via the core name contract. */
export async function familyMembers(rootDir, dir, key, ext) {
  let names
  try {
    names = await readdir(join(rootDir, dir))
  } catch {
    return []
  }
  return names
    .filter((n) => {
      const parsed = payloadHelper.parseName(n)
      return parsed.kind === 'file' && parsed.key === key && parsed.ext === ext
    })
    .map((n) => ({ path: `${dir}/${n}` }))
}

/** Deterministic hex slice of the SHA-256 of a string. */
export const hashSlice = (text, len) =>
  createHash('sha256').update(text, 'utf8').digest('hex').slice(0, len)

/* ── Model discovery ───────────────────────────────────────────── */

/**
 * The bluepriNNt packages this domaiNN installed: name -> pinned version (null when the lock
 * records none), as `specs/bluepriNNts/.blueprint-lock.json` lists them. A bluepriNNt under
 * `specs/bluepriNNts/` with no lock entry is one the domaiNN owns. A missing or unreadable lock
 * installs nothing, so every procedure stays listed.
 */
function installedBlueprintsOf(root) {
  try {
    const lock = JSON.parse(
      readFileSync(join(root, 'specs', 'bluepriNNts', '.blueprint-lock.json'), 'utf-8'),
    )
    const blueprints = lock && typeof lock.blueprints === 'object' ? lock.blueprints : null
    if (!blueprints || Array.isArray(blueprints)) return new Map()
    return new Map(
      Object.entries(blueprints).map(([name, entry]) => [
        name,
        entry && typeof entry.version === 'string' ? entry.version : null,
      ]),
    )
  } catch {
    return new Map()
  }
}

/**
 * Where a procedure document comes from, read from its location, the lock and the folder, never
 * from its title or the domaiNN's name: `domain` for a document of the domaiNN itself,
 * `blueprint` for one a bluepriNNt ships under `specs/bluepriNNts/<name>/procedures/` (or names
 * as `bluepriNNt:<name>/...`). A package procedure is `installed` whether the lock records the
 * release or the package was hydrated into the folder without one: both ship with the package,
 * so neither belongs to this domaiNN. It is the rule `list_blueprint_procedures` uses for
 * `source_template`: the owning folder.
 */
export function procedureOriginOf(file, packages) {
  const m =
    /^specs\/bluepriNNts\/([^/]+)\/procedures\//.exec(file) || /^bluepriNNt:([^/]+)\//.exec(file)
  if (!m) return { kind: 'domain' }
  const blueprint = m[1]
  if (!packages.has(blueprint)) return { kind: 'blueprint', blueprint, installed: false }
  const entry = packages.get(blueprint) ?? {}
  return {
    kind: 'blueprint',
    blueprint,
    installed: true,
    ...(entry.version ? { version: entry.version } : {}),
  }
}

/** The scheme a chain reports a bluepriNNt package scope with (`bluepriNNt:<name>`). */
const BLUEPRINT_SCOPE_PREFIX = 'bluepriNNt:'

/**
 * True for an entry the scope chain reports from a bluepriNNt package instead of from a
 * `parent_spec` catalog. Those are read by the same chain `domainProcedureEntries` walks and
 * already reach the console through `schema.procedures`, so listing them here too is what
 * turned every hydrated package procedure into a second, untitled row (#1527).
 */
export function isPackageScopeEntry(entry) {
  return String((entry && (entry.source || entry.scope)) || '').startsWith(BLUEPRINT_SCOPE_PREFIX)
}

/**
 * Everything under `specs/bluepriNNts/<name>/` that is a bluepriNNt package, however it got
 * there: a release the lock records (installed by the skills manager) or a hydration, which
 * writes the package into the folder with a `spec_NN.md` and no lock entry. A procedure of one
 * ships with the package, so it is not this domaiNN's procedure and the Procedures view does not
 * list it. A run that names one still reads it by path (`collectProcedureRuns`), so its graph is
 * drawn there.
 *
 * The lock entry and the folder are carried together because they answer different questions:
 * the lock names the release (`installed: true, version`) and the folder is what makes a
 * procedure a package's at all. A bluepriNNt with neither is the domaiNN's own.
 *
 * The folder alone is not enough: an owned bluepriNNt keeps its procedures under
 * `specs/bluepriNNts/<own>/procedures/` (that is the layout the view lists), so only a folder
 * that carries a package spec of the same name counts as a package beside the lock.
 */
export function packageBlueprintsOf(root) {
  const locked = installedBlueprintsOf(root)
  const packages = new Map()
  let entries = []
  try {
    entries = readdirSync(join(root, 'specs', 'bluepriNNts'), { withFileTypes: true })
  } catch {
    // No package folder: only a lock entry (an unusual layout) still names a package.
    entries = []
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    if (!existsSync(join(root, 'specs', 'bluepriNNts', entry.name, 'spec_NN.md'))) continue
    packages.set(entry.name, { version: locked.get(entry.name) ?? null })
  }
  for (const [name, version] of locked) {
    if (!packages.has(name)) packages.set(name, { version })
  }
  return packages
}

function isPackageProcedure(relPath, content, packages) {
  const m = /^specs\/bluepriNNts\/([^/]+)\/procedures\//.exec(relPath)
  if (!m || !packages.has(m[1])) return false
  const parentSpecName = payloadHelper.parentSpecNameOf(frontmatterOf(content))
  return payloadHelper.roleOf({ path: relPath, parentSpecName }) === 'procedure'
}

export async function loadModels(root, onWarning = writeExportWarning) {
  const { compareCodeUnits } = await viewsLibOnce()
  const models = []
  const files = await findModelFiles(root, onWarning)
  const installed = packageBlueprintsOf(root)
  for (const f of files) {
    const content = await readFile(f, 'utf-8')
    const relPath = relative(root, f).replace(/\\/g, '/')
    if (isPackageProcedure(relPath, content, installed)) continue
    if (isModelDocument(relPath, content) && isLevel3(content)) {
      const stem = payloadHelper.displayStem(basename(f))
      models.push({
        filePath: f,
        name: stem,
        content,
        fm: frontmatterOf(content),
      })
    }
  }
  models.sort((a, b) => compareCodeUnits(a.filePath, b.filePath))
  return models
}

/**
 * The domain index of `root` (nn-core `discoverDomainModels` + `buildDomainIndex`, as
 * nn-mcp's `buildNodeDomainIndex`): the single source of model ids. The declared
 * storage of each bluepriNNt comes from the schemas the export already resolved; a
 * bluepriNNt no exported model pins reads as declaring no storage (compact), the
 * non-strict reading, so resolving never touches the network.
 */
export async function buildExportDomainIndex(root, models, schemaResolutions) {
  const keyOf = (name, url) => `${name}\n${url ?? ''}`
  const declared = new Map()
  const declaredByName = new Map()
  for (const m of models) {
    const spec = (m.fm ?? frontmatterOf(m.content))?.parent_spec
    const name = typeof spec === 'string' ? spec : spec?.name
    if (typeof name !== 'string' || name === '') continue
    const url =
      spec && typeof spec === 'object' && typeof spec.url === 'string' ? spec.url : undefined
    const concepts = schemaResolutions.get(m)?.schema?.concepts || []
    const storage = new Map(concepts.filter((c) => c && c.storage).map((c) => [c.name, c.storage]))
    if (!declared.has(keyOf(name, url))) declared.set(keyOf(name, url), storage)
    if (!declaredByName.has(name)) declaredByName.set(name, storage)
  }
  const discovered = await payloadHelper.discoverDomainModels(root)
  return payloadHelper.buildDomainIndex(
    discovered.map((d) => d.input),
    ({ name, url }) => declared.get(keyOf(name, url)) ?? declaredByName.get(name) ?? new Map(),
  )
}
