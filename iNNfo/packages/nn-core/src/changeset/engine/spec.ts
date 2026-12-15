/**
 * get_spec and get_template tools.
 *
 * The MCP is publisher-agnostic: it never stores spec/template URLs or
 * template names as constants. A spec/template is resolved ONLY from:
 *   1. an explicit `url` supplied by the caller, or
 *   2. the `parent_spec.url` declared by a loaded model (`model_id`).
 *
 * Resolution runs through `resolveParentChain` (nn-core), which walks
 * the self-describing parent chain up to level 0, caching locally.
 */

import { join, basename, dirname, resolve, relative } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import {
  getBlueprint as coreGetBlueprint,
  getFormatSpec,
  getCanonicalSpecContent,
  parseFrontmatter,
  parseName,
  SpecResolutionError,
  isProcedureDocument,
  procedureIdOf,
  resolveProcedures,
  isDomainRoot,
  isDomainChangesDir,
  isVersionDirName,
  normalizeVersion,
} from '../../index.js'
import { compareDottedVersions } from '../../resolver.js'
import { listScopedProcedures } from './scoped-procedures.js'
import type { ScopedProceduresResult } from './scoped-procedures.js'
import type { PackageOptions } from './floor-doc.js'
import { mkdir, copyFile, readdir, cp, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import type {
  SpecDocument,
  SpecCache,
  TemplateProcedure,
  ProcedureDef,
  TemplateSkill,
  SpecFrontmatter,
  ResolvedBlueprintPackage,
} from '../../index.js'
import {
  resolveParentChainNode,
  resolveBlueprintPackage,
  packageCopyFilter,
  fetchSpecContent,
  isLocalPath,
  toLocalFilePath,
  parseSpecName,
  findSpecInPackageDir,
} from './resolver-node.js'
import type { FreshnessResult, ResolvedCache } from './resolver-node.js'
import {
  LOCK_FILE,
  digestTree,
  localDrift,
  readLock,
  recordProvenance,
  samePackageTree,
} from './blueprint-lock.js'
import type { LockEntry } from './blueprint-lock.js'

/**
 * Derive a chain-start name from a spec/template URL.
 * `.../iNNfo_V_0-1-0_NN.md` → `iNNfo_V_0-1-0`.
 * A `spec_NN.md` package is named by its folder (above any `V_x` dir):
 * `.../business/V_0-4-1/spec_NN.md` → `business`.
 */
export function deriveNameFromUrl(url: string): string {
  const stem = basename(url)
    .replace(/\.(md|markdown)$/i, '')
    .replace(/_(NN|FORMAT|F)$/i, '')
  if (basename(url).toLowerCase() !== 'spec_nn.md') return stem
  // Drop the scheme+host, then any empty/'.'/'..' segment: only real folders can name a blueprint.
  const parts = url
    .replace(/^[a-z][a-z0-9+.-]*:[/][/][^/]*/i, '')
    .split(/[/\x5c]/)
    .slice(0, -1)
    .filter((seg) => seg && seg !== '.' && seg !== '..')
  const leaf = parts.pop()
  if (leaf && !/^V_/i.test(leaf)) return leaf
  return (leaf && parts.pop()) || stem
}

import { normalizeId } from './list-read.js'
import { assertSafeName, isInsideRoot, isSafeRelativeId, UnsafePathError } from './path-guard.js'
import { buildNodeDomainIndex, type NodeDomainIndex } from './domain-index.js'

export { normalizeId }

/**
 * A model id that cannot be resolved to exactly one file: a path was passed in
 * place of an id (`MODEL_ADDRESSED_BY_PATH`), or the id is carried by several
 * files (`DUPLICATE_MODEL_ID`, `candidates` lists every path).
 */
export class ModelIdError extends Error {
  readonly code: 'MODEL_ADDRESSED_BY_PATH' | 'DUPLICATE_MODEL_ID'
  readonly id: string
  readonly candidates: string[]
  constructor(code: ModelIdError['code'], id: string, candidates: string[]) {
    super(
      code === 'MODEL_ADDRESSED_BY_PATH'
        ? `MODEL_ADDRESSED_BY_PATH: "${id}" is a path, not a model id; use the hierarchical id (for example "series-slug/video-slug" or the file stem without _NN)`
        : `DUPLICATE_MODEL_ID: id "${id}" is carried by ${candidates.join(', ')}; ids must be unique in a domaiNN - rename or move one`,
    )
    this.name = 'ModelIdError'
    this.code = code
    this.id = id
    this.candidates = candidates
  }
}

async function collectDomainFiles(
  dir: string,
  rootDir: string,
  relPaths: string[],
  opts?: { includeSpecs?: boolean; includeChanges?: boolean },
  depth = 0,
): Promise<void> {
  if (depth > 8) return
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    const nameLower = entry.name.toLowerCase()
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.')) continue
      const skip = opts?.includeSpecs
        ? ['node_modules', '.git', 'dist', '.spec-cache', 'backups', 'archive']
        : ['node_modules', '.git', 'dist', '.spec-cache', 'specs', 'backups', 'archive']
      if (skip.includes(nameLower)) continue
      // The root's change ledger holds only changesets: listed only when a changeset is asked for.
      if (depth === 0 && !opts?.includeChanges && isDomainChangesDir(entry.name)) continue
      const child = join(dir, entry.name)
      if (isDomainRoot(child)) continue

      await collectDomainFiles(child, rootDir, relPaths, opts, depth + 1)
      continue
    }
    if (!entry.isFile()) continue
    if (entry.name.startsWith('.')) continue
    const rel = relative(rootDir, join(dir, entry.name)).replace(/\\/g, '/')
    relPaths.push(rel)
  }
}

/**
 * Locate a kNNowledge document on disk by id.
 *
 * A model is found through the domain index: its id is the hierarchical id
 * (a compact model's file stem without `_NN`, an instance model's
 * `<container>/<slug>` id). A path (`.md`, `\`) is never an id and throws
 * `MODEL_ADDRESSED_BY_PATH`; an id carried by several files throws
 * `DUPLICATE_MODEL_ID`; a bare stem or slug of an instance model does not resolve.
 * A document that is not a model (domaiNN entrypoint, plain document) is found
 * by its stem without `_NN`. `includeSpecs` also searches `specs/`, where paths
 * are accepted (specs are documents, not models).
 *
 * `index` is a domain index the caller already built for `rootDir` IN THE SAME
 * tool call (`buildNodeDomainIndex(rootDir)`, default options), so a call that
 * resolves many ids builds it once. Never keep one across calls: other
 * processes write the domaiNN, and a long-lived index would serve stale paths.
 */
