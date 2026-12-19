/* #1689: the console export folds each run with the same current revisions `procedure_state`
   computes, so an external input the run froze and that was re-produced after shows up in
   `staleInputs` (and reopens the step that read it) in the console too. */
import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectProcedureRuns } from '../scripts/export-console.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(resolve(here, '..'), 'iNNfo', 'specs', 'bluepriNNts', 'console')
const payloadCore = createRequire(import.meta.url)(
  join(consoleDir, 'console-payload.generated.cjs'),
)

const FILE = 'procedures/main_procedures_NN.md'
const sha = (text) => createHash('sha256').update(text).digest('hex')

const PROCEDURE = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Main"
---

# NN Procedure

## NN Procedure: Main
slug:: main

# NN Step

## NN Step: Check
slug:: check
step_type:: task
executor:: human
input:: @prices
next:: @done

## NN Step: Done
slug:: done
step_type:: task
executor:: human
`

const runDoc = (rev, value) => `---
level: 3
parent_spec:
  name: "runs"
  url: "specs/bluepriNNts/runs/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "r1"
---

# NN Procedure Run
## NN Procedure Run: r1
slug:: r1
def_rev:: V_1-0-0
procedure:: ${FILE}
seq:: 4
status:: open

# NN Step Run
## NN Step Run: Check
slug:: check
status:: done
attempt:: 1

## NN Step Run: Done
slug:: done
status:: waiting
attempt:: 1

# NN Run Input
## NN Run Input: Prices
slug:: prices
value:: ${value}
rev:: ${rev}
`

describe('the exported run folds against the live revision of its external inputs (#1689)', () => {
  let root
  before(() => {
    root = mkdtempSync(join(tmpdir(), 'stale-inputs-'))
    mkdirSync(join(root, 'data'))
  })
  after(() => rmSync(root, { recursive: true, force: true }))

  const exportRun = (recordedRev, { value = 'data/prices.csv', changesets = [] } = {}) => {
    const model = (rel, content) => ({
      filePath: join(root, rel),
      content,
      fm: payloadCore.parseFrontmatter(content),
    })
    const procedure = model(FILE, PROCEDURE)
    const run = model('runs/r1/r1_runs_NN.md', runDoc(recordedRev, value))
    const [entry] = collectProcedureRuns({
      root,
      models: [procedure, run],
      payloadModels: [procedure, run],
      wholeDomain: false,
      helper: payloadCore,
      compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
      changesets,
    })
    return entry.runs[0].state
  }

  it('reports an input re-produced after the run froze it, and reopens the step that read it', () => {
    writeFileSync(join(root, 'data', 'prices.csv'), 'v2')
    const state = exportRun(sha('v1'))
    assert.deepEqual(state.staleInputs, ['prices'])
    assert.equal(state.steps.check.status, 'reopened')
    assert.equal(state.currentStep, 'check')
  })

  it('reports nothing while the file still has the revision the run froze', () => {
    writeFileSync(join(root, 'data', 'prices.csv'), 'v1')
    const state = exportRun(sha('v1'))
    assert.deepEqual(state.staleInputs, [])
    assert.equal(state.steps.check.status, 'done')
  })

  it('leaves an input it cannot read alone: a missing file is not stale', () => {
    rmSync(join(root, 'data', 'prices.csv'))
    assert.deepEqual(exportRun(sha('v1')).staleInputs, [])
  })

  it('reads an element input from the change log: the latest applied change of that element', () => {
    const change = (id, op, target = 'notes@brief') => ({
      id,
      op,
      target,
      author: 'agent',
      status: 'applied',
      applied_at: '2026-12-19T10:00:00.000Z',
      resolved_target: target,
      ...(op === 'update_field' ? { from: 'draft', to: 'final', evidence: 'decision' } : {}),
    })
    const changesets = [
      {
        path: 'changes/a_changes_NN.md',
        status: 'applied',
        author: 'agent',
        appliedAt: '2026-12-19T10:00:00.000Z',
        changes: [
          change('c-01', 'add_element'),
          change('c-02', 'update_field', 'notes@brief&status'),
        ],
      },
    ]
    const at = (rev) => exportRun(rev, { value: 'notes@brief', changesets })
    assert.deepEqual(at('changes/a_changes_NN.md#c-01').staleInputs, ['prices'])
    assert.deepEqual(at('changes/a_changes_NN.md#c-02').staleInputs, [])
  })
})
