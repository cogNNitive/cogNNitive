/**
 * scripts/manifest/lib/manifest-rules.js
 *
 * Domain validation rules for the agent-bootstrap manifest.
 * Enforces structural integrity, git ref & release provenance policies,
 * repository commit existence, path content presence, and dependency closures.
 *
 * Zero external dependencies — native Node.js execution.
 */

const { parseFocusedYaml, parseFrontmatter } = require('../../lib/yaml-parser.js')
const { readSkillVersion, readBlueprintVersion } = require('./entry-version.js')
const {
  apiRequest,
  fetchString,
  resolveRef,
  rateLimited,
  RATE_LIMIT_HINT,
} = require('../../lib/github-client.js')

const COMMIT_RE = /^[0-9a-f]{40}$/i
const TAG_SHAPE_RE = /^[a-z][a-z0-9-]*-v\d+\.\d+\.\d+$/

/**
 * Channel policy — data, not branching. Adding a channel is adding a table row.
 * @type {Record<string, {
 *   name: string,
 *   file: string,
 *   requiredRefKind: 'tag' | 'branch',
 *   requireTagShape: boolean,
 *   requireProvenance: boolean,
 * }>}
 */
const CHANNELS = {
  stable: {
    name: 'stable',
    file: 'docs/use/manifest.md',
    requiredRefKind: 'tag',
    requireTagShape: true,
    requireProvenance: true,
  },
  preview: {
    name: 'preview',
    file: 'docs/use/manifest-next.md',
    requiredRefKind: 'branch',
    requireTagShape: false,
    requireProvenance: false,
  },
}

/**
 * Checks if a tag shape conforms to repository snapshot conventions (e.g. 'skills-v1.0.0').
 * @param {{ name: string, ref?: string }} entry
 * @returns {string | null}
 */
function tagShapeViolation(entry) {
  if (!TAG_SHAPE_RE.test(entry.ref || '')) {
    return `${entry.name}: ref '${entry.ref}' does not match the repo-snapshot tag shape (expected e.g. 'skills-v1.0.0')`
  }
  return null
}

/**
 * Validates resolved ref kind against channel policy requirements.
 * @param {{ name: string, ref?: string }} entry
 * @param {'tag' | 'branch' | null} resolvedKind
 * @param {{ name: string, requiredRefKind: string }} policy
 * @returns {string | null}
 */
function refKindViolation(entry, resolvedKind, policy) {
  if (resolvedKind && resolvedKind !== policy.requiredRefKind) {
    return `${entry.name}: ref '${entry.ref}' resolves as a ${resolvedKind}, but the ${policy.name} channel requires a ${policy.requiredRefKind}`
  }
  return null
}

/**
 * Per-run memo caches for remote GitHub verification. Keyed by repo+ref or
 * repo+commit so entries sharing a release tuple issue a single network request.
 * The cached value is the in-flight promise, so concurrent callers share it.
 * @type {Map<string, Promise<any>>}
 */
const commitExistsCache = new Map()
/** @type {Map<string, Promise<any>>} */
const refResolveCache = new Map()
/** @type {Map<string, Promise<any>>} */
const releaseProvenanceCache = new Map()

/**
 * Clears all memoized remote-verification results. Call at the start of a
 * validation run so each run starts from a clean cache.
 * @returns {void}
 */
function resetRemoteCaches() {
  commitExistsCache.clear()
  refResolveCache.clear()
  releaseProvenanceCache.clear()
}

/**
 * Checks release provenance verifying commit reachability from main.
 * Memoized per (repo, commit) for the duration of a validation run.
 * @param {string} repo
 * @param {string} commit
 * @returns {Promise<string | null>}
 */
async function checkReleaseProvenance(repo, commit) {
  const key = `${repo}@${commit}`
  if (!releaseProvenanceCache.has(key)) {
    releaseProvenanceCache.set(key, fetchReleaseProvenance(repo, commit))
  }
  return releaseProvenanceCache.get(key)
}

/**
 * Uncached release-provenance lookup; see {@link checkReleaseProvenance}.
 * @param {string} repo
 * @param {string} commit
 * @returns {Promise<string | null>}
 */
