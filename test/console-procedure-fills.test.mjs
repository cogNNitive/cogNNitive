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

// A human decision with ONE exit that fills fields (no labelled outcome): pick a mailbox.
const PICK = `${HEADER}
# NN Step

### NN Step: Pick
slug:: pick
step_type:: decision
executor:: human
decision:: Which mailbox?
fills:: @profile.account, @profile.channel, @profile.active
next:: @after

### NN Step: After
slug:: after
executor:: agent

# NN Artifact

### NN Artifact: Profile
slug:: profile
kind:: element
at:: channel@profile
`

// A human decision with TWO labelled exits that fills fields (issue #1614: step 5/13 of a
// bind-channel run, executor human, one branch per channel). No single-exit shortcut, so the
// editors only show when the fill control is built (or a pending Step Request holds one).
const BRANCHED = `${HEADER}
# NN Step

### NN Step: Choose
slug:: choose
step_type:: decision
executor:: human
decision:: Which way does this channel go?
fills:: @profile.account, @profile.tier
next:: [gmail → @gmail, csv → @csv]

### NN Step: Gmail
slug:: gmail
executor:: agent

### NN Step: CSV
slug:: csv
executor:: agent

# NN Artifact

### NN Artifact: Profile
slug:: profile
kind:: element
at:: channel@profile
`

