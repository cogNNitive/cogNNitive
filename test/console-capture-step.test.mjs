/* The capture step renders the template's fields as a form (issue: capture).

   `captureFields` computed the filter and nothing consumed it: a person on a capture step saw
   only "Mark as done" and had nowhere to type. This drives the REAL stepper and asserts the
   form is on screen with the template's field. */
import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const consoleDir = join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console')
const stepperPath = join(consoleDir, 'render-procedure-stepper.js')
const corePath = join(consoleDir, 'nn-procedure-core.js')
const require = createRequire(import.meta.url)
const runtime = require(join(consoleDir, 'nn-runtime.js'))
const payloadCore = require(join(consoleDir, 'console-payload.generated.cjs'))

const PROCEDURE = `---
level: 3
parent_spec:
  name: "procedures"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Fill the greeting"
---

# NN Procedure

## NN Procedure: Fill the greeting

slug:: fill-greeting
short_name:: Fill the greeting

# NN Work

## NN Work: Capture

slug:: capture
step_type:: task
executor:: human

## NN Work: Render

slug:: render
step_type:: task
executor:: agent
`

function payload() {
  return {
    schema: {
      concepts: [
        { name: 'Work', fields: [{ name: 'executor', type: 'select' }] },
        { name: 'Procedure', fields: [{ name: 'short_name', type: 'string' }] },
      ],
    },
    model: {
      meta: { modelId: 'test', model: 'test' },
      elements: [
        {
          id: 'p@fill-greeting',
          concept: 'Procedure',
          slug: 'fill-greeting',
          name: 'Fill the greeting',
          fields: { short_name: 'Fill the greeting' },
        },
        {
          id: 'p@capture',
          concept: 'Work',
          slug: 'capture',
          name: 'Capture',
          fields: { step_type: 'task', executor: 'human', next: '@render' },
        },
        {
          id: 'p@render',
          concept: 'Work',
          slug: 'render',
          name: 'Render',
          fields: { step_type: 'task', executor: 'agent' },
        },
      ],
      matrices: [],
      procedureGraphs: [
        {
          file: 'procedures/fill_greeting_procedures_NN.md',
          title: 'Fill the greeting',
          graph: {
            defRev: 'V_1-0-0',
            steps: {
              capture: {
                slug: 'capture',
                name: 'Capture',
                stepType: 'task',
                executor: 'human',
                next: ['render'],
                inputs: [],
                outputs: [],
              },
              render: {
                slug: 'render',
                name: 'Render',
                stepType: 'task',
                executor: 'agent',
                next: [],
                inputs: [],
                outputs: [],
              },
            },
            artifacts: {},
            start: 'capture',
            slots: [],
          },
          slots: [],
          runs: [
            {
              id: 'doc-1',
              file: 'executions/doc-1/doc-1_executions_NN.md',
              closed: false,
              defRev: 'V_1-0-0',
              params: {
                template: 'catalog_demo@greeting',
                instance: 'instance_demo@greeting-1',
              },
              seq: 1,
              requests: {},
              model: {
                state: 'open',
                seq: 1,
                procedure: 'procedures/fill_greeting_procedures_NN.md',
                defRev: 'V_1-0-0',
                params: {
                  template: 'catalog_demo@greeting',
                  instance: 'instance_demo@greeting-1',
                },
                steps: {
                  capture: { status: 'pending', attempt: 0 },
                  render: { status: 'pending', attempt: 0 },
                },
                artifacts: {},
                inputs: {},
                requests: {},
              },
              embeds: {},
              events: [],
              state: {
                status: 'open',
                currentStep: 'capture',
                path: ['capture'],
                steps: {
                  capture: { status: 'pending', attempt: 0 },
                  render: { status: 'pending', attempt: 0 },
                },
                artifacts: {},
                allowedNext: [{ to: 'render', guard: { kind: 'none' } }],
                stale: [],
                reopened: [],
                drift: null,
                crashed: false,
                paused: false,
                canComplete: false,
              },
              template: {
                instance: 'instance_demo@greeting-1',
                fields: ['display_name'],
                placeholders: ['display_name'],
                required: ['display_name'],
                collections: [],
              },
              instance: 'instance_demo@greeting-1',
            },
          ],
        },
      ],
    },
  }
}

function storeSpy() {
  const proposed = []
  return {
    proposed,
    ctx: {
      store: {
        drafts: () => proposed.slice(),
        propose: (p) => {
          proposed.push(p)
          return p
        },
        remove: () => true,
        clearDrafts: () => true,
      },
    },
  }
}

describe('the capture step renders the template fields', () => {
  let dom
  let doc
  let container
  let stepper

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

  const click = (el) => el.dispatchEvent(new dom.window.Event('click'))

  it('shows a field for every template placeholder the Concept declares', () => {
    const handle = stepper.mount(container, payload(), storeSpy().ctx)
    const open = container.querySelector('[data-proc-execution-open]')
    assert.ok(open, 'the run is listed so it can be opened')
    click(open)

    const form = container.querySelector('[data-proc-capture-fields]')
    assert.ok(form, 'the capture step renders its field form')
    const input = form.querySelector('[data-proc-capture-field="display_name"]')
    assert.ok(input, 'the template field is on screen')
    assert.match(form.textContent, /display_name/)
    if (handle && handle.unmount) handle.unmount()
  })
})
