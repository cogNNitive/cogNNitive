import { createHash } from 'node:crypto'
import { readdir, readFile, mkdir, writeFile, rename, rm, cp } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { join, isAbsolute, relative, sep } from 'node:path'
import { assertSafeName, isInsideRoot, isDriveQualified, isDriveContained } from './path-guard.js'
import { fetchText } from './safe-fetch.js'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'
import {
  parseFrontmatter,
  parseName,
  SpecResolutionError,
  BlueprintNotHydratedError,
  AncestorSpecNotCarriedError,
  SPEC_FILENAME,
  resolveBlueprintPackage,
  normalizeVersion,
  parseSpecName,
  versionFromFrontmatter,
  defaultCacheDir,
} from '../../index.js'
import type { SpecCache, SpecDocument, ResolverOptions } from '../../index.js'

// Relocated to nn-core (shared with the console export CLI). Re-exported so
// existing MCP imports from './resolver-node.js' keep working unchanged.
export {
  resolveBlueprintPackage,
  normalizeVersion,
  parseSpecName,
  findSpecInPackageDir,
} from '../../index.js'

export type FreshnessVerdict = 'fresh' | 'stale' | 'unknown'

export interface FreshnessResult {
  name: string
  url: string
  verdict: FreshnessVerdict
}

export type ResolverOptionsWithFreshness = ResolverOptions & {
  globalDir?: string
  skillsDir?: string
  checkFreshness?: boolean
  /**
   * Explicit cache directory for fetched specs/bluepriNNts. Defaults to
   * {@link defaultCacheDir} (OS temp dir). Reads check it after the
   * workspace tree; fetch-and-save paths write to it.
   */
  cacheDir?: string
}

/**
 * Default on-disk location for fetched specs/bluepriNNts (`os.tmpdir()/innfo-specs`,
 * `INNFO_CACHE_DIR` overrides it). Resolver *writes* go here by default so a default
 * run creates no cache artifacts inside the workspace or repository tree. The one
 * definition lives in nn-core, which also
 * keeps the changeset index under it.
 */
export { defaultCacheDir }

export type ResolvedCache = SpecCache & { freshness?: Map<string, FreshnessResult> }

export function isLocalPath(url: string): boolean {
  if (!url) return false
  if (url.startsWith('http://') || url.startsWith('https://')) return false
  if (url.startsWith('file://')) return true
  if (isAbsolute(url)) return true
  if (/^[a-zA-Z]:[/\\]/.test(url)) return true
  if (url.startsWith('.') || url.endsWith('.md') || url.includes('/') || url.includes('\\'))
    return true
  return false
}

/**
 * Resolve a local `parent_spec.url` / `blueprint_url` to a real file path,
 * confined to `rootDir`.
 *
 * The url comes from model frontmatter — document content, not a vetted caller
 * argument — so an absolute, drive-qualified, UNC or `..`-escaping value must
 * never be honoured verbatim. A UNC path is refused outright: on Windows even
 * a failed read of `\\host\share` leaks the local account's NTLM hash.
 *
 * Returns `null` when the url cannot be proven to stay inside `rootDir`;
 * callers treat that as "this resolution tier missed" and fall through.
 */
export function toLocalFilePath(url: string, rootDir?: string): string | null {
  if (/^[/\\]{2}/.test(url)) return null

  let candidate: string
  if (url.startsWith('file://')) {
    try {
      candidate = fileURLToPath(url)
    } catch {
      return null
    }
  } else {
    candidate = url
  }

  // A drive-qualified path is absolute on every host, so `isInsideRoot` (which
  // resolves against the host) cannot judge it: off Windows it reads `C:\x` as
  // a harmless relative name and hands back a path never proven contained.
  // Decide containment on the string form instead.
  if (isDriveQualified(candidate)) {
    return isDriveContained(rootDir, candidate) ? candidate : null
  }

  // Without a root there is nothing to contain against — refuse anything that
  // is not already a plain relative path.
  if (!rootDir) {
    return isAbsolute(candidate) ? null : candidate
  }

  const resolved = isAbsolute(candidate) ? candidate : join(rootDir, candidate)
  return isInsideRoot(rootDir, resolved) ? resolved : null
}

const MAX_DEPTH_DEFAULT = 10

/**
 * Raised when a catalog blueprint requires authentication and no usable token
 * is available, or when an authenticated remote fetch is rejected (HTTP 401/403).
 * The message never contains the raw token.
 */
