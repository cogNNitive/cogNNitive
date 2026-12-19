import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureStart, procedureRecord } from '../src/tools/procedure-record.js'
import { procedureState } from '../src/tools/procedure-state.js'
import { applyChange } from '../src/tools/apply-change.js'
import { writeProposedChangeset } from '../src/tools/propose-changeset.js'
import { carryMetaSpecs } from './helpers/core-blueprints'

/**
 * `step.previous` in procedure_state: the active step names the step the walk came from, what
 * that step chose (the outcome, or the target taken) and the `fills::` fields it filled, so an
 * agent step needs no run files to learn what a person decided. Derived from the run's rows and
 * the change log; nothing is stored. Over the TestLab invoice scenario (decisions, call steps) and
 * the `intake` fixture (a step with `fills::`).
 */

const SLOW = { timeout: 120_000 }
const LAB = join(import.meta.dirname!, '..', '..', '..', '..', 'test', 'fixtures', 'testlab')
const FIXTURE = join(import.meta.dirname!, 'fixtures', 'procedure-runner')
const RUNS_SPEC = join(
  import.meta.dirname!,
  '..',
  '..',
  '..',
  'specs',
  'bluepriNNts',
  'runs',
  'spec_NN.md',
)

let root: string

const useEnv = () => {
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  process.env.INNFO_GLOBAL_DIR = join(root, '.global')
  process.env.INNFO_SKILLS_DIR = join(root, '.skills')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
}

