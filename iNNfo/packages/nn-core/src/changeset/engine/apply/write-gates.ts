/** The last gates before the first write. */
import { isNonMutating } from './non-mutating.js'
import { altersNormativeLines } from './immutability.js'
import { recordedDocument } from './set-fields.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** Proposal immutability (D1). */
export async function checkImmutability(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { relChangesetPath, rawChangeset, writeBack } = ctx

  // Proposal immutability (D1): the write-back must keep every normative line of every
  // change block byte-identical to the input. A difference aborts before Phase 2:
  // nothing is written and the lock is released (the surrounding finally).
  if (altersNormativeLines(rawChangeset, writeBack(recordedDocument(ctx)))) {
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
}

/** A dry run ends here. */
export async function finishDryRun(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const {
    dryRun,
    relChangesetPath,
    recordedIdOf,
    cleanSubset,
    conflictedSubset,
    conflictDiagnostics,
  } = ctx

  // A dry run ends here: everything an apply checks has passed, nothing is written.
  if (dryRun) {
    return {
      success: true,
      changesetPath: relChangesetPath,
      changeset: relChangesetPath,
      status: 'dry_run',
      models: {},
      appliedCount: cleanSubset.filter((c) => !isNonMutating(c.op)).length,
      conflictedCount: new Set(conflictedSubset.map((c) => recordedIdOf(c.id))).size,
      ...(conflictedSubset.length > 0
        ? {
            errors: conflictedSubset.map((c) => ({
              path: c.target,
              message: conflictDiagnostics.get(c.id)?.message ?? 'Precondition failed',
              code: conflictDiagnostics.get(c.id)?.code,
            })),
          }
        : {}),
    }
  }
}
