/** The apply context: shared state and the rejection exits. */
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  parseChangeset,
  serializeChangeset,
  resolveBatchSlugs,
  compactExecutionFacts,
} from '../../../index.js'
import { buildNodeDomainIndex } from '../domain-index.js'
import { altersNormativeLines } from './immutability.js'
import type { ChangesetDocument } from '../../../index.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

export function createApplyContext(input: {
  rootDir: string
  dryRun: boolean
  resolvedChangesetPath: string
  changesetStem: string
  relChangesetPath: string
  rawChangeset: string
  csDoc: ChangesetDocument
}): ApplyContext {
  const { rootDir, dryRun, resolvedChangesetPath, relChangesetPath, rawChangeset, csDoc } = input

  /** The target each change was proposed with (apply rewrites targets in memory). */
  const recordedTargets = new Map(csDoc.changes.map((c) => [c.id, c.target]))
  /**
   * The write-back: one block per recorded change, carrying only the execution facts
   * that differ from the batch-wide ones in the frontmatter (change-provenance).
   */
  const writeBack = (doc: ChangesetDocument): string =>
    serializeChangeset(compactExecutionFacts(doc, recordedTargets))

  // Persist a rejection that is intrinsic to the proposal (a malformed operation or
  // add_model, a mutation that can never apply as written). The write-back starts from
  // the raw text, so in-memory execution annotations of this run never leak into the
  // file. Causes that depend on workspace state (an unresolved citation, a failed
  // validation) and environment or integrity failures (tamper, lock, immutability,
  // missing model or bluepriNNt) are returned as `rejected` but NOT recorded: the file
  // stays `proposed` and can be retried once the workspace changes.
  /**
   * A `set_fields` change is applied as one `update_field` sub-item per field (id
   * `<id>&<field>`), so the precondition, staleness, impact and mutation paths are
   * the update_field ones. `parentOf` maps a sub-item back to its recorded change.
   */
  const parentOf = new Map<string, string>()
  const recordedIdOf = (id: string): string => parentOf.get(id) ?? id
  const recordRejection = async (
    errors: NonNullable<ApplyChangeResult['errors']>,
    changeId?: string,
    warnings?: ApplyChangeResult['warnings'],
    persist = true,
  ): Promise<ApplyChangeResult> => {
    const reason = errors
      .map((e) => (e.code && !e.message.startsWith(e.code) ? `${e.code}: ${e.message}` : e.message))
      .join('; ')
    try {
      if (!persist || dryRun) throw new Error('not persisted')
      const fresh = parseChangeset(rawChangeset)
      fresh.frontmatter.status = 'rejected'
      fresh.frontmatter.resolution = reason
      fresh.frontmatter.proposal_sha = csDoc.frontmatter.proposal_sha
      const recordedId = changeId ? recordedIdOf(changeId) : undefined
      const target = recordedId ? fresh.changes.find((c) => c.id === recordedId) : undefined
      if (target) {
        target.status = 'rejected'
        target.resolution = reason
      }
      const text = writeBack(fresh)
      if (!altersNormativeLines(rawChangeset, text)) {
        await writeFile(resolvedChangesetPath, text, 'utf-8')
      }
    } catch (err) {
      if (persist && !dryRun)
        console.warn(
          `[apply-change] Could not persist the rejection of ${relChangesetPath}: ${err}`,
        )
    }
    return {
      success: false,
      changesetPath: relChangesetPath,
      changeset: relChangesetPath,
      status: 'rejected',
      models: {},
      appliedCount: 0,
      errors,
      ...(warnings ? { warnings } : {}),
    }
  }

  const rejectPhase1 = (code: string, path: string, message: string): ApplyChangeResult => ({
    success: false,
    changesetPath: relChangesetPath,
    status: 'rejected',
    models: {},
    appliedCount: 0,
    errors: [{ path, message: `${code}: ${message}`, code }],
  })
  /** Like rejectPhase1, for a defect of the proposal itself: the rejection is persisted. */
  const rejectProposal = (code: string, path: string, message: string, changeId?: string) =>
    recordRejection([{ path, message: `${code}: ${message}`, code }], changeId)

  let nodeIndexCache: Awaited<ReturnType<typeof buildNodeDomainIndex>> | null = null
  const nodeIndex = async () => (nodeIndexCache ??= await buildNodeDomainIndex(rootDir))

  return {
    ...input,
    changesDir: join(rootDir, 'changes'),
    recordedTargets,
    writeBack,
    parentOf,
    recordedIdOf,
    recordRejection,
    rejectPhase1,
    rejectProposal,
    citedModelFiles: new Map(),
    addModelIndex: new Map(),
    existingAddModelIds: new Set(),
    blockedChanges: new Map(),
    hydratedBlueprints: [],
    addModelPlans: new Map(),
    plannedConcepts: new Map(),
    nodeIndex,
    extractPlans: new Map(),
    sourceMovePlans: new Map(),
    movePlans: new Map(),
    removePlans: new Map(),
    recordedChanges: [],
    setFieldsParts: new Map(),
    loadedModels: new Map(),
    workspaceModels: new Map(),
    loadedModelAsts: new Map(),
    slugResolution: resolveBatchSlugs([], new Map()),
    matrixCascades: new Map(),
    cleanSubset: [],
    conflictedSubset: [],
    conflictDiagnostics: new Map(),
    modelsTransitionMap: {},
    removalLeftovers: [],
  }
}