async function fetchReleaseProvenance(repo, commit) {
  const res = await apiRequest(`https://api.github.com/repos/${repo}/compare/main...${commit}`)
  if (res.status === 200 && res.data && res.data.status) {
    if (res.data.status === 'identical' || res.data.status === 'behind') return null
    return `commit ${commit} in ${repo} is not reachable from main (compare status: '${res.data.status}') — orphan or unmerged tip cannot ship on the stable channel`
  }
  if (rateLimited(res.status)) {
    return `rate limit hit checking release provenance for ${commit} in ${repo} (HTTP ${res.status}); ${RATE_LIMIT_HINT}`
  }
  return `could not verify release provenance for ${commit} in ${repo} (HTTP ${res.status || res.error || 'network error'})`
}

/**
 * Checks whether a ref resolves to the expected commit SHA in the declared repo.
 * Memoized per (repo, ref) for the duration of a validation run.
 * @param {{ name: string, repo: string, ref: string, commit: string }} item
 * @returns {Promise<{ violation: string | null, kind: 'tag' | 'branch' | null }>}
 */
async function checkRefResolvesInDeclaredRepo(item) {
  const key = `${item.repo}@${item.ref}`
  if (!refResolveCache.has(key)) {
    refResolveCache.set(key, resolveRef(item.repo, item.ref))
  }
  const resolved = await refResolveCache.get(key)
  if ('error' in resolved) return { violation: `${item.name}: ${resolved.error}`, kind: null }
  if (resolved.sha !== item.commit) {
    return {
      violation: `${item.name}: ref '${item.ref}' resolves to ${resolved.sha} in ${item.repo}, but manifest pins commit ${item.commit} (mismatch)`,
      kind: resolved.kind,
    }
  }
  return { violation: null, kind: resolved.kind }
}

/**
 * Evaluates release provenance and git ref constraints for a manifest entry against channel policy.
 * @param {{ name: string, repo: string, ref: string, commit: string }} item
 * @param {typeof CHANNELS[string]} policy
 * @returns {Promise<string[]>}
 */
async function checkReleaseAndRefPolicy(item, policy) {
  const violations = []

  const { violation: refViolation, kind: resolvedKind } = await checkRefResolvesInDeclaredRepo(item)
  if (refViolation) violations.push(refViolation)

  const kindViolation = refKindViolation(item, resolvedKind, policy)
  if (kindViolation) violations.push(kindViolation)

  if (policy.requireTagShape) {
    const shapeViolation = tagShapeViolation(item)
    if (shapeViolation) violations.push(shapeViolation)
  }

  if (policy.requireProvenance) {
    const provenanceViolation = await checkReleaseProvenance(item.repo, item.commit)
    if (provenanceViolation) violations.push(`${item.name}: ${provenanceViolation}`)
  }

  return violations
}

/**
 * Validates presence of required fields and commit SHA formatting.
 * @param {Record<string, any>} item
 * @returns {string[]}
 */
function structuralViolations(item) {
  const violations = []
  for (const field of ['name', 'repo', 'path', 'version', 'ref', 'commit']) {
    if (!item[field]) violations.push(`${item.name || '(unnamed item)'}: missing field '${field}'`)
  }
  if (item.commit && !COMMIT_RE.test(item.commit)) {
    violations.push(`${item.name}: commit '${item.commit}' is not a 40-char hex sha`)
  }
  return violations
}

/**
 * Checks if the pinned commit exists in declared repository.
 * Memoized per (repo, commit) for the duration of a validation run.
 * @param {{ name: string, repo: string, commit: string }} item
 * @returns {Promise<string | null>}
 */
