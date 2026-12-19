import { describe, expect, it } from 'vitest'
import type { LoggedChange } from '../changelog/index.js'
import { foldRun, previousStepOf, procedureGraph, runCompletionsOf } from './index.js'
import type { RunModel, StepRow } from './index.js'
import { REVIEW_MD, parse } from './fixtures.js'

const review = procedureGraph(parse(REVIEW_MD))

const step = (over: Partial<StepRow> = {}): StepRow => ({
  status: 'pending',
  attempt: 0,
  inputs: {},
  ...over,
})

function run(over: Partial<RunModel> = {}): RunModel {
  return {
    state: 'open',
    seq: 1,
    procedure: 'review',
    defRev: 'V_1-0-0',
    params: {},
    steps: {},
    artifacts: {},
    inputs: {},
    attempts: {},
    ...over,
  }
}

const previousOf = (model: RunModel, graph = review) =>
  previousStepOf(graph, model, foldRun(graph, model, { defRev: 'V_1-0-0' }))

describe('previousStepOf', () => {
  it('is absent for the first step', () => {
    expect(previousOf(run())).toBeUndefined()
  })

  it('names the decision a person took and the target the walk went on to', () => {
    const decided = run({
      steps: {
        draft: step({ status: 'done', attempt: 1 }),
        review: step({ status: 'done', attempt: 1, outcome: 'decline', next: 'rework' }),
      },
    })
    expect(previousOf(decided)).toEqual({
      step: 'review',
      outcome: 'decline',
      completedBy: 'human',
    })
  })

  it('takes the step the walk actually traversed when several lead to the current one', () => {
    // `publish` is reachable only from `review`; `rework` only from `review` too, so the walked
    // predecessor of whichever the decision chose is `review`, never the other branch.
    const approved = run({
      steps: {
        draft: step({ status: 'done', attempt: 1 }),
        review: step({ status: 'done', attempt: 1, outcome: 'approve', next: 'publish' }),
      },
    })
    expect(previousOf(approved)?.step).toBe('review')
    expect(previousOf(approved)?.outcome).toBe('approve')
  })

  it('reports no outcome for a step with a single way on', () => {
    const drafted = run({ steps: { draft: step({ status: 'done', attempt: 1 }) } })
    expect(previousOf(drafted)).toEqual({ step: 'draft', completedBy: 'agent' })
  })

  it('falls back to the target taken when a branching step reported no outcome', () => {
    const picked = run({
      steps: {
        draft: step({ status: 'done', attempt: 1 }),
        review: step({ status: 'done', attempt: 1, next: 'rework' }),
      },
    })
    expect(previousOf(picked)).toMatchObject({ step: 'review', outcome: 'rework' })
  })

  it('carries the completion time only when the log supplied it', () => {
    const decided = run({
      steps: {
        draft: step({ status: 'done', attempt: 1 }),
        review: step({ status: 'done', attempt: 1, outcome: 'approve', next: 'publish' }),
      },
    })
    expect(previousOf(decided)).not.toHaveProperty('completedAt')
    expect(
      previousOf({ ...decided, completedAt: { review: '2026-01-02T03:04:05.000Z' } }),
    ).toMatchObject({ completedAt: '2026-01-02T03:04:05.000Z' })
  })

  it('is absent once the walk finished: there is no current step', () => {
    const finished = run({
      steps: {
        draft: step({ status: 'done', attempt: 1 }),
        review: step({ status: 'done', attempt: 1, outcome: 'decline', next: 'rework' }),
        rework: step({ status: 'done', attempt: 1 }),
      },
    })
    expect(previousOf(finished)).toBeUndefined()
  })

  it('is absent after a call step: a call return belongs to called_runs', () => {
    const calling = procedureGraph(parse(REVIEW_MD))
    // The same graph with the draft step declared as a call.
    calling.steps['draft'] = { ...calling.steps['draft']!, call: 'some-procedure' }
    const afterCall = run({ steps: { draft: step({ status: 'done', attempt: 1 }) } })
    expect(previousOf(afterCall, calling)).toBeUndefined()
  })

  it('names the outcome of a call step that also decided', () => {
    const calling = procedureGraph(parse(REVIEW_MD))
    calling.steps['draft'] = { ...calling.steps['draft']!, call: 'some-procedure' }
    const afterCall = run({
      steps: { draft: step({ status: 'done', attempt: 1, outcome: 'approve' }) },
    })
    expect(previousOf(afterCall, calling)).toMatchObject({ step: 'draft', outcome: 'approve' })
  })

  it('folds a run that carries no completion info at all (an old state)', () => {
    const old = run({
      steps: { draft: step({ status: 'done', attempt: 1 }) },
    })
    expect(old.completedAt).toBeUndefined()
    const state = foldRun(review, old, { defRev: 'V_1-0-0' })
    expect(state.currentStep).toBe('review')
    expect(previousStepOf(review, old, state)).toEqual({ step: 'draft', completedBy: 'agent' })
  })
})

describe('runCompletionsOf', () => {
  let n = 0
  const change = (target: string, to: string, over: Partial<LoggedChange> = {}): LoggedChange => ({
    id: `c${n++}`,
    changeset: 'changes/a_changes_NN.md',
    index: 0,
    status: 'applied',
    changesetStatus: 'applied',
    op: 'update_field',
    target,
    to,
    applied: true,
    appliedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  })

  it('reads when each step last became done, the latest completion of a looped step winning', () => {
    const out = runCompletionsOf(
      [
        change('r1@draft&status', 'done', { appliedAt: '2026-01-01T00:00:00.000Z' }),
        change('r1@draft&status', 'pending'),
        change('r1@draft&status', 'done', { appliedAt: '2026-01-03T00:00:00.000Z' }),
        change('r1@review&status', 'active'),
      ],
      'r1',
    )
    expect(out).toEqual({ draft: '2026-01-03T00:00:00.000Z' })
  })

  it('ignores another run and a change that never applied', () => {
    const out = runCompletionsOf(
      [
        change('r10@draft&status', 'done'),
        change('r1@draft&status', 'done', { applied: false, status: 'conflict' }),
      ],
      'r1',
    )
    expect(out).toEqual({})
  })
})
