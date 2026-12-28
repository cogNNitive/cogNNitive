/**
 * scripts/lib/skills-commands/shared.js
 *
 * Helpers used by more than one skills-manager command.
 */

const fs = require('fs')
const os = require('os')
const path = require('path')
const http = require('http')
const https = require('https')
const readline = require('readline')
const { spawnSync } = require('child_process')
const {
  saveJsonAtomic,
  copyDirAtomic,
  replaceDirAtomic,
  extractTarball,
} = require('../atomic-fs.js')
const { skillTreeDigest } = require('../skill-tree-digest.js')
const { hashSkillDir } = require('../skill-content-hash.js')
const { fetchString, downloadFile } = require('../github-client.js')
const { frontmatterBlock, parseFocusedYaml, parseFrontmatter } = require('../frontmatter.js')
const {
  recordProvenance,
  readProvenance,
  readBlueprintManifest,
  digestTree,
  localDrift,
  localModificationRefusal,
  deleteProvenance,
  blueprintVerdict,
} = require('../blueprint-provenance.js')
const { satisfiesRange } = require('../node-engine-check.js')
const { engineFacts } = require('../engine-facts.js')
const LIB_DIR = require('../skills-commands-lib-dir.js')

/**
 * The nn-core version this skills-manager was built with (see ./engine-facts.js).
 * @returns {string}
 */
function getEngineVersion() {
  return engineFacts().engineVersion
}

/**
 * P5: Compatibility contract (D7).
 * Enforces `requires.engine` and `format_version` before any files are written to disk.
 *
 * @param {string} blueprintName
 * @param {string} srcPath - path to extracted source folder or file
 */
function assertBlueprintCompatibility(blueprintName, srcPath) {
  let manifest = null
  let manifestPath = null
  if (fs.existsSync(srcPath)) {
    manifestPath = fs.statSync(srcPath).isDirectory()
      ? path.join(srcPath, 'blueprint.json')
      : path.join(path.dirname(srcPath), 'blueprint.json')
    if (fs.existsSync(manifestPath)) {
      try {
        manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
      } catch (err) {
        throw new Error(`malformed blueprint.json in blueprint '${blueprintName}': ${err.message}`)
      }
    }
  }

  let specContent = null
  if (fs.existsSync(srcPath)) {
    const specPath = fs.statSync(srcPath).isDirectory() ? path.join(srcPath, 'spec_NN.md') : srcPath
    if (fs.existsSync(specPath) && !fs.statSync(specPath).isDirectory()) {
      try {
        specContent = fs.readFileSync(specPath, 'utf-8')
      } catch {}
    }
  }

  let fm = null
  if (specContent) {
    try {
      fm = parseFocusedYaml(parseFrontmatter(specContent))
    } catch {}
  }

  // 1. Engine requirement: `requires: { "engine": "<range>" }` in blueprint.json, the one form.
  if (manifest && manifest.requires !== undefined) {
    const requires = manifest.requires
    if (
      !requires ||
      typeof requires !== 'object' ||
      typeof requires.engine !== 'string' ||
      !requires.engine.trim()
    ) {
      throw new Error(
        `malformed requires in blueprint.json of blueprint '${blueprintName}': expected { "engine": "<range>" }, got ${JSON.stringify(requires)}.`,
      )
    }
    const engineRange = requires.engine.trim()
    const currentEngine = getEngineVersion()
    if (!satisfiesRange(currentEngine, engineRange)) {
      throw new Error(
        `refusing to install blueprint '${blueprintName}': incompatible engine. Blueprint requires engine '${engineRange}', but current engine is ${currentEngine}. Upgrade engine to install.`,
      )
    }
  }

  // 2. Format version (format_version / spec_version)
  const formatVersion = manifest?.format_version ?? fm?.format_version ?? fm?.spec_version
  if (formatVersion) {
    const norm = String(formatVersion).trim()
    const supported = engineFacts().formatVersions
    if (!supported.includes(norm)) {
      throw new Error(
        `refusing to install blueprint '${blueprintName}': unsupported format_version '${norm}'. Supported versions are: ${supported.join(', ')}.`,
      )
    }
  }
}

const DEFAULT_MANIFEST_URL = 'https://cognnitive.com/use/manifest.md'

const FALLBACK_MANIFEST_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/docs/use/manifest.md'

const DEFAULT_SKILLS_DIR = path.join(os.homedir(), '.agents', 'skills')

const DEFAULT_BLUEPRINTS_DIR = path.join(os.homedir(), '.agents', 'bluepriNNts')

const DEFAULT_MCP_DIR = path.join(os.homedir(), '.agents', 'mcp')

const DEFAULT_CONSOLE_DIR = path.join(os.homedir(), '.agents', 'console')

const DEFAULT_STATE_FILE = path.join(os.homedir(), '.agents', 'bootstrap-state.json')

/**
 * Returns active manifest URL, respecting SM_MANIFEST_URL environment override.
 * @returns {string}
 */
function getManifestUrl() {
  return process.env.SM_MANIFEST_URL || DEFAULT_MANIFEST_URL
}

