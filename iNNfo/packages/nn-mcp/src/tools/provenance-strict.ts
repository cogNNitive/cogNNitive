/**
 * Strict provenance for `check_domain {strict: true}` (change-provenance: Strict
 * mode).
 *
 * Fold mode (S2a) compares the applied changes with the file unit by unit and
 * ignores formatting. Strict mode rebuilds the model from its `add_model`
 * skeleton and replays every applied change through `replayMutations`, then
 * compares the serialized BODY of the result with the serialized body of the
 * file. A hand edit of a single byte — including whitespace between fields — is
 * therefore drift in strict mode and not in fold mode.
 *
 * Frontmatter is excluded: `knowledge_version` is bump-driven, and the replay does
 * not reproduce version bumps. A model with no applied `add_model` change cannot
 * be rebuilt and is not strictly checked; evidence diagnostics (`EVIDENCE_UNKNOWN`,
 * `EVIDENCE_SOURCE_CHANGED`) come from the same fold pass in both modes.
 */
import { readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import {
  buildChangeLog,
  canonicalUnitModelId,
  checkProvenance,
  claimsConsoleOrigin,
  CONSOLE_SECRET_FILE,
  ENTRYPOINT_FILENAME,
  isChangesetPath,
  isModelArchivedOrClosed,
  parseKnowledge,
  parsedChangesetOf,
  replayMutations,
  resolveBlueprintSchema,
  scaffoldKnowledgeDocument,
  seedExtractedModel,
  serializeKnowledge,
  slugifyHeading,
  subtreeOf,
  summarizeArchivedDiagnostics,
  verifyConsoleChangesetProvenance,
  type AttributedDiagnostic,
  type ChangeItem,
  type FileSnapshot,
  type LoggedChange,
  type ModelId,
  type ParsedKnowledge,
  type ProvenanceDiagnostic,
  type ProvenanceModel,
  type ProvenanceReport,
  type SnapshotParses,
} from '@cognnitive/nn-core'
import { isDelegatedVerdictOrigin } from '@cognnitive/nn-core/engine/apply-change'
import { listKnowledge } from '@cognnitive/nn-core/engine/list-read'
import { resolveBlueprintWithCache } from '@cognnitive/nn-core/engine/spec'
import { mutationArgsForChange, parseTargetAddress } from '@cognnitive/nn-core/engine/change-args'
import { collectProvenanceModels } from '@cognnitive/nn-core/engine/provenance-models'
import type { NodeDomainIndex } from '@cognnitive/nn-core/engine/domain-index'
import { readDomainLineage, type DomainLineage } from '@cognnitive/nn-core/engine/domain-lineage'

export interface StrictProvenanceOptions {
  strict?: boolean
  /**
   * Include individual diagnostics for archived/closed models instead of
   * collapsing them into `provenance.archived`. Default `false` in fold mode,
   * `true` in strict mode.
   */
  includeArchived?: boolean
  /** A domain index already built for this root in the same tool call (see `findKnowledgeFile`). */
  index?: NodeDomainIndex
  /** Current sha256 of a cited file, for `EVIDENCE_SOURCE_CHANGED`. */
  sha256?: (path: string) => string | undefined
  /** The domain's lineage already read in the same tool call (see `readDomainLineage`). */
  lineage?: DomainLineage
}

/**
 * Ops the replay does not run: they write no body. `move_model` is here because
 * the replay skeleton is already built under the model's CURRENT id, which is
 * what the move produced (design A10); the identity chain carries it.
 * `remove_model` is here because a removed model has no file to compare: the
 * removed id is a terminal state for the drift check, never a replay target.
 */
const NON_REPLAY_OPS = new Set([
  'add_model',
  'bump_version',
  'comment',
  'produce_artifact',
  'move_model',
  'remove_model',
])

const EVIDENCE_CODES = new Set(['EVIDENCE_UNKNOWN', 'EVIDENCE_SOURCE_CHANGED'])

/** The model id a change contributes to (`resolved_target` when stamped). */
function modelOfChange(change: LoggedChange): string {
  const unit = change.resolvedTarget ?? change.target
  const at = unit.indexOf('@')
  return canonicalUnitModelId(at === -1 ? unit : unit.slice(0, at))
}

/** Every level-3 model of the workspace, as the drift check needs it. */
export { collectProvenanceModels } from '@cognnitive/nn-core/engine/provenance-models'

/** The serialized document body: everything after the closing frontmatter fence. */
export function bodyOf(serialized: string): string {
  if (!serialized.startsWith('---')) return serialized
  const end = serialized.indexOf('\n---', 3)
  if (end === -1) return serialized
  const bodyStart = serialized.indexOf('\n', end + 4)
  return bodyStart === -1 ? '' : serialized.slice(bodyStart + 1)
}

function firstDifference(expected: string, actual: string): { expected: string; actual: string } {
  const expectedLines = expected.split('\n')
  const actualLines = actual.split('\n')
  const max = Math.max(expectedLines.length, actualLines.length)
  for (let i = 0; i < max; i++) {
    if ((expectedLines[i] ?? '') === (actualLines[i] ?? '')) continue
    return { expected: expectedLines[i] ?? '', actual: actualLines[i] ?? '' }
  }
  return { expected: '', actual: '' }
}

/**
 * `changes/<file>` -> the canonical model ids the apply recorded for it. A changeset the
 * change log already parsed is reused from `parses`.
 */
function creationModelsByChangeset(
  files: ReadonlyArray<FileSnapshot>,
  parses: SnapshotParses,
): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  for (const file of files) {
    if (!file.path.endsWith('.md')) continue
    const doc = parsedChangesetOf(parses, file.path, file.content)
    if (doc === null) continue
    const models = doc.frontmatter.models
    if (!models) continue
    out.set(file.path, new Set(Object.keys(models).map((id) => canonicalUnitModelId(id))))
  }
  return out
}

