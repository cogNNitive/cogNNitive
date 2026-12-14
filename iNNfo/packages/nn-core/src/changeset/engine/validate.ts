import { readFile, readdir, stat } from 'node:fs/promises'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { basename, dirname, join, relative } from 'node:path'
import { isInsideRoot } from './path-guard.js'
import { FetchRefusedError, fetchText } from './safe-fetch.js'

/** How long `validate_knowledge_url` waits for the model URL. */
const URL_FETCH_TIMEOUT_MS = 15_000
import {
  parseKnowledge,
  validateDocument,
  validateBlueprintAgainstMetaschema,
  resolveBlueprintSchema,
  SpecResolutionError,
  BlueprintNotHydratedError,
  AncestorSpecNotCarriedError,
  parseFrontmatter,
  recursiveParse,
  buildWorkspaceIndex,
  validateWorkspaceReferences,
  validateWorkspaceSources,
  createFsSourceResolver,
  loadChangeLog,
  checkProvenance,
  diagnosticModelIdForChange,
  partitionAcceptedDiagnostics,
  type AttributedDiagnostic,
  evidenceCitationSites,
  unitOf,
  slugify,
  isNNName,
  isSidecarName,
  levenshteinDistance,
  loadBaseline,
  fingerprint,
  diffNewOnly,
  normalizeBaselinePath,
  CONCEPT_EXTENSION,
  findCanonicalBlueprint,
  CANONICAL_BLUEPRINTS,
  checkRemovedMarkerConstructs,
  fileLocalDiagnostics,
  readSynchronizations,
  findRetiredModelFields,
  SYNC_DIR,
} from '../../index.js'
import type {
  MirrorLookup,
  SpecDocument,
  ValidationError,
  ConceptDriftDiagnostic,
  ParsedKnowledge,
  SubmodelResolver,
  SourceResolver,
  SpecCache,
  BlueprintSchemaResolver,
  DirectoryHandleLike,
  FileHandleLike,
  ReferenceDiagnostic,
  ValidationBaseline,
  BaselineEntry,
  BaselineDiff,
  LayoutDiagnostic,
  ModelId,
} from '../../index.js'
import {
  buildNodeDomainIndex,
  domainLayoutDiagnostics,
  loadDeclarations,
  type NodeDomainIndex,
} from './domain-index.js'
import { readDomainLineage, type DomainLineage } from './domain-lineage.js'
import {
  resolveBlueprintWithCache,
  findKnowledgeFile,
  deriveNameFromUrl,
  getSpec,
  ModelIdError,
} from './spec.js'
import { buildIncludeContentMap } from './resolver-node.js'
import type { FreshnessResult } from './resolver-node.js'
import { loadKnowledge } from './knowledge-io.js'
import { collectProvenanceModels } from './provenance-models.js'

export const DEFAULT_WORKSPACE_IGNORE: Set<string> = new Set([
  'node_modules',
  '.git',
  'dist',
  '.spec-cache',
  'specs',
  'backups',
  'archive',
])

export const DEFAULT_WORKSPACE_IGNORE_WITH_SPECS: Set<string> = new Set([
  'node_modules',
  '.git',
  'dist',
  '.spec-cache',
  'backups',
  'archive',
])

function syncFindSubmodel(
  rootDir: string,
  cleanPath: string,
  referringDir?: string,
  opts?: { includeSpecs?: boolean },
): string | null {
  const directCandidates = [
    join(rootDir, cleanPath),
    referringDir ? join(referringDir, cleanPath) : null,
    join(rootDir, 'kNNowledge', cleanPath),
  ].filter(Boolean) as string[]

  for (const p of directCandidates) {
    if (existsSync(p)) return p
    if (existsSync(`${p}.md`)) return `${p}.md`
    if (existsSync(`${p}_NN.md`)) return `${p}_NN.md`
  }

  const baseName = basename(cleanPath, '.md').replace(/_NN$/i, '')
  const candidateNames = new Set([
    `${baseName}_NN.md`.toLowerCase(),
    `${baseName}.md`.toLowerCase(),
    baseName.toLowerCase(),
    cleanPath.toLowerCase(),
    `${cleanPath}.md`.toLowerCase(),
    `${cleanPath}_NN.md`.toLowerCase(),
  ])

  function searchDirSync(dir: string, depth = 0): string | null {
    if (depth > 8) return null
    try {
      const entries = readdirSync(dir, { withFileTypes: true })
      const subdirs: string[] = []
      for (const entry of entries) {
        const lower = entry.name.toLowerCase()
        if (entry.isFile() && candidateNames.has(lower)) {
          return join(dir, entry.name)
        }
        if (entry.isDirectory()) {
          const skip = opts?.includeSpecs
            ? DEFAULT_WORKSPACE_IGNORE_WITH_SPECS
            : DEFAULT_WORKSPACE_IGNORE
          if (!skip.has(lower)) {
            subdirs.push(join(dir, entry.name))
          }
        }
      }
      for (const subdir of subdirs) {
        const found = searchDirSync(subdir, depth + 1)
        if (found) return found
      }
    } catch (err) {
      /* v8 ignore start */
      // swallow deliberately: a search dir may legitimately not exist.
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        console.warn(`[validate] Failed to scan dir ${dir}: ${err}`)
      }
      return null
      /* v8 ignore stop */
    }
    return null
  }

  return searchDirSync(rootDir)
}

/**
 * Builds a SYNCHRONOUS `BlueprintSchemaResolver` (nn-core's C1 callback
 * type, `recursiveParser/types.ts`) reading from an already-resolved
 * `SpecCache` (produced by `resolveBlueprintWithCache`). Every template named
 * by a node's `parent_spec.name` — plus everything on its `includes` chain —
 * is already present in `cache.specs`, so no I/O happens at call time.
 *
 * Not wired into `validateKnowledge` in this slice (C1/PR3): the workspace-mode
 * entry point that calls `recursiveParse` with this resolver is a later
 * slice (PR5a). `validateKnowledge`'s single-file behavior is unchanged here.
 */
