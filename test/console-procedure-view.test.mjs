import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { collectProcedureRuns } from '../scripts/export-console.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const consoleDir = join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console')
const sheetPath = join(
  repoRoot,
  'iNNfo',
  'specs',
  'bluepriNNts',
  'procedures',
  'assets',
  'console-sheet-step.js',
)
const stepperPath = join(consoleDir, 'render-procedure-stepper.js')
const runtimePath = join(consoleDir, 'nn-runtime.js')
const require = createRequire(import.meta.url)
const runtime = require(runtimePath)
// The graph and the run state come from nn-core (the payload mirror the exporter loads), never
// from a browser re-implementation: the fixtures below are built with the same functions.
const core = require(join(consoleDir, 'console-payload.generated.cjs'))

const FILE = 'kNNowledge/review_procedures_NN.md'
const REVIEW = `---
level: 3
parent_spec:
  name: "procedures_V_0-8-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Review"
---

# NN Procedure

## NN Procedure: Review
slug:: review-procedure
summary:: Reviews a draft before it is published.
category:: editorial

Covers the review of one draft.

### NN Step: Draft
slug:: draft
step_type:: task
executor:: agent
next:: @review
output:: @draft-doc
Write the draft of **Publish**.

### NN Step: Review
slug:: review
step_type:: decision
executor:: human
decision:: Approve the draft?
input:: @draft-doc
next:: [approve → @publish, decline → @rework]

### NN Step: Publish
slug:: publish
step_type:: task

### NN Step: Rework
slug:: rework
step_type:: task

# NN Artifact

## NN Artifact: Draft Doc
slug:: draft-doc
verify:: file:draft.md
`

const SPINE = `---
level: 3
parent_spec:
  name: "procedures_V_0-8-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Spine"
---

# NN Procedure

## NN Procedure: Spine

### NN Step: Later
slug:: later
step_type:: task
executor:: agent

### NN Step: First
slug:: first
step_type:: task
executor:: agent
next:: @later
`

const graphOf = (text) => core.procedureGraph(core.parseKnowledge(text))

/** Payload elements of the review model, as the exporter flattens them (modelFile + slug). */
function elementsOf(text, file) {
  const parsed = core.parseKnowledge(text)
  const out = []
  for (const [concept, nodes] of parsed.elements) {
    for (const n of nodes) {
      out.push({
        id: `review@${n.slug}`,
        slug: n.slug,
        concept,
        name: n.name,
        description: n.description || '',
        fields: Object.fromEntries(Object.entries(n.fields).map(([k, v]) => [k, String(v)])),
        modelFile: file,
      })
    }
  }
  return out
}

/**
 * The run model a list of events describes (design §3.1): the test fixtures state a run as
 * events, and the fold now reads state. The events are only a compact way to stage rows.
 */
function runModelOfEvents(events, state = 'open') {
  const steps = {}
  const artifacts = {}
  let runState = state
  for (const e of events) {
    if (e.kind === 'step_started')
      steps[e.step] = { status: 'active', attempt: e.attempt ?? 1, inputs: e.inputs ?? {} }
    else if (e.kind === 'step_waiting' && steps[e.step])
      steps[e.step] = { ...steps[e.step], status: 'waiting', waitingOn: e.value }
    else if (e.kind === 'step_completed' && steps[e.step])
      steps[e.step] = {
        status: 'done',
        attempt: steps[e.step].attempt,
        ...(e.outcome ? { outcome: e.outcome } : {}),
        ...(e.next ? { next: e.next } : {}),
      }
    else if (e.kind === 'step_failed' && steps[e.step])
      steps[e.step] = { ...steps[e.step], status: 'failed', failure: e.value }
    else if (
      e.kind === 'artifact_validated' ||
      e.kind === 'artifact_rejected' ||
      e.kind === 'artifact_produced'
    )
      artifacts[e.field] = {
        kind: 'file',
        status: e.kind.slice('artifact_'.length),
        ...(e.value ? { value: e.value } : {}),
        ...(e.rev ? { rev: e.rev } : {}),
        ...(e.step ? { step: e.step } : {}),
      }
    else if (e.kind === 'interrupted') runState = 'paused'
    else if (['completed', 'failed', 'cancelled'].includes(e.kind)) runState = e.kind
  }
  return {
    state: runState,
    seq: 1,
    procedure: '',
    defRev: null,
    params: {},
    steps,
    artifacts,
    inputs: {},
    attempts: {},
  }
}

function runOf(id, graph, events, defRev = 'V_1-0-0') {
  const model = runModelOfEvents(events)
  model.defRev = defRev
  return {
    id,
    file: `runs/${id}/${id}_runs_NN.md`,
    closed: false,
    defRev,
    params: {},
    events,
    state: core.foldRun(graph, model, { defRev }),
  }
}