export class BlueprintAuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BlueprintAuthError'
  }
}

/**
 * Resolve a distribution bearer token without ever asking the caller for it:
 * `COGNNITIVE_TOKEN` first, then `~/.agents/credentials.json` (`{ "token": "…" }`).
 * Keeping the token out of tool arguments keeps it out of prompt history and logs.
 */
export function resolveAuthToken(): string | null {
  const env = process.env.COGNNITIVE_TOKEN
  if (env && env.trim()) return env.trim()
  try {
    const credPath =
      process.env.COGNNITIVE_CREDENTIALS ?? join(homedir(), '.agents', 'credentials.json')
    const raw = readFileSync(credPath, 'utf-8')
    const parsed = JSON.parse(raw) as { token?: unknown }
    if (parsed && typeof parsed.token === 'string' && parsed.token.trim())
      return parsed.token.trim()
  } catch {
    // No credentials file or unreadable JSON — treated as "no token".
  }
  return null
}

/** Replace every occurrence of a bearer token in a diagnostic with `***`. */
export function redactToken(text: string, token?: string | null): string {
  if (!token) return text
  return text.split(token).join('***')
}

async function download(
  url: string,
  timeout: number,
  headers?: Record<string, string>,
): Promise<string> {
  return fetchText(url, { timeoutMs: timeout, headers })
}

function sha256(content: string): string {
  return createHash('sha256').update(content, 'utf-8').digest('hex')
}

/**
 * Compare the content hash of a locally cached spec against its canonical
 * remote. Read-only: never writes back to `specs/`. Any failure (network,
 * timeout, HTTP error) degrades to `unknown` — freshness must never fail
 * resolution. Exported so the workspace integrity check can compute
 * per-template freshness for `check_workspace` (AD-5 step 6).
 */
export async function freshnessVerdict(
  url: string,
  localContent: string,
  timeout: number,
): Promise<FreshnessVerdict> {
  try {
    const remote = await download(url, timeout)
    return sha256(localContent) === sha256(remote) ? 'fresh' : 'stale'
  } catch (err) {
    /* v8 ignore start */
    // swallow deliberately: freshness is advisory — an unreachable remote
    // records `unknown` and never fails resolution (documented contract).
    console.warn(`[resolver-node] Freshness check failed for ${url}: ${err}`)
    return 'unknown'
    /* v8 ignore stop */
  }
}

/**
 * Canonical local filename for a resolved document.
 *
 * The filename must reflect the document's OWN version, not the caller's
 * request name. A request for `business` (from a `latest/` URL) must save as
 * `business_V_0-1-0_NN.md`, so the same spec is never duplicated under a
 * versionless name and a versioned one. Falls back to the request name when
 * the document declares no version.
 */
export function canonicalSpecFilename(requestName: string, content: string): string {
  const fmVersion = versionFromFrontmatter(content)
  if (!fmVersion) return requestName
  // Preserve the request name's original case (iNNfo, defiNNe, cogNNitive...).
  const base = requestName
    .replace(/\.(md|markdown)$/i, '')
    .replace(/_(NN|FORMAT|F)$/i, '')
    .split(/_V_/i)[0]
  return `${base}_V_${fmVersion.replace(/\./g, '-')}`
}

/**
 * A complete template package: the primary Level 2 specification plus the
 * accompanying SOP procedures, sample models, and static layout assets, each as
 * a `relativeFilePath -> fileContent` dictionary.
 */
export interface TemplatePackagePayload {
  spec: string
  procedures?: Record<string, string>
  samples?: Record<string, string>
  assets?: Record<string, string>
  /** Experimental apps; keys are relative to `apps/` (e.g. `sample-app/app.json`). */
  apps?: Record<string, string>
  /** Embedded skills; keys are relative to `skills/` (e.g. `nn-testlab/SKILL.md`). */
  skills?: Record<string, string>
  /**
   * An installed package directory copied byte for byte into the package before the
   * entries above are written (skills, procedures, defaults, binary assets...). Dot
   * entries, `node_modules` and top-level `V_*` version directories are left behind.
   */
  sourceDir?: string
}

