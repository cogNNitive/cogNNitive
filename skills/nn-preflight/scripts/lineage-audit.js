#!/usr/bin/env node

/**
 * skills/nn-preflight/scripts/lineage-audit.js
 *
 * Tier-3 workspace template upgrade detection for the cogNNitive ecosystem.
 * Read-only: it inspects a workspace, classifies every Level-3 model against the
 * published Level-2 template catalog, and reports — it never mutates anything.
 *
 * Classification of a model's pinned template against the catalog `adopted`
 * version (highest published blueprint_version for that blueprint name):
 *
 *   current            — pinned == adopted
 *   upgrade-available  — pinned < adopted (gap reported as major/minor/patch)
 *   ahead              — pinned > adopted
 *   unlisted           — template name or version not in the catalog
 *   unpinned           — model has no resolvable parent_spec.url
 *
 * Consumed by preflight-check.js (--workspace-dir). Available upgrades are
 * informational and NEVER flip the preflight exit code to a blocker.
 *
 * CLI:
 *   node lineage-audit.js --workspace-dir <dir> [--catalog-file <catalog.json>] [--json]
 */

const fs = require('fs')
const path = require('path')
const { parseFrontmatter, parseFocusedYaml } = require('./lib/yaml-lite')
// Single classifier for the whole ecosystem: the primitives are bundled from
// nn-core (AD-2) by scripts/build-preflight-primitives.mjs and drift-guarded
// by scripts/verify.js step 11. No private copy may live here.
const {
  parseSemVer,
  gapKind,
  compareVersions,
  parsePinnedUrl,
  parseUnversionedBlueprintName,
  classifyAgainstCatalog,
} = /** @type {any} */ (require('./lib/version-status.generated.cjs'))
// Model identity is the naming contract's (bundled from nn-core, same drift guard).
const { isNNName, isSidecarName } = /** @type {any} */ (
  require('./lib/naming-contract.generated.cjs')
)

const SCAN_SKIP_DIRS = new Set([
  '.git',
  '.backup',
  '.spec-cache',
  'node_modules',
  'dist',
  'backups',
  'archive',
  'sources',
  'conversations',
  'artifacts',
  'procedures',
  'specs',
  'templates',
  'changes',
])

/** Recursive walk for `_NN.md` documents (sidecars excluded), skipping noise/staging dirs. */
function walkModels(dir, files) {
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.') || SCAN_SKIP_DIRS.has(entry.name)) continue
      walkModels(path.join(dir, entry.name), files)
    } else if (entry.isFile() && isNNName(entry.name) && !isSidecarName(entry.name)) {
      files.push(path.join(dir, entry.name))
    }
  }
}

/**
 * Every `_NN.md` document of the workspace (sidecars and staging dirs excluded)
 * with its parsed frontmatter. `fm` is `{}` when the frontmatter cannot be read
 * or parsed; `parseError` then says why. Model discovery and the domaiNN audit
 * both read the workspace through this one walk.
 */
function readNNDocuments(workspaceDir) {
  const files = []
  walkModels(workspaceDir, files)
  const docs = []
  for (const file of files) {
    let content
    try {
      content = fs.readFileSync(file, 'utf-8')
    } catch {
      continue
    }
    let fm
    let parseError = null
    try {
      fm = parseFocusedYaml(parseFrontmatter(content)) || {}
    } catch (err) {
      fm = {}
      parseError = err && err.message ? err.message : String(err)
    }
    docs.push({
      file,
      rel: path.relative(workspaceDir, file).replace(/\\/g, '/'),
      fm,
      parseError,
    })
  }
  return docs
}

