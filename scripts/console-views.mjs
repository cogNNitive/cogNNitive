/**
 * scripts/console-views.mjs
 *
 * Exporter side of console view discovery and inlining (change
 * 2026-10-09-domain-console-views). A view is a classic script that calls the
 * `registerView` injected by the wrapper emitted here; its id is the file slug.
 *
 * Discovery by convention, no manifest:
 *   bluepriNNt views  <pkg>/assets/console-view-<slug>.js, one pkg per parent_spec base
 *   domaiNN views     <domainRoot>/consoles/views/<slug>.js
 * BluepriNNt views are FLAT under `assets/` (prefix `console-view-`) because the MCP
 * installer's fetchSubdir('assets') copies files only, never nested directories, so a
 * deeply nested `assets/consoles/views/` does not survive an install.
 * An app (experimental) is a view too: `<pkg>/apps/<app-id>/app.json` + `view.js` in a
 * bluepriNNt package. Its view.js is inlined inside a function the runtime calls only after
 * the user approved the app (never at page load), behind the consent wrapper
 * `nnApps.registrar`; `discoverViews` returns apps and views in one list.
 * Everything here is trusted domain-owner code and runs with full page access;
 * the header comment written by `viewsHeader` lets a reviewer see what is included.
 */

import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { Script } from 'node:vm'

// Mirrors nn-runtime.js (VIEW_ID_RE, RESERVED_VIEW_IDS); a test keeps them in step.
export const VIEW_ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const RESERVED_VIEW_IDS = [
  'explorer',
  'unified-explorer',
  'structure',
  'matrices',
  'review',
  'navigator',
  'alerts',
]

const DOMAIN_VIEWS_SUBPATH = ['consoles', 'views']
const DOMAIN_SHEET_SUBPATH = ['consoles', 'sheets']
const BLUEPRINT_VIEWS_SUBPATH = ['assets']
const BLUEPRINT_APPS_SUBPATH = ['apps']
const BLUEPRINT_VIEW_PREFIX = 'console-view-'
// BluepriNNt sheets are flat under `assets/` for the same reason views are: the MCP
// installer copies files only, so a nested folder does not survive an install.
const BLUEPRINT_SHEET_PREFIX = 'console-sheet-'
const HASH_DISPLAY_LENGTH = 12

// A spec base or blueprint folder name: it becomes one path segment, so no separator,
// no dot-dot and no absolute path can pass.
export const SPEC_BASE_RE = /^[A-Za-z0-9_-]+$/
// One rule for every spec-name caller: the `_V_x-y-z` suffix is matched in any case, and
// surrounding whitespace is never part of a name.
const SPEC_VERSION_RE = /^(.+?)_(V_\d+-\d+-\d+)$/i
// A version folder hydrate_blueprint writes inside a package: `V_0-9-0`.
const VERSION_DIR_RE = /^V_(\d+)-(\d+)-(\d+)$/i

/** Version folder names, highest first (numeric, so V_0-10-0 outranks V_0-9-0). */
function compareVersionDirsDesc(a, b) {
  const pa = VERSION_DIR_RE.exec(a).slice(1).map(Number)
  const pb = VERSION_DIR_RE.exec(b).slice(1).map(Number)
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pb[i] - pa[i]
  return compareCodeUnits(a, b)
}

/**
 * `metrics_V_0-4-1` -> `{ base: 'metrics', version: 'V_0-4-1' }`. The base keeps its case
 * (blueprint folders such as `TestLab` and `domaiNN` are not lowercase); a caller that
 * compares against lowercase keys lowercases it itself.
 */
export function parseSpecName(name) {
  const text = String(name ?? '').trim()
  const m = SPEC_VERSION_RE.exec(text)
  return m ? { base: m[1], version: m[2] } : { base: text, version: null }
}

/** View directories for one parent_spec, in priority order; the first that holds views wins. */
export function viewRootCandidates({
  domainRoot,
  specName,
  packagesDir,
  subpath = BLUEPRINT_VIEWS_SUBPATH,
}) {
  const { base, version } = parseSpecName(specName)
  // The base becomes a path segment: a name like `../../x` must never reach `join`.
  if (!SPEC_BASE_RE.test(base)) {
    throw new Error(
      `parent_spec "${specName}" is not a valid name: the part before the version may only use letters, digits, "_" and "-"`,
    )
  }
  const tier1 = join(domainRoot, 'specs', 'bluepriNNts', base)
  return [
    ...(version ? [join(tier1, version, ...subpath)] : []),
    join(tier1, ...subpath),
    join(packagesDir, base, ...subpath),
  ]
}

async function dirExists(dir) {
  try {
    return (await stat(dir)).isDirectory()
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return false
    throw err
  }
}

/**
 * Code-unit string order. Every list this lib orders uses it (and so does the exporter,
 * through this export): the result never depends on the machine's locale.
 */
export const compareCodeUnits = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** Directory entries, or null when the folder is absent (never for a permission error). */
async function listEntries(dir) {
  try {
    return await readdir(dir, { withFileTypes: true })
  } catch (err) {
    // Only "there is nothing there" means "no views"; permission or I/O errors must surface.
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null
    throw err
  }
}

/**
 * Every folder a package's `subpath` (`assets` for views, `apps` for apps) may come from, in
 * priority order. ONE policy for views and apps, so the views and the apps of one bluepriNNt
 * never come from different versions. It is the policy the views path already had (and its
 * tests pin: models on different versions must surface a conflict, never adopt each other's
 * folder silently):
 *   - a parent_spec that names a version: that exact installed version, then the flat package
 *     folder, then the shared packages folder. A version that is not installed does NOT fall
 *     back to another installed version;
 *   - a bare base (a model without a version, or a package installed but not yet referenced):
 *     the installed version folders highest first (V_0-10-0 before V_0-9-0), then the flat
 *     folder, then the shared packages folder.
 */
async function packageRootCandidates({ domainRoot, specName, packagesDir, subpath }) {
  const candidates = viewRootCandidates({ domainRoot, specName, packagesDir, subpath })
  const { base, version } = parseSpecName(specName)
  if (version) return candidates
  const pkgDir = join(domainRoot, 'specs', 'bluepriNNts', base)
  const versions = ((await listEntries(pkgDir)) ?? [])
    .filter((child) => child.isDirectory() && VERSION_DIR_RE.test(child.name))
    .map((child) => child.name)
    .sort(compareVersionDirsDesc)
  return [...versions.map((v) => join(pkgDir, v, ...subpath)), ...candidates]
}

/**
 * `{ name, slug, dataName }` for every view file in a listing. BluepriNNt roots are flat
 * `assets/` folders, so only `console-view-<slug>.js` counts; domaiNN roots take every `*.js`.
 *
 * A view may ship a sibling `<view>.data.mjs` exporting `collect()` (decision A12). It is
 * not inlined as a view: it runs at export time, in node.
 */