async function checkCommitExists(item) {
  const key = `${item.repo}@${item.commit}`
  if (!commitExistsCache.has(key)) {
    commitExistsCache.set(
      key,
      apiRequest(`https://api.github.com/repos/${item.repo}/commits/${item.commit}`),
    )
  }
  const res = await commitExistsCache.get(key)
  if (res.status === 200) return null
  if (rateLimited(res.status)) {
    return `${item.name}: GitHub API rate limit hit (HTTP ${res.status}) while checking commit; ${RATE_LIMIT_HINT}.`
  }
  if (res.status === 422) {
    // GitHub returns 422 when the SHA is well-formed but does not resolve within
    // this repo — the signature of a commit that belongs to a different repo in
    // the same fork network.
    return `${item.name}: commit ${item.commit} does not belong to declared repo ${item.repo} (HTTP 422 — wrong repo)`
  }
  return `${item.name}: commit ${item.commit} does not exist in ${item.repo} (HTTP ${res.status || res.error || 'network error'})`
}

/**
 * Checks if SKILL.md exists in repo at path for the given commit.
 * @param {{ name: string, repo: string, path: string, commit: string }} skill
 * @returns {Promise<string | null>}
 */
async function checkPathAtCommit(skill) {
  const url = `https://api.github.com/repos/${skill.repo}/contents/${skill.path}?ref=${skill.commit}`
  const res = await apiRequest(url)
  if (res.status === 200) {
    if (Array.isArray(res.data) && res.data.some((entry) => entry.name === 'SKILL.md')) return null
    return `${skill.name}: ${skill.path} at ${skill.commit} has no SKILL.md entry`
  }
  if (rateLimited(res.status)) {
    return `${skill.name}: GitHub API rate limit hit (HTTP ${res.status}) while checking path; ${RATE_LIMIT_HINT}.`
  }
  return `${skill.name}: path ${skill.path} not found at ${skill.commit} (HTTP ${res.status || res.error || 'network error'})`
}

/**
 * Verifies version parity between manifest and remote SKILL.md frontmatter.
 * @param {{ name: string, repo: string, path: string, commit: string, version: string }} skill
 * @returns {Promise<string | { bundled_blueprints: any[] }>}
 */
async function checkVersionParity(skill) {
  const url = `https://raw.githubusercontent.com/${skill.repo}/${skill.commit}/${skill.path}/SKILL.md`
  let text
  try {
    text = await fetchString(url)
  } catch (err) {
    return `${skill.name}: could not fetch SKILL.md at ${skill.commit} (${err.message})`
  }
  const declared = readSkillVersion(text)
  if (declared === undefined || declared === null) {
    return `${skill.name}: SKILL.md at ${skill.commit} declares no version`
  }
  if (String(declared) !== String(skill.version)) {
    return `${skill.name}: version mismatch — manifest '${skill.version}' vs SKILL.md '${declared}'`
  }
  let meta = {}
  try {
    meta = parseFocusedYaml(parseFrontmatter(text)) || {}
  } catch {}
  return { bundled_blueprints: meta.bundled_blueprints || [] }
}

/**
 * Checks that an MCP bundle URL is pinned to its commit SHA rather than floating on main.
 * @param {{ name: string, commit?: string, url?: string }} entry
 * @returns {Promise<string | null>}
 */
async function checkMcpUrlPinned(entry) {
  if (!entry.commit || !COMMIT_RE.test(entry.commit)) return null // structural check already caught this
  if (/\/main\//.test(entry.url || '')) {
    return `${entry.name}: mcp url references a branch ('/main/') instead of a pinned commit`
  }
  if (!entry.url || !entry.url.includes(`/${entry.commit}/`)) {
    return `${entry.name}: mcp url is not pinned to its resolved commit (expected to contain '/${entry.commit}/')`
  }
  return null
}

const SEMVER_RE = /^\d+\.\d+\.\d+$/

/**
 * Compares two x.y.z semver strings. Returns -1, 0 or 1.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function compareSemver(a, b) {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1
  }
  return 0
}

/**
 * Checks an optional `min_version` on an MCP entry: it must be a valid semver
 * and must not exceed the pinned version (a minimum consumer requirement).
 * @param {{ name: string, version: string, min_version?: string }} entry
 * @returns {string | null}
 */
function checkMinVersion(entry) {
  if (entry.min_version === undefined || entry.min_version === null) return null
  const mv = String(entry.min_version)
  if (!SEMVER_RE.test(mv)) {
    return `${entry.name}: min_version '${mv}' is not a valid semver (x.y.z)`
  }
  if (SEMVER_RE.test(String(entry.version)) && compareSemver(mv, String(entry.version)) > 0) {
    return `${entry.name}: min_version '${mv}' exceeds the pinned version '${entry.version}'`
  }
  return null
}

