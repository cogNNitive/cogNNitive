'use strict'

/**
 * Generating the package of an owned bluepriNNt, and forking an installed one.
 * Contract: openspec/changes/package-generate-publish/specs/blueprint-package/spec.md.
 *
 * A bluepriNNt a domaiNN authored is OWNED by it: it lives at `specs/bluepriNNts/<name>/` with no
 * entry in `.blueprint-lock.json` and is edited in place. Another domaiNN gets it from a package,
 * installed and locked by digest. `generateBlueprint` is the one way from the first state to the
 * second, and `forkBlueprint` the one way back.
 *
 * A package ships no kNNowledge models: the domaiNN's kNNowledge models are never read.
 *
 * Generating proves the package before it exists: the archive is installed through the same door
 * a consumer uses (`installBlueprintFromFile`) into a throwaway domaiNN created by `init_domain`,
 * one instance of every distributed concept is created through a changeset, and `check_domain`
 * runs over the result. Only when all of that passes is the archive
 * written to the output folder. A failure writes nothing there and keeps the throwaway domaiNN,
 * whose path the result names, so the author can look at what broke.
 *
 * The engine is the installed nn-mcp bundle, driven through its exported `dispatchTool`: the
 * checks are the tools an agent would call, not a second implementation of them.
 */

const {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require('node:fs')
const { tmpdir } = require('node:os')
const { dirname, join, relative, resolve, sep } = require('node:path')
const { pathToFileURL } = require('node:url')

const {
  archiveNameFor,
  createZip,
  isNotShipped,
  listFiles,
  packageSlug,
  renderPublishedTree,
  sha256,
  writePackageArtifacts,
} = require('./blueprint-package.js')
const { installBlueprintFromFile } = require('./blueprint-file-install.js')
const { readLock, readProvenance, writeLock } = require('./blueprint-provenance.js')

const BLUEPRINTS_DIR = join('specs', 'bluepriNNts')
const MANIFEST = 'blueprint.json'
const README = 'README.md'
const VERSIONS = 'versions.json'
const THROWAWAY_NAME = 'generate-check'
const AUTHOR = 'nn-generate'
const DOMAIN_MANIFEST = 'domaiNN_NN.md'

/**
 * `<parent of the domaiNN>/_packages/<slug>/`: the output folder when `--out` is not given. One
 * folder per package, so packages generated from sibling domaiNNs never share a version index.
 */
function defaultOutDir(domain, slug) {
  return join(dirname(resolve(domain)), '_packages', slug)
}

/** What a package always carries; anything else needs a `ship` entry in blueprint.json. */
const SHIPPED_BY_DEFAULT = new Set([
  'spec_NN.md',
  MANIFEST,
  README,
  'procedures',
  'skills',
  'assets',
])

/**
 * The top-level paths of an owned bluepriNNt folder a package would not carry: not in the default
 * set and not listed under `ship`. Folders are named with a trailing `/`. Never-shipped noise
 * (`node_modules`, `.git`, caches) is skipped, not reported.
 *
 * @param {string} owned
 * @param {unknown} ship
 * @returns {string[]}
 */
function undeclaredPaths(owned, ship) {
  const declared = new Set(SHIPPED_BY_DEFAULT)
  for (const entry of Array.isArray(ship) ? ship : []) {
    if (typeof entry === 'string' && entry.trim() !== '') {
      declared.add(entry.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, ''))
    }
  }
  return readdirSync(owned, { withFileTypes: true })
    .filter((entry) => !isNotShipped(entry.name) && !declared.has(entry.name))
    .map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name))
    .sort()
}

/**
 * Reads the version index already in the output folder and refuses one that belongs to another
 * package: it names another package, or (an index written before `name` existed) it lists an
 * archive of another package.
 *
 * @returns {{ ok: true, prior: Array<object> } | { ok: false, detail: string }}
 */
