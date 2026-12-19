/* A run the person starts from a step's "Calls:" chip is a CALLED run: its run_start draft
   carries `caller` (`<run-id>@<step-slug>`), the changeset block writes it, import_console
   reads it back, and the review row says what the request is instead of "Comment on ``". */
import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')

global.nnIcons = require(join(consoleDir, 'nn-icons.js'))
const ui = require(join(consoleDir, 'ui-kit.js'))
const nnReview = require(join(consoleDir, 'review.js'))
const runtime = require(join(consoleDir, 'nn-runtime.js'))
const payloadCore = require(join(consoleDir, 'console-payload.generated.cjs'))

const META = {
  title: 'Calls',
  modelId: 'calls',
  modelVersion: 'V_1-0-0',
  changesBlueprintVersion: 'V_0-3-0',
}
const startDraft = (extra = {}) => ({
  kind: 'run_start',
  procedure: 'procedures/callee_procedures_NN.md',
  params: { doc: 'guide' },
  run: 'local-abc',
  ...extra,
})

describe('run_start draft: caller', () => {
  it('the store keeps a caller address and refuses anything else', () => {
    const store = nnReview.createDraftStore(null, 'calls')
    assert.equal(
      store.addDraft(startDraft({ caller: 'sim2-calls@step-request' })).caller,
      'sim2-calls@step-request',
    )
    assert.equal(store.addDraft(startDraft({ run: 'local-def' })).caller, undefined)
    assert.throws(() => store.addDraft(startDraft({ caller: 'sim2-calls' })), /caller/)
    assert.throws(() => store.addDraft(startDraft({ caller: 'Bad@Step' })), /caller/)
  })

  it('the changeset block carries it, for import_console to read back', () => {
    const state = {
      meta: META,
      modelId: 'calls',
      elements: [],
      store: {
        drafts: () => [
          Object.assign({ id: 'fb-001' }, startDraft({ caller: 'sim2-calls@step-request' })),
        ],
      },
    }
    const out = runtime.composePendingChangeset(state, 'ana')
    assert.ok(out.ok, JSON.stringify(out))
    assert.match(out.changesetText, /^caller:: sim2-calls@step-request$/m)
  })

  it('the review row names the run request instead of "Comment on ``"', () => {
    const dom = new JSDOM('<!doctype html><body></body>')
    global.document = dom.window.document
    const list = ui.DraftList(
      {
        drafts: [
          Object.assign({ id: 'fb-001' }, startDraft({ caller: 'sim2-calls@step-request' })),
          { id: 'fb-002', kind: 'run_handoff', run: 'sim2-review', choice: 'agent' },
        ],
      },
      { doc: dom.window.document },
    )
    const text = list.textContent
    assert.doesNotMatch(text, /Comment on/)
    assert.match(text, /Start a run of `procedures\/callee_procedures_NN\.md`/)
    assert.match(text, /called by `sim2-calls@step-request`/)
    assert.match(text, /Hand off run `sim2-review`/)
  })
})

const CALLER_FILE = 'procedures/caller_procedures_NN.md'
const CALLEE_FILE = 'procedures/callee_procedures_NN.md'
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

# NN Step

### NN Step: Ask For Review
slug:: ask-review
step_type:: task
executor:: agent
call:: callee-procedure
`
const CALLEE = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Callee"
---

# NN Procedure

## NN Procedure: Callee
slug:: callee-procedure

# NN Step

### NN Step: Look
slug:: look
step_type:: task
executor:: agent
`