/**
 * Validates an MCP server bundle entry against structural, existence, and channel policies.
 * @param {{ name: string, repo: string, path: string, version: string, ref: string, commit: string, url?: string }} entry
 * @param {typeof CHANNELS[string]} policy
 * @returns {Promise<string[]>}
 */
async function validateMcp(entry, policy) {
  const violations = structuralViolations(entry)
  if (violations.length > 0) return violations

  const commitViolation = await checkCommitExists(entry)
  if (commitViolation) violations.push(commitViolation)

  violations.push(...(await checkReleaseAndRefPolicy(entry, policy)))

  const urlViolation = await checkMcpUrlPinned(entry)
  if (urlViolation) violations.push(urlViolation)

  const minVersionViolation = checkMinVersion(entry)
  if (minVersionViolation) violations.push(minVersionViolation)

  const url = `https://api.github.com/repos/${entry.repo}/contents/${entry.path}?ref=${entry.commit}`
  const res = await apiRequest(url)
  if (res.status !== 200) {
    if (rateLimited(res.status)) {
      violations.push(
        `${entry.name}: GitHub API rate limit hit (HTTP ${res.status}) while checking path; ${RATE_LIMIT_HINT}.`,
      )
    } else {
      violations.push(
        `${entry.name}: path ${entry.path} not found at ${entry.commit} (HTTP ${res.status || res.error || 'network error'})`,
      )
    }
  }

  return violations
}

/**
 * Validates a console asset bundle entry (nn-console.bundle.js) against
 * structural, existence, and channel policies. Mirrors validateMcp: the asset
 * is a committed JS bundle pinned by commit + version + ref.
 * @param {{ file: string, repo: string, version: string, ref: string, commit: string, url?: string, path?: string }} entry
 * @param {typeof CHANNELS[string]} policy
 * @returns {Promise<string[]>}
 */
async function validateConsoleAsset(entry, policy) {
  // Normalize the console-assets shape (file/url) to the structural entry shape
  // (name/repo/path) so structuralViolations and the shared checks apply.
  const normalized = {
    name:
      String(entry.file || entry.url || '')
        .split('/')
        .pop() || 'console-asset',
    repo: entry.repo || 'cogNNitive/cogNNitive-web',
    path: entry.file || entry.path,
    version: entry.version,
    ref: entry.ref,
    commit: entry.commit,
    url: entry.url,
  }
  const violations = structuralViolations(normalized)
  if (violations.length > 0) return violations

  const commitViolation = await checkCommitExists(normalized)
  if (commitViolation) violations.push(commitViolation)

  violations.push(...(await checkReleaseAndRefPolicy(normalized, policy)))

  if (normalized.url) {
    const urlViolation = await checkMcpUrlPinned(normalized)
    if (urlViolation) violations.push(urlViolation)
  }

  const url = `https://api.github.com/repos/${normalized.repo}/contents/${normalized.path}?ref=${normalized.commit}`
  const res = await apiRequest(url)
  if (res.status !== 200) {
    if (rateLimited(res.status)) {
      violations.push(
        `${normalized.path}: GitHub API rate limit hit (HTTP ${res.status}) while checking path; ${RATE_LIMIT_HINT}.`,
      )
    } else {
      violations.push(
        `${normalized.path}: path ${normalized.path} not found at ${normalized.commit} (HTTP ${res.status || res.error || 'network error'})`,
      )
    }
  }

  return violations
}

/**
 * Validates a skill entry including structure, commit existence, ref policies, path, and version.
 * @param {{
 *   name: string,
 *   repo: string,
 *   path: string,
 *   version: string,
 *   ref: string,
 *   commit: string,
 *   mcp?: any[],
 *   requires?: string[],
 *   templates?: string[],
 * }} skill
 * @param {typeof CHANNELS[string]} policy
 * @returns {Promise<{ violations: string[], bundled_blueprints: any[] }>}
 */