/**
 * Fetches manifest text with automatic fallback to GitHub raw URL.
 * @returns {Promise<string>}
 */
async function fetchManifestString() {
  const primaryUrl = getManifestUrl()
  try {
    return await fetchString(primaryUrl)
  } catch (err) {
    if (!process.env.SM_MANIFEST_URL && primaryUrl !== FALLBACK_MANIFEST_URL) {
      try {
        return await fetchString(FALLBACK_MANIFEST_URL)
      } catch (fallbackErr) {
        throw new Error(
          `Failed to fetch manifest from ${primaryUrl} (${err.message}) and fallback ${FALLBACK_MANIFEST_URL} (${fallbackErr.message})`,
        )
      }
    }
    throw err
  }
}

/**
 * Pick the built-in client matching the URL protocol.
 * @param {string} url
 * @returns {typeof https.request | typeof http.request}
 */
function requestFor(url) {
  return url.startsWith('https:') ? https.request : http.request
}

// ---------------------------------------------------------------------------
// State file (~/.agents/bootstrap-state.json)
// ---------------------------------------------------------------------------

/**
 * Initializes a new empty skill manager state structure.
 * @returns {{ manifest: string, skills: Record<string, any>, blueprints: Record<string, any>, mcp: Record<string, any>, console: Record<string, any>, projections: Record<string, any>, cli: Record<string, any> }}
 */
function emptyState() {
  return {
    manifest: getManifestUrl(),
    skills: {},
    blueprints: {},
    mcp: {},
    console: {},
    projections: {},
    cli: {},
  }
}

/**
 * Loads the machine skill state. A missing file is an empty state. An
 * unparseable file is copied to `<file>.corrupt-<timestamp>` and the command
 * fails, so the next save can never overwrite the user's pins.
 * @param {string} file
 * @returns {{ manifest: string, skills: Record<string, any>, blueprints: Record<string, any>, mcp: Record<string, any>, console: Record<string, any>, projections: Record<string, any>, cli: Record<string, any> }}
 */
function loadState(file) {
  if (!fs.existsSync(file)) return emptyState()
  const raw = fs.readFileSync(file, 'utf-8').replace(/^\uFEFF/, '')
  let data
  try {
    data = JSON.parse(raw)
  } catch (err) {
    const copy = `${file}.corrupt-${new Date().toISOString().replace(/[:.]/g, '-')}`
    fs.copyFileSync(file, copy)
    throw new Error(
      `State file ${file} is not valid JSON (${err.message}). A copy was saved to ${copy}. ` +
        'Fix or delete the state file, then run the command again.',
    )
  }
  return {
    manifest: data.manifest || getManifestUrl(),
    skills: data.skills || {},
    blueprints: data.blueprints || {},
    mcp: data.mcp || {},
    console: data.console || {},
    projections: data.projections || {},
    cli: data.cli || {},
  }
}

/**
 * Persists skill manager state atomically to disk.
 * @param {string} file
 * @param {object} state
 * @returns {void}
 */
function saveState(file, state) {
  saveJsonAtomic(file, state, 2)
}

// ---------------------------------------------------------------------------
// Tarball handling helpers
// ---------------------------------------------------------------------------

/**
 * Spawns tar command synchronously.
 * @param {string[]} args
 * @param {string} cwd
 * @returns {import('child_process').SpawnSyncReturns<string>}
 */
function runTar(args, cwd) {
  return spawnSync('tar', args, { cwd, encoding: 'utf-8' })
}

/**
 * Locates the single top-level directory unpacked inside an extracted tarball directory.
 * @param {string} extractDir
 * @returns {string}
 */
function findRepoRoot(extractDir) {
  const dirs = fs
    .readdirSync(extractDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
  if (dirs.length !== 1) {
    throw new Error(`unexpected tarball layout: expected one root directory, found ${dirs.length}`)
  }
  return path.join(extractDir, dirs[0])
}

// ---------------------------------------------------------------------------
// Session tarball cache (deduplicated downloads by repo@commit)
// ---------------------------------------------------------------------------

/** @type {string | null} */
let tarballCacheDir = null

/** @type {Map<string, Promise<string>>} keyed by `${repo}@${commit}` */
const tarballCache = new Map()

/**
 * Lazily creates the per-process temp directory holding cached tarballs and
 * registers a one-shot exit hook to remove it.
 * @returns {string}
 */
function getTarballCacheDir() {
  if (!tarballCacheDir) {
    tarballCacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'actioNN-tarballs-'))
    const dir = tarballCacheDir
    process.once('exit', () => {
      try {
        fs.rmSync(dir, { recursive: true, force: true })
      } catch (_) {}
    })
  }
  return tarballCacheDir
}

/**
 * Drops the session tarball cache and removes its temp directory. Test seam.
 * @returns {void}
 */
function resetTarballCache() {
  tarballCache.clear()
  if (tarballCacheDir) {
    try {
      fs.rmSync(tarballCacheDir, { recursive: true, force: true })
    } catch (_) {}
    tarballCacheDir = null
  }
}

