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
      // A decision step needs the person's outcome: take the first labelled edge.
      const edges = (await procedureState(root, { run: child })) as unknown as {
        allowedNext: Array<{ guard: { kind: string; token?: string } }>
      }
      const token = edges.allowedNext.length > 1 ? edges.allowedNext[0]!.guard.token : undefined
      await step(child, token)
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

  it('names the calling procedure and step title before the raw id', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    const s = await finishedChild('invoice-intake', 'inv-intake', 'admin-invoice-intake')
    const message = s.handoff_message ?? ''
    expect(message).toContain('called by **Process Supplier Invoice › Intake invoice**')
    // The address stays beside the names for whoever needs it, after them.
    expect(message.indexOf('Intake invoice')).toBeLessThan(message.indexOf('inv@invoice-intake'))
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

describe('the parent handoff follows the called runs', () => {
  const startChild = (run = 'inv-intake', extra: Record<string, unknown> = {}) =>
    procedureStart(root, {
      procedure: 'admin-invoice-intake',
      run,
      caller: 'inv@invoice-intake',
      ...extra,
    })

  it('addresses the person only when a human call step has no called run yet', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    const message = (await stateOf('inv')).handoff_message ?? ''
    expect(message).toContain('admin-invoice-intake')
    expect(message).toContain('console')
    expect(message).not.toContain('procedure_start')
    expect(message).not.toContain('caller `')
  })

  it('says it is waiting on an open called run and whose turn it is', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await startChild())
    const message = (await stateOf('inv')).handoff_message ?? ''
    expect(message).toContain('waiting on **inv-intake** (open, its turn: agent)')
    expect(message).not.toContain('procedure_start')
  })

  it(
    'names the procedure as the console button does, with the call slug beside it',
    SLOW,
    async () => {
      ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
      const message = (await stateOf('inv')).handoff_message ?? ''
      expect(message).toContain('(Run Intake Invoice)')
      expect(message).toContain('**Intake Invoice**')
      expect(message).toContain('`admin-invoice-intake`')
      expect(message).not.toContain('(Run admin-invoice-intake)')
      // The state's `step.call` keeps its two fields: the display name is for the text only.
      expect((await stateOf('inv')).step?.call).toEqual({
        slug: 'admin-invoice-intake',
        procedure: 'testlab-sub-intake-invoice',
      })
    },
  )

  it(
    "does not call it the person's turn while the called run waits on the agent",
    SLOW,
    async () => {
      ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
      ok(await startChild())
      const message = (await stateOf('inv')).handoff_message ?? ''
      expect(message).not.toContain('It is your turn')
      expect(message).toContain("the agent's turn")
      expect(message).toContain('**inv-intake**')
    },
  )

  it("says it is the person's turn in the called run when it waits on one", SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await startChild())
    await step('inv-intake') // extract-invoice (agent) -> confirm-invoice (person)
    const message = (await stateOf('inv')).handoff_message ?? ''
    expect(message).toContain('It is your turn in the called run **inv-intake**')
  })

  it('names the person when the called run waits on one', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await startChild())
    await step('inv-intake') // extract-invoice (agent) -> confirm-invoice (person)
    expect((await stateOf('inv')).handoff_message).toContain('(open, its turn: person)')
  })

  it('tells the person to finish the step once the called run completed', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await startChild())
    await step('inv-intake')
    await step('inv-intake')
    ok(await procedureRecord(root, { run: 'inv-intake', action: 'finish', outcome: 'completed' }))
    const message = (await stateOf('inv')).handoff_message ?? ''
    expect(message).toContain('called run **inv-intake** completed: finish this step')
    expect(message).not.toContain('procedure_start')
  })

  it('offers the call again once the only called run was cancelled', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await startChild())
    ok(await procedureRecord(root, { run: 'inv-intake', action: 'cancel' }))
    const message = (await stateOf('inv')).handoff_message ?? ''
    expect(message).not.toContain('waiting on')
    expect(message).toContain('admin-invoice-intake')
  })
})

describe('procedure_start refuses a second open caller for the same step', () => {
  const start = (run: string, extra: Record<string, unknown> = {}) =>
    procedureStart(root, {
      procedure: 'admin-invoice-intake',
      run,
      caller: 'inv@invoice-intake',
      ...extra,
    })

  it('returns DUPLICATE_CALLER naming the open run', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await start('first'))
    const second = (await start('second')) as Result
    expect(second).toMatchObject({ ok: false, code: 'DUPLICATE_CALLER' })
    expect(JSON.stringify(second)).toContain('first')
    expect(JSON.stringify(second)).toContain('allow_duplicate_caller')
    expect(await procedureState(root, { run: 'second' })).toMatchObject({
      ok: false,
      code: 'RUN_NOT_FOUND',
    })
  })

  it('starts the second run when allow_duplicate_caller is true', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await start('first'))
    ok(await start('second', { allow_duplicate_caller: true }))
    expect((await stateOf('inv')).step?.called_runs).toHaveLength(2)
  })

  it('does not count a cancelled or completed called run as open', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await start('first'))
    ok(await procedureRecord(root, { run: 'first', action: 'cancel' }))
    ok(await start('second'))
    await step('second')
    await step('second')
    ok(await procedureRecord(root, { run: 'second', action: 'finish', outcome: 'completed' }))
    ok(await start('third'))
  })

  it('does not refuse a different procedure called by the same step', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(await start('first'))
    ok(
      await procedureStart(root, {
        procedure: 'testlab-sub-approve-invoice',
        run: 'other',
        caller: 'inv@invoice-intake',
      }),
    )
  })
})

describe('CALL_NOT_RUN: completing a call step that never ran its call', () => {
  const recordOf = async (run: string, action: string, extra: Record<string, unknown> = {}) =>
    ok(await procedureRecord(root, { run, action, ...extra })) as Result & {
      warnings?: Array<{ code: string; message: string }>
    }

  it('warns, and the completion still succeeds, with zero called runs', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    await recordOf('inv', 'start')
    await fillCurrentStep('inv')
    const done = await recordOf('inv', 'complete')
    expect(done.warnings).toEqual([
      expect.objectContaining({
        code: 'CALL_NOT_RUN',
        message: expect.stringContaining('admin-invoice-intake'),
      }),
    ])
    expect((await stateOf('inv')).step?.slug).toBe('invoice-resolve')
  })

  it('stays silent when a called run completed', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(
      await procedureStart(root, {
        procedure: 'admin-invoice-intake',
        run: 'inv-intake',
        caller: 'inv@invoice-intake',
      }),
    )
    await step('inv-intake')
    await step('inv-intake')
    ok(await procedureRecord(root, { run: 'inv-intake', action: 'finish', outcome: 'completed' }))
    await recordOf('inv', 'start')
    await fillCurrentStep('inv')
    expect((await recordOf('inv', 'complete')).warnings).toBeUndefined()
  })

  it('stays silent for a step without call::', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    await step('inv')
    await recordOf('inv', 'start')
    await fillCurrentStep('inv')
    expect((await recordOf('inv', 'complete', { outcome: 'credit' })).warnings).toBeUndefined()
  })
})
