/* The person answering a step sees what to do and what to read: the step's instructions, the
   run's values, the documents the instructions name, and where each answer leads. What they
   typed survives a redraw of the sheet. Real stepper, real fold. */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runModelOfEvents } from './helpers/run-model-of-events.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(resolve(here, '..'), 'iNNfo', 'specs', 'bluepriNNts', 'console')
const require = createRequire(import.meta.url)
const payloadCore = require(join(consoleDir, 'console-payload.generated.cjs'))

const FILE = 'procedures/main_procedures_NN.md'
const DOC = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Main"
---

# NN Procedure

## NN Procedure: Main
slug:: main

# NN Step

## NN Step: Triage
slug:: triage
step_type:: decision
executor:: human
decision:: Is anything worth fixing?
next:: [fix → @repair, none → @repair]

Read \`@findings\` before the goal \`{goal}\`. Record \`fix\` to repair.

## NN Step: Repair
slug:: repair
step_type:: task
executor:: agent

# NN Artifact

## NN Artifact: Findings
slug:: findings
kind:: file
`

function mount(dom, stored) {
  const doc = dom.window.document
  const graph = payloadCore.procedureGraph(payloadCore.parseKnowledge(DOC))
  const model = runModelOfEvents(
    [
      { kind: 'started', actor: 'agent' },
      { kind: 'step_started', step: 'triage', attempt: 1 },
    ],
    { defRev: 'V_1-0-0', procedure: FILE },
  )
  const run = {
    id: 'r1',
    file: 'runs/r1/r1_runs_NN.md',
    closed: false,
    defRev: 'V_1-0-0',
    params: { goal: 'one view' },
    seq: 4,
    requests: {},
    model,
    embeds: { findings: { path: 'runs/r1/findings.md', kind: 'text', text: 'No findings.' } },
    state: payloadCore.foldRun(graph, model, { defRev: 'V_1-0-0' }),
  }
  const entry = { file: FILE, title: 'Main', graph, slots: [], runs: [run] }
  const container = doc.createElement('div')
  doc.body.appendChild(container)
  const stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
  stepper.mountRunSheet({
    doc,
    container,
    payload: {
      schema: { concepts: [] },
      model: {
        meta: { modelId: 'main', workspaceId: 'w' },
        elements: [],
        matrices: [],
        procedureGraphs: [entry],
      },
    },
    unitData: { id: 'r1@r1', slug: 'r1', name: 'r1', concept: 'Procedure Run' },
    viewData: { entry, run, focusStep: 'triage' },
    store: { drafts: () => stored, propose: (p) => p, remove: () => {} },
  })
  return container
}

const open = () =>
  new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'https://console.test/domaiNN_console.html',
  })

describe('the context a person needs to answer a step', () => {
  it('shows instructions, run values, the named document and where each answer leads', () => {
    const container = mount(open(), [])
    const card = container.querySelector('[data-proc-step-response="triage"]')
    const instructions = card.querySelector('[data-proc-instructions]').textContent
    assert.match(instructions, /before the goal/)
    assert.match(instructions, /one view/)
    assert.match(card.querySelector('[data-proc-run-params]').textContent, /Goal: one view/)
    assert.match(card.querySelector('[data-proc-embed="findings"]').textContent, /No findings\./)
    assert.match(card.querySelector('[data-proc-branch-leads]').textContent, /Fix → Repair/)
  })

  it('keeps a half-written note when the sheet is drawn again', () => {
    const dom = open()
    const first = mount(dom, [])
    const note = first.querySelector('[data-proc-reason]')
    note.value = 'half written'
    note.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    first.remove()
    assert.equal(mount(dom, []).querySelector('[data-proc-reason]').value, 'half written')
  })
})

describe('bootstrap-domain with a plan that holds no model', () => {
  it('can skip model creation', () => {
    const file = join(
      resolve(here, '..'),
      'iNNfo/specs/bluepriNNts/domaiNN/procedures/bootstrap_domain_procedures_NN.md',
    )
    const graph = payloadCore.procedureGraph(payloadCore.parseKnowledge(readFileSync(file, 'utf8')))
    const to = (step, outcome) => graph.steps[step].edges.find((e) => e.guard.token === outcome).to
    assert.equal(to('decide-sources', 'done'), 'check-model-plan')
    assert.equal(to('check-model-plan', 'none'), 'decide-procedures')
    assert.equal(to('check-model-plan', 'create'), 'create-model')
  })
})