export async function findKnowledgeFile(
  rootDir: string,
  id: string,
  opts?: { includeSpecs?: boolean; index?: NodeDomainIndex },
): Promise<string | null> {
  if (!isSafeRelativeId(id)) return null
  const wanted = id.trim()
  if (!opts?.includeSpecs && (/\.md$/i.test(wanted) || wanted.includes('\\'))) {
    throw new ModelIdError('MODEL_ADDRESSED_BY_PATH', id, [])
  }
  const bare = wanted.replace(/\.md$/i, '').replace(/(_NN)+$/i, '')

  if (!opts?.includeSpecs) {
    const { index, pathOf, discovered } = opts?.index ?? (await buildNodeDomainIndex(rootDir))
    const exact = pathOf(bare)
    if (exact) return exact
    const lower = bare.toLowerCase()
    const sameText = index.models.filter((m) => m.id.toLowerCase() === lower)
    const ids = [...new Set(sameText.map((m) => m.id))]
    if (ids.length === 1) {
      const path = pathOf(ids[0])
      if (path) return path
    }
    if (sameText.length > 0) {
      throw new ModelIdError(
        'DUPLICATE_MODEL_ID',
        id,
        sameText.map((m) => m.path),
      )
    }
    // Not a model: look among the documents that discovery does not list.
    const modelPaths = new Set(discovered.map((d) => d.path))
    return await findDocument(rootDir, bare, modelPaths, { includeSpecs: opts?.includeSpecs })
  }
  return await findDocument(rootDir, bare, new Set(), { includeSpecs: opts?.includeSpecs })
}

/** A non-model document whose stem (or domain-relative path) without `_NN` equals `bare`. */
async function findDocument(
  rootDir: string,
  bare: string,
  excluded: ReadonlySet<string>,
  opts?: { includeSpecs?: boolean },
): Promise<string | null> {
  const relPaths: string[] = []
  // Every changeset is named `<prefix>_<author>_<stamp>_changes_NN.md`, so only a `_changes`
  // stem can name one; any other lookup leaves the (possibly huge) ledger unlisted.
  const includeChanges = /_changes$/i.test(bare)
  await collectDomainFiles(rootDir, rootDir, relPaths, { ...opts, includeChanges })
  const lower = bare.toLowerCase()
  const strip = (p: string) =>
    p
      .replace(/\.md$/i, '')
      .replace(/(_NN)+$/i, '')
      .toLowerCase()
  const hits = relPaths.filter((rel) => {
    if (excluded.has(join(rootDir, rel))) return false
    if (!/\.md$/i.test(rel) && rel.toLowerCase() !== lower) return false
    const base = rel.split('/').pop() ?? rel
    if (strip(rel) === lower || (!lower.includes('/') && strip(base) === lower)) return true
    // A blueprint package is addressed by its folder: `.../custom/spec_NN.md` is `custom`.
    if (opts?.includeSpecs && /^spec(_NN)?\.md$/i.test(base)) {
      const folder = rel.split('/').slice(-2, -1)[0]
      return (
        folder !== undefined &&
        !['specs', 'bluepriNNts'].includes(folder) &&
        folder.toLowerCase() === lower
      )
    }
    return false
  })
  if (hits.length === 0) return null
  if (hits.length > 1) {
    throw new ModelIdError(
      'DUPLICATE_MODEL_ID',
      bare,
      hits.map((h) => join(rootDir, h)),
    )
  }
  return join(rootDir, hits[0])
}

/**
 * Read a model's `parent_spec` reference ({ url, name }) from disk.
 * Returns null when the model is missing or declares no resolvable parent.
 */
export async function readParentSpecUrl(
  rootDir: string,
  modelId: string,
): Promise<{ url: string; name: string } | null> {
  let filePath: string | null = null
  try {
    filePath = await findKnowledgeFile(rootDir, modelId)
  } catch {
    return null
  }
  if (!filePath) return null
  const content = await readFile(filePath, 'utf-8').catch(() => null)
  if (!content) return null
  const fm = parseFrontmatter(content)
  const url = fm?.parent_spec?.url
  const name = fm?.parent_spec?.name
  return url && name ? { url, name } : null
}

/**
 * Cache options for template/spec resolution: fetched content lands in the OS
 * temp cache unless `cacheDir` names another directory.
 */
export interface ResolveCacheOptions {
  checkFreshness?: boolean
  cacheDir?: string
}

/**
 * Get the iNNfo specification (level-1) for a spec/template URL or a model.
 *
 * @param opts.url     Explicit spec/template URL to resolve from.
 * @param opts.modelId Model id whose `parent_spec.url` seeds resolution.
 *
 * Returns `{ spec: null, specCache: null }` when neither input is provided.
 */
export async function getSpec(
  rootDir: string,
  opts: { url?: string; modelId?: string },
  cacheOpts?: ResolveCacheOptions,
): Promise<{ spec: SpecDocument | null; specCache: SpecCache | null }> {
  let url = opts.url
  let name: string | undefined

  if (!url && opts.modelId) {
    const parent = await readParentSpecUrl(rootDir, opts.modelId)
    if (parent) {
      url = parent.url
      name = parent.name
    }
  }

  if (!url) return { spec: null, specCache: null }
  if (!name) name = deriveNameFromUrl(url)

  try {
    const cache = await resolveParentChainNode(rootDir, url, name, cacheOpts)
    // get_spec always returns the level-1 iNNfo spec from the resolved chain,
    // falling back to the requested document when no level-1 is present.
    const spec = getFormatSpec(cache) ?? cache.specs.get(name) ?? null
    return { spec, specCache: cache }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === 'SpecResolutionError' || err instanceof SpecResolutionError)
    ) {
      throw err
    }
    return { spec: null, specCache: null }
  }
}

/**
 * Resolve a template document directly from a URL — the model's own
 * `parent_spec.url` is the source of truth. No hardcoded names or base URLs.
 */
export async function getBlueprintFromUrl(
  rootDir: string,
  url: string,
  name: string,
  cacheOpts?: ResolveCacheOptions,
): Promise<SpecDocument | null> {
  try {
    const cache = await resolveParentChainNode(rootDir, url, name, cacheOpts)
    // Prefer a level-2/3 template from the walked chain; fall back to
    // whatever was resolved for the requested name itself (e.g. a level-1
    // spec requested directly) — it's already in `cache.specs`, no need to
    // re-read anything from disk.
    return coreGetBlueprint(cache) ?? cache.specs.get(name) ?? null
  } catch (err) {
    // Surface the actionable resolution detail (searched locations) to the
    // caller so validate_model output can include it; other failures keep the
    // null fallback behavior.
    if (
      err instanceof Error &&
      (err.name === 'SpecResolutionError' || err instanceof SpecResolutionError)
    ) {
      throw err
    }
    return null
  }
}

/**
 * Like `getBlueprintFromUrl`, but also returns the full resolved `SpecCache`
 * (parent chain + every `includes` target) and an `IncludeResolver` bound to
 * it — so a caller can pass template composition through to nn-core's
 * `validateKnowledge` / `resolveBlueprintSchema` without re-reading anything.
 */