function viewFiles(dir, entries, blueprint) {
  const files = []
  const dataNames = new Set(
    entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.data.mjs'))
      .filter((entry) => !blueprint || entry.name.startsWith(BLUEPRINT_VIEW_PREFIX))
      .map((entry) => entry.name),
  )
  const cssNames = new Set(
    entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.css'))
      .filter((entry) => !blueprint || entry.name.startsWith(BLUEPRINT_VIEW_PREFIX))
      .map((entry) => entry.name),
  )
  const claimed = new Set()
  const claimedCss = new Set()
  for (const entry of entries) {
    if (!entry.name.endsWith('.js') || entry.name.endsWith('.data.mjs')) continue
    if (blueprint && !entry.name.startsWith(BLUEPRINT_VIEW_PREFIX)) continue
    if (entry.isSymbolicLink()) {
      throw new Error(
        `${join(dir, entry.name)} is a symbolic link; symlinked views are not supported, copy the file instead`,
      )
    }
    if (entry.isFile()) {
      const stem = entry.name.slice(0, -'.js'.length)
      const slug = blueprint ? entry.name.slice(BLUEPRINT_VIEW_PREFIX.length, -'.js'.length) : stem
      const dataName = `${stem}.data.mjs`
      if (dataNames.has(dataName)) claimed.add(dataName)
      const cssName = `${stem}.css`
      if (cssNames.has(cssName)) claimedCss.add(cssName)
      files.push({
        name: entry.name,
        slug,
        dataName: dataNames.has(dataName) ? dataName : null,
        cssName: cssNames.has(cssName) ? cssName : null,
      })
    }
  }
  const orphans = [...dataNames].filter((name) => !claimed.has(name)).sort(compareCodeUnits)
  if (orphans.length > 0) {
    throw new Error(
      `${join(dir, orphans[0])} has no matching view: a view's data module must sit next to ` +
        `console-view-<slug>.js and be named console-view-<slug>.data.mjs`,
    )
  }
  const orphanCss = [...cssNames].filter((name) => !claimedCss.has(name)).sort(compareCodeUnits)
  if (orphanCss.length > 0) {
    throw new Error(
      `${join(dir, orphanCss[0])} has no matching view: a view's stylesheet must sit next to ` +
        (blueprint
          ? `console-view-<slug>.js and be named console-view-<slug>.css`
          : `<slug>.js and be named <slug>.css`),
    )
  }
  return files.sort((a, b) => compareCodeUnits(a.name, b.name))
}

