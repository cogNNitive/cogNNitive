/**
 * check_workspace tool — one consolidated workspace integrity pass.
 *
 * Implements AD-5: resolve first (never download, never write: blueprint
 * packages belong to the skills-manager), classify second (against the resolved catalog), dedup freshness
 * third. All five `buildWorkspaceIntegrityReport` ports are Node adapters
 * sharing one per-call context so the merged `SpecCache` (first-wins) reaches
 * `collectWorkspaceDiagnostics` and each model's resolution is computed once.
 *
 * See `openspec/changes/2026-09-07-workspace-integrity-check/design.md` AD-1,
 * AD-3, AD-4, AD-5.
 */

import { readFile, readdir } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { existsSync } from 'node:fs'
import { join, relative } from 'node:path'
import {
  buildWorkspaceIntegrityReport,
  summarizeWorkspaceIntegrity,
  parseFrontmatter,
  parseName,
  resolveProvenance,
  provenanceInput,
  SpecResolutionError,
  projectLineage,
  type TemplateCatalog,
  type WorkspaceIntegrityPorts,
  type WorkspaceModelRef,
  type WorkspaceIntegrityReport,
  type TemplateResolutionResult,
  type IntegrityDiagnostic,
  type CatalogSource,
  type LayoutDiagnostic,
  DOMAIN_ANCESTOR_SPECS,
  DOMAIN_MANIFEST_FILE,
  type ProvenanceReport,
  type ReferenceDiagnostic,
} from '@cognnitive/nn-core'
import type { SpecCache } from '@cognnitive/nn-core'
import { checkDomainProvenance } from './provenance-strict.js'
import { fetchPublishedVersion, readWorkspaceProvenance } from './check-workspace-provenance.js'
import { listKnowledge } from './list-read.js'
import {
  buildNodeDomainIndex,
  domainLayoutDiagnostics,
  type NodeDomainIndex,
} from './domain-index.js'
import { readDomainLineage, type DomainLineage } from './domain-lineage.js'
import { deriveNameFromUrl } from './spec.js'
import {
  collectWorkspaceDiagnostics,
  collectEvidenceDiagnostics,
  filterDiagnosticsForModel,
  validateKnowledge,
} from './validate.js'
import {
  resolveParentChainNode,
  resolveBlueprintPackage,
  freshnessVerdict,
} from './resolver-node.js'

/** Canonical Pages URL for the Level-2 template catalog (AD-3, tier 1). */
export const CATALOG_PAGES_URL = 'https://cognnitive.com/innfo/templates/catalog.json'
/** Raw fallback URL for the catalog (AD-3, tier 2). */
export const CATALOG_RAW_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/catalog.json'

const CATALOG_TIMEOUT_MS = 2500
const FRESHNESS_TIMEOUT_MS = 10000

export interface CheckWorkspaceOptions {
  summaryOnly?: boolean
  offline?: boolean
  /** Strict provenance: replay the applied changes and compare serialized bodies. */
  strict?: boolean
  /**
   * Deliberate opt-in: read each recorded unit's own `<origin>/versions.json` so a
   * classification can answer "is there a newer published version?" from the unit's
   * origin instead of the catalog. Default false — a routine pass makes no such call
   * and never contacts a third-party domain. `offline: true` wins over this.
   */
  fetchPublished?: boolean
}