/**
 * The applied `add_model` change that created `modelId`, plus the ids it was
 * addressed by. `add_model` keeps the caller's id in `target` while the created
 * file carries the canonical id, so the changeset's `models` map is the bridge.
 */
function creationOf(
  log: ReturnType<typeof buildChangeLog>,
  createdIds: ReadonlyMap<string, Set<string>>,
  modelId: string,
): { change: LoggedChange; aliases: Set<string> } | null {
  // A move renames the id but not the creation: the chain links the current id
  // to the ids the `add_model` (and later changes) addressed (design A10).
  const chain = [modelId, ...log.identities(modelId as ModelId)].map((id) => id.toLowerCase())
  const chainSet = new Set(chain)
  for (const change of log.all) {
    if (!change.applied) continue
    if (change.op === 'extract_instance') {
      // An extracted instance has no `add_model`: the extraction IS its creation,
      // and its body is seeded from the source (design A11).
      const destination = canonicalUnitModelId(String(change.to ?? '').toLowerCase())
      if (!destination) continue
      const recorded = createdIds.get(change.changeset)
      const createdThis = recorded
        ? [...recorded].some((id) => chainSet.has(canonicalUnitModelId(id).toLowerCase()))
        : chainSet.has(destination)
      if (!createdThis) continue
      return { change, aliases: new Set<string>([...chain, destination.toLowerCase()]) }
    }
    if (change.op !== 'add_model') continue
    const addressedId = canonicalUnitModelId(change.target)
    const recorded = createdIds.get(change.changeset)
    const createdThis =
      (recorded
        ? [...recorded].some((id) => chainSet.has(canonicalUnitModelId(id).toLowerCase()))
        : false) || chainSet.has(addressedId.toLowerCase())
    if (!createdThis) continue
    const aliases = new Set<string>([...chain, addressedId.toLowerCase()])
    return { change, aliases }
  }
  return null
}

/**
 * Rebuilds one model from its recorded creation and replays its changes.
 *
 * `until` is an exclusive index into the canonical log: an extraction replays
 * the SOURCE as it stood at the moment of the cut, not its final state (design
 * A11). An `extract_instance` creation seeds the new skeleton from that source
 * replay through the same helper the apply engine uses.
 */
