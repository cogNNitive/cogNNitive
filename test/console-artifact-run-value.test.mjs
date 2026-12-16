/* Issue #1604: an Artifact card reached from a run shows what the run recorded for it —
   the substituted path, its status and sha256 — and for a file artifact a way to open the
   produced file relative to the console (works for file:/// and the loopback server). */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { bootConsole } from './helpers/console-boot.mjs'
import { modelSlotMarkup } from './helpers/console-slots.mjs'
import { runModelOfEvents } from './helpers/run-model-of-events.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const consoleDir = join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console')
const stepperPath = join(consoleDir, 'render-procedure-stepper.js')
const require = createRequire(import.meta.url)
const core = require(join(consoleDir, 'console-payload.generated.cjs'))
const runtime = require(join(consoleDir, 'nn-runtime.js'))

const PROC_FILE = 'procedures/evaluate_procedures_NN.md'
const RUN_FILE = 'runs/r1/r1_runs_NN.md'
const PROC = `---
level: 3
parent_spec:
  name: "procedures"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Evaluate"
---

# NN Procedure

## NN Procedure: Evaluate
slug:: evaluate

# NN Step

## NN Step: Generate
slug:: generate
step_type:: task
executor:: engine
command:: node make.js
output:: @hoja-pdf
next:: @review

## NN Step: Review
slug:: review
step_type:: decision
executor:: human
decision:: Does the sheet say what the evaluation says?
input:: @hoja-pdf
next:: [approve → @done]

## NN Step: Done
slug:: done
step_type:: task

# NN Artifact

## NN Artifact: Hoja PDF
slug:: hoja-pdf
kind:: file
at:: artifacts/{grupo}/Evaluacion_Proyecto_{grupo}_{alumno}.pdf
`

const REV = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2'
const REALIZED = 'artifacts/IA-4/Evaluacion_Proyecto_IA-4_Laura_Cantero_Nacher.pdf'

const EVENTS = [
  { kind: 'started', actor: 'ana' },
  { kind: 'step_started', step: 'generate', attempt: 1 },
  { kind: 'artifact_validated', step: 'generate', field: 'hoja-pdf', value: REALIZED, rev: REV },
  { kind: 'step_completed', step: 'generate', next: 'review' },
  { kind: 'step_started', step: 'review', attempt: 1 },
]

function payload() {
  const parsed = core.parseKnowledge(PROC)
  const graph = core.procedureGraph(parsed)
  const defRev = 'V_1-0-0'
  const elements = []
  for (const [concept, nodes] of parsed.elements) {
    for (const n of nodes) {
      elements.push({
        id: `evaluate@${n.slug}`,
        slug: n.slug,
        concept,
        name: n.name,
        description: n.description || '',
        fields: Object.fromEntries(Object.entries(n.fields).map(([k, v]) => [k, String(v)])),
        modelFile: PROC_FILE,
      })
    }
  }
  elements.push({
    id: 'r1@r1',
    slug: 'r1',
    concept: 'Procedure Run',
    name: 'r1',
    modelId: 'r1',
    fields: { procedure: PROC_FILE, status: 'open' },
    modelFile: RUN_FILE,
  })
  return {
    schema: {
      concepts: [{ name: 'Artifact' }, { name: 'Procedure' }, { name: 'Procedure Run' }],
    },
    meta: {
      modelId: 'evaluate',
      domainId: 'evaluate-1234',
      models: [
        { id: 'evaluate', title: 'Evaluate' },
        { id: 'r1', title: 'r1' },
      ],
    },
    model: {
      meta: { modelId: 'evaluate', domainId: 'evaluate-1234' },
      elements,
      matrices: [],
      procedureGraphs: [
        {
          file: PROC_FILE,
          title: 'Evaluate',
          graph,
          runs: [
            {
              id: 'r1',
              file: RUN_FILE,
              closed: false,
              defRev,
              params: {},
              events: EVENTS,
              state: core.foldRun(graph, runModelOfEvents(EVENTS, { defRev }), { defRev }),
            },
          ],
        },
      ],
    },
  }
}

const fromRun = (run = 'r1', step = 'review') =>
  `#navigator&focus=${run}&concept=Procedure%20Run&element=${run}%40${run}&step=${step}`

const artHash = (run = 'r1', element = 'evaluate%40hoja-pdf') =>
  `http://localhost/#navigator&focus=evaluate&concept=Artifact&element=${element}&from=${encodeURIComponent(
    fromRun(run),
  )}&run=${run}`