export async function resolveBlueprintWithCache(
  rootDir: string,
  url: string,
  name: string,
  options?: ResolveCacheOptions,
): Promise<{
  template: SpecDocument | null
  cache: SpecCache | null
  resolveInclude: (ref: { name: string; url: string }) => string | null
  freshness: FreshnessResult | null
}> {
  let cache: ResolvedCache | null = null
  try {
    cache = await resolveParentChainNode(rootDir, url, name, options)
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === 'SpecResolutionError' || err instanceof SpecResolutionError)
    ) {
      throw err
    }
    cache = null
  }
  const template = cache ? (coreGetBlueprint(cache) ?? cache.specs.get(name) ?? null) : null
  const resolveInclude = (ref: { name: string; url: string }): string | null => {
    if (!cache) return null
    const direct = cache.specs.get(ref.name)
    if (direct) return direct.rawContent
    for (const doc of cache.specs.values()) {
      if (doc.name.toLowerCase() === ref.name.toLowerCase()) return doc.rawContent
    }
    return null
  }
  const freshness = cache?.freshness?.get(name) ?? null
  return { template, cache, resolveInclude, freshness }
}

/**
 * Resolve a template from a loaded model, deriving the URL from its
 * `parent_spec.url`. Returns null when the model declares no parent.
 */
export async function getBlueprintFromModel(
  rootDir: string,
  modelId: string,
  cacheOpts?: ResolveCacheOptions,
): Promise<SpecDocument | null> {
  const parent = await readParentSpecUrl(rootDir, modelId)
  if (!parent) return null
  return getBlueprintFromUrl(rootDir, parent.url, parent.name, cacheOpts)
}

export interface BlueprintCatalogVersion {
  blueprint_version: string
  spec_version: string | null
  title: string | null
  url: string
}

/** One entry of `iNNfo/specs/bluepriNNts/catalog.json` (Level 2 catalog). */
export interface BlueprintCatalogEntry {
  name: string
  adopted: string
  tier: 'core' | 'free' | 'paid'
  access: 'public' | 'authenticated'
  when_to_use: string | null
  release_tag: string
  embedded_skills?: string[]
  versions?: BlueprintCatalogVersion[]
}

export interface BlueprintCatalog {
  generator?: string
  blueprints: Record<string, BlueprintCatalogEntry>
  warnings?: string[]
}

/**
 * Load the Level-2 blueprint catalog. Precedence: an explicit parsed catalog,
 * then an explicit path, then the conventional repository paths. Returns null
 * when no catalog is reachable — discovery then degrades to local-only.
 */
async function loadCatalog(
  rootDir: string,
  opts?: { catalog?: BlueprintCatalog; catalogPath?: string },
): Promise<BlueprintCatalog | null> {
  if (opts?.catalog) return opts.catalog
  const envPath = process.env.INNFO_BLUEPRINT_CATALOG
  const candidates = opts?.catalogPath
    ? [opts.catalogPath]
    : [
        ...(envPath ? [envPath] : []),
        join(rootDir, 'iNNfo', 'specs', 'bluepriNNts', 'catalog.json'),
        join(rootDir, 'specs', 'bluepriNNts', 'catalog.json'),
      ]
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(await readFile(candidate, 'utf-8')) as BlueprintCatalog
      if (parsed && parsed.blueprints) return parsed
    } catch {
      // unreadable / absent catalog — try the next candidate
    }
  }
  return null
}

/** Case-insensitive lookup of a catalog entry by blueprint name. */
function catalogEntryFor(
  catalog: BlueprintCatalog | null,
  name: string,
): BlueprintCatalogEntry | undefined {
  if (!catalog) return undefined
  const wanted = name.toLowerCase()
  for (const [key, entry] of Object.entries(catalog.blueprints ?? {})) {
    if (key.toLowerCase() === wanted || entry.name.toLowerCase() === wanted) return entry
  }
  return undefined
}

export interface DiscoveredBlueprint {
  name: string
  version: string
  source: 'workspace' | 'global' | 'catalog' | string
  /** True when the blueprint is present on disk (or embedded as a Core blueprint). */
  installed: boolean
  tier: 'core' | 'free' | 'paid'
  access: 'public' | 'authenticated'
  when_to_use?: string | null
  embedded_skills?: string[]
  filePath?: string
  skillName?: string
}

export async function listBlueprints(
  rootDir: string,
  opts?: {
    globalDir?: string
    skillsDir?: string
    catalog?: BlueprintCatalog
    catalogPath?: string
  },
): Promise<DiscoveredBlueprint[]> {
  const globalDir = opts?.globalDir ?? join(homedir(), '.agents', 'bluepriNNts')
  const skillsDir = opts?.skillsDir ?? join(homedir(), '.agents', 'skills')

  const discovered: DiscoveredBlueprint[] = []
  const seenNames = new Set<string>()

  const scanDir = async (
    dir: string,
    source: 'workspace' | 'global' | 'skill',
    skillName?: string,
  ) => {
    try {
      const files = await readdir(dir, { withFileTypes: true })
      for (const file of files) {
        if (file.isFile() && file.name.endsWith('.md')) {
          const filePath = join(dir, file.name)
          const stem = file.name.replace(/\.md$/i, '')
          if (seenNames.has(stem)) continue
          seenNames.add(stem)

          let version = 'V_0-1-0'
          try {
            const content = await readFile(filePath, 'utf-8')
            const fm = parseFrontmatter(content)
            if (fm?.blueprint_version) version = String(fm.blueprint_version)
            else if (fm?.version) version = String(fm.version)
            else if (fm?.spec_version) version = String(fm.spec_version)
          } catch (err) {
            // swallow deliberately: an unreadable template falls back to the
            // default version — version is advisory metadata.
            console.warn(`[spec] Failed to read frontmatter of ${filePath}: ${err}`)
          }

          discovered.push({
            name: stem,
            version,
            source: source === 'skill' ? `skill:${skillName}` : source,
            installed: true,
            tier: 'free',
            access: 'public',
            filePath,
            ...(skillName ? { skillName } : {}),
          })
        } else if (file.isDirectory()) {
          const skip = [
            'node_modules',
            '.git',
            'dist',
            '.spec-cache',
            'backups',
            'archive',
            'samples',
            'procedures',
            'assets',
            'web',
          ]
          const listed = !skip.includes(file.name.toLowerCase())
          // `procedures` names two different folders: a bluepriNNt package that ships runnable
          // procedures, and the plain `procedures/` folder inside every other package (its
          // procedure documents hold no `spec_NN.md` of their own). Only a folder carrying its
          // own package spec is a package; a plain one stays skipped (#1601).
          const isProceduresFolder =
            !listed &&
            file.name.toLowerCase() === 'procedures' &&
            (await findSpecInPackageDir(join(dir, file.name), file.name)) !== null
          if (listed || isProceduresFolder) {
            const pkgDir = join(dir, file.name)
            const specFile = await findSpecInPackageDir(pkgDir, file.name)
            if (specFile && !seenNames.has(file.name)) {
              seenNames.add(file.name)
              let version = 'V_0-1-0'
              try {
                const content = await readFile(specFile, 'utf-8')
                const fm = parseFrontmatter(content)
                if (fm?.blueprint_version) version = String(fm.blueprint_version)
                else if (fm?.version) version = String(fm.version)
                else if (fm?.spec_version) version = String(fm.spec_version)
              } catch (_) {
                /* unreadable/invalid frontmatter — fall back to the default version */
              }
              discovered.push({
                name: file.name,
                version,
                source: source === 'skill' ? `skill:${skillName}` : source,
                installed: true,
                tier: 'free',
                access: 'public',
                filePath: specFile,
                ...(skillName ? { skillName } : {}),
              })
            }
          }
        }
      }
    } catch (err) {
      // swallow deliberately: a tier directory may legitimately not exist.
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        console.warn(`[spec] Failed to scan template tier dir: ${err}`)
      }
    }
  }

  await scanDir(join(rootDir, 'specs', 'bluepriNNts'), 'workspace')
  await scanDir(join(rootDir, 'specs'), 'workspace')
  await scanDir(globalDir, 'global')

  try {
    const skillEntries = await readdir(skillsDir, { withFileTypes: true })
    for (const entry of skillEntries) {
      if (entry.isDirectory()) {
        await scanDir(join(skillsDir, entry.name, 'bluepriNNts'), 'skill', entry.name)
        await scanDir(join(skillsDir, entry.name), 'skill', entry.name)
      }
    }
  } catch (err) {
    // swallow deliberately: no skills directory installed — skip the skill tier.
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      console.warn(`[spec] Failed to scan skills dir ${skillsDir}: ${err}`)
    }
  }

  // Merge catalog state: enrich every discovered local blueprint with its
  // catalog metadata, then add every catalog blueprint that is not on disk as
  // an installable (installed:false) entry. Core blueprints are embedded in the
  // registry, so they report installed:true even when absent from disk.
  const catalog = await loadCatalog(rootDir, opts)
  if (catalog) {
    const byName = new Map(discovered.map((d) => [d.name.toLowerCase(), d]))
    for (const entry of Object.values(catalog.blueprints ?? {})) {
      const existing = byName.get(entry.name.toLowerCase())
      if (existing) {
        existing.tier = entry.tier
        existing.access = entry.access
        existing.when_to_use = entry.when_to_use ?? null
        if (entry.embedded_skills) existing.embedded_skills = entry.embedded_skills
      } else {
        discovered.push({
          name: entry.name,
          version: entry.adopted,
          source: 'catalog',
          installed: entry.tier === 'core',
          tier: entry.tier,
          access: entry.access,
          when_to_use: entry.when_to_use ?? null,
          ...(entry.embedded_skills ? { embedded_skills: entry.embedded_skills } : {}),
        })
        seenNames.add(entry.name)
      }
    }
  }

  return discovered
}
export interface HydrateBlueprintResult {
  success: boolean
  templateName: string
  targetPath: string
  source: string
  /** The `V_x-y-z` version the domaiNN now carries (package hydrations only). */
  version?: string
  message?: string
}