interface CheckContext {
  rootDir: string
  offline: boolean
  /** Whether this call may read a recorded unit's `versions.json` (see the option). */
  fetchPublished: boolean
  /** Per-call notes on what a deliberate version read could NOT determine. */
  degraded: string[]
  models: WorkspaceModelRef[]
  resolutions: Map<string, TemplateResolutionResult>
  /** Merged across every model's `resolveParentChainNode`, first-wins. */
  mergedCache: SpecCache
  /** Workspace-relative forward-slashed model path → absolute file path. */
  absByPath: Map<string, string>
  /**
   * The domain index of this call, built once after every model's bluepriNNt was
   * resolved and shared by the workspace pass, each model's validation, provenance
   * and layout. Discovery builds its own before resolution: an installed
   * bluepriNNt package declares storage that changes the ids. Never outlives the call.
   */
  index?: Promise<NodeDomainIndex>
  /**
   * The domain's lineage snapshot and change log of this call, read once after self-heal
   * and shared by the workspace pass, evidence, provenance (fold and strict) and the
   * artifact projection. Never outlives the call.
   */
  lineage?: DomainLineage
  /**
   * The unfiltered workspace diagnostics of this call, kept so the report can answer a
   * domain-level question (which documents still cite a moved source) from the same
   * single pass. Never outlives the call.
   */
  workspaceDiagnostics?: ReferenceDiagnostic[]
}

/** The call's post-self-heal domain index, built on first use. */
function domainIndexOf(ctx: CheckContext): Promise<NodeDomainIndex> {
  return (ctx.index ??= buildNodeDomainIndex(ctx.rootDir))
}

/** The call's lineage snapshot and change log, read on first use. */
function domainLineageOf(ctx: CheckContext): DomainLineage {
  return (ctx.lineage ??= readDomainLineage(ctx.rootDir))
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function newSpecCache(): SpecCache {
  return { specs: new Map(), chain: [] }
}

/** Merge `incoming` into `target`, first-wins per spec name. */
function mergeCache(target: SpecCache, incoming: SpecCache): void {
  for (const [name, doc] of incoming.specs) {
    if (!target.specs.has(name)) target.specs.set(name, doc)
  }
  for (const c of incoming.chain) {
    if (!target.chain.includes(c)) target.chain.push(c)
  }
}

async function fetchJson(url: string, timeoutMs: number): Promise<unknown | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await fetch(url, { signal: controller.signal })
    if (!resp.ok) return null
    return (await resp.json()) as unknown
  } catch (err) {
    /* v8 ignore start */
    // swallow deliberately: an unreachable catalog degrades to null (offline).
    console.warn(`[check-workspace] Catalog fetch failed: ${err}`)
    return null
  } finally {
    clearTimeout(timer)
    /* v8 ignore stop */
  }
}

function parseCatalog(json: unknown): TemplateCatalog | null {
  if (!json || typeof json !== 'object') return null
  const cat = json as TemplateCatalog
  if (!cat.blueprints || typeof cat.blueprints !== 'object') return null
  return cat
}

/**
 * AD-3 catalog resolution: remote-first (Pages, then raw), then in-repo
 * (`<rootDir>/specs/bluepriNNts/catalog.json`, else the monorepo copy), then
 * offline. `offline: true` skips tiers 1–2 entirely.
 */
export async function resolveCatalog(
  rootDir: string,
  offline: boolean,
): Promise<{ catalog: TemplateCatalog | null; source: CatalogSource }> {
  if (!offline) {
    const remote = await fetchJson(CATALOG_PAGES_URL, CATALOG_TIMEOUT_MS)
    const parsedRemote = parseCatalog(remote)
    if (parsedRemote) return { catalog: parsedRemote, source: 'remote' }
    const raw = await fetchJson(CATALOG_RAW_URL, CATALOG_TIMEOUT_MS)
    const parsedRaw = parseCatalog(raw)
    if (parsedRaw) return { catalog: parsedRaw, source: 'remote' }
  }

  const localCandidates = [
    join(rootDir, 'specs', 'bluepriNNts', 'catalog.json'),
    join(rootDir, 'specs', 'templates', 'catalog.json'),
    join(rootDir, 'iNNfo', 'specs', 'bluepriNNts', 'catalog.json'),
    join(rootDir, 'iNNfo', 'specs', 'templates', 'catalog.json'),
  ]
  for (const path of localCandidates) {
    try {
      if (existsSync(path)) {
        const parsed = parseCatalog(JSON.parse(readFileSync(path, 'utf-8')))
        if (parsed) return { catalog: parsed, source: 'in-repo' }
      }
    } catch (err) {
      /* v8 ignore start */
      // log + continue: an unreadable local catalog — try the next candidate.
      console.warn(`[check-workspace] Failed to read local catalog ${path}: ${err}`)
      /* v8 ignore stop */
    }
  }
  return { catalog: null, source: 'offline' }
}