/** Copy filter for {@link TemplatePackagePayload.sourceDir}. */
export function packageCopyFilter(sourceDir: string): (src: string) => boolean {
  return (src) => {
    const rel = relative(sourceDir, src)
    if (!rel) return true
    const parts = rel.split(sep)
    if (parts.some((p) => p.startsWith('.') || p === 'node_modules')) return false
    // A package ships no samples (issue #52): a `samples/` folder belongs to the package
    // authoring side, never to an installed copy, and a retired sample is a complete
    // Level-3 document that a domaiNN would then read as one of its own models. `assets/`
    // is deliberately kept — the console view reads it. See `isExcludedPackageMember`.
    if (parts.some((p) => p.toLowerCase() === SAMPLES_DIR)) return false
    return !(parts.length === 1 && /^V_\d/i.test(parts[0]))
  }
}

/** The package member an installed copy never carries. */
const SAMPLES_DIR = 'samples'

/**
 * True when `relPath` (POSIX or native separators, relative to a package root) sits under
 * the `samples/` a package never ships — the same rule {@link packageCopyFilter} applies
 * to the copy, so a lock written by an older filter is read with the new one.
 */
export function isExcludedPackageMember(relPath: string): boolean {
  return relPath
    .split(/[\\/]/)
    .filter((s) => s !== '')
    .some((s) => s.toLowerCase() === SAMPLES_DIR)
}

async function writeStagedTree(
  stagingDir: string,
  subdir: string,
  files: Record<string, string> | undefined,
): Promise<void> {
  if (!files) return
  for (const [rel, content] of Object.entries(files)) {
    const dest = join(stagingDir, subdir, rel)
    await mkdir(join(dest, '..'), { recursive: true })
    await writeFile(dest, content, 'utf-8')
  }
}

/**
 * Process-unique suffix for staging/temp paths. `Date.now()` alone collides
 * when two workspaces resolve the same URL in the same millisecond — the
 * second writer must get its own staging dir / temp file, never the first
 * writer's path (concurrent-isolation scenario).
 */
let stagingCounter = 0
function uniqueSuffix(): string {
  return `${process.pid}-${Date.now()}-${stagingCounter++}`
}

/**
 * Write-once atomic package hydration.
 *
 * Creates a staging directory `specs/bluepriNNts/<base>/.staging-<pid>-<time>/`,
 * writes the canonical `spec_NN.md`, a backward-compatible alias
 * `<base>_V_<version>_NN.md`, and any `procedures/`, `samples/` and `assets/`
 * carried by a full package payload (a `sourceDir` is copied byte for byte
 * first), then atomically renames the staging directory to
 * `specs/bluepriNNts/<base>/V_<version>/`. If the target package
 * directory already exists and is non-empty it is treated as immutable and left
 * untouched.
 *
 * `payload` accepts either a bare spec string (spec-only hydration) or a full
 * {@link TemplatePackagePayload}.
 */
export async function hydrateBlueprintPackageAtomically(
  rootDir: string,
  base: string,
  version: string,
  payload: string | TemplatePackagePayload,
  opts?: { baseDir?: string },
): Promise<string> {
  const pkg: TemplatePackagePayload = typeof payload === 'string' ? { spec: payload } : payload
  // The name and version come from document frontmatter: neither may climb out of the
  // bluepriNNts directory it is joined to.
  const verSegment = assertSafeName(
    `V_${normalizeVersion(version).replace(/\./g, '-')}`,
    'blueprint version',
  )
  const templatesBase = opts?.baseDir ?? join(rootDir, 'specs', 'bluepriNNts')
  const targetPkgDir = join(templatesBase, assertSafeName(base, 'blueprint name'), verSegment)

  // Write-once immutability check
  try {
    const existing = await readdir(targetPkgDir)
    if (existing.length > 0) {
      return targetPkgDir
    }
  } catch (err) {
    /* v8 ignore start */
    // swallow deliberately: the target dir does not exist yet (write-once).
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      console.warn(`[resolver-node] Failed to inspect package dir ${targetPkgDir}: ${err}`)
    }
    /* v8 ignore stop */
  }

  const baseBlueprintsDir = join(templatesBase, base)
  await mkdir(baseBlueprintsDir, { recursive: true })

  const stagingDir = join(baseBlueprintsDir, `.staging-${uniqueSuffix()}`)
  await mkdir(stagingDir, { recursive: true })

  if (pkg.sourceDir) {
    await cp(pkg.sourceDir, stagingDir, {
      recursive: true,
      filter: packageCopyFilter(pkg.sourceDir),
    })
  }
  const specFileName = SPEC_FILENAME
  const namedFileName = `${base}_${verSegment}_NN.md`
  await writeFile(join(stagingDir, specFileName), pkg.spec, 'utf-8')
  await writeFile(join(stagingDir, namedFileName), pkg.spec, 'utf-8')
  await writeStagedTree(stagingDir, 'procedures', pkg.procedures)
  await writeStagedTree(stagingDir, 'samples', pkg.samples)
  await writeStagedTree(stagingDir, 'assets', pkg.assets)
  await writeStagedTree(stagingDir, 'apps', pkg.apps)
  await writeStagedTree(stagingDir, 'skills', pkg.skills)

  try {
    await rename(stagingDir, targetPkgDir)
  } catch (err) {
    /* v8 ignore start */
    // log + continue: cross-device rename fallback — copy + remove instead.
    console.warn(`[resolver-node] Staging rename failed (${err}); falling back to copy`)
    try {
      await mkdir(targetPkgDir, { recursive: true })
      await cp(stagingDir, targetPkgDir, { recursive: true })
      await rm(stagingDir, { recursive: true, force: true }).catch(() => {})
    } catch (err) {
      // log + continue: copy fallback failed — return the staging dir as-is.
      console.warn(`[resolver-node] Copy fallback failed for ${targetPkgDir}: ${err}`)
    }
    /* v8 ignore stop */
  }

  return targetPkgDir
}

