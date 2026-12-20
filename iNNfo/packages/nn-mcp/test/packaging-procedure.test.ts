import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initDomain } from '../src/tools/init-domain.js'
import { listBlueprintProcedures } from '../src/tools/spec.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { validateProcedure } from '../src/tools/validate-procedure.js'
import { installCoreBlueprints } from './helpers/core-blueprints'

// Workstream C: the packaging procedure lives in the `domaiNN` core bluepriNNt (OD-2), so every
// domaiNN carries it, lists it, and records a packaging run under runs/.

const PROCEDURE = 'package-domain-as-blueprint'
const PUBLISH_PROCEDURE = 'publish-blueprint-package'
const SHIPPED_PROCEDURES = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'specs',
  'bluepriNNts',
  'domaiNN',
  'procedures',
)

// Every step of a passing packaging run, in order: the run closes on the showcase check.
const PACKAGING_STEPS: Array<[string, Record<string, unknown>]> = [
  ['consolidate-the-declared-structure', {}],
  ['resolve-consolidation-conflicts', { outcome: 'clean', value: 'no conflicting declarations' }],
  ['confirm-the-public-story', {}],
  [
    'list-the-package',
    { outputs: { 'package-listing': { text: 'README.md\nblueprint.json\nspec_NN.md\n' } } },
  ],
  ['gate-private-data', { outcome: 'clear', value: 'the author found no third-party data' }],
  [
    'generate-and-verify-the-package',
    { outputs: { 'package-report': { text: 'shelf_V_0-1-0.zip sha256:abc 3 file(s)\n' } } },
  ],
  [
    'showcase-check',
    {
      value: 'pass',
      outputs: { 'showcase-report': { text: 'showcase: every concept renders\n' } },
      finish: true,
    },
  ],
]

type Result = { ok: boolean; code?: string; [key: string]: unknown }
function ok<T extends Result>(r: T): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}: ${JSON.stringify(r)}`)
  return r
}

describe('the packaging procedure ships in the domaiNN core bluepriNNt', () => {
  let scratch: string
  let domain: string

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-packaging-procedure-'))
    domain = join(scratch, 'shelf_NN')
    vi.stubEnv('INNFO_GLOBAL_DIR', join(scratch, 'global'))
    vi.stubEnv('INNFO_SKILLS_DIR', join(scratch, 'skills'))
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled'))
    await installCoreBlueprints(join(scratch, 'global'))
    expect((await initDomain(domain, 'Shelf')).success).toBe(true)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await rm(scratch, { recursive: true, force: true })
  })

  it('list_blueprint_procedures on a fresh domaiNN lists the packaging procedure', async () => {
    const { procedures } = await listBlueprintProcedures(domain, { blueprint_name: 'domaiNN' })
    const packaging = procedures.find((p) => p.id === PROCEDURE)
    expect(packaging, JSON.stringify(procedures.map((p) => p.id))).toBeDefined()
    expect(packaging?.status).toBe('selected')
    expect(procedures.map((p) => p.id)).toContain('domaiNN-usage')
    expect(procedures.map((p) => p.id)).toContain('create-knowledge-model')
    expect(procedures.map((p) => p.id)).toContain('upgrade-and-migrate-legacy-workspace')
    // Publishing is its own procedure: its gate is a completed packaging run (#1365 §1).
    expect(procedures.map((p) => p.id)).toContain(PUBLISH_PROCEDURE)
  })

  it('validate_procedure accepts both shipped procedure documents', async () => {
    for (const file of [
      'package_domain_as_blueprint_procedures_NN.md',
      'publish_blueprint_package_procedures_NN.md',
    ]) {
      const content = readFileSync(join(SHIPPED_PROCEDURES, file), 'utf-8')
      const result = await validateProcedure(domain, { content })
      expect(result.errors, file).toEqual([])
      expect(result.valid, file).toBe(true)
    }
  })

  it('generating does not close the run: the showcase check is still pending', async () => {
    ok(
      await procedureStart(domain, {
        procedure: PROCEDURE,
        params: { name: 'shelf' },
        run: 'pkg2',
        actor: 'agent',
      }),
    )
    let last: Result | undefined
    for (const [step, extra] of PACKAGING_STEPS.slice(0, -1)) {
      last = ok(
        await procedureRecord(domain, {
          run: 'pkg2',
          action: 'complete',
          step,
          actor: 'agent',
          ...extra,
        }),
      )
    }
    const state = (last as { state?: { status?: string; currentStep?: string } }).state
    expect(state?.status).toBe('open')
    expect(state?.currentStep).toBe('showcase-check')
  })

  it('a dry run records every step, its gate and its outputs under runs/', async () => {
    ok(
      await procedureStart(domain, {
        procedure: PROCEDURE,
        params: { name: 'shelf' },
        run: 'pkg1',
        actor: 'agent',
      }),
    )
    const steps = PACKAGING_STEPS
    let last: Result | undefined
    for (const [step, extra] of steps) {
      last = ok(
        await procedureRecord(domain, {
          run: 'pkg1',
          action: 'complete',
          step,
          actor: 'agent',
          ...extra,
        }),
      )
    }
    const state = (
      last as { state?: { status?: string; steps?: Record<string, { status: string }> } }
    ).state
    expect(state?.status).toBe('completed')
    for (const [step] of steps) expect(state?.steps?.[step]?.status).toBe('done')
  })
})
