import { readdir, readFile } from 'node:fs/promises'
import { join, isAbsolute, relative, sep } from 'node:path'
import { isInsideRoot, isDriveQualified, isDriveContained } from './path-guard.js'
import { fileURLToPath } from 'node:url'
import {
  parseFrontmatter,
  parseName,
  SpecResolutionError,
  BlueprintNotHydratedError,
  AncestorSpecNotCarriedError,
  resolveBlueprintPackage,
  parseSpecName,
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
 * Copy filter for an installed package directory: dot entries, `node_modules`, a
 * `samples/` folder and top-level `V_*` version directories are left behind.
 */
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
