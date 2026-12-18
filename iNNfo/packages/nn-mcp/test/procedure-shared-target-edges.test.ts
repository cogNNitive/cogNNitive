import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureState } from '../src/tools/procedure-state.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { validateProcedure } from '../src/tools/validate-procedure.js'
import { carryMetaSpecs } from './helpers/core-blueprints'

/**
 * A decision whose labelled edges share a target (`[credit → @check, correction → @check]`)
 * completes on any of its outcomes: the guard is evaluated per edge, never per target.
 */

const SLOW = { timeout: 120_000 }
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

const RESOLVE = `---
level: 3
parent_spec:
  name: "procedures_V_0-6-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Resolve"
---

# NN Procedure

## NN Procedure: Resolve
slug:: resolve-procedure

### NN Step: Resolve
slug:: resolve
step_type:: decision
executor:: human
decision:: Credit, correction or reject?
next:: [credit → @check, correction → @check, reject → @close]

### NN Step: Check
slug:: check
step_type:: task
executor:: agent

### NN Step: Close
slug:: close
step_type:: task
executor:: agent
`

let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-procedure-shared-target-')))
  cpSync(FIXTURE, root, { recursive: true })
  mkdirSync(join(root, 'specs', 'bluepriNNts', 'runs'), { recursive: true })
  cpSync(RUNS_SPEC, join(root, 'specs', 'bluepriNNts', 'runs', 'spec_NN.md'))
  carryMetaSpecs(root, RUNS_SPEC)
  writeFileSync(join(root, 'spec.md'), '# Spec\n', 'utf-8')
  writeFileSync(join(root, 'procedures', 'resolve_procedures_NN.md'), RESOLVE, 'utf-8')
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
function ok<T extends Result>(r: T): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}: ${JSON.stringify(r)}`)
  return r
}

describe('labelled edges that share a target', () => {
  it('validates without a diagnostic', async () => {
    const r = await validateProcedure(root, { content: RESOLVE })
    expect(r.diagnostics).toEqual([])
  })

  it('lists each edge with its own outcome in the run state', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'resolve', run: 'r1' }))
    const s = ok((await procedureState(root, { run: 'r1' })) as Result) as Result & {
      allowedNext: Array<{ to: string; guard: { token?: string } }>
    }
    expect(s.allowedNext.map((t) => [t.to, t.guard.token])).toEqual([
      ['check', 'credit'],
      ['check', 'correction'],
      ['close', 'reject'],
    ])
  })

  it.each([
    ['credit', 'check'],
    ['correction', 'check'],
    ['reject', 'close'],
  ])('completes on the "%s" outcome and moves to %s', SLOW, async (outcome, target) => {
    ok(await procedureStart(root, { procedure: 'resolve', run: 'r1' }))
    ok(await procedureRecord(root, { run: 'r1', action: 'start' }))
    const done = await procedureRecord(root, { run: 'r1', action: 'complete', outcome })
    expect(done).toMatchObject({ ok: true })
    const s = ok((await procedureState(root, { run: 'r1' })) as Result) as Result & {
      currentStep?: string
      state?: { currentStep?: string }
    }
    expect(s.currentStep ?? s.state?.currentStep).toBe(target)
  })

  it('still refuses an outcome no edge carries', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'resolve', run: 'r1' }))
    ok(await procedureRecord(root, { run: 'r1', action: 'start' }))
    const r = await procedureRecord(root, { run: 'r1', action: 'complete', outcome: 'refund' })
    expect(r).toMatchObject({ ok: false, code: 'AMBIGUOUS_TRANSITION' })
  })
})
