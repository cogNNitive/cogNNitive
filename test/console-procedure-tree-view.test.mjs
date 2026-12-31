import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

// The Procedures view (top Definition / Executions / Pending tabs + generic tables)
// and the canonical custom sheets with first-class sections and right-aligned Generic icon.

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
  step: ['procedures', 'Step', 'Step'],
  'procedure-card': ['procedures', 'Procedure', 'Flow'],
  'step-run': ['runs', 'Step Run', 'Run'],
  'procedure-run': ['runs', 'Procedure Run', 'Run'],
  source: ['sources', 'Source', 'Source'],
}
const sheetFile = (id) => join(specs, SHEETS[id][0], 'assets', `console-sheet-${id}.js`)

const FILE = 'kNNowledge/procedures/review_procedures_NN.md'
const FILE_2 = 'kNNowledge/procedures/publish_procedures_NN.md'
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

# NN Step

### NN Step: Draft
slug:: draft
step_type:: task
executor:: agent
call:: publish-procedure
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
Check the {topic} draft.

### NN Step: Publish
slug:: publish
step_type:: task
output:: @published-doc

### NN Step: Rework
slug:: rework
step_type:: task
`

const PUBLISH = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Publish"
---

# NN Procedure

## NN Procedure: Publish
slug:: publish-procedure
summary:: Publishes an approved draft.

# NN Step

### NN Step: Upload
slug:: upload
step_type:: task
executor:: engine
`

function elementsFrom(text, file, prefix) {
  const parsed = core.parseKnowledge(text)
  const elements = []
  for (const [concept, nodes] of parsed.elements) {
    for (const n of nodes) {
      elements.push({
        id: `${prefix}@${n.slug}`,
        slug: n.slug,
        concept,
        name: n.name,
        description: n.description || '',
        fields: Object.fromEntries(Object.entries(n.fields).map(([k, v]) => [k, String(v)])),
        modelFile: file,
      })
    }
  }
  return { parsed, elements }
}

function payload({ runs = [], extraProcedure = false } = {}) {
  const first = elementsFrom(REVIEW, FILE, 'review')
  const elements = [...first.elements]
  const procedureGraphs = [
    { file: FILE, title: 'Review', graph: core.procedureGraph(first.parsed), runs },
  ]
  for (const r of runs) {
    elements.push({
      id: `${r.id}@${r.id}`,
      slug: r.id,
      concept: 'Procedure Run',
      name: r.id,
      description: '',
      fields: { procedure: FILE, state: (r.state && r.state.status) || 'open' },
      modelFile: `runs/${r.id}/${r.id}_runs_NN.md`,
      modelId: r.id,
    })
  }
  if (extraProcedure) {
    const second = elementsFrom(PUBLISH, FILE_2, 'publish')
    elements.push(...second.elements)
    procedureGraphs.push({
      file: FILE_2,
      title: 'Publish',
      graph: core.procedureGraph(second.parsed),
      runs: [],
    })
  }
  return {
    schema: { concepts: [{ name: 'Work', weight: 100 }] },
    model: {
      meta: { title: 'Review Domain' },
      elements,
      matrices: [],
      procedureGraphs,
    },
  }
}

const AT_REVIEW = {
  id: 'r1',
  params: { topic: 'Q4' },
  state: {
    status: 'open',
    currentStep: 'review',
    path: ['draft', 'review'],
    allowedNext: [
      { to: 'publish', guard: { kind: 'outcome', token: 'approve' } },
      { to: 'rework', guard: { kind: 'outcome', token: 'decline' } },
    ],
    steps: { draft: { status: 'done', attempt: 1 }, review: { status: 'active', attempt: 2 } },
  },
}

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