const APPROVED = [
  { kind: 'started', actor: 'ana' },
  { kind: 'step_started', step: 'draft', attempt: 1 },
  { kind: 'artifact_validated', step: 'draft', field: 'draft-doc', value: 'draft.md', rev: 'd1' },
  { kind: 'step_completed', step: 'draft', next: 'review' },
  { kind: 'step_started', step: 'review', attempt: 1 },
  { kind: 'step_completed', step: 'review', outcome: 'approve', next: 'publish' },
]

function payload({ runs = [], text = REVIEW, procedures } = {}) {
  const graph = graphOf(text)
  return {
    schema: { concepts: [{ name: 'Work', weight: 100 }], ...(procedures ? { procedures } : {}) },
    model: {
      meta: { title: 'Review Domain' },
      elements: elementsOf(text, FILE),
      matrices: [],
      procedureGraphs: [{ file: FILE, title: 'Review', graph, runs: runs.map((r) => r(graph)) }],
    },
  }
}

// The stepper module: the step card the bluepriNNt's Step sheet draws through mountStepSheet.
describe('procedure stepper', () => {
  let doc
  let container
  let stepper

  beforeEach(() => {
    const dom = new JSDOM('<!doctype html><html><body><div id="c"></div></body></html>')
    doc = dom.window.document
    container = doc.getElementById('c')
    global.document = doc
    global.nnConsole = runtime
    stepper = require(stepperPath)
  })

  const mount = (p, context) => {
    const handle = stepper.mount(container, p)
    if (context) context.after(() => handle.unmount())
    return handle
  }
  // A procedure opens on its Definition: a test about a run opts in by opening the first one.
  const mountOnRun = (p, context) => {
    const handle = mount(p, context)
    const chip = container.querySelector('button.proc-run[data-run-id]')
    if (chip) chip.click()
    return handle
  }
  const texts = (selector) => [...container.querySelectorAll(selector)].map((n) => n.textContent)

  it('renders the procedure graph from procedureGraph, decision branches included, when there is no run', (context) => {
    const handle = mount(payload(), context)
    assert.equal(handle.ok, true)
    assert.equal(handle.steps, 4, 'the container-less graph has four steps')
    assert.deepEqual(texts('.dag-node .node-title'), ['Draft', 'Review', 'Publish', 'Rework'])
    // A list has no edges: the fork shows as the two targets sharing a layer, and as the one
    // decision node's own class. The step card below spells both branches out in words.
    assert.equal(container.querySelectorAll('.dag-node.decision').length, 1)
    const [publish, rework] = ['publish', 'rework'].map((s) =>
      container.querySelector(`.dag-node[data-step="${s}"]`),
    )
    assert.equal(publish.getAttribute('data-layer'), rework.getAttribute('data-layer'))
    assert.match(container.querySelector('.proc-run-state').textContent, /No run/)
    // The decision step lists each branch with its guard.
    container
      .querySelector('.dag-node[data-step="review"]')
      .dispatchEvent(new doc.defaultView.Event('click'))
    const branches = texts('.exec-step-card .branch-outcome')
    assert.deepEqual(branches, ['Approve → Publish', 'Decline → Rework'])
    assert.match(container.querySelector('.exec-step-card').textContent, /Approve the draft\?/)
  })

  it('counts procedures and runs on the view tabs, never "1 procedures"', (context) => {
    mount(payload(), context)
    // The counts live on the tabs that own the lists now; the summary strip is gone.
    assert.equal(container.querySelector('.proc-structure-summary'), null)
    const procedures = container.querySelector(
      '[data-procedure-mode-count="procedures"]',
    ).textContent
    const executions = container.querySelector('[data-procedure-mode-count="runs"]').textContent
    assert.equal(procedures, '1')
    assert.match(executions, /^\d+$/)
    assert.doesNotMatch(container.textContent, /\b1 (procedures|runs)\b/)
    assert.doesNotMatch(container.textContent, /flow graph shows the same steps/)
  })

  it('puts the flow graph in the last column and opens one step card inside the timeline', (context) => {
    mount(payload(), context)
    const ws = container.querySelector('.exec-workspace')
    // The runs, the run state and the timeline are the wide left column; the graph is the
    // narrow one on the right, so it stays visible while the answer form scrolls.
    assert.match(ws.children[0].className, /proc-main/)
    assert.match(ws.children[1].className, /proc-rail/)
    assert.ok(ws.children[0].querySelector('.proc-nav'), 'the runs list lives in the run column')
    // One toggle per step, the one the view points at open, and its card inside its own row.
    const toggles = () => [...container.querySelectorAll('[data-proc-step-toggle]')]
    assert.equal(toggles().length, 4)
    const open = () => toggles().filter((t) => t.getAttribute('aria-expanded') === 'true')
    assert.equal(open().length, 1, 'a single step is open')
    assert.equal(open()[0].getAttribute('data-proc-step-toggle'), 'draft')
    assert.ok(
      open()[0].closest('.doc-step').querySelector('.exec-step-card'),
      'the card opens in place',
    )
    // Opening another step moves the card with it.
    container
      .querySelector('[data-proc-step-toggle="review"]')
      .dispatchEvent(new doc.defaultView.Event('click'))
    assert.equal(open()[0].getAttribute('data-proc-step-toggle'), 'review')
    assert.ok(
      open()[0].closest('.doc-step').querySelector('.exec-step-card'),
      'the card follows the open step',
    )
  })

  it('shows the graph diagnostics instead of hiding them', (context) => {
    const broken = REVIEW.replace(
      'next:: [approve → @publish, decline → @rework]',
      'next:: [approve → @publish, decline → @ghost]',
    )
    mount(payload({ text: broken }), context)
    const items = [...container.querySelectorAll('.proc-defect-item')]
    assert.ok(
      items.some(
        (i) => i.getAttribute('data-defect-kind') === 'UNKNOWN_NEXT' && /ghost/.test(i.textContent),
      ),
    )
  })

  it("shows a run's folded state: current step, done steps and the decision outcome taken", (context) => {
    mountOnRun(payload({ runs: [(g) => runOf('r1', g, APPROVED)] }), context)
    const run = container.querySelector('.proc-run[data-run-id="r1"]')
    assert.ok(run, 'the run is listed')
    const row = container.querySelector('tr[data-element-id="r1"]')
    assert.ok(row, 'the shared execution table identifies the run')
    assert.match(row.textContent, /Open/)
    // The current step is the run bar's job; the panel keeps the reference facts.
    const bar = container.querySelector('.proc-runbar').textContent
    assert.match(bar, /Step 3 of 4 · Publish/)
    assert.match(bar, /2 done · 1 in progress · 0 remaining/)
    const state = container.querySelector('.proc-run-state').textContent
    assert.match(state, /Path: Draft → Review → Publish/)
    const statusOf = (s) =>
      container.querySelector(`.dag-node[data-step="${s}"]`).getAttribute('data-status')
    assert.deepEqual(['draft', 'review', 'publish', 'rework'].map(statusOf), [
      'done',
      'done',
      'pending',
      'off_path',
    ])
    assert.ok(
      container.querySelector('.dag-node[data-step="publish"]').classList.contains('current'),
    )
    container
      .querySelector('.dag-node[data-step="review"]')
      .dispatchEvent(new doc.defaultView.Event('click'))
    assert.match(
      container.querySelector('.exec-step-card').textContent,
      /Outcome: approve → Publish/,
    )
    // The artifact is a chip now: its name, its state and the file, not one flat string.
    const artifact = container.querySelector('.proc-run-artifacts [data-proc-artifact]')
    assert.ok(artifact, 'the artifact has a chip')
    assert.match(artifact.querySelector('.proc-artifact-name').textContent, /Draft Doc/)
    assert.match(artifact.querySelector('.proc-artifact-state').textContent, /validated/)
    // The model is the state, so the view draws no event log: the run's history is its change
    // log, read from the change files, never rendered as a list of events.
    assert.equal(container.querySelector('.proc-run-events'), null, 'no event log')
  })

  it('lists the timeline in spine order and says step X of Y with done, current and remaining counts', (context) => {
    const p = payload({
      text: SPINE,
      runs: [
        (g) =>
          runOf('r1', g, [
            { kind: 'started', actor: 'ana' },
            { kind: 'step_started', step: 'first', attempt: 1 },
          ]),
      ],
    })
    mountOnRun(p, context)
    const bar = container.querySelector('.proc-runbar').textContent
    assert.match(bar, /Step 1 of 2 · First/)
    assert.match(bar, /0 done · 1 in progress · 1 remaining/)
    const rows = [...container.querySelectorAll('.proc-stepper > .doc-step')]
    assert.deepEqual(
      rows.map((r) => r.getAttribute('data-step')),
      ['first', 'later'],
      'the timeline follows the spine, not document order',
    )
    assert.deepEqual(
      rows.map((r) => r.querySelector('.proc-timeline-number').textContent),
      ['01', '02'],
    )
    assert.deepEqual(
      rows.map((r) => r.querySelector('.proc-step-toggle .badge').textContent),
      ['current', 'pending'],
    )
    assert.match(
      container.querySelector('.proc-flow-progress').textContent,
      /0 done · 1 in progress · 1 remaining/,
    )
  })

  it('shows the drift of a run pinned to another definition revision', (context) => {
    mountOnRun(
      payload({ runs: [(g) => runOf('old', g, APPROVED.slice(0, 2), 'V_0-9-0')] }),
      context,
    )
    const drift = container.querySelector('.proc-run-drift')
    assert.ok(drift, 'drift rendered')
    assert.match(drift.textContent, /V_0-9-0/)
    assert.match(drift.textContent, /V_1-0-0/)
    assert.ok(container.querySelector('.proc-run[data-run-id="old"]'), 'the run remains listed')
  })

  it('shows the next action as the runner tool call an agent makes, never a CLI', (context) => {
    mountOnRun(payload({ runs: [(g) => runOf('r1', g, APPROVED)] }), context)
    const next = container.querySelector('.proc-run-next').textContent
    assert.match(next, /procedure_state \{"run":"r1"\}/)
    assert.match(next, /procedure_record \{"run":"r1"/)
    assert.doesNotMatch(container.textContent, /nn-cli/)
  })

  it('carries no hardcoded decision gate, fake CLI snippet or write controls', (context) => {
    mount(payload({ runs: [(g) => runOf('r1', g, APPROVED)] }), context)
    container
      .querySelector('.dag-node[data-step="review"]')
      .dispatchEvent(new doc.defaultView.Event('click'))
    for (const selector of [
      '.exec-decision-box',
      '.btn-branch',
      '.exec-cli-snippet',
      '.exec-actions-row',
      '.btn-export-log',
      '[data-nn-timer]',
    ]) {
      assert.equal(container.querySelector(selector), null, `${selector} must not render`)
    }
    const code = readFileSync(stepperPath, 'utf8')
    assert.doesNotMatch(code, /nn-cli|Decision Gate|Proceed Path|Rework \/ Alternate/)
  })

  it('lists a run whose procedure definition is not in the export, without state', (context) => {
    const p = payload()
    p.model.procedureGraphs.push({
      file: 'bluepriNNt:procedures/x_procedures_NN.md',
      title: 'bluepriNNt:procedures/x_procedures_NN.md',
      graph: null,
      runs: [
        {
          id: 'floor-1',
          file: 'runs/floor-1/floor-1_runs_NN.md',
          closed: false,
          defRev: 'V_1-0-0',
          params: {},
          events: [],
          state: null,
        },
      ],
    })
    mount(p, context)
    // The tree lives behind the picker now: open it before choosing.
    container.querySelector('[data-procedure-picker-trigger]').click()
    const procedure = container.querySelector('[data-procedure-tree-select*=x_procedures_NN]')
    procedure.click()
    assert.match(container.textContent, /not in this export/)
    assert.ok(container.querySelector('.proc-run[data-run-id="floor-1"]'))
  })

  it('shows an empty state when the export carries no procedure graph', (context) => {
    mount({ schema: {}, model: { elements: [], matrices: [] } }, context)
    assert.match(container.textContent, /No procedures in this export/)
  })

  it('renders into its own container with no global ids', () => {
    const handle = stepper.mount(container, payload({ runs: [(g) => runOf('r1', g, APPROVED)] }))
    assert.ok(container.querySelector('.nn-procedure-view'), 'built inside the container')
    assert.equal(
      container.querySelectorAll('[id]').length,
      0,
      'no element in the view carries an id',
    )
    handle.unmount()
    assert.equal(container.innerHTML, '')
  })

  it('renders Markdown descriptions with references as pills', (context) => {
    global.nnUI = require(join(consoleDir, 'ui-kit.js'))
    context.after(() => {
      delete global.nnUI
    })
    const opened = []
    global.nnConsole = { ...runtime, renderRefDialog: (_doc, element) => opened.push(element.id) }
    mount(payload(), context)
    const description = container.querySelector('.exec-step-desc')
    assert.equal(description.querySelector('strong')?.textContent, 'Publish')
    const reference = description.querySelector('[data-nn-component=ku-unit]')
    assert.ok(reference, 'prose reference remains a pill')
    reference.click()
    assert.deepEqual(opened, ['review@publish'])
  })

  it('keeps HTML and unsafe URLs inert in Markdown descriptions', (context) => {
    global.nnUI = require(join(consoleDir, 'ui-kit.js'))
    context.after(() => {
      delete global.nnUI
    })
    const p = payload()
    p.model.elements.find((e) => e.slug === 'draft').description =
      '**Safe**\n\n<img src=x onerror=1><script>alert(1)</script>\n\n[bad](javascript:alert)'
    mount(p, context)
    const description = container.querySelector('.exec-step-desc')
    assert.equal(description.querySelector('strong')?.textContent, 'Safe')
    assert.equal(description.querySelector('img, script, a'), null)
    assert.match(description.textContent, /<img src=x onerror=1>/)
  })

  it('lists the blueprint procedures with usage first as "Getting started", never a shadowed one', (context) => {
    mount(
      payload({
        procedures: [
          { id: 'generate-docsify-suite', name: 'Generate Docsify Suite' },
          { id: 'usage', name: 'Getting started' },
          { id: 'check', name: 'Beta check', status: 'shadowed', shadowed_by: 'alpha' },
        ],
      }),
      context,
    )
    const items = [
      ...container.querySelectorAll('[data-nn-procedures="blueprint"] .proc-blueprint-item'),
    ]
    assert.deepEqual(
      items.map((i) => i.getAttribute('data-procedure-id')),
      ['usage', 'generate-docsify-suite'],
    )
    assert.equal(items[0].textContent, 'Getting started')
  })

  it('derives the procedure contract from the step graph, never from header fields', (context) => {
    mount(payload(), context)
    const ficha = container.querySelector('.proc-ficha')
    assert.equal(
      ficha.querySelector('.proc-ficha-summary').textContent,
      'Reviews a draft before it is published.',
    )
    assert.equal(ficha.querySelector('.proc-ficha-category').textContent, 'Category: editorial')
    // The removed header fields never reach the ficha: the step graph is the only source.
    assert.equal(ficha.querySelector('.proc-ficha-inputs_required'), null)
    assert.equal(ficha.querySelector('.proc-ficha-outputs_expected'), null)
    assert.doesNotMatch(container.textContent, /Executed by|No catalog entry linked/)
  })

  it('renders no ficha for a document without a Procedure header', (context) => {
    const p = payload()
    p.model.elements = p.model.elements.filter((e) => e.concept !== 'Procedure')
    mount(p, context)
    assert.equal(container.querySelector('.proc-ficha'), null)
    assert.doesNotMatch(container.textContent, /No catalog entry linked/)
  })

  it('shows the RACI roles of a step-roles matrix row named by the step slug', (context) => {
    const p = payload()
    p.model.matrices = [
      {
        name: 'step-roles matrix',
        modelFile: FILE,
        cols: ['Editor', 'Reviewer'],
        cells: { draft: { Editor: 'R', Reviewer: 'C' }, Publish: { Editor: 'A' } },
      },
    ]
    mount(p, context)
    // The card opens on the start step, `draft`: its row is keyed by slug, not by name.
    assert.deepEqual(texts('.exec-raci-box .raci-item'), ['R Editor', 'C Reviewer'])
  })

  // Installs the bluepriNNt's step sheet the way an export does (the asset bound to a
  // registrar), in a registry of its own so no other test sees it.
  const withStepSheet = (context) => {
    const sheets = runtime.createSheetRegistry()
    new Function('registerSheet', readFileSync(sheetPath, 'utf8'))(
      sheets.registrar('step', 'bluepriNNt:procedures/assets/console-sheet-step.js'),
    )
    global.nnUI = require(join(consoleDir, 'ui-kit.js'))
    global.nnProcedureStepper = stepper
    global.nnConsole = {
      ...runtime,
      elementSheetMount: (d, element, incoming, options) =>
        runtime.elementSheetMount(d, element, incoming, { ...options, sheets }),
    }
    context.after(() => {
      delete global.nnUI
      delete global.nnProcedureStepper
    })
  }

  it('opens the step as its Work element card, with the step sheet first and the fields one tab away', (context) => {
    withStepSheet(context)
    mount(payload(), context)
    const card = container.querySelector('[data-nn-component=element-card][data-step="draft"]')
    assert.ok(card, 'the open step is an element card')
    assert.deepEqual(
      [...card.querySelectorAll('.nn-sheet-tab')].map(
        (tab) => tab.getAttribute('aria-label') || tab.textContent,
      ),
      ['Step', 'Generic'],
    )
    const sheet = card.querySelector('.nn-sheet-panel[data-sheet-id="step"]')
    assert.equal(sheet.hidden, false, 'the step sheet is the face the card opens on')
    assert.equal(sheet.querySelector('.exec-step-desc strong')?.textContent, 'Publish')
    assert.match(sheet.querySelector('.step-type-pill').textContent, /TASK/)
    assert.ok(sheet.querySelector('[data-proc-system="agent"]'), 'the executor reads in the sheet')
    const generic = card.querySelector('.nn-sheet-panel[data-sheet-id="generic"]')
    assert.equal(generic.hidden, true)
    assert.match(generic.textContent, /executor/)
  })

  it('keeps the run controls on the card, outside every sheet tab', (context) => {
    withStepSheet(context)
    const AT_REVIEW = APPROVED.slice(0, 5)
    // A store makes the console editable: without one the view offers no answer at all.
    const store = { drafts: () => [], propose: (p) => p }
    const handle = stepper.mount(container, payload({ runs: [(g) => runOf('r1', g, AT_REVIEW)] }), {
      store,
    })
    context.after(() => handle.unmount())
    container.querySelector('button.proc-run[data-run-id]').click()
    const approve = container.querySelector('[data-proc-outcome="approve"]')
    assert.ok(approve, 'the decision is offered on the open step')
    assert.ok(approve.closest('[data-nn-component=element-card][data-step="review"]'))
    assert.equal(approve.closest('.nn-sheet-panel'), null, 'a tab switch never hides the answer')
    const sheet = container.querySelector('.nn-sheet-panel[data-sheet-id="step"]')
    assert.equal(sheet.querySelector('.exec-step-question').textContent, 'Approve the draft?')
  })

  it('reads a Work element on its own, with no procedure graph to lean on', () => {
    const element = payload().model.elements.find((e) => e.slug === 'draft')
    const host = doc.createElement('div')
    stepper.mountStepSheet({ doc, container: host, unitData: element, payload: {} })
    assert.match(host.querySelector('.step-type-pill').textContent, /TASK/)
    assert.match(host.querySelector('.exec-step-desc').textContent, /Write the draft of/)
  })

  it('opens the called procedure when a call step is clicked', (context) => {
    const CALLED = 'kNNowledge/publish_procedures_NN.md'
    const called = `---
level: 3
parent_spec:
  name: "procedures_V_0-8-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Publish a Draft"
---

# NN Procedure

## NN Procedure: Publish a Draft
slug:: publish-a-draft
summary:: Publishes an approved draft.

### NN Step: Upload
slug:: upload
`
    const text = REVIEW.replace('next:: @review\n', 'next:: @review\ncall:: publish-a-draft\n')
    const p = payload({ text })
    p.model.elements = p.model.elements.concat(elementsOf(called, CALLED))
    p.model.procedureGraphs.push({
      file: CALLED,
      title: 'Publish a Draft',
      graph: graphOf(called),
      runs: [],
    })
    mount(p, context)
    const link = container.querySelector('.exec-step-call .exec-step-call-link')
    assert.equal(link.textContent, 'Publish a Draft')
    link.click()
    assert.equal(container.querySelector('[data-procedure-title]').textContent, 'Publish a Draft')
    assert.equal(
      container.querySelector('.proc-ficha-summary').textContent,
      'Publishes an approved draft.',
    )
    assert.deepEqual(texts('.dag-node .node-title'), ['Upload'])
  })

  // Issue #1502: the step definition shows its call as the called Procedure's Knowledge Unit
  // badge, and a click opens that Procedure's sheet in the Navigator, not a modal peek.
  it('draws a call as the called Procedure badge that opens its Navigator sheet', (context) => {
    const CALLED = 'kNNowledge/publish_procedures_NN.md'
    const called = `---
level: 3
knowledge_version: "V_1-0-0"
title: "Publish a Draft"
---

# NN Procedure

## NN Procedure: Publish a Draft
slug:: publish-a-draft

### NN Step: Upload
slug:: upload
`
    const text = REVIEW.replace('next:: @review\n', 'next:: @review\ncall:: publish-a-draft\n')
    const p = payload({ text })
    p.model.elements = p.model.elements.concat(
      elementsOf(called, CALLED).map((e) => ({
        ...e,
        id: `publish@${e.slug}`,
        modelId: 'publish',
      })),
    )
    p.model.procedureGraphs.push({
      file: CALLED,
      title: 'Publish a Draft',
      graph: graphOf(called),
      runs: [],
    })
    const opened = []
    global.nnUI = require(join(consoleDir, 'ui-kit.js'))
    global.nnConsole = {
      ...runtime,
      openInNavigator: (_doc, target) => {
        opened.push(target)
        return true
      },
    }
    context.after(() => {
      delete global.nnUI
      global.nnConsole = runtime
    })
    mount(p, context)
    const badge = container.querySelector(
      '.exec-step-call-fact [data-proc-call-target="kNNowledge/publish_procedures_NN.md"]',
    )
    assert.ok(badge, 'the call is a Knowledge Unit badge of the called Procedure')
    badge.click()
    assert.equal(opened.length, 1)
    assert.equal(opened[0].concept, 'Procedure')
    assert.equal(opened[0].element, 'publish@publish-a-draft')
    assert.equal(opened[0].focus, 'publish')
  })

  // A slug two documents of the folder share names neither: the call stays plain text.
  it('leaves a call to a Procedure slug two documents share as plain text', (context) => {
    const called = `---
level: 3
knowledge_version: "V_1-0-0"
title: "Publish a Draft"
---

# NN Procedure

## NN Procedure: Publish a Draft
slug:: publish-a-draft

### NN Step: Upload
slug:: upload
`
    const text = REVIEW.replace('next:: @review\n', 'next:: @review\ncall:: publish-a-draft\n')
    const p = payload({ text })
    for (const file of [
      'kNNowledge/publish_procedures_NN.md',
      'kNNowledge/publish_again_procedures_NN.md',
    ]) {
      p.model.elements = p.model.elements.concat(elementsOf(called, file))
      p.model.procedureGraphs.push({
        file,
        title: 'Publish a Draft',
        graph: graphOf(called),
        runs: [],
      })
    }
    global.nnUI = require(join(consoleDir, 'ui-kit.js'))
    context.after(() => {
      delete global.nnUI
    })
    mount(p, context)
    const fact = container.querySelector('.exec-step-call-fact')
    assert.equal(fact.querySelector('[data-proc-call-target]'), null)
    assert.equal(fact.textContent, 'Calls: publish-a-draft')
  })

  it('shows the slot name of a call step whose target is a slot', (context) => {
    const text = REVIEW.replace('next:: @review\n', 'next:: @review\ncall:: {publisher}\n')
    mount(payload({ text }), context)
    const call = container.querySelector('.exec-step-call')
    assert.equal(call.querySelector('.exec-step-call-link'), null)
    assert.equal(call.querySelector('.exec-step-call-target').textContent, 'publisher')
  })

  it('draws the step icon through nnIcons, the sprite the console actually provides', (context) => {
    global.nnIcons = require(join(consoleDir, 'nn-icons.js'))
    context.after(() => {
      delete global.nnIcons
    })
    mount(payload(), context)
    // Before this, the view read `nnVisuals.iconSvg`, which the console no longer sets:
    // the pill rendered as a bare " TASK" with no icon at all.
    const pill = container.querySelector('.step-type-pill')
    assert.ok(pill.querySelector('svg'), 'the type pill carries an icon')
    assert.ok(
      container.querySelector('.exec-col-header svg'),
      'the workflow header carries one too',
    )
  })

  it('reads the icon module the way nn-runtime does, and never the retired nnVisuals', () => {
    const code = readFileSync(stepperPath, 'utf8')
    assert.match(code, /typeof nnIcons !== 'undefined'/, 'same lookup as the shell')
    // No executable reference to the retired global survives (comments may explain it).
    const executable = code
      .split('\n')
      .filter((l) => !/^\s*\/\//.test(l))
      .join('\n')
    assert.doesNotMatch(executable, /nnVisuals/, 'the retired global is gone from the code')
  })

  it('states every class the run panel relies on, so nothing renders unstyled', () => {
    // The panel is built from these classes; a missing rule leaves it browser-default,
    // which is what shipped: the run panel had no shape at all.
    const css = readFileSync(join(consoleDir, 'nn-ui.css'), 'utf8')
    const missing = [
      '.proc-runs',
      '.proc-runs-label',
      '.proc-ficha',
      '.proc-ficha-summary',
      '.proc-run-state',
      '.proc-run-next',
      '.proc-run-drift',
      '.proc-structure-summary',
      '.dag-node.current',
      '.dag-node.selected',
    ].filter((sel) => !css.includes(sel))
    assert.deepEqual(missing, [], 'every class the panel builds has a rule')
  })
})

describe('collectProcedureRuns (export)', () => {
  const runText = (procedure) => `---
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
params:: "{}"
procedure:: ${procedure}
seq:: 2
status:: open

# NN Step Run
## NN Step Run: Draft
slug:: draft
status:: active
attempt:: 1
`

  it('carries each procedure graph and its runs folded by nn-core', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'nn-proc-export-'))
    context.after(() => rmSync(root, { recursive: true, force: true }))
    const model = (rel, content) => ({
      filePath: join(root, rel),
      content,
      fm: core.parseFrontmatter(content),
    })
    const procedure = model(FILE, REVIEW)
    const run = model('runs/r1/r1_runs_NN.md', runText(FILE))
    const out = collectProcedureRuns({
      root,
      models: [procedure, run],
      payloadModels: [procedure, run],
      wholeDomain: true,
      helper: core,
      compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
    })
    assert.equal(out.length, 1)
    assert.equal(out[0].file, FILE)
    assert.deepEqual(out[0].graph, graphOf(REVIEW))
    assert.equal(out[0].runs.length, 1)
    const [r1] = out[0].runs
    assert.equal(r1.id, 'r1')
    // The payload carries the run's rows, never a derived event list.
    assert.equal(r1.events, undefined)
    assert.equal(r1.model.steps.draft.status, 'active')
    assert.equal(r1.state.currentStep, 'draft')
  })

  it('carries installed blueprint package procedures as graph entries keyed by package address', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'nn-proc-export-'))
    context.after(() => rmSync(root, { recursive: true, force: true }))
    const pkg = join(root, 'specs', 'bluepriNNts', 'domaiNN')
    mkdirSync(join(pkg, 'procedures'), { recursive: true })
    writeFileSync(join(pkg, 'spec_NN.md'), 'installed')
    writeFileSync(join(pkg, 'procedures', 'review_procedures_NN.md'), REVIEW)
    const procedures = [
      {
        id: 'review-procedure',
        name: 'Review',
        path: 'procedures/review_procedures_NN.md',
        def: { scope: 'bluepriNNt:domaiNN', doc: 'procedures/review_procedures_NN.md', slots: [] },
        status: 'selected',
      },
      {
        id: 'lost-procedure',
        name: 'Lost',
        path: 'procedures/lost_procedures_NN.md',
        def: { scope: 'bluepriNNt:domaiNN', doc: 'procedures/lost_procedures_NN.md', slots: [] },
        status: 'shadowed',
      },
    ]
    const out = collectProcedureRuns({
      root,
      models: [],
      payloadModels: [],
      wholeDomain: true,
      helper: core,
      compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
      procedures,
    })
    assert.equal(out.length, 1)
    assert.equal(out[0].file, 'bluepriNNt:domaiNN/procedures/review_procedures_NN.md')
    assert.equal(out[0].title, 'Review')
    assert.deepEqual(out[0].graph, graphOf(REVIEW))
    assert.deepEqual(out[0].runs, [])
    assert.equal(out[0].origin.kind, 'blueprint')
    assert.equal(out[0].origin.blueprint, 'domaiNN')
    assert.equal(out[0].origin.installed, true)
  })

  it('links a package run to the package procedure entry without duplicating it', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'nn-proc-export-'))
    context.after(() => rmSync(root, { recursive: true, force: true }))
    const pkg = join(root, 'specs', 'bluepriNNts', 'domaiNN')
    mkdirSync(join(pkg, 'procedures'), { recursive: true })
    writeFileSync(join(pkg, 'spec_NN.md'), 'installed')
    writeFileSync(join(pkg, 'procedures', 'review_procedures_NN.md'), REVIEW)
    const content = runText('bluepriNNt:domaiNN/procedures/review_procedures_NN.md')
    const run = {
      filePath: join(root, 'runs/r1/r1_runs_NN.md'),
      content,
      fm: core.parseFrontmatter(content),
    }
    const out = collectProcedureRuns({
      root,
      models: [run],
      payloadModels: [run],
      wholeDomain: true,
      helper: core,
      compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
      procedures: [
        {
          id: 'review-procedure',
          path: 'procedures/review_procedures_NN.md',
          def: {
            scope: 'bluepriNNt:domaiNN',
            doc: 'procedures/review_procedures_NN.md',
            slots: [],
          },
          status: 'selected',
        },
      ],
    })
    assert.equal(out.length, 1)
    assert.equal(out[0].file, 'bluepriNNt:domaiNN/procedures/review_procedures_NN.md')
    assert.deepEqual(out[0].graph, graphOf(REVIEW))
    assert.equal(out[0].runs.length, 1)
    assert.equal(out[0].runs[0].state.currentStep, 'draft')
  })

  it('folds runs against procedures in installed bluepriNNt packages', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'nn-proc-export-'))
    context.after(() => rmSync(root, { recursive: true, force: true }))
    const pkg = join(root, 'specs', 'bluepriNNts', 'domaiNN')
    mkdirSync(join(pkg, 'procedures'), { recursive: true })
    writeFileSync(join(pkg, 'spec_NN.md'), 'installed')
    writeFileSync(join(pkg, 'procedures', 'review_procedures_NN.md'), REVIEW)
    const content = runText('bluepriNNt:domainn/procedures/review_procedures_NN.md')
    const run = {
      filePath: join(root, 'runs/r1/r1_runs_NN.md'),
      content,
      fm: core.parseFrontmatter(content),
    }
    const [entry] = collectProcedureRuns({
      root,
      models: [run],
      payloadModels: [run],
      wholeDomain: true,
      helper: core,
      compare: (a, b) => a.localeCompare(b),
    })
    assert.deepEqual(entry.graph, graphOf(REVIEW))
    assert.equal(entry.runs[0].state.currentStep, 'draft')
  })

  it('does not resolve package paths that escape the procedures folder', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'nn-proc-export-'))
    context.after(() => rmSync(root, { recursive: true, force: true }))
    const pkg = join(root, 'specs', 'bluepriNNts', 'domaiNN')
    mkdirSync(join(pkg, 'procedures'), { recursive: true })
    writeFileSync(join(pkg, 'spec_NN.md'), 'installed')
    writeFileSync(join(pkg, 'secret_procedures_NN.md'), REVIEW)
    const content = runText('bluepriNNt:domainn/procedures/../secret_procedures_NN.md')
    const run = {
      filePath: join(root, 'runs/r1/r1_runs_NN.md'),
      content,
      fm: core.parseFrontmatter(content),
    }
    const [entry] = collectProcedureRuns({
      root,
      models: [run],
      payloadModels: [run],
      wholeDomain: true,
      helper: core,
      compare: (a, b) => a.localeCompare(b),
    })
    assert.equal(entry.graph, null)
  })

  it('keeps a run whose procedure is a bluepriNNt package document, with no graph and no state', (context) => {
    const root = mkdtempSync(join(tmpdir(), 'nn-proc-export-'))
    context.after(() => rmSync(root, { recursive: true, force: true }))
    const content = runText('bluepriNNt:procedures/x_procedures_NN.md')
    const run = {
      filePath: join(root, 'runs/r1/r1_runs_NN.md'),
      content,
      fm: core.parseFrontmatter(content),
    }
    const out = collectProcedureRuns({
      root,
      models: [run],
      payloadModels: [run],
      wholeDomain: true,
      helper: core,
      compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
    })
    assert.equal(out.length, 1)
    assert.equal(out[0].graph, null)
    assert.equal(out[0].runs[0].state, null)
  })
})
