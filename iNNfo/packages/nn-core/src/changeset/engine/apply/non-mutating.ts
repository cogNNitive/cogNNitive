/** The ops that record a fact without mutating a model. */

/**
 * Ops that record a fact without mutating a model. `review_gate` is such an op
 * (changeset-review-gate "A verdict-only changeset does not touch the model"): the
 * verdict is published by its changeset, never written into the model file.
 */
const NON_MUTATING_OPS: ReadonlySet<string> = new Set(['comment', 'review_gate', 'accept_warnings'])
export const isNonMutating = (op: string): boolean => NON_MUTATING_OPS.has(op)