/**
 * Downloads (at most once per process) the repository archive for a pinned
 * (repo, commit) and returns the cached archive path. Repeated callers — install,
 * update, bootstrap — reuse the same archive instead of re-downloading it.
 * @param {{ repo: string, commit: string }} item
 * @returns {Promise<string>}
 */
async function fetchRepoCommitTarball(item) {
  const key = `${item.repo}@${item.commit}`
  if (tarballCache.has(key)) return tarballCache.get(key)

  const promise = (async () => {
    const dir = getTarballCacheDir()
    const safe = key.replace(/[^a-zA-Z0-9@._-]/g, '_')
    const tarball = path.join(dir, `${safe}.tar.gz`)
    const url = `https://codeload.github.com/${item.repo}/tar.gz/${item.commit}`
    await downloadFile(url, tarball)
    return tarball
  })()

  tarballCache.set(key, promise)
  // A failed download is not cached: retries may re-attempt the network.
  promise.catch(() => tarballCache.delete(key))
  return promise
}

// ---------------------------------------------------------------------------
// Shared install/update routines
// ---------------------------------------------------------------------------

/**
 * Installs or updates a skill from GitHub tarball at specified commit.
 * @param {object} skill
 * @param {string} skillsDir
 * @param {object} state
 * @returns {Promise<void>}
 */
/**
 * Ensures an installed skill's npm dependencies are present. Spawns
 * `npm install --omit=dev` only when a declared dependency is missing, so it is
 * a no-op (fast) for an already-provisioned skill. Best-effort: a failure leaves
 * the skill in place and the consuming stage fails fast on the missing dep.
 * @param {string} skillDir
 * @returns {void}
 */
function ensureSkillNodeModules(skillDir) {
  if (process.env.SM_SKIP_NPM_INSTALL === '1') return
  const pkgPath = path.join(skillDir, 'package.json')
  if (!fs.existsSync(pkgPath)) return
  let pkg
  try {
    pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  } catch (_) {
    return
  }
  const deps = Object.keys(pkg.dependencies || {})
  const nodeModulesDir = path.join(skillDir, 'node_modules')
  const needsInstall =
    deps.length > 0 &&
    (!fs.existsSync(nodeModulesDir) ||
      deps.some((d) => !fs.existsSync(path.join(nodeModulesDir, d))))
  if (!needsInstall) return
  try {
    spawnSync('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], {
      cwd: skillDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      shell: true,
      timeout: 60000,
      env: { ...process.env, CI: '1' },
    })
  } catch (_) {
    // best-effort
  }
}

async function installSkillAtCommit(skill, skillsDir, state) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'actioNN-skills-'))
  try {
    const tarball = await fetchRepoCommitTarball(skill)

    const extractDir = path.join(tmpRoot, 'x')
    extractTarball(tarball, extractDir)
    const repoRoot = findRepoRoot(extractDir)

    const src = path.join(repoRoot, skill.path)
    if (!fs.existsSync(src)) {
      throw new Error(`path ${skill.path} not found in ${skill.repo} at ${skill.commit}`)
    }

    // Integrity: a referenced external skill pins a canonical tree digest. Verify
    // the fetched tree BEFORE the atomic swap so a mismatch writes nothing.
    if (skill.sha256) {
      const actual = skillTreeDigest(src)
      if (actual !== String(skill.sha256)) {
        throw new Error(
          `integrity mismatch for ${skill.name}: expected sha256 ${skill.sha256}, got ${actual}`,
        )
      }
    }

    const dest = path.join(skillsDir, skill.name)
    fs.mkdirSync(skillsDir, { recursive: true })
    const existingNodeModules = path.join(dest, 'node_modules')
    const tempNodeModules = path.join(tmpRoot, 'saved_node_modules')
    let hasExistingNodeModules = false
    if (fs.existsSync(existingNodeModules)) {
      try {
        fs.renameSync(existingNodeModules, tempNodeModules)
        hasExistingNodeModules = true
      } catch (_) {}
    }

    if (fs.existsSync(dest)) {
      replaceDirAtomic(src, dest)
    } else {
      copyDirAtomic(src, dest)
    }

    if (hasExistingNodeModules && !fs.existsSync(path.join(dest, 'node_modules'))) {
      try {
        fs.renameSync(tempNodeModules, path.join(dest, 'node_modules'))
      } catch (_) {}
    }

    ensureSkillNodeModules(dest)

    state.skills[skill.name] = {
      commit: skill.commit,
      version: skill.version,
      updated_at: new Date().toISOString(),
      files: hashSkillDir(dest),
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }
}

/**
 * Reads a skill's top-level `depends_on` frontmatter (nested shape) or null.
 * @param {string} skillText
 * @returns {object | null}
 */
function readDependsOn(skillText) {
  try {
    const fm = parseFocusedYaml(parseFrontmatter(skillText))
    return fm.depends_on || null
  } catch (_) {
    return null
  }
}

const DEPENDS_ON_KEYS = new Set(['cli', 'env', 'binaries', 'node', 'optional_mcp'])

