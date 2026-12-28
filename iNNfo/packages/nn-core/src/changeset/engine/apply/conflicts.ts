/** The all-conflicted exit and the conflict annotations. */
import { writeFile } from 'node:fs/promises'
import { isNonMutating } from './non-mutating.js'
import { altersNormativeLines } from './immutability.js'
import { recordedDocument } from './set-fields.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** D10: nothing is written when every actionable change conflicts. */
export async function resolveConflicts(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const {
    dryRun,
    resolvedChangesetPath,
    changesetStem,
    relChangesetPath,
    rawChangeset,
    csDoc,
    writeBack,
    recordedIdOf,
    cleanSubset,
    conflictedSubset,
    conflictDiagnostics,
  } = ctx

  // All-Conflicted Exit Guard (D10): Zero model writes, zero snapshots
  const actionableClean = cleanSubset.filter((c) => !isNonMutating(c.op))
  if (actionableClean.length === 0 && conflictedSubset.length > 0) {
    for (const change of csDoc.changes) {
      if (isNonMutating(change.op)) continue
      change.status = 'conflict'
      const diag = conflictDiagnostics.get(change.id)
      change.resolution = diag ? diag.message : change.resolution || 'Precondition failed'
    }
    csDoc.frontmatter.status = 'conflict'
    csDoc.frontmatter.applied_at = new Date().toISOString()
    csDoc.frontmatter.batch = changesetStem
    const serializedCs = writeBack(recordedDocument(ctx))
    if (altersNormativeLines(rawChangeset, serializedCs)) {
      return {
        success: false,
        changesetPath: relChangesetPath,
        status: 'rejected',
        models: {},
        appliedCount: 0,
        errors: [
          {
            path: relChangesetPath,
            message:
              'PROPOSAL_IMMUTABILITY_VIOLATION: the write-back would alter a normative line of a change block',
            code: 'PROPOSAL_IMMUTABILITY_VIOLATION',
          },
        ],
      }
    }
    if (!dryRun) await writeFile(resolvedChangesetPath, serializedCs, 'utf-8')

    return {
      success: false,
      changesetPath: relChangesetPath,
      changeset: relChangesetPath,
      status: 'conflict',
      models: {},
      appliedCount: 0,
      conflictedCount: new Set(conflictedSubset.map((c) => recordedIdOf(c.id))).size,
      errors: Array.from(conflictDiagnostics.values()).map((d) => ({
        path: relChangesetPath,
        message: d.message,
        code: d.code,
      })),
    }
  }

  // Mark conflicted changes with conflict annotations
  for (const change of conflictedSubset) {
    change.status = 'conflict'
    const diag = conflictDiagnostics.get(change.id)
    change.resolution = diag ? diag.message : change.resolution || 'Precondition failed'
  }
}