/** Discover Level-3 models in the workspace (models/ + root, recursively). */
function discoverModels(workspaceDir) {
  return readNNDocuments(workspaceDir)
    .filter((doc) => String(doc.fm.level) === '3')
    .map((doc) => ({
      file: doc.file,
      rel: doc.rel,
      parentUrl: (doc.fm.parent_spec && doc.fm.parent_spec.url) || doc.fm.spec_url || null,
      // The pin the engine actually enforces. `parent_spec.url` points at the blueprint
      // document and is identical for every model in a domain, so classifying on it alone
      // reports every model as current. `blueprint_version` is what `produce` refuses on
      // and what the skew diagnostic groups by, so it is the pin this audit must read.
      blueprintVersion:
        typeof doc.fm.blueprint_version === 'string' && doc.fm.blueprint_version.trim()
          ? doc.fm.blueprint_version.trim()
          : null,
    }))
}

/**
 * The version the catalog adopts for the blueprint a model names, or null. The model URL
 * only identifies the blueprint; the adopted version is the catalog entry.
 */
function adoptedFor(parentUrl, catalog) {
  const pinned = parentUrl ? parsePinnedUrl(parentUrl) : null
  const name =
    (pinned && pinned.name) || (parentUrl ? parseUnversionedBlueprintName(parentUrl) : null)
  if (!name || !catalog || !catalog.blueprints) return null
  const key = Object.keys(catalog.blueprints).find((k) => k.toLowerCase() === name.toLowerCase())
  const entry = key ? catalog.blueprints[key] : null
  return entry && typeof entry.adopted === 'string' && parseSemVer(entry.adopted)
    ? entry.adopted
    : null
}

/**
 * The provenance a model is classified with when no caller supplies one: its own
 * `blueprint_version` is the installed pin and the catalog's adopted version is the target.
 * The URL is the same for the whole domaiNN, so without the pin every model reads as
 * `current` and a domain sits several versions behind while the audit reports nothing to do.
 * Both `scanWorkspaceUpgrades` and `planUpgrade` classify through this, so the report and the
 * plan cannot disagree (issue #1578). Undefined when the model carries no pin: the URL decides.
 */
function pinProvenance(model, catalog) {
  return model.blueprintVersion
    ? { installed: model.blueprintVersion, published: adoptedFor(model.parentUrl, catalog) }
    : undefined
}

/**
 * Where the globally installed bluepriNNt packages live. Hydration sources only this store,
 * so it is what a domaiNN's copy must still match (issue #1490).
 */
function globalBlueprintsDir() {
  return (
    process.env.INNFO_GLOBAL_DIR || path.join(require('os').homedir(), '.agents', 'bluepriNNts')
  )
}

/**
 * Mirror of nn-core's `isExcludedPackageMember` / `packageCopyFilter`: a package member an
 * installed copy never carries (a `samples/` folder, a `V_x/` folder, dotfiles, node_modules)
 * is not part of what hydration copies and must not count as a difference (issue #1490).
 */
function isExcludedPackageMember(rel) {
  const parts = rel.split('/')
  if (parts.some((p) => p.startsWith('.') || p === 'node_modules')) return true
  if (parts.some((p) => p.toLowerCase() === 'samples')) return true
  return parts.length === 1 && /^V_\d/i.test(parts[0])
}

/** Every file under `dir` as `rel -> sha256`, mirroring the lock's digest rules. */
function digestDir(dir) {
  const out = {}
  const walk = (current) => {
    let entries
    try {
      entries = fs.readdirSync(current, { withFileTypes: true })
    } catch (_) {
      return
    }
    for (const entry of entries) {
      const abs = path.join(current, entry.name)
      const rel = path.relative(dir, abs).split(path.sep).join('/')
      if (rel === '.blueprint-lock.json' || entry.name.includes('.staging-')) continue
      if (isExcludedPackageMember(rel)) continue
      if (entry.isDirectory()) walk(abs)
      else if (entry.isFile()) {
        try {
          out[rel] = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex')
        } catch (_) {
          // A file that vanished between listing and reading is not a digest.
        }
      }
    }
  }
  walk(dir)
  return out
}

/**
 * The vault version folders holding an installed package, highest first. A flat install
 * (no version folder) is the package dir itself.
 */
