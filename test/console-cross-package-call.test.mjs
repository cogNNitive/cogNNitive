/* `call:: <package>/<slug>`: the stepper resolves a call into another bluepriNNt package, so the
   step's "Calls:" chip offers to run it. A bare slug still names a document of the caller's own
   folder, and a package that is not among the exported entries resolves to nothing. */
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
const runtime = require(join(consoleDir, 'nn-runtime.js'))
const payloadCore = require(join(consoleDir, 'console-payload.generated.cjs'))
const core = await import(new URL('../iNNfo/packages/nn-core/dist/index.js', import.meta.url).href)

const HEADER = (title) => `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "${title}"
---

# NN Procedure

## NN Procedure: ${title}
slug:: ${title.toLowerCase()}
`
const MAIN_FILE = 'procedures/main_procedures_NN.md'
const SUB_FILE = 'specs/bluepriNNts/shipper/procedures/sub_procedures_NN.md'
const mainWith = (call) => `${HEADER('Main')}
# NN Step

## NN Step: Confirm
slug:: confirm
step_type:: task
executor:: human
call:: ${call}
next:: @finish

## NN Step: Finish
slug:: finish
step_type:: task
executor:: human
`
const SUB = `${HEADER('Sub')}
# NN Step

## NN Step: Review
slug:: review
step_type:: task
executor:: human
`

const graphOf = (text) => payloadCore.procedureGraph(payloadCore.parseKnowledge(text))

function runOf(file, graph, id, events) {
  const model = runModelOfEvents([{ kind: 'started', actor: 'agent' }, ...events], {
    defRev: 'V_1-0-0',
    procedure: file,
  })
  model.seq = 4
  return {
    id,
    file: `runs/${id}/${id}_runs_NN.md`,
    closed: false,
    defRev: 'V_1-0-0',
    params: {},
    seq: 4,
    requests: {},
    model,
    embeds: {},
    state: payloadCore.foldRun(graph, model, { defRev: 'V_1-0-0' }),
  }
}

function payloadOf(call, { shipped = true } = {}) {
  const main = graphOf(mainWith(call))
  const parent = runOf(MAIN_FILE, main, 'r1', [
    { kind: 'step_started', step: 'confirm', attempt: 1 },
  ])
  return {
    parent,
    payload: {
      schema: { concepts: [] },
      model: {
        meta: { modelId: 'main', domainId: 'main-1234' },
        elements: [
          {
            id: 'sub@sub',
            slug: 'sub',
            name: 'Sub Procedure',
            concept: 'Procedure',
            modelFile: SUB_FILE,
            modelId: 'sub',
            fields: {},
          },
          {
            id: 'r1@r1',
            slug: 'r1',
            name: 'r1',
            concept: 'Procedure Run',
            modelFile: parent.file,
            modelId: 'main',
            fields: {},
          },
        ],
        matrices: [],
        procedureGraphs: [
          {
            file: MAIN_FILE,
            title: 'Main',
            graph: main,
            slots: [],
            runs: [parent],
            origin: { kind: 'domain' },
          },
          ...(shipped
            ? [
                {
                  file: SUB_FILE,
                  title: 'Sub',
                  graph: graphOf(SUB),
                  slots: [],
                  runs: [],
                  origin: { kind: 'blueprint', blueprint: 'shipper', installed: true },
                },
              ]
            : []),
        ],
      },
    },
  }
}

describe('a step that calls a procedure another package ships', () => {
  let dom
  let doc
  let container
  let stepper

  const mount = (call, opts) => {
    const { parent, payload } = payloadOf(call, opts)
    stepper.mountRunSheet({
      doc,
      container,
      payload,
      unitData: { id: 'r1@r1', slug: 'r1', name: 'r1', concept: 'Procedure Run' },
      viewData: { entry: payload.model.procedureGraphs[0], run: parent, focusStep: 'confirm' },
      store: { drafts: () => [], propose: (p) => p, remove: () => {} },
    })
  }

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body><div id="c"></div></body></html>', {
      url: 'https://console.test/domaiNN_console.html',
    })
    doc = dom.window.document
    container = doc.getElementById('c')
    global.window = dom.window
    global.document = doc
    global.self = dom.window
    const page = Object.assign({}, runtime, { openInNavigator: () => true })
    for (const scope of [dom.window, global]) scope.nnConsole = page
    delete require.cache[require.resolve(join(consoleDir, 'nn-procedure-core.js'))]
    const procedureCore = require(join(consoleDir, 'nn-procedure-core.js'))
    procedureCore.use({ foldRun: payloadCore.foldRun })
    dom.window.nnProcedureCore = procedureCore
    global.nnProcedureCore = procedureCore
    stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
  })

  it('offers to run the procedure the qualified call names', () => {
    mount('shipper/sub')
    assert.ok(container.querySelector('[data-proc-call-run]'), 'the chip offers the run')
  })

  it('offers nothing when the package is not among the exported procedures', () => {
    mount('shipper/sub', { shipped: false })
    assert.equal(container.querySelector('[data-proc-call-run]'), null)
  })

  it('offers nothing for another package that ships the same slug', () => {
    mount('elsewhere/sub')
    assert.equal(container.querySelector('[data-proc-call-run]'), null)
  })

  it('keeps a bare slug in the caller own folder', () => {
    mount('sub')
    assert.equal(container.querySelector('[data-proc-call-run]'), null)
  })
})