/**
 * Thrown when a package's `skills/` or `apps/` tree could not be fetched completely.
 *
 * Hydration is write-once: a version dir that exists is never rewritten. Hydrating a partial
 * tree would therefore freeze a broken package forever. Failing the fetch (and
 * skipping hydration) keeps the version dir absent, so the next resolution retries cleanly.
 */
export class IncompletePackageTreeError extends Error {
  constructor(subdir: string, detail: string) {
    super(`${subdir}/ tree is incomplete: ${detail}`)
    this.name = 'IncompletePackageTreeError'
  }
}

/**
 * Fetch a complete template package from a tag-pinned GitHub release.
 *
 * `spec_NN.md` is fetched from the raw host at `<ref>`; `procedures/`,
 * `samples/`, `assets/` and (recursively) `skills/` are enumerated via the GitHub contents API at the
 * same `ref` and each entry raw-fetched. Any missing subdirectory is simply
 * absent from the returned payload; a failure to fetch the primary spec throws.
 *
 * `ref` is required and must match `^blueprints-v\d+\.\d+\.\d+$`.
 */
export async function fetchBlueprintPackageFromRemote(
  base: string,
  version: string,
  options: {
    repo?: string
    ref?: string
    timeout?: number
    token?: string
    access?: 'public' | 'authenticated'
  } = {},
): Promise<TemplatePackagePayload> {
  if (!options.ref) {
    throw new Error('ref is required for fetchBlueprintPackageFromRemote')
  }
  if (!/^blueprints-v\d+\.\d+\.\d+$/.test(options.ref)) {
    throw new Error(
      `Invalid blueprint ref "${options.ref}": must match ^blueprints-v\\d+\\.\\d+\\.\\d+$`,
    )
  }
  const ref = options.ref
  const repo = options.repo ?? 'cogNNitive/cogNNitive-web'
  const timeout = options.timeout ?? 10000
  const dirInRepo = `iNNfo/specs/bluepriNNts/${base}`
  const specName = SPEC_FILENAME
  const rawBase = `https://raw.githubusercontent.com/${repo}/${ref}/${dirInRepo}`

  // Resolve the bearer token from options first (an explicit, programmatic
  // caller), then the environment / credentials file. A blueprint that
  // declares `access: authenticated` must have a token or the fetch fails
  // fast with setup instructions rather than a confusing 401.
  const token = options.token ?? resolveAuthToken() ?? undefined
  if (options.access === 'authenticated' && !token) {
    throw new BlueprintAuthError(
      `Blueprint "${base}" requires authentication but no token was found. ` +
        'Set COGNNITIVE_TOKEN or add { "token": "…" } to ~/.agents/credentials.json.',
    )
  }
  const authHeaders: Record<string, string> | undefined = token
    ? { Authorization: `Bearer ${token}` }
    : undefined

  try {
    const spec = await download(`${rawBase}/${specName}`, timeout, authHeaders)

    // `recursive` is opt-in (`skills/` and `apps/`): samples/assets keep their flat payload.
    // `strict` (`skills/` and `apps/`) turns every failure into IncompletePackageTreeError instead
    // of a warn-and-skip: a top-level 404 still means "no skills/ dir" (absent), but any other
    // listing failure, a vanished nested dir, or an undownloadable file means the tree is partial.
    const fetchSubdir = async (
      name: string,
      opts: { recursive?: boolean; strict?: boolean; nested?: boolean } = {},
    ): Promise<Record<string, string> | undefined> => {
      let entries: Array<{ name: string; type: string; path: string }>
      try {
        const apiUrl = `https://api.github.com/repos/${repo}/contents/${dirInRepo}/${name}?ref=${encodeURIComponent(ref)}`
        const listing = JSON.parse(await download(apiUrl, timeout, authHeaders))
        entries = Array.isArray(listing) ? listing : []
      } catch (err) {
        if (opts.strict && (opts.nested || !/HTTP 404/.test(String(err)))) {
          throw new IncompletePackageTreeError(
            name.split('/')[0],
            `listing ${dirInRepo}/${name} failed: ${redactToken(String(err), token)}`,
          )
        }
        /* v8 ignore start */
        // log + continue: fetchSubdir is best effort — a missing subdirectory is
        // simply absent from the payload.
        console.warn(
          `[resolver-node] Failed to list subdir ${dirInRepo}/${name}: ${redactToken(String(err), token)}`,
        )
        return undefined
        /* v8 ignore stop */
      }
      const out: Record<string, string> = {}
      for (const entry of entries) {
        if (entry.type === 'dir' && opts.recursive) {
          const nested = await fetchSubdir(`${name}/${entry.name}`, { ...opts, nested: true })
          for (const [rel, body] of Object.entries(nested ?? {})) {
            out[`${entry.name}/${rel}`] = body
          }
          continue
        }
        if (entry.type !== 'file') continue
        try {
          out[entry.name] = await download(`${rawBase}/${name}/${entry.name}`, timeout, authHeaders)
        } catch (err) {
          if (opts.strict) {
            throw new IncompletePackageTreeError(
              name.split('/')[0],
              `fetching ${name}/${entry.name} failed: ${redactToken(String(err), token)}`,
            )
          }
          /* v8 ignore start */
          // log + continue: an unfetchable asset is skipped — the package
          // hydrates without it.
          console.warn(
            `[resolver-node] Failed to fetch asset ${name}/${entry.name}: ${redactToken(String(err), token)}`,
          )
          /* v8 ignore stop */
        }
      }
      return Object.keys(out).length > 0 ? out : undefined
    }

    return {
      spec,
      procedures: await fetchSubdir('procedures'),
      samples: await fetchSubdir('samples'),
      assets: await fetchSubdir('assets'),
      apps: await fetchSubdir('apps', { recursive: true, strict: true }),
      skills: await fetchSubdir('skills', { recursive: true, strict: true }),
    }
  } catch (err) {
    // Every diagnostic path rejects with a token-redacted message. A rejected
    // authenticated fetch is surfaced as BlueprintAuthError with setup steps.
    const message = redactToken(err instanceof Error ? err.message : String(err), token)
    if (authHeaders && /HTTP 40[13]/.test(message)) {
      throw new BlueprintAuthError(
        `${message} — blueprint authentication failed. Verify COGNNITIVE_TOKEN or ~/.agents/credentials.json.`,
      )
    }
    if (err instanceof Error) {
      err.message = message
      throw err
    }
    throw new Error(message)
  }
}