async function replayTo(
  rootDir: string,
  log: ReturnType<typeof buildChangeLog>,
  createdIds: ReadonlyMap<string, Set<string>>,
  modelId: string,
  until: number = Number.POSITIVE_INFINITY,
  depth = 0,
): Promise<ParsedKnowledge | null> {
  if (depth > 8 || !modelId) return null
  const creation = creationOf(log, createdIds, modelId)
  if (!creation) return null
  const change = creation.change as LoggedChange & Partial<ChangeItem>
  // The blueprint of the model being replayed comes from its own creation
  // change: the source of an extraction has no ProvenanceModel entry here.
  const blueprintName = String(change.blueprintName ?? '')
  const blueprintUrl = String(change.blueprintUrl ?? '')
  if (!blueprintName || !blueprintUrl) return null

  let resolved
  try {
    resolved = await resolveBlueprintWithCache(rootDir, blueprintUrl, blueprintName)
  } catch {
    return null
  }
  if (!resolved.template) return null
  const composed = resolveBlueprintSchema(resolved.template.rawContent, resolved.resolveInclude)
  if (composed.errors.length > 0) return null

  let subtree: ReturnType<typeof subtreeOf> = null
  let root: { concept: string; slug: string; name?: string } | undefined
  const segments = modelId.split('/')
  if (change.op === 'extract_instance') {
    const target = parseTargetAddress(String(change.target ?? ''))
    const extractOrder = log.all.indexOf(creation.change)
    const sourceDoc = await replayTo(
      rootDir,
      log,
      createdIds,
      target.modelSlug,
      Math.max(extractOrder, 0),
      depth + 1,
    )
    if (!sourceDoc) return null
    const slug = (target.parts[0] ?? '').trim()
    subtree = slug ? subtreeOf(sourceDoc, slug) : null
    if (!subtree) return null
    root = {
      concept: subtree.concept,
      slug: segments[segments.length - 1]!,
      ...(change.name ? { name: change.name } : { name: subtree.elements[0]!.node.name }),
    }
  } else if (
    typeof change.concept === 'string' &&
    change.concept.trim() !== '' &&
    segments.length > 1
  ) {
    root = {
      concept: change.concept,
      slug: segments[segments.length - 1]!,
      ...(change.name ? { name: change.name } : {}),
    }
  }

  const content = scaffoldKnowledgeDocument({
    id: modelId,
    blueprintName,
    blueprintUrl,
    title: change.name,
    knowledgeVersion: change.knowledgeVersion,
    schema: composed.schema,
    blueprintFrontmatter: resolved.template.frontmatter as unknown as Record<string, unknown>,
    ...(root ? { root } : {}),
  })
  const skeleton = parseKnowledge(content)
  if (subtree) seedExtractedModel(skeleton, subtree)

  const conceptByElement = new Map<string, string>()
  for (const item of log.all) {
    if (!item.applied || item.op !== 'add_element' || !item.concept) continue
    const name = item.name ?? item.slug ?? ''
    conceptByElement.set(slugifyHeading(name), item.concept)
    if (item.slug) conceptByElement.set(item.slug, item.concept)
  }

  const ops = log.all
    .slice(0, until)
    .filter(
      (item) =>
        item.applied &&
        !NON_REPLAY_OPS.has(item.op) &&
        creation.aliases.has(modelOfChange(item).toLowerCase()),
    )
    .map((item) => {
      const args = mutationArgsForChange(loggedAsChange(item), skeleton, composed.schema)
      if (!args.conceptName) {
        const ident = String(args.elementName ?? '')
        const fallback =
          conceptByElement.get(slugifyHeading(ident)) ?? conceptByElement.get(ident.toLowerCase())
        if (fallback) args.conceptName = fallback
      }
      return { op: item.op, args }
    })

  return replayMutations(skeleton, ops, composed.schema).model
}

/** A logged change as the mutation-argument builder (a `ChangeItem`) reads it. */
function loggedAsChange(change: LoggedChange): ChangeItem {
  return { ...change, resolved_slug: change.resolvedSlug } as unknown as ChangeItem
}