function priorIndex(versionsFile, slug) {
  if (!existsSync(versionsFile)) return { ok: true, prior: [] }
  let index
  try {
    index = JSON.parse(readFileSync(versionsFile, 'utf-8'))
  } catch (err) {
    return { ok: false, detail: `${versionsFile}: ${err.message}` }
  }
  const prior = Array.isArray(index && index.versions) ? index.versions : []
  if (index && typeof index.name === 'string' && index.name !== slug) {
    return { ok: false, detail: `${versionsFile} is the index of ${JSON.stringify(index.name)}` }
  }
  const foreign = prior
    .map((entry) => (entry && typeof entry.file === 'string' ? entry.file : ''))
    .filter((file) => file && !file.toLowerCase().startsWith(`${slug}_`))
  if (foreign.length > 0) {
    return {
      ok: false,
      detail: `${versionsFile} lists another package's archive: ${foreign.join(', ')}`,
    }
  }
  return { ok: true, prior }
}

/**
 * @param {string} code
 * @param {string} detail
 * @param {string|null} [throwaway]
 * @returns {{ ok: false, code: string, detail: string, throwaway: string|null }}
 */
const fail = (code, detail, throwaway = null) => ({ ok: false, code, detail, throwaway })

/* ── reading the owned bluepriNNt ───────────────────────────────── */

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/

function frontmatterOf(text) {
  const match = FRONTMATTER.exec(text)
  return match ? match[1] : ''
}

function scalar(front, key) {
  const match = new RegExp(`^${key}:\\s*"?([^"\\r\\n]*)"?\\s*$`, 'm').exec(front)
  return match ? match[1].trim() : null
}

/**
 * The distributed concepts a specification declares, containers before what they contain.
 *
 * @param {string} specText
 * @returns {Array<{ name: string, slug: string, container: string|null }>}
 */
function distributedConcepts(specText) {
  const concepts = []
  let current = null
  for (const line of String(specText).split(/\r?\n/)) {
    const heading = /^## NN Concept Definition:\s*(.+?)\s*$/.exec(line)
    if (heading) {
      current = { name: heading[1], slug: null, storage: null, container: null }
      concepts.push(current)
      continue
    }
    if (/^#{1,6}\s/.test(line)) {
      current = null
      continue
    }
    if (!current) continue
    const marker = /^(slug|storage|container)::\s*(.*?)\s*$/.exec(line)
    if (marker) current[marker[1]] = marker[2].replace(/^"|"$/g, '')
  }
  return concepts
    .filter((c) => c.storage === 'distributed')
    .map((c) => ({
      name: c.name,
      slug: c.slug || packageSlug(c.name),
      container: c.container || null,
    }))
}

/**
 * One probe instance per distributed concept, as `add_model` targets: the hierarchical id is the
 * container chain plus the slug, so a container is created before what it contains.
 */
function probeInstances(concepts) {
  const byName = new Map(concepts.map((c) => [c.name, c]))
  const targets = new Map()
  const targetOf = (concept, seen = new Set()) => {
    if (targets.has(concept.name)) return targets.get(concept.name)
    if (seen.has(concept.name))
      throw new Error(`concept ${concept.name}: its container chain loops`)
    seen.add(concept.name)
    let prefix = ''
    if (concept.container) {
      const container = byName.get(concept.container)
      if (!container) {
        throw new Error(
          `concept ${concept.name}: container ${concept.container} is not a distributed concept of this bluepriNNt`,
        )
      }
      prefix = targetOf(container, seen) + '/'
    }
    const target = `${prefix}probe-${concept.slug}`
    targets.set(concept.name, target)
    return target
  }
  const instances = concepts.map((c) => ({ concept: c.name, target: targetOf(c) }))
  return instances.sort((a, b) => a.target.split('/').length - b.target.split('/').length)
}

/** Refuses a throwaway inside a git checkout: generating must not write into anybody's repo. */
function insideRepository(dir) {
  let current = resolve(dir)
  for (;;) {
    if (existsSync(join(current, '.git'))) return current
    const parent = dirname(current)
    if (parent === current) return null
    current = parent
  }
}

/* ── the engine ─────────────────────────────────────────────────── */

async function loadEngine(mcpBundle) {
  if (!mcpBundle || !existsSync(mcpBundle)) {
    throw new Error(`nn-mcp bundle not found at ${mcpBundle}; install it or pass --mcp-dir`)
  }
  const mod = await import(pathToFileURL(resolve(mcpBundle)).href)
  if (typeof mod.dispatchTool !== 'function') {
    throw new Error(`${mcpBundle} does not export dispatchTool; it is too old to generate with`)
  }
  return async (tool, args) => {
    const result = await mod.dispatchTool(tool, args)
    const text = (result.content && result.content[0] && result.content[0].text) || ''
    let body = null
    try {
      body = JSON.parse(text)
    } catch (_) {
      body = null
    }
    return { error: result.isError === true, body, text }
  }
}