/**
 * Read-only resolve for one model's parent template. Reads through
 * `resolveParentChainNode({ checkFreshness: false })`:
 * a 4-tier local hit is `resolved` and a `SpecResolutionError` is
 * `unresolved` — never throws out of the port. Merges the returned
 * `SpecCache` into the shared context.
 *
 * Nothing is downloaded and nothing is written: a template that is not installed
 * locally stays unresolved, and the fix is the skills-manager install command.
 */
async function resolveBlueprintForKnowledge(
  ctx: CheckContext,
  model: WorkspaceModelRef,
): Promise<TemplateResolutionResult> {
  const { rootDir } = ctx
  if (!model.parentUrl || !model.parentName) {
    return { outcome: 'not-checked', detail: 'No parent_spec.url to resolve' }
  }
  const existingPkg = await resolveBlueprintPackage(rootDir, model.parentName).catch(() => null)
  try {
    const cache = await resolveParentChainNode(rootDir, model.parentUrl, model.parentName, {
      checkFreshness: false,
    })
    mergeCache(ctx.mergedCache, cache)
    const depth0 = cache.specs.get(model.parentName)
    const localContent = depth0?.rawContent
    // A chain filled from a remote URL is not an install, and no longer counts as
    // one: report what the package store actually holds.
    const outcome = existingPkg ? 'resolved' : 'unresolved'
    return {
      outcome,
      tier: existingPkg?.tier,
      ...(localContent !== undefined ? { localContent } : {}),
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === 'SpecResolutionError' || err instanceof SpecResolutionError)
    ) {
      return { outcome: 'unresolved', detail: err.message }
    }
    return { outcome: 'unresolved', detail: errorMessage(err) }
  }
}

export function toIntegrityDiagnostics(
  diags: Array<{
    path: string
    message: string
    severity: 'error' | 'warning' | 'info'
    code?: string
  }>,
): IntegrityDiagnostic[] {
  // The workspace report has no `info` bucket: non-blocking notices surface
  // as warnings, keeping path/message/code intact.
  return diags.map((d) => ({
    path: d.path,
    message: d.message,
    severity: d.severity === 'info' ? 'warning' : d.severity,
    ...(d.code ? { code: d.code } : {}),
  }))
}

async function discoverModels(ctx: CheckContext): Promise<WorkspaceModelRef[]> {
  const infos = await listKnowledge(ctx.rootDir)
  const refs: WorkspaceModelRef[] = []
  for (const info of infos) {
    try {
      const content = await readFile(info.path, 'utf-8')
      const fm = parseFrontmatter(content)
      if (!fm || fm.level !== 3) continue
      const parent = fm.parent_spec as { name?: string; url?: string } | undefined
      const parentUrl = parent?.url ?? (fm.spec_url as string | undefined) ?? null
      const parentName = parent?.name ?? (parentUrl ? deriveNameFromUrl(parentUrl) : null)
      const rel = relative(ctx.rootDir, info.path).replace(/\\/g, '/')
      ctx.absByPath.set(rel, info.path)
      refs.push({
        path: rel,
        id: info.id,
        parentUrl: parentUrl ?? null,
        parentName: parentName ?? null,
      })
    } catch (err) {
      /* v8 ignore start */
      // log + continue: an unreadable model file is skipped.
      console.warn(`[check-workspace] Failed to inspect model ${info.path}: ${err}`)
      /* v8 ignore stop */
    }
  }
  ctx.models = refs
  return refs
}