describe('#1604 the Artifact card shows the recorded run value', () => {
  it('shows the substituted path, the status and the sha256 the run recorded', () => {
    const p = payload()
    const { dom, document } = bootConsole({
      model: p.model,
      schema: p.schema,
      meta: p.meta,
      url: artHash(),
    })
    const card = document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
    assert.ok(card, 'the element card renders')
    const recorded = card.querySelector('[data-artifact-run-value]')
    assert.ok(recorded, 'the card carries the run-recorded value block')
    assert.match(recorded.textContent, /validated/)
    assert.ok(
      recorded.textContent.includes(REALIZED),
      'the substituted path the run produced is shown',
    )
    assert.ok(recorded.textContent.includes(REV), 'the sha256 is shown in full')
    dom.window.close()
  })

  it('offers an Open file link relative to the console for a kind file artifact', () => {
    const p = payload()
    const { dom, document } = bootConsole({
      model: p.model,
      schema: p.schema,
      meta: p.meta,
      url: artHash(),
    })
    const link = document.querySelector(
      '#nn-tab-navigator [data-nn-component="element-card"] [data-artifact-open-file]',
    )
    assert.ok(link, 'the card offers Open file')
    assert.equal(link.getAttribute('href'), REALIZED)
    assert.match(link.textContent, /Open file/)
    dom.window.close()
  })

  it('does not show a run value block when the card is opened without a run', () => {
    const p = payload()
    const { dom, document } = bootConsole({
      model: p.model,
      schema: p.schema,
      meta: p.meta,
      url: 'http://localhost/#navigator&focus=evaluate&concept=Artifact&element=evaluate%40hoja-pdf',
    })
    const card = document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
    assert.ok(card, 'the element card renders')
    assert.equal(card.querySelector('[data-artifact-run-value]'), null)
    assert.equal(card.querySelector('[data-artifact-open-file]'), null)
    dom.window.close()
  })

  it('leaves out a file link when the run has not produced a value yet', () => {
    const p = payload()
    p.model.procedureGraphs[0].runs[0].state.artifacts['hoja-pdf'] = {
      kind: 'file',
      status: 'expected',
    }
    const { dom, document } = bootConsole({
      model: p.model,
      schema: p.schema,
      meta: p.meta,
      url: artHash(),
    })
    const card = document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
    assert.ok(card, 'the element card renders')
    assert.equal(card.querySelector('[data-artifact-open-file]'), null)
    dom.window.close()
  })

  it('opens the Artifact card from the run address with the run-recorded value and file', () => {
    // The procedure's Artifact card, opened on the run's address (the run element and the
    // step) with the run id, so the card knows which run's recorded value to show.
    const p = payload()
    const { dom, document } = bootConsole({
      model: p.model,
      schema: p.schema,
      meta: p.meta,
      url: 'http://localhost/#navigator',
    })
    // The same target openInNavigator receives from the procedure view: the Artifact element,
    // the step the person was on and the run the value came from.
    runtime.openInNavigator(document, {
      focus: 'evaluate',
      concept: 'Artifact',
      element: 'evaluate@hoja-pdf',
      step: 'review',
      run: 'r1',
      from: fromRun('r1', 'review'),
    })
    const hash = decodeURIComponent(dom.window.location.hash)
    assert.match(hash, /concept=Artifact/)
    assert.match(hash, /element=evaluate@hoja-pdf/)
    assert.match(hash, /run=r1/)
    const artCard = document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
    assert.ok(artCard, 'the Artifact card opens')
    const recorded = artCard.querySelector('[data-artifact-run-value]')
    assert.ok(recorded, 'the card shows the run-recorded value')
    assert.ok(recorded.textContent.includes(REALIZED))
    const link = artCard.querySelector('[data-artifact-open-file]')
    assert.ok(link, 'the card offers the produced file')
    assert.equal(link.getAttribute('href'), REALIZED)
    dom.window.close()
  })

  it('keeps the run in the Navigator hash across a same-element navigation and drops it elsewhere', () => {
    const p = payload()
    const { dom, document } = bootConsole({
      model: p.model,
      schema: p.schema,
      meta: p.meta,
      url: 'http://localhost/' + artHash(),
    })
    global.self = dom.window
    dom.window.nnConsole = runtime
    // The same element reached again from the same address (the trail re-rendering) must
    // not drop the run the card was reached from.
    runtime.openInNavigator(document, {
      focus: 'evaluate',
      concept: 'Artifact',
      element: 'evaluate@hoja-pdf',
      run: 'r1',
    })
    assert.match(decodeURIComponent(dom.window.location.hash), /run=r1/)
    // A different element starts its own context: the run does not follow.
    runtime.openInNavigator(document, {
      focus: 'evaluate',
      concept: 'Procedure',
      element: 'evaluate@evaluate',
    })
    assert.doesNotMatch(decodeURIComponent(dom.window.location.hash), /run=r1/)
    dom.window.close()
  })
})
