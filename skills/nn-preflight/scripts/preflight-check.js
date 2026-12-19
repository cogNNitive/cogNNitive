#!/usr/bin/env node

/**
 * skills/nn-preflight/scripts/preflight-check.js
 *
 * Lightweight, zero-dependency environment readiness and integrity auditor
 * for the cogNNitive ecosystem.
 *
 * Checks:
 *   1. Node.js runtime (>= 18 required)
 *   2. Installed skills vs manifest pinned commits (~/.agents/skills/ and bootstrap-state.json)
 *   3. MCP server bundle and version vs manifest pins (~/.agents/mcp/ or .cogNNitive/)
 *   4. Level 2 templates vs manifest pins (~/.agents/templates/)
 *
 * Exit Codes:
 *   0: All components are installed and up-to-date (or non-blocking warning).
 *   1: Components are missing or outdated; user confirmation required before proceeding.
 *   2: Fatal runtime blocker (e.g. Node.js < 18).
 *
 * Flags:
 *   --json          Emit machine-readable JSON output
 *   --manifest-url  Override default manifest URL
 *   --skills-dir    Override ~/.agents/skills directory
 *   --blueprints-dir Override ~/.agents/bluepriNNts directory
 *   --state-file    Override ~/.agents/bootstrap-state.json
 */

const fs = require('fs')
const os = require('os')
const path = require('path')
const http = require('http')
const https = require('https')
const crypto = require('crypto')
const { parseFocusedYaml, parseFrontmatter } = require('./lib/yaml-lite')
const { diffSkillDir } = require('./lib/skill-content-hash')
const { discoverModels, scanWorkspaceLineage } = require('./lineage-audit')
// ONE linking rule for the CLI and `check_domain`: the reader lives in the repository and
// is bundled into the distributed skills, so the two never grow two opinions again.
const { readLocks: readProvenanceLocks, provenanceForModel: linkProvenance } = /** @type {any} */ (
  require('./lib/provenance-link-repo.generated.cjs')
)
const { loadChannels: loadBlueprintChannels } = /** @type {any} */ (
  require('./lib/blueprint-channels.generated.cjs')
)
const { auditDomain } = require('./domain-audit')
const { isProjectableName, classifyProjection, hashTree } = require('./lib/projection')
// Generated CJS mirror: tsc cannot infer its exports, so the cast restates the contract.
const { isOsShellFile, isBackupDir } = /** @type {any} */ (require('./lib/fs-noise.generated.cjs'))
// The bundle is a generated CJS mirror whose exports tsc cannot infer; the cast restates its contract.
const { SPEC_FILENAME, ensureNNFilename, isSidecarName, rawPathOfSidecar, sidecarPathOf } =
  /** @type {any} */ (require('./lib/naming-contract.generated.cjs'))

const DEFAULT_MANIFEST_URL = process.env.SM_MANIFEST_URL || 'https://cognnitive.com/use/manifest.md'
const FALLBACK_MANIFEST_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/docs/use/manifest.md'

const DEFAULT_SKILLS_DIR = path.join(os.homedir(), '.agents', 'skills')
const DEFAULT_BLUEPRINTS_DIR = path.join(os.homedir(), '.agents', 'bluepriNNts')
const DEFAULT_MCP_DIR = path.join(os.homedir(), '.agents', 'mcp')
const DEFAULT_STATE_FILE = path.join(os.homedir(), '.agents', 'bootstrap-state.json')

/**
 * Canonical Level-2 template catalog. Wired in as a Tier-3 workspace check:
 * an available template upgrade is informational and never blocks.
 *
 * Resolution is remote-first (AD-3): the Pages copy is canonical
 * (same-origin for the editor), the raw.githubusercontent copy is the
 * fallback. When both fail, upgrade detection degrades to offline.
 */
const DEFAULT_BLUEPRINT_CATALOG_URL = 'https://cognnitive.com/innfo/blueprints/catalog.json'
const FALLBACK_BLUEPRINT_CATALOG_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/catalog.json'

/**
 * Installed-blueprint catalog (`release_tag` per optional vertical). Same
 * resolution sources as the workspace template catalog plus the in-repo copy;
 * used to compare installed catalog bluepriNNts against their release pin.
 */
const DEFAULT_CATALOG_URL = process.env.SM_CATALOG || DEFAULT_BLUEPRINT_CATALOG_URL
const FALLBACK_CATALOG_URL = FALLBACK_BLUEPRINT_CATALOG_URL
const REPO_CATALOG_PATH = path.resolve(
  __dirname,
  '..',
  '..',
  '..',
  'iNNfo',
  'specs',
  'bluepriNNts',
  'catalog.json',
)

/**
 * Canonical channel freshness summary published by CI on every push to main.
 * Read-only informational signal: reports pin identity, pin age, and commit drift.
 * Single URL, no raw.githubusercontent fallback (file is not committed to git, ADR-004).
 */
const FRESHNESS_URL = process.env.SM_FRESHNESS_URL || 'https://cognnitive.com/use/freshness.json'

function formatAge(isoDateStr) {
  if (!isoDateStr) return 'unknown age'
  const tagTime = new Date(isoDateStr).getTime()
  if (Number.isNaN(tagTime)) return 'unknown age'
  const diffMs = Date.now() - tagTime
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  if (days <= 0) return '0 days old'
  if (days === 1) return '1 day old'
  return `${days} days old`
}

function requestFor(url) {
  return url.startsWith('https:') ? https.request : http.request
}