async function validateAll(
  ctx: CheckContext,
  models: WorkspaceModelRef[],
): Promise<Map<string, { errors: IntegrityDiagnostic[]; warnings: IntegrityDiagnostic[] }>> {
  // AD-5 step 2: self-heal every model's template first so the merged cache
  // (and the one recursiveParse below) sees each model's template.
  for (const model of models) {
    if (!ctx.resolutions.has(model.path)) {
      ctx.resolutions.set(model.path, await resolveBlueprintForKnowledge(ctx, model))
    }
  }

  // AD-5 step 3: ONE workspace parse over the merged cache.
  const index = await domainIndexOf(ctx)
  const workspaceDiags = await collectWorkspaceDiagnostics(ctx.rootDir, ctx.mergedCache, {
    index,
    lineage: domainLineageOf(ctx),
  })
  ctx.workspaceDiagnostics = workspaceDiags

  const out = new Map<string, { errors: IntegrityDiagnostic[]; warnings: IntegrityDiagnostic[] }>()
  for (const model of models) {
    const abs = ctx.absByPath.get(model.path)
    const filtered = abs
      ? filterDiagnosticsForModel(workspaceDiags, ctx.rootDir, abs)
      : workspaceDiags

    // AD-5 step 4: per-model validation (workspace=false → single-file pass)
    // plus the filtered cross-model diagnostics.
    let fileErrors: IntegrityDiagnostic[] = []
    let fileWarnings: IntegrityDiagnostic[] = []
    if (model.id) {
      try {
        const result = await validateKnowledge(ctx.rootDir, model.id, undefined, undefined, false, {
          checkFreshness: false,
          index,
        })
        fileErrors = toIntegrityDiagnostics(result.errors)
        fileWarnings = toIntegrityDiagnostics(result.warnings)
      } catch (err) {
        /* v8 ignore start */
        // swallow deliberately: validateKnowledge never rejects by contract, but
        // never let it fail the pass.
        console.warn(`[check-workspace] validateKnowledge threw for ${model.id}: ${err}`)
        /* v8 ignore stop */
      }
    }

    const errors = [...filtered.filter((d) => d.severity === 'error'), ...fileErrors]
    const warnings = [...filtered.filter((d) => d.severity === 'warning'), ...fileWarnings]
    out.set(model.path, { errors, warnings })
  }
  return out
}

/**
 * AD-5 step 6 freshness port: per distinct URL, one byte-hash comparison via
 * `freshnessVerdict`. The builder dedups by URL and caps concurrency.
 */
function makeCheckFreshness(): NonNullable<WorkspaceIntegrityPorts['checkFreshness']> {
  return async (templateUrl, localContent) =>
    freshnessVerdict(templateUrl, localContent, FRESHNESS_TIMEOUT_MS)
}

export function buildCheckWorkspacePorts(
  ctx: CheckContext,
  channels: Array<{ name: string; distribution_url: string; third_party?: boolean }> = [],
): WorkspaceIntegrityPorts {
  // The workspace lock is read once per call and shared by every model, instead of once
  // per model: the same file answers all of them.
  const locks = readWorkspaceProvenance(ctx.rootDir).catch(() => [])
  return {
    discoverModels: () => discoverModels(ctx),
    validateAll: (models) => validateAll(ctx, models),
    fetchCatalog: () => resolveCatalog(ctx.rootDir, ctx.offline),
    resolveBlueprint: (model) => {
      const cached = ctx.resolutions.get(model.path)
      return cached ? Promise.resolve(cached) : resolveBlueprintForKnowledge(ctx, model)
    },
    checkFreshness: makeCheckFreshness(),
    // The ONE precedence rule, shared with the preflight CLI. `published` is the settled
    // contract's opt-in: a routine pass leaves it null, so a record classifies exactly as
    // the catalog does. Only `fetchPublished` (and not `offline`) reads the unit's own
    // versions.json, and a failure degrades to a named note instead of failing the pass.
    readProvenance: async (model) => {
      const link = resolveProvenance({ parentUrl: model.parentUrl, locks: await locks, channels })
      if (!ctx.fetchPublished || !link.record?.distribution_url) return provenanceInput(link)
      const read = await fetchPublishedVersion(link.record.distribution_url)
      if ('reason' in read) {
        ctx.degraded.push(`Published version not checked: ${read.reason}`)
        return provenanceInput(link)
      }
      return provenanceInput(link, read.published)
    },
  }
}

