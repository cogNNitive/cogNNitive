import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

// The Procedure Tree view of the procedures bluepriNNt, and the custom sheets the canonical
// bluepriNNts ship. A step opens as its Work element card, through the Step sheet.

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const specs = join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts')
const consoleDir = join(specs, 'console')
const require = createRequire(import.meta.url)
const runtime = require(join(consoleDir, 'nn-runtime.js'))
const stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
const ui = require(join(consoleDir, 'ui-kit.js'))
const core = require(join(consoleDir, 'console-payload.generated.cjs'))

const VIEW = join(specs, 'procedures', 'assets', 'console-view-procedure.js')
const SHEETS = {
  step: ['procedures', 'Work', 'Step'],
  'procedure-card': ['procedures', 'Procedure', 'Procedure'],
  'step-run': ['executions', 'Step Run', 'Run'],
  'procedure-execution': ['executions', 'Procedure Execution', 'Execution'],
  source: ['sources', 'Source', 'Source'],
}
const sheetFile = (id) => join(specs, SHEETS[id][0], 'assets', `console-sheet-${id}.js`)

const FILE = 'kNNowledge/procedures/review_procedures_NN.md'
const REVIEW = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Review"
---

# NN Procedure

## NN Procedure: Review
slug:: review-procedure
summary:: Reviews a draft before it is published.

# NN Work

### NN Work: Draft
slug:: draft
step_type:: task
executor:: agent
next:: @review
Write the draft of **Publish**.

### NN Work: Review
slug:: review
step_type:: decision
executor:: human
decision:: Approve the draft?
next:: [@publish, @rework]
Check the {topic} draft.

### NN Work: Publish
slug:: publish
step_type:: task
condition:: outcome == approve