/** External skill frontmatter `depends_on` validation. Returns error strings. */
function validateDependsOn(dependsOn, pkg) {
  const errors = []
  if (dependsOn == null) return errors
  if (typeof dependsOn !== 'object' || Array.isArray(dependsOn))
    return ['depends_on must be a mapping']

  for (const key of Object.keys(dependsOn)) {
    if (!DEPENDS_ON_KEYS.has(key)) errors.push(`unknown depends_on key: ${key}`)
  }

  const deps = (pkg && pkg.dependencies) || {}
  for (const entry of dependsOn.cli || []) {
    if (!entry || !entry.name) {
      errors.push('cli entry missing name')
      continue
    }
    if (Object.prototype.hasOwnProperty.call(entry, 'version')) {
      errors.push(`cli '${entry.name}': version belongs in package.json only`)
    }
    const pinned = deps[entry.name]
    if (pinned === undefined) {
      errors.push(`cli '${entry.name}' is not in package.json dependencies`)
    } else if (!/^\d+\.\d+\.\d+([-+].*)?$/.test(String(pinned))) {
      errors.push(`cli '${entry.name}' must be pinned exactly in package.json (got '${pinned}')`)
    }
  }
  return errors
}

/**
 * Records the CLI-delivered agent skills for a projected skill: for each
 * `depends_on.cli` entry with `agent_skills: true`, run the pinned CLI's
 * `<bin> skills update` and record `state.cli[name]` (the pin covers it).
 * Best-effort: a missing binary or a failed update is skipped.
 * @param {object|null} dependsOn
 * @param {string} skillDir
 * @param {string} skillName
 * @param {object} state
 * @returns {void}
 */
function recordCliDeliveredSkills(dependsOn, skillDir, skillName, state) {
  const cliEntries = (dependsOn && dependsOn.cli) || []
  const timeoutMs = Number(process.env.SM_CLI_SKILLS_TIMEOUT_MS) || 15000
  for (const item of cliEntries) {
    if (!item || !item.name || !item.agent_skills) continue
    const binPosix = path.join(skillDir, 'node_modules', '.bin', item.name)
    const binWin = `${binPosix}.cmd`
    /** @type {import('child_process').SpawnSyncOptionsWithStringEncoding} */
    const runOpts = {
      cwd: skillDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      shell: false,
      timeout: timeoutMs,
      killSignal: 'SIGTERM',
      env: {
        ...process.env,
        CI: '1',
        NONINTERACTIVE: '1',
        npm_config_yes: 'true',
      },
    }
    if (process.platform === 'win32' && fs.existsSync(binWin)) {
      try {
        spawnSync(
          process.env.ComSpec || 'cmd.exe',
          ['/d', '/c', binWin, 'skills', 'update'],
          runOpts,
        )
      } catch (_) {
        // best-effort: timeout or failure must never wedge updater
      }
    } else if (fs.existsSync(binPosix)) {
      try {
        spawnSync(binPosix, ['skills', 'update'], runOpts)
      } catch (_) {
        // best-effort: timeout or failure must never wedge updater
      }
    }
    let version
    try {
      version = JSON.parse(
        fs.readFileSync(path.join(skillDir, 'node_modules', item.name, 'package.json'), 'utf8'),
      ).version
    } catch (_) {
      version = undefined
    }
    state.cli = state.cli || {}
    state.cli[item.name] = {
      version,
      source_skill: skillName,
      updated_at: new Date().toISOString(),
    }
  }
}

/**
 * Projects the skills embedded in an installed bluepriNNt package (`<pkgDir>/skills/<name>/`)
 * into the canonical skills directory. An existing destination (for example a former standalone
 * install) is replaced atomically with its `node_modules` carried over.
 * @param {string} pkgDir installed package directory
 * @param {string} skillsDir canonical skills directory
 * @param {object} template
 * @param {object} state
 * @returns {string[]} names of the projected skills
 */