function installedVersionDirs(pkgDir) {
  let entries
  try {
    entries = fs.readdirSync(pkgDir, { withFileTypes: true })
  } catch (_) {
    return []
  }
  const versions = entries
    .filter((e) => e.isDirectory() && /^V_\d+-\d+-\d+$/i.test(e.name))
    .map((e) => e.name)
    .sort(compareVersions)
  if (versions.length === 0) return [pkgDir]
  return versions.reverse().map((v) => path.join(pkgDir, v))
}

/**
 * The version a package dir holds: its `V_x-y-z` folder name, or, for a flat install
 * (the package dir itself), the `version` its `blueprint.json` declares (issue #1503).
 */
function installedDirVersion(dir) {
  const base = path.basename(dir)
  if (/^V_\d+-\d+-\d+$/i.test(base)) return base
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'blueprint.json'), 'utf-8')).version || null
  } catch (_) {
    return null
  }
}

/**
 * BluepriNNts whose installed package changed under the SAME version the domaiNN locked,
 * so a version-only audit calls the copy current while its assets are stale (issue #1490).
 * Keyed by lowercase blueprint name; the value names the differing files.
 *
 * @param {string} workspaceDir
 * @returns {Map<string, string[]>}
 */
function contentStaleBlueprints(workspaceDir) {
  const stale = new Map()
  const lockFile = path.join(workspaceDir, 'specs', 'bluepriNNts', '.blueprint-lock.json')
  let installed = {}
  try {
    installed = JSON.parse(fs.readFileSync(lockFile, 'utf-8')).blueprints || {}
  } catch (_) {
    return stale
  }
  const store = globalBlueprintsDir()
  for (const [name, record] of Object.entries(installed)) {
    const recorded = record && record.digests
    if (!recorded || Object.keys(recorded).length === 0) continue
    const dir = installedVersionDirs(path.join(store, name)).find(
      (d) => record.version && installedDirVersion(d) === record.version,
    )
    if (!dir) continue
    const current = digestDir(dir)
    const differing = []
    for (const rel of Object.keys(recorded)) {
      if (isExcludedPackageMember(rel)) continue
      if (!(rel in current)) differing.push(`${rel} (missing)`)
      else if (current[rel] !== recorded[rel]) differing.push(`${rel} (modified)`)
    }
    for (const rel of Object.keys(current)) {
      if (!(rel in recorded)) differing.push(`${rel} (added)`)
    }
    if (differing.length > 0) stale.set(name.toLowerCase(), differing.sort())
  }
  return stale
}

/**
 * Classify every workspace model against the catalog.
 * `catalog` shape: { blueprints: { <name>: { name, adopted, versions: [{blueprint_version}] } } }
 *
 * Classification delegates to the shared `classifyAgainstCatalog` primitive
 * (bundled from nn-core) so the CLI, `nn-mcp` check_workspace, and the
 * editor all agree on one model's status. The `kind` field (bump gap) is
 * surfaced only for `upgrade-available` items, matching the pre-delegation
 * item shape.
 */