export function buildBlueprintSchemaResolverFromCache(
  cache: SpecCache | null,
): BlueprintSchemaResolver {
  return ({ frontmatter }) => {
    if (!cache) return null
    const name = (frontmatter as { parent_spec?: { name?: string } } | undefined)?.parent_spec?.name
    if (!name) return null
    const doc =
      cache.specs.get(name) ??
      [...cache.specs.values()].find((d) => d.name.toLowerCase() === name.toLowerCase())
    if (!doc) return null
    const resolveInclude = (ref: { name: string; url: string }): string | null => {
      const direct = cache.specs.get(ref.name)
      if (direct) return direct.rawContent
      for (const d of cache.specs.values()) {
        if (d.name.toLowerCase() === ref.name.toLowerCase()) return d.rawContent
      }
      return null
    }
    try {
      return resolveBlueprintSchema(doc.rawContent, resolveInclude).schema
    } catch (err) {
      /* v8 ignore start */
      // swallow deliberately: an unresolvable schema degrades to null (no
      // schema), never aborts validation — AD-04 contract.
      console.warn(`[validate] Schema resolution degraded for ${doc.name}: ${err}`)
      return null
      /* v8 ignore stop */
    }
  }
}

/* ── Node-backed DirectoryHandleLike (workspace mode) ──────────── */

/**
 * Minimal `FileHandleLike` reading a single real file lazily (only when
 * `getFile().text()` is actually awaited), backed by `node:fs/promises`.
 */
function createNodeFileHandle(filePath: string, name: string): FileHandleLike {
  return {
    kind: 'file',
    name,
    async getFile() {
      const text = await readFile(filePath, 'utf-8')
      return { text: async () => text }
    },
  }
}

/**
 * Minimal `DirectoryHandleLike` backed by `node:fs/promises`, so
 * `recursiveParse` can walk `rootDir` directly (no `KnowledgeDriver`
 * implementation needed — `recursiveParse` falls back to plain
 * `DirectoryHandleLike` traversal whenever no driver is supplied).
 */
export function createNodeDirectoryHandle(
  dirPath: string,
  ignore?: Set<string>,
): DirectoryHandleLike {
  return {
    kind: 'directory',
    name: basename(dirPath) || dirPath,
    async *entries() {
      let dirents
      try {
        dirents = await readdir(dirPath, { withFileTypes: true })
      } catch (err) {
        /* v8 ignore start */
        // swallow deliberately: a workspace dir may legitimately not exist or
        // be unreadable; the directory then contributes no entries.
        console.warn(`[validate] Failed to readdir ${dirPath}: ${err}`)
        return
        /* v8 ignore stop */
      }
      for (const dirent of dirents) {
        if (ignore && ignore.has(dirent.name)) continue
        if (dirent.isDirectory()) {
          yield [dirent.name, createNodeDirectoryHandle(join(dirPath, dirent.name), ignore)] as [
            string,
            DirectoryHandleLike,
          ]
        } else if (dirent.isFile()) {
          yield [dirent.name, createNodeFileHandle(join(dirPath, dirent.name), dirent.name)] as [
            string,
            FileHandleLike,
          ]
        }
      }
    },
    async getFileHandle(name: string) {
      const filePath = join(dirPath, name)
      try {
        const stats = await stat(filePath)
        if (!stats.isFile()) throw new Error('not a file')
      } catch {
        throw Object.assign(new Error(`file not found: ${name}`), { code: 'ENOENT' })
      }
      return createNodeFileHandle(filePath, name)
    },
    async getDirectoryHandle(name: string) {
      if (ignore && ignore.has(name)) {
        throw Object.assign(new Error(`directory ignored: ${name}`), { code: 'ENOENT' })
      }
      const subPath = join(dirPath, name)
      try {
        const stats = await stat(subPath)
        if (!stats.isDirectory()) throw new Error('not a directory')
      } catch {
        throw Object.assign(new Error(`directory not found: ${name}`), { code: 'ENOENT' })
      }
      return createNodeDirectoryHandle(subPath, ignore)
    },
  }
}

/**
 * `EVIDENCE_UNKNOWN`: one warning per APPLIED change whose evidence is absent or
 * the literal `unknown` (change-provenance: `unknown` evidence is a warning).
 * `decision` is a legitimate evidence and never warns. The diagnostic is filed
 * against the model document the change targets, so per-model views carry it.
 */
export function collectEvidenceDiagnostics(
  rootDir: string,
  lineage: DomainLineage = readDomainLineage(rootDir),
): ReferenceDiagnostic[] {
  const { files, log } = lineage
  const knowledgePaths = files
    .filter((file) => {
      const name = file.path.split('/').pop() ?? ''
      return isNNName(name) && !isSidecarName(name) && /(^|\/)kNNowledge\//i.test(file.path)
    })
    .map((file) => file.path)

  const rawItems: Array<{ modelId: string; diag: ReferenceDiagnostic }> = []
  for (const change of log.all) {
    if (!change.applied) continue
    const evidence = (change.evidence ?? '').trim()
    if (evidence !== '' && evidence.toLowerCase() !== 'unknown') continue
    const unit = unitOf(change)
    const at = unit.indexOf('@')
    const modelSlug = slugify(at === -1 ? unit : unit.slice(0, at))
    const modelPath =
      knowledgePaths.find((path) => {
        const name = (path.split('/').pop() ?? '').toLowerCase()
        return name.startsWith(`${modelSlug}_`) || name === `${modelSlug}_nn.md`
      }) ?? change.changeset
    rawItems.push({
      modelId: diagnosticModelIdForChange(change, log),
      diag: {
        path: modelPath,
        code: 'EVIDENCE_UNKNOWN',
        severity: 'warning',
        message:
          `[EVIDENCE_UNKNOWN] change "${change.id}" (author "${change.author ?? 'unknown'}") targeting ` +
          `"${unit}" has ${evidence === '' ? 'no evidence' : 'unknown evidence'}; ` +
          `record the change's evidence`,
      },
    })
  }
  if (log.acceptedWarnings.length === 0 || rawItems.length === 0) {
    return rawItems.map((x) => x.diag)
  }
  // Reuse the same count-based acceptance partition used by `checkProvenance`.
  const attributed: AttributedDiagnostic[] = rawItems.map((item, idx) => ({
    modelId: item.modelId,
    diag: {
      code: 'EVIDENCE_UNKNOWN',
      severity: 'warning',
      message: item.diag.message,
      changeId: log.all.filter((c) => {
        if (!c.applied) return false
        const ev = (c.evidence ?? '').trim()
        return ev === '' || ev.toLowerCase() === 'unknown'
      })[idx]?.id,
    },
  }))
  const { live } = partitionAcceptedDiagnostics(attributed, log.acceptedWarnings)
  const liveSet = new Set(live)
  return rawItems.filter((_, idx) => liveSet.has(attributed[idx]!)).map((x) => x.diag)
}