async function validateSkill(skill, policy) {
  const violations = structuralViolations(skill)
  let bundled_blueprints = []
  if (violations.length > 0) return { violations, bundled_blueprints }

  const commitViolation = await checkCommitExists(skill)
  if (commitViolation) violations.push(commitViolation)

  violations.push(...(await checkReleaseAndRefPolicy(skill, policy)))

  const pathViolation = await checkPathAtCommit(skill)
  if (pathViolation) violations.push(pathViolation)

  const versionResult = await checkVersionParity(skill)
  if (typeof versionResult === 'string') {
    violations.push(versionResult)
  } else if (versionResult && versionResult.bundled_blueprints) {
    bundled_blueprints = versionResult.bundled_blueprints
  }

  for (const mcp of skill.mcp || []) {
    violations.push(...(await validateMcp(mcp, policy)))
  }

  return { violations, bundled_blueprints }
}

/**
 * Validates a template entry against manifest policy rules and remote repo content.
 * @param {{ name: string, repo: string, path: string, version: string, ref: string, commit: string }} template
 * @param {typeof CHANNELS[string]} policy
 * @returns {Promise<string[]>}
 */
async function validateBlueprint(template, policy) {
  const violations = structuralViolations(template)
  if (violations.length > 0) return violations

  const commitViolation = await checkCommitExists(template)
  if (commitViolation) violations.push(commitViolation)

  violations.push(...(await checkReleaseAndRefPolicy(template, policy)))

  const url = `https://api.github.com/repos/${template.repo}/contents/${template.path}?ref=${template.commit}`
  const res = await apiRequest(url)
  if (res.status !== 200) {
    if (rateLimited(res.status)) {
      violations.push(
        `${template.name}: GitHub API rate limit hit (HTTP ${res.status}) while checking path; ${RATE_LIMIT_HINT}.`,
      )
    } else {
      violations.push(
        `${template.name}: path ${template.path} not found at ${template.commit} (HTTP ${res.status || res.error || 'network error'})`,
      )
    }
  }

  const rawUrl = `https://raw.githubusercontent.com/${template.repo}/${template.commit}/${template.path}`
  try {
    const text = await fetchString(rawUrl)
    const declared = readBlueprintVersion(text)
    if (declared === undefined || declared === null) {
      violations.push(`${template.name}: template at ${template.commit} declares no version`)
    } else if (String(declared) !== String(template.version)) {
      violations.push(
        `${template.name}: version mismatch — manifest '${template.version}' vs template '${declared}'`,
      )
    }
  } catch (err) {
    violations.push(
      `${template.name}: could not fetch template at ${template.commit} (${err.message})`,
    )
  }

  return violations
}

/**
 * Checks skill dependency closure (requires) and blueprint closure across skills and workflows.
 * @param {{
 *   skills?: any[],
 *   blueprints?: any[],
 *   workflows?: any[],
 * }} manifestData
 * @param {Iterable<string>} [bundledBlueprintNames=[]]
 * @returns {string[]}
 */
function checkClosureViolations(manifestData, bundledBlueprintNames = []) {
  const { skills = [], blueprints = [], workflows = [] } = manifestData
  const violations = []
  const knownSkills = new Set(skills.map((s) => s.name))
  const knownBlueprints = new Set([...blueprints.map((t) => t.name), ...bundledBlueprintNames])

  // Skill dependency closure (requires)
  for (const skill of skills) {
    for (const req of skill.requires || []) {
      if (!knownSkills.has(req)) {
        violations.push(`${skill.name}: requires '${req}' which is not in the manifest`)
      }
    }
    for (const bp of skill.blueprints || []) {
      if (!knownBlueprints.has(bp)) {
        violations.push(
          `${skill.name}: references blueprint '${bp}' which is not declared in top-level blueprints or bundled`,
        )
      }
    }
  }

  // Workflow blueprint dependency closure
  for (const wf of workflows) {
    if (wf.blueprint && !knownBlueprints.has(wf.blueprint)) {
      violations.push(
        `workflow '${wf.id || wf.label}': references blueprint '${wf.blueprint}' which is not declared in top-level blueprints or bundled`,
      )
    }
  }

  return violations
}