function scanWorkspaceUpgrades(workspaceDir, catalog, provenance) {
  const models = discoverModels(workspaceDir)
  const contentStale = contentStaleBlueprints(workspaceDir)
  const items = []
  const summary = {
    modelsScanned: models.length,
    current: 0,
    upgradeAvailable: 0,
    ahead: 0,
    unlisted: 0,
    unpinned: 0,
    contentStale: 0,
  }
  // Provenance is opt-in and additive: without it this scan is the catalog-only scan it
  // has always been. `provenanceFor(model)` returns the third argument as-is, so the one
  // precedence rule (in nn-core) decides, not the CLI.
  const provenanceFor = typeof provenance === 'function' ? provenance : null

  for (const model of models) {
    const cls = classifyAgainstCatalog(
      model.parentUrl,
      catalog,
      // When no explicit provenance is supplied, the model's own blueprint_version is the pin.
      provenanceFor ? provenanceFor(model) : pinProvenance(model, catalog),
    )

    if (cls.status === 'current') summary.current++
    else if (cls.status === 'upgrade-available') summary.upgradeAvailable++
    else if (cls.status === 'ahead') summary.ahead++
    else if (cls.status === 'unlisted') summary.unlisted++
    else if (cls.status === 'unpinned') summary.unpinned++

    const item = {
      type: 'template-upgrade',
      name: model.rel,
      status: cls.status,
      // DELIBERATE, not debt: `updateStatus` still maps the legacy
      // `upgrade-available` to `update-available`. This alias predates the
      // canonical rename in the 2026-11-05 domain-lineage-update change and was
      // kept, by maintainer decision, for consumers that parse the old value.
      // Do not "clean it up" — the test at lineage-audit.test.js:382 pins it.
      // Filed as audit residue in #1044 and resolved as kept-with-comment.
      updateStatus: cls.status === 'upgrade-available' ? 'update-available' : cls.status,
      template: cls.template,
      pinned: cls.pinned,
      adopted: cls.adopted,
      url: model.parentUrl,
    }
    if (cls.status === 'upgrade-available') item.kind = cls.gap
    if (cls.detail) item.detail = cls.detail
    // A version-only audit calls a same-version republication current; the installed package
    // moved under the locked version, so the domaiNN copy is stale without a version signal.
    const staleName = cls.template ? String(cls.template).toLowerCase() : null
    const staleFiles = staleName ? contentStale.get(staleName) : null
    if (staleFiles) {
      item.contentStale = true
      item.contentDetail = `${staleFiles.length} file(s) differ from the installed package: ${staleFiles.slice(0, 5).join(', ')}${staleFiles.length > 5 ? ', …' : ''}`
      summary.contentStale++
    }
    items.push(item)
  }

  return { summary, items, models }
}

/* ── Grouped upgrade plan (distributed-storage S4b, design A14) ─────────────
 *
 * A domaiNN upgrades ONE bluepriNNt version at a time, and every model pinning
 * that bluepriNNt moves in the same unit: repinning half of a bluepriNNt's
 * models is exactly the skew `check_domain` reports. The plan groups the
 * `upgrade-available` models by bluepriNNt, so an interactive upgrade asks one
 * question per group instead of one per model.
 *
 * The plan is pure and read-only. `planHash` covers every member path and its
 * current pin, so the apply phase can refuse a plan the workspace has outgrown
 * (a model added or repinned between planning and applying).
 */

const crypto = require('crypto')

/** Stable hash of the plan's shape: per unit, the blueprint, the target and every member pin. */
function hashPlan(units) {
  const shape = units.map((unit) => [
    unit.blueprint,
    unit.adopted,
    unit.members.map((m) => [m.path, m.pinned]),
  ])
  return crypto.createHash('sha256').update(JSON.stringify(shape)).digest('hex')
}

/**
 * One unit per bluepriNNt with at least one `upgrade-available` model.
 *
 * `pinned` lists every distinct pin inside the unit: more than one means the
 * domaiNN ALREADY carried a skew, which the plan reports first and resolves by
 * moving the whole group to the adopted version.
 */