/**
 * Workspace-scope cross-model validation. Collects the UNFILTERED
 * diagnostics for the whole tree — one Node-backed `recursiveParse` over
 * `rootDir`, threading the SAME synchronous template-schema resolver the
 * per-file pass already warms via `resolveBlueprintWithCache` (AD-04: an
 * absent/throwing resolver degrades a node to "no schema", never aborts the
 * parse), then `buildWorkspaceIndex` + `validateWorkspaceReferences` +
 * `validateWorkspaceSources`. `check_workspace` calls this once with a merged
 * `SpecCache` and filters per model; `validateKnowledge`'s `workspace: true` path
 * composes it with `filterDiagnosticsForModel` for byte-identical output.
 */
export async function collectWorkspaceDiagnostics(
  rootDir: string,
  cache: SpecCache | null,
  call: { index?: NodeDomainIndex; lineage?: DomainLineage } = {},
): Promise<ReferenceDiagnostic[]> {
  const resolveSchema: BlueprintSchemaResolver = buildBlueprintSchemaResolverFromCache(cache)
  const rootHandle = createNodeDirectoryHandle(rootDir, DEFAULT_WORKSPACE_IGNORE)
  const lineage = call.lineage ?? readDomainLineage(rootDir)
  const { files: snapshot, log } = lineage
  const result = await recursiveParse(rootHandle, undefined, {
    resolveBlueprintSchema: resolveSchema,
    changeLog: log,
  })
  const index = buildWorkspaceIndex(result)

  // Cross-model address references (resolved through the domain index) + `sources::` Citations,
  // the latter resolved against real files under the workspace root. One read
  // per file: content backs headings AND the unit checks (rows/columns/fields).
  const resolveSource: SourceResolver = createFsSourceResolver(rootDir, {
    // The change log is the register: a citation that spells a moved source's
    // previous path resolves at the current one (move-source-relink).
    moves: log.sourceMoves,
  })
  // Parse-level errors name an element the graph DROPPED (today only a repeated
  // slug). A host that reads the graph must report the loss: silent omission is
  // the failure mode this pass exists to prevent. Warnings and info stay with
  // the per-model validators, which already carry them, except SCHEMA_UNRESOLVED:
  // only this pass knows a model's schema-typed submodels and citations were not
  // followed, so it reports that degrade as a warning.
  const droppedElements: ReferenceDiagnostic[] = result.issues
    .filter((issue) => issue.severity === 'error' || issue.code === 'SCHEMA_UNRESOLVED')
    .map((issue) => ({
      path: issue.path,
      message: issue.message,
      severity: issue.severity === 'error' ? 'error' : 'warning',
      ...(issue.code ? { code: issue.code } : {}),
    }))
  return [
    ...droppedElements,
    ...validateWorkspaceReferences(
      result,
      index,
      (call.index ?? (await buildNodeDomainIndex(rootDir))).index,
      (id) => log.successorOf(id as ModelId),
      await buildMirrorLookup(rootDir),
      (id) => {
        const removal = log.removalOf(id as ModelId)
        return removal ? { changeset: removal.changeset, changeId: removal.id } : undefined
      },
    ),
    ...collectSynchronizationDiagnostics(rootDir),
    ...validateWorkspaceSources(result, resolveSource, snapshot, evidenceCitationSites(log)),
    ...collectEvidenceDiagnostics(rootDir, lineage),
  ]
}

const SOURCES_CATALOG = 'sources/sources_NN.md'

/**
 * One `DomainIndex` per alias folder under `sources/sync/`, built only when that
 * folder exists. The lookup is synchronous, so the (async) indexes are built up front.
 */
async function buildMirrorLookup(rootDir: string): Promise<MirrorLookup> {
  const syncDir = join(rootDir, SYNC_DIR)
  const indexes = new Map<string, Awaited<ReturnType<typeof buildNodeDomainIndex>>['index']>()
  if (existsSync(syncDir)) {
    for (const entry of readdirSync(syncDir, { withFileTypes: true })) {
      if (entry.isDirectory())
        indexes.set(entry.name, (await buildNodeDomainIndex(join(syncDir, entry.name))).index)
    }
  }
  return (alias) => indexes.get(alias)
}

/** `SYNC_ALIAS_INVALID` / `SYNC_ALIAS_DUPLICATE` of the sources catalog, filed against it. */
function collectSynchronizationDiagnostics(rootDir: string): ReferenceDiagnostic[] {
  const catalog = join(rootDir, SOURCES_CATALOG)
  if (!existsSync(catalog)) return []
  return readSynchronizations(readFileSync(catalog, 'utf-8')).diagnostics.map((d) => ({
    ...d,
    path: `${SOURCES_CATALOG}#${d.path}`,
  }))
}

/**
 * `sha256(path) -> hex` for `checkProvenance`'s `EVIDENCE_SOURCE_CHANGED`: the cited
 * file hashed relative to the workspace root. A path that escapes the root or cannot be
 * read returns no hash, so that entry stays silent rather than reporting spurious drift.
 */
function evidenceShaResolver(rootDir: string): (path: string) => string | undefined {
  return (refPath) => {
    const abs = join(rootDir, refPath)
    if (!isInsideRoot(rootDir, abs)) return undefined
    try {
      return createHash('sha256').update(readFileSync(abs)).digest('hex')
    } catch {
      return undefined
    }
  }
}

function isAbsoluteLike(rel: string): boolean {
  return /^([a-zA-Z]:|[/\\])/.test(rel)
}

/** Pure. Diagnostics whose `path` names `resolvedModelPath`. */
export function filterDiagnosticsForModel(
  diagnostics: ReferenceDiagnostic[],
  rootDir: string,
  resolvedModelPath: string,
): ReferenceDiagnostic[] {
  const relativeModelPath = relative(rootDir, resolvedModelPath).replace(/\\/g, '/')
  return diagnostics.filter(
    (diag) => diag.path.includes(relativeModelPath) || diag.path.includes(resolvedModelPath),
  )
}

/**
 * `EDITED_WITHOUT_RECORD` / `UNIT_WITHOUT_RECORD` / evidence drift for the whole
 * workspace, in fold mode (change-provenance: drift is reported by
 * `validate_knowledge` when it can see the workspace root).
 *
 * Filed against the model file each diagnostic belongs to, so a per-model
 * `validate_knowledge` pass carries only its own drift.
 */
