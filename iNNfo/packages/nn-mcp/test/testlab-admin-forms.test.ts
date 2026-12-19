import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureStart, procedureRecord } from '../src/tools/procedure-record.js'
import { procedureState } from '../src/tools/procedure-state.js'
import { validateProcedure } from '../src/tools/validate-procedure.js'
import { applyChange } from '../src/tools/apply-change.js'
import { writeProposedChangeset } from '../src/tools/propose-changeset.js'

/**
 * The TestLab administrative scenarios ask a person for facts, so their steps declare the form
 * (`output::` + `fills::`) the console renders, and `validate_procedure` has nothing to warn about.
 */

const SLOW = { timeout: 120_000 }
const LAB = join(import.meta.dirname!, '..', '..', '..', '..', 'test', 'fixtures', 'testlab')

let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-testlab-forms-')))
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

describe('the admin scenarios validate cleanly', () => {
  it(
    'reports no person step without a form and no error in any admin procedure',
    SLOW,
    async () => {
      const files = readdirSync(join(root, 'procedures')).filter((f) =>
        /^TestLab_(admin|sub)_/.test(f),
      )
      expect(files.length).toBe(13)
      for (const file of files) {
        const r = await validateProcedure(root, { path: `procedures/${file}` })
        expect(
          r.diagnostics.filter((d) => d.severity === 'error'),
          file,
        ).toEqual([])
        expect(
          r.diagnostics.filter((d) => d.code === 'HUMAN_STEP_WITHOUT_FORM'),
          file,
        ).toEqual([])
      }
    },
  )
})

describe('a person fills the invoice facts in a form', () => {
  const send = async (changes: Array<Record<string, string>>) => {
    const written = await writeProposedChangeset(root, {
      changes: changes.map((c) => ({ ...c, evidence: 'decision' })) as never,
      title: 'send',
      author: 'ana',
      authorKind: 'agent',
      atomic: true,
    })
    const applied = await applyChange(root, written.path)
    if (!applied.success) throw new Error(JSON.stringify(applied.errors))
  }

  it('lists the fields of confirm-invoice and completes once they hold a value', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'admin-invoice-intake', run: 'intake' }))
    ok(await procedureRecord(root, { run: 'intake', action: 'start' }))
    ok(await procedureRecord(root, { run: 'intake', action: 'complete' }))
    ok(await procedureRecord(root, { run: 'intake', action: 'start' }))
    const state = ok((await procedureState(root, { run: 'intake' })) as Result) as Result & {
      step: { slug: string; fills: Array<{ field: string; filled: boolean; target: string }> }
    }
    expect(state.step.slug).toBe('confirm-invoice')
    expect(state.step.fills.map((f) => [f.field, f.filled])).toEqual([
      ['summary', false],
      ['long_description', false],
    ])

    const refused = await procedureRecord(root, { run: 'intake', action: 'complete' })
    expect(refused).toMatchObject({ ok: false, code: 'FILLS_INCOMPLETE' })

    await send(
      state.step.fills.map((f) => ({
        op: 'update_field',
        target: f.target,
        to:
          f.field === 'summary'
            ? 'Northwind Office Supplies, EUR 1,248.60, PO-8841'
            : '12 received, 13 invoiced',
      })),
    )
    expect(await procedureRecord(root, { run: 'intake', action: 'complete' })).toMatchObject({
      ok: true,
    })
    expect(
      readFileSync(join(root, 'kNNowledge', 'TestLab_admin_cases_TestLab_NN.md'), 'utf8'),
    ).toContain('12 received, 13 invoiced')
  })
})