/**
 * Provenance plus the projection's own diagnostics: a non-regenerable artifact
 * with no `produce_artifact` change is `ARTIFACT_WITHOUT_RECORD` (a warning in
 * both modes; it is not a body drift).
 */
async function provenanceWithArtifacts(
  rootDir: string,
  strict: boolean,
  index: NodeDomainIndex,
  lineage: DomainLineage,
): Promise<ProvenanceReport> {
  const provenance = await checkDomainProvenance(rootDir, { strict, index, lineage })
  const projection = projectLineage(lineage.files, lineage.log, { parses: lineage.parses })
  const artifactDiagnostics = projection.diagnostics
    .filter((diagnostic) => diagnostic.code === 'ARTIFACT_WITHOUT_RECORD')
    .map((diagnostic) => ({
      code: diagnostic.code as ProvenanceReport['diagnostics'][number]['code'],
      severity: 'warning' as const,
      message: `${diagnostic.code}: ${diagnostic.message}`,
      unit: diagnostic.path,
    }))
  if (artifactDiagnostics.length === 0) return provenance
  return { ...provenance, diagnostics: [...provenance.diagnostics, ...artifactDiagnostics] }
}

/**
 * One recorded source move, and every document whose citations still name the
 * previous path (move-source-relink): those citations resolve at the new path, and
 * this is the list of documents that still need editing.
 */
export interface SourceMoveReport {
  /** The previous path, exactly as the applied change recorded it. */
  from: string
  /** Where the recorded chain resolves it now. */
  to: string
  /** Citing documents that still carry the previous path. */
  documents: Array<{ path: string; unit?: string }>
}

/**
 * Builds the `sourceMoves` section from the workspace pass this call already ran:
 * every `KU_SOURCE_MOVED` diagnostic names one citation still spelling an old path.
 * A move nothing cites any more is not reported, and a domain with no recorded move
 * reports nothing at all.
 */
function sourceMovesReport(ctx: CheckContext): SourceMoveReport[] {
  const log = domainLineageOf(ctx).log
  if (log.sourceMoves.length === 0) return []
  const citing = new Map<string, Array<{ path: string; unit?: string }>>()
  for (const diagnostic of ctx.workspaceDiagnostics ?? []) {
    if (diagnostic.code !== 'KU_SOURCE_MOVED') continue
    const movedFrom = diagnostic.meta?.movedFrom
    if (typeof movedFrom !== 'string') continue
    const hash = diagnostic.path.indexOf('#')
    const entry =
      hash === -1
        ? { path: diagnostic.path }
        : { path: diagnostic.path.slice(0, hash), unit: diagnostic.path.slice(hash + 1) }
    const bucket = citing.get(movedFrom)
    if (bucket) bucket.push(entry)
    else citing.set(movedFrom, [entry])
  }
  const report: SourceMoveReport[] = []
  for (const move of log.sourceMoves) {
    const documents = citing.get(move.from) ?? []
    if (documents.length === 0) continue
    report.push({ from: move.from, to: log.resolveSourceMove(move.from) ?? move.to, documents })
  }
  return report
}

/**
 * Run the workspace integrity check. Returns the builder's consolidated
 * report. With `summaryOnly`, `models` carries only rows with validation
 * errors or `upgrade-available` (capped at 25) and `layout.diagnostics` is capped
 * at 25 too; `truncated: true` says either cap was hit and `layoutTruncated: true`
 * that the layout list was; `aggregate` always reflects the full set.
 */
/**
 * The ancestor specs (defiNNition, iNNfo) a domaiNN keeps flat in its own `specs/`, which core
 * guarantees (S3). A missing one is a warning, not an error: resolution still falls back to the
 * canonical registry for the exact versions it knows, so the domain keeps working; what it loses
 * is the guarantee that it works offline for any version.
 */