/**
 * Write `content` to `path` atomically: write to a sibling temp file, then
 * rename over the destination. Never leaves a partially-written file at
 * `path` for a concurrent reader to observe.
 */
async function atomicWriteFile(path: string, content: string): Promise<void> {
  const tmpPath = `${path}.tmp-${uniqueSuffix()}`
  await writeFile(tmpPath, content, 'utf-8')
  await rename(tmpPath, path)
}

/**
 * Save a resolved spec into `specs/`, once. `specs/` content is immutable by
 * convention in this project — a version bump always produces a new
 * filename, never an in-place edit — so an existing file is simply never
 * overwritten. That write-once rule is the entire integrity guarantee: there
 * is nothing to hash-verify because nothing is ever silently replaced.
 */
export async function saveSpecOnce(
  specsDir: string,
  filename: string,
  content: string,
): Promise<void> {
  // The file name derives from a frontmatter `parent_spec.name`: one segment, never a path.
  const path = join(specsDir, assertSafeName(filename, 'spec file name'))
  await mkdir(specsDir, { recursive: true })
  try {
    await readFile(path, 'utf-8')
    return // already present — leave the existing file as authoritative
  } catch (err) {
    /* v8 ignore start */
    // swallow deliberately: file doesn't exist yet — fall through to write it.
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      console.warn(`[resolver-node] Failed to probe write-once spec ${path}: ${err}`)
    }
    /* v8 ignore stop */
  }
  await atomicWriteFile(path, content)
}

