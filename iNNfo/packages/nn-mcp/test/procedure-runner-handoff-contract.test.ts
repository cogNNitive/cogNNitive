import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureStart, procedureRecord } from '../src/tools/procedure-record.js'
import { procedureState } from '../src/tools/procedure-state.js'

/**
 * The data the console reads off a procedure run (issue #1737, round 7): who paused a run, when
 * and why; a call+decision step whose outcome disagrees with the one its called run decided; and
 * what a caller whose called run was cancelled must do next. Over the TestLab invoice scenario.
 */

const SLOW = { timeout: 120_000 }
const LAB = join(import.meta.dirname!, '..', '..', '..', '..', 'test', 'fixtures', 'testlab')

let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-runner-handoff-contract-')))
  cpSync(LAB, root, { recursive: true })
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  process.env.INNFO_GLOBAL_DIR = join(root, '.global')
  process.env.INNFO_SKILLS_DIR = join(root, '.skills')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
})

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

interface Warning {
  code: string
  message: string
  details?: Record<string, unknown>
}
interface View extends Result {
  state: {
    pause?: { by: string; at: string; reason?: string } | null
    steps: Record<string, { decisionMismatch?: Mismatch | null }>
  }
  step: {
    slug: string
    called_runs?: Array<{ run: string; status: string }>
    call_hint?: string
  } | null
  handoff_message?: string
  warnings?: Warning[]
}
interface Mismatch {
  stepOutcome: string
  calledOutcome: string
  calledRun: string
}
const stateOf = async (run: string) => ok((await procedureState(root, { run })) as Result) as View
const rec = async (args: Record<string, unknown>) =>
  ok((await procedureRecord(root, args)) as Result) as View

describe('pause carries who, when and why', () => {
  it(
    'stores the reason with the author and time and exposes them as state.pause',
    SLOW,
    async () => {
      ok(await procedureStart(root, { procedure: 'admin-invoice-approval', run: 'ap' }))
      expect((await stateOf('ap')).state.pause ?? null).toBeNull()
      await rec({ run: 'ap', action: 'pause', actor: 'ana', reason: 'Waiting for the vendor' })
      const paused = await stateOf('ap')
      expect(paused.state.pause).toMatchObject({ by: 'ana', reason: 'Waiting for the vendor' })
      expect(paused.state.pause?.at).toMatch(/^\d{4}-\d{2}-\d{2}T/)
      await rec({ run: 'ap', action: 'resume' })
      expect((await stateOf('ap')).state.pause ?? null).toBeNull()
    },
  )

  it('exposes a pause recorded without a reason', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'admin-invoice-approval', run: 'ap' }))
    await rec({ run: 'ap', action: 'pause', actor: 'ana' })
    const pause = (await stateOf('ap')).state.pause
    expect(pause).toMatchObject({ by: 'ana' })
    expect(pause).not.toHaveProperty('reason')
  })

  it(
    'names who, when and why in the refusal of a write on a paused run, in plain words',
    SLOW,
    async () => {
      ok(await procedureStart(root, { procedure: 'admin-invoice-approval', run: 'ap' }))
      await rec({ run: 'ap', action: 'pause', actor: 'ana', reason: 'Waiting for the vendor' })
      const refused = (await procedureRecord(root, { run: 'ap', action: 'start' })) as Result
      expect(refused.ok).toBe(false)
      expect(refused.code).toBe('RUN_PAUSED')
      const text = JSON.stringify(refused)
      expect(text).toMatch(/paused by ana at \d{4}-\d{2}-\d{2}T/)
      expect(text).toContain('Waiting for the vendor')
      // No nested parentheses in the sentence the person reads.
      expect(String(refused.message ?? refused.detail ?? '')).not.toMatch(/\([^)]*\(/)
    },
  )
})

/** The parent walked to the call+decision step `invoice-approval`; its called run is `child`. */
async function atApproval(child: boolean): Promise<void> {
  ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
  await rec({ run: 'inv', action: 'complete' }) // invoice-intake
  await rec({ run: 'inv', action: 'complete', outcome: 'credit' }) // invoice-resolve
  await rec({ run: 'inv', action: 'complete' }) // invoice-check
  if (child)
    ok(
      await procedureStart(root, {
        procedure: 'admin-invoice-approval',
        run: 'appr',
        caller: 'inv@invoice-approval',
      }),
    )
}

async function decideChild(outcome: string): Promise<void> {
  await rec({ run: 'appr', action: 'complete' }) // check-payment-details
  await rec({ run: 'appr', action: 'complete', outcome }) // record-payment-decision
  await rec({ run: 'appr', action: 'complete' }) // close-payment-decision
  await rec({ run: 'appr', action: 'finish', outcome: 'completed' })
}

describe('DECISION_MISMATCH', () => {
  it(
    'warns when the caller decides differently from its called run, and folds a marker',
    SLOW,
    async () => {
      await atApproval(true)
      await decideChild('ready')
      const done = await rec({ run: 'inv', action: 'complete', outcome: 'reject' })
      const warning = done.warnings?.find((w) => w.code === 'DECISION_MISMATCH')
      expect(warning).toBeDefined()
      expect(warning?.message).toContain('reject')
      expect(warning?.message).toContain('ready')
      expect(warning?.message).toContain('appr')
      // The completion stands: the warning never blocks.
      const s = await stateOf('inv')
      expect(s.state.steps['invoice-approval']?.decisionMismatch).toEqual({
        stepOutcome: 'reject',
        calledOutcome: 'ready',
        calledRun: 'appr',
      })
    },
  )

  it('stays quiet when both runs decided the same outcome', SLOW, async () => {
    await atApproval(true)
    await decideChild('reject')
    const done = await rec({ run: 'inv', action: 'complete', outcome: 'reject' })
    expect((done.warnings ?? []).map((w) => w.code)).not.toContain('DECISION_MISMATCH')
    const s = await stateOf('inv')
    expect(s.state.steps['invoice-approval']?.decisionMismatch ?? null).toBeNull()
  })

  it('stays quiet when the called run never completed', SLOW, async () => {
    await atApproval(false)
    const done = await rec({ run: 'inv', action: 'complete', outcome: 'reject' })
    expect((done.warnings ?? []).map((w) => w.code)).not.toContain('DECISION_MISMATCH')
  })
})

describe('a called run that was cancelled', () => {
  it('shows the cancelled status and says what to do next', SLOW, async () => {
    await atApproval(true)
    await rec({ run: 'appr', action: 'cancel' })
    const s = await stateOf('inv')
    expect(s.step?.slug).toBe('invoice-approval')
    expect(s.step?.called_runs).toEqual([{ run: 'appr', status: 'cancelled' }])
    expect(s.step?.call_hint).toMatch(/cancelled/)
    expect(s.step?.call_hint).toMatch(/start a new/i)
    expect(s.step?.call_hint).toMatch(/cancel this run/i)
    // The person's handoff says the same.
    expect(s.handoff_message).toMatch(/cancelled/)
  })
})
