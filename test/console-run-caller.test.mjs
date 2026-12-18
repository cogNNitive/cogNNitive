/* Runs V_0-11-0: a run header may hold `caller` (`<run-id>@<step-slug>`). The run sheet links a
   called run to its caller at the calling step, and the sheet of a step that declares `call`
   lists every run of the payload that it called. Both are computed from the payload. */
import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runModelOfEvents } from './helpers/run-model-of-events.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(resolve(here, '..'), 'iNNfo', 'specs', 'bluepriNNts', 'console')
const require = createRequire(import.meta.url)
const payloadCore = require(join(consoleDir, 'console-payload.generated.cjs'))

const HEADER = (title) => `---
level: 3
parent_spec:
  name: "procedures_V_0-7-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "${title}"
---

# NN Procedure

## NN Procedure: ${title}
slug:: ${title.toLowerCase()}
`
const PARENT_FILE = 'procedures/parent_procedures_NN.md'
const CHILD_FILE = 'procedures/child_procedures_NN.md'
const PARENT = `${HEADER('Parent')}
# NN Step

## NN Step: Start Child
slug:: start-child
step_type:: task
executor:: agent
call:: child
next:: @finish

## NN Step: Finish
slug:: finish
step_type:: task
executor:: agent
`
const CHILD = `${HEADER('Child')}
# NN Step

## NN Step: Work
slug:: work
step_type:: task
executor:: agent
`
const CALLER = 'parent-1@start-child'

const graphOf = (text) => payloadCore.procedureGraph(payloadCore.parseKnowledge(text))
function runOf(id, file, g, extra = {}) {
  const model = runModelOfEvents([{ kind: 'started', actor: 'agent' }], {
    defRev: 'V_1-0-0',
    procedure: file,
  })
  return {
    id,
    file: `runs/${id}/${id}_runs_NN.md`,
    closed: false,
    defRev: 'V_1-0-0',
    params: {},
    seq: 1,
    requests: {},
    model,
    embeds: {},
    state: payloadCore.foldRun(g, model, { defRev: 'V_1-0-0' }),
    ...extra,
  }
}

function build() {
  const pg = graphOf(PARENT)
  const cg = graphOf(CHILD)
  const parent = runOf('parent-1', PARENT_FILE, pg)
  const child1 = runOf('child-1', CHILD_FILE, cg, { caller: CALLER })
  const child2 = runOf('child-2', CHILD_FILE, cg, { caller: CALLER })
  const orphan = runOf('orphan-1', CHILD_FILE, cg, { caller: 'gone-9@start-child' })
  const alone = runOf('alone-1', CHILD_FILE, cg)
  const runElement = (r) => ({
    id: `${r.id}@${r.id}`,
    slug: r.id,
    name: r.id,
    concept: 'Procedure Run',
    modelFile: r.file,
    modelId: r.id,
    fields: {},
  })
  const runs = [parent, child1, child2, orphan, alone]
  return {
    parent,
    child1,
    child2,
    orphan,
    alone,
    payload: {
      schema: { concepts: [] },
      model: {
        meta: { modelId: 'intake', domainId: 'intake-1234' },
        elements: runs.map(runElement),
        matrices: [],
        procedureGraphs: [
          { file: PARENT_FILE, title: 'Parent', graph: pg, slots: [], runs: [parent] },
          {
            file: CHILD_FILE,
            title: 'Child',
            graph: cg,
            slots: [],
            runs: [child1, child2, orphan, alone],
          },
        ],
      },
    },
  }
}