afterEach(() => {
  delete process.env.INNFO_CACHE_DIR
  delete process.env.INNFO_GLOBAL_DIR
  delete process.env.INNFO_SKILLS_DIR
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

type Result = { ok: boolean; code?: string; [key: string]: unknown }
const ok = <T extends Result>(r: T): T => {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}: ${JSON.stringify(r)}`)
  return r
}

interface Previous {
  step: string
  outcome?: string
  fills?: Record<string, string>
  completed_by: string
  completed_at?: string
  summary: string
}
interface State extends Result {
  step: { slug: string; previous?: Previous } | null
}
const stateOf = async (run: string) => ok((await procedureState(root, { run })) as Result) as State

describe('step.previous over the TestLab invoice scenario', () => {
  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-procedure-previous-')))
    cpSync(LAB, root, { recursive: true })
    useEnv()
  })

  it('names the edge a person took on a decision, not the default one', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'admin-invoice-approval', run: 'ap' }))
    ok(await procedureRecord(root, { run: 'ap', action: 'start' }))
    ok(await procedureRecord(root, { run: 'ap', action: 'complete' })) // check-payment-details
    ok(await procedureRecord(root, { run: 'ap', action: 'start' }))
    ok(await procedureRecord(root, { run: 'ap', action: 'complete', outcome: 'return' }))
    const s = await stateOf('ap')
    expect(s.step?.slug).toBe('close-payment-decision')
    expect(s.step?.previous).toMatchObject({
      step: 'record-payment-decision',
      outcome: 'return',
      completed_by: 'human',
      summary: 'Previous step record-payment-decision: return',
    })
    // The completion time comes from the change log, an ISO timestamp.
    expect(s.step?.previous?.completed_at).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('has no previous on the first step', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'admin-invoice-approval', run: 'ap' }))
    const s = await stateOf('ap')
    expect(s.step?.slug).toBe('check-payment-details')
    expect(s.step).not.toHaveProperty('previous')
  })

  it('gives an agent step after a person-completed step the same information', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'admin-invoice-approval', run: 'ap' }))
    ok(await procedureRecord(root, { run: 'ap', action: 'start' }))
    ok(await procedureRecord(root, { run: 'ap', action: 'complete' }))
    const s = await stateOf('ap')
    expect(s.step?.slug).toBe('record-payment-decision')
    expect(s.step?.previous).toMatchObject({
      step: 'check-payment-details',
      completed_by: 'agent',
    })
    // A step with a single way on reports no outcome.
    expect(s.step?.previous).not.toHaveProperty('outcome')
  })

  it('has no previous on a step entered after a call step (a call return)', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await procedureRecord(root, { run: 'inv', action: 'start' })) // invoice-intake (calls)
    ok(await procedureRecord(root, { run: 'inv', action: 'complete' }))
    const s = await stateOf('inv')
    expect(s.step?.slug).toBe('invoice-resolve')
    expect(s.step).not.toHaveProperty('previous')
  })

  it(
    'names the outcome of a call step that also decided (invoice-approval -> invoice-close)',
    SLOW,
    async () => {
      ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
      ok(await procedureRecord(root, { run: 'inv', action: 'complete' })) // invoice-intake
      ok(await procedureRecord(root, { run: 'inv', action: 'complete', outcome: 'credit' }))
      ok(await procedureRecord(root, { run: 'inv', action: 'complete' })) // invoice-check
      ok(await procedureRecord(root, { run: 'inv', action: 'complete', outcome: 'reject' }))
      const s = await stateOf('inv')
      expect(s.step?.slug).toBe('invoice-close')
      expect(s.step?.previous).toMatchObject({
        step: 'invoice-approval',
        outcome: 'reject',
        completed_by: 'human',
        summary: 'Previous step invoice-approval: reject',
      })
      expect(s.step?.previous?.completed_at).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    },
  )

  it('still names the previous step of the step that calls', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await procedureRecord(root, { run: 'inv', action: 'start' }))
    ok(await procedureRecord(root, { run: 'inv', action: 'complete' }))
    ok(await procedureRecord(root, { run: 'inv', action: 'start' }))
    ok(await procedureRecord(root, { run: 'inv', action: 'complete', outcome: 'correction' }))
    const s = await stateOf('inv')
    expect(s.step?.slug).toBe('invoice-check')
    expect(s.step?.previous).toMatchObject({ step: 'invoice-resolve', outcome: 'correction' })
  })

  it(
    'reports the same previous step in a procedure_record result, without a time',
    SLOW,
    async () => {
      ok(await procedureStart(root, { procedure: 'admin-invoice-approval', run: 'ap' }))
      ok(await procedureRecord(root, { run: 'ap', action: 'start' }))
      ok(await procedureRecord(root, { run: 'ap', action: 'complete' }))
      ok(await procedureRecord(root, { run: 'ap', action: 'start' }))
      const done = ok(
        await procedureRecord(root, { run: 'ap', action: 'complete', outcome: 'reject' }),
      )
      const step = (done as unknown as { step?: { previous?: Previous } | null }).step
      // The writers do not read the change log, so the record result has no completion time.
      expect(step?.previous).toMatchObject({ step: 'record-payment-decision', outcome: 'reject' })
      expect(step?.previous).not.toHaveProperty('completed_at')
    },
  )
})

describe('step.previous carries what the previous step filled', () => {
  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-procedure-previous-fills-')))
    cpSync(FIXTURE, root, { recursive: true })
    mkdirSync(join(root, 'specs', 'bluepriNNts', 'runs'), { recursive: true })
    cpSync(RUNS_SPEC, join(root, 'specs', 'bluepriNNts', 'runs', 'spec_NN.md'))
    carryMetaSpecs(root, RUNS_SPEC)
    writeFileSync(join(root, 'spec.md'), '# Spec\n', 'utf-8')
    useEnv()
  })

  it('passes the filled fields through, keyed by field name', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'intake', run: 'i1' }))
    ok(
      await procedureRecord(root, {
        run: 'i1',
        action: 'input',
        field: 'channel-profile',
        value: 'gog',
      }),
    )
    ok(await procedureRecord(root, { run: 'i1', action: 'start' }))
    const written = await writeProposedChangeset(root, {
      changes: [
        { op: 'update_field', target: 'i1@channel-profile&rev', to: 'r9', evidence: 'decision' },
      ] as never,
      title: 'fill',
      author: 'ana',
      authorKind: 'agent',
      atomic: true,
    })
    const applied = await applyChange(root, written.path)
    if (!applied.success) throw new Error(JSON.stringify(applied.errors))
    ok(await procedureRecord(root, { run: 'i1', action: 'complete' }))

    const s = await stateOf('i1')
    expect(s.step?.slug).toBe('use')
    expect(s.step?.previous).toMatchObject({
      step: 'ask',
      fills: { value: 'gog', rev: 'r9' },
      completed_by: 'human',
      summary: 'Previous step ask: done; filled value, rev',
    })
  })
})
