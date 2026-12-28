/** Annotate and write the changeset, and report the apply. */
import { basename, dirname, join } from 'node:path'
import { displayStem } from '../../../index.js'
import { persistAtomic, writeAndSync } from '../apply-change-persistence.js'
import { isNonMutating } from './non-mutating.js'
import { recordedDocument } from './set-fields.js'
import { latestAppliedAt, stampExecutionFacts } from './execution-facts.js'
import type { ChangeStatus } from '../../../index.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** The last write: the changeset records what was applied. */
export async function recordApply(ctx: ApplyContext): Promise<ApplyChangeResult> {
  const {
    resolvedChangesetPath,
    relChangesetPath,
    csDoc,
    changesDir,
    writeBack,
    recordedIdOf,
    hydratedBlueprints,
    recordedChanges,
    loadedModels,
    cleanSubset,
    conflictedSubset,
    conflictDiagnostics,
    modelsTransitionMap,
    removalLeftovers,
  } = ctx

  const createdModelIds = Array.from(loadedModels.values())
    .filter((entry) => entry.created)
    .map((entry) => entry.modelSlug)
  const removedModelIds = Array.from(loadedModels.values())
    .filter((entry) => entry.removed)
    .map((entry) => entry.modelSlug)

  // Annotate changeset document
  const totalActionable = recordedChanges.filter((c) => !isNonMutating(c.op)).length
  const cleanAppliedCount = new Set(
    cleanSubset.filter((c) => !isNonMutating(c.op)).map((c) => recordedIdOf(c.id)),
  ).size
  const overallStatus: ChangeStatus =
    cleanAppliedCount === totalActionable ? 'applied' : 'partially_applied'
  const conflictedChangeIds = [...new Set(conflictedSubset.map((c) => recordedIdOf(c.id)))]
  const conflictErrors = conflictedChangeIds.map((id) => {
    const diag =
      conflictDiagnostics.get(id) ??
      [...conflictDiagnostics.entries()].find(([key]) => recordedIdOf(key) === id)?.[1]
    const change = csDoc.changes.find((c) => recordedIdOf(c.id) === id && c.status === 'conflict')
    return {
      path: change?.target ?? id,
      code: diag?.code,
      message: diag?.message ?? change?.resolution ?? 'CONFLICT: the change was dropped',
    }
  })

  const batchId = displayStem(basename(resolvedChangesetPath))
  csDoc.frontmatter.status = overallStatus
  csDoc.frontmatter.models = modelsTransitionMap
  // D5: denormalize the execution facts onto every change (excluded from the seal).
  // A later apply never sorts before an earlier one: clamp under the lock.
  const latest = await latestAppliedAt(changesDir)
  const nowMs = Date.now()
  const latestMs = latest ? Date.parse(latest) : Number.NaN
  const appliedAt =
    Number.isFinite(latestMs) && latestMs >= nowMs
      ? new Date(latestMs + 1).toISOString()
      : new Date(nowMs).toISOString()
  // Batch-wide facts are written once, in the frontmatter; every change inherits
  // them (`compactExecutionFacts` drops each equal per-change copy at write-back).
  csDoc.frontmatter.applied_at = appliedAt
  csDoc.frontmatter.batch = batchId
  const producedArtifacts = await stampExecutionFacts(ctx, appliedAt)

  const serializedCs = writeBack(recordedDocument(ctx))
  try {
    const csStaging = join(dirname(resolvedChangesetPath), `${basename(resolvedChangesetPath)}.tmp`)
    await writeAndSync(csStaging, serializedCs)
    await persistAtomic(csStaging, resolvedChangesetPath)
  } catch (err) {
    await ctx.journal!.rollback()
    throw err
  }

  const recordedVerdicts = new Set(
    cleanSubset.filter((c) => c.op === 'review_gate').map((c) => recordedIdOf(c.id)),
  ).size
  const acceptedWarnings = new Set(
    cleanSubset.filter((c) => c.op === 'accept_warnings').map((c) => recordedIdOf(c.id)),
  ).size

  return {
    success: true,
    changesetPath: relChangesetPath,
    changeset: relChangesetPath,
    status: overallStatus,
    models: modelsTransitionMap,
    appliedCount: cleanAppliedCount,
    conflictedCount: conflictedChangeIds.length,
    ...(recordedVerdicts > 0 ? { recordedVerdicts } : {}),
    ...(acceptedWarnings > 0 ? { acceptedWarnings } : {}),
    ...(producedArtifacts.length > 0 ? { producedArtifacts } : {}),
    // A partial apply must not read as a clean success: every dropped change is
    // named here, with the conflict code that dropped it. `appliedCount` alone
    // is not a report of loss.
    ...(conflictErrors.length > 0 ? { errors: conflictErrors } : {}),
    model: loadedModels.size === 1 ? loadedModels.values().next().value?.model : undefined,
    newPath: loadedModels.size === 1 ? loadedModels.values().next().value?.filePath : undefined,
    ...(createdModelIds.length > 0 ? { createdModels: createdModelIds } : {}),
    ...(hydratedBlueprints.length > 0 ? { hydratedBlueprints } : {}),
    ...(removedModelIds.length > 0 ? { removedModels: removedModelIds } : {}),
    ...(removalLeftovers.length > 0 ? { warnings: removalLeftovers } : {}),
  }
}
