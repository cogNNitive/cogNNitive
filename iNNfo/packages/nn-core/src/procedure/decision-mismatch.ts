import type { DecisionMismatch, ProcedureGraph, RunState } from './types.js'

/**
 * The outcome a finished run decided for itself: the outcome of the last step on its walked path
 * that recorded one. Undefined when no step of the run reported an outcome.
 */
export function decidedOutcomeOf(
  graph: Pick<ProcedureGraph, 'steps'>,
  state: Pick<RunState, 'path' | 'steps'>,
): string | undefined {
  for (let i = state.path.length - 1; i >= 0; i--) {
    const slug = state.path[i]!
    if (!graph.steps[slug]) continue
    const row = state.steps[slug]
    if (row?.status === 'done' && row.outcome !== undefined) return row.outcome
  }
  return undefined
}

/**
 * The mismatch between the outcome a call step was completed with and what its called runs
 * decided, or null. A step with no outcome, or with no completed called run that decided
 * anything, has nothing to compare; a called run that decided the same outcome clears it. When
 * several completed runs decided, the step matches if any of them agrees.
 *
 * Pure: the caller passes the completed called runs with the outcome each decided.
 */
export function decisionMismatchOf(
  stepOutcome: string | undefined,
  called: ReadonlyArray<{ run: string; outcome?: string }>,
): DecisionMismatch | null {
  if (stepOutcome === undefined) return null
  const decided = called.filter((c) => c.outcome !== undefined)
  if (decided.length === 0 || decided.some((c) => c.outcome === stepOutcome)) return null
  const last = decided[decided.length - 1]!
  return { stepOutcome, calledOutcome: last.outcome!, calledRun: last.run }
}