// The same fields on a task: the editors show from the start, so the gaps below stay separate.
const PICK_TASK = PICK.replace(
  'step_type:: decision\nexecutor:: human\ndecision:: Which mailbox?',
  'step_type:: task\nexecutor:: human',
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
    {
      concept: 'Channel Profile',
      name: 'channel',
      type: 'reference',
      target_concepts: ['Export Channel'],
    },
    { concept: 'Channel Profile', name: 'active', type: 'boolean' },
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

function exportElement(slug, name, modelId = 'channel') {
  return {
    id: `${modelId}@${slug}`,
    slug,
    concept: 'Export Channel',
    name,
    description: '',
    hash: 'b'.repeat(64),
    modelId,
    modelFile: `kNNowledge/${modelId}_NN.md`,
    fields: {},
    rawFields: {},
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

  function mount(
    text,
    events,
    { fields, closed, noAllowedNext, extraElements = [], spy = storeSpy() } = {},
  ) {
    const parsed = payloadCore.parseKnowledge(text)
    const graph = payloadCore.procedureGraph(parsed)
    const run = runOf(graph, events, { closed })
    if (noAllowedNext) run.state = { ...run.state, allowedNext: [] }
    const entry = { file: FILE, title: 'Channel', graph, runs: [run] }
    const payload = {
      schema: SCHEMA,
      model: {
        meta: { title: 'Domain', modelId: 'channel' },
        elements: [
          profileElement(fields ?? { account: 'acme', tier: '', subscribers: '' }),
          ...extraElements,
        ],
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

  it('opens the one Send dialog when a human answer leads to an agent step', async () => {
    mount(PICK_TASK, STARTED, { fields: { account: 'a', channel: 'channel@export', active: true } })
    click(complete())
    const dialog = doc.querySelector('[data-proc-send-handoff]')
    assert.ok(dialog && dialog.hasAttribute('open'), 'the Send dialog is open')
    assert.equal(dialog.getAttribute('role'), 'dialog')
    assert.equal(dialog.getAttribute('aria-modal'), 'true')
    // The one Send dialog offers Copy (the changeset on the clipboard) and Download (.md):
    // no second menu, no separate HTML snapshot button.
    const copy = dialog.querySelector('[data-proc-send-copy]')
    const download = dialog.querySelector('[data-proc-send-download]')
    assert.ok(copy, 'a Copy button')
    assert.ok(download, 'a Download button')
    assert.equal(
      dialog.querySelector('[data-proc-send-changes]'),
      null,
      'the old button is retired',
    )
    let copied = null
    Object.defineProperty(dom.window.navigator, 'clipboard', {
      value: {
        writeText: (t) => {
          copied = t
          return Promise.resolve()
        },
      },
      configurable: true,
    })
    // A live console state: the changeset composer reads the model meta and the drafts.
    doc.__nnConsoleState = {
      meta: { changesBlueprintVersion: 'V_0-1-0', modelId: 'channel', title: 'Channel' },
      modelTitle: 'Channel',
      modelId: 'channel',
      elements: [],
      store: { drafts: () => dom.window.nnConsole.stateDrafts || [] },
    }
    dom.window.nnConsole.getReviewerName = () => 'Ana'
    click(copy)
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.match(dialog.querySelector('[data-proc-send-status]').textContent, /Copied/i)
    assert.ok(copied, 'the changeset (or the prompt) reached the clipboard')
  })

  it('opens the Send dialog and stays on the last step when a human answer closes the walk', () => {
    // An untyped human step with no exit, as in the buyer persona run: the answer ends the
    // walk, so the agent can close the run only once the person sends it.
    const LAST = `${HEADER}
# NN Step

### NN Step: Draft
slug:: draft
executor:: agent
next:: @accept

### NN Step: Accept
slug:: accept
executor:: human
`
    mount(LAST, [
      ...STARTED,
      { kind: 'step_started', step: 'draft', attempt: 1 },
      { kind: 'step_completed', step: 'draft', next: 'accept' },
    ])
    click(complete())
    const dialog = doc.querySelector('[data-proc-send-handoff]')
    assert.ok(dialog && dialog.hasAttribute('open'), 'the Send dialog is open')
    const selected = container.querySelector('.ptv-row.sel')
    assert.equal(
      selected && selected.getAttribute('data-step'),
      'accept',
      'focus stays on the answered step',
    )
    const draft = container.querySelector('.ptv-row[data-step="draft"]')
    assert.equal(draft.getAttribute('data-status'), 'done')
    assert.ok(draft.querySelector('.ptv-done-mark'), 'a done step carries its check')
  })

  it('does not open a handoff when the next step is human', () => {
    mount(CHANNEL, AT_DESCRIBE, { fields: { account: 'a', tier: 'pro', subscribers: 12 } })
    click(complete())
    assert.equal(doc.querySelector('[data-proc-send-handoff]'), null)
  })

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

  describe('focus survives a redraw (#1737 NEW-7)', () => {
    /** A store that tells its listeners about every change, as the console's does. */
    function liveStore() {
      const spy = storeSpy()
      const listeners = []
      const notify = () => listeners.forEach((fn) => fn())
      const { propose, remove } = spy.store
      spy.store.propose = (p) => {
        const d = propose(p)
        notify()
        return d
      }
      spy.store.remove = (id) => {
        remove(id)
        notify()
      }
      spy.store.onChange = (fn) => {
        listeners.push(fn)
        return () => listeners.splice(listeners.indexOf(fn), 1)
      }
      spy.notify = notify
      return spy
    }
    const typeInto = (el, text) => {
      el.value = text
      el.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    }

    it('commits one field without redrawing, so the field the person moves to keeps focus', () => {
      const spy = mount(CHANNEL, AT_DESCRIBE, { spy: liveStore() })
      const a = input('profile.account')
      const b = input('profile.subscribers')
      a.focus()
      a.value = 'acme-2'
      // The person clicks field B: A commits on change, then focus moves.
      change(a)
      b.focus()
      assert.equal(input('profile.account'), a, 'the card was not redrawn by the commit')
      assert.equal(doc.activeElement, b, 'B keeps the focus it was given')
      typeInto(b, '12')
      change(b)
      assert.equal(doc.activeElement, input('profile.subscribers'))
      assert.equal(input('profile.subscribers').value, '12')
      assert.deepEqual(
        Object.fromEntries(corrections(spy).map((d) => [d.field, d.proposed])),
        { account: 'acme-2', subscribers: 12 },
        'both edits were recorded',
      )
    })

    it('puts the person back in the field, with what they typed and the caret, after a redraw', () => {
      const spy = mount(CHANNEL, AT_DESCRIBE, { spy: liveStore() })
      change(input('profile.account'))
      const b = input('profile.account')
      b.focus()
      typeInto(b, 'acme-draft')
      b.setSelectionRange(2, 4)
      // Something else changes the drafts (another panel, the top bar): the sheet redraws.
      spy.store.propose({ kind: 'comment', elementId: 'channel@profile', text: 'unrelated' })
      const again = input('profile.account')
      assert.notEqual(again, b, 'the card really was redrawn')
      assert.equal(doc.activeElement, again, 'the field is focused again')
      assert.equal(again.value, 'acme-draft', 'the text typed and not yet committed is kept')
      assert.deepEqual([again.selectionStart, again.selectionEnd], [2, 4], 'the caret is kept')
      typeInto(again, 'acme-draft!')
      change(again)
      assert.equal(corrections(spy).at(-1).proposed, 'acme-draft!')
    })

    it('keeps the focus in a field that was not the one that changed, edit A then B', () => {
      const spy = mount(CHANNEL, AT_DESCRIBE, { spy: liveStore() })
      input('profile.account').value = 'acme-2'
      change(input('profile.account'))
      input('profile.subscribers').focus()
      spy.notify()
      assert.equal(doc.activeElement, input('profile.subscribers'))
      typeInto(input('profile.subscribers'), '7')
      change(input('profile.subscribers'))
      assert.equal(input('profile.subscribers').value, '7')
      assert.equal(doc.activeElement, input('profile.subscribers'))
    })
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
    assert.match(note.textContent, /Press Copy in the top bar/)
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
    // The run is at the decision (a human step with no fills): the describe step it already
    // walked is not the person's turn any more, so its fills read as plain values.
    mount(CHANNEL, AT_DECIDE)
    const describe = '.ptv-panel[data-step-panel="describe"]'
    assert.equal(
      container.querySelector(
        `${describe} [data-proc-fill] input, ${describe} [data-proc-fill] select`,
      ),
      null,
    )
    click(container.querySelector('.ptv-row[data-step="describe"]'))
    assert.equal(
      container.querySelector(
        `${describe} [data-proc-fill="profile.account"] [data-proc-fill-value]`,
      ).textContent,
      'acme',
    )
  })
  describe('a human decision with one exit that fills fields', () => {
    const PENDING = STARTED
    const ACTIVE = [...STARTED, { kind: 'step_started', step: 'pick', attempt: 1 }]
    const exports = [exportElement('main', 'Main mailbox'), exportElement('backup', 'Backup box')]
    const requestsOf = (spy) =>
      spy.drafts.filter((d) => d.concept === 'Step Request').map((d) => JSON.parse(d.proposed))

    for (const [label, events] of [
      ['pending', PENDING],
      ['started', ACTIVE],
    ]) {
      it(`offers the editors as soon as it is the person's turn (${label})`, () => {
        mount(PICK, events, { fields: { account: '' }, extraElements: exports })
        assert.ok(input('profile.account'), 'the account editor is there')
        assert.ok(input('profile.channel'), 'the channel editor is there')
        assert.equal(container.querySelector('[data-proc-action="start"]'), null, 'no bare start')
        assert.ok(complete(), 'the person can complete from here')
      })
    }

    it('starts, fills and completes in one send', () => {
      const spy = mount(PICK, PENDING, { fields: { account: '' }, extraElements: exports })
      input('profile.account').value = 'me@example.test'
      change(input('profile.account'))
      assert.equal(complete().disabled, true, 'the channel is still empty')
      click(fill('profile.channel').querySelector('[data-nn-reference-option]'))
      assert.equal(complete().disabled, false)
      click(complete())
      assert.deepEqual(
        spy.drafts.map((d) => d.kind),
        ['correction', 'correction', 'correction', 'new', 'new'],
        'field drafts (account, channel, active), then start, then complete',
      )
      assert.deepEqual(
        requestsOf(spy).map((r) => r.action),
        ['start', 'complete'],
      )
    })

    it('does not offer a start on a decision that fills nothing', () => {
      // An agent-only fills step keeps showing values; a plain single-exit decision still
      // completes in one go, exactly like a task.
      const text = PICK.replace('fills:: @profile.account, @profile.channel, @profile.active\n', '')
      mount(text, PENDING, { extraElements: exports })
      assert.equal(container.querySelector('[data-proc-action="start"]'), null)
      assert.ok(complete())
    })
  })

  describe('a branched human step that fills fields (issue #1614)', () => {
    const PENDING = STARTED
    const ACTIVE = [...STARTED, { kind: 'step_started', step: 'choose', attempt: 1 }]
    const readyFields = { account: 'acme', tier: 'pro' }
    const fillEditors = () =>
      container.querySelectorAll(
        '[data-proc-fill] input, [data-proc-fill] select, [data-proc-fill] textarea',
      )
    const plainValues = () => container.querySelector('.proc-fills-values')

    for (const [label, events] of [
      ['pending', PENDING],
      ['started', ACTIVE],
    ]) {
      it(`offers the fills editors on the person's turn, never the read-only Values block (${label})`, () => {
        mount(BRANCHED, events, { fields: { account: '', tier: '' } })
        assert.ok(input('profile.account'), 'the account editor is there')
        assert.ok(input('profile.tier'), 'the tier editor is there')
        assert.equal(
          plainValues(),
          null,
          'a step the person can answer shows only the editors, not the read-only "Fields this step fills" block',
        )
        assert.doesNotMatch(container.textContent, /Not filled yet/)
        assert.deepEqual(
          [...container.querySelectorAll('[data-proc-outcome]')].map((b) => b.textContent),
          ['Gmail', 'Csv'],
        )
      })
    }

    it('gates the outcome buttons on the filled fields, not only on the draft', () => {
      mount(BRANCHED, PENDING, { fields: { account: 'acme', tier: '' } })
      const buttons = [...container.querySelectorAll('[data-proc-outcome]')]
      assert.ok(buttons.length > 0)
      assert.equal(
        buttons.every((b) => b.disabled),
        true,
        'tier is empty: every branch button waits',
      )
      assert.match(container.querySelector('[data-proc-fills-hint]').textContent, /Tier/)
      input('profile.tier').value = 'pro'
      change(input('profile.tier'))
      assert.equal(buttons[0].disabled, false)
      assert.equal(container.querySelector('[data-proc-fills-hint]').textContent, '')
    })

    it('sends the fills with the chosen outcome in one send', () => {
      const spy = mount(BRANCHED, PENDING, { fields: { account: 'acme', tier: 'pro' } })
      click(container.querySelector('[data-proc-outcome="csv"]'))
      const requests = spy.drafts
        .filter((d) => d.concept === 'Step Request')
        .map((d) => JSON.parse(d.proposed))
      assert.equal(requests.at(-1).requested_outcome, 'csv')
    })

    it('keeps no stale read-only Values block beside a drafted answer', () => {
      const spy = mount(BRANCHED, PENDING, { fields: readyFields })
      click(container.querySelector('[data-proc-outcome="gmail"]'))
      assert.ok(spy.drafts.length > 0)
      assert.equal(plainValues(), null, 'the read-only block never leaks into the response card')
      click(container.querySelector('.ptv-row[data-step="choose"]'))
      assert.ok(
        container.querySelector('[data-proc-waiting]'),
        'the drafted answer card still shows where the answer went',
      )
      assert.equal(plainValues(), null, 'the re-rendered step shows no read-only block either')
      assert.equal(fillEditors().length, 0, 'no editors once the answer is drafted')
    })
  })

  describe('a reference fill', () => {
    const PENDING = STARTED
    const exports = [
      exportElement('main', 'Main mailbox'),
      exportElement('backup', 'Backup box'),
      exportElement('far', 'Far mailbox', 'other'),
    ]
    const options = () =>
      [...fill('profile.channel').querySelectorAll('[data-nn-reference-option]')].map((o) =>
        o.textContent.trim(),
      )

    it('lists the candidate elements of the referenced concept, by name and id', () => {
      mount(PICK_TASK, PENDING, {
        fields: { account: 'a' },
        extraElements: [...exports, { ...exportElement('x', 'Not a channel'), concept: 'Other' }],
      })
      assert.deepEqual(options(), [
        'Backup box - channel@backup',
        'Far mailbox - other@far',
        'Main mailbox - channel@main',
      ])
    })

    it('writes the address of the chosen element as the draft value', () => {
      const spy = mount(PICK_TASK, PENDING, { fields: { account: 'a' }, extraElements: exports })
      const pick = (title) =>
        [...fill('profile.channel').querySelectorAll('[data-nn-reference-option]')].find((o) =>
          o.textContent.startsWith(title),
        )
      click(pick('Main mailbox'))
      assert.equal(corrections(spy).at(-1).field, 'channel')
      assert.equal(corrections(spy).at(-1).proposed, '@main', 'same model: the relative address')
      // The list collapses after a pick; focusing the box opens it again.
      input('profile.channel').dispatchEvent(new dom.window.Event('focus'))
      click(pick('Far mailbox'))
      assert.deepEqual(
        corrections(spy)
          .filter((d) => d.field === 'channel')
          .map((d) => d.proposed),
        ['other@far'],
        'one draft; another model: the full address',
      )
    })

    it('still takes a typed address that no candidate names', () => {
      const spy = mount(PICK_TASK, PENDING, { fields: { account: 'a' }, extraElements: exports })
      input('profile.channel').value = 'elsewhere@mailbox'
      change(input('profile.channel'))
      assert.equal(corrections(spy).at(-1).proposed, 'elsewhere@mailbox')
      assert.equal(container.querySelector('.proc-fills-error').textContent, '')
    })

    it('refuses text that is not an address', () => {
      const spy = mount(PICK_TASK, PENDING, { fields: { account: 'a' }, extraElements: exports })
      input('profile.channel').value = 'just words'
      change(input('profile.channel'))
      assert.equal(corrections(spy).length, 0)
      assert.match(container.querySelector('.proc-fills-error').textContent, /Channel/)
    })
  })

  describe('a boolean fill', () => {
    const PENDING = STARTED
    const ready = { account: 'a', channel: '@main' }

    it('counts an untouched checkbox as filled: false is a value', () => {
      const spy = mount(PICK_TASK, PENDING, {
        fields: ready,
        extraElements: [exportElement('main', 'Main mailbox')],
      })
      assert.equal(input('profile.active').checked, false)
      assert.equal(complete().disabled, false, 'nothing else is missing')
      assert.equal(container.querySelector('[data-proc-fills-hint]').textContent, '')
      click(complete())
      assert.equal(
        corrections(spy).find((d) => d.field === 'active').proposed,
        false,
        'the false the person saw is recorded',
      )
    })

    it('counts a stored false as filled, as nn-mcp does', () => {
      const spy = mount(PICK_TASK, PENDING, {
        fields: { ...ready, active: false },
        extraElements: [exportElement('main', 'Main mailbox')],
      })
      assert.equal(complete().disabled, false)
      click(complete())
      assert.equal(corrections(spy).length, 0, 'the stored false needs no draft')
    })

    it('still holds a missing non-boolean value as unfilled', () => {
      mount(PICK_TASK, PENDING, {
        fields: { channel: '@main' },
        extraElements: [exportElement('main', 'Main mailbox')],
      })
      assert.equal(complete().disabled, true)
      assert.match(container.querySelector('[data-proc-fills-hint]').textContent, /Account/)
      assert.doesNotMatch(container.querySelector('[data-proc-fills-hint]').textContent, /Active/)
    })
  })
})