function installEmbeddedSkills(pkgDir, skillsDir, template, state) {
  const embeddedRoot = path.join(pkgDir, 'skills')
  if (!fs.existsSync(embeddedRoot)) return []

  const names = []
  try {
    for (const entry of fs.readdirSync(embeddedRoot, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules')
        continue
      const src = path.join(embeddedRoot, entry.name)
      const skillFile = path.join(src, 'SKILL.md')
      if (!fs.existsSync(skillFile)) continue

      const dest = path.join(skillsDir, entry.name)
      fs.mkdirSync(skillsDir, { recursive: true })
      if (fs.existsSync(dest)) replaceDirAtomic(src, dest)
      else copyDirAtomic(src, dest)

      const skillText = fs.readFileSync(skillFile, 'utf8')
      const frontmatter = frontmatterBlock(skillText)
      const versionMatch =
        frontmatter !== null && /^version:\s*["']?([^"'\r\n]+?)["']?\s*$/m.exec(frontmatter)

      // Make sure the embedded skill's npm deps are present (self-heal); the
      // declared `depends_on` is validated by preflight, not at install, so a
      // package mid-migration never blocks a projection.
      ensureSkillNodeModules(dest)
      // CLI-delivered agent skills (e.g. `hyperframes skills`) come with the
      // pinned CLI; record them under the pin in state.
      recordCliDeliveredSkills(readDependsOn(skillText), dest, entry.name, state)

      state.skills[entry.name] = {
        commit: template.commit,
        version: versionMatch ? versionMatch[1] : undefined,
        source_blueprint: template.name,
        updated_at: new Date().toISOString(),
        files: hashSkillDir(dest),
      }
      names.push(entry.name)
    }
  } catch (err) {
    // Skills projected before the failure stay recorded in state and on disk; hand their names
    // to the caller so they still reach the agent directories instead of being lost silently.
    err.projectedSkills = names
    throw err
  }
  return names
}

/**
 * Installs or updates a template from GitHub at specified commit.
 * @param {object} template
 * @param {string} blueprintsDir
 * @param {object} state
 * @param {string} [skillsDir] when set, skills embedded in the package are projected here
 * @param {{ force?: boolean }} [options] `force` replaces a unit whose files differ from
 *   its recorded digests instead of refusing it as a possible hand edit
 * @returns {Promise<string[]>} names of the embedded skills projected
 */
async function installBlueprintAtCommit(template, blueprintsDir, state, skillsDir, options = {}) {
  const isMdFile = template.path.endsWith('.md') || template.path.endsWith('.markdown')
  const fileName = template.name.endsWith('.md') ? template.name : `${template.name}.md`
  const flatDestPath = path.join(blueprintsDir, fileName)
  const pkgDestPath = path.join(blueprintsDir, template.name)

  fs.mkdirSync(blueprintsDir, { recursive: true })

  let recordedPath = isMdFile ? flatDestPath : pkgDestPath
  const pkgExistedBefore = fs.existsSync(pkgDestPath)

  // P3: Refuse update if the blueprint was modified locally (D9). `--force` is the
  // explicit consent that replaces it; the drift is printed either way, so a hand edit
  // is never overwritten without the files being named first.
  if (pkgExistedBefore && fs.existsSync(pkgDestPath)) {
    const prov = readProvenance(blueprintsDir, template.name)
    const drift = prov.ok
      ? localDrift(pkgDestPath, prov.entry && prov.entry.digests, prov.entry && prov.entry.version)
      : null
    if (drift) {
      const refusal = localModificationRefusal(template.name, drift)
      if (options.force !== true) throw new Error(refusal)
      console.log(`  replacing ${template.name}: ${drift.detail}`)
    }
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'actioNN-blueprints-'))
  try {
    const tarball = await fetchRepoCommitTarball(template)

    const extractDir = path.join(tmpRoot, 'x')
    extractTarball(tarball, extractDir)
    const repoRoot = findRepoRoot(extractDir)

    const src = path.join(repoRoot, template.path)
    if (!fs.existsSync(src)) {
      throw new Error(
        `template path ${template.path} not found in ${template.repo} at ${template.commit}`,
      )
    }

    // P5 Compatibility Check (D7): evaluate requires and format_version before writing any files
    assertBlueprintCompatibility(template.name, src)

    if (fs.statSync(src).isDirectory()) {
      if (fs.existsSync(pkgDestPath)) replaceDirAtomic(src, pkgDestPath)
      else copyDirAtomic(src, pkgDestPath)
      recordedPath = pkgDestPath
    } else {
      const srcParentDir = path.dirname(src)
      // A package ships no samples (issue #52): `samples/` is not a package marker, or it
      // keeps reviving a folder the tooling no longer copies, hydrates, or digests.
      const hasPackageSubdirs =
        fs.existsSync(path.join(srcParentDir, 'procedures')) ||
        fs.existsSync(path.join(srcParentDir, 'assets')) ||
        path.basename(srcParentDir).toLowerCase() === template.name.toLowerCase()

      if (hasPackageSubdirs) {
        if (fs.existsSync(pkgDestPath)) replaceDirAtomic(srcParentDir, pkgDestPath)
        else copyDirAtomic(srcParentDir, pkgDestPath)
        recordedPath = pkgDestPath
      } else {
        fs.copyFileSync(src, flatDestPath)
        recordedPath = flatDestPath
      }
    }
  } catch (err) {
    // A canonical spec_NN.md is the entry point of a package, not the package itself.
    // Falling back to that one file silently loses procedures and console assets.
    if (path.basename(template.path) === 'spec_NN.md') throw err
    if (isMdFile) {
      const rawUrl = `https://raw.githubusercontent.com/${template.repo}/${template.commit}/${template.path}`
      const tmpFlat = path.join(tmpRoot, 'flat.md')
      await downloadFile(rawUrl, tmpFlat)
      assertBlueprintCompatibility(template.name, tmpFlat)
      fs.copyFileSync(tmpFlat, flatDestPath)
      recordedPath = flatDestPath
    } else {
      throw err
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }

  // Provenance describes the TREE that is now on disk, so it is recorded as soon as the
  // tree is in place — before anything projects out of it. Recording it after the
  // projection made a failed projection leave a newly installed version on disk beside a
  // lock that still described the previous one, and the next install then refused an
  // untouched published tree as a hand edit. `status` and `update` read the lock instead of
  // a catalog (S5); the version and the distribution_url come from the unit's own
  // `blueprint.json`; `commit` is a sha or it is null, never a tag (S3).
  const installedDir = recordedPath === pkgDestPath ? pkgDestPath : null
  const shipped = installedDir ? readBlueprintManifest(installedDir) : { ok: false, value: null }
  const isSha = /^[0-9a-f]{40}$/i.test(String(template.commit || ''))
  recordProvenance(blueprintsDir, template.name, {
    version: (shipped.ok && shipped.value.version) || template.version || null,
    tag: isSha ? template.tag || template.ref || null : template.commit || null,
    commit: isSha ? template.commit : null,
    distribution_url: shipped.ok ? shipped.value.distribution_url : null,
    digests: installedDir ? digestTree(installedDir) : {},
  })

  // The unit is recorded in `state` only AFTER its embedded skills projected successfully.
  // Recording it first would let a projection failure (EBUSY/EPERM, a later skill failing)
  // be persisted as a success: bootstrap skips an existing package and update sees an equal
  // commit, so the skill would never be retried. On failure the previous state entry stays
  // (update sees it outdated) and a freshly created package dir is removed with its
  // provenance, so bootstrap sees it missing and retries.
  let projected = []
  if (skillsDir && recordedPath === pkgDestPath) {
    try {
      projected = installEmbeddedSkills(pkgDestPath, skillsDir, template, state)
    } catch (err) {
      if (!pkgExistedBefore) {
        fs.rmSync(pkgDestPath, { recursive: true, force: true })
        deleteProvenance(blueprintsDir, template.name)
      }
      throw err
    }
  }

  state.blueprints[template.name] = {
    commit: template.commit,
    version: template.version,
    path: recordedPath,
    updated_at: new Date().toISOString(),
  }

  return projected
}

/**
 * The version named by a bundle's banner comment (` * Version: X.Y.Z`), read from the first
 * 2 KB like the server does. Null when the file is missing or carries no banner.
 * @param {string} bundlePath
 * @returns {string | null}
 */
function readBundleVersion(bundlePath) {
  let fd
  try {
    fd = fs.openSync(bundlePath, 'r')
    const head = Buffer.alloc(2048)
    const read = fs.readSync(fd, head, 0, head.length, 0)
    const match = /^\s*\*\s*Version:\s*(\S+)\s*$/m.exec(head.subarray(0, read).toString('utf8'))
    return match ? match[1] : null
  } catch {
    return null
  } finally {
    if (fd !== undefined) fs.closeSync(fd)
  }
}

/**
 * The restart notice for one MCP, or null when nothing changed or it was a first install.
 * @param {string} id
 * @param {string | null} from
 * @param {string | null} to
 * @param {string} bundlePath
 * @returns {string | null}
 */
function mcpRestartNotice(id, from, to, bundlePath) {
  if (!from || !to || from === to) return null
  return (
    `  ! ${id} ${from} -> ${to} (${bundlePath})\n` +
    `    Reload: running ${id} servers that support reload switch to the new build on their next call; ` +
    'a client that answers RESTART_REQUIRED needs a restart.'
  )
}

/**
 * Installs an MCP server bundle and its imported chunks from GitHub raw URL at specified commit.
 * Prints the restart notice when the installed bundle's version changed.
 * @param {object} mcp
 * @param {string} mcpDir
 * @param {object} state
 * @returns {Promise<string | null>} the notice that was printed, if any
 */
async function installMcpAtCommit(mcp, mcpDir, state) {
  fs.mkdirSync(mcpDir, { recursive: true })
  const bundleDest = path.join(mcpDir, `${mcp.name}.bundle.js`)
  const before = readBundleVersion(bundleDest)

  await downloadFile(mcp.url, bundleDest)

  if (fs.existsSync(bundleDest)) {
    const bundleContent = fs.readFileSync(bundleDest, 'utf-8')
    const chunkMatches = [...bundleContent.matchAll(/from\s*["']\.\/([^"']+\.js)["']/g)].map(
      (m) => m[1],
    )
    const baseUrl = mcp.url.substring(0, mcp.url.lastIndexOf('/'))

    for (const chunkFile of chunkMatches) {
      const chunkDest = path.join(mcpDir, chunkFile)
      const chunkUrl = `${baseUrl}/${chunkFile}`
      try {
        await downloadFile(chunkUrl, chunkDest)
      } catch (err) {
        // Non-blocking for optional or conditional chunks
      }
    }
  }

  if (!state.mcp) state.mcp = {}
  state.mcp[mcp.name] = {
    commit: mcp.commit,
    version: mcp.version,
    updated_at: new Date().toISOString(),
  }

  const notice = mcpRestartNotice(mcp.name, before, readBundleVersion(bundleDest), bundleDest)
  if (notice) console.log(notice)
  return notice
}

/**
 * Installs a console asset bundle (nn-console.bundle.js) from GitHub raw URL
 * at the pinned commit. The bundle is self-contained (runtime + renderers) and
 * lives in ~/.agents/console/ so generated artifacts can vendor it locally.
 * @param {object} asset
 * @param {string} consoleDir
 * @param {object} state
 * @returns {Promise<void>}
 */
async function installConsoleAssetAtCommit(asset, consoleDir, state) {
  fs.mkdirSync(consoleDir, { recursive: true })
  const fileName = path.basename(asset.file || asset.url)
  const dest = path.join(consoleDir, fileName)
  const url =
    asset.url || `https://raw.githubusercontent.com/${asset.repo}/${asset.commit}/${asset.file}`
  await downloadFile(url, dest)
  if (!state.console) state.console = {}
  state.console[fileName] = {
    commit: asset.commit,
    version: asset.version,
    path: dest,
    updated_at: new Date().toISOString(),
  }
}

/**
 * Prompts user for interactive input via readline.
 * @param {string} promptText
 * @returns {Promise<string>}
 */
function promptChoice(promptText) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => {
    rl.question(promptText, (answer) => {
      rl.close()
      resolve(answer.trim().toLowerCase())
    })
  })
}

