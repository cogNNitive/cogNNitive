import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureStart, procedureRecord } from '../src/tools/procedure-record.js'
import { procedureState } from '../src/tools/procedure-state.js'
import { applyChange } from '../src/tools/apply-change.js'
import { writeProposedChangeset } from '../src/tools/propose-changeset.js'

/**
 * `call::` in the runner: the state of a step that calls a procedure names the call and the id
 * `procedure_start` takes (or the call slug itself), a called run is listed on the step that
 * called it, and the message a finished called run returns addresses whoever performs the
 * calling step. Run over the TestLab invoice scenario, whose calls mix person and agent steps.
 */

const SLOW = { timeout: 120_000 }
const LAB = join(import.meta.dirname!, '..', '..', '..', '..', 'test', 'fixtures', 'testlab')

let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-procedure-call-')))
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
interface State extends Result {
  step: {
    slug: string
    call?: { slug: string; procedure?: string }
    called_runs?: Array<{ run: string; status: string }>
  } | null
  caller?: string
  handoff_message?: string
}
const stateOf = async (run: string) => ok((await procedureState(root, { run })) as Result) as State

/** What a console sends: the person's field values, applied as one changeset. */
async function fillCurrentStep(run: string): Promise<void> {
  const s = await stateOf(run)
  const fills = (s.step as { fills?: Array<{ target: string }> } | null)?.fills ?? []
  if (fills.length === 0) return
  const written = await writeProposedChangeset(root, {
    changes: fills.map((f) => ({
      op: 'update_field',
      target: f.target,
      to: 'filled',
      evidence: 'decision',
    })) as never,
    title: 'fill',
    author: 'ana',
    authorKind: 'agent',
    atomic: true,
  })
  const applied = await applyChange(root, written.path)
  if (!applied.success) throw new Error(JSON.stringify(applied.errors))
}

/** Completes the current step of a run: start (when asked) then complete. */
async function step(run: string, outcome?: string) {
  ok(await procedureRecord(root, { run, action: 'start' }))
  await fillCurrentStep(run)
  ok(await procedureRecord(root, { run, action: 'complete', ...(outcome ? { outcome } : {}) }))
}

/** The invoice scenario walked to its agent call step `invoice-check`. */
async function toAgentCallStep(): Promise<void> {
  ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
  await step('inv') // invoice-intake (person, calls admin-invoice-intake)
  await step('inv', 'correction') // invoice-resolve -> invoice-check
}

describe('step.call in procedure_state', () => {
  it('names the call and the procedure id a run of it starts with', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    const s = await stateOf('inv')
    expect(s.step).toMatchObject({
      slug: 'invoice-intake',
      call: { slug: 'admin-invoice-intake', procedure: 'testlab-sub-intake-invoice' },
    })
  })

  it('tells the person which procedure the step calls', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    const s = await stateOf('inv')
    expect(s.handoff_message).toContain('admin-invoice-intake')
    expect(s.handoff_message).toContain('testlab-sub-intake-invoice')
  })

  it('leaves a step without call:: alone', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    await step('inv')
    const s = await stateOf('inv')
    expect(s.step?.slug).toBe('invoice-resolve')
    expect(s.step).not.toHaveProperty('call')
    expect(s.step).not.toHaveProperty('called_runs')
  })
})

describe('procedure_start with a call slug', () => {
  it('starts the called procedure by its call:: slug and records the caller', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    const child = ok(
      await procedureStart(root, {
        procedure: 'admin-invoice-intake',
        run: 'inv-intake',
        caller: 'inv@invoice-intake',
      }),
    )
    expect(child).toMatchObject({ ok: true })
    const s = await stateOf('inv-intake')
    expect(s.caller).toBe('inv@invoice-intake')
  })

  it('still resolves a procedure id first', SLOW, async () => {
    const r = await procedureStart(root, { procedure: 'testlab-sub-intake-invoice', run: 'by-id' })
    expect(r).toMatchObject({ ok: true })
  })

  it('refuses a slug no procedure carries', SLOW, async () => {
    const r = await procedureStart(root, { procedure: 'no-such-call', run: 'x' })
    expect(r).toMatchObject({ ok: false, code: 'PROCEDURE_NOT_FOUND' })
  })
})

describe('called_runs on the calling step', () => {
  it('lists a called run with its status and follows it to completion', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(
      await procedureStart(root, {
        procedure: 'admin-invoice-intake',
        run: 'inv-intake',
        caller: 'inv@invoice-intake',
      }),
    )
    expect((await stateOf('inv')).step?.called_runs).toEqual([
      { run: 'inv-intake', status: 'open' },
    ])
    await step('inv-intake') // extract-invoice
    await step('inv-intake') // confirm-invoice
    ok(await procedureRecord(root, { run: 'inv-intake', action: 'finish', outcome: 'completed' }))
    expect((await stateOf('inv')).step?.called_runs).toEqual([
      { run: 'inv-intake', status: 'completed' },
    ])
  })
})

describe('the return message of a finished called run', () => {
  async function finishedChild(parentStep: string, child: string, childSlug: string) {
    ok(
      await procedureStart(root, {
        procedure: childSlug,
        run: child,
        caller: `inv@${parentStep}`,
      }),
    )
    for (;;) {
      const s = await stateOf(child)
      if (!s.step) break
      await step(child)
    }
    ok(await procedureRecord(root, { run: child, action: 'finish', outcome: 'completed' }))
    return stateOf(child)
  }

  it('sends a person back to their step with the console link', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    const s = await finishedChild('invoice-intake', 'inv-intake', 'admin-invoice-intake')
    expect(s.handoff_message).toContain('Go back to that step')
    expect(s.handoff_message).toContain('inv@invoice-intake')
    expect(s.handoff_message).toContain('focus=inv&')
  })

  it('tells the agent to complete an agent step itself', SLOW, async () => {
    await toAgentCallStep()
    const s = await finishedChild('invoice-check', 'inv-recon', 'admin-invoice-reconcile')
    expect(s.handoff_message).toContain('inv@invoice-check')
    expect(s.handoff_message).toMatch(/agent/i)
    expect(s.handoff_message).toContain('procedure_record')
    expect(s.handoff_message).not.toContain('Go back to that step')
  })
})