describe('the Calls chip hands its step to the Run button of the called procedure', () => {
  let dom
  let doc
  let stepper
  let proposed

  const elementsOf = (text, file, prefix) => {
    const parsed = payloadCore.parseKnowledge(text)
    const elements = []
    for (const [concept, nodes] of parsed.elements)
      for (const n of nodes)
        elements.push({
          id: `${prefix}@${n.slug}`,
          slug: n.slug,
          concept,
          name: n.name,
          description: n.description || '',
          fields: Object.fromEntries(Object.entries(n.fields).map(([k, v]) => [k, String(v)])),
          modelFile: file,
          modelId: prefix,
        })
    return { parsed, elements }
  }

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>')
    doc = dom.window.document
    global.window = dom.window
    global.document = doc
    global.self = dom.window
    const page = Object.assign({}, runtime, { openInNavigator: () => true })
    for (const scope of [dom.window, global]) {
      scope.nnConsole = page
      scope.nnUI = ui
    }
    delete require.cache[require.resolve(join(consoleDir, 'nn-procedure-core.js'))]
    const core = require(join(consoleDir, 'nn-procedure-core.js'))
    core.use({ foldRun: payloadCore.foldRun })
    dom.window.nnProcedureCore = core
    global.nnProcedureCore = core
    stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
    proposed = []
  })

  it('starts the called run with the calling run and step as its caller', () => {
    const caller = elementsOf(CALLER, CALLER_FILE, 'caller')
    const callee = elementsOf(CALLEE, CALLEE_FILE, 'callee')
    const model = {
      meta: { modelId: 'caller', domainId: 'calls-1234' },
      elements: [...caller.elements, ...callee.elements],
      matrices: [],
      procedureGraphs: [
        {
          file: CALLER_FILE,
          title: 'Caller',
          graph: payloadCore.procedureGraph(caller.parsed),
          runs: [],
        },
        {
          file: CALLEE_FILE,
          title: 'Callee',
          graph: payloadCore.procedureGraph(callee.parsed),
          slots: [],
          runs: [],
        },
      ],
    }
    const payload = { schema: { concepts: [] }, model }
    const store = {
      drafts: () => proposed,
      propose: (p) => {
        proposed.push(p)
        return p
      },
    }

    // 1. The step of run `sim2-calls` shows its Calls chip; the person follows it.
    const stepHost = doc.createElement('div')
    doc.body.appendChild(stepHost)
    stepper.mountStepSheet({
      doc,
      container: stepHost,
      payload,
      unitData: caller.elements.find((e) => e.slug === 'ask-review'),
      viewData: { runId: 'sim2-calls', values: {} },
    })
    const chip = stepHost.querySelector('[data-proc-call-target]')
    assert.ok(chip, stepHost.innerHTML)
    chip.click()

    // 2. The called procedure's sheet: its Run button asks for a run.
    const sheetHost = doc.createElement('div')
    doc.body.appendChild(sheetHost)
    const entry = model.procedureGraphs[1]
    stepper.mountProcedureSheet({
      doc,
      container: sheetHost,
      payload,
      unitData: { name: 'Callee', modelFile: CALLEE_FILE },
      viewData: { entry },
      store,
    })
    sheetHost.querySelector('[data-ptv-run]').click()
    const start = proposed.find((d) => d.kind === 'run_start')
    assert.ok(start, 'a run_start was proposed')
    assert.equal(start.caller, 'sim2-calls@ask-review')
  })

  it('a Run that was not reached from a Calls chip carries no caller', () => {
    const callee = elementsOf(CALLEE, CALLEE_FILE, 'callee')
    const model = {
      meta: { modelId: 'caller', domainId: 'calls-1234' },
      elements: callee.elements,
      matrices: [],
      procedureGraphs: [
        {
          file: CALLEE_FILE,
          title: 'Callee',
          graph: payloadCore.procedureGraph(callee.parsed),
          slots: [],
          runs: [],
        },
      ],
    }
    const store = { drafts: () => proposed, propose: (p) => (proposed.push(p), p) }
    const host = doc.createElement('div')
    doc.body.appendChild(host)
    stepper.mountProcedureSheet({
      doc,
      container: host,
      payload: { schema: { concepts: [] }, model },
      unitData: { name: 'Callee', modelFile: CALLEE_FILE },
      viewData: { entry: model.procedureGraphs[0] },
      store,
    })
    host.querySelector('[data-ptv-run]').click()
    const start = proposed.find((d) => d.kind === 'run_start')
    assert.ok(start)
    assert.equal(start.caller, undefined)
  })
})