/** One line per problem `check_domain` reports as an error. */
function checkProblems(report) {
  const problems = []
  for (const model of report.models || []) {
    for (const error of model.errors || []) {
      problems.push(`${model.filePath || model.id || 'model'}: ${error.message || error.path}`)
    }
  }
  for (const section of ['provenance', 'layout']) {
    const part = report[section]
    if (!part) continue
    for (const d of part.diagnostics || []) {
      if (d.severity === 'error') problems.push(`${section}: ${d.message || d.code}`)
    }
    if (part.ok === false && problems.length === 0) problems.push(`${section}: not ok`)
  }
  return problems
}

/* ── generate ───────────────────────────────────────────────────── */

/**
 * Stages the package of an owned bluepriNNt and returns its archive: the folder minus what is never
 * shipped, `blueprint.json` naming the declared name, and the rendered README and `contents[]`.
 *
 * @returns {Promise<{ paths: string[], bytes: Buffer }>}
 */
async function buildArchive(owned, manifest, declaredName) {
  const stage = mkdtempSync(join(tmpdir(), 'nn-generate-stage-'))
  try {
    cpSync(owned, stage, {
      recursive: true,
      // node_modules, .git and caches are never copied: the installer resolves a skill's
      // dependencies from its package.json, and copying them first would only be thrown away.
      filter: (src) => {
        const rel = relative(owned, src).split(sep).join('/')
        return rel !== README && !isNotShipped(rel)
      },
    })
    const { origin: _origin, contents: _contents, ...rest } = manifest
    writeFileSync(
      join(stage, MANIFEST),
      `${JSON.stringify({ ...rest, name: declaredName }, null, 2)}\n`,
    )
    await writePackageArtifacts(stage)
    const paths = await listFiles(stage)
    const bytes = createZip(paths.map((path) => ({ path, data: readFileSync(join(stage, path)) })))
    return { paths, bytes }
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

/**
 * Builds, proves and writes the package of one owned bluepriNNt. With `list`, it only returns the
 * paths the archive would carry and writes nothing: no output folder, no throwaway domaiNN.
 *
 * @param {{ name: string, domain: string, out?: string, mcpBundle?: string, tmpRoot?: string, quiet?: boolean, list?: boolean }} options
 * @returns {Promise<
 *   | { ok: true, list: true, name: string, slug: string, version: string, paths: string[], throwaway: null }
 *   | { ok: true, name: string, slug: string, version: string, archive: string, digest: string, outDir: string, files: number, throwaway: string, checks: { instances: string[], invalid: number } }
 *   | { ok: false, code: string, detail: string, throwaway: string|null }
 * >}
 */
async function generateBlueprint(options) {
  const name = options.name
  if (!name) return fail('USAGE', 'generate needs the name of an owned bluepriNNt')
  if (!options.domain) return fail('USAGE', 'generate needs --domain <dir>')
  const domain = resolve(options.domain)
  const blueprintsDir = join(domain, BLUEPRINTS_DIR)
  const owned = join(blueprintsDir, name)
  const log = options.quiet ? () => {} : (line) => console.log(line)

  if (!existsSync(join(domain, DOMAIN_MANIFEST))) {
    return fail('NOT_A_DOMAIN', `${domain} holds no ${DOMAIN_MANIFEST}`)
  }
  if (!existsSync(join(owned, 'spec_NN.md'))) {
    return fail('NOT_FOUND', `${owned} holds no spec_NN.md`)
  }
  let manifest
  try {
    manifest = JSON.parse(readFileSync(join(owned, MANIFEST), 'utf-8'))
  } catch (err) {
    return fail('NO_MANIFEST', `${join(owned, MANIFEST)}: ${err.message}`)
  }
  const declaredName =
    typeof manifest.name === 'string' && manifest.name.trim() !== '' ? manifest.name.trim() : name
  if (declaredName.toLowerCase() !== name.toLowerCase()) {
    return fail(
      'NAME_MISMATCH',
      `blueprint.json declares ${JSON.stringify(declaredName)} but the folder is ${JSON.stringify(name)}`,
    )
  }
  const lock = readProvenance(blueprintsDir, declaredName)
  if (!lock.ok) return fail('LOCK_UNREADABLE', lock.reason)
  const fallbackLock =
    !lock.entry && name !== declaredName ? readProvenance(blueprintsDir, name) : lock
  if (!fallbackLock.ok) return fail('LOCK_UNREADABLE', fallbackLock.reason)
  if (lock.entry || fallbackLock.entry) {
    return fail(
      'NOT_OWNED',
      `${declaredName} is installed in ${domain} (it has a .blueprint-lock.json entry), not owned by it. ` +
        `Generate it from the domaiNN that owns it, or fork it first.`,
    )
  }
  const specText = readFileSync(join(owned, 'spec_NN.md'), 'utf-8')
  const specVersion = scalar(frontmatterOf(specText), 'blueprint_version')
  if (specVersion && manifest.version && specVersion !== manifest.version) {
    return fail(
      'VERSION_MISMATCH',
      `blueprint.json declares ${manifest.version} but spec_NN.md declares blueprint_version ${specVersion}`,
    )
  }

  // The install folder and manifest preserve the declared name (`TestLab`, `ShelfNN`); the
  // lowercase slug is used only for the archive filename and published package id.
  const slug = packageSlug(declaredName)
  const version = manifest.version
  const undeclared = undeclaredPaths(owned, manifest.ship)
  if (undeclared.length > 0) {
    return fail(
      'UNDECLARED_PACKAGE_PATH',
      `${owned} holds ${undeclared.join(', ')}, which a package does not carry. ` +
        `Move it out of the bluepriNNt folder, or list it under "ship" in blueprint.json.`,
    )
  }
  const { paths, bytes: archiveBytes } = await buildArchive(owned, manifest, declaredName)
  if (options.list) {
    return { ok: true, list: true, name: declaredName, slug, version, paths, throwaway: null }
  }

  const outDir = resolve(options.out || defaultOutDir(domain, slug))
  const versionsFile = join(outDir, VERSIONS)
  const index = priorIndex(versionsFile, slug)
  if (index.ok === false) return fail('PACKAGE_MISMATCH', index.detail)

  let call
  try {
    call = await loadEngine(options.mcpBundle)
  } catch (err) {
    return fail('MCP_UNAVAILABLE', err.message)
  }
  const archiveName = archiveNameFor(slug, version)
  const digest = sha256(archiveBytes)

  const existing = join(outDir, archiveName)
  if (existsSync(existing) && sha256(readFileSync(existing)) !== digest) {
    return fail(
      'VERSION_EXISTS',
      `${existing} is already published with other bytes; a published version never changes. Bump the version.`,
    )
  }

  const base = mkdtempSync(join(options.tmpRoot || tmpdir(), 'nn-generate-'))
  const repo = insideRepository(base)
  if (repo) {
    rmSync(base, { recursive: true, force: true })
    return fail('THROWAWAY_IN_REPOSITORY', `${base} is inside the git checkout ${repo}`)
  }
  const throwaway = join(base, THROWAWAY_NAME)
  log(`  throwaway domaiNN: ${throwaway}`)

  const init = await call('init_domain', { dir: throwaway, name: THROWAWAY_NAME })
  if (init.error) return fail('THROWAWAY_FAILED', `init_domain: ${init.text}`, throwaway)

  const candidate = join(base, archiveName)
  writeFileSync(candidate, archiveBytes)
  const installed = await installBlueprintFromFile({
    file: candidate,
    blueprintsDir: join(throwaway, BLUEPRINTS_DIR),
  })
  if (!installed.ok) {
    return fail('INSTALL_FAILED', `${installed.code}: ${installed.detail}`, throwaway)
  }

  let instances
  try {
    instances = probeInstances(
      distributedConcepts(readFileSync(join(installed.path, 'spec_NN.md'), 'utf-8')),
    )
  } catch (err) {
    return fail('INSTANCE_FAILED', err.message, throwaway)
  }
  if (instances.length > 0) {
    const blueprintUrl = `${BLUEPRINTS_DIR.split(sep).join('/')}/${declaredName}/spec_NN.md`
    const proposed = await call('propose_changeset', {
      domain: throwaway,
      title: `generate ${declaredName}: one instance per distributed concept`,
      author: AUTHOR,
      operations: instances.map((i) => ({
        op: 'add_model',
        target: i.target,
        concept: i.concept,
        blueprint_name: declaredName,
        blueprint_url: blueprintUrl,
        name: i.target.split('/').pop(),
      })),
    })
    if (proposed.error || !proposed.body || !proposed.body.changeset) {
      return fail('INSTANCE_FAILED', `propose_changeset: ${proposed.text}`, throwaway)
    }
    const applied = await call('apply_change', {
      domain: throwaway,
      changeset: proposed.body.changeset,
    })
    if (applied.error || !applied.body || applied.body.success !== true) {
      return fail('INSTANCE_FAILED', `apply_change: ${applied.text}`, throwaway)
    }
  }

  const checked = await call('check_domain', { domain: throwaway, offline: true })
  if (checked.error || !checked.body) {
    return fail('CHECK_FAILED', `check_domain: ${checked.text}`, throwaway)
  }
  const problems = checkProblems(checked.body)
  const invalid = (checked.body.aggregate && checked.body.aggregate.invalid) || 0
  if (invalid > 0 || problems.length > 0) {
    return fail('CHECK_FAILED', problems.join('; ') || `${invalid} invalid model(s)`, throwaway)
  }

  mkdirSync(outDir, { recursive: true })
  writeFileSync(existing, archiveBytes)
  const tree = renderPublishedTree({
    name: slug,
    versions: [
      ...index.prior.filter((entry) => entry.version !== version),
      { version, digest: `sha256:${digest}` },
    ],
  })
  writeFileSync(versionsFile, tree.files[VERSIONS])

  rmSync(base, { recursive: true, force: true })
  return {
    ok: true,
    name: declaredName,
    slug,
    version,
    archive: existing,
    digest,
    outDir,
    files: installed.files,
    throwaway,
    checks: { instances: instances.map((i) => i.target), invalid },
  }
}

/* ── fork ───────────────────────────────────────────────────────── */

/**
 * Copies an installed bluepriNNt as an owned one under a new name: the copy has no lock entry,
 * its blueprint.json names it, and the published `contents[]` and `distribution_url` are dropped,
 * because the fork is edited in place and is not that published unit any more.
 *
 * @param {{ from: string, as: string, domain: string }} options
 */
function forkBlueprint(options) {
  if (!options.from || !options.as)
    return fail('USAGE', 'fork needs <installed-name> --as <new-name>')
  if (!options.domain) return fail('USAGE', 'fork needs --domain <dir>')
  const blueprintsDir = join(resolve(options.domain), BLUEPRINTS_DIR)
  const source = join(blueprintsDir, options.from)
  const target = join(blueprintsDir, options.as)

  const lock = readLock(blueprintsDir)
  if (!lock.ok) return fail('LOCK_UNREADABLE', lock.reason)
  if (!existsSync(source) || !lock.blueprints[options.from]) {
    return fail(
      'NOT_INSTALLED',
      `${options.from} is not an installed bluepriNNt of this domaiNN (no lock entry); an owned one is edited in place`,
    )
  }
  if (existsSync(target)) return fail('TARGET_EXISTS', `${target} already exists`)

  cpSync(source, target, { recursive: true })
  const manifestPath = join(target, MANIFEST)
  const prior = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf-8')) : {}
  const { contents: _contents, distribution_url: _url, origin: _origin, ...rest } = prior
  writeFileSync(manifestPath, `${JSON.stringify({ ...rest, name: options.as }, null, 2)}\n`)

  if (lock.blueprints[options.as]) {
    const { [options.as]: _dropped, ...kept } = lock.blueprints
    writeLock(blueprintsDir, { blueprints: kept })
  }
  return { ok: /** @type {true} */ (true), name: options.as, from: options.from, path: target }
}

module.exports = {
  packageSlug,
  defaultOutDir,
  distributedConcepts,
  probeInstances,
  generateBlueprint,
  forkBlueprint,
}
