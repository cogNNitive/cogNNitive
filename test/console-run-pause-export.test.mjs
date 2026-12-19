/* A paused run reaches the console with who paused it, when and why (#1737 round 7, item 11).
   The pause lives in the change log (the change that moved the run's status to `paused`, its
   notes the reason); the exporter reads it with nn-core's own `runPauseOf` and hands it to the
   fold, so the banner in the Run sheet never has to guess it from a refused request. */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectProcedureRuns } from '../scripts/export-console.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(resolve(here, '..'), 'iNNfo', 'specs', 'bluepriNNts', 'console')
const payloadCore = createRequire(import.meta.url)(
  join(consoleDir, 'console-payload.generated.cjs'),
)

const FILE = 'procedures/main_procedures_NN.md'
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
`

const runDoc = (status) => `---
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
seq:: 2
status:: ${status}

# NN Step Run
## NN Step Run: Check
slug:: check
status:: waiting
attempt:: 1
waiting_on:: a person
`

const pauseChange = (reason) => ({
  path: 'changes/pause_changes_NN.md',
  status: 'applied',
  author: 'agent',
  run: 'r1',
  appliedAt: '2026-12-19T10:55:41.430Z',
  changes: [
    {
      id: 'c-01',
      op: 'update_field',
      target: 'r1@r1&status',
      author: 'agent',
      ...(reason ? { notes: reason } : {}),
      status: 'applied',
      evidence: 'decision',
      applied_at: '2026-12-19T10:55:41.430Z',
      resolved_target: 'r1@r1&status',
      from: 'open',
      to: 'paused',
    },
  ],
})

const stateOf = (status, changesets) => {
  const model = (rel, content) => ({
    filePath: join('/domain', rel),
    content,
    fm: payloadCore.parseFrontmatter(content),
  })
  const procedure = model(FILE, PROCEDURE)
  const run = model('runs/r1/r1_runs_NN.md', runDoc(status))
  const [entry] = collectProcedureRuns({
    root: '/domain',
    models: [procedure, run],
    payloadModels: [procedure, run],
    wholeDomain: false,
    helper: payloadCore,
    compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
    changesets,
  })
  return entry.runs[0].state
}

describe('a paused run carries its pause into the console (item 11)', () => {
  it('names who paused it, when, and the reason they gave', () => {
    const state = stateOf('paused', [pauseChange('Waiting for the supplier')])
    assert.equal(state.paused, true)
    assert.deepEqual(state.pause, {
      by: 'agent',
      at: '2026-12-19T10:55:41.430Z',
      reason: 'Waiting for the supplier',
    })
  })

  it('has no reason when the pauser gave none', () => {
    const state = stateOf('paused', [pauseChange(undefined)])
    assert.deepEqual(state.pause, { by: 'agent', at: '2026-12-19T10:55:41.430Z' })
  })

  it('stays null without a change log, and for a run that is not paused', () => {
    assert.equal(stateOf('paused', []).pause, null)
    assert.equal(stateOf('open', [pauseChange('old')]).pause, null)
  })
})