export async function collectDriftDiagnostics(
  rootDir: string,
  call: { index?: NodeDomainIndex } = {},
): Promise<ReferenceDiagnostic[]> {
  const log = loadChangeLog(rootDir)
  const models = await collectProvenanceModels(rootDir, log, call)
  const pathByModel = new Map(
    models
      .filter((model) => typeof model.path === 'string')
      .map((model) => [model.modelId, relative(rootDir, model.path as string).replace(/\\/g, '/')]),
  )

  const diagnostics: ReferenceDiagnostic[] = []
  for (const diagnostic of checkProvenance(log, models, { sha256: evidenceShaResolver(rootDir) })
    .diagnostics) {
    const unit = diagnostic.unit ?? ''
    const at = unit.indexOf('@')
    const modelId = at === -1 ? unit : unit.slice(0, at)
    diagnostics.push({
      path: pathByModel.get(modelId) ?? '',
      code: diagnostic.code,
      severity: diagnostic.severity,
      message: `[${diagnostic.code}] ${diagnostic.message}`,
    })
  }
  return diagnostics
}

async function runWorkspaceValidation(
  rootDir: string,
  resolvedModelPath: string,
  cache: SpecCache | null,
  call: { index?: NodeDomainIndex },
): Promise<ReferenceDiagnostic[]> {
  const diagnostics = filterDiagnosticsForModel(
    await collectWorkspaceDiagnostics(rootDir, cache, call),
    rootDir,
    resolvedModelPath,
  )
  // Drift needs the workspace root: a document validated in isolation emits
  // none, and a workspace pass reports only the diagnostics filed against it.
  const drift = filterDiagnosticsForModel(
    await collectDriftDiagnostics(rootDir, call),
    rootDir,
    resolvedModelPath,
  )
  return [...diagnostics, ...drift]
}

/**
 * File-local layout findings of one model (design A10). Placement is a property
 * of the FILE and of the bluepriNNt it pins, so `validate_knowledge` reports it
 * without a domaiNN. Version skew and duplicated identities stay domain-level:
 * they have no single owner, and `check_domain` is the only writer.
 */
async function fileLocalLayout(
  rootDir: string,
  relPath: string,
  model: ParsedKnowledge,
): Promise<LayoutDiagnostic[]> {
  const parent = model.frontmatter['parent_spec'] as { name?: string; url?: string } | undefined
  const name = typeof parent?.name === 'string' ? parent.name : undefined
  if (!name) return []
  const declarations = (await loadDeclarations(rootDir, { name, url: parent?.url })) ?? new Map()
  return fileLocalDiagnostics(
    {
      path: relPath,
      frontmatter: model.frontmatter,
      elements: [...model.elements].flatMap(([concept, elements]) =>
        elements.map((el) => ({ concept, slug: el.slug ?? slugify(el.name) })),
      ),
    },
    declarations,
  )
}

/* ── validate_model ──────────────────────────────────────────── */
/**
 * Differential validation against a versioned known-errors baseline.
 *
 * Single shared implementation: re-exported from `@cognnitive/nn-core`
 * (`nn-core/src/validator/baseline.ts`, exposed through the core barrel).
 * This module keeps the exported names so existing import sites are
 * untouched; the algorithm is core's, so fingerprints match core-generated
 * baselines byte-for-byte by construction.
 */
export { loadBaseline, fingerprint, diffNewOnly, normalizeBaselinePath }
export type { ValidationBaseline, BaselineEntry, BaselineDiff }

