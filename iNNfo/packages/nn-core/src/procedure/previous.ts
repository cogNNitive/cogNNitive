import { unitOf, type LoggedChange } from '../changelog/index.js'
import type { Executor, ProcedureGraph, RunModel, RunState } from './types.js'

/**
 * The step the walk came from when it reached the current one, with what its completion chose.
 * Derived, never stored: the fold's path and the step rows say which step was left and how, the
 * change log says when.
 */
export interface PreviousStep {
  step: string
  /**
   * What the previous step chose: the outcome it reported or, on a step that branches without
   * reporting one, the target the walk took. Absent for a step with a single way on.
   */
  outcome?: string
  /** Who performs the previous step, so who completed it. */
  completedBy: Executor
  /** `applied_at` of the change that completed it, when the caller supplied the change log's view. */
  completedAt?: string
}

/**
 * The previous step of the current one, or undefined when there is none to name.
 *
 * It is the step before the current one on the walked path, so with several steps leading to the
 * current one it is the one the run actually traversed, resolved by the same `next` choice the
 * fold walks with (`step.next`, or the only edge). It is absent for the first step, for a step the
 * walk has not reached through a completed step, and for a step entered after a plain `call::` step:
 * a call return belongs to the called run's information (`called_runs`), not to a step's choice.
 * A call step that also decided (it reports an outcome, or branches) names that outcome like any step.
 *
 * A loop's back-edge reopens the span it returns to and clears its rows, so a step re-entered
 * through a back-edge reports the step the walk reaches it from first.
 */
export function previousStepOf(
  graph: ProcedureGraph,
  run: Pick<RunModel, 'completedAt'>,
  state: Pick<RunState, 'currentStep' | 'path' | 'steps'>,
): PreviousStep | undefined {
  const current = state.currentStep
  if (current === null) return undefined
  const at = state.path.indexOf(current)
  if (at <= 0) return undefined
  const slug = state.path[at - 1]!
  const def = graph.steps[slug]
  const row = state.steps[slug]
  if (!def || !row || row.status !== 'done') return undefined
  const taken = row.next ?? (def.next.length === 1 ? def.next[0] : undefined)
  if (taken !== current) return undefined
  const outcome = row.outcome ?? (def.next.length > 1 ? taken : undefined)
  // A plain call step chose nothing: the called run's information is `called_runs`. A call step
  // that also decided did choose, so its outcome is passed on like any other step's.
  if (def.call !== undefined && outcome === undefined) return undefined
  const completedAt = run.completedAt?.[slug]
  return {
    step: slug,
    ...(outcome !== undefined ? { outcome } : {}),
    completedBy: def.executor,
    ...(completedAt !== undefined ? { completedAt } : {}),
  }
}

/**
 * When each step of a run was last completed, from the run model's change log: step slug -> the
 * `applied_at` of the latest applied change that set the step row's `status` to `done`. A step
 * with no such change is absent. Pure: the caller passes the log's changes (`ChangeLog.all`) in
 * canonical order, so a later completion of a looped step replaces an earlier one.
 */
export function runCompletionsOf(
  changes: readonly LoggedChange[],
  runId: string,
): Record<string, string> {
  const prefix = `${runId}@`
  const out: Record<string, string> = {}
  for (const change of changes) {
    if (!change.applied || change.to !== 'done' || change.appliedAt === undefined) continue
    const unit = unitOf(change)
    if (!unit.startsWith(prefix) || !unit.endsWith('&status')) continue
    const step = unit.slice(prefix.length, unit.length - '&status'.length)
    if (step === '' || step.includes('&') || step.includes('@')) continue
    out[step] = change.appliedAt
  }
  return out
}
