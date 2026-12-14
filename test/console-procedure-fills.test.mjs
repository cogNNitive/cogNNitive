import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { runModelOfEvents } from './helpers/run-model-of-events.mjs'

// The step panel of a Procedure Run: a step that `fills::` fields of an element artifact shows
// them as editors on the person's turn (drafts on the element, sent with the step request), a
// human decision shows one button per labelled edge, and a step that is not the person's turn
// (or a closed run) shows the same fields as plain values.

const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(resolve(here, '..'), 'iNNfo', 'specs', 'bluepriNNts', 'console')
const require = createRequire(import.meta.url)
const runtime = require(join(consoleDir, 'nn-runtime.js'))
const stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
const ui = require(join(consoleDir, 'ui-kit.js'))
const payloadCore = require(join(consoleDir, 'console-payload.generated.cjs'))
const procedureCore = require(join(consoleDir, 'nn-procedure-core.js'))

const FILE = 'kNNowledge/procedures/channel_procedures_NN.md'
const HEADER = `---
level: 3
parent_spec:
  name: "procedures_V_0-12-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Channel"
---

# NN Procedure

## NN Procedure: Channel
slug:: channel-procedure
`

// A human step that fills three typed fields of the Profile element, then a labelled decision.
const CHANNEL = `${HEADER}
# NN Step

### NN Step: Describe
slug:: describe
step_type:: task
executor:: human
output:: @profile
fills:: @profile.account, @profile.tier, @profile.subscribers
next:: @decide

### NN Step: Decide
slug:: decide
step_type:: decision
executor:: human
decision:: What happens with this channel?
next:: [bind → @bind, export → @export, @report validated → @audit]

### NN Step: Bind
slug:: bind
executor:: agent

### NN Step: Export
slug:: export
executor:: agent

### NN Step: Audit
slug:: audit
executor:: agent

# NN Artifact

### NN Artifact: Profile
slug:: profile
kind:: element
at:: channel@profile

### NN Artifact: Report
slug:: report
`

// The same step, performed by an agent.
const AGENT_FILLS = CHANNEL.replace(
  'slug:: describe\nstep_type:: task\nexecutor:: human',
  'slug:: describe\nstep_type:: task\nexecutor:: agent',
)

const STARTED = [{ kind: 'started', actor: 'engine' }]
const AT_DESCRIBE = [...STARTED, { kind: 'step_started', step: 'describe', attempt: 1 }]
const AT_DECIDE = [
  ...AT_DESCRIBE,
  { kind: 'step_completed', step: 'describe', next: 'decide' },
  { kind: 'step_started', step: 'decide', attempt: 1 },
]

const SCHEMA = {
  concepts: [],
  fields: [
    { concept: 'Channel Profile', name: 'account', type: 'string' },
    { concept: 'Channel Profile', name: 'tier', type: 'select', options: ['free', 'pro'] },
    { concept: 'Channel Profile', name: 'subscribers', type: 'number' },
  ],
}

function profileElement(fields) {
  return {
    id: 'channel@profile',
    slug: 'profile',
    concept: 'Channel Profile',
    name: 'Acme',
    description: '',
    hash: 'a'.repeat(64),
    modelId: 'channel',
    modelFile: 'kNNowledge/channel_NN.md',
    fields,
    rawFields: fields,
  }
}

function runOf(graph, events, opts = {}) {
  const defRev = 'V_1-0-0'
  const model = runModelOfEvents(events, { defRev, procedure: FILE })
  model.params = {}
  model.seq = 3
  return {
    id: 'r1',
    file: 'runs/r1/r1_runs_NN.md',
    closed: !!opts.closed,
    defRev,
    params: {},
    seq: 3,
    requests: {},
    model,
    embeds: {},
    state: payloadCore.foldRun(graph, model, { defRev }),
  }
}

/** The console's store facade, shaped as the real one: a correction names `element_id`. */
function storeSpy() {
  const drafts = []
  let n = 0
  return {
    drafts,
    store: {
      drafts: () => drafts.slice(),
      propose: (p) => {
        const d = { ...p, id: 'd' + ++n }
        if (p.elementId !== undefined) d.element_id = p.elementId
        drafts.push(d)
        return d
      },
      remove: (id) => {
        const i = drafts.findIndex((d) => d.id === id)
        if (i !== -1) drafts.splice(i, 1)
      },
    },
  }
}

