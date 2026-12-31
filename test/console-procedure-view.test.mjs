import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mountRunSheet } from './helpers/mount-run-sheet.mjs'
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
    global.nnUI = require(join(consoleDir, 'ui-kit.js'))
    stepper = require(stepperPath)
  })

  const mountOnRun = (p) => mountRunSheet(stepper, container, p)
  /** The step card of one step element, as the Navigator draws it. */
  const mountStep = (p, slug = 'draft') => {
    const element = p.model.elements.find((e) => e.slug === slug && e.modelFile === FILE)
    stepper.mountStepSheet({ doc, container, unitData: element, payload: p })
  }
  const row = (slug) => container.querySelector(`.ptv-row[data-step="${slug}"]`)
  const texts = (selector) => [...container.querySelectorAll(selector)].map((n) => n.textContent)

  it('spells out both branches of a decision step, with its question', () => {
    mountStep(payload(), 'review')
    assert.deepEqual(texts('.ptv-outcome'), ['Approve → Publish', 'Decline → Rework'])
    assert.match(container.textContent, /Approve the draft\?/)
  })

  it("shows a run's folded state: current step, done steps and the decision outcome taken", () => {
    mountOnRun(payload({ runs: [(g) => runOf('r1', g, APPROVED)] }))
    const statusOf = (s) => row(s).getAttribute('data-status')
    assert.deepEqual(['draft', 'review', 'publish', 'rework'].map(statusOf), [
      'done',
      'done',
      'current',
      'off_path',
    ])
    row('review').click()
    assert.match(container.querySelector('.ptv-facts').textContent, /Outcome.*Approve/)
    const artifact = container.querySelector('.ptv-run-artifacts [data-proc-artifact]')
    assert.ok(artifact, 'the artifact has a chip')
    assert.match(artifact.textContent, /Draft Doc/)
    assert.match(artifact.parentNode.querySelector('.nn-status-badge').textContent, /validated/)
  })

  it('follows the spine order', () => {
    mountOnRun(
      payload({
        text: SPINE,
        runs: [
          (g) =>
            runOf('r1', g, [
              { kind: 'started', actor: 'ana' },
              { kind: 'step_started', step: 'first', attempt: 1 },
            ]),
        ],
      }),
    )
    assert.doesNotMatch(container.textContent, /walked/)
    assert.deepEqual(
      [...container.querySelectorAll('.ptv-row')].map((r) => r.getAttribute('data-step')),
      ['first', 'later'],
      'the step list follows the spine, not document order',
    )
  })

  it('shows the drift of a run pinned to another definition revision', () => {
    mountOnRun(payload({ runs: [(g) => runOf('old', g, APPROVED.slice(0, 2), 'V_0-9-0')] }))
    const drift = container.querySelector('.ptv-alert')
    assert.match(drift.textContent, /Definition changed/)
    assert.match(drift.textContent, /V_0-9-0/)
    assert.match(drift.textContent, /V_1-0-0/)
  })

  it('shows the next action as the runner tool call an agent makes, never a CLI', () => {
    // The run sits on an agent step, seen through a writable console.
    const store = { drafts: () => [], propose: (p) => p }
    mountRunSheet(
      stepper,
      container,
      payload({ runs: [(g) => runOf('r1', g, APPROVED.slice(0, 2))] }),
      { store },
    )
    const next = container.querySelector('.proc-agent-hint-text').textContent
    assert.match(next, /procedure_state \{"run":"r1"\}/)
    assert.match(next, /procedure_record \{"run":"r1"/)
    assert.doesNotMatch(container.textContent, /nn-cli/)
  })

  it('carries no hardcoded decision gate, fake CLI snippet or write controls', () => {
    mountOnRun(payload({ runs: [(g) => runOf('r1', g, APPROVED)] }))
    row('review').click()
    for (const selector of [
      '.exec-decision-box',
      '.btn-branch',
      '.exec-cli-snippet',
      '.exec-actions-row',
      '.btn-export-log',
      '[data-nn-timer]',
      '[data-proc-action]',
    ]) {
      assert.equal(container.querySelector(selector), null, `${selector} must not render`)
    }
    const code = readFileSync(stepperPath, 'utf8')
    assert.doesNotMatch(code, /nn-cli|Decision Gate|Proceed Path|Rework \/ Alternate/)
  })

  it('renders Markdown descriptions with references as pills', () => {
    const opened = []
    global.nnConsole = { ...runtime, renderRefDialog: (_doc, element) => opened.push(element.id) }
    mountStep(payload())
    const description = container.querySelector('.exec-step-desc')
    assert.equal(description.querySelector('strong')?.textContent, 'Publish')
    const reference = description.querySelector('[data-nn-component=ku-unit]')
    assert.ok(reference, 'prose reference remains a pill')
    reference.click()
    assert.deepEqual(opened, ['review@publish'])
  })

  it('keeps HTML and unsafe URLs inert in Markdown descriptions', () => {
    const p = payload()
    p.model.elements.find((e) => e.slug === 'draft').description =
      '**Safe**\n\n<img src=x onerror=1><script>alert(1)</script>\n\n[bad](javascript:alert)'
    mountStep(p)
    const description = container.querySelector('.exec-step-desc')
    assert.equal(description.querySelector('strong')?.textContent, 'Safe')
    assert.equal(description.querySelector('img, script, a'), null)
    assert.match(description.textContent, /<img src=x onerror=1>/)
  })

  it('shows the RACI roles of a step-roles matrix row named by the step slug', () => {
    const p = payload()
    p.model.matrices = [
      {
        name: 'step-roles matrix',
        modelFile: FILE,
        cols: ['Editor', 'Reviewer'],
        cells: { draft: { Editor: 'R', Reviewer: 'C' }, Publish: { Editor: 'A' } },
      },
    ]
    mountStep(p)
    // The row of the `draft` step is keyed by slug, not by name.
    assert.deepEqual(texts('[data-step-fact="roles"] .nn-status-badge'), [
      'Editor · Responsible',
      'Reviewer · Consulted',
    ])
  })

  // Installs the bluepriNNt's step sheet the way an export does (the asset bound to a
  // registrar), in a registry of its own so no other test sees it.
  const withStepSheet = (context) => {
    const sheets = runtime.createSheetRegistry()
    new Function('registerSheet', readFileSync(sheetPath, 'utf8'))(
      sheets.registrar('step', 'bluepriNNt:procedures/assets/console-sheet-step.js'),
    )
    global.nnProcedureStepper = stepper
    global.nnConsole = {
      ...runtime,
      elementSheetMount: (d, element, incoming, options) =>
        runtime.elementSheetMount(d, element, incoming, { ...options, sheets }),
    }
    context.after(() => {
      delete global.nnProcedureStepper
    })
  }

  it('asks a person to answer without printing the instructions twice', (context) => {
    withStepSheet(context)
    const store = { drafts: () => [], propose: (p) => p }
    const edges = 'next:: [approve → @publish, decline → @rework]\n'
    const text = REVIEW.replace(edges, edges + 'Check the draft twice.\n')
    mountRunSheet(
      stepper,
      container,
      payload({ text, runs: [(g) => runOf('r1', g, APPROVED.slice(0, 5))] }),
      { store },
    )
    const panel = container.querySelector('.ptv-panel')
    assert.ok(panel.querySelector('.proc-actions'), 'the person has an answer to give')
    assert.doesNotMatch(panel.querySelector('.proc-actions').textContent, /Check the draft twice/)
    assert.match(panel.querySelector('.exec-step-desc').textContent, /Check the draft twice/)
    const order = panel
      .querySelector('.exec-step-desc')
      .compareDocumentPosition(panel.querySelector('.proc-actions'))
    assert.ok(order & 4, 'the instructions come before the answer they ask for')
  })

  it('opens the step as its Work element card, with the step sheet first and the fields one tab away', (context) => {
    withStepSheet(context)
    mountOnRun(payload({ runs: [(g) => runOf('r1', g, APPROVED.slice(0, 2))] }))
    const card = container.querySelector('[data-nn-component=element-card][data-step="draft"]')
    assert.ok(card, 'the open step is an element card')
    assert.deepEqual(
      [...card.querySelectorAll('.nn-tab')].map(
        (tab) => tab.getAttribute('aria-label') || tab.textContent,
      ),
      ['Generic'],
    )
    const sheet = card.querySelector('.nn-sheet-panel[data-sheet-id="step"]')
    assert.equal(sheet.hidden, false, 'the step sheet is the face the card opens on')
    assert.equal(sheet.querySelector('.exec-step-desc strong')?.textContent, 'Publish')
    assert.ok(
      container.querySelector('.ptv-row[data-step="draft"] [data-actor="agent"]'),
      'the list, not the sheet, says who runs the step',
    )
    assert.equal(sheet.querySelector('[data-step-actor]'), null)
    const generic = card.querySelector('.nn-sheet-panel[data-sheet-id="generic"]')
    assert.equal(generic.hidden, true)
    assert.match(generic.textContent, /executor/)
  })

  it('keeps the run controls outside the step card sheet tabs', (context) => {
    withStepSheet(context)
    const AT_REVIEW = APPROVED.slice(0, 5)
    // A store makes the console editable: without one the sheet offers no answer at all.
    const store = { drafts: () => [], propose: (p) => p }
    mountRunSheet(stepper, container, payload({ runs: [(g) => runOf('r1', g, AT_REVIEW)] }), {
      store,
    })
    const approve = container.querySelector('[data-proc-outcome="approve"]')
    assert.ok(approve, 'the decision is offered on the open step')
    assert.equal(approve.closest('.nn-sheet-panel'), null, 'a tab switch never hides the answer')
    const sheet = container.querySelector('.nn-sheet-panel[data-sheet-id="step"]')
    assert.equal(sheet.querySelector('.exec-step-question').textContent, 'Approve the draft?')
    const panel = container.querySelector('.ptv-panel')
    assert.doesNotMatch(
      panel.querySelector('.proc-actions').textContent,
      /Approve the draft\?/,
      'the answer box does not ask again what the sheet asks',
    )
    const current = row('review')
    assert.match(current.textContent, /YOUR TURN$/)
    assert.equal(current.querySelector('.ptv-cur-mark, [data-status-mark]'), null, 'one mark')
    assert.doesNotMatch(panel.textContent, /your turn/i)
  })

  it('reads a Work element on its own, with no procedure graph to lean on', () => {
    const element = payload().model.elements.find((e) => e.slug === 'draft')
    const host = doc.createElement('div')
    stepper.mountStepSheet({ doc, container: host, unitData: element, payload: {} })
    assert.equal(host.querySelector('[data-step-type="task"]').textContent, 'Task')
    assert.equal(host.querySelector('[data-step-actor="agent"]').textContent, 'Agent')
    assert.match(host.querySelector('.exec-step-desc').textContent, /Write the draft of/)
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
    global.nnConsole = {
      ...runtime,
      openInNavigator: (_doc, target) => {
        opened.push(target)
        return true
      },
    }
    context.after(() => {
      global.nnConsole = runtime
    })
    mountStep(p)
    const badge = container.querySelector(
      '[data-step-fact="calls"] [data-proc-call-target="kNNowledge/publish_procedures_NN.md"]',
    )
    assert.ok(badge, 'the call is a Knowledge Unit badge of the called Procedure')
    badge.click()
    assert.equal(opened.length, 1)
    assert.equal(opened[0].concept, 'Procedure')
    assert.equal(opened[0].element, 'publish@publish-a-draft')
    assert.equal(opened[0].focus, 'publish')
  })

  // A slug two documents of the folder share names neither: the call stays plain text.
  it('leaves a call to a Procedure slug two documents share as plain text', () => {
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
    mountStep(p)
    const fact = container.querySelector('[data-step-fact="calls"]')
    assert.equal(fact.querySelector('[data-proc-call-target]'), null)
    assert.equal(fact.textContent, 'publish-a-draft')
  })

  it('shows the slot name of a call step whose target is a slot', () => {
    const text = REVIEW.replace('next:: @review\n', 'next:: @review\ncall:: {publisher}\n')
    mountStep(payload({ text }))
    const fact = container.querySelector('[data-step-fact="calls"]')
    assert.equal(fact.querySelector('[data-proc-call-target]'), null)
    assert.equal(fact.textContent, 'publisher')
  })

  it('marks the kind and the actor of a step with an icon', () => {
    mountStep(payload())
    assert.ok(container.querySelector('[data-step-type] svg'))
    assert.ok(container.querySelector('[data-step-actor] svg'))
  })

  it('lists the targets alone when no transition has a condition', () => {
    const edges = 'next:: [approve → @publish, decline → @rework]\n'
    assert.ok(REVIEW.includes(edges))
    mountStep(payload({ text: REVIEW.replace(edges, 'next:: [@publish, @rework]\n') }), 'review')
    assert.deepEqual(texts('.ptv-outcome'), [])
    assert.deepEqual(texts('[data-step-fact="next"] [data-step-target]'), ['Publish', 'Rework'])
  })

  it('lists only the facts a step declares', () => {
    mountStep(payload(), 'publish')
    const facts = [...container.querySelectorAll('[data-step-fact]')]
    const declared = payload().model.procedureGraphs[0].graph.steps.publish
    assert.equal(
      facts.some((f) => f.getAttribute('data-step-fact') === 'inputs'),
      !!(declared.inputs || []).length,
    )
    assert.equal(container.querySelector('[data-step-fact="calls"]'), null)
    assert.equal(container.querySelector('[data-step-fact="command"]'), null)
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