function planUpgrade(workspaceDir, catalog) {
  const models = discoverModels(workspaceDir)
  const contentStale = contentStaleBlueprints(workspaceDir)
  const groups = new Map()
  for (const model of models) {
    const cls = classifyAgainstCatalog(model.parentUrl, catalog, pinProvenance(model, catalog))
    // A unit is the WHOLE bluepriNNt group, not just its stale members: consent
    // to upgrade a bluepriNNt has to cover every model that pins it, and a group
    // that already holds two pins is the skew this plan resolves.
    const staleHere = cls.template ? contentStale.has(String(cls.template).toLowerCase()) : false
    // A same-version republication leaves the version `current`; it is still work to do,
    // so the plan keeps the unit instead of reporting "nothing to upgrade" (issue #1490).
    if (cls.status !== 'upgrade-available' && cls.status !== 'current' && !staleHere) continue
    const key = String(cls.template ?? '').toLowerCase()
    const group = groups.get(key) ?? {
      blueprint: cls.template,
      adopted: cls.adopted,
      gap: cls.gap,
      members: [],
      pins: new Set(),
      upgradable: 0,
    }
    group.members.push({
      path: model.rel,
      pinned: cls.pinned,
      moves: cls.status === 'upgrade-available',
    })
    group.pins.add(cls.pinned)
    if (cls.status === 'upgrade-available') group.upgradable++
    // A same-version republication is work even though no pin moves.
    if (staleHere) {
      group.contentStale = true
      group.upgradable++
    }
    // The widest gap in the unit drives how loud the plan is.
    if (cls.status === 'upgrade-available' && cls.gap === 'major') group.gap = cls.gap
    groups.set(key, group)
  }

  const units = [...groups.values()]
    // A group whose every member is already adopted has nothing to plan.
    .filter((group) => group.upgradable > 0)
    .sort((a, b) => (a.blueprint < b.blueprint ? -1 : a.blueprint > b.blueprint ? 1 : 0))
    .map((group) => {
      const members = group.members
        .slice()
        .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      const pinned = [...group.pins].sort()
      return {
        blueprint: group.blueprint,
        adopted: group.adopted,
        gap: group.gap,
        count: members.length,
        pinned,
        // A same-version republication: re-hydrate rather than move a pin.
        ...(group.contentStale ? { contentStale: true } : {}),
        // A pre-existing skew inside the unit: reported first, resolved whole.
        skew: pinned.length > 1,
        members,
      }
    })
    .map((unit) => ({ ...unit, planHash: hashPlan([unit]) }))

  return { units, planHash: hashPlan(units) }
}

/** True when the workspace still matches the plan it was produced from. */
function isPlanFresh(plan, workspaceDir, catalog) {
  return planUpgrade(workspaceDir, catalog).planHash === plan.planHash
}

/**
 * Consent text. States the number of models in each unit, because consent to
 * "upgrade the bluepriNNt" is consent to touch every one of them.
 */
function describePlan(plan) {
  if (plan.units.length === 0) return 'No template upgrades are available.'
  const lines = []
  for (const unit of plan.units) {
    if (unit.skew) {
      lines.push(
        `SKEW: ${unit.blueprint} is pinned at ${unit.pinned.join(', ')}; the whole group moves to ${unit.adopted}.`,
      )
    }
    lines.push(
      `Upgrade ${unit.blueprint}: ${unit.count} model(s) ${unit.pinned.join(', ')} -> ${unit.adopted}`,
    )
    if (unit.contentStale) {
      lines.push(
        `  Content-stale: ${unit.blueprint} ${unit.adopted} was republished under the same version; re-hydrate it (hydrate_blueprint ${unit.blueprint}) and regenerate the console.`,
      )
    }
  }
  lines.push(`planHash ${plan.planHash}`)
  return lines.join('\n')
}

/**
 * The catalog an audit classifies against: the installed lock first, the catalog file second.
 *
 * A domain pins a blueprint by name and the lock records the version that name resolves to
 * (S1: pins resolve by bare name against the lock). A lock record therefore decides the
 * adopted version of its blueprint, and the catalog only fills in the names the lock does not
 * install. The lock is read where the installer writes it, `<root>/specs/bluepriNNts`.
 *
 * @param {string} workspaceDir
 * @param {any} catalogFile Parsed catalog, or null when none was given.
 * @returns {any} A catalog, or null when neither source knows a blueprint.
 */