describe('procedure run sheet: fills editors and decision outcomes', () => {
  let dom
  let doc
  let container

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body><div id="c"></div></body></html>', {
      url: 'https://example.test/console.html#navigator',
    })
    doc = dom.window.document
    container = doc.getElementById('c')
    procedureCore.use({ foldRun: payloadCore.foldRun })
    for (const scope of [dom.window, global]) {
      scope.nnConsole = { ...runtime, openInNavigator: () => true }
      scope.nnUI = ui
      scope.nnProcedureStepper = stepper
      scope.nnProcedureCore = procedureCore
    }
    global.document = doc
  })

  afterEach(() => {
    delete global.document
    for (const k of ['nnConsole', 'nnUI', 'nnProcedureStepper', 'nnProcedureCore']) delete global[k]
  })

  function mount(text, events, { fields, closed, noAllowedNext, spy = storeSpy() } = {}) {
    const parsed = payloadCore.parseKnowledge(text)
    const graph = payloadCore.procedureGraph(parsed)
    const run = runOf(graph, events, { closed })
    if (noAllowedNext) run.state = { ...run.state, allowedNext: [] }
    const entry = { file: FILE, title: 'Channel', graph, runs: [run] }
    const payload = {
      schema: SCHEMA,
      model: {
        meta: { title: 'Domain', modelId: 'channel' },
        elements: [profileElement(fields ?? { account: 'acme', tier: '', subscribers: '' })],
        matrices: [],
        procedureGraphs: [entry],
      },
    }
    stepper.mountRunSheet({
      doc,
      container,
      store: spy.store,
      unitData: { id: 'r1@r1', slug: 'r1', name: 'r1', concept: 'Procedure Run', fields: {} },
      payload,
      viewData: { entry, run },
    })
    return spy
  }

  const fill = (name) => container.querySelector(`[data-proc-fill="${name}"]`)
  const input = (name) => fill(name).querySelector('input, select, textarea')
  const change = (el) => el.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
  const click = (el) => el.dispatchEvent(new dom.window.Event('click', { bubbles: true }))
  const complete = () => container.querySelector('[data-proc-action="complete"]')
  const corrections = (spy) => spy.drafts.filter((d) => d.kind === 'correction')

  it('draws each filled field as a typed editor holding its current value', () => {
    mount(CHANNEL, AT_DESCRIBE)
    assert.equal(input('profile.account').value, 'acme', 'a string field is pre-filled')
    assert.equal(input('profile.account').getAttribute('data-nn-widget'), 'string')
    assert.equal(input('profile.tier').tagName, 'SELECT', 'a select field offers its options')
    assert.deepEqual([...input('profile.tier').options].map((o) => o.value).filter(Boolean), [
      'free',
      'pro',
    ])
    assert.equal(input('profile.subscribers').type, 'number')
    assert.equal(input('profile.subscribers').value, '', 'an empty field is empty')
  })

  it('records an edit as a correction draft on the element field, replacing the last one', () => {
    const spy = mount(CHANNEL, AT_DESCRIBE)
    input('profile.account').value = 'acme-2'
    change(input('profile.account'))
    assert.equal(corrections(spy).length, 1)
    assert.equal(corrections(spy)[0].elementId, 'channel@profile')
    assert.equal(corrections(spy)[0].field, 'account')
    assert.equal(corrections(spy)[0].proposed, 'acme-2')

    input('profile.account').value = 'acme-3'
    change(input('profile.account'))
    assert.deepEqual(
      corrections(spy).map((d) => d.proposed),
      ['acme-3'],
      'one draft per field',
    )

    input('profile.account').value = 'acme'
    change(input('profile.account'))
    assert.equal(corrections(spy).length, 0, 'back to the stored value: nothing to send')
  })

  it('keeps completion off while a filled field is empty, and says which', () => {
    mount(CHANNEL, AT_DESCRIBE)
    assert.equal(complete().disabled, true)
    const hint = container.querySelector('[data-proc-fills-hint]')
    assert.match(hint.textContent, /Tier/)
    assert.match(hint.textContent, /Subscribers/)
    assert.doesNotMatch(hint.textContent, /Account/)

    input('profile.tier').value = 'pro'
    change(input('profile.tier'))
    assert.equal(complete().disabled, true, 'one field is still empty')
    input('profile.subscribers').value = '12'
    change(input('profile.subscribers'))
    assert.equal(complete().disabled, false)
    assert.equal(hint.textContent, '')
  })

  it('sends the fills drafts together with the complete request', () => {
    const spy = mount(CHANNEL, AT_DESCRIBE)
    input('profile.tier').value = 'pro'
    change(input('profile.tier'))
    input('profile.subscribers').value = '12'
    change(input('profile.subscribers'))
    // An edit the person never committed with a blur is still taken when completing.
    input('profile.account').value = 'acme-final'
    click(complete())

    assert.deepEqual(
      spy.drafts.map((d) => d.kind),
      ['correction', 'correction', 'correction', 'new'],
      'three field drafts, then the complete request, in one send',
    )
    const byField = Object.fromEntries(corrections(spy).map((d) => [d.field, d.proposed]))
    assert.deepEqual(byField, { account: 'acme-final', tier: 'pro', subscribers: 12 })
    const requests = spy.drafts
      .filter((d) => d.concept === 'Step Request')
      .map((d) => JSON.parse(d.proposed))
    assert.equal(requests.at(-1).action, 'complete')
    assert.equal(requests.at(-1).step, 'describe')
    const lastField = spy.drafts.findLastIndex((d) => d.kind === 'correction')
    const firstRequest = spy.drafts.findIndex((d) => d.concept === 'Step Request')
    assert.ok(lastField < firstRequest, 'the field drafts come before the request')
  })

  it('draws one button per labelled edge and lists a guarded edge as information', () => {
    const spy = mount(CHANNEL, AT_DECIDE)
    const buttons = [...container.querySelectorAll('[data-proc-outcome]')]
    assert.deepEqual(
      buttons.map((b) => b.textContent),
      ['Bind', 'Export'],
    )
    const info = container.querySelector('[data-proc-guard-info]')
    assert.match(info.textContent, /Report/)
    assert.match(info.textContent, /validated/)
    assert.equal(container.querySelector('[data-proc-action="start"]'), null, 'no bare start')

    click(container.querySelector('[data-proc-outcome="bind"]'))
    const request = JSON.parse(spy.drafts.at(-1).proposed)
    assert.equal(request.action, 'complete')
    assert.equal(request.requested_outcome, 'bind')
  })

  it('answers a decision nobody started with one click: the start travels with the outcome', () => {
    const spy = mount(CHANNEL, [
      ...AT_DESCRIBE,
      { kind: 'step_completed', step: 'describe', next: 'decide' },
    ])
    assert.equal(container.querySelector('[data-proc-action="start"]'), null)
    click(container.querySelector('[data-proc-outcome="export"]'))
    assert.deepEqual(
      spy.drafts.map((d) => JSON.parse(d.proposed).action),
      ['start', 'complete'],
    )
    assert.equal(JSON.parse(spy.drafts[1].proposed).requested_outcome, 'export')
  })

  it('reads the outcomes from the step edges, not from a state that lacks them', () => {
    // A recorded or projected state with no `allowedNext` (an older fold) must not turn a
    // decision into a bare "Start this step".
    mount(CHANNEL, AT_DECIDE, { noAllowedNext: true })
    assert.deepEqual(
      [...container.querySelectorAll('[data-proc-outcome]')].map((b) => b.textContent),
      ['Bind', 'Export'],
    )
    assert.equal(container.querySelector('[data-proc-action="start"]'), null)
  })

  it('says what was recorded for a decision, not that an answer was', () => {
    mount(CHANNEL, AT_DECIDE)
    click(container.querySelector('[data-proc-outcome="bind"]'))
    click(container.querySelector('.ptv-row[data-step="decide"]'))
    const note = container.querySelector('[data-proc-waiting]')
    assert.match(note.textContent, /Decision 'bind' recorded as a draft/)
    assert.match(note.textContent, /Press Send/)
    assert.doesNotMatch(container.textContent, /Your answer on this step/)
  })

  it('shows the fields as plain values when the run is closed', () => {
    mount(CHANNEL, AT_DESCRIBE, { closed: true })
    assert.equal(container.querySelector('[data-proc-fill] input, [data-proc-fill] select'), null)
    assert.equal(
      fill('profile.account').querySelector('[data-proc-fill-value]').textContent,
      'acme',
    )
    assert.equal(complete(), null)
  })

  it("shows the fields as plain values on a step that is not the person's turn", () => {
    mount(AGENT_FILLS, AT_DESCRIBE)
    assert.equal(container.querySelector('[data-proc-fill] input, [data-proc-fill] select'), null)
    assert.equal(
      fill('profile.account').querySelector('[data-proc-fill-value]').textContent,
      'acme',
    )
  })
})
