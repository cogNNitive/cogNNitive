/* #1638: a `navigator-run-step` link (`...&concept=Procedure%20Run&element=<run>%40<run>&step=<slug>`)
   opens the run focused on that step. The REAL Procedure Run sheet and the REAL stepper render it:
   nothing here stubs the sheet, so a link the runtime stops honouring turns this red. */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bootConsole } from './helpers/console-boot.mjs'
import { runModelOfEvents } from './helpers/run-model-of-events.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const specs = join(resolve(here, '..'), 'iNNfo', 'specs', 'bluepriNNts')
const consoleDir = join(specs, 'console')
const require = createRequire(import.meta.url)
const core = require(join(consoleDir, 'console-payload.generated.cjs'))
const runtime = require(join(consoleDir, 'nn-runtime.js'))
const stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
const ui = require(join(consoleDir, 'ui-kit.js'))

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
next:: @review

## NN Step: Review
slug:: review
step_type:: task
executor:: human
next:: @done

## NN Step: Done
slug:: done
step_type:: task
`

// The run is on `review`: `generate` is a step it already left, so a link to it must NOT
// fall back to the step the run is on.
const EVENTS = [
  { kind: 'started', actor: 'ana' },
  { kind: 'step_started', step: 'generate', attempt: 1 },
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
    schema: { concepts: [{ name: 'Procedure' }, { name: 'Procedure Run' }] },
    model: {
      meta: {
        modelId: 'evaluate',
        domainId: 'evaluate-1234',
        models: [
          { id: 'evaluate', title: 'Evaluate' },
          { id: 'r1', title: 'r1' },
        ],
      },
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

// The link is the skill's own `navigator-run-step` form, so the documented URL is the one proven.
const skillText = readFileSync(
  join(resolve(here, '..'), 'skills', 'nn-navigation', 'SKILL.md'),
  'utf8',
)
const template = /^navigator-run-step\s+(\S+)/m.exec(skillText)?.[1] ?? ''
const link = (step) =>
  'http://localhost/' +
  template
    .replaceAll('{run_model}', 'r1')
    .replaceAll('{run_id}', 'r1%40r1')
    .replaceAll('{step}', step)

describe('#1638 a run link with &step= opens the run on that step (real sheet, real stepper)', () => {
  let ctx

  beforeEach(() => {
    globalThis.nnProcedureStepper = stepper
    globalThis.nnUI = ui
  })

  afterEach(() => {
    ctx?.dom.window.close()
    delete globalThis.nnProcedureStepper
    delete globalThis.nnUI
  })

  function open(step) {
    const p = payload()
    const sheets = runtime.createSheetRegistry()
    const file = join(specs, 'runs', 'assets', 'console-sheet-procedure-run.js')
    new Function('registerSheet', readFileSync(file, 'utf8'))(
      sheets.registrar('procedure-run', 'test'),
    )
    ctx = bootConsole({ model: p.model, schema: p.schema, sheets, url: link(step) })
    const { document } = ctx
    const card = document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
    assert.ok(card, 'the run element opens in Navigator')
    card.__mountBody()
    return document
  }

  it('shows the requested step in the spine and its panel, and keeps the turn mark on the run step', () => {
    const document = open('generate')
    assert.equal(document.querySelector('.ptv-row.sel')?.getAttribute('data-step'), 'generate')
    assert.equal(
      document.querySelector('[data-step-panel]')?.getAttribute('data-step-panel'),
      'generate',
      'the panel is the requested step, not the step the run is on',
    )
    assert.match(document.querySelector('.ptv-row.sel').textContent, /Generate/)
    assert.doesNotMatch(document.querySelector('.ptv-row.sel').textContent, /CURRENT|YOUR TURN/)
    assert.match(
      document.querySelector('.ptv-turn-mark')?.closest('.ptv-row').textContent,
      /Review/,
    )
    assert.equal(
      document.querySelector('[data-proc-turn]')?.textContent.includes('Review'),
      true,
      'a step the run already left says where the run is now',
    )
  })

  it('reads the link from the skill contract', () => {
    assert.match(
      template,
      /^#navigator&focus=\{run_model\}&concept=Procedure%20Run&element=\{run_id\}&step=\{step\}$/,
    )
  })

  it('opens the step the run is on when the link names no step', () => {
    const document = open('')
    assert.equal(document.querySelector('[data-proc-turn]'), null)
    assert.equal(
      document.querySelector('[data-step-panel]')?.getAttribute('data-step-panel'),
      'review',
    )
  })

  it('falls back to the step the run is on when the slug is not in the procedure of the run', () => {
    const document = open('no-such-step')
    assert.equal(
      document.querySelector('[data-step-panel]')?.getAttribute('data-step-panel'),
      'review',
    )
  })
})