/**
 * Checks if user answer represents positive consent.
 * @param {string} answer
 * @returns {boolean}
 */
function isConsent(answer) {
  return ['a', 'y', 'yes'].includes(answer)
}

/**
 * Consent gate halting execution when non-interactive and unapproved.
 * @param {string} label
 * @param {string[]} names
 * @param {string} menu
 * @param {boolean} yes
 * @returns {Promise<boolean>}
 */
async function consentOrAbort(label, names, menu, yes) {
  if (names.length === 0) return false
  if (yes) return true
  if (!process.stdin.isTTY) {
    console.log(`needs decision: ${label}: ${names.join(', ')}`)
    process.exit(2)
  }
  console.log(menu)
  const choice = await promptChoice('> ')
  if (!isConsent(choice)) {
    console.log('Aborted. No changes applied.')
    return false
  }
  return true
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

/**
 * Provenance verdicts for the blueprints present on disk, keyed by name.
 *
 * A unit that is not on disk needs no fetch: `status` reports it as missing from
 * the state, not from the network. A unit with no lock entry is reported by the
 * caller as today (manifest pin) or as `unknown` — never as `current`.
 *
 * @param {string} blueprintsDir
 * @param {Iterable<string>} names
 * @returns {Promise<Map<string, { status: string, recorded: boolean, installed: string|null, published: string|null, commit: string|null, tag: string|null, detail: string|null, differing?: string[], drift?: { declared: string|null, recorded: string|null, differing: string[], detail: string } }>>}
 */
async function collectBlueprintVerdicts(blueprintsDir, names) {
  const verdicts = new Map()
  for (const name of new Set([...names].filter(Boolean))) {
    const installedDir = path.join(blueprintsDir, name)
    if (!fs.existsSync(installedDir) || !fs.statSync(installedDir).isDirectory()) continue
    verdicts.set(name, await blueprintVerdict({ blueprintsDir, installedDir, name }))
  }
  return verdicts
}

const DEFAULT_BLUEPRINT_REPO = 'cogNNitive/cogNNitive-web'

const DEFAULT_CATALOG_PATH = path.join(
  LIB_DIR,
  '..',
  '..',
  'iNNfo',
  'specs',
  'bluepriNNts',
  'catalog.json',
)

const DEFAULT_CATALOG_URL = 'https://cognnitive.com/innfo/blueprints/catalog.json'

const FALLBACK_CATALOG_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/catalog.json'

const isUrl = (value) => /^https?:\/\//i.test(String(value))

/** Reads + parses a catalog from a filesystem path or an http(s) URL. */
async function readCatalog(source) {
  const raw = isUrl(source) ? await fetchString(source) : fs.readFileSync(source, 'utf-8')
  return JSON.parse(raw)
}

/**
 * Loads the Level-2 blueprint catalog (`catalog.json`). Resolution order: an
 * explicit path/URL, the `COGNNITIVE_CATALOG` / `SM_CATALOG` override, the
 * in-repo copy when present, then the published Pages URL and its raw GitHub
 * fallback. Throws naming the URL when none resolves, so an installed manager
 * outside the repository can still `install --blueprint`.
 * @param {string} [override]
 * @returns {Promise<object>}
 */
async function loadBlueprintCatalog(override) {
  const explicit = override || process.env.COGNNITIVE_CATALOG || process.env.SM_CATALOG
  if (explicit) return readCatalog(explicit)
  if (fs.existsSync(DEFAULT_CATALOG_PATH)) return readCatalog(DEFAULT_CATALOG_PATH)
  try {
    return await readCatalog(DEFAULT_CATALOG_URL)
  } catch (primaryErr) {
    try {
      return await readCatalog(FALLBACK_CATALOG_URL)
    } catch (fallbackErr) {
      throw new Error(
        `blueprint catalog unreachable: ${DEFAULT_CATALOG_URL} (${primaryErr.message}); ` +
          `fallback ${FALLBACK_CATALOG_URL} (${fallbackErr.message})`,
      )
    }
  }
}

/**
 * Finds a catalog entry by blueprint name (case-insensitive).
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

/** The exact command that installs (or reinstalls) catalog bluepriNNt `name` from anywhere. */
function blueprintInstallCommand(name) {
  return `node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js install --blueprint ${name} --yes`
}

/**
 * Whether a bluepriNNt is on disk: a package folder or a flat `<name>.md` file.
 *
 * @param {string} blueprintsDir
 * @param {string} name
 * @returns {boolean}
 */
function blueprintPresent(blueprintsDir, name) {
  const fileName = name.endsWith('.md') ? name : `${name}.md`
  return (
    fs.existsSync(path.join(blueprintsDir, name)) ||
    fs.existsSync(path.join(blueprintsDir, fileName))
  )
}

/**
 * Catalog bluepriNNt packages present under `blueprintsDir` (`<name>/spec_NN.md`)
 * that neither the manifest nor the state file records — hydrated outside the
 * manager (e.g. by nn-mcp). Their installed version is the spec's
 * `blueprint_version`, the only record of what is on disk.
 *
 * Each entry is keyed on what is on disk, never on what the spec declares: a
 * renamed or backed-up copy (`_video-script.bak-<date>/` declaring
 * `blueprint_name: video-script`) is reported under its own directory name, so it
 * cannot resurrect a retired bluepriNNt under a version nobody can trace. Flat
 * `<name>.md` files that nothing records are reported too (`kind: 'file'`):
 * a directory-only scan left them invisible.
 * @param {string} blueprintsDir
 * @param {object} state
 * @param {Set<string>} manifestNames
 * @returns {{ name: string, declared: string | null, version: string | null, kind: 'dir' | 'file' }[]}
 */
function untrackedInstalledBlueprints(blueprintsDir, state, manifestNames) {
  const trackedPaths = Object.values(state.blueprints || {})
    .map((entry) => (entry && entry.path ? path.basename(String(entry.path)) : null))
    .filter(Boolean)
  const known = new Set(
    [...manifestNames, ...Object.keys(state.blueprints || {}), ...trackedPaths].map((n) =>
      String(n).toLowerCase(),
    ),
  )
  let entries
  try {
    entries = fs.readdirSync(blueprintsDir, { withFileTypes: true })
  } catch (_) {
    return []
  }
  /** @type {{ name: string, declared: string | null, version: string | null, kind: 'dir' | 'file' }[]} */
  const found = []
  for (const entry of entries) {
    const lower = entry.name.toLowerCase()
    if (known.has(lower)) continue
    if (entry.isFile() && lower.endsWith('.md')) {
      if (known.has(lower.slice(0, -3))) continue
      found.push({ name: entry.name, declared: null, version: null, kind: 'file' })
      continue
    }
    if (!entry.isDirectory()) continue
    let text
    try {
      text = fs.readFileSync(path.join(blueprintsDir, entry.name, 'spec_NN.md'), 'utf-8')
    } catch (_) {
      continue
    }
    const field = (key) => {
      const m = new RegExp(`^${key}:\\s*["']?([^"'\\r\\n]+?)["']?\\s*$`, 'm').exec(text)
      return m ? m[1] : null
    }
    found.push({
      name: entry.name,
      declared: field('blueprint_name'),
      version: field('blueprint_version'),
      kind: 'dir',
    })
  }
  return found.sort((a, b) => a.name.localeCompare(b.name))
}

module.exports = {
  getManifestUrl,
  DEFAULT_MANIFEST_URL,
  FALLBACK_MANIFEST_URL,
  DEFAULT_SKILLS_DIR,
  DEFAULT_BLUEPRINTS_DIR,
  DEFAULT_MCP_DIR,
  DEFAULT_CONSOLE_DIR,
  DEFAULT_STATE_FILE,
  requestFor,
  emptyState,
  loadState,
  saveState,
  runTar,
  findRepoRoot,
  fetchRepoCommitTarball,
  resetTarballCache,
  installSkillAtCommit,
  installBlueprintAtCommit,
  assertBlueprintCompatibility,
  getEngineVersion,
  installEmbeddedSkills,
  ensureSkillNodeModules,
  recordCliDeliveredSkills,
  readDependsOn,
  validateDependsOn,
  installMcpAtCommit,
  mcpRestartNotice,
  installConsoleAssetAtCommit,
  promptChoice,
  isConsent,
  consentOrAbort,
  loadBlueprintCatalog,
  findCatalogEntry,
  untrackedInstalledBlueprints,
  blueprintInstallCommand,
  DEFAULT_BLUEPRINT_REPO,
  DEFAULT_CATALOG_PATH,
  fetchManifestString,
  collectBlueprintVerdicts,
  blueprintPresent,
  DEFAULT_CATALOG_URL,
  isUrl,
}