function loadCatalog(workspaceDir, catalogFile) {
  const blueprints = {}
  const lockFile = path.join(workspaceDir, 'specs', 'bluepriNNts', '.blueprint-lock.json')
  let installed = {}
  try {
    installed = JSON.parse(fs.readFileSync(lockFile, 'utf-8')).blueprints || {}
  } catch (_) {
    // A missing or unreadable lock installs nothing; the catalog alone then decides.
  }
  for (const [name, record] of Object.entries(installed)) {
    const version = record && typeof record.version === 'string' ? record.version : null
    if (!version || !parseSemVer(version)) continue
    blueprints[name] = { name, adopted: version, versions: [{ blueprint_version: version }] }
  }
  // A lock names the version that is installed, not the ones before it. A model pinning an
  // older version of a locked blueprint pins a version that blueprint published, so it is
  // listed as history; a pin newer than the lock stays unlisted, which is what it is.
  const lockedByName = new Map(Object.keys(blueprints).map((k) => [k.toLowerCase(), blueprints[k]]))
  for (const model of lockedByName.size > 0 ? discoverModels(workspaceDir) : []) {
    const pin = model.parentUrl ? parsePinnedUrl(model.parentUrl) : null
    const entry = pin && lockedByName.get(String(pin.name).toLowerCase())
    if (!entry || compareVersions(pin.version, entry.adopted) >= 0) continue
    if (!entry.versions.some((v) => v.blueprint_version === pin.version)) {
      entry.versions.push({ blueprint_version: pin.version })
    }
  }
  if (!catalogFile && Object.keys(blueprints).length === 0) return null
  const base = catalogFile && catalogFile.blueprints ? catalogFile.blueprints : {}
  const lockedNames = new Set(Object.keys(blueprints).map((k) => k.toLowerCase()))
  const kept = Object.fromEntries(
    Object.entries(base).filter(([name]) => !lockedNames.has(name.toLowerCase())),
  )
  return { ...(catalogFile || {}), blueprints: { ...kept, ...blueprints } }
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag)
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : null
}

function main() {
  const isJson = process.argv.includes('--json')
  // `--audit-lineage` is the canonical flag; bare invocation already audits.
  const workspaceDir = getArg('--workspace-dir')
  const catalogFile = getArg('--catalog-file')

  if (!workspaceDir) {
    console.error(
      'Usage: node lineage-audit.js --workspace-dir <dir> [--catalog-file <catalog.json>] [--json] [--plan]',
    )
    process.exit(2)
  }

  let catalog
  try {
    catalog = loadCatalog(
      workspaceDir,
      catalogFile ? JSON.parse(fs.readFileSync(catalogFile, 'utf-8')) : null,
    )
  } catch (err) {
    if (isJson) {
      console.log(JSON.stringify({ status: 'ERROR', error: err.message }))
    } else {
      console.error(`lineage-audit: cannot read catalog: ${err.message}`)
    }
    process.exit(2)
  }
  if (!catalog) {
    console.error(
      'lineage-audit: no catalog: pass --catalog-file, or install blueprints so the domain lock records them',
    )
    process.exit(2)
  }

  const result = scanWorkspaceUpgrades(workspaceDir, catalog)
  if (isJson) {
    console.log(JSON.stringify(result, null, 2))
  } else {
    console.log(`Templates scanned: ${result.summary.modelsScanned} model(s)`)
    for (const item of result.items) {
      const arrow =
        item.status === 'upgrade-available'
          ? `${item.pinned} -> ${item.adopted} (${item.kind})`
          : item.status === 'current'
            ? item.pinned
            : item.detail || item.status
      console.log(`  [${item.status.toUpperCase()}] ${item.name} — ${arrow}`)
      if (item.contentStale) console.log(`    [CONTENT-STALE] ${item.contentDetail}`)
    }
  }

  // The grouped plan is OPT-IN and read-only: `--plan` answers "one unit per
  // bluepriNNt, and how many models does each move?" without changing what the
  // default invocation prints.
  if (process.argv.includes('--plan')) {
    const plan = planUpgrade(workspaceDir, catalog)
    if (isJson) console.log(JSON.stringify({ plan }, null, 2))
    else console.log(`\n${describePlan(plan)}`)
  }
}

if (require.main === module) {
  main()
}

module.exports = {
  parseSemVer,
  gapKind,
  compareVersions,
  parsePinnedUrl,
  discoverModels,
  readNNDocuments,
  loadCatalog,
  scanWorkspaceUpgrades,
  scanWorkspaceLineage: scanWorkspaceUpgrades,
  planUpgrade,
  isPlanFresh,
  describePlan,
  main,
}