export class UninstalledBlueprintError extends Error {
  readonly code = 'BLUEPRINT_NOT_INSTALLED'
  constructor(
    readonly blueprint: string,
    readonly installCommand: string,
  ) {
    super(
      `Blueprint "${blueprint}" is not installed. Install it with:\n  ${installCommand}\n` +
        'This tool never downloads or writes a bluepriNNt: the skills-manager is its only installer.',
    )
    this.name = 'UninstalledBlueprintError'
  }
}

/**
 * Hydration refused because it would overwrite something the domaiNN must keep:
 * `NOT_INSTALLED_COPY` — the folder has no lock entry, so it is authored (owned) work;
 * `BLUEPRINT_LOCALLY_MODIFIED` — the hydrated copy differs from its recorded digests;
 * `LOCK_UNREADABLE` — the domaiNN lock cannot be read, so neither can be ruled out;
 * `ANCESTOR_NOT_AVAILABLE` — a meta-spec the bluepriNNt pins is neither in the domaiNN nor in
 * the cogNNitive installation, so the domaiNN could not resolve it.
 */
export class BlueprintHydrationRefusedError extends Error {
  constructor(
    readonly code:
      | 'NOT_INSTALLED_COPY'
      | 'BLUEPRINT_LOCALLY_MODIFIED'
      | 'LOCK_UNREADABLE'
      | 'ANCESTOR_NOT_AVAILABLE',
    readonly blueprint: string,
    readonly path: string,
    message: string,
    readonly changed: string[] = [],
  ) {
    super(message)
    this.name = 'BlueprintHydrationRefusedError'
  }
}

const installCommandFor = (name: string): string =>
  `node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js install --blueprint ${name}`

const lockVersion = (version: string): string =>
  `V_${normalizeVersion(version).replace(/\./g, '-')}`

/** The entry recorded under `name`, matched case-insensitively like the package folders. */
function entryNamed(
  blueprints: Record<string, LockEntry>,
  name: string,
): [string, LockEntry] | null {
  if (blueprints[name]) return [name, blueprints[name]]
  const key = Object.keys(blueprints).find((k) => k.toLowerCase() === name.toLowerCase())
  return key && blueprints[key] ? [key, blueprints[key]] : null
}

/** The stem of a meta-spec file (`iNNfo_V_x-y-z`, `defiNNition_V_x-y-z`), version captured. */
const META_SPEC_STEM_RE = /^(?:iNNfo|defiNNition)_(V_\d+-\d+-\d+)$/

/** The version of a meta-spec file name, or null when the name is not one. */
function metaSpecVersionOf(file: string): string | null {
  const parsed = parseName(file)
  return parsed.kind === 'nn' && !parsed.sidecarOf
    ? (META_SPEC_STEM_RE.exec(parsed.stem)?.[1] ?? null)
    : null
}