// A second view a file registers, read from the file's own text. This scans raw text on
// purpose (the shapes it accepts are pinned by a test table); the id it captures still has
// to be one the runtime registrar accepts for this file, which is what makes it a view.
const SECONDARY_VIEW_ID = /registerView\s*\(\s*\{[\s\S]*?\bid\s*:\s*['"]([a-z0-9-]+)['"]/g

/**
 * True when a file whose slug is `slug` really registers `extraId` as a second view.
 * `registrar` in nn-runtime.js accepts a declared id only when it is the file slug or
 * starts with `slug-` and rejects everything else at boot, so any other id is not a view
 * this export can offer. The `slug-` prefix plus the capture class above imply VIEW_ID_RE,
 * and the runtime refuses reserved ids too.
 */
function isRegistrableSecondaryId(slug, extraId) {
  return (
    Boolean(extraId) &&
    extraId !== slug &&
    extraId.startsWith(`${slug}-`) &&
    !RESERVED_VIEW_IDS.includes(extraId)
  )
}

async function readViews(dir, files, origin, sourcePrefix) {
  const views = []
  for (const { name, slug, dataName, cssName } of files) {
    const id = slug
    const source = `${sourcePrefix}/${name}`
    if (!VIEW_ID_RE.test(id)) {
      throw new Error(
        `invalid view id "${id}" from ${source}: the file name must be a slug of lowercase alphanumerics and hyphens`,
      )
    }
    if (RESERVED_VIEW_IDS.includes(id)) throw new Error(`view id "${id}" is reserved (${source})`)
    const code = await readFile(join(dir, name), 'utf8')
    assertClassicScript(code, source)
    const css = cssName ? await readFile(join(dir, cssName), 'utf8') : null
    // Hashed once: one file is one artifact, however many views it registers.
    const sha256 = createHash('sha256').update(code, 'utf8').digest('hex')
    const entry = {
      origin,
      source,
      code,
      sha256,
      ...(dataName ? { dataPath: join(dir, dataName) } : {}),
      ...(css !== null ? { css } : {}),
    }
    views.push({ id, ...entry })
    for (const match of code.matchAll(SECONDARY_VIEW_ID)) {
      if (isRegistrableSecondaryId(id, match[1])) views.push({ id: match[1], ...entry })
    }
  }
  return views
}

/**
 * Warns, naming the offending file and the name the convention expects, when a
 * bluepriNNt `assets/` folder holds `.js` files that are not views. BluepriNNt views are
 * flat and prefixed, so a bare `timeline.js` is never discovered and the export otherwise
 * succeeds with that folder contributing nothing.
 */
function warnNonViewFiles(dir, entries, onWarning) {
  const strays = entries
    .filter(
      (entry) => entry.isFile() && entry.name.endsWith('.js') && !entry.name.endsWith('.data.mjs'),
    )
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith(BLUEPRINT_VIEW_PREFIX))
    .sort(compareCodeUnits)
  if (strays.length === 0) return
  const stem = strays[0].slice(0, -'.js'.length)
  onWarning(
    `${strays.map((name) => join(dir, name)).join(', ')} ${strays.length === 1 ? 'is' : 'are'} not a console view: ` +
      `a bluepriNNt view must be named console-view-<slug>.js, for example ` +
      `${join(dir, `${BLUEPRINT_VIEW_PREFIX}${stem}.js`)}, so this folder contributes no views`,
  )
}

// ---- Apps (experimental) ---------------------------------------------------------------

/** Weakest to strongest; mirrors PERMISSION_LEVELS in console/nn-apps.js (a test keeps them in step). */
export const APP_PERMISSION_LEVELS = ['read', 'modify', 'delete']
const APP_RUNTIMES = ['browser']
const APP_CONFIG_TYPES = ['string', 'folder']
const APP_KEYS = ['id', 'name', 'description', 'runtime', 'permissions', 'config']
const CONFIG_KEY_RE = /^[A-Za-z][A-Za-z0-9_]*$/
// Mirrors RESERVED_FOLDER in console/nn-apps.js: the console's own data, never an app folder.
const RESERVED_APP_FOLDER = '.cognnitive'
const isReservedFolder = (value) => {
  const first = String(value)
    .trim()
    .split(/[\\/]+/)
    .find((part) => part !== '' && part !== '.')
  return first !== undefined && first.replace(/[. ]+$/, '').toLowerCase() === RESERVED_APP_FOLDER
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isText = (v) => typeof v === 'string' && v.trim() !== ''

/**
 * Everything wrong with an app.json, one message per problem (empty when valid). The folder
 * VALUE rule (relative, no `..`) is enforced by the browser resolver, not here: a manifest
 * default is only data, and the resolver is the one place that decides what a path means.
 */
export function appManifestProblems(app) {
  if (!isPlainObject(app)) return ['app.json must be a JSON object']
  const problems = []
  for (const key of Object.keys(app)) {
    if (!APP_KEYS.includes(key)) problems.push(`unknown key "${key}"`)
  }
  if (typeof app.id !== 'string' || !VIEW_ID_RE.test(app.id)) {
    problems.push('id must be a slug of lowercase alphanumerics and hyphens')
  } else if (RESERVED_VIEW_IDS.includes(app.id)) {
    problems.push(`id "${app.id}" is reserved`)
  }
  if (!isText(app.name)) problems.push('name must be a non-empty string')
  if (!isText(app.description)) problems.push('description must be a non-empty string')
  if (app.runtime === 'process') {
    problems.push('runtime "process" is not supported yet: only "browser" apps can run')
  } else if (!APP_RUNTIMES.includes(app.runtime)) {
    problems.push(`runtime must be "browser" (got ${JSON.stringify(app.runtime)})`)
  }

  const config = app.config === undefined ? {} : app.config
  if (!isPlainObject(config)) {
    problems.push('config must be an object of key -> { type, default }')
  } else {
    for (const [key, def] of Object.entries(config)) {
      const at = `config.${key}`
      if (!CONFIG_KEY_RE.test(key)) problems.push(`${at}: the key must be an identifier`)
      if (!isPlainObject(def)) {
        problems.push(`${at} must be an object { type, default }`)
        continue
      }
      if (!APP_CONFIG_TYPES.includes(def.type)) {
        problems.push(`${at}.type must be one of ${APP_CONFIG_TYPES.join(', ')}`)
      }
      if (typeof def.default !== 'string') problems.push(`${at}.default must be a string`)
      else if (def.type === 'folder' && isReservedFolder(def.default)) {
        problems.push(
          `${at}.default must not point into "${RESERVED_APP_FOLDER}", which belongs to the console`,
        )
      }
    }
  }

  if (!Array.isArray(app.permissions)) {
    problems.push('permissions must be an array (use [] for none)')
  } else {
    app.permissions.forEach((p, i) => {
      const at = `permissions[${i}]`
      if (!isPlainObject(p)) return problems.push(`${at} must be an object { kind, folder }`)
      if (p.kind === 'execute') {
        problems.push(
          `${at}.kind "execute" is not supported: an app cannot run scripts or commands (levels: ${APP_PERMISSION_LEVELS.join(', ')})`,
        )
      } else if (!APP_PERMISSION_LEVELS.includes(p.kind)) {
        problems.push(
          `${at}.kind ${JSON.stringify(p.kind)} is unknown (known: ${APP_PERMISSION_LEVELS.join(', ')})`,
        )
      }
      if (p.folder === undefined) {
        problems.push(`${at}.folder must name a folder config key`)
      } else if (!isPlainObject(config[p.folder])) {
        problems.push(`${at}.folder ${JSON.stringify(p.folder)} is not a key of config`)
      } else if (config[p.folder].type !== 'folder') {
        problems.push(`${at}.folder "${p.folder}" is not a folder config key`)
      }
    })
  }
  return problems
}

async function readApp(dir, folderName, sourceBase) {
  const source = `${sourceBase}/${folderName}`
  const at = (file) => `${source}/${file}`
  let raw
  let manifestText
  try {
    manifestText = await readFile(join(dir, folderName, 'app.json'), 'utf8')
    raw = JSON.parse(manifestText)
  } catch (err) {
    throw new Error(`${at('app.json')}: ${err.code === 'ENOENT' ? 'file not found' : err.message}`)
  }
  const problems = appManifestProblems(raw)
  if (problems.length === 0 && raw.id !== folderName) {
    problems.push(`folder "${folderName}" must match the app id "${raw.id}"`)
  }
  if (problems.length > 0) throw new Error(`${at('app.json')}: ${problems.join('; ')}`)
  let code
  try {
    code = await readFile(join(dir, folderName, 'view.js'), 'utf8')
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
    throw new Error(`${at('view.js')}: file not found; an app ships its UI as view.js`)
  }
  assertClassicScript(code, at('view.js'))
  // `codeHash` is the app code alone (a changed hash asks for consent again); `sha256`, which the
  // views header and the freshness check read, also covers app.json, so a changed permission
  // set re-exports the console.
  const codeHash = createHash('sha256').update(code, 'utf8').digest('hex')
  const sha256 = createHash('sha256')
    .update(code, 'utf8')
    .update(' ')
    .update(manifestText, 'utf8')
    .digest('hex')
  return {
    id: raw.id,
    origin: 'app',
    source: at('view.js'),
    code,
    sha256,
    app: { ...raw, codeHash },
  }
}

/** The first existing `apps/` folder among a package's candidate locations, or null. */
async function firstAppsDir(candidates) {
  for (const dir of candidates) if (await dirExists(dir)) return dir
  return null
}

/**
 * Every app of the blueprint packages a domaiNN uses (referenced by a model, or installed
 * under its own `specs/bluepriNNts`), as view entries carrying their validated manifest.
 */
async function discoverApps({ domainRoot, specNames, packagesDir }) {
  // base -> the spec name (versioned when any model names a version) to resolve it by.
  const specByBase = new Map()
  for (const specName of [...new Set(specNames)].sort(compareCodeUnits)) {
    const { base, version } = parseSpecName(specName)
    // Also validates the base name before it becomes a path.
    viewRootCandidates({ domainRoot, specName, packagesDir, subpath: BLUEPRINT_APPS_SUBPATH })
    if (!specByBase.has(base) || (version && !parseSpecName(specByBase.get(base)).version)) {
      specByBase.set(base, specName)
    }
  }
  const installedRoot = join(domainRoot, 'specs', 'bluepriNNts')
  const installed = ((await listEntries(installedRoot)) ?? []).filter(
    (entry) => entry.isDirectory() && SPEC_BASE_RE.test(entry.name),
  )
  for (const entry of installed)
    if (!specByBase.has(entry.name)) specByBase.set(entry.name, entry.name)

  // The copy installed in the domaiNN wins over the shared packages folder, whether or not a
  // model's parent_spec names a version (the policy lives in packageRootCandidates).
  const dirByBase = new Map()
  for (const [base, specName] of specByBase) {
    const dir = await firstAppsDir(
      await packageRootCandidates({
        domainRoot,
        specName,
        packagesDir,
        subpath: BLUEPRINT_APPS_SUBPATH,
      }),
    )
    if (dir) dirByBase.set(base, dir)
  }
  const apps = []
  for (const base of [...dirByBase.keys()].sort(compareCodeUnits)) {
    const dir = dirByBase.get(base)
    const folders = (await listEntries(dir)).filter((e) => e.isDirectory())
    for (const folder of folders.map((e) => e.name).sort(compareCodeUnits)) {
      apps.push(await readApp(dir, folder, `bluepriNNt:${base}/apps`))
    }
  }
  return apps
}

/**
 * Finds every view for a domaiNN. `specNames` are the parent_spec names of the
 * exported models; each base resolves to one views folder, and models on several
 * versions of a base that resolve to different folders are an error. Throws before
 * returning on a bad id, a duplicate id, ES module syntax or such a conflict.
 * `onWarning` receives a message, naming both the offending path and the one the
 * discovery convention expects, when a base has no bluepriNNt package anywhere it
 * looks, when a bluepriNNt `assets/` folder holds `.js` files without the
 * `console-view-` prefix, when a folder that exists yields no views and a later tier
 * is used instead, and when a domaiNN view file keeps the bluepriNNt prefix.
 * A bluepriNNt package installed under the domaiNN's own `specs/bluepriNNts` also contributes
 * its views when no model references it yet, so a blueprint that was just installed shows its
 * view (and that view's own empty state) before the domaiNN holds anything for it.
 * @param {{ domainRoot: string, specNames?: string[], packagesDir: string, onWarning?: (message: string) => void }} options
 */
export async function discoverViews({
  domainRoot,
  specNames = [],
  packagesDir,
  onWarning = () => {},
}) {
  // Plain code-unit order (not localeCompare) so the result and the messages never depend
  // on the machine's locale or on the order the models were found in.
  const sortedNames = [...new Set(specNames)].sort(compareCodeUnits)
  /** @type {Map<string, { specName: string, dir: string, files: {name: string, slug: string}[] }[]>} */
  const hitsByBase = new Map()
  // Bases a model already resolved, views or not: the installed-package pass below must not
  // inspect the same folder twice, or an assets folder that holds no views warns twice.
  const attemptedBases = new Set()
  for (const specName of sortedNames) {
    const { base } = parseSpecName(specName)
    attemptedBases.add(base)
    const skipped = []
    for (const dir of await packageRootCandidates({
      domainRoot,
      specName,
      packagesDir,
      subpath: BLUEPRINT_VIEWS_SUBPATH,
    })) {
      const entries = await listEntries(dir)
      const files = entries ? viewFiles(dir, entries, true) : null
      if (files === null || files.length === 0) {
        // Missing is silent (most bases ship no views); existing but empty is not, because
        // a copy that ships no views hides whatever a later tier ships.
        if (entries) {
          skipped.push(dir)
          warnNonViewFiles(dir, entries, onWarning)
        }
        continue // missing or empty: next tier
      }
      if (skipped.length > 0) {
        onWarning(
          `${skipped.join(' and ')} exists but holds no views, so ${dir} is used instead; ` +
            `a domaiNN copy of a bluepriNNt that ships no views hides the views of the folder below it`,
        )
      }
      hitsByBase.set(base, [...(hitsByBase.get(base) ?? []), { specName, dir, files }])
      break
    }
    if (!hitsByBase.has(base)) {
      const packageDirs = [join(domainRoot, 'specs', 'bluepriNNts', base), join(packagesDir, base)]
      const present = await Promise.all(packageDirs.map(dirExists))
      if (!present.some(Boolean)) {
        onWarning(
          `no bluepriNNt package for "${specName}" found in ${packageDirs.join(' or ')}; its console views, if any, are not included`,
        )
      }
    }
  }

  // A blueprint package installed in the domaiNN ships its views with it, whether or not a
  // model of it exists yet: a domaiNN that installed coNNtent and created no series yet still
  // has a Pipeline view, and that view owns its own empty state ("No series yet."). A base a
  // model already resolved is skipped, so the model's folder stays the one that wins and no
  // base is read twice.
  const installedRoot = join(domainRoot, 'specs', 'bluepriNNts')
  for (const entry of (await listEntries(installedRoot)) ?? []) {
    if (!entry.isDirectory() || !SPEC_BASE_RE.test(entry.name)) continue
    if (attemptedBases.has(entry.name)) continue
    // hydrate_blueprint writes each version into its own write-once `V_x-y-z/` folder; the
    // candidates follow the one package policy (highest version first, flat, shared).
    for (const dir of await packageRootCandidates({
      domainRoot,
      specName: entry.name,
      packagesDir,
      subpath: BLUEPRINT_VIEWS_SUBPATH,
    })) {
      const entries = await listEntries(dir)
      const files = entries ? viewFiles(dir, entries, true) : null
      if (files === null || files.length === 0) {
        if (entries) warnNonViewFiles(dir, entries, onWarning)
        continue
      }
      hitsByBase.set(entry.name, [{ specName: entry.name, dir, files }])
      break
    }
  }

  const found = []
  for (const base of [...hitsByBase.keys()].sort(compareCodeUnits)) {
    const hits = hitsByBase.get(base)
    const other = hits.find((h) => h.dir !== hits[0].dir)
    // Models on different versions of one blueprint may ship different views; picking one
    // silently would hide the other, so the domain owner has to resolve it.
    if (other) {
      throw new Error(
        `models on blueprint "${base}" resolve to different views: ${hits[0].specName} (${hits[0].dir}) and ${other.specName} (${other.dir}); keep views for one version, or move them to the shared folder`,
      )
    }
    found.push(
      ...(await readViews(
        hits[0].dir,
        hits[0].files,
        'bluepriNNt',
        `bluepriNNt:${base}/${BLUEPRINT_VIEWS_SUBPATH.join('/')}`,
      )),
    )
  }
  const domainDir = join(domainRoot, ...DOMAIN_VIEWS_SUBPATH)
  const domainEntries = await listEntries(domainDir)
  const domainFiles = domainEntries ? viewFiles(domainDir, domainEntries, false) : []
  for (const file of domainFiles) {
    // The domaiNN root keeps the whole stem, so the bluepriNNt prefix would become part of
    // the id. The view is still included as it is named; only the id is surprising.
    if (!file.name.startsWith(BLUEPRINT_VIEW_PREFIX)) continue
    const expectedSlug = file.slug.slice(BLUEPRINT_VIEW_PREFIX.length)
    onWarning(
      `${join(domainDir, file.name)} keeps the bluepriNNt "${BLUEPRINT_VIEW_PREFIX}" prefix, so it registers the id ` +
        `"${file.slug}"; a domaiNN view is named <slug>.js and registers its whole stem, so ` +
        `rename it to ${join(domainDir, `${expectedSlug}.js`)} to register "${expectedSlug}"`,
    )
  }
  found.push(...(await readViews(domainDir, domainFiles, 'domaiNN', 'domaiNN:consoles/views')))
  found.push(...(await discoverApps({ domainRoot, specNames: sortedNames, packagesDir })))

  const bySlug = new Map()
  for (const v of found) {
    const first = bySlug.get(v.id)
    if (first) throw new Error(`duplicate view id "${v.id}": ${first.source} and ${v.source}`)
    bySlug.set(v.id, v)
  }
  return [...found].sort((a, b) => compareCodeUnits(a.id, b.id))
}

/**
 * Every custom sheet for a domaiNN, read from the same folders its views come from:
 * `<pkg>/assets/console-sheet-<slug>.js` flat under a bluepriNNt, and
 * `<domainRoot>/consoles/sheets/<slug>.js` for the domaiNN's own. A sheet is a classic
 * script calling `registerSheet`, and the runtime binds it with `sheetRegistrar`.
 *
 * A sheet and a view live in one page and are both inlined scripts, so an id used by both
 * is dropped here: the runtime would refuse the second registration at boot, and a page
 * that silently loses one surface is worse than a page that never shipped it. `views` is
 * the list `discoverViews` already returned for this export.
 */
export async function discoverSheets({ domainRoot, specNames = [], packagesDir, views = [] }) {
  const takenByViews = new Set(views.map((v) => v.id))
  const found = []
  const bases = [...new Set(specNames.map((name) => parseSpecName(name).base))].sort(
    compareCodeUnits,
  )
  const add = (dir, names, origin, sourcePrefix) => {
    for (const name of names.sort(compareCodeUnits)) {
      const slug = name.slice(BLUEPRINT_SHEET_PREFIX.length, -'.js'.length)
      const source = `${sourcePrefix}/${name}`
      if (!VIEW_ID_RE.test(slug)) {
        throw new Error(
          `invalid sheet id "${slug}" from ${source}: the file name must be a slug of lowercase alphanumerics and hyphens`,
        )
      }
      if (takenByViews.has(slug)) continue
      found.push({ id: slug, origin, source, filePath: join(dir, name) })
    }
  }
  for (const base of bases) {
    for (const dir of await packageRootCandidates({
      domainRoot,
      specName: base,
      packagesDir,
      subpath: BLUEPRINT_VIEWS_SUBPATH,
    })) {
      const entries = await listEntries(dir)
      if (!entries) continue
      const names = entries
        .filter(
          (e) => e.isFile() && e.name.startsWith(BLUEPRINT_SHEET_PREFIX) && e.name.endsWith('.js'),
        )
        .map((e) => e.name)
      if (!names.length) continue
      add(dir, names, 'bluepriNNt', `bluepriNNt:${base}/${BLUEPRINT_VIEWS_SUBPATH.join('/')}`)
      break
    }
  }
  const domainDir = join(domainRoot, ...DOMAIN_SHEET_SUBPATH)
  const domainEntries = await listEntries(domainDir)
  if (domainEntries) {
    const names = domainEntries
      .filter((e) => e.isFile() && e.name.endsWith('.js') && !e.name.endsWith('.data.mjs'))
      .map((e) => e.name)
    for (const name of names.sort(compareCodeUnits)) {
      const slug = name.slice(0, -'.js'.length)
      if (!VIEW_ID_RE.test(slug)) {
        throw new Error(
          `invalid sheet id "${slug}" from ${join(domainDir, name)}: the file name must be a slug of lowercase alphanumerics and hyphens`,
        )
      }
      if (takenByViews.has(slug)) continue
      found.push({
        id: slug,
        origin: 'domaiNN',
        source: `domaiNN:${DOMAIN_SHEET_SUBPATH.join('/')}/${name}`,
        filePath: join(domainDir, name),
      })
    }
  }
  return found.sort((a, b) => compareCodeUnits(a.id, b.id))
}

/** Reads one discovered sheet: the exact bytes the console inlines and its sha256. */
export async function readSheet(sheet) {
  const code = await readFile(sheet.filePath, 'utf8')
  assertClassicScript(code, sheet.source)
  return {
    ...sheet,
    code,
    sha256: createHash('sha256').update(code, 'utf8').digest('hex'),
  }
}

/** The emitted script for a sheet: the view wrapper, bound to sheetRegistrar. */
export function wrapSheet(sheet) {
  const registrar = `nnConsole.sheetRegistrar(${JSON.stringify(sheet.id)}, ${JSON.stringify(sheet.source)})`
  const body = "function (registerSheet) { 'use strict';\n" + sheet.code + '\n}'
  return (
    `<script data-nn-sheet="${escapeAttr(sheet.id)}" data-nn-sheet-source="${escapeAttr(sheet.source)}">\n` +
    `${escapeChecked(`;(${body})(${registrar});`, sheet.source)}\n</script>`
  )
}

/** The exact text that runs, shared by the syntax check and the emitted script. */
function wrapperText(view) {
  const registrar = `nnConsole.viewRegistrar(${JSON.stringify(view.id)}, ${JSON.stringify(view.source)})`
  const body = "function (registerView) { 'use strict';\n" + view.code + '\n}'
  // An app's code is only defined here, never run: nnApps.registrar puts consent and
  // `ctx.app` around the view, registers it from the manifest, and calls the function once
  // the user approved the app.
  if (view.app) return `;nnApps.registrar(${JSON.stringify(view.app)}, ${registrar}, ${body});`
  return `;(${body})(${registrar});`
}

const WORDS_BEFORE_REGEX = new Set([
  'return',
  'typeof',
  'instanceof',
  'in',
  'of',
  'new',
  'delete',
  'void',
  'throw',
  'case',
  'do',
  'else',
  'yield',
  'await',
])
const IMPORT_DECLARATION = /^\s*[A-Za-z_$*{'"]/
const EXPORT_DECLARATION = /^\s*(?:default\b|const\b|let\b|var\b|function\b|class\b|async\b|[{*])/
const TOP_LEVEL_AWAIT = /^\s*[A-Za-z_$([{'"`0-9]/

/**
 * Which ES-module-only construct `code` uses, or null. A small token scanner (strings,
 * template literals with nested `${}`, regex literals, comments) so look-alike text inside
 * them is not mistaken for syntax, and so the answer never depends on the engine's message
 * wording. It only runs after the script already failed to compile, to explain why.
 * @returns {'import' | 'export' | 'import.meta' | 'top-level await' | null}
 */
export function findModuleSyntax(code) {
  const n = code.length
  const templateDepths = [] // brace depth at which each open `${` sits
  let i = 0
  let depth = 0
  let prev = '' // kind of the last token: '' start, 'o' operator/punctuation, 'w' word or number, ')' ']' '}' closers, 's' literal
  let prevChar = ''
  let prevWord = ''

  const skipTemplate = () => {
    while (i < n) {
      const c = code[i]
      if (c === '\\') i += 2
      else if (c === '`') return void i++
      else if (c === '$' && code[i + 1] === '{') {
        i += 2
        templateDepths.push(depth++)
        return
      } else i++
    }
  }
  const skipRegex = () => {
    let inClass = false
    i++
    while (i < n && code[i] !== '\n') {
      const c = code[i]
      if (c === '\\') i++
      else if (c === '[') inClass = true
      else if (c === ']') inClass = false
      else if (c === '/' && !inClass) break
      i++
    }
    i++
    while (i < n && /[a-z]/i.test(code[i])) i++
  }

  while (i < n) {
    const c = code[i]
    const next = code[i + 1]
    if (/\s/.test(c)) {
      i++
    } else if (c === '/' && next === '/') {
      while (i < n && code[i] !== '\n') i++
    } else if (c === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2)
      i = end < 0 ? n : end + 2
    } else if (c === '"' || c === "'") {
      i++
      while (i < n && code[i] !== c && code[i] !== '\n') i += code[i] === '\\' ? 2 : 1
      i++
      prev = 's'
      prevChar = c
    } else if (c === '`') {
      i++
      skipTemplate()
      prev = 's'
      prevChar = c
    } else if (
      c === '/' &&
      (prev === '' ||
        prev === 'o' ||
        prev === '}' ||
        (prev === 'w' && WORDS_BEFORE_REGEX.has(prevWord)))
    ) {
      skipRegex()
      prev = 's'
      prevChar = '/'
    } else if (/[A-Za-z_$]/.test(c)) {
      let j = i
      while (j < n && /[\w$]/.test(code[j])) j++
      const word = code.slice(i, j)
      const rest = code.slice(j)
      if (prevChar !== '.') {
        if (word === 'import' && /^\s*\./.test(rest)) return 'import.meta'
        if (word === 'import' && depth === 0 && IMPORT_DECLARATION.test(rest)) return 'import'
        if (word === 'export' && depth === 0 && EXPORT_DECLARATION.test(rest)) return 'export'
        if (word === 'await' && depth === 0 && prevChar !== '>' && TOP_LEVEL_AWAIT.test(rest))
          return 'top-level await'
      }
      i = j
      prev = 'w'
      prevChar = word.at(-1)
      prevWord = word
    } else if (/[0-9]/.test(c)) {
      while (i < n && /[\w.]/.test(code[i])) i++
      prev = 'w'
      prevChar = '0'
      prevWord = ''
    } else if (c === '}' && templateDepths.at(-1) === depth - 1) {
      templateDepths.pop()
      depth--
      i++
      skipTemplate()
      prev = 's'
      prevChar = '`'
    } else {
      if (c === '{') depth++
      else if (c === '}') depth--
      prev = c === ')' || c === ']' || c === '}' ? c : 'o'
      prevChar = c
      i++
    }
  }
  return null
}

/**
 * Views are classic scripts: compile them so module syntax and other syntax errors fail the
 * export. The compiled text is the real wrapper, which starts with `'use strict'`, so sloppy-only
 * code (`with`, legacy octals, ...) is rejected here as an ordinary syntax error, exactly as it
 * would fail in the page.
 */
export function assertClassicScript(code, source) {
  try {
    new Script(wrapperText({ id: 'x', source, code }), { filename: source })
  } catch (err) {
    const module = err instanceof SyntaxError ? findModuleSyntax(code) : null
    throw new Error(
      module
        ? `${source}: ES module syntax (${module}) is not supported; a view is a classic script`
        : `${source}: syntax error: ${err.message}`,
    )
  }
}

// `</script` ends the element; `<script` + whitespace, `/` or `>` after a `<!--` puts the HTML
// tokenizer into the "script data double escaped" state, where `</script>` no longer ends it
// and the rest of the page is swallowed. `<!--` alone is harmless once `<script` is neutralized
// (it needs both), and rewriting it is not safe: in code position it is a comment, and `\!` is
// an error in a `u`-flag regex. `\x3C` is the same character in a string, template (cooked
// value), regex (also with `u`) and a comment, so the program does not change.
const SCRIPT_TAG_OPEN = /<(?=\/script|script[\s/>])/gi

/** Keeps embedded text from closing or double-escaping its host `<script>`. */
export function escapeScript(text) {
  return text.replace(SCRIPT_TAG_OPEN, '\\x3C')
}

/** `escapeScript` for code that is compiled afterwards, so a sequence in code position fails loudly. */
function escapeChecked(text, label) {
  const out = escapeScript(text)
  if (out !== text) {
    try {
      new Script(out, { filename: label })
    } catch {
      throw new Error(
        `${label}: "<script" or "</script" outside a string, regex, template or comment cannot be embedded in an HTML script`,
      )
    }
  }
  return out
}

export const escapeStyle = (text) => text.replace(/<\/(style)/gi, '<\\/$1')
const escapeAttr = (s) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Runs every view's `collect({ rootDir, models })` data module and returns
 * `{ <viewId>: <json> }` (decision A12). Imported dynamically so a view without data
 * costs nothing, and awaited so an export is deterministic.
 *
 * The result is embedded in the console payload; the runtime hands each view its own
 * entry as `ctx.viewData`.
 */
export async function collectViewData({ views, rootDir, models = [] }) {
  const out = {}
  for (const view of views) {
    if (!view.dataPath) continue
    let mod
    try {
      /* The exporter runs inside a long-lived process (the MCP server calls it
         again and again), so a plain import would keep the first version of the
         module for the life of that process. The mtime in the query string makes
         every export read the module as it is now: without it, a view owner's
         edit to `*.data.mjs` is silently ignored and the console is written with
         stale viewData. */
      const info = await stat(view.dataPath)
      mod = await import(`${pathToFileURL(view.dataPath).href}?v=${info.mtimeMs}`)
    } catch (err) {
      throw new Error(
        `cannot load the data module for view "${view.id}" (${view.dataPath}): ${err.message}`,
      )
    }
    if (typeof mod.collect !== 'function') {
      throw new Error(
        `the data module for view "${view.id}" must export a collect() function (${view.dataPath})`,
      )
    }
    out[view.id] = await mod.collect({ rootDir, models })
  }
  return out
}

export function wrapView(view) {
  return (
    `<script data-nn-view="${escapeAttr(view.id)}" data-nn-view-source="${escapeAttr(view.source)}">\n` +
    `${escapeChecked(wrapperText(view), view.source)}\n</script>`
  )
}

export function wrapViewStyle(view) {
  return (
    `<style data-nn-view="${escapeAttr(view.id)}" data-nn-view-source="${escapeAttr(view.source)}">\n` +
    `${escapeStyle(view.css)}\n</style>`
  )
}

/** The HTML comment listing what runs in the page: `<id> <origin> <source> sha256:<12 hex>`. */
export function viewsHeader(views) {
  if (views.length === 0) return ''
  const clean = (s) => s.replace(/\s+/g, '_').replace(/-{2,}/g, '-')
  const lines = views.map(
    (v) =>
      `${clean(v.id)} ${v.origin} ${clean(v.source)} sha256:${v.sha256.slice(0, HASH_DISPLAY_LENGTH)}`,
  )
  return `<!-- nn-views (trusted code, full page access)\n${lines.join('\n')}\n-->`
}

const VIEWS_HEADER = /<!-- nn-views \(trusted code, full page access\)\n([\s\S]*?)\n-->/

/**
 * `viewsHeader`'s comment read back as `Map<view id, recorded sha256 prefix>`, or null when
 * the page carries no header (a console exported before views, or a page with no views).
 * Freshness compares these against the sha256 of the view files on disk.
 */
export function parseViewsHeader(html) {
  const block = VIEWS_HEADER.exec(String(html ?? ''))
  if (!block) return null
  const out = new Map()
  for (const line of block[1].split('\n')) {
    const parts = line.trim().split(' ')
    const hash = /^sha256:([0-9a-f]+)$/.exec(parts[parts.length - 1] || '')
    if (parts.length < 4 || !hash) continue
    out.set(parts[0], hash[1])
  }
  return out
}

const CSS_LINK = /<link rel="stylesheet" href="\.\/nn-ui\.css" ?\/>/
const VIEWPORT = /<meta name="viewport"[^>]*>/
// The local bundle tag plus the generated CDN/mirror block that follows it.
const BUNDLE_TAGS =
  /<script src="\.\/nn-console\.bundle\.js"><\/script>\s*<!-- nn:console-shell:start -->[\s\S]*?<!-- nn:console-shell:end -->/

const STRAY_BUNDLE_TAG = /<script[^>]*\ssrc="[^"]*nn-console\.bundle[^"]*"/

const PREPARED = Symbol('prepared console assets')

/**
 * Validates the assets and does the expensive work once: the bundle and every view are
 * escaped and compiled here, so a caller that checks before writing and inlines after
 * passes the result to both and pays for it a single time. Throws on a missing bundle or
 * CSS, or a view or bundle that cannot be embedded.
 */
export function prepareAssets({ bundle, css, views, sheets = [] }) {
  if (typeof bundle !== 'string' || bundle === '')
    throw new Error('console bundle is missing or empty')
  if (typeof css !== 'string') throw new Error('console stylesheet is missing')
  const seenSources = new Set()
  const uniqueViews = views.filter((v) => {
    if (seenSources.has(v.source)) return false
    seenSources.add(v.source)
    return true
  })
  const viewStyles = uniqueViews.filter((v) => Boolean(v.css)).map(wrapViewStyle)
  return {
    [PREPARED]: true,
    css,
    header: viewsHeader(views),
    bundleScript: `<script>\n${escapeChecked(bundle, 'console bundle')}\n</script>`,
    viewScripts: uniqueViews.map(wrapView),
    // Sheets ride the same block as views: both are classic scripts that register into
    // the page before boot, and both are trusted owner code.
    sheetScripts: sheets.map(wrapSheet),
    viewStyles,
  }
}

const prepared = (assets) => (assets[PREPARED] ? assets : prepareAssets(assets))

function assertShell(shell) {
  /** @type {[string, RegExp][]} */
  const anchors = [
    ['stylesheet link', CSS_LINK],
    ['viewport meta', VIEWPORT],
    ['bundle script tags', BUNDLE_TAGS],
  ]
  for (const [name, re] of anchors) {
    if (!re.test(shell)) throw new Error(`console shell has no ${name} to replace (anchor missing)`)
  }
  // Every block is replaced by a full copy of the bundle, and a second copy would replace
  // `window.nnConsole`; so exactly one block, and no stray bundle tag next to it.
  const blocks = [...shell.matchAll(new RegExp(BUNDLE_TAGS.source, 'g'))].length
  if (blocks !== 1)
    throw new Error(`console shell has ${blocks} bundle script blocks; exactly 1 is expected`)
  if (STRAY_BUNDLE_TAG.test(shell.replace(BUNDLE_TAGS, ''))) {
    throw new Error(
      'console shell has a bundle script tag outside the shell block, which would stay external',
    )
  }
}

/**
 * Everything `inlineConsoleAssets` needs to succeed, checked without producing output, so a
 * caller can call it before its first write. Returns the prepared assets; pass them to
 * `inlineConsoleAssets` to skip the repeated escaping and compiling.
 */
export function assertInlinable(shell, assets) {
  assertShell(shell)
  return prepared(assets)
}

// Comments are matched first so a `<script` mentioned inside one is never read as an element.
const HTML_COMMENT_OR_SCRIPT = /<!--[\s\S]*?-->|<script\b([^>]*)>([\s\S]*?)<\/script>/gi
const SCRIPT_SRC_ATTR = /\ssrc\s*=/i
const SCRIPT_TYPE_ATTR = /\stype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i
const EXECUTABLE_SCRIPT_TYPES = new Set(['', 'text/javascript', 'application/javascript', 'module'])
const META_TAG = /<meta\b[^>]*>/gi
const META_ATTR = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g
const DIRECTIVE_NAME = /^\s*([^\s;]+)/
const CSP_HTTP_EQUIV = /^content-security-policy$/i

/** Splits one `;`-separated policy segment into its directive tokens, without the name. */
const directiveTokens = (segment) => segment.trim().split(/\s+/).slice(1)
const directiveName = (segment) => DIRECTIVE_NAME.exec(segment)?.[1].toLowerCase() ?? ''

/**
 * The page's Content-Security-Policy meta element: the span of its `content` value and the
 * policy itself. Attributes are read name by name, so the element is found whatever the
 * attribute order or the quoting — a single regular expression fixes both and silently
 * returns a page whose policy the caller believes it rewrote.
 */
function findCspMeta(html) {
  for (const tag of html.matchAll(META_TAG)) {
    const attrs = new Map()
    META_ATTR.lastIndex = '<meta'.length
    let attr
    while ((attr = META_ATTR.exec(tag[0]))) {
      const name = attr[1].toLowerCase()
      const value = attr[2] ?? attr[3] ?? attr[4]
      if (value === undefined) {
        attrs.set(name, null) // a bare attribute: no value, so never the CSP meta's content
        continue
      }
      const quoted = attr[4] === undefined
      const end = tag.index + attr.index + attr[0].length - (quoted ? 1 : 0)
      attrs.set(name, { value, start: end - value.length, end, quoted })
    }
    const httpEquiv = attrs.get('http-equiv')
    const content = attrs.get('content')
    if (httpEquiv?.value && content && CSP_HTTP_EQUIV.test(httpEquiv.value.trim())) {
      return {
        policy: content.value,
        contentStart: content.start,
        contentEnd: content.end,
        quoted: content.quoted,
      }
    }
  }
  return null
}

/** A `'sha256-…'` source token, the form a browser accepts in a script-src source list. */
const SHA256_TOKEN_RE = /^'sha256-[A-Za-z0-9+/=]+'$/

/**
 * The policy with `hashes` as the script-src source's complete hash set: the directive that
 * actually governs inline `<script>` elements — `script-src-elem` when declared, else
 * `script-src` — has its old `'sha256-…'` tokens dropped and the new ones appended, so a
 * re-run over an already-hashed page stays stable instead of doubling the tokens. The
 * directive's non-hash sources (hosts, `'self'`, `'unsafe-inline'`, `'nonce-…'`) are kept.
 * When neither directive is declared, a `script-src` is created from the `default-src`
 * sources — creating one with only the hashes would narrow the page — and any hashes a
 * previous pass put in `default-src` are not carried into it. Throws when the policy has no
 * script-src, script-src-elem or default-src and there is a hash to place.
 */
function withInlineScriptHashes(policy, hashes) {
  const segments = policy.split(';')
  const names = segments.map(directiveName)
  // script-src-elem wins over script-src for an inline script element, and browsers apply
  // the first declaration of a directive, so each is looked up in that order.
  for (const name of ['script-src-elem', 'script-src']) {
    const at = names.indexOf(name)
    if (at === -1) continue
    const segment = segments[at]
    const [directive, ...tokens] = segment.trim().split(/\s+/)
    const kept = tokens.filter((token) => !SHA256_TOKEN_RE.test(token))
    // Rebuild the segment from its own tokens, keeping the leading whitespace that separated
    // it from the previous `;` so the rest of the policy stays byte-identical.
    const lead = /^\s*/.exec(segment)[0]
    segments[at] = lead + [directive, ...kept, ...hashes].join(' ')
    return segments.join(';')
  }
  const defaultAt = names.indexOf('default-src')
  if (defaultAt === -1) {
    throw new Error(
      `console Content-Security-Policy has no script-src, script-src-elem or default-src, so the ` +
        `${hashes.length} inline script hash(es) cannot be added without narrowing the page; ` +
        'add one of those directives to the shell',
    )
  }
  // `'none'` is only meaningful as a directive's sole source, so it is not carried over;
  // a `'sha256-…'` token already in default-src would otherwise authorize the old hash too.
  const sources = directiveTokens(segments[defaultAt]).filter(
    (token) => token.toLowerCase() !== "'none'" && !SHA256_TOKEN_RE.test(token),
  )
  const directive = ['script-src', ...sources, ...hashes].join(' ')
  const head = policy.replace(/[\s;]+$/, '')
  return head ? `${head}; ${directive}` : directive
}

/**
 * Adds a `'sha256-...'` source to the page's `script-src` for every executable inline script
 * (the inlined bundle and views), so the CSP can forbid inline scripts in general. JSON data
 * islands and external scripts are not executed inline and get no hash. Returns the page
 * unchanged when it declares no Content-Security-Policy meta or has no inline script.
 */
export function allowInlineScripts(html) {
  const meta = findCspMeta(html)
  if (!meta) return html
  const hashes = new Set()
  for (const m of html.matchAll(HTML_COMMENT_OR_SCRIPT)) {
    if (m[2] === undefined) continue // a comment
    const attrs = m[1]
    if (SCRIPT_SRC_ATTR.test(attrs)) continue
    const typeMatch = SCRIPT_TYPE_ATTR.exec(attrs)
    const type = typeMatch
      ? (typeMatch[1] ?? typeMatch[2] ?? typeMatch[3]).trim().toLowerCase()
      : ''
    if (!EXECUTABLE_SCRIPT_TYPES.has(type)) continue
    // The HTML parser normalizes CRLF and CR to LF, and maps null bytes (\0) to \uFFFD before the script text is hashed.
    const text = m[2].replace(/\r\n?/g, '\n').replace(/\0/g, '\uFFFD')
    hashes.add(`'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`)
  }
  if (hashes.size === 0) return html
  const policy = withInlineScriptHashes(meta.policy, [...hashes])
  // An unquoted content value cannot hold a policy (it has spaces), so it is quoted here.
  return (
    html.slice(0, meta.contentStart) +
    (meta.quoted ? policy : `"${policy}"`) +
    html.slice(meta.contentEnd)
  )
}

/**
 * One self-contained page: the bundle appears once (the vendored, CDN and raw
 * mirror tags collapse into it, because each extra copy would replace
 * `window.nnConsole`), then the views, whose scripts run after it.
 */
export function inlineConsoleAssets(shell, assets) {
  assertShell(shell)
  const {
    css,
    header,
    bundleScript,
    viewScripts,
    sheetScripts = [],
    viewStyles = [],
  } = prepared(assets)
  const stylesBlock = [`<style>${escapeStyle(css)}</style>`, ...viewStyles].join('\n')
  return allowInlineScripts(
    shell
      .replace(CSS_LINK, () => stylesBlock)
      .replace(VIEWPORT, (meta) => (header ? `${meta}\n${header}` : meta))
      .replace(BUNDLE_TAGS, () => [bundleScript, ...viewScripts, ...sheetScripts].join('\n')),
  )
}

/** The only place the size thresholds live (bytes of the final HTML). */
export const CONSOLE_SIZE_BUDGET = Object.freeze({ warnBytes: 30_000_000, failBytes: 100_000_000 })

/**
 * Drops the resolved citation objects from a console payload in place, so an
 * oversized console can still be written: a citation field keeps its raw value,
 * only the resolved path/excerpt metadata is removed. Returns how many elements
 * lost their citation set.
 */
export function stripConsoleCitations(payload) {
  const elements = payload?.model?.elements
  if (!Array.isArray(elements)) return 0
  let dropped = 0
  for (const element of elements) {
    if (element && element.citations) {
      delete element.citations
      dropped += 1
    }
  }
  return dropped
}

/**
 * The second degrade step: drops the per-element `history` maps (the change
 * sheets behind the Changes tab). They repeat the change log per element, so a
 * domain that is still over the hard limit after losing its citations often
 * lands under it here. The change log itself is untouched, so the history stays
 * reconstructible from `changes/`.
 *
 * Matrices are not walked and need no step: a matrix ships its definition and its
 * cells, no history map (`matrix.provenance` was never read by a console source and
 * is gone), so there is nothing to strip there.
 *
 * @param {any} payload
 * @returns {number} how many elements lost their history
 */
export function stripConsoleHistory(payload) {
  const elements = payload?.model?.elements
  if (!Array.isArray(elements)) return 0
  let dropped = 0
  for (const element of elements) {
    if (!element) continue
    if (element.history) {
      delete element.history
      dropped += 1
    }
  }
  return dropped
}

/**
 * The size budget a domain declares in its manifest frontmatter, validated and
 * merged over the shipped defaults. An unusable value never changes the budget:
 * it is reported and the default stays. Returns the effective thresholds, where
 * they came from, and the problems worth printing.
 *
 * @param {Record<string, unknown> | null | undefined} frontmatter `domaiNN_NN.md` frontmatter
 * @param {{ warnBytes: number, failBytes: number }} [defaults]
 * @returns {{ warnBytes: number, failBytes: number, source: 'default'|'domain', problems: string[] }}
 */
export function resolveSizeBudget(frontmatter, defaults = CONSOLE_SIZE_BUDGET) {
  const problems = []
  const declared = frontmatter && typeof frontmatter === 'object' ? frontmatter : {}
  const read = (key) => {
    const raw = declared[key]
    if (raw === undefined || raw === null || String(raw).trim() === '') return undefined
    const value = Number(String(raw).trim())
    if (!Number.isFinite(value) || value <= 0) {
      problems.push(`${key} must be a positive integer of bytes; got "${raw}". Using the default.`)
      return undefined
    }
    return Math.floor(value)
  }
  const warnBytes = read('console_size_budget_warn') ?? defaults.warnBytes
  const failBytes = read('console_size_budget_fail') ?? defaults.failBytes
  const source =
    warnBytes === defaults.warnBytes && failBytes === defaults.failBytes ? 'default' : 'domain'
  if (warnBytes >= failBytes) {
    problems.push(
      `console_size_budget_warn (${warnBytes} B) must be lower than console_size_budget_fail (${failBytes} B); using the defaults.`,
    )
    return {
      warnBytes: defaults.warnBytes,
      failBytes: defaults.failBytes,
      source: 'default',
      problems,
    }
  }
  return { warnBytes, failBytes, source, problems }
}

/**
 * Pure size gate. Inputs are UTF-8 byte counts: bundle = inlined bundle + CSS, models =
 * schema + model slots, views = wrapped view scripts, total = the final HTML.
 *
 * `budget` lets a domain override the shipped thresholds and `strategy` records
 * what the export had to drop to fit, so the gate always says which answer it
 * applied instead of only how big the file is.
 */
export function evaluateSizeBudget({
  bundle,
  models,
  views,
  total,
  modelsRawBytes = 0,
  budget = null,
  strategy = 'none',
}) {
  const warnBytes =
    budget && Number.isFinite(budget.warnBytes) ? budget.warnBytes : CONSOLE_SIZE_BUDGET.warnBytes
  const failBytes =
    budget && Number.isFinite(budget.failBytes) ? budget.failBytes : CONSOLE_SIZE_BUDGET.failBytes
  // The page ships its model deflate-raw + base64, so the bytes on disk say nothing about
  // what the browser holds once it inflates them. Gate on the larger of the two: a payload
  // that compresses to 40 MB and inflates to 400 MB is a dead tab, not a passing export.
  const effective = Math.max(total, modelsRawBytes)
  const rawNote = modelsRawBytes > total ? `, model ${modelsRawBytes} B uncompressed` : ''
  const breakdown = `size: total ${total} B (bundle ${bundle} B, models ${models} B, views ${views} B)${rawNote}`
  const status = effective > failBytes ? 'fail' : effective > warnBytes ? 'warn' : 'ok'
  const limit = status === 'fail' ? failBytes : warnBytes
  const strategyNote = strategy === 'none' ? '' : ` [strategy: ${strategy}]`
  const message =
    status === 'ok'
      ? `${breakdown}${strategyNote}`
      : `console is larger than ${limit} B; ${breakdown}${strategyNote}` +
        (status === 'fail' ? '. Views are not split lazily: remove or slim what is inlined.' : '')
  return {
    status,
    total,
    effective,
    modelsRawBytes,
    limit,
    warnBytes,
    failBytes,
    strategy,
    breakdown,
    message,
  }
}
