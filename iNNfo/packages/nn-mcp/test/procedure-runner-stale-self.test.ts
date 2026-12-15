import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { writeProposedChangeset } from '../src/tools/propose-changeset.js'
import { applyChange } from '../src/tools/apply-change.js'
import { carryMetaSpecs } from './helpers/core-blueprints'

/**
 * Regression (2026-12-15, issue "a step whose input and output are the same element cannot complete"):
 * step 1 validates the element at rev A; step 2 declares input:: @el and output:: @el;
 * step 2 starts (freezes input at A); the element is written (rev B); step 2 records it
 * validated at B => the fold marks it stale and complete fails with MISSING_OUTPUT.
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
let root: string
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-stale-self-')))
  cpSync(FIXTURE, root, { recursive: true })
  mkdirSync(join(root, 'specs', 'bluepriNNts', 'runs'), { recursive: true })
  cpSync(RUNS_SPEC, join(root, 'specs', 'bluepriNNts', 'runs', 'spec_NN.md'))
  carryMetaSpecs(root, RUNS_SPEC)
  writeFileSync(join(root, 'spec.md'), '# Spec\n', 'utf-8')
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
async function send(changes: Array<Record<string, string>>): Promise<void> {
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
describe('self element artifact input and output', SLOW, () => {
  it('completing after the element changed leaves the step done and the run advancing', async () => {
    const doc = [
      '---',
      'level: 3',
      'parent_spec:',
      '  name: "procedures_V_0-11-0"',
      '  url: "https://example.invalid/procedures/spec_NN.md"',
      'knowledge_version: "V_1-0-0"',
      'title: "Self Element"',
      '---',
      '',
      '# NN Procedure',
      '',
      '## NN Procedure: Self Element',
      'slug:: self-element',
      '',
      '### NN Step: Select',
      'slug:: select',
      'step_type:: task',
      'executor:: agent',
      'output:: @sheet',
      'next:: @fill',
      '',
      '### NN Step: Fill',
      'slug:: fill',
      'step_type:: task',
      'executor:: human',
      'input:: @sheet',
      'output:: @sheet',
      'fills:: @sheet.value, @sheet.rev',
      'next:: @done',
      '',
      '### NN Step: Done',
      'slug:: done',
      'step_type:: task',
      'executor:: agent',
      '',
      '# NN Artifact',
      '',
      '## NN Artifact: Sheet',
      'slug:: sheet',
      'kind:: element',
      'at:: {run}@sheet',
      '',
    ].join('\n')
    writeFileSync(join(root, 'procedures', 'self-element_procedures_NN.md'), doc, 'utf-8')
    ok(await procedureStart(root, { procedure: 'self-element', run: 's1' }))
    // Step 1 records the element validated at rev A.
    ok(await procedureRecord(root, { run: 's1', action: 'start', step: 'select' }))
    ok(await procedureRecord(root, { run: 's1', action: 'input', field: 'sheet', value: 'gog' }))
    ok(
      await procedureRecord(root, {
        run: 's1',
        action: 'artifact',
        fact: 'validated',
        field: 'sheet',
        value: 's1@sheet',
      }),
    )
    ok(await procedureRecord(root, { run: 's1', action: 'complete', step: 'select' }))
    // Step 2 starts: freezes input sheet at rev A.
    ok(await procedureRecord(root, { run: 's1', action: 'start', step: 'fill' }))
    // The person's data is applied (new rev B).
    await send([{ op: 'update_field', target: 's1@sheet&value', to: 'data' }])
    // Record the artifact validated at rev B.
    ok(
      await procedureRecord(root, {
        run: 's1',
        action: 'artifact',
        fact: 'validated',
        field: 'sheet',
        value: 's1@sheet',
      }),
    )
    // Complete: must not fail MISSING_OUTPUT because the input became stale.
    const done = ok(await procedureRecord(root, { run: 's1', action: 'complete', step: 'fill' }))
    expect(done.state.steps['fill']?.status).toBe('done')
    expect(done.state.currentStep).toBe('done')
  })
})
