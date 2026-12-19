import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseKnowledge, procedureGraph } from '@cognnitive/nn-core'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { procedureState } from '../src/tools/procedure-state.js'

/**
 * The TestLab administrative procedures keep the person's choice: every step whose prose offers
 * approve / reject / return (or confirm / correction) is a decision with one labelled edge per
 * outcome, so the console renders one button per outcome instead of a lone "Mark as done".
 */

const SLOW = { timeout: 120_000 }
const LAB = join(import.meta.dirname!, '..', '..', '..', '..', 'test', 'fixtures', 'testlab')
const PROCEDURES = join(LAB, 'procedures')

const graphOfFile = (file: string) =>
  procedureGraph(parseKnowledge(readFileSync(join(PROCEDURES, file), 'utf-8')))

const adminFiles = readdirSync(PROCEDURES).filter((f) => /^TestLab_(admin|sub)_/.test(f))

describe('TestLab admin procedures lint clean', () => {
  it.each(adminFiles)('%s has no error and no HUMAN_STEP_WITHOUT_FORM', (file) => {
    const diagnostics = graphOfFile(file).diagnostics
    expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([])
    expect(diagnostics.filter((d) => d.code === 'HUMAN_STEP_WITHOUT_FORM')).toEqual([])
  })
})

describe('the person choices are decisions with labelled edges', () => {
  const cases: Array<[string, string, string[]]> = [
    [
      'TestLab_sub_approve_invoice_procedures_NN.md',
      'record-payment-decision',
      ['ready', 'reject', 'return'],
    ],
    [
      'TestLab_sub_reconcile_invoice_procedures_NN.md',
      'confirm-adjustment',
      ['confirm', 'correction'],
    ],
    ['TestLab_admin_travel_procedures_NN.md', 'travel-approve', ['approve', 'reject', 'return']],
    ['TestLab_admin_handover_procedures_NN.md', 'invoice-approval', ['ready', 'reject', 'return']],
    [
      'TestLab_admin_purchase_procedures_NN.md',
      'purchase-authorize',
      ['approve', 'reject', 'correction'],
    ],
    [
      'TestLab_sub_approve_purchase_procedures_NN.md',
      'record-purchase-decision',
      ['approve', 'reject', 'correction'],
    ],
    [
      'TestLab_sub_approve_travel_procedures_NN.md',
      'record-travel-decision',
      ['approve', 'reject', 'return'],
    ],
  ]
  it('purchase-select declares the supplier names with their own case', () => {
    const step = graphOfFile('TestLab_admin_purchase_procedures_NN.md').steps['purchase-select']!
    const tokens = step.edges.flatMap((e) => (e.guard.kind === 'outcome' ? [e.guard.token] : []))
    expect(tokens).toEqual(['KeyCo', 'OfficeHub', 'TypingWorks'])
  })

  it.each(cases)('%s: %s', (file, slug, outcomes) => {
    const step = graphOfFile(file).steps[slug]!
    expect(step.stepType).toBe('decision')
    expect(step.executor).toBe('human')
    const tokens = step.edges.flatMap((e) => (e.guard.kind === 'outcome' ? [e.guard.token] : []))
    expect(tokens).toEqual(outcomes)
  })
})

describe('the decisions run', () => {
  let root: string
  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-testlab-decisions-')))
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
  const ok = <T extends { ok: boolean; code?: string }>(r: T): T => {
    if (!r.ok) throw new Error(`expected ok, got ${r.code}: ${JSON.stringify(r)}`)
    return r
  }

  it('the payment decision takes the chosen outcome and the run completes', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-sub-approve-invoice', run: 'pay' }))
    ok(await procedureRecord(root, { run: 'pay', action: 'start' }))
    ok(await procedureRecord(root, { run: 'pay', action: 'complete' }))
    ok(await procedureRecord(root, { run: 'pay', action: 'start' }))
    const state = ok(await procedureState(root, { run: 'pay' }))
    expect(state.step).toMatchObject({ slug: 'record-payment-decision' })
    expect(state.allowedNext).toHaveLength(3)
    ok(await procedureRecord(root, { run: 'pay', action: 'complete', outcome: 'return' }))
    expect(
      (await procedureState(root, { run: 'pay' })) as { state: { currentStep: string } },
    ).toMatchObject({
      state: { currentStep: 'close-payment-decision' },
    })
    ok(await procedureRecord(root, { run: 'pay', action: 'start' }))
    ok(await procedureRecord(root, { run: 'pay', action: 'complete' }))
    ok(await procedureRecord(root, { run: 'pay', action: 'finish', outcome: 'completed' }))
  })
})
