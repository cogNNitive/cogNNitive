/* Definition vs run in the procedure runner: the panel and the run bar declare which one is on
   screen, and only a run carries status marks. */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runModelOfEvents } from './helpers/run-model-of-events.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const consoleDir = join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console')
const stepperPath = join(consoleDir, 'render-procedure-stepper.js')
const corePath = join(consoleDir, 'nn-procedure-core.js')
const require = createRequire(import.meta.url)
const runtime = require(join(consoleDir, 'nn-runtime.js'))
const payloadCore = require(join(consoleDir, 'console-payload.generated.cjs'))

const FILE = 'procedures/ingest_procedures_NN.md'
const INGEST = `---
level: 3
parent_spec:
  name: "procedures_V_0-7-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Ingest"
slots:
  - { name: batch, kind: value, required: true }
  - { name: language, kind: value, required: false, default: "es" }
---

# NN Procedure

## NN Procedure: Ingest
slug:: ingest

# NN Step

## NN Step: Transcribe
slug:: transcribe
step_type:: task
executor:: engine
command:: node transcribe.js staging/{batch}.wav
output:: @raw-transcript
next:: @review

## NN Step: Review
slug:: review
step_type:: decision
executor:: human
decision:: Is batch {batch} good enough?
input:: @raw-transcript
next:: [approve → @normalize, reject → @discard]

## NN Step: Normalize
slug:: normalize
step_type:: task
executor:: agent

## NN Step: Discard
slug:: discard
step_type:: task
executor:: agent

# NN Artifact

## NN Artifact: Raw Transcript
slug:: raw-transcript
verify:: file:staging/{batch}-transcript.md
`

const REV = 'a'.repeat(64)
const STARTED = [{ kind: 'started', actor: 'engine' }]
const AT_TRANSCRIBE = [...STARTED, { kind: 'step_started', step: 'transcribe', attempt: 1 }]
const DONE_TRANSCRIBE = [
  ...AT_TRANSCRIBE,
  { kind: 'step_completed', step: 'transcribe', next: 'review' },
  {
    kind: 'artifact_validated',
    field: 'raw-transcript',
    value: 'staging/b1-transcript.md',
    rev: REV,
    step: 'transcribe',
  },
]
const AT_REVIEW = [...DONE_TRANSCRIBE, { kind: 'step_started', step: 'review', attempt: 1 }]
const WAITING_REVIEW = [...AT_REVIEW, { kind: 'step_waiting', step: 'review', value: 'a person' }]
/** A run a person decided in: approved at the review, normalized, and finished by the agent. */
const COMPLETED_BY_A_PERSON = [
  ...AT_REVIEW,
  { kind: 'step_completed', step: 'review', outcome: 'approve', next: 'normalize' },
  { kind: 'step_started', step: 'normalize', attempt: 1 },
  { kind: 'step_completed', step: 'normalize' },
]

const graph = () => payloadCore.procedureGraph(payloadCore.parseKnowledge(INGEST))
function runOf(id, events, opts = {}) {
  const g = opts.graph ?? graph()
  const defRev = 'V_1-0-0'
  const model = runModelOfEvents(events, { defRev, procedure: FILE, state: opts.state })
  model.params = opts.params ?? { batch: 'b1', language: 'es' }
  model.seq = opts.seq ?? 7
  if (opts.claimedAt)
    model.steps.transcribe = { ...model.steps.transcribe, claimedAt: opts.claimedAt }
  return {
    id,
    file: `runs/${id}/${id}_runs_NN.md`,
    closed: !!opts.closed,
    defRev,
    params: model.params,
    seq: model.seq,
    requests: opts.requests ?? {},
    model,
    embeds: opts.embeds ?? {},
    state: payloadCore.foldRun(g, model, { defRev }),
    ...(opts.handoff ? { handoff: opts.handoff } : {}),
  }
}

function payload(runs, g = graph()) {
  return {
    schema: { concepts: [] },
    model: {
      meta: { modelId: 'intake', domainId: 'intake-1234' },
      elements: [],
      matrices: [],
      procedureGraphs: [
        {
          file: FILE,
          title: 'Ingest',
          graph: g,
          slots: [
            { name: 'batch', kind: 'value', required: true },
            { name: 'language', kind: 'value', required: false, default: 'es' },
          ],
          runs,
        },
      ],
    },
  }
}