describe('the caller is derived from the page address when the chip click is not in memory', () => {
  let dom
  let doc
  let stepper
  let proposed

  const elementsOf = (text, file, prefix) => {
    const parsed = payloadCore.parseKnowledge(text)
    const elements = []
    for (const [concept, nodes] of parsed.elements)
      for (const n of nodes)
        elements.push({
          id: `${prefix}@${n.slug}`,
          slug: n.slug,
          concept,
          name: n.name,
          description: n.description || '',
          fields: Object.fromEntries(Object.entries(n.fields).map(([k, v]) => [k, String(v)])),
          modelFile: file,
          modelId: prefix,
        })
    return { parsed, elements }
  }

  const buildPayload = () => {
    const caller = elementsOf(CALLER, CALLER_FILE, 'caller')
    const callee = elementsOf(CALLEE, CALLEE_FILE, 'callee')
    const callerRun = { id: 'sim2-calls', closed: false, state: {} }
    const model = {
      meta: { modelId: 'caller', domainId: 'calls-1234' },
      elements: [
        ...caller.elements,
        ...callee.elements,
        {
          id: 'sim2-calls@sim2-calls',
          slug: 'sim2-calls',
          name: 'sim2-calls',
          concept: 'Procedure Run',
          modelFile: 'runs/sim2-calls/sim2-calls_runs_NN.md',
          modelId: 'sim2-calls',
          fields: {},
        },
      ],
      matrices: [],
      procedureGraphs: [
        {
          file: CALLER_FILE,
          title: 'Caller',
          graph: payloadCore.procedureGraph(caller.parsed),
          runs: [callerRun],
        },
        {
          file: CALLEE_FILE,
          title: 'Callee',
          graph: payloadCore.procedureGraph(callee.parsed),
          slots: [],
          runs: [],
        },
      ],
    }
    return { schema: { concepts: [] }, model }
  }

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body></body></html>', {
      url: 'https://console.test/domaiNN_console.html',
    })
    doc = dom.window.document
    global.window = dom.window
    global.document = doc
    global.self = dom.window
    const page = Object.assign({}, runtime, { openInNavigator: () => true })
    for (const scope of [dom.window, global]) {
      scope.nnConsole = page
      scope.nnUI = ui
    }
    delete require.cache[require.resolve(join(consoleDir, 'nn-procedure-core.js'))]
    const core = require(join(consoleDir, 'nn-procedure-core.js'))
    core.use({ foldRun: payloadCore.foldRun })
    dom.window.nnProcedureCore = core
    global.nnProcedureCore = core
    stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
    // A chip click earlier in this process must not leak into the next test.
    const flush = doc.createElement('div')
    const flushPayload = buildPayload()
    stepper.mountProcedureSheet({
      doc,
      container: flush,
      payload: flushPayload,
      unitData: { name: 'Callee', modelFile: CALLEE_FILE },
      viewData: { entry: flushPayload.model.procedureGraphs[1] },
      store: { drafts: () => [], propose: (p) => p },
    })
    flush.querySelector('[data-ptv-run]').click()
    proposed = []
  })

  const runCallee = (hash) => {
    dom.window.location.hash = hash
    const payload = buildPayload()
    const store = { drafts: () => proposed, propose: (p) => (proposed.push(p), p) }
    const host = doc.createElement('div')
    doc.body.appendChild(host)
    stepper.mountProcedureSheet({
      doc,
      container: host,
      payload,
      unitData: { name: 'Callee', modelFile: CALLEE_FILE },
      viewData: { entry: payload.model.procedureGraphs[1] },
      store,
    })
    host.querySelector('[data-ptv-run]').click()
    return proposed.find((d) => d.kind === 'run_start')
  }

  const FROM = encodeURIComponent('#sim2-calls@sim2-calls?step=ask-review')

  it('after a reload, the from= of the address names the calling run and step', () => {
    const start = runCallee(`#callee@callee-procedure?from=${FROM}`)
    assert.ok(start, 'a run_start was proposed')
    assert.equal(start.caller, 'sim2-calls@ask-review')
  })

  it('from the procedure modal opened over the calling step, the page address names it', () => {
    const start = runCallee('#sim2-calls@sim2-calls?step=ask-review')
    assert.ok(start, 'a run_start was proposed')
    assert.equal(start.caller, 'sim2-calls@ask-review')
  })

  // The links the runner hands out: `#navigator&focus=<run>&concept=Procedure Run&element=<run>@<run>&step=<step>`.
  const LEGACY = (step) =>
    `#navigator&focus=sim2-calls&concept=Procedure%20Run&element=sim2-calls%40sim2-calls&step=${step}`

  it('from the procedure modal opened over the calling step by a legacy runner link', () => {
    const start = runCallee(LEGACY('ask-review'))
    assert.ok(start, 'a run_start was proposed')
    assert.equal(start.caller, 'sim2-calls@ask-review')
  })

  it('after a reload of the called page that carries a legacy from=', () => {
    const start = runCallee(
      `#callee@callee-procedure?from=${encodeURIComponent(LEGACY('ask-review'))}`,
    )
    assert.ok(start, 'a run_start was proposed')
    assert.equal(start.caller, 'sim2-calls@ask-review')
  })

  it('a legacy link carrying only focus= still names the run', () => {
    const start = runCallee('#navigator&focus=sim2-calls&step=ask-review')
    assert.equal(start.caller, 'sim2-calls@ask-review')
  })

  it('a legacy link naming a step that does not call this procedure names no caller', () => {
    assert.equal(runCallee(LEGACY('other-step')).caller, undefined)
  })

  it('a legacy link naming a run that is not in the payload names no caller', () => {
    const ghost =
      '#navigator&focus=ghost-9&concept=Procedure%20Run&element=ghost-9%40ghost-9&step=ask-review'
    assert.equal(runCallee(ghost).caller, undefined)
  })

  it('names no caller when the step in the address does not call this procedure', () => {
    const wrong = encodeURIComponent('#sim2-calls@sim2-calls?step=other-step')
    assert.equal(runCallee(`#callee@callee-procedure?from=${wrong}`).caller, undefined)
  })

  it('names no caller when the run in the address is not in the payload', () => {
    const gone = encodeURIComponent('#ghost-9@ghost-9?step=ask-review')
    assert.equal(runCallee(`#callee@callee-procedure?from=${gone}`).caller, undefined)
  })

  it('names no caller for an address that holds neither', () => {
    assert.equal(runCallee('#callee@callee-procedure').caller, undefined)
  })
})
