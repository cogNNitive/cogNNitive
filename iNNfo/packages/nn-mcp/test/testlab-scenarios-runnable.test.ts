import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureStart } from '../src/tools/procedure-record.js'
import { applyChange } from '../src/tools/apply-change.js'

/**
 * The TestLab administrative scenarios must be runnable as shipped: runnable procedures live in
 * `<domain>/procedures/*_procedures_NN.md`, and the fixture's spec chain must let a model-field
 * edit through the write policy.
 */

const SLOW = { timeout: 120_000 }
const LAB = join(import.meta.dirname!, '..', '..', '..', '..', 'test', 'fixtures', 'testlab')

const SCENARIOS = [
  ['testlab-admin-handover', 'TestLab_admin_handover_procedures_NN.md'],
  ['testlab-admin-travel', 'TestLab_admin_travel_procedures_NN.md'],
  ['testlab-admin-purchase', 'TestLab_admin_purchase_procedures_NN.md'],
] as const

let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-testlab-runnable-')))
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

describe('TestLab administrative scenarios are runnable', () => {
  it.each(SCENARIOS)(
    'procedure_start of %s succeeds by id and by path',
    SLOW,
    async (slug, file) => {
      const byId = await procedureStart(root, { procedure: slug, run: `by-id-${slug}` })
      expect(byId, JSON.stringify(byId)).toMatchObject({ ok: true })
      const byPath = await procedureStart(root, {
        procedure: `procedures/${file}`,
        run: `by-path-${slug}`,
      })
      expect(byPath, JSON.stringify(byPath)).toMatchObject({ ok: true })
    },
  )

  it('every sub procedure file resolves for procedure_start by its id', SLOW, async () => {
    const { readdirSync } = await import('node:fs')
    const subs = readdirSync(join(root, 'procedures')).filter((f) => f.startsWith('TestLab_sub_'))
    expect(subs.length).toBe(10)
    for (const file of subs) {
      const id = file
        .replace(/_procedures_NN\.md$/, '')
        .replace(/_/g, '-')
        .toLowerCase()
      const r = await procedureStart(root, { procedure: id, run: `sub-${id}` })
      expect(r, `${id}: ${JSON.stringify(r)}`).toMatchObject({ ok: true })
    }
  })

  it('keeps the procedures out of kNNowledge/', async () => {
    const { readdirSync } = await import('node:fs')
    expect(
      readdirSync(join(root, 'kNNowledge')).filter((f) =>
        /^TestLab_(admin_(handover|travel|purchase)|sub_)/.test(f),
      ),
    ).toEqual([])
  })
})

describe('TestLab fixture spec chain', () => {
  it('lets a model-field edit through the write policy', SLOW, async () => {
    const r = await applyChange(root, 'TestLab_intake_TestLab', 'update_field', {
      elementName: 'Intake element',
      fieldName: 'summary',
      value: 'Intake baseline, edited in a console.',
    })
    // The write policy must resolve through the carried spec chain. Whole-model findings of the
    // fixture itself (the provenance ban on its legacy `sources::` / `citation` fields) are a
    // separate, later refusal and are not what this test guards.
    expect(JSON.stringify(r)).not.toMatch(/WRITE_POLICY_UNRESOLVED|ANCESTOR_SPEC_NOT_CARRIED/)
  })

  it('carries the runs version that knows the caller field', async () => {
    const { readFileSync } = await import('node:fs')
    const spec = readFileSync(join(root, 'specs', 'bluepriNNts', 'runs', 'spec_NN.md'), 'utf8')
    expect(spec).toMatch(/Field Definition: caller/)
    expect(
      JSON.parse(readFileSync(join(root, 'specs', 'bluepriNNts', 'runs', 'blueprint.json'), 'utf8'))
        .version,
    ).toBe('V_0-11-0')
  })
})