async function verifyConsoleProvenance(
  rootDir: string,
  files: ReadonlyArray<FileSnapshot>,
  parses?: SnapshotParses,
): Promise<{
  diagnostics: ProvenanceDiagnostic[]
  consoleProvenance?: 'verified' | 'unverified'
}> {
  const secret = await readFile(join(rootDir, CONSOLE_SECRET_FILE), 'utf-8').catch(() => '')
  const diagnostics: ProvenanceDiagnostic[] = []
  let sawVerified = false
  let sawUnverified = false

  for (const file of files) {
    if (!isChangesetPath(file.path)) continue
    const doc = parsedChangesetOf(parses, file.path, file.content)
    if (!doc || !claimsConsoleOrigin(doc)) continue
    if (await isDelegatedVerdictOrigin(rootDir, doc)) continue
    const verdict = verifyConsoleChangesetProvenance(doc, file.path, { secret })
    if (verdict.status === 'verified') {
      sawVerified = true
    } else if (verdict.status === 'unverified' || verdict.status === 'invalid') {
      sawUnverified = true
      diagnostics.push({
        code: verdict.code,
        severity: 'error',
        message: verdict.message,
        unit: file.path,
      })
    }
  }

  return {
    diagnostics,
    ...(sawUnverified
      ? { consoleProvenance: 'unverified' as const }
      : sawVerified
        ? { consoleProvenance: 'verified' as const }
        : {}),
  }
}