/**
 * Validates all skills, blueprints, mcp entries, and dependency closures of a manifest against a policy.
 * @param {{
 *   version?: string,
 *   entrypoint?: string,
 *   skills?: any[],
 *   blueprints?: any[],
 *   workflows?: any[],
 *   mcp?: any[],
 *   consoleAssets?: any[],
 * }} manifestData
 * @param {typeof CHANNELS[string]} policy
 * @returns {Promise<{
 *   violations: string[],
 *   stats: { skillsCount: number, blueprintsCount: number, mcpCount: number, consoleCount: number },
 * }>}
 */
/**
 * A new manifest MUST NOT carry a pre-cutover distribution name (design D12). The
 * MCP unit is `nn-mcp` and console assets use the `nn-` prefix; historical pins are
 * quoted only by their `innfo-*-v*` tag, never by an entry name.
 * @param {{ skills?: any[], mcp?: any[], consoleAssets?: any[] }} manifestData
 * @returns {string[]}
 */
function legacyEntryViolations(manifestData) {
  const { skills = [], mcp = [], consoleAssets = [] } = manifestData || {}
  const legacyNames = new Set(['innfo-mcp', 'innfo-console'])
  const violations = []
  for (const skill of skills) {
    for (const entry of skill.mcp || []) {
      if (legacyNames.has(entry && entry.name)) {
        violations.push(`${entry.name}: legacy manifest entry name; the MCP unit is 'nn-mcp'`)
      }
    }
  }
  for (const entry of mcp) {
    if (legacyNames.has(entry && entry.name)) {
      violations.push(`${entry.name}: legacy manifest entry name; the MCP unit is 'nn-mcp'`)
    }
  }
  for (const asset of consoleAssets) {
    const file = String((asset && (asset.file || asset.url)) || '')
    if (/(^|\/)innfo-/.test(file)) {
      violations.push(`${file}: legacy console asset name; use the 'nn-' prefix`)
    }
  }
  return violations
}

async function validateManifest(manifestData, policy) {
  resetRemoteCaches()
  const { skills = [], blueprints = [], mcp = [], consoleAssets = [] } = manifestData
  const mcpCount = mcp.length + skills.reduce((n, s) => n + (s.mcp || []).length, 0)
  const violations = legacyEntryViolations(manifestData)
  const knownSkillBundledBlueprints = new Set()

  for (const skill of skills) {
    const { violations: skillViolations, bundled_blueprints } = await validateSkill(skill, policy)
    violations.push(...skillViolations)
    for (const bt of bundled_blueprints) {
      const name = typeof bt === 'string' ? bt : bt && bt.name
      if (name) knownSkillBundledBlueprints.add(name)
    }
  }

  for (const blueprint of blueprints) {
    violations.push(...(await validateBlueprint(blueprint, policy)))
  }

  for (const mcpEntry of mcp) {
    violations.push(...(await validateMcp(mcpEntry, policy)))
  }

  for (const asset of consoleAssets) {
    violations.push(...(await validateConsoleAsset(asset, policy)))
  }

  const closureViolations = checkClosureViolations(manifestData, knownSkillBundledBlueprints)
  violations.push(...closureViolations)

  return {
    violations,
    stats: {
      skillsCount: skills.length,
      blueprintsCount: blueprints.length,
      mcpCount,
      consoleCount: consoleAssets.length,
    },
  }
}

module.exports = {
  COMMIT_RE,
  TAG_SHAPE_RE,
  CHANNELS,
  tagShapeViolation,
  refKindViolation,
  resetRemoteCaches,
  checkReleaseProvenance,
  checkRefResolvesInDeclaredRepo,
  checkReleaseAndRefPolicy,
  structuralViolations,
  checkCommitExists,
  checkPathAtCommit,
  checkVersionParity,
  checkMcpUrlPinned,
  checkMinVersion,
  compareSemver,
  validateMcp,
  validateConsoleAsset,
  validateSkill,
  validateBlueprint,
  checkClosureViolations,
  legacyEntryViolations,
  validateManifest,
}