function fetchString(url, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const req = requestFor(url)(
      url,
      {
        headers: { 'User-Agent': 'cogNNitive-preflight-auditor' },
        timeout: timeoutMs,
      },
      (res) => {
        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode} while fetching ${url}`))
        }
        let data = ''
        res.on('data', (chunk) => (data += chunk))
        res.on('end', () => resolve(data))
      },
    )
    req.on('timeout', () => {
      req.destroy()
      reject(new Error(`Timeout fetching manifest after ${timeoutMs}ms`))
    })
    req.on('error', reject)
    req.end()
  })
}

/**
 * Reads the bootstrap state. A missing file is an empty state. An unparseable
 * file is copied to `<file>.corrupt-<timestamp>` and the check fails.
 */
function loadState(file) {
  if (!fs.existsSync(file)) {
    return { manifest: DEFAULT_MANIFEST_URL, skills: {}, blueprints: {}, mcp: {}, projections: {} }
  }
  const raw = fs.readFileSync(file, 'utf-8').replace(/^\uFEFF/, '')
  let data
  try {
    data = JSON.parse(raw)
  } catch (err) {
    const copy = `${file}.corrupt-${new Date().toISOString().replace(/[:.]/g, '-')}`
    fs.copyFileSync(file, copy)
    throw new Error(
      `State file ${file} is not valid JSON (${err.message}). A copy was saved to ${copy}. ` +
        'Fix or delete the state file, then run the check again.',
    )
  }
  return {
    manifest: data.manifest || DEFAULT_MANIFEST_URL,
    skills: data.skills || {},
    blueprints: data.blueprints || {},
    mcp: data.mcp || {},
    projections: data.projections || {},
  }
}

function parseManifest(text) {
  const doc = parseFocusedYaml(parseFrontmatter(text))
  const bootstrap = doc['agent-bootstrap']
  if (!bootstrap || typeof bootstrap !== 'object') {
    throw new Error('agent-bootstrap block missing from manifest')
  }
  return {
    version: bootstrap.version || 'unknown',
    skills: Array.isArray(bootstrap.skills) ? bootstrap.skills : [],
    blueprints: Array.isArray(bootstrap.blueprints) ? bootstrap.blueprints : [],
    // Exposes the published `console-assets` block so its resolved `ref` can be
    // compared against the freshness JSON's `nn-console` pin, the same way
    // `skills`/`templates` already are (Defect 1 fix).
    consoleAssets: Array.isArray(bootstrap['console-assets']) ? bootstrap['console-assets'] : [],
  }
}

/* ── Workspace spec freshness scan (--workspace-dir) ───────────────── */

const SPEC_SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.spec-cache',
  'backups',
  'archive',
])

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf-8').digest('hex')
}

/**
 * Split a spec filename into `{ base, version }`. The base drops the `_NN` /
 * `_spec` suffix and the version (`_V_x-y-z`); `version` is `null` when the
 * name carries none (legacy versionless caches).
 */
function specIdentity(fileName) {
  const stem = String(fileName)
    .toLowerCase()
    .replace(/\.(md|markdown)$/, '')
  const [namePart, version] = stem.split('_v_')
  return { base: namePart.replace(/_(nn|spec|f)$/, ''), version: version || null }
}

/**
 * True only when `url` names the very document stored at `filePath` — i.e. the
 * file is a cache OF that URL, not a document that merely references it.
 * `parent_spec.url` names the parent document, so it never qualifies; comparing
 * a specialization against its parent would always report a false `stale`.
 *
 * Identity is the URL basename matching the local filename, a shared base name
 * when exactly one side is versionless (legacy `procedures_NN.md`), or — for
 * the canonical package layout, whose URL basename is the generic `spec_NN.md`
 * (or `spec.md`) — the URL's parent directory matching the local directory.
 */
function urlIdentifiesLocalFile(url, filePath) {
  let segments
  try {
    const parsed = new URL(url)
    if (!/^https?:$/i.test(parsed.protocol)) return false
    segments = parsed.pathname.split('/').filter(Boolean)
  } catch {
    return false
  }
  const urlName = segments[segments.length - 1] || ''
  const localName = path.basename(filePath)
  if (urlName.toLowerCase() === localName.toLowerCase()) return true
  if (urlName.toLowerCase() === 'spec_nn.md' || urlName.toLowerCase() === 'spec.md') {
    const urlDir = (segments[segments.length - 2] || '').toLowerCase()
    const localDir = path.basename(path.dirname(filePath)).toLowerCase()
    return urlDir !== '' && urlDir === localDir
  }
  const a = specIdentity(localName)
  const b = specIdentity(urlName)
  return a.base === b.base && (a.version === null) !== (b.version === null)
}

/** Node native fetch with an AbortController timeout (mirrors `fetchString`). */
async function fetchWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await fetch(url, { signal: controller.signal })
    if (!resp.ok) throw new Error(`HTTP ${resp.status} while fetching ${url}`)
    return await resp.text()
  } finally {
    clearTimeout(timer)
  }
}

/** Recursive `.md` walk of `<workspace>/specs/`, skipping staging and cache dirs. */
function walkSpecs(dir, files) {
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.staging-')) continue
      if (SPEC_SKIP_DIRS.has(entry.name)) continue
      walkSpecs(path.join(dir, entry.name), files)
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(path.join(dir, entry.name))
    }
  }
}

/**
 * Content-hash freshness scan of a workspace's `specs/` tree against each
 * file's own canonical URL (`spec_url`). Only files whose `spec_url` names the
 * file itself are compared; `parent_spec.url` is never a comparison URL (it
 * names the parent document, so the hash would always differ). Files without a
 * self-identifying URL are skipped silently; unreachable remotes are recorded
 * as `offline` (warning only, never a blocker).
 */
async function scanWorkspaceSpecs(workspaceDir) {
  const files = []
  walkSpecs(path.join(workspaceDir, 'specs'), files)

  let stale = 0
  let fresh = 0
  let offline = 0
  const items = []

  for (const file of files) {
    let content
    try {
      content = fs.readFileSync(file, 'utf-8')
    } catch {
      continue
    }
    let fm
    try {
      fm = parseFocusedYaml(parseFrontmatter(content))
    } catch {
      continue // no frontmatter → not an iNNfo spec, skip silently
    }
    const url = fm.spec_url
    if (!url || !urlIdentifiesLocalFile(url, file)) continue

    const relPath = path.relative(workspaceDir, file).replace(/\\/g, '/')
    const localHash = sha256(content)
    let status
    let detail
    try {
      const remote = await fetchWithTimeout(url)
      status = sha256(remote) === localHash ? 'fresh' : 'stale'
    } catch (err) {
      status = 'offline'
      detail = err.message
    }

    if (status === 'stale') stale++
    else if (status === 'fresh') fresh++
    else offline++

    const item = { type: 'spec-freshness', name: relPath, url, status }
    if (detail) item.detail = detail
    items.push(item)
  }

  return { stale, fresh, offline, items }
}

/* ── Workspace source integrity scan (--workspace-dir) ─────────────── */

const SOURCE_SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.spec-cache',
  'backups',
  'archive',
  'staging',
])

function walkSourceDir(dir, onFile) {
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name.startsWith('~$') || isOsShellFile(entry.name)) {
      continue
    }
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.staging-')) continue
      if (isBackupDir(entry.name)) continue
      if (SOURCE_SKIP_DIRS.has(entry.name)) continue
      walkSourceDir(fullPath, onFile)
    } else if (entry.isFile()) {
      onFile(fullPath, entry.name)
    }
  }
}

/**
 * Universal source integrity audit across sources/import/ and sources/conversations/.
 * Every raw file is checked against its co-located sidecar
 * (`<file>_sidecar_NN.md`): no sidecar is `missing`, a sidecar `sha256` that no
 * longer matches the raw bytes is `hash_mismatch`, and a sidecar whose raw file
 * is not present is `bytes-absent`, a non-blocking warning. Nothing is ever deleted.
 * `staging/` is scratch.
 */
function scanWorkspaceSources(workspaceDir) {
  const sourcesDir = path.join(workspaceDir, 'sources')

  const subtrees = {
    import: { total: 0, normalized: 0, unnormalized: 0 },
    conversations: { total: 0, normalized: 0, unnormalized: 0 },
  }

  const unnormalizedList = []
  const bytesAbsentList = []
  const items = []
  let totalCount = 0
  let normalizedCount = 0
  let unnormalizedCount = 0

  const MEDIA_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a', '.mp4', '.ogg', '.flac', '.aac'])
  const toRel = (abs) => path.relative(workspaceDir, abs).replace(/\\/g, '/')

  for (const treeName of ['import', 'conversations']) {
    const treeDir = path.join(sourcesDir, treeName)
    if (!fs.existsSync(treeDir)) continue

    const rawFiles = []
    const sidecars = []
    walkSourceDir(treeDir, (filePath, name) => {
      ;(isSidecarName(name) ? sidecars : rawFiles).push(filePath)
    })

    for (const file of rawFiles) {
      const relPath = toRel(file)
      const isMedia = MEDIA_EXTENSIONS.has(path.extname(file).toLowerCase())
      subtrees[treeName].total++
      totalCount++

      const sidecarFile = path.join(workspaceDir, sidecarPathOf(relPath))
      if (fs.existsSync(sidecarFile)) {
        let storedHash = ''
        try {
          const fm = parseFocusedYaml(parseFrontmatter(fs.readFileSync(sidecarFile, 'utf-8'))) || {}
          storedHash = String(fm.sha256 || '')
            .trim()
            .toLowerCase()
        } catch {
          // unreadable sidecar: treated as unverifiable below
        }
        let currentHash = null
        try {
          currentHash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
        } catch {
          // cannot read file
        }
        if (!storedHash || storedHash !== currentHash) {
          unnormalizedCount++
          subtrees[treeName].unnormalized++
          unnormalizedList.push({ path: relPath, subtree: treeName, reason: 'hash_mismatch' })
          items.push({
            type: 'source-integrity',
            name: relPath,
            status: 'stale',
            detail:
              'Source content has changed since it was cognitivized (sidecar sha256 mismatch). Run `node scripts/index.js --scan` or `--cognitivize <path>`.',
          })
        } else {
          normalizedCount++
          subtrees[treeName].normalized++
        }
      } else if (isMedia) {
        // Un-transcribed raw media is informational, non-blocking
        subtrees[treeName].normalized++
        normalizedCount++
        items.push({
          type: 'source-integrity',
          name: relPath,
          status: 'raw-media',
          detail: 'Raw media primary source (pending transcription). Non-blocking.',
        })
      } else {
        unnormalizedCount++
        subtrees[treeName].unnormalized++
        unnormalizedList.push({ path: relPath, subtree: treeName, reason: 'missing' })
        items.push({
          type: 'source-integrity',
          name: relPath,
          status: 'unnormalized',
          detail:
            'Source has no co-located sidecar. Run `node scripts/index.js --scan` or `--cognitivize <path>`.',
        })
      }
    }

    // A sidecar whose raw file is absent is a warning, not a blocker: a checkout without
    // media (a git worktree, a fresh clone) has no binaries, and the sidecar alone keeps the
    // hash, size and provenance, so lineage and citations to it still resolve.
    for (const sidecar of sidecars) {
      const relSidecar = toRel(sidecar)
      const missingSource = rawPathOfSidecar(relSidecar)
      if (!missingSource || fs.existsSync(path.join(workspaceDir, missingSource))) continue
      bytesAbsentList.push({ path: relSidecar, missing_source: missingSource })
      items.push({
        type: 'source-integrity',
        name: relSidecar,
        status: 'bytes-absent',
        detail: `Raw file not present in this checkout: ${missingSource}. Its sidecar keeps the hash, size and provenance, so lineage and citations to the sidecar still resolve. If the file should be here, link the media into this checkout or restore it from the backup.`,
      })
    }
  }

  // Text policy: raw-byte hashes survive a checkout only when the domaiNN carries `* -text`.
  const attributesFile = path.join(workspaceDir, '.gitattributes')
  const textPolicyOk =
    fs.existsSync(attributesFile) &&
    fs
      .readFileSync(attributesFile, 'utf-8')
      .split(/\r?\n/)
      .some((line) => line.trim() === '* -text')
  if (!textPolicyOk) {
    items.push({
      type: 'source-integrity',
      name: '.gitattributes',
      status: 'text-policy-missing',
      detail:
        'The domaiNN has no `* -text` line in .gitattributes; line-ending conversion can break raw-byte sha256 checks.',
    })
  }

  return {
    total: totalCount,
    normalized: normalizedCount,
    unnormalized: unnormalizedCount,
    bytesAbsent: bytesAbsentList.length,
    sources_integrity: {
      ok: unnormalizedCount === 0,
      text_policy_ok: textPolicyOk,
      subtrees,
      unnormalized: unnormalizedList,
      bytes_absent: bytesAbsentList,
    },
    items,
  }
}

/* ── Template Composition & Semantic AST Validator ─────────────────── */

/**
 * Inspects Level 2 blueprint compositions across specs/bluepriNNts and specs/.
 * Evaluates:
 *   1. Resolvability of all `includes:` definitions on disk.
 *   2. Absence of cyclic includes.
 *   3. Absence of colliding/conflicting concept definitions.
 *   4. Resolvability of matrix `source::` and `target::` endpoints within the composed AST.
 *
 * @param {object} options
 * @param {string} [options.workspaceDir]
 * @param {string} [options.blueprintsDir]
 * @returns {{ validCount: number, blockerCount: number, warningCount: number, items: Array<any> }}
 */
function validateBlueprintCompositions(options = {}) {
  const { workspaceDir, blueprintsDir } = options
  const searchDirs = []

  if (workspaceDir) {
    const wsSpecs = path.join(workspaceDir, 'specs')
    if (fs.existsSync(wsSpecs)) searchDirs.push(wsSpecs)
  } else if (blueprintsDir && fs.existsSync(blueprintsDir)) {
    searchDirs.push(blueprintsDir)
  } else {
    const repoRoot = path.resolve(__dirname, '../../../..')
    const repoSpecs = path.join(repoRoot, 'specs')
    if (fs.existsSync(repoSpecs)) searchDirs.push(repoSpecs)
  }

  // Also include resolver fallback search dirs
  const resolverDirs = [...searchDirs]
  const repoRoot = path.resolve(__dirname, '../../../..')
  const repoSpecs = path.join(repoRoot, 'specs')
  if (fs.existsSync(repoSpecs) && !resolverDirs.includes(repoSpecs)) {
    resolverDirs.push(repoSpecs)
  }

  const templateFiles = new Map()

  function walkBlueprints(dir) {
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const ent of entries) {
      if (ent.name.startsWith('.') || SPEC_SKIP_DIRS.has(ent.name)) continue
      const fullPath = path.join(dir, ent.name)
      if (ent.isDirectory()) {
        walkBlueprints(fullPath)
      } else if (ent.isFile() && ent.name.endsWith('.md')) {
        try {
          const content = fs.readFileSync(fullPath, 'utf8')
          let fm = {}
          try {
            fm = parseFocusedYaml(parseFrontmatter(content)) || {}
          } catch {}
          // Note: fm.level here is always a string — this file parses with
          // ./lib/yaml-lite, a separate parser from nn-core's
          // parseFrontmatter, whose parseScalar never coerces to a number
          // (design ADR-007). The numeric comparisons removed here were dead.
          if (fm.level === '1') continue
          if (fm.level === '2' || Array.isArray(fm.includes)) {
            templateFiles.set(fullPath, { name: ent.name, content, fm })
          }
        } catch {}
      }
    }
  }

  for (const d of searchDirs) {
    walkBlueprints(d)
  }

  const results = {
    validCount: 0,
    blockerCount: 0,
    warningCount: 0,
    items: [],
  }

  if (templateFiles.size === 0) {
    return results
  }

  function resolveIncludeFile(incName, parentFilePath) {
    const rawName =
      typeof incName === 'object' && incName !== null
        ? incName.name || incName.path || ''
        : String(incName)
    const cleanName = rawName.replace(/\\/g, '/')
    const slug = path
      .basename(cleanName, '.md')
      .toLowerCase()
      .replace(/[\s_]+/g, '-')
    const baseNoVersion = cleanName.replace(/_V_[\d.-]+/i, '')
    const slugNoVersion = slug.replace(/-v-[\d-]+/i, '')
    const urlBase =
      typeof incName === 'object' && incName?.url ? path.basename(incName.url, '.md') : ''
    // A url ending in the generic spec file names its directory, not the include. Using
    // `spec_NN` as the stem resolves back to the including spec_NN.md and reports a cycle (#1713).
    const urlStem =
      urlBase.toLowerCase() === SPEC_FILENAME.replace(/\.md$/, '').toLowerCase()
        ? path.basename(path.dirname(incName.url))
        : urlBase
    const urlSlug = urlStem ? urlStem.toLowerCase().replace(/[\s_]+/g, '-') : ''

    const parentDir = path.dirname(parentFilePath)
    const namesToTry = [cleanName, baseNoVersion, slug, slugNoVersion, urlStem, urlSlug].filter(
      Boolean,
    )

    const candidates = []
    for (const n of namesToTry) {
      candidates.push(
        path.resolve(parentDir, n),
        path.resolve(parentDir, `${n}.md`),
        path.resolve(parentDir, ensureNNFilename(n)),
        path.resolve(parentDir, n, SPEC_FILENAME),
        path.resolve(parentDir, n, ensureNNFilename(n)),
        path.resolve(parentDir, '..', n),
        path.resolve(parentDir, '..', `${n}.md`),
        path.resolve(parentDir, '..', ensureNNFilename(n)),
        path.resolve(parentDir, '..', n, SPEC_FILENAME),
      )
      for (const searchDir of resolverDirs) {
        candidates.push(
          path.join(searchDir, n),
          path.join(searchDir, `${n}.md`),
          path.join(searchDir, ensureNNFilename(n)),
          path.join(searchDir, n, SPEC_FILENAME),
          path.join(searchDir, n, ensureNNFilename(n)),
        )
      }
    }

    for (const cand of candidates) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
        return cand
      }
    }

    for (const [absPath, info] of templateFiles.entries()) {
      const stem = path
        .basename(absPath, '.md')
        .toLowerCase()
        .replace(/_nn$/, '')
        .replace(/[\s_]+/g, '-')
      const folder = path
        .basename(path.dirname(absPath))
        .toLowerCase()
        .replace(/[\s_]+/g, '-')
      if (
        stem === slug ||
        folder === slug ||
        stem === slugNoVersion ||
        folder === slugNoVersion ||
        (urlSlug && (stem === urlSlug || folder === urlSlug)) ||
        info.name === cleanName ||
        info.name === `${cleanName}.md` ||
        info.name === baseNoVersion ||
        info.name === `${baseNoVersion}.md`
      ) {
        return absPath
      }
    }

    return null
  }

  function extractConceptsAndMatrices(content) {
    const concepts = new Set()
    const matrices = []

    const indexMatch = content.match(/# NN index\b([\s\S]*?)(?=\n# NN |\n# [^#]|$)/i)
    if (indexMatch) {
      const itemMatches = indexMatch[1].matchAll(/\*\s*\[\[(.*?)\]\]/g)
      for (const m of itemMatches) {
        const c = m[1].trim()
        if (c) concepts.add(c)
      }
    }

    const conceptDefMatches = content.matchAll(/## NN Concept Definition:\s*(.+?)(?:\r?\n|$)/gi)
    for (const m of conceptDefMatches) {
      const c = m[1].trim()
      if (c) concepts.add(c)
    }

    const sectionMatches = content.matchAll(
      /^# NN (?!index|Matrix|Field|Marker|Relation|Procedure|Procedures|Sources|Models|Artifacts|Concept Definition|Actions)(.+?)(?:\r?\n|$)/gim,
    )
    for (const m of sectionMatches) {
      const c = m[1].trim()
      if (c) concepts.add(c)
    }

    const matrixBlocks = content.split(/## NN Matrix Definition:\s*/i)
    for (let i = 1; i < matrixBlocks.length; i++) {
      const block = matrixBlocks[i]
      const name = block.split(/\r?\n/)[0].trim()
      const sourceMatch = block.match(/^\s*source::\s*(.+?)\s*$/m)
      const targetMatch = block.match(/^\s*target::\s*(.+?)\s*$/m)
      if (sourceMatch && targetMatch) {
        matrices.push({
          name,
          source: sourceMatch[1].trim(),
          target: targetMatch[1].trim(),
        })
      }
    }

    return { concepts, matrices }
  }

  for (const [absPath, tmplInfo] of templateFiles.entries()) {
    const relName = workspaceDir
      ? path.relative(workspaceDir, absPath).replace(/\\/g, '/')
      : path.basename(absPath)
    const fm = tmplInfo.fm
    const includes = Array.isArray(fm.includes) ? fm.includes : []

    const rootData = extractConceptsAndMatrices(tmplInfo.content)
    const composedConcepts = new Map()
    // Reserved L1 pseudo-concepts are always resolvable.
    for (const r of ['concepts', 'elements']) {
      composedConcepts.set(r, { originalName: r, sourceFile: '<reserved>' })
    }
    for (const c of rootData.concepts) {
      composedConcepts.set(c.toLowerCase(), { originalName: c, sourceFile: relName })
    }

    const allMatrices = [...rootData.matrices]
    let hasBlocker = false
    let hasWarning = false
    // An include that never loads takes its concepts and matrices with it; those endpoint
    // failures are a consequence of the include blocker, so they are not reported again (#1713).
    let hasUnloadedInclude = false
    const blockerDetails = []
    const warningDetails = []

    const queue = includes.map((inc) => ({ inc, chain: [absPath] }))

    while (queue.length > 0) {
      const { inc, chain } = queue.shift()
      const incPath = resolveIncludeFile(inc, chain[chain.length - 1])
      const incLabel = typeof inc === 'object' && inc !== null ? inc.name : String(inc)

      if (!incPath) {
        hasBlocker = true
        hasUnloadedInclude = true
        blockerDetails.push(`Unresolved include "${incLabel}"`)
        continue
      }

      if (chain.includes(incPath)) {
        hasBlocker = true
        blockerDetails.push(
          `Cyclic include detected: ${[...chain, incPath].map((p) => path.basename(p)).join(' -> ')}`,
        )
        continue
      }

      let subContent
      try {
        subContent = fs.readFileSync(incPath, 'utf8')
      } catch {
        hasBlocker = true
        hasUnloadedInclude = true
        blockerDetails.push(`Cannot read included template "${incLabel}" at "${incPath}"`)
        continue
      }

      const subData = extractConceptsAndMatrices(subContent)
      const subRelName = workspaceDir
        ? path.relative(workspaceDir, incPath).replace(/\\/g, '/')
        : path.basename(incPath)

      for (const c of subData.concepts) {
        const key = c.toLowerCase()
        const existing = composedConcepts.get(key)
        if (existing && existing.sourceFile !== subRelName && existing.sourceFile !== relName) {
          hasWarning = true
          warningDetails.push(
            `Concept collision: "${c}" is defined in both "${existing.sourceFile}" and "${subRelName}"`,
          )
        } else if (!existing) {
          composedConcepts.set(key, { originalName: c, sourceFile: subRelName })
        }
      }

      allMatrices.push(...subData.matrices)

      let subFm = {}
      try {
        subFm = parseFocusedYaml(parseFrontmatter(subContent)) || {}
      } catch {}
      if (Array.isArray(subFm.includes)) {
        for (const nextInc of subFm.includes) {
          queue.push({ inc: nextInc, chain: [...chain, incPath] })
        }
      }
    }

    for (const mat of allMatrices) {
      const srcKey = mat.source.toLowerCase()
      const tgtKey = mat.target.toLowerCase()
      const hasSrc = composedConcepts.has(srcKey)
      const hasTgt = composedConcepts.has(tgtKey)

      if (!hasSrc || !hasTgt) {
        if (hasUnloadedInclude) continue
        hasBlocker = true
        const missing = []
        if (!hasSrc) missing.push(`source "${mat.source}"`)
        if (!hasTgt) missing.push(`target "${mat.target}"`)
        blockerDetails.push(`Matrix "${mat.name}" references unresolvable ${missing.join(' and ')}`)
      }
    }

    if (hasBlocker) {
      results.blockerCount++
      results.items.push({
        type: 'template-composition',
        name: relName,
        status: 'blocker',
        detail: blockerDetails.join('; '),
      })
    } else if (hasWarning) {
      results.warningCount++
      results.items.push({
        type: 'template-composition',
        name: relName,
        status: 'warning',
        detail: warningDetails.join('; '),
      })
    } else {
      results.validCount++
      results.items.push({
        type: 'template-composition',
        name: relName,
        status: 'ok',
        detail: `Valid composition (${composedConcepts.size} concepts, ${allMatrices.length} matrices)`,
      })
    }
  }

  return results
}

/**
 * Audits recorded AI agent skill projections against canonical skills on disk.
 * @param {Record<string, any>} state - Loaded bootstrap-state.json object.
 * @param {string} skillsDir - Canonical skills directory.
 * @param {string} [homedir] - Optional home directory override for testing.
 * @returns {{ total: number, inSync: number, drift: number, items: Array<any> }}
 */
function auditSkillProjections(state, skillsDir, homedir = os.homedir()) {
  const items = []
  let total = 0
  let inSync = 0
  let drift = 0

  const projections = state.projections || {}
  for (const [agent, agentEntry] of Object.entries(projections)) {
    if (!agentEntry || typeof agentEntry !== 'object') continue
    const skills = agentEntry.skills || {}

    for (const [skillName, proj] of Object.entries(skills)) {
      if (!proj || typeof proj !== 'object') continue
      total++
      const canonicalSrc = path.resolve(proj.source || path.join(skillsDir, skillName))
      const targetDir =
        agentEntry.dir ||
        (agent === 'opencode'
          ? path.join(homedir, '.config', 'opencode', 'skills')
          : agent === 'claude'
            ? path.join(homedir, '.claude', 'skills')
            : agent === 'antigravity'
              ? path.join(homedir, '.gemini', 'config', 'skills')
              : path.join(homedir, `.${agent}`, 'skills'))
      const dest = path.resolve(targetDir, skillName)

      const classification = classifyProjection(dest, canonicalSrc)
      let status = 'in-sync'
      let detail = 'In sync with canonical.'

      if (classification === 'absent') {
        status = 'missing'
        detail = 'Projected skill directory or link does not exist.'
      } else if (classification === 'link-dangling') {
        status = 'dangling'
        detail = 'Projected symlink points to non-existent target.'
      } else if (classification === 'link-wrong') {
        status = 'wrong-target'
        detail = 'Projected symlink points to unexpected target.'
      } else if (classification === 'link-ok') {
        status = 'in-sync'
        detail = 'Symlink projection in sync with canonical.'
      } else if (classification === 'dir') {
        if (proj.method === 'copy') {
          const srcHash = hashTree(canonicalSrc, isProjectableName)
          const destHash = hashTree(dest, isProjectableName)
          if (srcHash && destHash && srcHash === destHash) {
            status = 'in-sync'
            detail = 'Mirror copy projection in sync with canonical.'
          } else {
            status = 'stale'
            detail = 'Projected copy content has drifted from canonical.'
          }
        } else {
          status = 'stale'
          detail = 'Expected symlink projection but found unlinked directory.'
        }
      }

      if (status === 'in-sync') {
        inSync++
      } else {
        drift++
      }

      items.push({
        type: 'skill-projection',
        name: `${agent}/${skillName}`,
        agent,
        skill: skillName,
        method: proj.method,
        status,
        detail,
        dest,
        source: canonicalSrc,
      })
    }
  }

  return { total, inSync, drift, items }
}

/* ── Installed catalog blueprints + declared dependencies ─────────── */

/**
 * Loads the installed-blueprint catalog (`catalog.json`). Resolution order: an
 * explicit path/URL, the `COGNNITIVE_CATALOG` / `SM_CATALOG` override, the
 * in-repo copy, then the published Pages URL and its raw GitHub fallback.
 * Returns `null` (never throws) when nothing resolves: the catalog check is
 * informational and must not block a preflight run.
 * @param {{ catalogUrl?: string | null }} [options]
 * @returns {Promise<object | null>}
 */
async function loadPreflightCatalog(options = {}) {
  const explicit = options.catalogUrl || process.env.COGNNITIVE_CATALOG || process.env.SM_CATALOG
  const sources = explicit
    ? [explicit]
    : [REPO_CATALOG_PATH, DEFAULT_CATALOG_URL, FALLBACK_CATALOG_URL]
  for (const source of sources) {
    try {
      if (isUrl(source)) return JSON.parse(await fetchWithTimeout(source, 4000))
      if (fs.existsSync(source)) return JSON.parse(fs.readFileSync(source, 'utf-8'))
    } catch {
      // try the next source
    }
  }
  return null
}

/** @param {string} value */
function isUrl(value) {
  return /^https?:\/\//i.test(String(value))
}

/**
 * Finds a catalog entry by blueprint name (case-insensitive) across the
 * `blueprints` and `frozen` partitions.
 * @param {object | null} catalog
 * @param {string} name
 * @returns {object | null}
 */
function findCatalogEntry(catalog, name) {
  if (!catalog) return null
  const wanted = String(name).toLowerCase()
  for (const [key, entry] of Object.entries(catalog.blueprints || {})) {
    if (key.toLowerCase() === wanted) return entry
    if (entry && entry.name && String(entry.name).toLowerCase() === wanted) return entry
  }
  return null
}

/**
 * True when an executable named `name` is resolvable on `PATH` (respecting
 * `PATHEXT` on Windows). Pure `fs` scan: no child process, no shell.
 * @param {string} name
 * @returns {boolean}
 */
function binaryOnPath(name) {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean)
  const exts =
    process.platform === 'win32'
      ? (process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean)
      : ['']
  for (const dir of dirs) {
    for (const ext of exts) {
      try {
        const candidate = path.join(dir, name + ext.toLowerCase())
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return true
      } catch {
        // unreadable PATH entry: keep scanning
      }
    }
  }
  return false
}

/**
 * True when the running Node major is below the floor declared in a semver
 * range such as `>=22` or `>=20.9.0`.
 * @param {string} floor
 * @returns {boolean}
 */
function nodeBelowFloor(floor) {
  const match = String(floor).match(/(\d+)/)
  if (!match) return false
  const running = parseInt(process.versions.node.split('.')[0], 10)
  return running < parseInt(match[1], 10)
}

/**
 * Compares installed optional catalog bluepriNNts (and their embedded skills)
 * against the catalog `release_tag`, and evaluates the declared `depends_on` of
 * every installed skill: the CLI version against its `package.json` pin,
 * required binaries on `PATH`, the Node floor, and required env keys. Env
 * misses and unknown/unreleased catalog entries never block; a wrong CLI
 * version, a missing binary or a Node below the floor are reported with the fix.
 * @param {Record<string, any>} state
 * @param {string[]} manifestBlueprintNames
 * @param {object | null} catalog
 * @param {string} skillsDir
 * @returns {{ items: Array<any>, catalogTotal: number, catalogOutdated: number, dependencyIssues: number, envWarnings: number }}
 */
function auditCatalogAndDependencies(state, manifestBlueprintNames, catalog, skillsDir) {
  const items = []
  let catalogTotal = 0
  let catalogOutdated = 0
  let dependencyIssues = 0
  let envWarnings = 0

  const manifestNames = new Set(manifestBlueprintNames)

  for (const [name, entry] of Object.entries(state.blueprints || {})) {
    if (manifestNames.has(name)) continue
    catalogTotal++
    const catalogEntry = findCatalogEntry(catalog, name)
    const installedTag = entry && entry.commit
    let status
    if (!catalogEntry) status = 'unknown'
    else if (!catalogEntry.release_tag) status = 'unreleased'
    else if (installedTag === catalogEntry.release_tag) status = 'current'
    else status = 'outdated'
    if (status === 'outdated') catalogOutdated++
    items.push({
      type: 'catalog',
      name,
      status,
      installed: installedTag || null,
      release_tag: catalogEntry ? catalogEntry.release_tag || null : null,
    })

    if (catalogEntry && catalogEntry.release_tag) {
      for (const [skillName, skillEntry] of Object.entries(state.skills || {})) {
        if (!skillEntry || skillEntry.source_blueprint !== name) continue
        const skillStatus = skillEntry.commit === catalogEntry.release_tag ? 'current' : 'outdated'
        if (skillStatus === 'outdated') catalogOutdated++
        items.push({ type: 'catalog-skill', name: skillName, blueprint: name, status: skillStatus })
      }
    }
  }

  for (const [skillName, skillEntry] of Object.entries(state.skills || {})) {
    if (!skillEntry) continue
    const skillDir = path.join(skillsDir, skillName)
    const skillFile = path.join(skillDir, 'SKILL.md')
    if (!fs.existsSync(skillFile)) continue

    let deps = null
    try {
      deps =
        parseFocusedYaml(parseFrontmatter(fs.readFileSync(skillFile, 'utf-8'))).depends_on || null
    } catch {
      deps = null
    }
    if (!deps || typeof deps !== 'object') continue

    /** @type {Record<string, string>} */
    let pinned = {}
    try {
      pinned =
        JSON.parse(fs.readFileSync(path.join(skillDir, 'package.json'), 'utf-8')).dependencies || {}
    } catch {
      pinned = {}
    }

    for (const cli of deps.cli || []) {
      if (!cli || !cli.name || !Object.prototype.hasOwnProperty.call(pinned, cli.name)) continue
      let installedVersion
      try {
        installedVersion = JSON.parse(
          fs.readFileSync(path.join(skillDir, 'node_modules', cli.name, 'package.json'), 'utf-8'),
        ).version
      } catch {
        installedVersion = undefined
      }
      if (installedVersion && installedVersion !== String(pinned[cli.name])) {
        dependencyIssues++
        items.push({
          type: 'blueprint-dependency',
          name: skillName,
          dependency: cli.name,
          status: 'cli-version-mismatch',
          detail: `CLI '${cli.name}' is ${installedVersion}, expected ${pinned[cli.name]}. Run: node skills-manager.js update ${skillName}`,
        })
      }
    }

    for (const bin of deps.binaries || []) {
      if (!bin) continue
      if (!binaryOnPath(bin)) {
        dependencyIssues++
        items.push({
          type: 'blueprint-dependency',
          name: skillName,
          dependency: bin,
          status: 'binary-missing',
          detail: `Required binary '${bin}' was not found on PATH. Install it and re-run preflight.`,
        })
      }
    }

    if (deps.node && nodeBelowFloor(deps.node)) {
      dependencyIssues++
      items.push({
        type: 'blueprint-dependency',
        name: skillName,
        dependency: 'node',
        status: 'node-below-floor',
        detail: `Node ${deps.node} required, detected v${process.versions.node}`,
      })
    }

    for (const env of deps.env || []) {
      if (!env || !env.name || env.required === false) continue
      if (!process.env[env.name]) {
        envWarnings++
        items.push({
          type: 'blueprint-dependency',
          name: skillName,
          dependency: env.name,
          status: 'env-missing',
          detail: `Required environment key '${env.name}' is not set${env.purpose ? ` (${env.purpose})` : ''}.`,
        })
      }
    }
  }

  return { items, catalogTotal, catalogOutdated, dependencyIssues, envWarnings }
}

/**
 * Recomputes the content hash of every installed skill with a recorded hash and
 * reports a differing skill as `modified locally`, naming the files. Warning
 * only: never changes the exit code. A skill with no recorded hash is unknown
 * and is not reported.
 * @param {Record<string, any>} state
 * @param {string} skillsDir
 * @returns {{ items: Array<any>, count: number }}
 */
function auditModifiedSkills(state, skillsDir) {
  const items = []
  let count = 0
  for (const [skillName, entry] of Object.entries(state.skills || {})) {
    if (!entry || !entry.files) continue
    const dir = path.join(skillsDir, skillName)
    if (!fs.existsSync(dir)) continue
    let diff
    try {
      diff = diffSkillDir(dir, entry.files)
    } catch {
      continue
    }
    if (!diff.modified) continue
    count++
    const files = [...diff.changed, ...diff.added, ...diff.removed]
    items.push({
      type: 'skill-modification',
      name: skillName,
      status: 'modified-locally',
      files,
      detail: `Hand-edited file(s): ${files.join(', ')}`,
    })
  }
  return { items, count }
}

/** Invalid domaiNN models or an engine older than the domaiNN declares need action; an unsynced manifest only warns. */
function hasDomainIssues(summary) {
  return (
    (summary.domainModelsInvalid || 0) > 0 ||
    (summary.blueprintEnginesBehind || 0) > 0 ||
    (summary.domainLegacyBlockers || 0) > 0
  )
}

async function runCheck(options = {}) {
  const manifestUrl = options.manifestUrl || process.env.SM_MANIFEST_URL || DEFAULT_MANIFEST_URL
  const skillsDir = options.skillsDir || DEFAULT_SKILLS_DIR
  const blueprintsDir = options.blueprintsDir || DEFAULT_BLUEPRINTS_DIR
  const mcpDir = options.mcpDir || DEFAULT_MCP_DIR
  const stateFile = options.stateFile || DEFAULT_STATE_FILE
  const workspaceDir = options.workspaceDir || null

  const results = {
    timestamp: new Date().toISOString(),
    status: 'OK',
    exitCode: 0,
    node: {
      version: process.versions.node,
      major: parseInt(process.versions.node.split('.')[0], 10),
      ok: true,
    },
    manifest: {
      url: manifestUrl,
      source: null,
      primaryUrl: null,
      primaryError: null,
      reachable: true,
      error: null,
    },
    summary: {
      skillsTotal: 0,
      skillsOutdated: 0,
      skillsMissing: 0,
      mcpTotal: 0,
      mcpOutdated: 0,
      mcpMissing: 0,
      templatesTotal: 0,
      templatesOutdated: 0,
      templatesMissing: 0,
      specsStale: 0,
      specsFresh: 0,
      specsOffline: 0,
      sourcesTotal: 0,
      sourcesNormalized: 0,
      sourcesUnnormalized: 0,
      sourcesBytesAbsent: 0,
      blueprintModelsScanned: 0,
      templateUpgradesAvailable: 0,
      blueprintModelsCurrent: 0,
      blueprintModelsAhead: 0,
      blueprintModelsUnlisted: 0,
      blueprintModelsUnpinned: 0,
      domainModelsInvalid: 0,
      domainManifestUnregistered: 0,
      blueprintEnginesBehind: 0,
      domainLegacyBlockers: 0,
      templateCatalogOffline: 0,
      templatesCompositionValid: 0,
      templatesCompositionBlockers: 0,
      templatesCompositionWarnings: 0,
      projectionsTotal: 0,
      projectionsInSync: 0,
      projectionsDrift: 0,
      catalogTotal: 0,
      catalogOutdated: 0,
      blueprintDependencyIssues: 0,
      blueprintDependencyWarnings: 0,
      skillsModifiedLocally: 0,
    },
    sources_integrity: {
      ok: true,
      text_policy_ok: true,
      subtrees: {
        import: { total: 0, normalized: 0, unnormalized: 0 },
        conversations: { total: 0, normalized: 0, unnormalized: 0 },
      },
      unnormalized: [],
      bytes_absent: [],
    },
    freshnessLines: [],
    items: [],
  }

  // 1. Node.js check
  if (results.node.major < 18) {
    results.node.ok = false
    results.status = 'BLOCKER'
    results.exitCode = 2
    results.items.push({
      type: 'runtime',
      name: 'node',
      status: 'blocker',
      detail: `Node.js >= 18 required, detected v${process.versions.node}`,
    })
    return results
  }

  // 1b. Workspace scans (opt-in via --workspace-dir). Runs
  // before the manifest fetch so the manifest-offline early return below can
  // still fold staleness or unnormalized sources into ACTION_REQUIRED / exit 1.
  if (workspaceDir) {
    const specResults = await scanWorkspaceSpecs(workspaceDir)
    results.summary.specsStale = specResults.stale
    results.summary.specsFresh = specResults.fresh
    results.summary.specsOffline = specResults.offline
    results.items.push(...specResults.items)

    const sourceResults = scanWorkspaceSources(workspaceDir)
    results.summary.sourcesTotal = sourceResults.total
    results.summary.sourcesNormalized = sourceResults.normalized
    results.summary.sourcesUnnormalized = sourceResults.unnormalized
    results.summary.sourcesBytesAbsent = sourceResults.bytesAbsent
    results.sources_integrity = sourceResults.sources_integrity
    results.items.push(...sourceResults.items)

    // Tier 3 — workspace template upgrade detection (read-only, informational).
    // Only queries the catalog when the workspace actually contains Level-3 models.
    if (discoverModels(workspaceDir).length > 0) {
      const catalogUrls = options.templateCatalogUrl
        ? [options.templateCatalogUrl]
        : [DEFAULT_BLUEPRINT_CATALOG_URL, FALLBACK_BLUEPRINT_CATALOG_URL]
      let catalog = null
      for (const catalogUrl of catalogUrls) {
        try {
          catalog = JSON.parse(await fetchWithTimeout(catalogUrl, 4000))
          break
        } catch {
          // try the next catalog URL
        }
      }
      if (!catalog) {
        results.summary.templateCatalogOffline = 1
        results.items.push({
          type: 'template-catalog',
          name: 'catalog.json',
          status: 'offline',
          detail: `Template catalog unreachable (${catalogUrls.join(' / ')}); upgrade detection skipped.`,
        })
      }
      if (catalog) {
        // Installed provenance: the same rule `check_domain` applies, over the same two
        // locks, so the CLI and the tool cannot report different statuses for one unit.
        // A lock that cannot be read is named, never treated as empty.
        const locks = readProvenanceLocks({ workspaceDir, blueprintsDir })
        const unreadable = locks.filter((lock) => !lock.ok)
        if (unreadable.length > 0) {
          results.items.push({
            type: 'blueprint-provenance',
            name: 'provenance-lock',
            status: 'warning',
            detail:
              'Installed provenance could not be read, so recorded units classify against the catalog: ' +
              unreadable.map((lock) => `${lock.file}: ${lock.reason}`).join('; '),
          })
        }
        let channels = []
        try {
          channels = (await loadBlueprintChannels()).channels
        } catch (err) {
          // A broken or unreachable channel list must not fail the whole preflight: the
          // linking rule falls back to "an origin under no known channel is third-party".
          results.items.push({
            type: 'blueprint-provenance',
            name: 'channels',
            status: 'warning',
            detail: `Channel list could not be read, so a unit is third-party unless it is in the catalog: ${err && err.message ? err.message : String(err)}`,
          })
        }
        const upgrade = scanWorkspaceLineage(
          workspaceDir,
          catalog,
          (model) =>
            linkProvenance({ parentUrl: model.parentUrl || null, locks, channels }).provenance,
        )
        results.summary.blueprintModelsScanned = upgrade.summary.modelsScanned
        results.summary.templateUpgradesAvailable = upgrade.summary.upgradeAvailable
        results.summary.blueprintModelsCurrent = upgrade.summary.current
        results.summary.blueprintModelsAhead = upgrade.summary.ahead
        results.summary.blueprintModelsUnlisted = upgrade.summary.unlisted
        results.summary.blueprintModelsUnpinned = upgrade.summary.unpinned
        results.items.push(...upgrade.items)
      }
    }

    // 1b-ii. domaiNN audit: models wherever the manifest and the placement rules
    // put them (not only kNNowledge/), engine drift, unsynced manifest. Catalog-free.
    const domain = auditDomain(workspaceDir, { blueprintsDir })
    results.summary.blueprintModelsScanned = Math.max(
      results.summary.blueprintModelsScanned,
      domain.summary.modelsScanned,
    )
    results.summary.domainModelsInvalid = domain.summary.invalid
    results.summary.domainManifestUnregistered = domain.summary.unregistered
    results.summary.blueprintEnginesBehind = domain.summary.enginesBehind
    results.summary.domainLegacyBlockers = domain.summary.legacyBlockers || 0
    results.items.push(...domain.items)
  }

  const state = loadState(stateFile)

  // 1c. Audit skill projections recorded in state (runs offline before manifest fetch)
  const projAudit = auditSkillProjections(state, skillsDir, options.homedir)
  results.summary.projectionsTotal = projAudit.total
  results.summary.projectionsInSync = projAudit.inSync
  results.summary.projectionsDrift = projAudit.drift
  results.items.push(...projAudit.items)

  // 2. Fetch Manifest
  let manifest
  let manifestFetchError = null
  const manifestUrlsToTry = options.manifestUrl
    ? [options.manifestUrl]
    : [manifestUrl, options.fallbackManifestUrl || FALLBACK_MANIFEST_URL]
  let primaryError = null

  for (const [index, url] of manifestUrlsToTry.entries()) {
    try {
      const raw = await fetchString(url)
      manifest = parseManifest(raw)
      results.manifest.url = url
      results.manifest.source = options.manifestUrl
        ? 'override'
        : index === 0
          ? 'primary'
          : 'fallback'
      results.manifest.primaryError = index === 0 ? null : primaryError
      results.manifest.primaryUrl = index === 0 ? null : manifestUrlsToTry[0]
      manifestFetchError = null
      break
    } catch (err) {
      if (index === 0) primaryError = err.message
      manifestFetchError = err.message
    }
  }

  if (!manifest) {
    results.manifest.reachable = false
    results.manifest.error = manifestFetchError
    results.items.push({
      type: 'network',
      name: 'manifest',
      status: 'warning',
      detail: `Could not verify remote manifest (${manifestFetchError}). Using local state offline.`,
    })
    // Offline mode: do not block if local files exist — but stale workspace
    // specs, unnormalized sources, or projection drift are still a hard failure and must not be masked by the early return.
    if (
      results.summary.specsStale > 0 ||
      results.summary.sourcesUnnormalized > 0 ||
      results.summary.projectionsDrift > 0 ||
      hasDomainIssues(results.summary)
    ) {
      results.status = 'ACTION_REQUIRED'
      results.exitCode = 1
    }
    return results
  }

  // 2b. Fetch Freshness (informational only, non-blocking, silent on any failure, ADR-004/ADR-005)
  const targetFreshnessUrl = options.freshnessUrl || FRESHNESS_URL
  let freshnessData = null
  try {
    const rawFreshness = await fetchWithTimeout(targetFreshnessUrl, 4000)
    freshnessData = JSON.parse(rawFreshness)
  } catch {
    // Silent omission on any error / timeout / invalid JSON (ADR-005)
  }

  if (freshnessData && freshnessData.subsystems && typeof freshnessData.subsystems === 'object') {
    const nnMcpSkill = manifest.skills.find(
      (s) => Array.isArray(s.mcp) && s.mcp.some((m) => m && m.name === 'nn-mcp'),
    )
    const nnMcpEntry = nnMcpSkill ? nnMcpSkill.mcp.find((m) => m && m.name === 'nn-mcp') : null
    const nnConsoleEntry = manifest.consoleAssets.find((a) => a && a.ref)

    // Fallback path label shown only when a subsystem reports no touched files
    // (e.g. zero drift), per the published tracked-subsystem prefixes.
    const SUBSYSTEM_PATH_LABELS = {
      skills: 'skills/',
      templates: 'iNNfo/specs/bluepriNNts/',
      'nn-mcp': 'iNNfo/packages/nn-mcp/',
      'nn-console': 'iNNfo/specs/bluepriNNts/console/',
    }
    const MAX_FILES_SHOWN = 3

    const targets = [
      { key: 'skills', manifestRef: (manifest.skills.find((s) => s && s.ref) || {}).ref },
      { key: 'templates', manifestRef: (manifest.blueprints.find((t) => t && t.ref) || {}).ref },
      { key: 'nn-mcp', manifestRef: nnMcpEntry ? nnMcpEntry.ref : undefined },
      { key: 'nn-console', manifestRef: nnConsoleEntry ? nnConsoleEntry.ref : undefined },
    ]
    for (const { key, manifestRef } of targets) {
      const entry = freshnessData.subsystems[key]
      if (
        entry &&
        manifestRef &&
        entry.pinnedTag === manifestRef &&
        typeof entry.commitsSincePin === 'number'
      ) {
        const age = formatAge(entry.pinnedTagDate)
        const filesTouched = Array.isArray(entry.filesTouched) ? entry.filesTouched : []
        let filesDisplay
        if (filesTouched.length === 0) {
          filesDisplay = SUBSYSTEM_PATH_LABELS[key] || key
        } else if (filesTouched.length <= MAX_FILES_SHOWN) {
          filesDisplay = filesTouched.join(', ')
        } else {
          const shown = filesTouched.slice(0, MAX_FILES_SHOWN).join(', ')
          filesDisplay = `${shown}, and ${filesTouched.length - MAX_FILES_SHOWN} more`
        }
        results.freshnessLines.push(
          `ℹ️  Channel freshness: ${key} pinned to ${entry.pinnedTag} (${age}); main has ${entry.commitsSincePin} later commit(s) touching ${filesDisplay} — informational, not a blocker.`,
        )
      }
    }
  }

  // 3. Audit Skills & declared MCPs
  for (const skill of manifest.skills) {
    results.summary.skillsTotal++
    const skillDir = path.join(skillsDir, skill.name)
    const dirExists = fs.existsSync(skillDir)
    const recorded = state.skills[skill.name]
    let skillStatus = 'up-to-date'

    if (!dirExists) {
      skillStatus = 'missing'
      results.summary.skillsMissing++
    } else if (!recorded || recorded.commit !== skill.commit) {
      skillStatus = 'outdated'
      results.summary.skillsOutdated++
    }

    if (dirExists) {
      const pkgPath = path.join(skillDir, 'package.json')
      if (fs.existsSync(pkgPath)) {
        try {
          const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
          const nodeModulesDir = path.join(skillDir, 'node_modules')
          const hasNodeModules = fs.existsSync(nodeModulesDir)
          const deps = Object.keys(pkg.dependencies || {})
          const missingDeps = []
          if (!hasNodeModules) {
            missingDeps.push(...deps)
          } else {
            for (const dep of deps) {
              if (!fs.existsSync(path.join(nodeModulesDir, dep))) {
                missingDeps.push(dep)
              }
            }
          }
          if (missingDeps.length > 0) {
            results.summary.skillsDependenciesMissing =
              (results.summary.skillsDependenciesMissing || 0) + 1
            results.items.push({
              type: 'skill-dependency',
              name: skill.name,
              status: 'missing',
              detail: `Missing npm dependencies (${missingDeps.join(', ')}) in skill "${skill.name}". Run: cd "${skillDir}" && npm install`,
            })
          }
        } catch {
          // ignore malformed package.json
        }
      }
    }

    results.items.push({
      type: 'skill',
      name: skill.name,
      version: skill.version,
      installedCommit: recorded ? recorded.commit.slice(0, 7) : null,
      pinnedCommit: skill.commit ? skill.commit.slice(0, 7) : null,
      status: skillStatus,
    })

    // Audit MCP declared inside skill
    if (Array.isArray(skill.mcp)) {
      for (const mcp of skill.mcp) {
        results.summary.mcpTotal++
        const bundlePath = path.join(mcpDir, `${mcp.name}.bundle.js`)
        const bundleExists = fs.existsSync(bundlePath)
        const recordedMcp = state.mcp[mcp.name]
        let mcpStatus = 'up-to-date'

        if (!bundleExists) {
          mcpStatus = 'missing'
          results.summary.mcpMissing++
        } else if (
          mcp.version &&
          recordedMcp &&
          recordedMcp.version &&
          recordedMcp.version !== mcp.version
        ) {
          mcpStatus = 'outdated'
          results.summary.mcpOutdated++
        }

        results.items.push({
          type: 'mcp',
          name: mcp.name,
          version: mcp.version,
          installedVersion: recordedMcp
            ? recordedMcp.version
            : bundleExists
              ? 'local-bundle'
              : null,
          status: mcpStatus,
        })
      }
    }
  }

  // 4. Audit Templates
  for (const tmpl of manifest.blueprints) {
    results.summary.templatesTotal++
    const fileName = tmpl.name.endsWith('.md') ? tmpl.name : `${tmpl.name}.md`
    const tmplPath = path.join(blueprintsDir, fileName)
    const tmplExists = fs.existsSync(tmplPath) || fs.existsSync(path.join(blueprintsDir, tmpl.name))
    const recorded = state.blueprints[tmpl.name]
    let tmplStatus = 'up-to-date'

    if (!tmplExists) {
      tmplStatus = 'missing'
      results.summary.templatesMissing++
    } else if (!recorded || recorded.commit !== tmpl.commit) {
      tmplStatus = 'outdated'
      results.summary.templatesOutdated++
    }

    results.items.push({
      type: 'template',
      name: tmpl.name,
      version: tmpl.version,
      installedCommit: recorded ? recorded.commit.slice(0, 7) : null,
      pinnedCommit: tmpl.commit ? tmpl.commit.slice(0, 7) : null,
      status: tmplStatus,
    })
  }

  // 4b. Installed catalog bluepriNNts (not in the manifest) vs the catalog
  // `release_tag`, plus the declared `depends_on` of every installed skill and
  // the `modified locally` content-hash diff. All non-fatal except a wrong CLI
  // version, a missing binary or a Node below the floor.
  const catalog = await loadPreflightCatalog({ catalogUrl: options.catalogUrl })
  const catalogAudit = auditCatalogAndDependencies(
    state,
    manifest.blueprints.map((t) => t.name),
    catalog,
    skillsDir,
  )
  results.summary.catalogTotal = catalogAudit.catalogTotal
  results.summary.catalogOutdated = catalogAudit.catalogOutdated
  results.summary.blueprintDependencyIssues = catalogAudit.dependencyIssues
  results.summary.blueprintDependencyWarnings = catalogAudit.envWarnings
  results.items.push(...catalogAudit.items)

  const modifiedAudit = auditModifiedSkills(state, skillsDir)
  results.summary.skillsModifiedLocally = modifiedAudit.count
  results.items.push(...modifiedAudit.items)

  // 5. Template Composition Integrity Validation
  const compositionResults = validateBlueprintCompositions({
    workspaceDir,
    blueprintsDir,
  })
  results.summary.templatesCompositionValid = compositionResults.validCount
  results.summary.templatesCompositionBlockers = compositionResults.blockerCount
  results.summary.templatesCompositionWarnings = compositionResults.warningCount
  results.items.push(...compositionResults.items)

  const hasSkillDeps = (results.summary.skillsDependenciesMissing || 0) > 0
  const hasOutdated =
    results.summary.skillsOutdated > 0 ||
    results.summary.mcpOutdated > 0 ||
    results.summary.templatesOutdated > 0
  const hasMissing =
    results.summary.skillsMissing > 0 ||
    results.summary.mcpMissing > 0 ||
    results.summary.templatesMissing > 0 ||
    hasSkillDeps
  const hasStaleSpecs = results.summary.specsStale > 0
  const hasSourceIssues = results.summary.sourcesUnnormalized > 0
  const hasCompositionBlockers = results.summary.templatesCompositionBlockers > 0
  const hasProjectionDrift = (results.summary.projectionsDrift || 0) > 0
  const hasCatalogOutdated = (results.summary.catalogOutdated || 0) > 0
  const hasDependencyIssues = (results.summary.blueprintDependencyIssues || 0) > 0

  if (
    hasOutdated ||
    hasMissing ||
    hasStaleSpecs ||
    hasSourceIssues ||
    hasCompositionBlockers ||
    hasProjectionDrift ||
    hasCatalogOutdated ||
    hasDependencyIssues ||
    hasDomainIssues(results.summary)
  ) {
    results.status = 'ACTION_REQUIRED'
    results.exitCode = 1
  } else {
    results.status = 'OK'
    results.exitCode = 0
  }

  return results
}

function printHumanReport(results) {
  console.log('=== cogNNitive Environment & Integrity Gate ===')
  console.log(`Node.js: v${results.node.version} (${results.node.ok ? 'OK' : 'BLOCKER'})`)

  if (results.summary.skillsDependenciesMissing > 0) {
    console.log(`\n⚠️  Missing skill dependencies detected:`)
    for (const item of results.items) {
      if (item.type === 'skill-dependency' && item.status === 'missing') {
        console.log(`  - [DEPENDENCY] ${item.name}`)
        console.log(`    ${item.detail}`)
      }
    }
    console.log('')
  }

  if (results.summary.specsStale > 0) {
    console.log(`\n⚠️  Stale workspace spec(s) detected (${results.summary.specsStale}):`)
    for (const item of results.items) {
      if (item.type === 'spec-freshness' && item.status === 'stale') {
        console.log(`  - [STALE] ${item.name}`)
        console.log(`    canonical: ${item.url}`)
      }
    }
    console.log(
      '  Remediation: rehydrate the local copy from its canonical URL (e.g. run check_workspace). Do NOT hand-delete or hand-edit files under specs/.\n',
    )
  }

  if (
    results.summary.blueprintEnginesBehind > 0 ||
    results.summary.domainModelsInvalid > 0 ||
    results.summary.domainManifestUnregistered > 0 ||
    results.summary.domainLegacyBlockers > 0
  ) {
    console.log('\nWARNING: domaiNN issues detected:')
    for (const item of results.items) {
      if (item.type === 'blueprint-engine' && item.status === 'behind') {
        console.log(
          `  - [ENGINE BEHIND] ${item.name}: installed ${item.installed} < declared ${item.declared}`,
        )
        console.log(`    Run: ${item.command}`)
      } else if (item.type === 'domain-model' && item.status === 'invalid') {
        console.log(`  - [INVALID MODEL] ${item.name}`)
        console.log(`    ${item.detail}`)
      } else if (item.type === 'domain-manifest' && item.status === 'warning') {
        console.log(`  - [MANIFEST UNSYNCED] ${item.detail}`)
      } else if (item.type === 'legacy-layout' && item.status === 'blocker') {
        console.log(`  - [LEGACY BLOCKED] ${item.name} (${item.code})`)
        console.log(`    ${item.detail}`)
      }
    }
    console.log('')
  }

  if (results.summary.projectionsDrift > 0) {
    console.log(`\n⚠️  Skill projection drift detected (${results.summary.projectionsDrift}):`)
    for (const item of results.items) {
      if (item.type === 'skill-projection' && item.status !== 'in-sync') {
        console.log(`  - [${item.status.toUpperCase()}] ${item.name}`)
        console.log(`    ${item.detail}`)
      }
    }
    console.log(
      '  Remediation: run `node scripts/skills-manager.js update` to synchronize projections.\n',
    )
  }

  if (results.summary.sourcesUnnormalized > 0) {
    console.log(`\n⚠️  Workspace source integrity issue(s) detected:`)
    for (const item of results.items) {
      if (item.type === 'source-integrity') {
        if (item.status === 'unnormalized') {
          console.log(`  - [UNNORMALIZED] ${item.name}`)
          console.log(`    ${item.detail || 'Source has no co-located sidecar.'}`)
        } else if (item.status === 'stale') {
          console.log(`  - [STALE] ${item.name}`)
          console.log(`    ${item.detail || 'Source content has changed since normalization.'}`)
        }
      }
    }
    console.log(
      '  Remediation: Run `node scripts/index.js --scan` (nn-sources --scan) or `--cognitivize <path>` to synchronize sources.\n',
    )
  }

  if (results.summary.sourcesBytesAbsent > 0) {
    console.log(`\nℹ️  Source raw file(s) not present in this checkout (not blocking):`)
    for (const item of results.items) {
      if (item.type === 'source-integrity' && item.status === 'bytes-absent') {
        console.log(`  - [BYTES ABSENT] ${item.name}`)
        console.log(`    ${item.detail}`)
      }
    }
  }

  const textPolicyItem = results.items.find(
    (item) => item.type === 'source-integrity' && item.status === 'text-policy-missing',
  )
  if (textPolicyItem) {
    console.log(`\n⚠️  ${textPolicyItem.detail}`)
    console.log(
      '  Remediation: add the line `* -text` to the domaiNN .gitattributes (nn-sources bootstrap writes it).\n',
    )
  }

  if (
    results.summary.templatesCompositionBlockers > 0 ||
    results.summary.templatesCompositionWarnings > 0
  ) {
    console.log(
      `\n⚠️  Template composition issue(s) detected (${results.summary.templatesCompositionBlockers} blocker(s), ${results.summary.templatesCompositionWarnings} warning(s)):`,
    )
    for (const item of results.items) {
      if (
        item.type === 'template-composition' &&
        (item.status === 'blocker' || item.status === 'warning')
      ) {
        console.log(`  - [${item.status.toUpperCase()}] ${item.name}`)
        console.log(`    ${item.detail}`)
      }
    }
    console.log(
      '  Remediation: Resolve template concept collisions or broken matrix endpoints in specs/.\n',
    )
  } else if (results.summary.templatesCompositionValid > 0) {
    console.log(
      `✨ Template Composition: OK (${results.summary.templatesCompositionValid} templates valid)`,
    )
  }

  if (results.summary.templateUpgradesAvailable > 0) {
    console.log(
      `\n🆙  Workspace template upgrade(s) available (${results.summary.templateUpgradesAvailable}):`,
    )
    for (const item of results.items) {
      if (item.type === 'template-upgrade' && item.status === 'upgrade-available') {
        console.log(
          `  - ${item.name}: ${item.template} ${item.pinned} -> ${item.adopted} (${item.kind})`,
        )
      }
    }
    console.log(
      '  Invoke the nn-update skill to migrate with backup and re-validation (or continue as-is).\n',
    )
  }

  if (results.summary.templateCatalogOffline > 0) {
    console.log(
      'ℹ️  Template catalog offline — workspace template upgrade detection skipped (non-blocking).\n',
    )
  }

  if (results.summary.catalogOutdated > 0) {
    console.log(
      `\n⚠️  Outdated catalog blueprint(s) detected (${results.summary.catalogOutdated}):`,
    )
    for (const item of results.items) {
      if (
        (item.type === 'catalog' && item.status === 'outdated') ||
        (item.type === 'catalog-skill' && item.status === 'outdated')
      ) {
        console.log(
          `  - [OUTDATED] ${item.name}${item.blueprint ? ` (embedded in ${item.blueprint})` : ''}`,
        )
      }
    }
    console.log(
      '  Remediation: run `node skills-manager.js update` to sync the installed catalog copy.\n',
    )
  }

  if (results.summary.blueprintDependencyIssues > 0) {
    console.log(
      `\n⚠️  Missing or mismatched blueprint dependenc(ies) detected (${results.summary.blueprintDependencyIssues}):`,
    )
    for (const item of results.items) {
      if (item.type === 'blueprint-dependency' && item.status !== 'env-missing') {
        console.log(`  - [${item.status.toUpperCase()}] ${item.name}: ${item.detail}`)
      }
    }
    console.log('')
  }

  if (results.summary.blueprintDependencyWarnings > 0) {
    console.log(`\nℹ️  Missing environment key(s) (warning only, non-blocking):`)
    for (const item of results.items) {
      if (item.type === 'blueprint-dependency' && item.status === 'env-missing') {
        console.log(`  - ${item.name}: ${item.detail}`)
      }
    }
    console.log('')
  }

  if (results.summary.skillsModifiedLocally > 0) {
    console.log(
      `\n⚠️  Skill(s) modified locally (hand-edited copy, version unchanged — warning only):`,
    )
    for (const item of results.items) {
      if (item.type === 'skill-modification') {
        console.log(`  - ${item.name}: ${(item.files || []).join(', ')}`)
      }
    }
    console.log(
      '  Remediation: run `node skills-manager.js update` to restore the canonical copy.\n',
    )
  }

  if (results.freshnessLines && results.freshnessLines.length > 0) {
    for (const line of results.freshnessLines) {
      console.log(line)
    }
    console.log('')
  }

  if (results.manifest.source === 'fallback') {
    console.log(
      `Manifest: fallback ${results.manifest.url} (primary ${results.manifest.primaryUrl} failed: ${results.manifest.primaryError})`,
    )
  } else if (results.manifest.source) {
    console.log(`Manifest: ${results.manifest.source} ${results.manifest.url}`)
  }

  if (!results.manifest.reachable) {
    console.log(`⚠️  Remote manifest unreachable: ${results.manifest.error}`)
    console.log('Operating in offline cache mode.\n')
    return
  }

  if (results.status === 'OK') {
    let msg = `Status: OK — All ${results.summary.skillsTotal} skills, ${results.summary.mcpTotal} MCP servers, and ${results.summary.templatesTotal} templates are up-to-date.`
    if (results.summary.templatesCompositionValid > 0) {
      msg += ` All ${results.summary.templatesCompositionValid} template compositions verified.`
    }
    if (results.summary.sourcesTotal > 0) {
      msg += ` All ${results.summary.sourcesTotal} sources normalized and verified.`
    }
    console.log(`${msg}\n`)
    return
  }

  console.log(`Status: ⚠️  UPDATES OR MISSING COMPONENTS DETECTED\n`)

  const pending = results.items.filter(
    (i) =>
      i.status === 'outdated' ||
      i.status === 'missing' ||
      i.status === 'stale' ||
      i.status === 'unnormalized' ||
      i.status === 'dangling' ||
      i.status === 'wrong-target' ||
      i.status === 'cli-version-mismatch' ||
      i.status === 'binary-missing' ||
      i.status === 'node-below-floor' ||
      (i.type === 'template-composition' && i.status === 'blocker') ||
      (i.type === 'skill-projection' && i.status !== 'in-sync'),
  )
  console.log('Detected items needing attention:')
  for (const item of pending) {
    let detail
    if (
      item.type === 'source-integrity' ||
      item.type === 'template-composition' ||
      item.type === 'blueprint-dependency'
    ) {
      detail = item.detail ? `(${item.detail})` : `(${item.status})`
    } else if (item.type === 'catalog') {
      detail = `(installed: ${item.installed ? String(item.installed).slice(0, 7) : 'unknown'} -> release: ${item.release_tag ? String(item.release_tag).slice(0, 7) : 'unreleased'})`
    } else if (item.status === 'outdated') {
      detail = `(installed: ${item.installedCommit || item.installedVersion || 'unknown'} -> pinned: ${item.pinnedCommit || item.version})`
    } else {
      detail = '(not installed)'
    }
    console.log(`  - [${item.status.toUpperCase()}] ${item.type} "${item.name}" ${detail}`)
  }

  console.log('\nDecision needed before continuing:')
  console.log('  [a] (Recommended) Update components now')
  console.log('  [b] Continue with current version\n')
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag)
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : null
}

async function main() {
  const isJson = process.argv.includes('--json')
  const manifestUrl = getArg('--manifest-url')
  const skillsDir = getArg('--skills-dir')
  const blueprintsDir = getArg('--blueprints-dir')
  const mcpDir = getArg('--mcp-dir')
  const stateFile = getArg('--state-file')
  const workspaceDir = getArg('--workspace-dir')
  const templateCatalogUrl = getArg('--template-catalog-url')
  const freshnessUrl = getArg('--freshness-url')
  const catalogUrl = getArg('--catalog-url')

  try {
    const results = await runCheck({
      json: isJson,
      manifestUrl,
      skillsDir,
      blueprintsDir,
      mcpDir,
      stateFile,
      workspaceDir,
      templateCatalogUrl,
      freshnessUrl,
      catalogUrl,
    })
    if (isJson) {
      console.log(JSON.stringify(results, null, 2))
    } else {
      printHumanReport(results)
    }
    process.exit(results.exitCode)
  } catch (err) {
    if (isJson) {
      console.log(JSON.stringify({ status: 'ERROR', error: err.message, exitCode: 2 }))
    } else {
      console.error(`Preflight error: ${err.message}`)
    }
    process.exit(2)
  }
}

if (require.main === module) {
  main()
}

module.exports = {
  runCheck,
  printHumanReport,
  parseManifest,
  loadState,
  scanWorkspaceSources,
  validateBlueprintCompositions,
  loadPreflightCatalog,
  auditCatalogAndDependencies,
  auditModifiedSkills,
  findCatalogEntry,
  binaryOnPath,
  nodeBelowFloor,
  FRESHNESS_URL,
  FALLBACK_MANIFEST_URL,
  formatAge,
}