/** Read a baseline file; a missing file means full output (`null`). */
async function loadBaselineFile(baselinePath: string): Promise<ValidationBaseline | null> {
  let raw: string
  try {
    raw = await readFile(baselinePath, 'utf-8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return null
    throw err
  }
  return loadBaseline(raw)
}

const RESERVED_STRUCTURAL_HEADINGS = new Set([
  'index',
  'matrices',
  'agent modification',
  'agent modification:',
  'agent modifications',
  'concept definition',
  'concept extension',
  'field definition',
  'matrix definition',
  'concepts',
  'elements',
  'markers',
])

function isReservedStructuralHeading(concept: string): boolean {
  const norm = concept
    .trim()
    .toLowerCase()
    .replace(/^#+\s*(nn\s*)?/i, '')
  if (RESERVED_STRUCTURAL_HEADINGS.has(norm)) return true
  if (norm.startsWith('matrices:') || norm.startsWith('matrices')) return true
  if (norm.startsWith('agent modification')) return true
  return false
}

export function analyzeConceptDrift(
  model: ParsedKnowledge,
  templateConcepts: Array<{ name: string }>,
  modelPath: string,
): ConceptDriftDiagnostic[] {
  const diagnostics: ConceptDriftDiagnostic[] = []
  const knownConcepts = new Map<string, string>()
  for (const c of templateConcepts) {
    knownConcepts.set(c.name.toLowerCase(), c.name)
  }

  const instantiatedConcepts = new Set<string>()
  for (const key of model.elements.keys()) {
    instantiatedConcepts.add(key)
  }
  if (model.rawSections) {
    for (const key of Object.keys(model.rawSections)) {
      instantiatedConcepts.add(key)
    }
  }

  for (const concept of instantiatedConcepts) {
    if (isReservedStructuralHeading(concept)) continue
    const conceptLower = concept.toLowerCase()
    if (knownConcepts.has(conceptLower)) continue

    // 1. Typo / Levenshtein distance against current template concepts
    let bestTypoMatch: string | null = null
    let bestDistance = Infinity
    for (const [knownLower, originalName] of knownConcepts.entries()) {
      const dist = levenshteinDistance(conceptLower, knownLower)
      const maxLen = Math.max(conceptLower.length, knownLower.length)
      const isPluralSingular =
        conceptLower + 's' === knownLower ||
        knownLower + 's' === conceptLower ||
        conceptLower + 'es' === knownLower ||
        knownLower + 'es' === conceptLower
      if (isPluralSingular || dist <= 2 || (maxLen > 4 && dist / maxLen <= 0.35)) {
        if (dist < bestDistance) {
          bestDistance = dist
          bestTypoMatch = originalName
        }
      }
    }

    if (bestTypoMatch) {
      const action = `Did you mean "${bestTypoMatch}"?`
      diagnostics.push({
        path: `elements.${concept}`,
        code: 'CONCEPT_DRIFT_WARNING',
        message: `[CONCEPT_DRIFT_WARNING] Concept "${concept}" is not defined in template. Did you mean "${bestTypoMatch}"?`,
        promptHint: action,
        severity: 'warning',
        filePath: modelPath,
        concept,
        suggestionType: 'typo',
        suggestedAction: action,
        meta: {
          concept,
          suggestionType: 'typo',
          suggestedAction: action,
          suggestedConcept: bestTypoMatch,
        },
      })
      continue
    }

    // 2. Cross-template match across canonical templates
    let crossBlueprintMatch: { templateName: string; conceptName: string } | null = null
    for (const tmpl of Object.values(CANONICAL_BLUEPRINTS)) {
      const schema = resolveBlueprintSchema(tmpl.specContent, (ref) => {
        const inc =
          findCanonicalBlueprint(ref.name) || (ref.url ? findCanonicalBlueprint(ref.url) : null)
        return inc?.specContent ?? null
      })
      const foundInOther = schema.schema.concepts.find((c) => c.name.toLowerCase() === conceptLower)
      if (foundInOther) {
        crossBlueprintMatch = { templateName: tmpl.name, conceptName: foundInOther.name }
        break
      }
    }

    if (crossBlueprintMatch) {
      const action = `Concept '${concept}' belongs to the ${crossBlueprintMatch.templateName} template. Consider composing templates via 'includes' in a Level 2 specialization.`
      diagnostics.push({
        path: `elements.${concept}`,
        code: 'CONCEPT_DRIFT_WARNING',
        message: `[CONCEPT_DRIFT_WARNING] ${action}`,
        promptHint: action,
        severity: 'warning',
        filePath: modelPath,
        concept,
        suggestionType: 'cross_template',
        suggestedAction: action,
        meta: {
          concept,
          suggestionType: 'cross_template',
          suggestedAction: action,
          matchingBlueprint: crossBlueprintMatch.templateName,
        },
      })
      continue
    }

    // 3. Specialization recommendation for novel concepts
    const action = `Consider creating a Level 2 specialization to declare this concept.`
    diagnostics.push({
      path: `elements.${concept}`,
      code: 'CONCEPT_DRIFT_WARNING',
      message: `[CONCEPT_DRIFT_WARNING] Concept "${concept}" is not defined in template. Consider creating a Level 2 specialization to declare this concept.`,
      promptHint: action,
      severity: 'warning',
      filePath: modelPath,
      concept,
      suggestionType: 'specialization',
      suggestedAction: action,
      meta: {
        concept,
        suggestionType: 'specialization',
        suggestedAction: action,
      },
    })
  }

  return diagnostics
}

/**
 * Validate a model against its template using a 4-phase validation lifecycle:
 * Phase 1: Ingestion & Frontmatter Parse
 * Phase 2: Schema Resolution Hard-Gate (Short-circuits validation without cascading child errors on resolution failure)
 * Phase 3: Structural & Concept Alignment + Concept Drift Detection
 * Phase 4: Element, Field, Matrix, WikiLinks & Workspace Reference Validation
 */
export async function validateKnowledge(
  rootDir: string,
  id?: string,
  content?: string,
  templateUrl?: string,
  workspace?: boolean,
  options: {
    checkFreshness?: boolean
    baselinePath?: string
    cacheDir?: string
    /**
     * A domain index the caller built for `rootDir` in the same tool call, after any
     * blueprint hydration (`check_domain` passes one for every model). Never a cross-call cache.
     */
    index?: NodeDomainIndex
  } = {},
): Promise<{
  valid: boolean
  errors: ValidationError[]
  warnings: ValidationError[]
  suppressedCount: number
  staleEntries: BaselineEntry[]
  backlog: string | null
  summary: string | null
}> {
  // ── Phase 1: Ingestion & Frontmatter Parse ──
  const checkFreshness = options.checkFreshness ?? true
  let model: ParsedKnowledge

  // One domain index per call. The id lookups share one; the workspace pass builds its own
  // after schema resolution, which may hydrate a bluepriNNt package whose declared
  // storage changes the index. A caller-supplied index serves both.
  let lookupIndex = options.index
  const lookup = async () => (lookupIndex ??= await buildNodeDomainIndex(rootDir))
  let workspaceIndex = options.index
  const domainIndex = async () => (workspaceIndex ??= await buildNodeDomainIndex(rootDir))

  if (content) {
    model = parseKnowledge(content)
  } else if (id) {
    let filePath: string | null = null
    try {
      filePath = await findKnowledgeFile(rootDir, id, { index: await lookup() })
    } catch (err) {
      if (err instanceof ModelIdError) {
        return {
          valid: false,
          errors: [{ path: '', message: err.message, severity: 'error' }],
          warnings: [],
          suppressedCount: 0,
          staleEntries: [],
          backlog: null,
          summary: null,
        }
      }
      throw err
    }
    if (!filePath) {
      return {
        valid: false,
        errors: [{ path: '', message: `Model not found: ${id}`, severity: 'error' }],
        warnings: [],
        suppressedCount: 0,
        staleEntries: [],
        backlog: null,
        summary: null,
      }
    }
    model = await loadKnowledge(filePath)
  } else {
    return {
      valid: false,
      errors: [{ path: '', message: 'Provide either id or content', severity: 'error' }],
      warnings: [],
      suppressedCount: 0,
      staleEntries: [],
      backlog: null,
      summary: null,
    }
  }

  // D1: Auto-detect Level 2 templates and delegate to validateBlueprint
  if (model.frontmatter.level === 2) {
    const delegated = await validateBlueprint(rootDir, id, content, templateUrl)
    return { ...delegated, suppressedCount: 0, staleEntries: [], backlog: null, summary: null }
  }

  // With inline `content`, `id` is only a label (often a file name); a path is not an id to resolve.
  const resolvedModelPath = id
    ? await findKnowledgeFile(rootDir, id, { index: await lookup() }).catch((err: unknown) => {
        if (err instanceof ModelIdError && err.code === 'MODEL_ADDRESSED_BY_PATH') return null
        throw err
      })
    : null
  const modelPath = resolvedModelPath ?? id ?? 'inline'
  const referringDir = resolvedModelPath ? dirname(resolvedModelPath) : rootDir
  const fileNameForCheck = id ? basename(resolvedModelPath ?? id) : 'inline_NN.md'

  // ── Phase 2: Schema Resolution Hard-Gate ──
  let template: SpecDocument | null = null
  let resolveInclude: (ref: { name: string; url: string }) => string | null = () => null
  let resolutionDetail: string | null = null
  let notHydrated: BlueprintNotHydratedError | null = null
  let ancestorNotCarried: AncestorSpecNotCarriedError | null = null
  let specCache: SpecCache | null = null
  let freshness: FreshnessResult | null = null
  const parentRef = model.frontmatter.parent_spec
  try {
    if (parentRef?.url && parentRef?.name) {
      const resolved = await resolveBlueprintWithCache(rootDir, parentRef.url, parentRef.name, {
        checkFreshness,
        cacheDir: options.cacheDir,
      })
      template = resolved.template
      resolveInclude = resolved.resolveInclude
      specCache = resolved.cache
      freshness = resolved.freshness
    }
    if (!template && templateUrl) {
      const resolved = await resolveBlueprintWithCache(
        rootDir,
        templateUrl,
        deriveNameFromUrl(templateUrl),
        { checkFreshness, cacheDir: options.cacheDir },
      )
      template = resolved.template
      resolveInclude = resolved.resolveInclude
      freshness = resolved.freshness
    }
  } catch (err) {
    if (err instanceof BlueprintNotHydratedError) {
      notHydrated = err
    } else if (err instanceof AncestorSpecNotCarriedError) {
      ancestorNotCarried = err
    } else if (
      err instanceof Error &&
      (err.name === 'SpecResolutionError' || err instanceof SpecResolutionError)
    ) {
      resolutionDetail = err.message
    }
  }

  // Phase 2 Hard-Gate: If parent_spec is declared (or explicit templateUrl provided) but could not be resolved,
  // short-circuit validation immediately, suppressing downstream Phase 3 and Phase 4 checks.
  const parentUrl = parentRef?.url ?? templateUrl
  if (!template && parentUrl) {
    const detailSuffix = resolutionDetail ? ` Detail: ${resolutionDetail}` : ''
    // A domaiNN resolves only what it carries, so a bluepriNNt it does not carry is fixed by
    // hydration, never by a URL.
    const blockingError: ValidationError = notHydrated
      ? {
          path: 'parent_spec',
          code: 'BLUEPRINT_NOT_HYDRATED',
          message: notHydrated.message,
          promptHint: `Run hydrate_blueprint with blueprint_name "${notHydrated.blueprint}".`,
          severity: 'error',
          filePath: modelPath,
        }
      : ancestorNotCarried
        ? {
            // #1525: the bluepriNNt is carried; its parent spec is missing. Hydration is
            // not the remedy, so this must not answer BLUEPRINT_NOT_HYDRATED.
            path: 'parent_spec',
            code: 'ANCESTOR_SPEC_NOT_CARRIED',
            message: ancestorNotCarried.message,
            promptHint: `Bring the "${ancestorNotCarried.missing}" ancestor spec into specs/, or re-author "${ancestorNotCarried.blueprint}" against a parent spec the domaiNN carries.`,
            severity: 'error',
            filePath: modelPath,
          }
        : {
            path: 'parent_spec',
            code: 'PARENT_RESOLUTION_FAILED',
            message: `[PARENT_RESOLUTION_FAILED] Parent template could not be resolved from parent_spec.url "${parentUrl}" (searched: ${rootDir}/specs)${detailSuffix}`,
            promptHint: 'Correct parent_spec to a bluepriNNt the domaiNN carries in specs/.',
            severity: 'error',
            filePath: modelPath,
          }

    const initialWarnings: ValidationError[] = []
    const rawToCheck =
      content ??
      (id && modelPath !== 'inline' ? await readFile(modelPath, 'utf-8').catch(() => '') : '')
    if (rawToCheck.charCodeAt(0) === 0xfeff) {
      initialWarnings.push({
        path: 'format.bom',
        message: 'File starts with a byte-order mark; stripped before parsing.',
        severity: 'info',
        code: 'BOM_WARNING',
        promptHint: 'Save the file as UTF-8 without BOM.',
        filePath: modelPath,
        meta: { stripped: true },
      })
    }

    let finalErrors = [blockingError]
    let suppressedCount = 0
    let staleEntries: BaselineEntry[] = []
    let backlog: string | null = null
    let summary: string | null = null
    let isValid = false

    if (options.baselinePath) {
      const baseline = await loadBaselineFile(options.baselinePath)
      if (baseline) {
        backlog = baseline.backlog
        const diff = diffNewOnly(finalErrors, baseline)
        finalErrors = diff.newErrors
        suppressedCount = diff.suppressedCount
        staleEntries = diff.staleEntries
        if (staleEntries.length > 0) {
          initialWarnings.push({
            path: 'baseline',
            message: `[BASELINE_STALE] ${staleEntries.length} baseline ${staleEntries.length === 1 ? 'entry matches' : 'entries match'} no current error; prune ${staleEntries.length === 1 ? 'it' : 'them'} or keep ${staleEntries.length === 1 ? 'it' : 'them'} as backlog.`,
            code: 'BASELINE_STALE',
            severity: 'info',
            filePath: options.baselinePath,
          })
        }
        summary =
          `Suppressed ${suppressedCount} known error(s) (backlog: ${backlog}).` +
          (staleEntries.length > 0
            ? ` ${staleEntries.length} stale baseline entr(ies) reported.`
            : '')
        isValid = finalErrors.length === 0
      }
    }

    return {
      valid: isValid,
      errors: finalErrors,
      warnings: initialWarnings,
      suppressedCount,
      staleEntries,
      backlog,
      summary,
    }
  }

  // ── Phase 3 & 4: Structural, Concept Alignment, and Reference Validation ──
  const resolveSubmodel: SubmodelResolver = (refPath: string) => {
    try {
      const clean = refPath
        .replace(/^\[\[\s*/, '')
        .replace(/\s*\]\]$/, '')
        .trim()
      const foundPath = syncFindSubmodel(rootDir, clean, referringDir)
      if (!foundPath) {
        return { exists: false }
      }
      const raw = readFileSync(foundPath, 'utf-8')
      const fm = parseFrontmatter(raw)
      const templateName =
        fm?.parent_spec?.name ?? (typeof fm?.title === 'string' ? fm.title : undefined)
      const submodelUrl = fm?.parent_spec?.url
      return { exists: true, templateName, templateUrl: submodelUrl }
    } catch (err) {
      /* v8 ignore start */
      console.warn(`[validate] Failed to inspect model ${refPath}: ${err}`)
      return { exists: false }
      /* v8 ignore stop */
    }
  }

  const doc = validateDocument(model.rawContent, {
    fileName: fileNameForCheck,
    template,
    resolveInclude,
    resolveSubmodel,
    referringPath: resolvedModelPath ?? undefined,
  })

  // Phase 3: Concept Drift Detection
  const templatePath = template?.name ? `${template.name}_NN.md` : 'parent_spec'
  const warnings: ValidationError[] = [...doc.warnings]
  let docErrors = [...doc.errors]
  for (const legacy of findRetiredModelFields(model)) {
    docErrors.push({
      path: `elements.${legacy.concept}.${legacy.element ?? ''}.fields.${legacy.field}`,
      code: legacy.code,
      message: `${legacy.code}: ${legacy.detail}`,
      severity: 'error',
    })
  }

  if (template) {
    const composed = resolveBlueprintSchema(template.rawContent, resolveInclude)
    const driftDiagnostics = analyzeConceptDrift(model, composed.schema.concepts, modelPath)
    if (driftDiagnostics.length > 0) {
      warnings.push(...driftDiagnostics)
      // Convert / filter unknown concept errors from docErrors so concept drift remains a non-fatal warning
      const driftedConcepts = new Set(driftDiagnostics.map((d) => d.concept.toLowerCase()))
      docErrors = docErrors.filter((e) => {
        const match = e.message.match(/Concept "([^"]+)" is not defined in template/i)
        if (match && driftedConcepts.has(match[1].toLowerCase())) {
          return false
        }
        return true
      })
    }
  } else {
    warnings.push({
      path: 'parent_spec',
      message: 'No template resolved; structural validation only',
      severity: 'warning',
    })
  }

  // Staleness provenance
  if (checkFreshness && freshness?.verdict === 'stale') {
    warnings.push({
      path: 'parent_spec',
      code: 'TEMPLATE_CACHE_STALE',
      message: `[TEMPLATE_CACHE_STALE] Local template cache for "${freshness.name}" differs from the canonical remote "${freshness.url}". Run check_domain or hydrate_blueprint to rehydrate the template cache and re-validate.`,
      promptHint: `Run check_domain or hydrate_blueprint to update the template cache with the canonical remote version "${freshness.url}" and re-validate the model.`,
      meta: {
        canonicalUrl: freshness.url,
        templateName: freshness.name,
      },
      severity: 'warning',
    })
  }

  const errors = docErrors.map((e) => ({
    ...e,
    filePath: e.path.startsWith('parent') ? templatePath : modelPath,
  }))

  const warningsWithFile = warnings.map((w) => ({
    ...w,
    filePath: w.path.startsWith('parent') ? templatePath : modelPath,
  }))

  // Phase 4: Workspace-scope cross-model validation
  let valid = errors.length === 0

  // Layout (design A12). A single file reports its OWN placement — no domaiNN
  // needed (A10). In workspace mode the domain pass reports placement, identity
  // and skew together, so it is the only writer and nothing is reported twice.
  const relModelPath = resolvedModelPath
    ? relative(rootDir, resolvedModelPath).replace(/\\/g, '/')
    : null
  const layoutDiagnostics =
    workspace && id && modelPath !== 'inline'
      ? (await domainLayoutDiagnostics(rootDir, { index: await domainIndex() })).diagnostics.filter(
          (d) => (relModelPath ? d.paths.includes(relModelPath) : false),
        )
      : relModelPath
        ? await fileLocalLayout(rootDir, relModelPath, model)
        : []
  for (const diag of layoutDiagnostics) {
    const decorated = {
      path: diag.paths[0] ?? relModelPath ?? '',
      message: diag.message,
      severity: diag.severity,
      code: diag.code,
      filePath: modelPath,
    }
    if (diag.severity === 'error') {
      errors.push(decorated)
      valid = false
    } else {
      warningsWithFile.push(decorated)
    }
  }

  if (workspace && id && modelPath !== 'inline') {
    const workspaceDiagnostics = await runWorkspaceValidation(rootDir, modelPath, specCache, {
      index: await domainIndex(),
    })
    for (const diag of workspaceDiagnostics) {
      const decorated = {
        path: diag.path,
        message: diag.message,
        severity: diag.severity,
        filePath: modelPath,
      }
      if (diag.severity === 'error') {
        errors.push(decorated)
        valid = false
      } else {
        warningsWithFile.push(decorated)
      }
    }
  }

  // Differential baseline handling
  let surfacedErrors: ValidationError[] = errors
  let suppressedCount = 0
  let staleEntries: BaselineEntry[] = []
  let backlog: string | null = null
  let summary: string | null = null
  if (options.baselinePath) {
    const baseline = await loadBaselineFile(options.baselinePath)
    if (baseline) {
      backlog = baseline.backlog
      const diff = diffNewOnly(surfacedErrors, baseline)
      surfacedErrors = diff.newErrors
      suppressedCount = diff.suppressedCount
      staleEntries = diff.staleEntries
      if (staleEntries.length > 0) {
        warningsWithFile.push({
          path: 'baseline',
          message: `[BASELINE_STALE] ${staleEntries.length} baseline ${staleEntries.length === 1 ? 'entry matches' : 'entries match'} no current error; prune ${staleEntries.length === 1 ? 'it' : 'them'} or keep ${staleEntries.length === 1 ? 'it' : 'them'} as backlog.`,
          code: 'BASELINE_STALE',
          severity: 'info',
          filePath: options.baselinePath,
        })
      }
      summary =
        `Suppressed ${suppressedCount} known error(s) (backlog: ${backlog}).` +
        (staleEntries.length > 0
          ? ` ${staleEntries.length} stale baseline entr(ies) reported.`
          : '')
      valid = surfacedErrors.length === 0
    }
  }

  return {
    valid,
    errors: surfacedErrors,
    warnings: warningsWithFile,
    suppressedCount,
    staleEntries,
    backlog,
    summary,
  }
}

/* ── validate_model_url ─────────────────────────────────────── */

/**
 * Validate a model fetched from a URL without writing to disk.
 * Accepts a model URL and optional blueprint_url. Fetches the model content,
 * then delegates to validateKnowledge (content mode).
 */
export async function validateKnowledgeUrl(
  rootDir: string,
  modelUrl: string,
  templateUrl?: string,
): Promise<{
  valid: boolean
  errors: ValidationError[]
  warnings: ValidationError[]
}> {
  let content: string
  try {
    content = await fetchText(modelUrl, { timeoutMs: URL_FETCH_TIMEOUT_MS })
  } catch (err) {
    const refused = err instanceof FetchRefusedError
    return {
      valid: false,
      errors: [
        {
          path: '',
          message: refused
            ? `Model URL refused: ${err.message}`
            : /^HTTP \d/.test((err as Error).message)
              ? `Failed to fetch model URL: ${(err as Error).message.replace(/^HTTP (\d+): /, '$1 ')}`
              : `Model URL unreachable: ${err}`,
          severity: 'error',
          ...(refused ? { code: err.code } : {}),
        },
      ],
      warnings: [],
    }
  }

  return validateKnowledge(rootDir, undefined, content, templateUrl)
}

/* ── validate_template ──────────────────────────────────────── */

/**
 * Validate a Level 2 template against its Level 1 parent spec.
 * Auto-detects frontmatter `level === 2` and resolves parent spec from parent_spec.url or explicit url.
 * Emits [PARENT_RESOLUTION_FAILED] diagnostic error if the parent spec cannot be resolved.
 *
 * @param rootDir Workspace root directory
 * @param id Template model id on disk
 * @param content Raw template content string
 * @param url Explicit parent spec URL override
 */
export async function validateBlueprint(
  rootDir: string,
  id?: string,
  content?: string,
  url?: string,
): Promise<{
  valid: boolean
  errors: ValidationError[]
  warnings: ValidationError[]
}> {
  let templateContent: string
  if (content) {
    templateContent = content
  } else if (id) {
    const filePath = await findKnowledgeFile(rootDir, id, { includeSpecs: true })
    if (!filePath) {
      return {
        valid: false,
        errors: [{ path: '', message: `Template file not found: ${id}`, severity: 'error' }],
        warnings: [],
      }
    }
    templateContent = await readFile(filePath, 'utf-8').catch(() => '')
    if (!templateContent) {
      return {
        valid: false,
        errors: [{ path: '', message: `Failed to read template file: ${id}`, severity: 'error' }],
        warnings: [],
      }
    }
  } else {
    return {
      valid: false,
      errors: [{ path: '', message: 'Provide either id or content', severity: 'error' }],
      warnings: [],
    }
  }

  const parsed = parseKnowledge(templateContent)
  const fm = parsed.frontmatter

  const parentUrl = url ?? fm?.parent_spec?.url
  if (!parentUrl) {
    return {
      valid: false,
      errors: [
        {
          path: 'parent_spec',
          message: '[PARENT_RESOLUTION_FAILED] Parent spec URL missing for level-2 template',
          severity: 'error',
        },
      ],
      warnings: [],
    }
  }

  let parentSpec = null
  let resolutionDetail: string | null = null
  try {
    const result = await getSpec(rootDir, { url: parentUrl })
    parentSpec = result.spec
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === 'SpecResolutionError' || err instanceof SpecResolutionError)
    ) {
      resolutionDetail = err.message
    }
  }
  if (!parentSpec) {
    const detailSuffix = resolutionDetail ? ` Detail: ${resolutionDetail}` : ''
    return {
      valid: false,
      errors: [
        {
          path: 'parent_spec',
          message: `[PARENT_RESOLUTION_FAILED] Parent spec '${parentUrl}' could not be resolved${detailSuffix}`,
          severity: 'error',
        },
      ],
      warnings: [],
    }
  }

  const errors: ValidationError[] = []
  const warnings: ValidationError[] = []

  if (fm?.level !== undefined && fm.level !== 2) {
    errors.push({
      path: 'frontmatter.level',
      message: `Expected level 2 for template, got ${fm.level}`,
      severity: 'error',
    })
  }

  if (!fm?.title) {
    errors.push({
      path: 'frontmatter.title',
      message: 'Missing title in template frontmatter',
      severity: 'error',
    })
  }

  const templatePath = id
    ? ((await findKnowledgeFile(rootDir, id, { includeSpecs: true })) ?? id)
    : 'inline'

  // Schema-driven: check the template's root-primitive elements
  // (Concept/Field/Marker/Matrix Definition) against the level-1 metaschema
  // resolved from the parent spec. Same code path as level-3-against-template.
  for (const diag of validateBlueprintAgainstMetaschema(templateContent, parentSpec.rawContent)) {
    ;(diag.severity === 'error' ? errors : warnings).push(diag)
  }

  // Check for removed marker constructs (Marker Definition and legacy marker matrices)
  for (const diag of checkRemovedMarkerConstructs(parsed, templatePath)) {
    ;(diag.severity === 'error' ? errors : warnings).push(diag)
  }

  // `includes` composition and Concept Extensions: resolve every referenced template and
  // surface any name collision, unknown extension target, forbidden extension property, or
  // ambiguous extension field target. Runs even with no `includes` when the blueprint
  // declares `# NN Concept Extension` (so empty-closure targets emit EXTENSION_TARGET_UNKNOWN).
  const includeRefs = fm?.includes ?? []
  const hasConceptExtensions = (parsed.elements.get(CONCEPT_EXTENSION) ?? []).length > 0
  if (includeRefs.length > 0 || hasConceptExtensions) {
    const includeMap =
      includeRefs.length > 0 ? await buildIncludeContentMap(rootDir, includeRefs) : new Map()
    const composed = resolveBlueprintSchema(
      templateContent,
      includeRefs.length > 0
        ? (ref) => includeMap.get(ref.name) ?? includeMap.get(ref.name.toLowerCase()) ?? null
        : undefined,
    )
    const seenKeys = new Set(
      [...errors, ...warnings].map((d) => `${d.code ?? ''}\0${d.path}\0${d.severity}`),
    )
    for (const diag of composed.errors) {
      const k = `${diag.code ?? ''}\0${diag.path}\0${diag.severity}`
      if (seenKeys.has(k)) continue
      seenKeys.add(k)
      ;(diag.severity === 'error' ? errors : warnings).push(diag)
    }
  }

  const decoratedErrors = errors.map((e) => ({ ...e, filePath: templatePath }))
  const decoratedWarnings = warnings.map((w) => ({ ...w, filePath: templatePath }))

  return {
    valid: errors.length === 0,
    errors: decoratedErrors,
    warnings: decoratedWarnings,
  }
}