describe('procedure runner scope: definition vs run', () => {
  let dom, doc, container, stepper
  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body><div id="c"></div></body></html>')
    doc = dom.window.document
    container = doc.getElementById('c')
    global.window = dom.window
    global.document = doc
    global.self = dom.window
    global.nnConsole = runtime
    dom.window.nnConsole = runtime
    delete require.cache[require.resolve(corePath)]
    const core = require(corePath)
    core.use({ foldRun: payloadCore.foldRun })
    dom.window.nnProcedureCore = core
    global.nnProcedureCore = core
    stepper = require(stepperPath)
  })
  const click = (el) => el.dispatchEvent(new doc.defaultView.Event('click'))
  const mount = (runs) => stepper.mount(container, payload(runs), {})
  const openRun = () => click(container.querySelector('[data-proc-execution-open]'))

  it('maps every status to one icon and one tone, and says nothing for a definition', () => {
    const t = stepper.statusTone
    assert.deepEqual(t('completed'), { icon: 'circle-check', tone: 'success' })
    assert.deepEqual(t('validated'), { icon: 'circle-check', tone: 'success' })
    assert.deepEqual(t('failed'), { icon: 'circle-x', tone: 'danger' })
    assert.deepEqual(t('rejected'), { icon: 'circle-x', tone: 'danger' })
    assert.deepEqual(t('blocked'), { icon: 'circle-x', tone: 'danger' })
    assert.deepEqual(t('waiting'), { icon: 'user-round', tone: 'waiting' })
    assert.deepEqual(t('handoff'), { icon: 'user-round', tone: 'waiting' })
    assert.deepEqual(t('drifted'), { icon: 'triangle-alert', tone: 'attention' })
    assert.deepEqual(t('stale'), { icon: 'triangle-alert', tone: 'attention' })
    assert.deepEqual(t('active'), { icon: 'loader', tone: 'active' })
    assert.deepEqual(t('pending'), { icon: 'circle-dashed', tone: 'pending' })
    assert.equal(t('definition'), null)
    assert.equal(t('off_path'), null)
  })

  it('marks the definition scope: solid panel, Definition chip, no status mark anywhere in it', () => {
    mount([runOf('r1', WAITING_REVIEW)])
    const main = container.querySelector('.proc-main')
    assert.equal(main.getAttribute('data-proc-scope'), 'definition')
    const chip = container.querySelector('.proc-runbar [data-proc-scope-chip]')
    assert.equal(chip.getAttribute('data-proc-scope-chip'), 'definition')
    assert.equal(chip.getAttribute('data-scope-icon'), 'file-text')
    for (const sel of ['.proc-runbar', '.dag-node', '.proc-artifact']) {
      for (const el of container.querySelectorAll('.proc-main ' + sel)) {
        assert.equal(el.querySelector('[data-status-mark]'), null, sel)
      }
    }
  })

  it('marks the run scope: dashed panel, Run chip, and a status mark on the run, its steps and artifacts', () => {
    mount([runOf('r1', WAITING_REVIEW)])
    openRun()
    const main = container.querySelector('.proc-main')
    assert.equal(main.getAttribute('data-proc-scope'), 'run')
    const chip = container.querySelector('.proc-runbar [data-proc-scope-chip]')
    assert.equal(chip.getAttribute('data-proc-scope-chip'), 'run')
    assert.equal(chip.getAttribute('data-scope-icon'), 'circle-play')
    assert.match(chip.textContent, /r1/)
    const barMark = container.querySelector('.proc-runbar [data-status-mark]')
    assert.equal(barMark.getAttribute('data-status-tone'), 'waiting')
    assert.ok(barMark.getAttribute('title'))
    const review = container.querySelector(".dag-node[data-step='review'] [data-status-mark]")
    assert.equal(review.getAttribute('data-status-tone'), 'waiting')
    const done = container.querySelector(".dag-node[data-step='transcribe'] [data-status-mark]")
    assert.equal(done.getAttribute('data-status-tone'), 'success')
    const art = container.querySelector(
      ".proc-artifact[data-proc-artifact='raw-transcript'] [data-status-mark]",
    )
    assert.equal(art.getAttribute('data-status-tone'), 'success')
  })

  it('draws the selector with the scope icons and the run row with its status', () => {
    mount([runOf('r1', WAITING_REVIEW)])
    const def = container.querySelector('.proc-run-definition')
    assert.equal(
      def.querySelector('[data-scope-icon]').getAttribute('data-scope-icon'),
      'file-text',
    )
    const row = container.querySelector('[data-proc-execution-open]')
    assert.equal(
      row.querySelector('[data-scope-icon]').getAttribute('data-scope-icon'),
      'circle-play',
    )
    assert.equal(
      row.querySelector('[data-status-mark]').getAttribute('data-status-tone'),
      'waiting',
    )
  })

  describe('the sheets the Navigator opens', () => {
    it('heads a procedure sheet with the Definition chip and a solid card', () => {
      const data = payload([runOf('r1', WAITING_REVIEW)])
      stepper.mountProcedureSheet({
        doc,
        container,
        payload: data,
        unitData: { name: 'Ingest', modelFile: FILE },
        viewData: { entry: data.model.procedureGraphs[0] },
      })
      const chip = container.querySelector('.ptv-sheet-head [data-proc-scope-chip]')
      assert.equal(chip.getAttribute('data-proc-scope-chip'), 'definition')
      assert.equal(chip.getAttribute('data-scope-icon'), 'file-text')
      assert.equal(
        container.querySelector('.ptv-card').getAttribute('data-proc-scope'),
        'definition',
      )
      assert.equal(container.querySelector('.ptv-sheet-head [data-status-mark]'), null)
    })

    it('heads a run sheet with the Run chip, its status mark and a dashed card', () => {
      const run = runOf('r1', WAITING_REVIEW)
      const data = payload([run])
      stepper.mountRunSheet({
        doc,
        container,
        unitData: { id: 'r1@r1', slug: 'r1', name: 'r1', concept: 'Procedure Run', fields: {} },
        payload: data,
        viewData: { entry: data.model.procedureGraphs[0], run },
      })
      const chip = container.querySelector('.ptv-sheet-head [data-proc-scope-chip]')
      assert.equal(chip.getAttribute('data-proc-scope-chip'), 'run')
      assert.equal(chip.getAttribute('data-scope-icon'), 'circle-play')
      assert.match(chip.textContent, /r1/)
      assert.ok(container.querySelector('.ptv-sheet-head .ptv-status-pill [data-status-mark]'))
      assert.equal(container.querySelector('.ptv-card').getAttribute('data-proc-scope'), 'run')
    })
  })
})