/** The bluepriNNt a chain resolves for: its name without a version suffix. */
function blueprintNameOf(name: string): string {
  return parseSpecName(name).version ? name.slice(0, name.lastIndexOf('_V_')) : name
}

/**
 * #1525: the flat ancestor specs of `missingName`'s family already under `specs/`
 * (`iNNfo_V_0-6-0`, `iNNfo_V_0-9-0` for a missing `iNNfo_V_0-7-0`). Named in the diagnostic so
 * the reader sees it is a version gap, not a missing family.
 */
async function carriedAncestorSpecs(specsDir: string, missingName: string): Promise<string[]> {
  const target = parseSpecName(missingName)
  if (!target.version) return []
  const flat = await readdir(specsDir).catch(() => [] as string[])
  const carried: string[] = []
  for (const file of flat) {
    const parsed = parseName(file)
    if (parsed.kind !== 'nn') continue
    const spec = parseSpecName(parsed.stem)
    if (spec.version && spec.base === target.base) carried.push(parsed.stem)
  }
  return carried.sort()
}

export async function resolveParentChainNode(
  rootDir: string,
  parentUrl: string,
  parentName: string,
  options: ResolverOptionsWithFreshness = {},
): Promise<ResolvedCache> {
  const maxDepth = options.maxDepth ?? MAX_DEPTH_DEFAULT
  const specsDir = join(rootDir, 'specs')
  const specs = new Map<string, SpecDocument>()
  const chain: string[] = []
  const freshness = new Map<string, FreshnessResult>()

  let currentUrl: string | undefined = parentUrl
  let currentName: string | undefined = parentName
  let depth = 0

  while (currentUrl && currentName && depth < maxDepth) {
    let content: string | null = null
    const attempted: string[] = []

    // A domaiNN resolves only what it carries (`Domain Resolution Reads Only The DomaiNN`):
    // a local parent path, or the flat package / flat spec under its own `specs/`. The global
    // store, a cache, the network and the built-in registry are never read, and a
    // `parent_spec` URL only names the bluepriNNt: it is never fetched.
    const localPath = isLocalPath(currentUrl) ? toLocalFilePath(currentUrl, rootDir) : null
    if (localPath) {
      attempted.push(`local path "${localPath}"`)
      content = await readFile(localPath, 'utf-8').catch(() => null)
    }

    if (content === null) {
      attempted.push(`domaiNN package or spec for "${currentName}" in "${specsDir}"`)
      const pkg = await resolveBlueprintPackage(rootDir, currentName)
      if (pkg) {
        content = await readFile(pkg.specFilePath, 'utf-8')
      }
    }

    if (content === null) {
      // The fix is hydrating the bluepriNNt the model uses (depth 0), which also writes the
      // meta-specs it pins; deeper, the missing spec is named too.
      const blueprint = blueprintNameOf(chain[0] ?? currentName)
      // #1525: `chain` holds what the domaiNN already carried. An empty chain means the
      // bluepriNNt itself is missing, and hydration is the remedy. A non-empty chain means
      // the package is here and only the meta-spec it pins is absent — hydrating that
      // package cannot help, so it gets its own code and names the ancestor it does carry.
      if (chain.length > 0) {
        throw new AncestorSpecNotCarriedError(
          blueprint,
          currentName,
          await carriedAncestorSpecs(specsDir, currentName),
          currentUrl,
        )
      }
      throw new BlueprintNotHydratedError(blueprint, blueprint, currentUrl)
    }

    // Every resolved source is held to the same standard: unparseable
    // content is always a hard error, never silently treated as a valid
    // empty-parent leaf.
    const fm = parseFrontmatter(content)
    if (fm === null) {
      throw new SpecResolutionError(
        `Unparseable frontmatter in resolved spec "${currentName}" (${attempted[attempted.length - 1]})`,
        currentUrl,
      )
    }
    const doc: SpecDocument = {
      name: currentName,
      level: fm.level ?? 0,
      parentName: fm.parent_spec?.name,
      parentUrl: fm.parent_spec?.url,
      frontmatter: fm,
      rawContent: content,
    }
    specs.set(currentName, doc)
    chain.push(currentName)

    // No freshness probe here: a parent_spec URL only names the bluepriNNt and is never
    // fetched. Whether a newer version is available is the global store's answer.

    currentName = doc.parentName
    currentUrl = doc.parentUrl
    depth++
  }

  if (depth >= maxDepth && currentUrl) {
    throw new Error(`Circular parent chain detected at depth ${maxDepth}`)
  }

  // Additive composition: pull in every template named by a resolved level-2
  // template's `includes` list (recursively), so `resolveBlueprintSchema` in
  // nn-core can compose their schemas offline. Best-effort — an
  // unresolvable include is left out and surfaces later as a validation error.
  await resolveIncludesInto(specs, specsDir)

  const result: ResolvedCache = { specs, chain }
  if (options.checkFreshness === true) result.freshness = freshness
  return result
}