### NN Work: Rework
slug:: rework
step_type:: task
condition:: outcome == decline
`

function payload({ runs = [] } = {}) {
  const parsed = core.parseKnowledge(REVIEW)
  const elements = []
  for (const [concept, nodes] of parsed.elements) {
    for (const n of nodes) {
      elements.push({
        id: `review@${n.slug}`,
        slug: n.slug,
        concept,
        name: n.name,
        description: n.description || '',
        fields: Object.fromEntries(Object.entries(n.fields).map(([k, v]) => [k, String(v)])),
        modelFile: FILE,
      })
    }
  }
  return {
    schema: { concepts: [{ name: 'Work', weight: 100 }] },
    model: {
      meta: { title: 'Review Domain' },
      elements,
      matrices: [],
      procedureGraphs: [{ file: FILE, title: 'Review', graph: core.procedureGraph(parsed), runs }],
    },
  }
}

/** A run waiting on the human decision, as the export folds it. */
const AT_REVIEW = {
  id: 'r1',
  params: { topic: 'Q4' },
  state: {
    status: 'open',
    currentStep: 'review',
    path: ['draft', 'review'],
    steps: { draft: { status: 'done', attempt: 1 }, review: { status: 'active', attempt: 2 } },
  },
}

/** Evaluates a bluepriNNt asset the way an export inlines it: the file body as a classic script. */
function evaluate(file, name, arg) {
  new Function(name, readFileSync(file, 'utf8'))(arg)
}

function loadView() {
  let def
  evaluate(VIEW, 'registerView', (d) => {
    def = d
  })
  return def
}

describe('procedure tree view (bluepriNNt)', () => {
  let dom
  let doc
  let container
  let proposed

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body><div id="c"></div></body></html>')
    doc = dom.window.document
    container = doc.getElementById('c')
    const sheets = runtime.createSheetRegistry()
    for (const id of Object.keys(SHEETS)) {
      evaluate(sheetFile(id), 'registerSheet', sheets.registrar(id, `test:${id}`))
    }
    const page = {
      ...runtime,
      elementSheetMount: (d, element, incoming, options) =>
        runtime.elementSheetMount(d, element, incoming, { ...options, sheets }),
    }
    // The view reads its globals from its window; the stepper module reads them from Node's.
    for (const scope of [dom.window, global]) {
      scope.nnConsole = page
      scope.nnUI = ui
      scope.nnProcedureStepper = stepper
    }
    proposed = []
  })

  afterEach(() => {
    delete global.nnConsole
    delete global.nnUI
    delete global.nnProcedureStepper
  })

  const store = {
    drafts: () => proposed,
    propose: (p) => {
      proposed.push(p)
      return p
    },
  }

  /** Mounts the view and picks the one procedure in the start picker. */
  function open(p, ctx = { store }) {
    loadView().mount({ container, payload: p, ...ctx })
    const picker = container.querySelector('.ptv-picker select')
    picker.value = FILE
    picker.dispatchEvent(new dom.window.Event('change'))
  }
  const card = () => container.querySelector('.ptv-panel [data-nn-component=element-card]')
  const stepPanel = () => card().querySelector('.nn-sheet-panel[data-sheet-id="step"]')
  const rowOf = (name) =>
    [...container.querySelectorAll('.ptv-row')].find(
      (row) => row.querySelector('.ptv-name-text').textContent === name,
    )

  it('declares an editable view with order 20 and no self-declared id', () => {
    const def = loadView()
    assert.equal(def.id, undefined)
    assert.equal(def.title, 'Procedure')
    assert.equal(def.order, 20)
    assert.equal(def.kind, 'editable')
  })

  it('shows an empty state when the export carries no procedure graph', () => {
    loadView().mount({ container, payload: { schema: {}, model: { elements: [] } } })
    assert.match(container.textContent, /No procedures in this export/)
  })

  it('opens a step as its Work element card: the Step sheet first, the fields one tab away', () => {
    open(payload())
    assert.equal(container.querySelectorAll('.ptv-row').length, 4, 'one row per step')
    assert.equal(card().getAttribute('data-step'), 'draft', 'the start step opens first')
    assert.deepEqual(
      [...card().querySelectorAll('.nn-sheet-tab')].map((tab) => tab.textContent),
      ['Step', 'Generic'],
    )
    assert.equal(stepPanel().hidden, false)
    assert.equal(stepPanel().querySelector('.exec-step-desc strong').textContent, 'Publish')
    assert.equal(stepPanel().querySelector('.exec-step-next').textContent, 'Next: Review')
    assert.ok(stepPanel().querySelector('[data-proc-system="agent"]'))
    assert.equal(card().querySelector('.nn-card-head .ptv-badge').textContent, 'in definition')
    const generic = card().querySelector('.nn-sheet-panel[data-sheet-id="generic"]')
    assert.equal(generic.hidden, true)
    assert.match(generic.textContent, /executor/)
  })

  it('follows the row a person picks, branches included', () => {
    open(payload())
    rowOf('Review').click()
    assert.equal(card().getAttribute('data-step'), 'review')
    assert.equal(stepPanel().querySelector('.exec-step-question').textContent, 'Approve the draft?')
    assert.deepEqual(
      [...stepPanel().querySelectorAll('.branch-outcome')].map((b) => b.textContent),
      ['Approve → Publish', 'Decline → Rework'],
    )
  })

  it('reads a run: its slot values in the sheet, its attempts under the card', () => {
    open(payload({ runs: [AT_REVIEW] }))
    assert.equal(card().getAttribute('data-step'), 'review', 'the current step opens')
    assert.match(stepPanel().querySelector('.exec-step-desc').textContent, /Check the Q4 draft/)
    const attempts = container.querySelector('.ptv-panel .ptv-facts')
    assert.match(attempts.textContent, /Attempts\s*2/)
    assert.equal(attempts.closest('.nn-sheet-panel'), null, 'a tab switch never hides it')
  })

  it('requests a run with a procedure path nn-mcp resolves', () => {
    open(payload())
    container.querySelector('[data-ptv-run]').click()
    assert.deepEqual(proposed, [
      { kind: 'run_start', procedure: 'procedures/review_procedures_NN.md', params: {} },
    ])
  })

  it('offers no Run while a run, not the definition, is shown', () => {
    open(payload({ runs: [AT_REVIEW] }))
    const run = container.querySelector('[data-ptv-run]')
    assert.equal(run.disabled, true)
    run.click()
    assert.deepEqual(proposed, [])
  })
})

describe('canonical custom sheets', () => {
  for (const [id, [pkg, concept, title]] of Object.entries(SHEETS)) {
    it(`${pkg}/${id} registers for ${concept} and renders its unit`, () => {
      const sheets = runtime.createSheetRegistry()
      evaluate(sheetFile(id), 'registerSheet', sheets.registrar(id, `test:${id}`))
      const [def] = sheets.forUnit('element', concept)
      assert.equal(def.id, id)
      assert.equal(def.title, title)
      const doc = new JSDOM('<!doctype html><body></body>').window.document
      const host = doc.createElement('div')
      global.nnProcedureStepper = stepper
      try {
        def.mount({
          doc,
          container: host,
          unitData: { id: 'x@unit', slug: 'unit', name: 'A Unit', concept, fields: {} },
          payload: {},
          relations: [],
          incomingRelations: [],
        })
      } finally {
        delete global.nnProcedureStepper
      }
      assert.ok(host.children.length, 'the sheet draws into its panel')
    })
  }
})
