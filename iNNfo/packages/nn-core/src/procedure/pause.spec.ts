import { describe, expect, it } from 'vitest'
import type { LoggedChange } from '../changelog/index.js'
import { runPauseOf } from './pause.js'
import { decidedOutcomeOf, decisionMismatchOf } from './decision-mismatch.js'
import { foldRun, procedureGraph } from './index.js'
import type { RunModel } from './index.js'
import { BUILD_MD, parse } from './fixtures.js'

const status = (to: string, over: Partial<LoggedChange> = {}): LoggedChange =>
  ({
    id: `c-${to}`,
    changeset: 'changes/x.md',
    index: 0,
    status: 'applied',
    changesetStatus: 'applied',
    appliedAt: '2026-12-19T10:00:00.000Z',
    author: 'ana',
    op: 'update_field',
    target: 'r1@r1&status',
    to,
    applied: true,
    ...over,
  }) as LoggedChange

describe('runPauseOf', () => {
  it('reads who, when and why from the latest pausing change', () => {
    expect(runPauseOf([status('paused', { notes: ' waiting for the vendor ' })], 'r1')).toEqual({
      by: 'ana',
      at: '2026-12-19T10:00:00.000Z',
      reason: 'waiting for the vendor',
    })
  })

  it('has no reason key when the pause carried none, and is null after a resume', () => {
    expect(runPauseOf([status('paused')], 'r1')).not.toHaveProperty('reason')
    expect(runPauseOf([status('paused'), status('open')], 'r1')).toBeNull()
  })

  it('ignores other runs and changes that were never applied', () => {
    expect(runPauseOf([status('paused', { target: 'r2@r2&status' })], 'r1')).toBeNull()
    expect(runPauseOf([status('paused', { applied: false })], 'r1')).toBeNull()
  })
})

describe('foldRun pause', () => {
  const build = procedureGraph(parse(BUILD_MD))
  const run = (over: Partial<RunModel> = {}): RunModel => ({
    state: 'paused',
    seq: 1,
    procedure: 'build',
    defRev: 'V_1-0-0',
    params: {},
    steps: {},
    artifacts: {},
    inputs: {},
    requests: {},
    attempts: {},
    ...over,
  })

  it('passes the pause through while paused and is null otherwise', () => {
    const pause = { by: 'ana', at: '2026-12-19T10:00:00.000Z', reason: 'why' }
    expect(foldRun(build, run({ pause }), { defRev: 'V_1-0-0' }).pause).toEqual(pause)
    expect(foldRun(build, run(), { defRev: 'V_1-0-0' }).pause).toBeNull()
    expect(foldRun(build, run({ state: 'open', pause }), { defRev: 'V_1-0-0' }).pause).toBeNull()
  })
})

describe('decisionMismatchOf', () => {
  it('is null without an outcome, without a deciding called run, or when one agrees', () => {
    expect(decisionMismatchOf(undefined, [{ run: 'a', outcome: 'ready' }])).toBeNull()
    expect(decisionMismatchOf('reject', [{ run: 'a' }])).toBeNull()
    expect(decisionMismatchOf('reject', [])).toBeNull()
    expect(
      decisionMismatchOf('reject', [
        { run: 'a', outcome: 'ready' },
        { run: 'b', outcome: 'reject' },
      ]),
    ).toBeNull()
  })

  it('names the called run and what it decided', () => {
    expect(decisionMismatchOf('reject', [{ run: 'appr', outcome: 'ready' }])).toEqual({
      stepOutcome: 'reject',
      calledOutcome: 'ready',
      calledRun: 'appr',
    })
  })
})

describe('decidedOutcomeOf', () => {
  it('is the outcome of the last done step on the path that recorded one', () => {
    const graph = { steps: { a: {}, b: {}, c: {} } } as never
    const state = {
      path: ['a', 'b', 'c'],
      steps: {
        a: { status: 'done', outcome: 'x' },
        b: { status: 'done', outcome: 'ready' },
        c: { status: 'done' },
      },
    } as never
    expect(decidedOutcomeOf(graph, state)).toBe('ready')
    expect(decidedOutcomeOf(graph, { path: [], steps: {} } as never)).toBeUndefined()
  })
})