describe('run-to-run links (runs V_0-11-0)', () => {
  let doc, container, stepper, opened, data
  beforeEach(() => {
    const dom = new JSDOM('<!doctype html><html><body><div id="c"></div></body></html>')
    doc = dom.window.document
    container = doc.getElementById('c')
    global.window = dom.window
    global.document = doc
    global.self = dom.window
    opened = []
    const nnConsole = {
      openInNavigator: (_doc, target) => {
        opened.push(target)
        return true
      },
    }
    global.nnConsole = nnConsole
    dom.window.nnConsole = nnConsole
    stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
    data = build()
  })
  const click = (el) => el.dispatchEvent(new doc.defaultView.Event('click'))
  const mountRun = (run, extra = {}) => {
    const entry = data.payload.model.procedureGraphs.find((e) => e.runs.includes(run))
    stepper.mountRunSheet({
      doc,
      container,
      payload: data.payload,
      unitData: { id: `${run.id}@${run.id}`, slug: run.id, name: run.id, concept: 'Procedure Run' },
      viewData: { entry, run, ...extra },
    })
  }

  it('links a called run to its caller, opening the calling run at its calling step', () => {
    mountRun(data.child1)
    const fact = container.querySelector('[data-run-caller]')
    assert.equal(fact.getAttribute('data-run-caller'), CALLER)
    const link = fact.querySelector('button[data-run-link]')
    assert.equal(link.getAttribute('data-run-link'), 'parent-1')
    assert.equal(link.getAttribute('data-run-link-step'), 'start-child')
    click(link)
    assert.equal(opened.length, 1)
    assert.equal(opened[0].element, 'parent-1@parent-1')
    assert.equal(opened[0].step, 'start-child')
  })

  it('shows a caller whose run is not in the payload as plain text', () => {
    mountRun(data.orphan)
    const fact = container.querySelector('[data-run-caller]')
    assert.equal(fact.querySelector('button'), null)
    assert.match(fact.textContent, /gone-9@start-child/)
  })

  it('shows nothing for a run that has no caller', () => {
    mountRun(data.alone)
    assert.equal(container.querySelector('[data-run-caller]'), null)
  })

  it('lists on a call step every run of the payload it called, each opening that run', () => {
    mountRun(data.parent, { focusStep: 'start-child' })
    const fact = container.querySelector('[data-called-runs="parent-1@start-child"]')
    assert.ok(fact, 'the step that declares call lists its called runs')
    const links = [...fact.querySelectorAll('button[data-run-link]')]
    assert.deepEqual(
      links.map((l) => l.getAttribute('data-run-link')),
      ['child-1', 'child-2'],
    )
    click(links[1])
    assert.equal(opened[0].element, 'child-2@child-2')
  })

  it('shows the status of each called run beside its link', () => {
    mountRun(data.parent, { focusStep: 'start-child' })
    const fact = container.querySelector('[data-called-runs="parent-1@start-child"]')
    assert.match(fact.textContent, /child-1[\s\S]*Open/)
  })

  it('a completed called run offers the way back to the step that called it', () => {
    const cg = graphOf(CHILD)
    const model = runModelOfEvents(
      [
        { kind: 'started', actor: 'agent' },
        { kind: 'step_started', step: 'work', attempt: 1 },
        { kind: 'step_completed', step: 'work' },
      ],
      { defRev: 'V_1-0-0', procedure: CHILD_FILE, state: 'completed' },
    )
    const done = runOf('child-3', CHILD_FILE, cg, {
      caller: CALLER,
      closed: true,
      model,
      state: payloadCore.foldRun(cg, model, { defRev: 'V_1-0-0' }),
    })
    assert.equal(done.state.status, 'completed')
    data.payload.model.procedureGraphs[1].runs.push(done)
    data.payload.model.elements.push({
      id: 'child-3@child-3',
      slug: 'child-3',
      name: 'child-3',
      concept: 'Procedure Run',
      modelFile: done.file,
      modelId: 'child-3',
      fields: {},
    })
    mountRun(done)
    const back = container.querySelector('[data-run-return]')
    assert.ok(back, 'the completed child points back at its caller')
    assert.equal(back.getAttribute('data-run-return'), CALLER)
    click(back.querySelector('button[data-run-link]'))
    assert.equal(opened[0].element, 'parent-1@parent-1')
    assert.equal(opened[0].step, 'start-child')
  })

  it('an open called run does not offer a way back yet', () => {
    mountRun(data.child1)
    assert.equal(container.querySelector('[data-run-return]'), null)
  })

  it('lists nothing on a step that does not declare call', () => {
    mountRun(data.parent, { focusStep: 'finish' })
    assert.equal(container.querySelector('[data-called-runs]'), null)
  })
})
