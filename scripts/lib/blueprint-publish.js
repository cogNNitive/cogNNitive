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
const { spawnSync } = require('node:child_process')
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
const { installBlueprintFromFile, URL_INSTALL_NOTICE } = require('./blueprint-file-install.js')
const { verifyRepo } = require('./blueprint-repo-check.js')
const { readZip } = require('./zip-read.js')
const { readLock, readProvenance, writeLock } = require('./blueprint-provenance.js')
// The generated .cjs ships no type declaration, so the naming-contract helpers are typed inline.
const { ensureNNFilename, parseName } =
  /** @type {{ ensureNNFilename: (stem: string) => string, parseName: (name: string) => { kind: string, stem: string, sidecarOf?: string } }} */ (
    require('../../skills/nn-preflight/scripts/lib/naming-contract.generated.cjs')
  )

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
 * @param {string} versionsFile
 * @param {string} expectedName
 * @param {{ tolerateLegacySlug?: boolean }} [opts]
 * @returns {{ ok: true, prior: Array<object> } | { ok: false, detail: string }}
 */
function priorIndex(versionsFile, expectedName, opts = {}) {
  if (!existsSync(versionsFile)) return { ok: true, prior: [] }
  let index
  try {
    index = JSON.parse(readFileSync(versionsFile, 'utf-8'))
  } catch (err) {
    return { ok: false, detail: `${versionsFile}: ${err.message}` }
  }
  const prior = Array.isArray(index && index.versions) ? index.versions : []
  const slug = packageSlug(expectedName)
  if (index && typeof index.name === 'string') {
    const matches =
      index.name === expectedName || (opts.tolerateLegacySlug === true && index.name === slug)
    if (!matches) {
      return { ok: false, detail: `${versionsFile} is the index of ${JSON.stringify(index.name)}` }
    }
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
 * Resolves the package directory name inside a cloned catalog repository, preferring an exact
 * match for `declaredName`, then a case-insensitive existing directory match (so Linux never
 * creates a duplicate folder and Windows matches `verifyRepo`'s `index.name === dirName`),
 * and falling back to `declaredName` for a new package.
 *
 * @param {string} clone
 * @param {string} declaredName
 * @returns {string}
 */
function resolveCatalogDir(clone, declaredName) {
  const dirs = readdirSync(clone, { withFileTypes: true }).filter((e) => e.isDirectory())
  const exact = dirs.find((e) => e.name === declaredName)
  if (exact) return exact.name
  const lower = declaredName.toLowerCase()
  const existing = dirs.find((e) => e.name.toLowerCase() === lower)
  return existing ? existing.name : declaredName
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
const META_SPEC_STEM_RE = /^(?:iNNfo|defiNNition)_V_\d+-\d+-\d+$/

function frontmatterOf(text) {
  const match = FRONTMATTER.exec(text)
  return match ? match[1] : ''
}

function scalar(front, key) {
  const match = new RegExp(`^${key}:\\s*"?([^"\\r\\n]*)"?\\s*$`, 'm').exec(front)
  return match ? match[1].trim() : null
}

/**
 * True when `file` is a canonical `iNNfo_V_*` or `defiNNition_V_*` NN spec filename.
 *
 * @param {string} file
 * @returns {boolean}
 */
function isMetaSpecFile(file) {
  const parsed = parseName(file)
  return parsed.kind === 'nn' && !parsed.sidecarOf && META_SPEC_STEM_RE.test(parsed.stem)
}

/**
 * Normalizes a meta-spec name or URL to its canonical NN filename, or `null` when
 * the candidate does not refer to an `iNNfo` / `defiNNition` meta-spec.
 *
 * @param {string | null | undefined} candidate
 * @returns {string | null}
 */
function normalizeMetaSpecFile(candidate) {
  if (!candidate) return null
  const clean = String(candidate)
    .trim()
    .replace(/^["']|["']$/g, '')
    .split(/[?#]/)[0]
  const base = clean.split(/[\\/]/).pop() || ''
  if (isMetaSpecFile(base)) return base
  if (META_SPEC_STEM_RE.test(base)) return ensureNNFilename(base)
  return null
}

/**
 * The meta-spec filename (`iNNfo_V_x-y-z_NN.md` or `defiNNition_V_x-y-z_NN.md`) that a spec's
 * frontmatter pins via `parent_spec` or `parent`, or `null` when it pins none.
 *
 * @param {string} specText
 * @returns {string | null}
 */
function metaSpecParentOf(specText) {
  const front = frontmatterOf(specText)
  if (!front) return null
  const candidates = []
  const lines = front.split(/\r?\n/)
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const ps = /^parent_spec:\s*(.*)$/.exec(line)
    if (ps) {
      const rest = ps[1].trim()
      if (rest) {
        const inlineUrl = /\burl\s*:\s*["']?([^"',}\s]+)/.exec(rest)
        const inlineName = /\bname\s*:\s*["']?([^"',}\s]+)/.exec(rest)
        if (inlineUrl) candidates.push(inlineUrl[1])
        if (inlineName) candidates.push(inlineName[1])
        if (!inlineUrl && !inlineName) candidates.push(rest)
      } else {
        for (let j = i + 1; j < lines.length; j += 1) {
          const sub = lines[j]
          if (sub.trim() === '') continue
          if (!/^\s+/.test(sub)) break
          const kv = /^\s+(url|name):\s*"?([^"\r\n]*)"?\s*$/.exec(sub)
          if (kv) candidates.push(kv[2].trim())
        }
      }
    }
  }
  const parent = scalar(front, 'parent')
  if (parent) candidates.push(parent)
  for (const candidate of candidates) {
    const file = normalizeMetaSpecFile(candidate)
    if (file) return file
  }
  return null
}

/**
 * Safe blueprint names listed under `includes:` in a spec's frontmatter.
 *
 * @param {string} specText
 * @returns {string[]}
 */
function includedBlueprintsOf(specText) {
  const front = frontmatterOf(specText)
  if (!front) return []
  const names = []
  const lines = front.split(/\r?\n/)
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^includes:\s*$/.test(lines[i])) continue
    for (let j = i + 1; j < lines.length; j += 1) {
      const sub = lines[j]
      if (sub.trim() === '') continue
      if (!/^\s+/.test(sub)) break
      const match = /^\s+(?:-\s+)?name:\s*"?([^"\r\n]+?)"?\s*$/.exec(sub)
      if (match) {
        const inc = match[1].trim()
        if (inc && !/[\\/]|\.\./.test(inc) && !names.includes(inc)) names.push(inc)
      }
    }
  }
  return names
}

/**
 * Ensures the throwaway domaiNN carries the meta-spec ancestor chain and any local `includes`
 * bluepriNNts referenced by the installed spec. `init_domain` seeds only the current default
 * meta-spec, so an owned bluepriNNt pinning an older meta-spec (e.g. `iNNfo_V_0-7-0`) would
 * otherwise fail offline `check_domain` even when the owning domaiNN carries that file under
 * `specs/` (#1443).
 *
 * @param {string} domain
 * @param {string} throwaway
 * @param {string} installedSpecText
 * @param {string} declaredName
 * @returns {{ ok: false, code: string, detail: string, throwaway: string | null } | null}
 */
function seedThrowawaySpecs(domain, throwaway, installedSpecText, declaredName) {
  const throwawaySpecs = join(throwaway, 'specs')
  const domainSpecs = join(domain, 'specs')
  const seenMeta = new Set()

  const seedAncestors = (content, ownerLabel) => {
    let file = metaSpecParentOf(content)
    while (file && !seenMeta.has(file)) {
      seenMeta.add(file)
      const dest = join(throwawaySpecs, file)
      let nextContent
      if (existsSync(dest)) {
        nextContent = readFileSync(dest, 'utf-8')
      } else if (existsSync(join(domainSpecs, file))) {
        mkdirSync(throwawaySpecs, { recursive: true })
        cpSync(join(domainSpecs, file), dest)
        nextContent = readFileSync(dest, 'utf-8')
      } else {
        const seeded = existsSync(throwawaySpecs)
          ? readdirSync(throwawaySpecs)
              .filter((f) => isMetaSpecFile(f))
              .sort()
          : []
        return fail(
          'PARENT_SPEC_UNAVAILABLE',
          `${ownerLabel} pins parent_spec ${file}, which init_domain did not seed ` +
            `(throwaway specs/: ${seeded.length > 0 ? seeded.join(', ') : 'none'}) and ` +
            `${domainSpecs} does not carry. Hydrate ${file} into ${domainSpecs} or update ` +
            `parent_spec in spec_NN.md.`,
          throwaway,
        )
      }
      file = metaSpecParentOf(nextContent)
    }
    return null
  }

  const rootFailure = seedAncestors(installedSpecText, declaredName)
  if (rootFailure) return rootFailure

  const seenIncludes = new Set([declaredName.toLowerCase()])
  const queue = [...includedBlueprintsOf(installedSpecText)]
  while (queue.length > 0) {
    const incName = queue.shift()
    const key = incName.toLowerCase()
    if (seenIncludes.has(key)) continue
    seenIncludes.add(key)

    const destDir = join(throwaway, BLUEPRINTS_DIR, incName)
    const srcDir = join(domain, BLUEPRINTS_DIR, incName)
    const flatFile = ensureNNFilename(incName)
    const flatDest = join(throwawaySpecs, flatFile)
    const flatSrc = join(domainSpecs, flatFile)
    let incSpecText = null

    if (existsSync(join(destDir, 'spec_NN.md'))) {
      incSpecText = readFileSync(join(destDir, 'spec_NN.md'), 'utf-8')
    } else if (existsSync(join(srcDir, 'spec_NN.md'))) {
      cpSync(srcDir, destDir, {
        recursive: true,
        filter: (src) => !isNotShipped(relative(srcDir, src).split(sep).join('/')),
      })
      incSpecText = readFileSync(join(destDir, 'spec_NN.md'), 'utf-8')
    } else if (existsSync(flatDest)) {
      incSpecText = readFileSync(flatDest, 'utf-8')
    } else if (existsSync(flatSrc)) {
      mkdirSync(throwawaySpecs, { recursive: true })
      cpSync(flatSrc, flatDest)
      incSpecText = readFileSync(flatDest, 'utf-8')
    }

    if (incSpecText !== null) {
      const incFailure = seedAncestors(incSpecText, incName)
      if (incFailure) return incFailure
      for (const nested of includedBlueprintsOf(incSpecText)) queue.push(nested)
    }
  }
  return null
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

  // The install folder, manifest and versions.json name preserve the declared name (`TestLab`,
  // `ShelfNN`, `coNNtent`); the lowercase slug is used for archive filenames and `_packages/<slug>`.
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
  const index = priorIndex(versionsFile, declaredName, { tolerateLegacySlug: true })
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

  const installedSpecText = readFileSync(join(installed.path, 'spec_NN.md'), 'utf-8')
  const seeded = seedThrowawaySpecs(domain, throwaway, installedSpecText, declaredName)
  if (seeded) return seeded

  let instances
  try {
    instances = probeInstances(distributedConcepts(installedSpecText))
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
    name: declaredName,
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

/* ── publish ────────────────────────────────────────────────────── */

/*
 * Contract: openspec/changes/blueprint-publish/specs/blueprint-package/spec.md.
 *
 * `publish` delivers the candidate `generate` wrote and never builds: the bytes it ships are the
 * bytes whose digest `generate` recorded. Its gate is the packaging procedure's evidence, read
 * from the run files `procedure_record` writes under `executions/`.
 */

const CURATED_REPO = 'cogNNitive/cogNNitive_blueprints'
const PACKAGING_PROCEDURE = 'package_domain_as_blueprint_procedures_NN.md'
const PUBLISH_TARGETS = ['curated', 'third-party']

/** The default runner: one process, its output captured, never a shell. */
function runProcess(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: opts.cwd, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 })
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', error: r.error }
}

/** `## NN <Concept>: <name>` elements of a kNNowledge document, with their `key:: value` fields. */
function elementsOf(text) {
  const elements = []
  let current = null
  for (const line of String(text).split(/\r?\n/)) {
    const heading = /^## NN ([^:]+):\s*(.*)$/.exec(line)
    if (heading) {
      current = { concept: heading[1].trim(), name: heading[2].trim(), fields: {} }
      elements.push(current)
      continue
    }
    if (/^#{1,6}\s/.test(line)) {
      current = null
      continue
    }
    const field = current && /^([a-z_]+)::\s*(.*?)\s*$/.exec(line)
    if (field) current.fields[field[1]] = field[2]
  }
  return elements
}

/** The `params` of a run header: a JSON string holding the JSON object. */
function runParams(raw) {
  try {
    let value = JSON.parse(raw)
    if (typeof value === 'string') value = JSON.parse(value)
    return value && typeof value === 'object' ? value : {}
  } catch (_) {
    return {}
  }
}

/**
 * The gate: a completed `package-domain-as-blueprint` run for this bluepriNNt whose
 * `package-report` carries the candidate digest and which recorded a passing showcase check.
 *
 * @returns {{ ok: true, run: string } | { ok: false, detail: string }}
 */
function readGate(domain, name, digest) {
  const executions = join(domain, 'executions')
  const missing = []
  const runs = existsSync(executions)
    ? readdirSync(executions, { withFileTypes: true }).filter((e) => e.isDirectory())
    : []
  for (const entry of runs) {
    const dir = join(executions, entry.name)
    for (const file of readdirSync(dir).filter((f) => f.endsWith('_executions_NN.md'))) {
      const elements = elementsOf(readFileSync(join(dir, file), 'utf-8'))
      const header = elements.find((e) => e.concept === 'Procedure Execution')
      if (!header) continue
      const procedure = (header.fields.procedure || '').replace(/\\/g, '/')
      if (!procedure.endsWith(`/${PACKAGING_PROCEDURE}`)) continue
      const params = runParams(header.fields.params || '')
      if (String(params.name || '').toLowerCase() !== name.toLowerCase()) continue
      const run = header.fields.slug || entry.name
      if (header.fields.state !== 'completed') {
        missing.push(`run ${run} is ${header.fields.state || 'not completed'}`)
        continue
      }
      const step = (slug) =>
        elements.find((e) => e.concept === 'Step Run' && e.fields.slug === slug)
      const artifact = (slug) =>
        elements.find(
          (e) =>
            e.concept === 'Run Artifact' &&
            e.fields.slug === slug &&
            e.fields.status === 'validated',
        )
      const showcase = step('showcase-check')
      if (!showcase || showcase.fields.status !== 'done' || !artifact('showcase-report')) {
        missing.push(`run ${run} recorded no passing showcase check`)
        continue
      }
      const report = artifact('package-report')
      const reportFile = report && join(domain, report.fields.value || '')
      const text = reportFile && existsSync(reportFile) ? readFileSync(reportFile, 'utf-8') : ''
      if (!text.toLowerCase().includes(digest)) {
        missing.push(
          `run ${run}: its package-report digest is not the candidate's sha256:${digest}`,
        )
        continue
      }
      return { ok: /** @type {true} */ (true), run }
    }
  }
  const what =
    missing.length > 0
      ? missing.join('; ')
      : `no run of package-domain-as-blueprint for ${name} under ${executions}`
  return {
    ok: false,
    detail: `${what}. Complete the package-domain-as-blueprint procedure for this candidate, showcase check included.`,
  }
}

/** Reads the candidate `generate` wrote for the version blueprint.json declares. */
function readCandidate(options) {
  const domain = resolve(options.domain)
  const owned = join(domain, BLUEPRINTS_DIR, options.name)
  if (!existsSync(join(domain, DOMAIN_MANIFEST))) {
    return fail('NOT_A_DOMAIN', `${domain} holds no ${DOMAIN_MANIFEST}`)
  }
  let manifest
  try {
    manifest = JSON.parse(readFileSync(join(owned, MANIFEST), 'utf-8'))
  } catch (err) {
    return fail('NO_MANIFEST', `${join(owned, MANIFEST)}: ${err.message}`)
  }
  const declaredName =
    typeof manifest.name === 'string' && manifest.name.trim() !== ''
      ? manifest.name.trim()
      : options.name
  const slug = packageSlug(declaredName)
  const version = manifest.version
  const outDir = resolve(options.out || defaultOutDir(domain, slug))
  const file = archiveNameFor(slug, version)
  const archive = join(outDir, file)
  if (!version || !existsSync(archive)) {
    return fail(
      'NO_CANDIDATE',
      `${outDir} holds no ${file}. Run generate for ${declaredName} ${version || '(no version)'} first.`,
    )
  }
  const bytes = readFileSync(archive)
  const digest = sha256(bytes)
  let index = null
  try {
    index = JSON.parse(readFileSync(join(outDir, VERSIONS), 'utf-8'))
  } catch (_) {
    index = null
  }
  const entry = ((index && index.versions) || []).find((v) => v && v.version === version)
  const recorded = entry
    ? String(entry.digest || '')
        .replace(/^sha256:/i, '')
        .toLowerCase()
    : ''
  if (recorded !== digest) {
    return fail(
      'DIGEST_MISMATCH',
      entry
        ? `${archive} is sha256:${digest} but ${join(outDir, VERSIONS)} records ${entry.digest}; restore it, or delete it and generate again.`
        : `${join(outDir, VERSIONS)} lists no ${version}; generate it again.`,
    )
  }
  return {
    ok: /** @type {true} */ (true),
    domain,
    declaredName,
    slug,
    version,
    outDir,
    file,
    archive,
    bytes,
    digest,
  }
}

/** Files of `<dir>` relative to it, `/`-separated. */
function filesUnder(dir, rel = '') {
  const out = []
  for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const path = rel ? `${rel}/${entry.name}` : entry.name
    if (entry.isDirectory()) out.push(...filesUnder(dir, path))
    else out.push(path)
  }
  return out
}

/**
 * Delivers a generated candidate: a pull request to the curated catalog, or the upload list of a
 * third-party host. Never builds, never pushes `main`, never merges, never edits `catalog.json`.
 *
 * @param {{ name: string, domain: string, to: string, out?: string, address?: string, dryRun?: boolean,
 *   repo?: string, exec?: Function, tmpRoot?: string, log?: (line: string) => void }} options
 */
async function publishBlueprint(options) {
  const log = options.log || ((line) => console.log(line))
  const exec = options.exec || runProcess
  const repo = options.repo || CURATED_REPO
  if (!options.name) return fail('USAGE', 'publish needs the name of an owned bluepriNNt')
  if (!options.domain) return fail('USAGE', 'publish needs --domain <dir>')
  if (!PUBLISH_TARGETS.includes(options.to)) {
    return fail('USAGE', 'publish needs --to curated|third-party')
  }

  const candidate = readCandidate(options)
  if (candidate.ok === false) return candidate
  const { declaredName, version, outDir, file, archive, bytes, digest } = candidate
  const gate = readGate(candidate.domain, declaredName, digest)
  if (gate.ok === false) return fail('GATE_NOT_PASSED', gate.detail)

  if (options.to === 'third-party') {
    log('  upload these files to the folder that serves the package:')
    log(archive)
    log(join(outDir, VERSIONS))
    if (options.address) log(`  package address: ${options.address}`)
    else {
      log(
        '  package address: the URL of the folder you upload them to; it depends on where you host it.',
      )
    }
    log(`  warning: ${URL_INSTALL_NOTICE}`)
    return {
      ok: /** @type {true} */ (true),
      to: 'third-party',
      upload: [archive, join(outDir, VERSIONS)],
    }
  }

  const branch = `publish/${declaredName}-${version}`
  const title = `feat(${declaredName}): publish ${version}`
  const tree = readZip(bytes).map((entry) => entry.path)
  if (options.dryRun) {
    log('  dry run: nothing cloned, pushed or opened')
    log(`  repository: ${repo}`)
    log(`  branch: ${branch} (from main)`)
    log(`  pull request: ${title}`)
    log('  commit:')
    log(`    ${declaredName}/${file}`)
    log(`    ${declaredName}/${VERSIONS} (appends ${version})`)
    for (const path of tree) log(`    ${declaredName}/${path}`)
    return { ok: /** @type {true} */ (true), to: 'curated', dryRun: true, branch, title }
  }

  const auth = exec('gh', ['auth', 'status'])
  if (auth.error || auth.status !== 0) {
    const why = auth.error ? auth.error.message : (auth.stderr || auth.stdout).trim()
    return fail('GH_UNAVAILABLE', `gh is not installed or not authenticated: ${why}`)
  }
  const listed = exec('gh', [
    'pr',
    'list',
    '--repo',
    repo,
    '--head',
    branch,
    '--state',
    'open',
    '--json',
    'url',
  ])
  if (listed.status !== 0) return fail('GH_FAILED', `gh pr list: ${listed.stderr.trim()}`)
  const open = JSON.parse(listed.stdout || '[]')
  if (open.length > 0) {
    log(`  already open: ${open[0].url}`)
    return {
      ok: /** @type {true} */ (true),
      to: 'curated',
      existing: true,
      url: open[0].url,
      branch,
    }
  }

  const base = mkdtempSync(join(options.tmpRoot || tmpdir(), 'nn-publish-'))
  const clone = join(base, 'catalog')
  const step = (code, cmd, args) => {
    const r = exec(cmd, args)
    return r.error || r.status !== 0
      ? fail(
          code,
          `${cmd} ${args.join(' ')}: ${(r.error ? r.error.message : r.stderr).trim()}`,
          base,
        )
      : null
  }
  const cloned = step('CLONE_FAILED', 'gh', ['repo', 'clone', repo, clone])
  if (cloned) return cloned
  const branched = step('CLONE_FAILED', 'git', [
    '-C',
    clone,
    'checkout',
    '-q',
    '-b',
    branch,
    'origin/main',
  ])
  if (branched) return branched

  const packageDir = resolveCatalogDir(clone, declaredName)
  const target = join(clone, packageDir)
  const index = priorIndex(join(target, VERSIONS), packageDir)
  if (index.ok === false) return fail('PACKAGE_MISMATCH', index.detail, base)
  if (index.prior.some((entry) => entry && entry.version === version)) {
    return fail(
      'VERSION_EXISTS',
      `${repo} already lists ${packageDir} ${version}; a published version never changes. Bump the version.`,
      base,
    )
  }
  const current = existsSync(join(target, VERSIONS))
    ? JSON.parse(readFileSync(join(target, VERSIONS), 'utf-8'))
    : { name: packageDir, versions: [] }

  // The extracted tree replaces the stale one; published archives and the index stay.
  if (existsSync(target)) {
    for (const path of filesUnder(target)) {
      if (path === VERSIONS || (!path.includes('/') && path.endsWith('.zip'))) continue
      rmSync(join(target, path), { force: true })
    }
  }
  for (const entry of readZip(bytes)) {
    mkdirSync(dirname(join(target, entry.path)), { recursive: true })
    writeFileSync(join(target, entry.path), entry.data)
  }
  writeFileSync(join(target, file), bytes)
  const versions = Array.isArray(current.versions) ? current.versions : []
  writeFileSync(
    join(target, VERSIONS),
    `${JSON.stringify(
      {
        ...current,
        name: packageDir,
        versions: [...versions, { version, file, digest: `sha256:${digest}` }],
      },
      null,
      2,
    )}\n`,
  )

  const committed =
    step('COMMIT_FAILED', 'git', ['-C', clone, 'add', '-A', '--', packageDir]) ||
    step('COMMIT_FAILED', 'git', ['-C', clone, 'commit', '-q', '-m', title])
  if (committed) return committed

  const checked = verifyRepo(clone, { baseRef: 'origin/main' })
  if (checked.errors.length > 0) {
    for (const error of checked.errors) log(`  violation: ${error}`)
    return fail(
      'REPO_GATE_FAILED',
      `the repository gate reported ${checked.errors.length} violation(s); nothing was pushed`,
      base,
    )
  }

  const pushed = step('PUSH_FAILED', 'git', [
    '-C',
    clone,
    'push',
    '-q',
    'origin',
    `${branch}:refs/heads/${branch}`,
  ])
  if (pushed) return pushed
  const body =
    `Publishes ${packageDir} ${version}: \`${packageDir}/${file}\` (sha256:${digest}), its \`${VERSIONS}\` entry ` +
    `and the refreshed \`${packageDir}/\` tree.\n\nGate: packaging run \`${gate.run}\` completed with a passing ` +
    `showcase check.\n\nOpened by \`skills-manager.js publish\`.\n`
  const created = exec('gh', [
    'pr',
    'create',
    '--repo',
    repo,
    '--base',
    'main',
    '--head',
    branch,
    '--title',
    title,
    '--body',
    body,
  ])
  if (created.error || created.status !== 0) {
    return fail('PR_FAILED', `gh pr create: ${(created.stderr || '').trim()}`, base)
  }
  const url = created.stdout.trim().split(/\r?\n/).pop()
  rmSync(base, { recursive: true, force: true })
  log(`  pull request: ${url}`)
  return { ok: /** @type {true} */ (true), to: 'curated', url, branch }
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
  publishBlueprint,
  forkBlueprint,
}