/** Paths whose `## NN kNNowledge` entry in `domaiNN_NN.md` carries `status:: archived`. */
async function archivedManifestPaths(rootDir: string): Promise<Set<string>> {
  const out = new Set<string>()
  const raw = await readFile(join(rootDir, ENTRYPOINT_FILENAME), 'utf-8').catch(() => null)
  if (!raw) return out
  try {
    const manifest = parseKnowledge(raw)
    for (const [concept, elements] of manifest.elements.entries()) {
      const lower = concept.toLowerCase()
      if (lower !== 'knnowledge' && lower !== 'models') continue
      for (const el of elements) {
        const status = String(el.fields?.status ?? '')
          .trim()
          .toLowerCase()
        const rel = String(el.fields?.path ?? '')
          .trim()
          .replace(/\\/g, '/')
          .replace(/^\.\//, '')
        if (status === 'archived' && rel) out.add(rel)
      }
    }
  } catch {
    // Ignore malformed manifest; index & model frontmatter still apply.
  }
  return out
}

/**
 * The provenance report for a workspace. Fold mode by default; with
 * `strict: true` the unit drift is replaced by the replay comparison (errors),
 * and the evidence diagnostics are kept.
 */
export async function checkDomainProvenance(
  rootDir: string,
  options: StrictProvenanceOptions = {},
): Promise<ProvenanceReport> {
  const { files, log, parses } = options.lineage ?? readDomainLineage(rootDir)
  const models = await collectProvenanceModels(rootDir, log, { index: options.index })
  const manifestArchived = await archivedManifestPaths(rootDir)
  for (const entry of models) {
    if (!entry.path) continue
    const rel = relative(rootDir, entry.path).replace(/\\/g, '/')
    if (
      manifestArchived.has(rel) ||
      options.index?.index.byPath(rel)?.lifecycle?.terminal === true
    ) {
      entry.archived = true
    }
  }
  const consoleCheck = await verifyConsoleProvenance(rootDir, files, parses)
  const strict = options.strict === true
  const includeArchived = options.includeArchived ?? strict

  if (!strict) {
    const fold = checkProvenance(log, models, {
      includeArchived,
      ...(options.sha256 ? { sha256: options.sha256 } : {}),
    })
    const diagnostics = [...fold.diagnostics, ...consoleCheck.diagnostics]
    return {
      ok: fold.ok && !consoleCheck.diagnostics.some((d) => d.severity === 'error'),
      mode: 'fold',
      ...(consoleCheck.consoleProvenance
        ? { consoleProvenance: consoleCheck.consoleProvenance }
        : {}),
      diagnostics,
      acknowledged: fold.acknowledged,
      ...(fold.archived ? { archived: fold.archived } : {}),
    }
  }

  const fold = checkProvenance(log, models, {
    strict: true,
    includeArchived,
    ...(options.sha256 ? { sha256: options.sha256 } : {}),
  })
  const diagnostics: ProvenanceDiagnostic[] = [
    ...fold.diagnostics.filter((d) => EVIDENCE_CODES.has(d.code)),
    ...consoleCheck.diagnostics,
  ]
  const acknowledged: ProvenanceDiagnostic[] = fold.acknowledged.filter((d) =>
    EVIDENCE_CODES.has(d.code),
  )
  const archivedItems: AttributedDiagnostic[] = []
  if (!includeArchived) {
    const modelById = new Map(models.map((m) => [canonicalUnitModelId(m.modelId).toLowerCase(), m]))
    const archivedEvidence = fold.archived
    void archivedEvidence
    // Re-collect suppressed evidence items for archived models by running evidence check on them
    const fullFold = checkProvenance(log, models, {
      strict: true,
      includeArchived: true,
      ...(options.sha256 ? { sha256: options.sha256 } : {}),
    })
    const liveSet = new Set(fold.diagnostics)
    for (const d of fullFold.diagnostics) {
      if (!EVIDENCE_CODES.has(d.code) || liveSet.has(d)) continue
      const unit = d.unit ?? ''
      const at = unit.indexOf('@')
      const rawId = at === -1 ? unit : unit.slice(0, at)
      const canonical = rawId ? canonicalUnitModelId(rawId) : ''
      const resolvedId = canonical ? (log.successorOf(canonical as ModelId) ?? canonical) : ''
      if (
        resolvedId &&
        isModelArchivedOrClosed(resolvedId, modelById.get(resolvedId.toLowerCase()), log)
      ) {
        archivedItems.push({ modelId: resolvedId, diag: d })
      }
    }
  }
  const createdIds = creationModelsByChangeset(files, parses)

  for (const entry of models) {
    const isSuppressedArchived =
      !includeArchived && isModelArchivedOrClosed(entry.modelId, entry, log)
    const pushReplay = (diag: ProvenanceDiagnostic) => {
      if (isSuppressedArchived) archivedItems.push({ modelId: entry.modelId, diag })
      else diagnostics.push(diag)
    }
    const creation = creationOf(log, createdIds, entry.modelId)
    if (!creation) {
      // An instance model has no other construction: without its recorded
      // `add_model` its skeleton cannot be replayed, and strict mode says so
      // instead of skipping it silently (change-addressing-for-instance-models).
      if (entry.modelId.includes('/')) {
        pushReplay({
          code: 'MODEL_WITHOUT_RECORD',
          severity: 'error',
          message: `MODEL_WITHOUT_RECORD: instance model "${entry.modelId}" has no applied add_model change, so its skeleton cannot be rebuilt and strict replay cannot check it; recreate it through add_model`,
          unit: entry.modelId,
        })
      }
      continue
    }
    const replayed = await replayTo(rootDir, log, createdIds, entry.modelId)
    if (!replayed) continue

    // The expected body is the replay's serialization; the actual body is the
    // FILE's text, not its re-serialization — comparing two serializations would
    // normalize formatting away and let a whitespace-only hand edit pass.
    const expected = bodyOf(serializeKnowledge(replayed)).trimEnd()
    const actual = bodyOf(await readFile(entry.path!, 'utf-8')).trimEnd()
    if (expected === actual) continue
    const diff = firstDifference(expected, actual)
    pushReplay({
      code: 'EDITED_WITHOUT_RECORD',
      severity: 'error',
      message: `EDITED_WITHOUT_RECORD: the body of model "${entry.modelId}" differs from the replay of its applied changes (expected "${diff.expected}", found "${diff.actual}")`,
      unit: entry.modelId,
      expected: diff.expected,
      actual: diff.actual,
      changeId: creation.change.id,
    })
  }

  const archived = summarizeArchivedDiagnostics(archivedItems)
  return {
    ok:
      !diagnostics.some((d) => d.severity === 'error') &&
      !archivedItems.some((item) => item.diag.severity === 'error'),
    mode: 'strict',
    ...(consoleCheck.consoleProvenance
      ? { consoleProvenance: consoleCheck.consoleProvenance }
      : {}),
    diagnostics,
    acknowledged,
    ...(archived ? { archived } : {}),
  }
}