async function ancestorDiagnostics(rootDir: string): Promise<LayoutDiagnostic[]> {
  if (!existsSync(join(rootDir, DOMAIN_MANIFEST_FILE))) return []
  const present = await readdir(join(rootDir, 'specs')).catch(() => [] as string[])
  return DOMAIN_ANCESTOR_SPECS.filter(
    (ancestor) =>
      !present.some((file) => {
        const parsed = parseName(file)
        return (
          parsed.kind === 'nn' &&
          new RegExp(`^${ancestor.name}_V_\\d+-\\d+-\\d+$`, 'i').test(parsed.stem)
        )
      }),
  ).map((ancestor) => ({
    code: 'ANCESTOR_SPEC_MISSING' as const,
    severity: 'warning' as const,
    message: `ANCESTOR_SPEC_MISSING: specs/ - no ${ancestor.name} ancestor spec; restore ${ancestor.file} under specs/ (init_domain writes it)`,
    paths: ['specs'],
    meta: { ancestor: ancestor.name, file: ancestor.file },
  }))
}

export async function checkWorkspace(
  rootDir: string,
  options: CheckWorkspaceOptions = {},
): Promise<
  WorkspaceIntegrityReport & {
    truncated?: boolean
    layoutTruncated?: boolean
    /**
     * Provenance report: fold mode by default, strict replay with
     * `{strict: true}` (the unit drift is then the replay comparison).
     * Carries the `EVIDENCE_UNKNOWN` diagnostics the flat list used to hold.
     */
    provenance: ProvenanceReport
    /**
     * Placement, identity and version-uniformity findings (design A12). `ok` is
     * false when any diagnostic is an error; domain-level facts live here and
     * never in a model's `errors`.
     */
    layout: { ok: boolean; diagnostics: LayoutDiagnostic[] }
    /**
     * Recorded source moves (`move_source`) whose previous path is still spelled by
     * some document's citation: the register resolves them, and this names the
     * documents that need updating.
     */
    sourceMoves: SourceMoveReport[]
  }
> {
  const ctx: CheckContext = {
    rootDir,
    offline: options.offline ?? false,
    // Offline wins: a deliberate version read is still network, and `offline: true` has
    // always meant "no network at all".
    fetchPublished: (options.fetchPublished ?? false) && !(options.offline ?? false),
    degraded: [],
    models: [],
    resolutions: new Map(),
    mergedCache: newSpecCache(),
    absByPath: new Map(),
  }
  const base = await buildWorkspaceIntegrityReport(buildCheckWorkspacePorts(ctx))
  const index = await domainIndexOf(ctx)
  const provenance = await provenanceWithArtifacts(
    rootDir,
    options.strict === true,
    index,
    domainLineageOf(ctx),
  )
  const layoutDiagnostics = [
    ...(await domainLayoutDiagnostics(rootDir, { index })).diagnostics,
    ...(await ancestorDiagnostics(rootDir)),
  ]
  const report = {
    ...base,
    // A deliberate version read that could not answer is reported, never swallowed: the
    // unit kept its catalog answer and this names why.
    degraded: [...base.degraded, ...ctx.degraded],
    provenance,
    layout: {
      ok: layoutDiagnostics.every((d) => d.severity !== 'error'),
      diagnostics: layoutDiagnostics,
    },
    sourceMoves: sourceMovesReport(ctx),
  }

  if (!options.summaryOnly) return report

  const included = report.models.filter(
    (m) => m.errors.length > 0 || m.versionStatus === 'upgrade-available',
  )
  const modelsCut = included.length > 25
  const layoutCut = report.layout.diagnostics.length > 25
  return {
    ...report,
    models: modelsCut ? included.slice(0, 25) : included,
    layout: {
      ok: report.layout.ok,
      diagnostics: layoutCut ? report.layout.diagnostics.slice(0, 25) : report.layout.diagnostics,
    },
    aggregate: summarizeWorkspaceIntegrity(report.models),
    ...(modelsCut || layoutCut ? { truncated: true } : {}),
    ...(layoutCut ? { layoutTruncated: true } : {}),
  }
}

export const checkDomain = checkWorkspace