describe('procedures view: top tabs, generic tables and sectioned custom sheets', () => {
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
    for (const scope of [dom.window, global]) {
      scope.nnConsole = page
      scope.nnUI = ui
      scope.nnProcedureStepper = stepper
    }
    global.document = doc
    proposed = []
  })

  afterEach(() => {
    delete global.document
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
    remove: (id) => {
      proposed = proposed.filter((d) => d.id !== id)
    },
  }

  function mountView(p, ctx = { store }) {
    loadView().mount({ ui, container, payload: p, ...ctx })
  }

  function openFirstProcedure(p, ctx = { store }) {
    mountView(p, ctx)
    container.querySelector(`[data-proc-file="${FILE}"]`).click()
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

  it('lists the blueprint procedures when the export carries no procedure graph yet', () => {
    const page = {
      schema: {
        concepts: [{ name: 'Work', weight: 100 }],
        procedures: [
          {
            id: 'usage',
            name: 'Using the Innovation Blueprint',
            path: 'procedures/usage_procedures_NN.md',
            source: 'bluepriNNt:innovation',
            status: 'selected',
          },
          {
            id: 'score-innovation-pipeline',
            name: 'Score Innovation Pipeline',
            path: 'procedures/score_innovation_pipeline_procedures_NN.md',
            source: 'bluepriNNt:innovation',
            status: 'selected',
          },
        ],
      },
      model: { meta: { title: 'Review Domain' }, elements: [], matrices: [] },
    }
    loadView().mount({ ui, container, payload: page })
    assert.equal(
      container.querySelectorAll('.nn-element-table tbody tr[data-element-id]').length,
      2,
    )
    assert.match(container.textContent, /Using the Innovation Blueprint/)
    assert.match(container.textContent, /Score Innovation Pipeline/)
    assert.doesNotMatch(container.textContent, /No procedures in this export/)
  })

  it('opens a blueprint procedure sheet from its graph entry instead of the bare blueprint detail', () => {
    const p = payload()
    const key = 'bluepriNNt:domaiNN/procedures/review_procedures_NN.md'
    p.schema.procedures = [
      {
        id: 'review-procedure',
        name: 'Review',
        path: 'procedures/review_procedures_NN.md',
        def: {
          scope: 'bluepriNNt:domaiNN',
          doc: 'procedures/review_procedures_NN.md',
          slots: [],
        },
        status: 'selected',
      },
    ]
    p.model.procedureGraphs[0] = {
      ...p.model.procedureGraphs[0],
      file: key,
      origin: { kind: 'blueprint', blueprint: 'domaiNN', installed: true },
    }
    let navCalls = 0
    for (const scope of [dom.window, global]) {
      scope.nnConsole = {
        ...scope.nnConsole,
        openInNavigator: () => {
          navCalls++
          return true
        },
      }
    }
    mountView(p)
    assert.equal(
      container.querySelectorAll('.nn-element-table tbody tr[data-element-id]').length,
      1,
      'the catalog entry and its procedure graph make one row, never two',
    )
    container.querySelector(`[data-proc-file="${key}"]`).click()
    assert.equal(
      navCalls,
      0,
      'a procedure with no model element opens inline, never a missing unit',
    )
    assert.equal(container.querySelector('.ptv-blueprint-detail'), null)
    const outer = container.querySelector('.ptv-outer-sheet-card')
    assert.ok(outer, 'the Procedure sheet renders inline')
    assert.match(outer.textContent, /Review/)
    assert.match(outer.textContent, /Draft/)
  })

  it('requests a blueprint procedure run by its qualified package call', () => {
    const p = payload()
    const key = 'bluepriNNt:domaiNN/procedures/review_procedures_NN.md'
    p.model.procedureGraphs[0] = {
      ...p.model.procedureGraphs[0],
      file: key,
      origin: { kind: 'blueprint', blueprint: 'domaiNN', installed: true },
    }
    mountView(p)
    container.querySelector(`[data-proc-file="${key}"]`).click()
    container.querySelector('[data-ptv-run]').click()
    assert.equal(proposed.length, 1)
    assert.equal(proposed[0].kind, 'run_start')
    assert.equal(proposed[0].procedure, 'domaiNN/review-procedure')
  })

  it('shows an empty state when the export carries no procedure graph', () => {
    loadView().mount({ ui, container, payload: { schema: {}, model: { elements: [] } } })
    assert.match(container.textContent, /No procedures in this export/)
  })

  it('opens Definition in the shared searchable, hierarchical Navigator table', () => {
    mountView(payload({ extraProcedure: true }))
    assert.equal(
      container.querySelector('[data-proc-tab="definitions"]').getAttribute('aria-selected'),
      'true',
    )
    const pendingTab = container.querySelector('[data-proc-tab="pending"]')
    assert.ok(pendingTab, 'Pending tab is always visible')
    assert.equal(pendingTab.disabled, true, 'Pending (0) is visually inactive/disabled')
    assert.equal(pendingTab.getAttribute('aria-disabled'), 'true')

    assert.ok(
      container.querySelector('.nn-element-table'),
      'Definition uses the shared Navigator table',
    )
    assert.equal(
      container.querySelector('[data-proc-tree]'),
      null,
      'Definition does not draw its own tree',
    )
    assert.equal(
      container.querySelectorAll('.nn-element-table tbody tr[data-element-id]').length,
      2,
      'table contains one row per procedure document',
    )
  })

  it('opens the canonical Procedure sheet for a blueprint procedure with no Procedure element', () => {
    const PLAN = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Plan an Episode"
---

# NN Procedure

## NN Procedure: Plan an Episode
slug:: plan-an-episode
summary:: Turns an idea into a sealed scene draft.

# NN Step

### NN Step: State the idea
slug:: state-the-idea
step_type:: task
executor:: human
Write the idea.`
    const BLUEPRINT_FILE = 'bluepriNNt:innovation/procedures/plan_an_episode_procedures_NN.md'
    const plan = elementsFrom(PLAN, BLUEPRINT_FILE, 'plan')
    const p = payload()
    delete p.schema.procedures
    p.schema.procedures = [
      {
        id: 'plan-an-episode',
        name: 'Plan an Episode',
        path: 'procedures/plan_an_episode_procedures_NN.md',
        def: {
          scope: 'bluepriNNt:innovation',
          doc: 'procedures/plan_an_episode_procedures_NN.md',
          slots: [],
        },
        status: 'selected',
        slots: [],
      },
    ]
    p.model.procedureGraphs.push({
      file: BLUEPRINT_FILE,
      title: 'Plan an Episode',
      graph: core.procedureGraph(plan.parsed),
      slots: [],
      runs: [],
      origin: { kind: 'blueprint', blueprint: 'innovation' },
    })
    // The real console accepts a Navigator jump, but this procedure has no
    // Procedure element in model.elements: opening it must render the sheet
    // inline instead of landing on "Element not found in this model".
    dom.window.nnConsole.openInNavigator = () => true
    mountView(p)
    container.querySelector('[data-proc-file="' + BLUEPRINT_FILE + '"]').click()
    const sheet = container.querySelector('.ptv-outer-sheet-card')
    assert.ok(sheet, 'renders the Procedure sheet inline')
    assert.match(container.textContent, /Plan an Episode/)
    assert.match(container.textContent, /State the idea/)
    assert.ok(container.querySelector('[data-ptv-run]'), 'offers the Run action')
    assert.doesNotMatch(container.textContent, /Run a procedure with the agent/)
  })

  it('opens a Procedure sheet with Flow, Runs (N), Overview sections and a right-aligned Generic info icon', () => {
    openFirstProcedure(payload({ runs: [AT_REVIEW] }))
    const outerCard = container.querySelector('.ptv-outer-sheet-card')
    const outerTabs = [...outerCard.querySelector('.nn-sheet-tabs').children].map(
      (tab) => tab.getAttribute('aria-label') || tab.textContent,
    )
    assert.deepEqual(outerTabs, ['Flow', 'Runs (1)', 'Overview', 'Generic'])

    // Step card inside Flow opens with Step + Generic icon
    assert.equal(container.querySelectorAll('.ptv-row').length, 4)
    assert.equal(card().getAttribute('data-step'), 'draft')
    assert.deepEqual(
      [...card().querySelectorAll('.nn-tab')].map(
        (tab) => tab.getAttribute('aria-label') || tab.textContent,
      ),
      ['Generic'],
    )
    assert.equal(stepPanel().hidden, false)
    assert.equal(stepPanel().querySelector('.exec-step-desc strong').textContent, 'Publish')

    // The Runs section is not a table of its own: it links to the Navigator filtered to
    // this procedure's runs, newest first, so one view serves every run of every procedure.
    outerCard.querySelector('[data-sheet-id="procedure-card:runs"]').click()
    const section = outerCard.querySelector('[data-procedure-runs]')
    assert.ok(section, 'the Runs section renders')
    assert.equal(section.querySelector('table'), null, 'no table of its own')
    assert.equal(section.querySelector('[data-element-table-open]'), null, 'no Open button')
    const link = section.querySelector('a[data-procedure-runs-link]')
    assert.ok(link, 'the section links to the filtered Navigator view')
    assert.match(link.textContent, /1 run/)
    const href = link.getAttribute('href')
    assert.ok(href.startsWith('#navigator&'), 'the link opens the Navigator')
    const params = new URLSearchParams(href.slice(1))
    assert.equal(
      params.get('q'),
      'concept:"Procedure Run" procedure:"kNNowledge/procedures/review_procedures_NN.md"',
    )
    assert.equal(params.get('mode'), 'table')
    assert.equal(params.get('sort'), 'updated_at')
    assert.equal(params.get('dir'), 'desc')
  })

  it('follows the row a person picks and requests a run from the Definition Procedure sheet', () => {
    const p = payload()
    openFirstProcedure(p)
    rowOf('Review').click()
    assert.equal(card().getAttribute('data-step'), 'review')
    assert.equal(stepPanel().querySelector('.exec-step-question').textContent, 'Approve the draft?')
    assert.equal(p.model.procedureGraphs[0].graph.steps.draft.executor, 'agent')
    assert.equal(
      p.model.procedureGraphs[0].graph.steps[p.model.procedureGraphs[0].graph.start].executor,
      'agent',
    )
    assert.deepEqual(
      [...stepPanel().querySelectorAll('.branch-outcome')].map((b) => b.textContent),
      ['Approve → Publish', 'Decline → Rework'],
    )
    container.querySelector('[data-ptv-run]').click()
    assert.equal(proposed.length, 1)
    assert.equal(proposed[0].kind, 'run_start')
    assert.equal(proposed[0].procedure, 'procedures/review_procedures_NN.md')
    assert.deepEqual(proposed[0].params, {})
    assert.match(proposed[0].run, /^local-[a-z0-9-]+$/)
    const agentPrompt = doc.querySelector('[data-proc-agent-prompt]')
    assert.ok(
      agentPrompt,
      'starting on an agent step presents a prompt to hand off: ' +
        container.textContent.slice(-500),
    )
    assert.match(agentPrompt.value, /Active task: 1\. Draft/)
    assert.match(agentPrompt.value, /Write the draft of \*\*Publish\*\*/)
    assert.match(container.querySelector('.ptv-provisional-run').textContent, /Draft/)
  })

  it('collects required start values from the procedure sheet and then starts the agent task', () => {
    const p = payload()
    p.model.procedureGraphs[0].slots = [{ name: 'channel', label: 'Channel', required: true }]
    openFirstProcedure(p)
    container.querySelector('[data-ptv-run]').click()
    const dialog = doc.querySelector('[data-proc-sheet-start]')
    assert.ok(dialog, 'Run opens the required start value form')
    dialog.querySelector('[name="channel"]').value = 'low channel'
    dialog.querySelector('.proc-start-submit').click()
    assert.equal(proposed.length, 1)
    assert.equal(proposed[0].kind, 'run_start')
    assert.deepEqual(proposed[0].params, { channel: 'low channel' })
    assert.equal(doc.querySelector('[data-proc-agent-prompt]') !== null, true)
    assert.match(container.textContent, /first task belongs to an agent/i)
  })

  it('derives the Procedure sheet Overview contract from the step graph, with no header fields', () => {
    openFirstProcedure(payload())
    const outerCard = container.querySelector('.ptv-outer-sheet-card')
    outerCard.querySelector('[data-sheet-id="procedure-card:overview"]').click()
    const io = outerCard.querySelector('.ptv-overview-io')
    assert.ok(io, 'the procedure contract renders on Overview')
    const inputs = io.querySelector('[data-ptv-io="inputs"]')
    const outputs = io.querySelector('[data-ptv-io="outputs"]')
    assert.equal(
      inputs,
      null,
      'no step of Review reads an artifact: the procedure takes nothing in',
    )
    assert.ok(outputs, 'the procedure outputs what its steps produce')
    assert.deepEqual(
      [...outputs.querySelectorAll('[data-proc-final]')].map((c) => [
        c.getAttribute('data-proc-artifact'),
        c.getAttribute('data-proc-final'),
      ]),
      [
        ['draft-doc', 'handoff'],
        ['published-doc', 'final'],
      ],
      'the draft is an intermediate handoff and the published document is the final output',
    ) // The two removed fields never appear on the sheet, derived or declared.
    const sheet = outerCard.textContent
    assert.doesNotMatch(sheet, /Inputs required:|Outputs expected:/)
    assert.equal(outerCard.querySelector('.proc-ficha-inputs_required'), null)
    assert.equal(outerCard.querySelector('.proc-ficha-outputs_expected'), null)
  })

  it('derives the Procedure sheet Overview contract from the step graph, with no header fields', () => {
    openFirstProcedure(payload())
    const outerCard = container.querySelector('.ptv-outer-sheet-card')
    outerCard.querySelector('[data-sheet-id="procedure-card:overview"]').click()
    const io = outerCard.querySelector('.ptv-overview-io')
    assert.ok(io, 'the procedure contract renders on Overview')
    assert.equal(
      io.querySelector('[data-ptv-io="inputs"]'),
      null,
      'no step of Review reads an artifact: the procedure takes nothing in',
    )
    const outputs = io.querySelector('[data-ptv-io="outputs"]')
    assert.ok(outputs, 'the procedure outputs what its steps produce')
    assert.deepEqual(
      [...outputs.querySelectorAll('[data-proc-final]')].map((c) => [
        c.getAttribute('data-proc-artifact'),
        c.getAttribute('data-proc-final'),
      ]),
      [
        ['draft-doc', 'handoff'],
        ['published-doc', 'final'],
      ],
      'the draft is an intermediate handoff and the published document is the final output',
    )
    // The two removed fields never appear on the sheet, derived or declared.
    assert.doesNotMatch(outerCard.textContent, /Inputs required:|Outputs expected:/)
    assert.equal(outerCard.querySelector('.proc-ficha-inputs_required'), null)
    assert.equal(outerCard.querySelector('.proc-ficha-outputs_expected'), null)
  })

  it('lists a declared slot as an input, after the external artifacts of the graph', () => {
    const slotted = REVIEW.replace(
      'title: "Review"',
      'title: "Review"\nslots:\n  - name: "topic"\n  - name: "reviewer"',
    )
    const first = elementsFrom(slotted, FILE, 'review')
    openFirstProcedure({
      schema: { concepts: [] },
      model: {
        meta: { title: 'Review Domain' },
        elements: first.elements,
        matrices: [],
        procedureGraphs: [
          { file: FILE, title: 'Review', graph: core.procedureGraph(first.parsed), runs: [] },
        ],
      },
    })
    const outerCard = container.querySelector('.ptv-outer-sheet-card')
    outerCard.querySelector('[data-sheet-id="procedure-card:overview"]').click()
    const inputs = outerCard.querySelector('[data-ptv-io="inputs"]')
    assert.deepEqual(
      [...inputs.querySelectorAll('[data-proc-artifact]')].map((c) =>
        c.getAttribute('data-proc-artifact'),
      ),
      ['topic', 'reviewer'],
      'a declared slot is an input a run must supply',
    )
    assert.deepEqual(
      [...inputs.querySelectorAll('[data-proc-slot]')].map((c) => c.getAttribute('data-proc-slot')),
      ['topic', 'reviewer'],
    )
  })

  it('opens the sub-tab the address names, on mount and when the address changes', () => {
    dom.reconfigure({ url: 'https://console.invalid/#procedure&tab=pending' })
    mountView(payload({ runs: [AT_REVIEW] }))
    const selected = () =>
      container.querySelector('[data-proc-tab][aria-selected="true"]').getAttribute('data-proc-tab')
    assert.equal(selected(), 'pending')
    for (const [named, mode] of [
      ['graph', 'graph'],
      ['tree', 'tree'],
      ['definition', 'table'],
    ]) {
      dom.reconfigure({ url: 'https://console.invalid/#procedure&tab=' + named })
      dom.window.dispatchEvent(new dom.window.Event('nn:hashchange'))
      assert.equal(
        container
          .querySelector('[data-proc-mode][aria-selected="true"]')
          .getAttribute('data-proc-mode'),
        mode,
        'the address tab=' + named + ' still lands',
      )
    }
    dom.reconfigure({ url: 'https://console.invalid/#procedure&tab=runs' })
    dom.window.dispatchEvent(new dom.window.Event('nn:hashchange'))
    assert.equal(selected(), 'runs')
  })

  it('opens Pending tab when a turn waits on the user, jumps straight to the Execution sheet, and answers a decision', () => {
    mountView(payload({ runs: [AT_REVIEW] }))
    // No floating Your Turn banner over Definition
    assert.equal(container.querySelector('[data-proc-inbox-item]'), null)

    const pendingTab = container.querySelector('[data-proc-tab="pending"]')
    assert.equal(pendingTab.disabled, false, 'Pending (1) is active')
    pendingTab.click()
    const turn = container.querySelector('[data-proc-inbox-item]')
    assert.ok(turn.querySelector('[data-nn-component="nav-row"] [data-nn-component="ku-unit"]'))
    assert.equal(turn.querySelector('[data-nn-component="status-badge"]').textContent, 'Your turn')
    const openTurn = turn.querySelector('.nn-nav-row-open')
    assert.ok(openTurn, 'Pending lists the waiting turn')
    openTurn.click()

    // Now the Procedure Run custom sheet is mounted with Run | Details | Generic (ⓘ)
    const outerCard = container.querySelector('.ptv-outer-sheet-card')
    const outerTabs = [...outerCard.querySelector('.nn-sheet-tabs').children].map(
      (tab) => tab.getAttribute('aria-label') || tab.textContent,
    )
    assert.deepEqual(outerTabs, ['Run', 'Details', 'Generic'])
    assert.equal(container.querySelector('[data-ptv-run]'), null)
    assert.equal(card().getAttribute('data-step'), 'review')
    assert.match(stepPanel().querySelector('.exec-step-desc').textContent, /Check the Q4 draft/)

    const outcomes = [...container.querySelectorAll('[data-proc-outcome]')].map(
      (b) => b.textContent,
    )
    assert.deepEqual(outcomes, ['Approve', 'Decline'])
    container.querySelector('[data-proc-outcome="approve"]').click()
    assert.equal(proposed.length, 1)
    assert.equal(proposed[0].concept, 'Step Request')
    assert.equal(JSON.parse(proposed[0].proposed).requested_outcome, 'approve')
  })

  it('integrates with unified ScopeFilterBar via ctx.filter.configure across Definition, Runs and Pending', () => {
    const COMPLETED_RUN = {
      id: 'r2',
      params: { topic: 'Q3' },
      state: {
        status: 'completed',
        currentStep: 'publish',
        path: ['draft', 'review', 'publish'],
        steps: {},
      },
    }
    const calls = []
    let currentQuery = ''
    let onChangeCb = null
    const emptyStateCalls = []
    const mockFilter = {
      getQuery: () => currentQuery,
      getSort: () => ({ key: '', dir: 'asc' }),
      configure(cfg) {
        calls.push({ op: 'configure', cfg })
        if (typeof cfg.onChange === 'function') onChangeCb = cfg.onChange
      },
      setScope(patch) {
        calls.push({ op: 'setScope', patch })
      },
      renderEmptyState(hostEl, universe) {
        emptyStateCalls.push({ hostEl, universe })
        const el = doc.createElement('div')
        el.setAttribute('data-nn-component', 'element-empty')
        el.textContent = `0 of ${universe.length} match active filters.`
        hostEl.appendChild(el)
      },
    }

    mountView(payload({ runs: [AT_REVIEW, COMPLETED_RUN], extraProcedure: true }), {
      store,
      filter: mockFilter,
    })

    // Definition tab configures ScopeFilterBar and omits duplicate local search box
    assert.equal(
      container.querySelector('[data-all-procedures-search]'),
      null,
      'no duplicate local search input when unified ScopeFilterBar is wired',
    )
    const defScope = [...calls].reverse().find((c) => c.op === 'setScope')
    assert.ok(defScope, 'setScope called for Definition tab')
    assert.equal(defScope.patch.active, true)
    assert.equal(defScope.patch.elements.length, 2)
    assert.equal(defScope.patch.scope, undefined, 'the view leaves the scope facets enabled')

    // Filtering via unified query narrows Definition rows
    currentQuery = 'approved'
    onChangeCb([{ id: 'publish@publish-procedure' }], currentQuery, {
      query: currentQuery,
      sort: { key: '', dir: 'asc' },
    })
    assert.equal(
      container.querySelectorAll('.ptv-definition-browser tbody tr[data-element-id]').length,
      1,
      'only the matching procedure stays',
    )
    const shown = () =>
      [...container.querySelectorAll('.ptv-stage [data-proc-file]')].map((n) =>
        n.getAttribute('data-proc-file'),
      )
    for (const mode of ['tree', 'graph']) {
      container.querySelector('[data-proc-mode="' + mode + '"]').click()
      assert.deepEqual(shown(), [FILE_2], mode + ' shows the same matches')
      const scoped = [...calls].reverse().find((c) => c.op === 'setScope')
      assert.equal(scoped.patch.active, true, 'the filter bar stays in ' + mode)
    }
    container.querySelector('[data-proc-mode="table"]').click()

    // Switching to Runs tab scopes ScopeFilterBar to Procedure Run with promoted facets & lifecycle
    currentQuery = ''
    onChangeCb(
      [{ id: 'review@review-procedure' }, { id: 'publish@publish-procedure' }],
      currentQuery,
      { query: currentQuery, sort: { key: '', dir: 'asc' } },
    )
    container.querySelector('[data-proc-tab="runs"]').click()
    assert.equal(
      container.querySelector('[data-all-runs-search]'),
      null,
      'no duplicate local runs search input when unified ScopeFilterBar is wired',
    )
    const runsScope = [...calls].reverse().find((c) => c.op === 'setScope')
    assert.equal(runsScope.patch.active, true)
    assert.equal(runsScope.patch.elements.length, 2)
    assert.deepEqual(runsScope.patch.promote, ['procedure', 'status'])
    assert.equal(
      runsScope.patch.elements.find((e) => e.id === 'r2').lifecycle.terminal,
      true,
      'completed run carries terminal lifecycle for Active only toggle',
    )

    // is:active filters out completed run r2
    currentQuery = 'is:active'
    onChangeCb([], currentQuery, { query: currentQuery, sort: { key: '', dir: 'asc' } })
    assert.deepEqual(
      [...container.querySelectorAll('.nn-element-table tbody tr')].map((tr) =>
        tr.getAttribute('data-element-id'),
      ),
      ['r1'],
    )

    // Unmatched query renders shared actionable empty state
    currentQuery = 'nonexistent-needle'
    onChangeCb([], currentQuery, { query: currentQuery, sort: { key: '', dir: 'asc' } })
    assert.ok(
      container.querySelector('[data-nn-component="element-empty"]'),
      'uses ctx.filter.renderEmptyState when 0 runs match',
    )
    assert.equal(emptyStateCalls.length, 1)

    // Pending tab hides ScopeFilterBar (active: false)
    container.querySelector('[data-proc-tab="pending"]').click()
    const pendingScope = [...calls].reverse().find((c) => c.op === 'setScope')
    assert.equal(pendingScope.patch.active, false, 'Pending tab hides ScopeFilterBar')
  })

  it('leaves the Blueprints, Models and Concepts facets enabled on Definition and filters by them', () => {
    const calls = []
    let currentQuery = ''
    let onChangeCb = null
    const mockFilter = {
      getQuery: () => currentQuery,
      getSort: () => ({ key: '', dir: 'asc' }),
      configure(cfg) {
        calls.push({ op: 'configure', cfg })
        if (typeof cfg.onChange === 'function') onChangeCb = cfg.onChange
      },
      setScope(patch) {
        calls.push({ op: 'setScope', patch })
      },
      renderEmptyState() {},
    }
    const p = payload({ extraProcedure: true })
    p.schema.procedures = [
      {
        id: 'usage',
        name: 'Using the Innovation Blueprint',
        path: 'procedures/usage_procedures_NN.md',
        source: 'bluepriNNt:innovation',
        status: 'selected',
      },
    ]
    mountView(p, { store, filter: mockFilter })

    // The view hands the shell the whole procedure universe: model elements plus the
    // blueprint procedures, each with its blueprint, and no scope that disables facets.
    const defScope = [...calls].reverse().find((c) => c.op === 'setScope')
    assert.ok(defScope, 'setScope called for Definition tab')
    assert.equal(defScope.patch.scope, undefined, 'no scope: the shell facets stay enabled')
    assert.equal(defScope.patch.elements.length, 3, 'procedures + blueprint procedure rows')
    assert.deepEqual(
      defScope.patch.elements.map((e) => e.blueprint).sort(),
      ['innovation', 'procedures', 'procedures'],
      'each row names its blueprint',
    )
    const configured = calls.find((c) => c.op === 'configure')
    assert.equal(configured.cfg.scope, undefined, 'configure carries no scope either')

    // A blueprint filter narrows Definition to the matching blueprint procedure.
    currentQuery = 'blueprint:innovation'
    onChangeCb([{ id: 'blueprint@usage' }], currentQuery, {
      query: currentQuery,
      sort: { key: '', dir: 'asc' },
    })
    assert.equal(
      container.querySelectorAll('.ptv-definition-browser tbody tr[data-element-id]').length,
      1,
    )
    assert.match(container.textContent, /Using the Innovation Blueprint/)

    // A concept: filter keeps the procedure rows (they are all Procedure).
    currentQuery = 'concept:Procedure'
    onChangeCb(
      [
        { id: 'review@review-procedure' },
        { id: 'blueprint@usage' },
        { id: 'publish@publish-procedure' },
      ],
      currentQuery,
      { query: currentQuery, sort: { key: '', dir: 'asc' } },
    )
    assert.equal(
      container.querySelectorAll('.ptv-definition-browser tbody tr[data-element-id]').length,
      3,
    )
  })

  it('shows definitions as Table, Tree or Graph and navigates a call to the Navigator', () => {
    const CALLER = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Caller"
---

# NN Procedure

## NN Procedure: Caller
slug:: caller-procedure
summary:: Calls Review.

# NN Step

### NN Step: Start
slug:: start
step_type:: task
executor:: agent
call:: review-procedure
next:: @end

### NN Step: End
slug:: end
step_type:: task
`
    const CALLER_FILE = 'kNNowledge/procedures/caller_procedures_NN.md'
    const base = payload({ extraProcedure: true })
    const caller = elementsFrom(CALLER, CALLER_FILE, 'caller')
    base.model.elements.push(...caller.elements)
    base.model.procedureGraphs.push({
      file: CALLER_FILE,
      title: 'Caller',
      graph: core.procedureGraph(caller.parsed),
      runs: [],
    })

    const opened = []
    const page = global.nnConsole
    global.nnConsole = dom.window.nnConsole = Object.assign({}, page, {
      openInNavigator: (d, target) => {
        opened.push(target)
        return true
      },
    })

    mountView(base)

    const tabIds = [...container.querySelectorAll('[data-proc-tab]')].map((t) =>
      t.getAttribute('data-proc-tab'),
    )
    assert.deepEqual(tabIds, ['definitions', 'runs', 'pending'])
    assert.deepEqual(
      [...container.querySelectorAll('.ptv-top-tabs .nn-tab-label')].map((s) => s.textContent),
      ['Definitions', 'Runs', 'Pending'],
    )
    assert.deepEqual(
      [...container.querySelectorAll('[data-proc-mode]')].map((t) => t.textContent),
      ['Table', 'Tree', 'Graph'],
    )
    assert.equal(
      container.querySelector('[data-proc-mode="table"]').getAttribute('aria-selected'),
      'true',
      'the table is the default representation',
    )
    const table = container.querySelector('.ptv-definition-browser table')
    assert.equal(table.querySelector('.nn-element-table-open'), null, 'no Open button')
    assert.deepEqual(
      [...table.querySelectorAll('tbody [data-ku-kind]')].map((k) =>
        k.getAttribute('data-ku-kind'),
      ),
      ['element', 'element', 'element'],
      'only the procedures are knowledge units',
    )
    assert.equal(table.querySelector('thead [data-ku-kind]'), null, 'plain column headers')
    assert.equal(container.querySelector('.nn-element-table-topscroll'), null, 'one scrollbar')
    assert.equal(
      table.querySelector('tbody [data-ku-kind="element"]').getAttribute('tabindex'),
      '0',
      'the name opens the row by keyboard too',
    )
    for (const cell of table.querySelectorAll('tbody tr[aria-level="1"] td:first-child')) {
      assert.equal(cell.style.paddingInlineStart, '', 'top rows keep the normal cell padding')
    }

    const definitionRows = [
      ...container.querySelectorAll('.ptv-definition-browser tbody tr[data-element-id]'),
    ]
    assert.equal(definitionRows.length, 3, 'Definition shows procedures in the shared table')
    assert.equal(
      definitionRows
        .find((row) => row.getAttribute('data-element-id') === 'review@review-procedure')
        ?.getAttribute('aria-level'),
      '2',
      'called procedure is nested under its caller',
    )
    assert.equal(
      definitionRows
        .find((row) => row.getAttribute('data-element-id') === 'publish@publish-procedure')
        ?.getAttribute('aria-level'),
      '3',
      'nested call is one level deeper',
    )

    // Graph: one SVG node per procedure, an edge per call, clicks open the Navigator.
    container.querySelector('[data-proc-mode="graph"]').click()
    const graphHost = container.querySelector('[data-proc-graph]')
    assert.ok(graphHost, 'the Graph representation renders a graph host')
    assert.equal(graphHost.querySelectorAll('svg .nn-graph-node').length, 3)
    const callerNode = [...graphHost.querySelectorAll('.nn-graph-node')].find(
      (n) => n.getAttribute('data-proc-file') === CALLER_FILE,
    )
    assert.ok(callerNode, 'each procedure node carries its file')
    assert.ok(
      [...graphHost.querySelectorAll('.nn-graph-edge')].some(
        (e) => e.getAttribute('data-source') === CALLER_FILE,
      ),
      'the call draws an edge',
    )
    callerNode.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
    assert.equal(opened.length, 1)
    assert.equal(opened[0].element, 'caller@caller-procedure')
    assert.equal(opened[0].concept, 'Procedure')

    // Tree: roots and calls nested under them, clicks open the Navigator too.
    opened.length = 0
    container.querySelector('[data-proc-mode="tree"]').click()
    const treeHost = container.querySelector('[data-proc-tree]')
    assert.ok(treeHost, 'the Tree representation renders a tree host')
    const callRow = treeHost.querySelector('[data-proc-call="review-procedure"]')
    assert.ok(callRow, 'the call appears nested in the tree')
    assert.equal(
      callRow.getAttribute('data-proc-parent'),
      CALLER_FILE,
      'the call belongs to its caller',
    )
    callRow.querySelector('.ptv-tree-call').click()
    assert.equal(opened.length, 1)
    assert.equal(opened[0].element, 'review@review-procedure')
  })

  it('draws call trees in layers, with no label or line across an unrelated box', () => {
    const base = payload()
    base.model.procedureGraphs.length = 0
    const add = (name, calls) => {
      const steps = (calls.length ? calls : ['']).map(
        (callee, i) =>
          `### NN Step: Hand the draft over to ${callee || 'nobody'} ${i}\nslug:: s${i}\nstep_type:: task\n` +
          (callee ? `call:: ${callee}-procedure\n` : ''),
      )
      const text =
        REVIEW.split('# NN Procedure')[0] +
        `# NN Procedure\n\n## NN Procedure: ${name}\nslug:: ${name}-procedure\n\n# NN Step\n\n${steps.join('\n')}`
      const file = `kNNowledge/procedures/${name}_procedures_NN.md`
      const parsed = elementsFrom(text, file, name)
      base.model.elements.push(...parsed.elements)
      base.model.procedureGraphs.push({
        file,
        title: name,
        graph: core.procedureGraph(parsed.parsed),
        runs: [],
      })
    }
    // A fan, a call that skips a layer (a -> d), a cycle and a procedure with no calls.
    add('a', ['b', 'c', 'd'])
    add('b', ['d', 'e'])
    add('c', ['e'])
    add('d', ['f'])
    add('e', [])
    add('f', ['a'])
    add('g', ['h'])
    add('h', [])
    add('lone', [])

    mountView(base)
    container.querySelector('[data-proc-mode="graph"]').click()

    const boxOf = (rect) => {
      const n = (k) => Number(rect.getAttribute(k))
      return { x1: n('x'), y1: n('y'), x2: n('x') + n('width'), y2: n('y') + n('height') }
    }
    const overlap = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2
    // Whether the segment passes through the inside of the box (Liang-Barsky).
    const crosses = (p, q, box) => {
      let lo = 0
      let hi = 1
      for (const [start, delta, min, max] of [
        [p[0], q[0] - p[0], box.x1 + 1, box.x2 - 1],
        [p[1], q[1] - p[1], box.y1 + 1, box.y2 - 1],
      ]) {
        if (!delta) {
          if (start <= min || start >= max) return false
          continue
        }
        const a = (min - start) / delta
        const b = (max - start) / delta
        lo = Math.max(lo, Math.min(a, b))
        hi = Math.min(hi, Math.max(a, b))
      }
      return lo < hi
    }
    const nodes = new Map(
      [...container.querySelectorAll('.nn-graph-node')].map((g) => [
        g.getAttribute('data-node-id'),
        boxOf(g.querySelector('rect')),
      ]),
    )
    const labels = [...container.querySelectorAll('.nn-graph-edge-label rect')].map(boxOf)
    const edges = [...container.querySelectorAll('.nn-graph-edge')]
    assert.equal(nodes.size, 8, 'every procedure with a call is a node')
    assert.equal(edges.length, 9)
    assert.ok(labels.length >= 5, 'step names are drawn where there is room')
    const boxes = [...nodes.values()]
    for (const [i, a] of boxes.entries())
      for (const b of boxes.slice(i + 1)) assert.ok(!overlap(a, b), 'two boxes overlap')
    for (const [i, label] of labels.entries()) {
      assert.ok(!boxes.some((box) => overlap(label, box)), 'a label covers a box')
      assert.ok(!labels.slice(i + 1).some((other) => overlap(label, other)), 'labels overlap')
    }
    for (const edge of edges) {
      const ends = [edge.getAttribute('data-source'), edge.getAttribute('data-target')]
      const points = [...edge.getAttribute('d').matchAll(/[ML] (\S+) (\S+)/g)].map((m) => [
        Number(m[1]),
        Number(m[2]),
      ])
      for (const [id, box] of nodes) {
        for (let k = 1; k < points.length; k++)
          assert.ok(
            !crosses(points[k - 1], points[k], box),
            `${ends.join(' -> ')} runs through ${id}`,
          )
      }
      assert.ok(edge.querySelector('title').textContent, 'the step name is on the line too')
    }
    const top = (name) => nodes.get(`kNNowledge/procedures/${name}_procedures_NN.md`).y1
    assert.ok(top('a') < top('b') && top('b') < top('d') && top('d') < top('f'), 'caller above')

    const lone = container.querySelector('.ptv-graph-lone')
    assert.equal(lone.previousElementSibling.textContent, 'No calls')
    assert.deepEqual(
      [...lone.querySelectorAll('[data-proc-file]')].map((n) => n.textContent),
      ['lone'],
    )
  })

  it('words a waiting run like every other status', () => {
    const waiting = { ...AT_REVIEW, state: { ...AT_REVIEW.state, status: 'waiting' } }
    mountView(payload({ runs: [waiting] }))
    container.querySelector('[data-proc-tab="runs"]').click()
    assert.equal(
      container.querySelector('tbody [data-nn-component="status-badge"]').textContent,
      'Waiting',
    )
  })

  it('resolves a call into another package written <package>/<slug>', () => {
    const CALLER = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Caller"
---

# NN Procedure

## NN Procedure: Caller
slug:: caller-procedure
summary:: Calls Review, which another package ships.

# NN Step

### NN Step: Start
slug:: start
step_type:: task
executor:: agent
call:: shipper/review-procedure
`
    const CALLER_FILE = 'kNNowledge/procedures/caller_procedures_NN.md'
    const base = payload()
    base.model.procedureGraphs[0].origin = { kind: 'blueprint', blueprint: 'shipper' }
    const caller = elementsFrom(CALLER, CALLER_FILE, 'caller')
    base.model.elements.push(...caller.elements)
    base.model.procedureGraphs.push({
      file: CALLER_FILE,
      title: 'Caller',
      graph: core.procedureGraph(caller.parsed),
      runs: [],
    })
    const opened = []
    const page = global.nnConsole
    global.nnConsole = dom.window.nnConsole = Object.assign({}, page, {
      openInNavigator: (d, target) => {
        opened.push(target)
        return true
      },
    })

    mountView(base)
    container.querySelector('[data-proc-mode="tree"]').click()
    const callRow = container.querySelector(
      '[data-proc-tree] [data-proc-call="shipper/review-procedure"]',
    )
    assert.ok(callRow, 'the qualified call appears nested in the tree')
    callRow.querySelector('.ptv-tree-call').click()
    assert.equal(opened.length, 1, 'the call resolves to the procedure the package ships')
    assert.equal(opened[0].element, 'review@review-procedure')
  })
})

describe('procedures view in the console shell bar', () => {
  it('mounts with Blueprints and Models facets enabled and filters the unified table by blueprint', () => {
    const dom = new JSDOM(
      '<!doctype html><html><body>' +
        '<header id="nn-feedback-banner"></header>' +
        '<main>' +
        '<div class="nn-toolbar"><div id="nn-filter-summary" style="display:none"></div><div id="nn-filter-scope"></div>' +
        '<div id="nn-filter-main-row"><input id="nn-search" type="search"/><div id="nn-filter-facets"></div></div>' +
        '<div id="nn-active-filters"></div></div>' +
        '<div id="nn-view-tabs"></div><div id="nn-content"></div><div id="nn-doc"></div><div id="nn-matrices"></div>' +
        '</main></body></html>',
      { url: 'http://localhost' },
    )
    const doc = dom.window.document
    const schema = {
      concepts: [{ name: 'Procedure', weight: 110 }],
      procedures: [
        {
          id: 'usage',
          name: 'Getting started',
          path: 'procedures/usage_procedures_NN.md',
          source: 'bluepriNNt:innovation',
          status: 'selected',
        },
        {
          id: 'workflow',
          name: 'Other flow',
          path: 'procedures/workflow_procedures_NN.md',
          source: 'bluepriNNt:operations',
          status: 'selected',
        },
      ],
    }
    const schemaSlot = doc.createElement('script')
    schemaSlot.type = 'application/json'
    schemaSlot.id = 'nn-schema'
    schemaSlot.textContent = JSON.stringify(schema)
    doc.body.appendChild(schemaSlot)
    const draftsSlot = doc.createElement('script')
    draftsSlot.type = 'application/json'
    draftsSlot.id = 'nn-drafts'
    draftsSlot.textContent = '{}'
    doc.body.appendChild(draftsSlot)
    const prev = {
      window: global.window,
      document: global.document,
      localStorage: global.localStorage,
    }
    global.window = dom.window
    global.document = doc
    global.localStorage = dom.window.localStorage
    try {
      for (const scope of [dom.window, global]) {
        scope.nnConsole = runtime
        scope.nnUI = ui
        scope.nnProcedureStepper = stepper
        scope.nnIcons = require(join(consoleDir, 'nn-icons.js'))
      }
      const registry = runtime.createViewRegistry()
      evaluate(VIEW, 'registerView', (d) =>
        registry.register(Object.assign({}, d, { id: 'procedure' })),
      )
      const model = {
        meta: {
          title: 'Demo',
          modelId: 'demo',
          modelVersion: 'V_1-0-0',
          changesBlueprintVersion: 'V_0-3-0',
          models: [
            { id: 'demo', title: 'Demo', blueprint: 'innovation', declaredConcepts: ['Procedure'] },
            {
              id: 'ops',
              title: 'Operations',
              blueprint: 'operations',
              declaredConcepts: ['Procedure'],
            },
          ],
        },
        elements: [],
        matrices: [],
        procedureGraphs: [
          {
            file: 'kNNowledge/review_NN.md',
            title: 'Review',
            graph: { procedure: { slug: 'review-procedure' }, steps: {} },
            runs: [],
          },
        ],
      }
      runtime.boot(doc, {
        modelText: JSON.stringify(model),
        config: { needs: ['feedback-export'] },
        registry,
      })
      doc.__nnConsoleState.tabs.select('procedure')
      const panel = doc.getElementById('nn-tab-procedure')
      const rows = () =>
        [...panel.querySelectorAll('.ptv-definition-browser tbody tr[data-element-id]')].map(
          (node) => node.getAttribute('data-element-id'),
        )
      assert.deepEqual(rows().sort(), [
        'blueprint@usage',
        'blueprint@workflow',
        'kNNowledge/review_NN.md',
      ])

      const scope = doc.querySelector('#nn-filter-scope')
      const bpBtn = scope.querySelector('[data-scope-facet="blueprint"] .nn-facet-btn')
      const modelBtn = scope.querySelector('[data-scope-facet="model"] .nn-facet-btn')
      assert.notEqual(bpBtn.getAttribute('aria-disabled'), 'true', 'Blueprint facet is enabled')
      assert.notEqual(modelBtn.getAttribute('aria-disabled'), 'true', 'Models facet is enabled')

      const bpItems = [...scope.querySelectorAll('[data-scope-facet="blueprint"] .nn-facet-item')]
      const items = bpItems
      const innovation = items.find((i) => i.textContent.includes('innovation'))
      assert.ok(innovation, 'innovation blueprint listed in the facet')
      const cb = innovation.querySelector('input')
      cb.checked = true
      cb.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
      assert.deepEqual(
        rows(),
        ['blueprint@usage'],
        'blueprint filter narrows the procedure browser',
      )
      assert.equal(
        scope
          .querySelector('[data-scope-facet="blueprint"] .nn-facet-btn')
          .getAttribute('aria-disabled'),
        null,
      )
    } finally {
      global.window = prev.window
      global.document = prev.document
      global.localStorage = prev.localStorage
    }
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
          ui,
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