/** The meta-spec file a spec's frontmatter points at, or null when its parent is not one. */
function metaSpecParentOf(content: string): string | null {
  const fm = parseFrontmatter(content) as
    (ReturnType<typeof parseFrontmatter> & { parent?: unknown }) | null
  const candidates = [
    fm?.parent_spec?.url,
    fm?.parent_spec?.name ? `${fm.parent_spec.name}_NN.md` : undefined,
    typeof fm?.parent === 'string' ? fm.parent : undefined,
  ]
  for (const candidate of candidates) {
    const file = candidate ? basename(candidate.split(/[?#]/)[0]) : ''
    if (metaSpecVersionOf(file)) return file
  }
  return null
}

/**
 * The meta-spec chain (`iNNfo_V_x` up to `defiNNition`) a hydrated spec pins, as the files the
 * domaiNN does not carry yet under `specs/`, with their text from the cogNNitive installation
 * (the canonical registry). A file the domaiNN already carries is kept, and the walk goes on
 * from it. Domain resolution then reads the chain from `specs/` alone.
 */
function missingAncestorChain(
  rootDir: string,
  specContent: string,
  unitName: string,
): Array<{ file: string; content: string }> {
  const specsDir = join(rootDir, 'specs')
  const missing: Array<{ file: string; content: string }> = []
  const seen = new Set<string>()
  let file = metaSpecParentOf(specContent)
  while (file && !seen.has(file)) {
    seen.add(file)
    const carried = join(specsDir, file)
    let content: string | null
    if (existsSync(carried)) {
      content = readFileSync(carried, 'utf-8')
    } else {
      // The registry lookup is lenient (aliases, latest version): accept only the exact version.
      content = getCanonicalSpecContent(file)
      if (content && parseFrontmatter(content)?.spec_version !== metaSpecVersionOf(file)) {
        content = null
      }
      if (!content) {
        throw new BlueprintHydrationRefusedError(
          'ANCESTOR_NOT_AVAILABLE',
          unitName,
          carried,
          `Cannot hydrate blueprint "${unitName}": it resolves up to ${file}, which this domaiNN ` +
            'does not carry under specs/ and this cogNNitive installation does not ship. ' +
            'Update the cogNNitive installation, or copy the file into specs/.',
        )
      }
      missing.push({ file, content })
    }
    file = metaSpecParentOf(content)
  }
  return missing
}

/**
 * Copies an installed package into the domaiNN's flat folder `specs/bluepriNNts/<name>/` and
 * records it in the domaiNN lock. The meta-spec chain it pins is written under `specs/`. The provenance (tag, commit, distribution URL, source,
 * archive digest) is the global store's lock entry for the same version; the digests are
 * those of the copied tree.
 */
async function hydratePackage(
  rootDir: string,
  pkg: ResolvedBlueprintPackage,
  sourceName: string,
  templateName: string,
): Promise<HydrateBlueprintResult> {
  const versioned = isVersionDirName(basename(pkg.packagePath))
  const unitName = assertSafeName(
    basename(versioned ? dirname(pkg.packagePath) : pkg.packagePath),
    'blueprint name',
  )
  const storeDir = versioned ? dirname(dirname(pkg.packagePath)) : dirname(pkg.packagePath)
  const blueprintsDir = join(rootDir, 'specs', 'bluepriNNts')
  const version = lockVersion(pkg.version)

  const lock = readLock(blueprintsDir)
  if (!lock.ok) {
    throw new BlueprintHydrationRefusedError(
      'LOCK_UNREADABLE',
      unitName,
      join(blueprintsDir, LOCK_FILE),
      `Cannot hydrate blueprint "${unitName}": the domaiNN lock is unreadable (${lock.reason}).`,
    )
  }
  const recorded = entryNamed(lock.blueprints, unitName)
  const lockKey = recorded ? recorded[0] : unitName
  const target = join(blueprintsDir, lockKey)

  // Resolved before anything is written: an unavailable ancestor refuses the whole hydration.
  const ancestors = missingAncestorChain(
    rootDir,
    await readFile(pkg.specFilePath, 'utf-8'),
    unitName,
  )

  if (existsSync(target)) {
    if (!recorded) {
      throw new BlueprintHydrationRefusedError(
        'NOT_INSTALLED_COPY',
        unitName,
        target,
        `Cannot hydrate blueprint "${unitName}": ${target} has no entry in the domaiNN lock, so it ` +
          'is a bluepriNNt this domaiNN owns, and hydrating would overwrite authored work. ' +
          'Fork the installed one under another name, or move the owned copy away first.',
      )
    }
    const entry = recorded[1]
    if (entry.version && normalizeVersion(entry.version) === normalizeVersion(version)) {
      // Same semantic version is NOT the same package: a blueprint can be republished under
      // an unchanged version with a newer console asset (issue #1490). Compare the content it
      // would install against the digests recorded at hydration, so an asset-only republication
      // reaches the domaiNN instead of being reported as "nothing changed".
      const sameContent = samePackageTree(
        pkg.packagePath,
        (rel) => packageCopyFilter(pkg.packagePath)(join(pkg.packagePath, rel)),
        entry.digests,
      )
      if (sameContent) {
        return {
          success: true,
          templateName,
          targetPath: target,
          source: sourceName,
          version,
          message: `Blueprint ${unitName} ${version} is already hydrated at ${target}; nothing changed.`,
        }
      }
      // Content moved but the version did not: only the stale, unmodified copy is replaced.
      // A locally edited copy is drift and still refuses below.
      const drift = localDrift(target, entry.digests, entry.version)
      if (drift) {
        throw new BlueprintHydrationRefusedError(
          'BLUEPRINT_LOCALLY_MODIFIED',
          unitName,
          target,
          `Cannot refresh blueprint "${unitName}" ${version} over ${target}: the installed package ` +
            `changed under the same version, but the domaiNN copy differs from the digests recorded ` +
            `at hydration (${drift.detail}). Hydrating would overwrite those edits; fork the copy ` +
            'under another name to keep them, or restore the files first.',
          drift.differing,
        )
      }
      return copyPackageIntoDomain({
        rootDir,
        pkg,
        ancestors,
        sourceName,
        templateName,
        unitName,
        storeDir,
        blueprintsDir,
        lockKey,
        target,
        version,
      })
    }
    // Hydration only moves a domaiNN forward: an older installed version never replaces
    // the copy the domaiNN carries.
    if (
      entry.version &&
      compareDottedVersions(normalizeVersion(entry.version), normalizeVersion(version)) > 0
    ) {
      return {
        success: true,
        templateName,
        targetPath: target,
        source: sourceName,
        version: entry.version,
        message: `Blueprint ${unitName} ${entry.version} at ${target} is newer than the installed ${version}; nothing changed.`,
      }
    }
    const drift = localDrift(target, entry.digests, entry.version)
    if (drift) {
      throw new BlueprintHydrationRefusedError(
        'BLUEPRINT_LOCALLY_MODIFIED',
        unitName,
        target,
        `Cannot hydrate blueprint "${unitName}" ${version} over ${target}: its files differ from ` +
          `the digests recorded at hydration (${drift.detail}). Hydrating would overwrite those ` +
          'edits; fork the copy under another name to keep them, or restore the files first.',
        drift.differing,
      )
    }
  }

  return copyPackageIntoDomain({
    rootDir,
    pkg,
    ancestors,
    sourceName,
    templateName,
    unitName,
    storeDir,
    blueprintsDir,
    lockKey,
    target,
    version,
  })
}

/** One place that stages, swaps and records a package into a domaiNN (fresh and refresh alike). */
async function copyPackageIntoDomain(args: {
  rootDir: string
  pkg: ResolvedBlueprintPackage
  ancestors: Array<{ file: string; content: string }>
  sourceName: string
  templateName: string
  unitName: string
  storeDir: string
  blueprintsDir: string
  lockKey: string
  target: string
  version: string
}): Promise<HydrateBlueprintResult> {
  const {
    rootDir,
    pkg,
    ancestors,
    sourceName,
    templateName,
    unitName,
    storeDir,
    blueprintsDir,
    lockKey,
    target,
    version,
  } = args

  const suffix = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`
  const staging = join(blueprintsDir, `.${lockKey}.staging-${suffix}`)
  const retired = join(blueprintsDir, `.${lockKey}.retired.staging-${suffix}`)
  await mkdir(blueprintsDir, { recursive: true })
  try {
    await cp(pkg.packagePath, staging, {
      recursive: true,
      filter: packageCopyFilter(pkg.packagePath),
    })
    const replacing = existsSync(target)
    if (replacing) await rename(target, retired)
    try {
      await rename(staging, target)
    } catch (err) {
      if (replacing) await rename(retired, target)
      throw err
    }
  } finally {
    await rm(staging, { recursive: true, force: true })
    await rm(retired, { recursive: true, force: true })
  }

  for (const ancestor of ancestors) {
    const path = join(rootDir, 'specs', ancestor.file)
    // Write-once: a file that appeared since the walk is kept.
    await writeFile(path, ancestor.content, { encoding: 'utf-8', flag: 'wx' }).catch(
      (err: NodeJS.ErrnoException) => {
        if (err.code !== 'EEXIST') throw err
      },
    )
  }

  const installed = entryNamed(readLock(storeDir).blueprints, unitName)?.[1]
  const provenance =
    installed?.version && normalizeVersion(installed.version) === normalizeVersion(version)
      ? installed
      : null
  let distributionUrl = provenance?.distribution_url ?? null
  if (!distributionUrl) {
    try {
      const manifest = JSON.parse(await readFile(join(target, 'blueprint.json'), 'utf-8')) as {
        distribution_url?: unknown
      }
      if (typeof manifest.distribution_url === 'string') distributionUrl = manifest.distribution_url
    } catch {
      // A package without blueprint.json has no distribution URL to record.
    }
  }
  recordProvenance(blueprintsDir, lockKey, {
    version,
    tag: provenance?.tag ?? null,
    commit: provenance?.commit ?? null,
    distribution_url: distributionUrl,
    digests: digestTree(target),
    source: provenance?.source ?? null,
    archive_digest: provenance?.archive_digest ?? null,
  })

  return {
    success: true,
    templateName,
    targetPath: target,
    source: sourceName,
    version,
    message: `Hydrated blueprint package ${unitName} (${version}) from ${sourceName} to ${target}`,
  }
}

/**
 * The names among `names` that the global store does not hold as an installed package, each
 * with the `skills-manager.js install` command that fixes it. Reads only the global store and
 * the skills store, never a domaiNN, so a caller can refuse before it writes anything.
 */
export async function findUninstalledBlueprints(
  names: readonly string[],
  opts?: { globalDir?: string; skillsDir?: string },
): Promise<Array<{ name: string; installCommand: string }>> {
  const globalDir =
    opts?.globalDir ?? process.env.INNFO_GLOBAL_DIR ?? join(homedir(), '.agents', 'bluepriNNts')
  const skillsDir =
    opts?.skillsDir ?? process.env.INNFO_SKILLS_DIR ?? join(homedir(), '.agents', 'skills')
  const missing: Array<{ name: string; installCommand: string }> = []
  for (const name of names) {
    const pkg = await resolveBlueprintPackage(globalDir, name, undefined, {
      globalDir,
      skillsDir,
      workspace: false,
    })
    if (!pkg?.isPackageDir) missing.push({ name, installCommand: installCommandFor(name) })
  }
  return missing
}

export async function hydrateBlueprint(
  rootDir: string,
  templateName: string,
  opts?: {
    targetDir?: string
    globalDir?: string
    skillsDir?: string
    catalog?: BlueprintCatalog
    catalogPath?: string
  },
): Promise<HydrateBlueprintResult> {
  // Both arrive as tool arguments: the name is joined to the target directory and the
  // directory is created, so neither may point outside the domain root.
  assertSafeName(templateName, 'blueprint name')
  if (opts?.targetDir !== undefined) {
    if (!isInsideRoot(rootDir, opts.targetDir))
      throw new UnsafePathError('target_dir', opts.targetDir)
    opts = { ...opts, targetDir: resolve(rootDir, opts.targetDir) }
  }
  const parsed = parseSpecName(templateName)

  const globalBlueprintsDir =
    opts?.globalDir ?? process.env.INNFO_GLOBAL_DIR ?? join(homedir(), '.agents', 'bluepriNNts')
  const skillsDir =
    opts?.skillsDir ?? process.env.INNFO_SKILLS_DIR ?? join(homedir(), '.agents', 'skills')

  // Hydration sources only the INSTALLED package (`workspace: false`): the domaiNN's own
  // copy is never a source, and nothing is ever downloaded.
  const pkg = await resolveBlueprintPackage(rootDir, templateName, undefined, {
    globalDir: globalBlueprintsDir,
    skillsDir,
    workspace: false,
  })
  if (!pkg) {
    const catalog = await loadCatalog(rootDir, opts)
    const name = catalogEntryFor(catalog, parsed.base)?.name ?? templateName.replace(/\.md$/i, '')
    throw new UninstalledBlueprintError(name, installCommandFor(name))
  }

  const sourceName =
    pkg.tier === 'global-cache' ? 'global' : pkg.tier === 'installed-skill' ? 'skill' : pkg.tier

  if (!opts?.targetDir && pkg.isPackageDir) {
    return hydratePackage(rootDir, pkg, sourceName, templateName)
  }

  // A single spec file (a flat global file, or an explicit target_dir) is copied as is,
  // write-once.
  const targetDir = opts?.targetDir ?? join(rootDir, 'specs', 'bluepriNNts')
  await mkdir(targetDir, { recursive: true })
  const fileName = templateName.endsWith('.md') ? templateName : `${templateName}.md`
  const targetPath = join(targetDir, fileName)
  if (existsSync(targetPath)) {
    return {
      success: true,
      templateName,
      targetPath,
      source: sourceName,
      message: `Blueprint ${templateName} already present at ${targetPath} (write-once cache immutability)`,
    }
  }
  await copyFile(pkg.specFilePath, targetPath)
  return {
    success: true,
    templateName,
    targetPath,
    source: sourceName,
    message: `Hydrated blueprint ${templateName} from ${sourceName} to ${targetPath}`,
  }
}

export interface ListBlueprintProceduresOptions {
  model_path?: string
  model_id?: string
  blueprint_name?: string
  version?: string
  url?: string
}

export interface ListBlueprintSkillsOptions {
  model_path?: string
  model_id?: string
  blueprint_name?: string
  version?: string
  url?: string
}

/** A skill shipped inside a bluepriNNt package under `skills/<name>/`. */
export interface EmbeddedBlueprintSkill {
  /** Folder name under skills/ (also the install destination name) */
  name: string
  /** Owning bluepriNNt name */
  source_blueprint: string
  embedded: true
  /** Absolute resolved skill directory */
  path: string
  /** SKILL.md frontmatter `version` */
  version?: string
  /** SKILL.md frontmatter `description` */
  description?: string
}

/**
 * A procedure found in a bluepriNNt package chain. A procedure that loses a name clash with
 * a nearer package is not dropped: it is reported as `shadowed`, naming the winner's package.
 */
export interface ListedTemplateProcedure extends TemplateProcedure {
  status: 'selected' | 'shadowed'
  /** `shadowed` entries: the package (`source_template`) of the entry that wins. */
  shadowed_by?: string
}

interface DiscoveredAssets {
  procedures: ListedTemplateProcedure[]
  skills: Array<TemplateSkill | EmbeddedBlueprintSkill>
}

/** Package name for a spec file: the package folder (above any V_x dir) for spec_NN.md, else the doc name. */
function blueprintOwnerName(templateDir: string, docName: string): string {
  if (docName.toLowerCase() !== 'spec_nn') return docName
  const leaf = basename(templateDir)
  return /^V_/i.test(leaf) ? basename(dirname(templateDir)) : leaf
}

export async function discoverTransitiveAssets(
  rootDir: string,
  opts?: ListBlueprintProceduresOptions,
): Promise<DiscoveredAssets> {
  const specsDir = join(rootDir, 'specs')
  const queue: Array<{
    docName: string
    fm: SpecFrontmatter
    depth: number
    filePath?: string
  }> = []

  let modelId = opts?.model_id
  if (!modelId && opts?.model_path) {
    modelId = opts.model_path
  }

  if (modelId) {
    let filePath: string | null = null
    try {
      filePath =
        (await findKnowledgeFile(rootDir, modelId)) ??
        (isLocalPath(modelId) ? toLocalFilePath(modelId, rootDir) : null)
    } catch {
      filePath = isLocalPath(modelId) ? toLocalFilePath(modelId, rootDir) : null
    }
    if (filePath) {
      const content = await readFile(filePath, 'utf-8').catch(() => null)
      if (content) {
        const fm = parseFrontmatter(content)
        if (fm) {
          queue.push({ docName: basename(filePath, '.md'), fm, depth: 0, filePath })
        }
      }
    }
  }

  if (opts?.blueprint_name) {
    const pkg = await resolveBlueprintPackage(rootDir, opts.blueprint_name, opts.version)
    if (pkg) {
      const content = await readFile(pkg.specFilePath, 'utf-8').catch(() => null)
      if (content) {
        const fm = parseFrontmatter(content)
        if (fm) {
          queue.push({
            docName: basename(pkg.specFilePath, '.md') || opts.blueprint_name || pkg.name,
            fm,
            depth: 0,
            filePath: pkg.specFilePath,
          })
        }
      }
    }
  }

  if (opts?.url) {
    const name = opts.blueprint_name || deriveNameFromUrl(opts.url)
    const content = await fetchSpecContent(name, opts.url, specsDir)
    if (content) {
      const fm = parseFrontmatter(content)
      if (fm) {
        queue.push({ docName: name, fm, depth: 0 })
      }
    }
  }

  if (queue.length === 0) {
    const templates = await listBlueprints(rootDir)
    for (const tmpl of templates) {
      if (!tmpl.filePath) continue // catalog-only entries have no on-disk spec
      const content = await readFile(tmpl.filePath, 'utf-8').catch(() => null)
      if (content) {
        const fm = parseFrontmatter(content)
        if (fm) {
          queue.push({ docName: tmpl.name, fm, depth: 0, filePath: tmpl.filePath })
        }
      }
    }
  }

  // Every procedure found, in discovery order (nearest package first). A definition repeated
  // inside one package (frontmatter entry plus its on-disk document, the same file) is one declaration;
  // a clash between packages is resolved by nn-core `resolveProcedures` after the walk.
  const found: Array<{ proc: TemplateProcedure; def: ProcedureDef }> = []
  const skills: Array<TemplateSkill | EmbeddedBlueprintSkill> = []
  const seenSkillNames = new Set<string>()
  const seenBlueprints = new Set<string>()

  while (queue.length > 0) {
    const item = queue.shift()!
    const key = item.docName.toLowerCase()
    if (seenBlueprints.has(key) || item.depth > 10) continue
    seenBlueprints.add(key)

    const fm = item.fm
    // A spec_NN.md package is named by its folder, not by the file stem.
    const ownerName = item.filePath
      ? blueprintOwnerName(dirname(item.filePath), item.docName)
      : item.docName

    // A declaration is its id plus its document: only the same file seen twice (frontmatter entry
    // and on-disk document) is one declaration. The same id at another path is a second definition.
    const packageDocs = new Set<string>()
    const docKey = (id: string, path: string): string =>
      `${id}\0${path.replaceAll('\\', '/').replace(/^\.\//, '')}`
    const addProcedure = (proc: TemplateProcedure): void => {
      packageDocs.add(docKey(proc.id, proc.path))
      found.push({
        proc,
        def: {
          id: proc.id,
          scope: proc.source_template ?? ownerName,
          doc: proc.path,
          version: null,
          slots: [],
        },
      })
    }

    if (Array.isArray(fm.procedures)) {
      for (const p of fm.procedures) {
        if (
          p &&
          typeof p === 'object' &&
          p.id &&
          !packageDocs.has(docKey(String(p.id), String(p.path ?? '')))
        ) {
          addProcedure({
            id: String(p.id),
            name: String(p.name ?? p.id),
            path: String(p.path ?? ''),
            source_template: p.source_template ? String(p.source_template) : ownerName,
          })
        }
      }
    }

    // Discover procedures from on-disk procedures/ folder if present
    let templateDir: string | null = null
    if (item.filePath) {
      templateDir = dirname(item.filePath)
    } else {
      const pkg = await resolveBlueprintPackage(rootDir, item.docName)
      if (pkg) {
        templateDir = pkg.isPackageDir ? pkg.packagePath : dirname(pkg.specFilePath)
      }
    }

    if (templateDir) {
      const procsDir = join(templateDir, 'procedures')
      try {
        const procEntries = await readdir(procsDir, { withFileTypes: true })
        for (const pe of procEntries) {
          if (pe.isFile() && isProcedureDocument(pe.name)) {
            const procStem = pe.name.replace(/\.md$/i, '')
            const procId = procedureIdOf(pe.name)
            if (!packageDocs.has(docKey(procId, `procedures/${pe.name}`))) {
              let procName = procStem
                .replace(/_NN$/i, '')
                .replace(/_/g, ' ')
                .replace(/\b\w/g, (c) => c.toUpperCase())
              try {
                const procContent = await readFile(join(procsDir, pe.name), 'utf-8')
                const procFm = parseFrontmatter(procContent)
                if (procFm?.title) procName = String(procFm.title)
                else if (procFm?.name) procName = String(procFm.name)
              } catch (_) {
                /* unreadable/invalid frontmatter — fall back to the default name */
              }
              addProcedure({
                id: procId,
                name: procName,
                path: `procedures/${pe.name}`,
                source_template: blueprintOwnerName(templateDir, item.docName),
              })
            }
          }
        }
      } catch (_) {
        /* procedures directory unreadable — skip discovery for this template */
      }

      // Embedded skills: on-disk skills/<name>/SKILL.md is canonical (wins over frontmatter skills:)
      const skillsDir = join(templateDir, 'skills')
      try {
        const skillEntries = await readdir(skillsDir, { withFileTypes: true })
        for (const se of skillEntries) {
          if (!se.isDirectory() || se.name.startsWith('.') || se.name === 'node_modules') continue
          if (seenSkillNames.has(se.name)) continue
          const skillPath = resolve(skillsDir, se.name)
          let skillContent: string
          try {
            skillContent = await readFile(join(skillPath, 'SKILL.md'), 'utf-8')
          } catch (_) {
            continue // no readable SKILL.md — not a skill
          }
          const skillFm = parseFrontmatter(skillContent)
          seenSkillNames.add(se.name)
          skills.push({
            name: se.name,
            source_blueprint: blueprintOwnerName(templateDir, item.docName),
            embedded: true,
            path: skillPath,
            ...(skillFm?.version ? { version: String(skillFm.version) } : {}),
            ...(skillFm?.description ? { description: String(skillFm.description) } : {}),
          })
        }
      } catch (_) {
        /* skills directory unreadable — skip embedded skill discovery for this template */
      }
    }

    if (Array.isArray(fm.skills)) {
      for (const s of fm.skills) {
        if (s && typeof s === 'object' && s.name && !seenSkillNames.has(s.name)) {
          seenSkillNames.add(s.name)
          skills.push({
            name: String(s.name),
            repo: String(s.repo ?? ''),
            path: String(s.path ?? ''),
            source_template: s.source_template ? String(s.source_template) : item.docName,
            ...(s.commit ? { commit: String(s.commit) } : {}),
            ...(s.sha256 ? { sha256: String(s.sha256) } : {}),
            ...(s.license ? { license: String(s.license) } : {}),
          })
        }
      }
    }

    if (item.depth < 10) {
      if (Array.isArray(fm.includes)) {
        for (const inc of fm.includes) {
          if (!inc || !inc.name) continue
          const incKey = inc.name.toLowerCase()
          if (seenBlueprints.has(incKey)) continue

          let incVersion: string | undefined
          if (inc.url) {
            const vMatch =
              inc.url.match(/_V_(\d+[-.]\d+[-.]\d+)/i) ||
              inc.url.match(/\/V_?(\d+[-.]\d+[-.]\d+)\//i)
            if (vMatch) {
              incVersion = vMatch[1]
            } else {
              const parsedFromUrl = parseSpecName(basename(inc.url))
              if (parsedFromUrl.version) incVersion = parsedFromUrl.version
            }
          }

          let incContent: string | null = null
          const pkg = await resolveBlueprintPackage(rootDir, inc.name, incVersion)
          if (pkg) {
            incContent = await readFile(pkg.specFilePath, 'utf-8').catch(() => null)
          }
          if (!incContent) {
            incContent = await fetchSpecContent(inc.name, inc.url, specsDir)
          }

          if (incContent) {
            const incFm = parseFrontmatter(incContent)
            if (incFm) {
              queue.push({
                docName: inc.name,
                fm: incFm,
                depth: item.depth + 1,
                filePath: pkg?.specFilePath,
              })
            }
          }
        }
      }

      if (fm.parent_spec && typeof fm.parent_spec === 'object' && fm.parent_spec.name) {
        const pName = fm.parent_spec.name
        const pKey = pName.toLowerCase()
        if (!seenBlueprints.has(pKey)) {
          let pVersion: string | undefined
          if (fm.parent_spec.url) {
            const vMatch =
              fm.parent_spec.url.match(/_V_(\d+[-.]\d+[-.]\d+)/i) ||
              fm.parent_spec.url.match(/\/V_?(\d+[-.]\d+[-.]\d+)\//i)
            if (vMatch) {
              pVersion = vMatch[1]
            } else {
              const parsedFromUrl = parseSpecName(basename(fm.parent_spec.url))
              if (parsedFromUrl.version) pVersion = parsedFromUrl.version
            }
          }

          let parentContent: string | null = null
          const pkg = await resolveBlueprintPackage(rootDir, pName, pVersion)
          if (pkg) {
            parentContent = await readFile(pkg.specFilePath, 'utf-8').catch(() => null)
          }
          if (!parentContent) {
            parentContent = await fetchSpecContent(pName, fm.parent_spec.url, specsDir)
          }
          if (parentContent) {
            const pFm = parseFrontmatter(parentContent)
            if (pFm) {
              queue.push({
                docName: pName,
                fm: pFm,
                depth: item.depth + 1,
                filePath: pkg?.specFilePath,
              })
            }
          }
        }
      }
    }
  }

  return { procedures: classifyProcedures(found), skills }
}

/**
 * Selected or shadowed for every procedure found, by nn-core `resolveProcedures`: one node per
 * package, the nearest package last. Order and fields of the entries are those of discovery.
 */
function classifyProcedures(
  found: Array<{ proc: TemplateProcedure; def: ProcedureDef }>,
): ListedTemplateProcedure[] {
  const byPackage = new Map<string, ProcedureDef[]>()
  for (const { def } of found) byPackage.set(def.scope, [...(byPackage.get(def.scope) ?? []), def])
  const nodes = [...byPackage.entries()].reverse().map(([id, procedures]) => ({
    id,
    kind: 'blueprint',
    doc: null,
    isolate: false,
    values: {},
    procedures,
  }))
  const winners = new Map(
    resolveProcedures({ floor: null, nodes }).procedures.map((e) => [e.def.id, e.def]),
  )
  return found.map(({ proc, def }) =>
    winners.get(def.id) === def
      ? { ...proc, status: 'selected' }
      : { ...proc, status: 'shadowed', shadowed_by: winners.get(def.id)?.scope },
  )
}

export interface ListBlueprintProceduresScopedOptions extends ListBlueprintProceduresOptions {
  /** A document or scope directory: list the procedures visible from there, selected and shadowed. */
  path: string
}

export async function listBlueprintProcedures(
  rootDir: string,
  opts: ListBlueprintProceduresScopedOptions,
  pkg?: PackageOptions,
): Promise<ScopedProceduresResult>
export async function listBlueprintProcedures(
  rootDir: string,
  opts?: ListBlueprintProceduresOptions,
): Promise<{ procedures: ListedTemplateProcedure[] }>
export async function listBlueprintProcedures(
  rootDir: string,
  opts?: ListBlueprintProceduresOptions & { path?: string },
  pkg?: PackageOptions,
): Promise<ScopedProceduresResult | { procedures: ListedTemplateProcedure[] }> {
  if (opts?.path !== undefined) return listScopedProcedures(rootDir, opts.path, pkg)
  const assets = await discoverTransitiveAssets(rootDir, opts)
  return { procedures: assets.procedures }
}

export async function listBlueprintSkills(
  rootDir: string,
  opts?: ListBlueprintSkillsOptions,
): Promise<{ skills: Array<TemplateSkill | EmbeddedBlueprintSkill> }> {
  const assets = await discoverTransitiveAssets(rootDir, opts)
  return { skills: assets.skills }
}