/**
 * Resolve one spec's raw content from the domaiNN alone: a local url, then the flat package or
 * flat spec under its `specs/` (never a versioned folder). The global store, a cache, the
 * network and the built-in registry are never read; an include the domaiNN does not carry
 * resolves to null and surfaces later as a validation error.
 */
export async function fetchSpecContent(
  name: string,
  url: string | undefined,
  specsDir: string,
): Promise<string | null> {
  const rootDir = specsDir.replace(/[/\\]specs[/\\]?$/, '')
  const localPath = url && isLocalPath(url) ? toLocalFilePath(url, rootDir) : null
  if (localPath) {
    const direct = await readFile(localPath, 'utf-8').catch(() => null)
    if (direct !== null) return direct
  }
  const pkg = await resolveBlueprintPackage(rootDir, name).catch(() => null)
  return pkg ? readFile(pkg.specFilePath, 'utf-8').catch(() => null) : null
}

/**
 * Resolve a set of `includes` refs (recursively following nested `includes`)
 * into a `name → raw content` map, for building an nn-core `IncludeResolver`.
 * `specsBaseDir` is the repo root; templates are looked up under its `specs/`.
 * Keys are stored in both original name and lowercase name for case-insensitive lookup (Fix W-01).
 */
export async function buildIncludeContentMap(
  specsBaseDir: string,
  refs: Array<{ name: string; url: string }>,
): Promise<Map<string, string>> {
  const specsDir = join(specsBaseDir, 'specs')
  const out = new Map<string, string>()
  const seen = new Set<string>()
  const queue = [...refs]
  while (queue.length > 0) {
    const ref = queue.shift()!
    const key = ref.name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const content = await fetchSpecContent(ref.name, ref.url || undefined, specsDir)
    if (content === null) continue
    out.set(ref.name, content)
    out.set(key, content)
    const fm = parseFrontmatter(content)
    for (const nested of fm?.includes ?? []) queue.push(nested)
  }
  return out
}

/**
 * Walk every resolved level-2 template's `includes` and add the referenced
 * templates to `specs` (keyed by include name), recursively. Mutates `specs`.
 */
export async function resolveIncludesInto(
  specs: Map<string, SpecDocument>,
  specsDir: string,
  seen: Set<string> = new Set(),
): Promise<void> {
  const queue: SpecDocument[] = [...specs.values()]
  while (queue.length > 0) {
    const doc = queue.shift()!
    const includes = doc.frontmatter?.includes ?? []
    for (const ref of includes) {
      const key = ref.name.toLowerCase()
      if (seen.has(key) || specs.has(ref.name)) continue
      seen.add(key)
      const content = await fetchSpecContent(ref.name, ref.url || undefined, specsDir)
      if (content === null) continue
      const fm = parseFrontmatter(content)
      if (fm === null) continue
      const included: SpecDocument = {
        name: ref.name,
        level: fm.level ?? 2,
        parentName: fm.parent_spec?.name,
        parentUrl: fm.parent_spec?.url,
        frontmatter: fm,
        rawContent: content,
      }
      specs.set(ref.name, included)
      queue.push(included)
    }
  }
}
