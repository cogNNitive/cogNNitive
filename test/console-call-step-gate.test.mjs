/* A human step that calls another procedure (issue #1737, retest 4): "Mark as done" really waits
   for the run the person asked for (NEW-2), the called runs are links that say what they are and
   whose turn it is (NEW-2, NEW-11), and a call step that also decides leads with Run <procedure>
   and holds its decision buttons until a called run exists (NEW-9). Real stepper, real fold. */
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
const SUB_FILE = 'procedures/sub_procedures_NN.md'
const MAIN = `${HEADER('Main')}
# NN Step

## NN Step: Confirm
slug:: confirm
step_type:: task
executor:: human
call:: sub
next:: @approve

## NN Step: Approve
slug:: approve
step_type:: decision
executor:: human
call:: sub
next:: [approve → @finish, reject → @finish]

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
next:: @archive

## NN Step: Archive
slug:: archive
step_type:: task
executor:: agent
`

const graphOf = (text) => payloadCore.procedureGraph(payloadCore.parseKnowledge(text))

function runOf(file, graph, id, events, extra = {}) {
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
    ...extra,
  }
}

const parentAt = (step) =>
  runOf(MAIN_FILE, graphOf(MAIN), 'r1', [
    ...(step === 'approve'
      ? [
          { kind: 'step_started', step: 'confirm', attempt: 1 },
          { kind: 'step_completed', step: 'confirm', next: 'approve' },
        ]
      : []),
    { kind: 'step_started', step, attempt: 1 },
  ])

/** A run of Sub called from `caller`, its current step `step` (review is a person's, archive the agent's). */
const childAt = (id, step, caller) =>
  runOf(
    SUB_FILE,
    graphOf(SUB),
    id,
    [
      ...(step === 'archive'
        ? [
            { kind: 'step_started', step: 'review', attempt: 1 },
            { kind: 'step_completed', step: 'review', next: 'archive' },
          ]
        : []),
      { kind: 'step_started', step, attempt: 1 },
    ],
    { caller },
  )

function payloadOf(parent, children = []) {
  const runEl = (r, modelId) => ({
    id: `${r.id}@${r.id}`,
    slug: r.id,
    name: r.id,
    concept: 'Procedure Run',
    modelFile: r.file,
    modelId,
    fields: {},
  })
  return {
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
        runEl(parent, 'main'),
        ...children.map((c) => runEl(c, c.id)),
      ],
      matrices: [],
      procedureGraphs: [
        { file: MAIN_FILE, title: 'Main', graph: graphOf(MAIN), slots: [], runs: [parent] },
        { file: SUB_FILE, title: 'Sub', graph: graphOf(SUB), slots: [], runs: children },
      ],
    },
  }
}

describe('a human step that calls a procedure: the call gates the answer (#1737)', () => {
  let dom
  let doc
  let container
  let stepper
  let drafts
  let opened

  const click = (el) =>
    el.dispatchEvent(new doc.defaultView.Event('click', { bubbles: true, cancelable: true }))
  const store = () => ({
    drafts: () => drafts.slice(),
    propose: (p) => {
      const d = { ...p, id: 'd' + (drafts.length + 1) }
      drafts.push(d)
      return d
    },
    remove: (id) => {
      const i = drafts.findIndex((d) => d.id === id)
      if (i !== -1) drafts.splice(i, 1)
    },
  })
  const mountStep = (parent, focusStep, children = []) => {
    const payload = payloadOf(parent, children)
    stepper.mountRunSheet({
      doc,
      container,
      payload,
      unitData: { id: 'r1@r1', slug: 'r1', name: 'r1', concept: 'Procedure Run' },
      viewData: { entry: payload.model.procedureGraphs[0], run: parent, focusStep },
      store: store(),
    })
  }
  const done = () => container.querySelector('.proc-branches button[data-proc-action="complete"]')
  const decisions = () => [...container.querySelectorAll('button[data-proc-outcome]')]
  const stepRequests = () => drafts.filter((d) => d.concept === 'Step Request')

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body><div id="c"></div></body></html>', {
      url: 'https://console.test/domaiNN_console.html',
    })
    doc = dom.window.document
    container = doc.getElementById('c')
    global.window = dom.window
    global.document = doc
    global.self = dom.window
    opened = []
    const page = Object.assign({}, runtime, {
      openInNavigator: (_doc, target) => (opened.push(target), true),
    })
    for (const scope of [dom.window, global]) scope.nnConsole = page
    delete require.cache[require.resolve(join(consoleDir, 'nn-procedure-core.js'))]
    const core = require(join(consoleDir, 'nn-procedure-core.js'))
    core.use({ foldRun: payloadCore.foldRun })
    dom.window.nnProcedureCore = core
    global.nnProcedureCore = core
    stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
    drafts = []
  })

  describe('Mark as done waits for the requested run (NEW-2)', () => {
    it('is disabled, with the reason as its title, once the run is requested', () => {
      mountStep(parentAt('confirm'), 'confirm')
      assert.equal(done().disabled, true, 'nothing asked yet: the run comes first (NEW-13)')
      click(container.querySelector('[data-proc-call-run]'))
      assert.equal(done().disabled, true)
      assert.match(done().title, /Waiting for the requested run of Sub Procedure/)
    })

    it('records nothing when its handler runs while the request is pending', () => {
      mountStep(parentAt('confirm'), 'confirm')
      click(container.querySelector('[data-proc-call-run]'))
      const btn = done()
      btn.disabled = false // a click that gets past the disabled state must still be refused
      click(btn)
      assert.equal(stepRequests().length, 0, 'no Step Request was drafted')
      assert.match(
        container.querySelector('.proc-action-error').textContent,
        /Waiting for the requested run of Sub Procedure/,
      )
    })

    it('answers normally once the run exists, and says the called run is open', () => {
      mountStep(parentAt('confirm'), 'confirm', [childAt('child-1', 'review', 'r1@confirm')])
      assert.equal(done().disabled, false)
      const hint = container.querySelector('[data-proc-call-open]')
      assert.ok(hint, container.textContent)
      assert.equal(hint.getAttribute('data-proc-call-open'), 'child-1')
      assert.match(hint.textContent, /run of Sub Procedure is open \(your turn\)/)
      assert.match(hint.textContent, /mark this step as done/)
      click(done())
      assert.equal(stepRequests().length, 1)
    })

    it('shows no open-run hint once the called run is over', () => {
      const over = childAt('child-1', 'review', 'r1@confirm')
      over.state = { ...over.state, status: 'completed' }
      mountStep(parentAt('confirm'), 'confirm', [over])
      assert.equal(container.querySelector('[data-proc-call-open]'), null)
      assert.equal(done().disabled, false)
    })

    it('tells the person on the step that the called run finished (hint 12)', () => {
      const over = childAt('child-1', 'review', 'r1@confirm')
      over.state = { ...over.state, status: 'completed' }
      mountStep(parentAt('confirm'), 'confirm', [over])
      const hint = container.querySelector('[data-proc-call-over="finished"]')
      assert.ok(hint, container.textContent)
      assert.equal(hint.textContent, 'The called run finished: mark this step as done.')
      assert.equal(done().disabled, false)
    })

    it('says a decision step is answered, not marked as done, once the called run finished', () => {
      const over = childAt('child-1', 'review', 'r1@approve')
      over.state = { ...over.state, status: 'completed' }
      mountStep(parentAt('approve'), 'approve', [over])
      assert.equal(
        container.querySelector('[data-proc-call-over]').textContent,
        'The called run finished: answer this step.',
      )
    })

    it('names a cancelled called run plainly instead of calling it finished', () => {
      const over = childAt('child-1', 'review', 'r1@confirm')
      over.state = { ...over.state, status: 'cancelled' }
      mountStep(parentAt('confirm'), 'confirm', [over])
      const hint = container.querySelector('[data-proc-call-over="ended"]')
      assert.ok(hint, container.textContent)
      assert.equal(hint.textContent, 'The called run of Sub Procedure was cancelled.')
      assert.doesNotMatch(container.textContent, /called run finished/)
    })

    it('says nothing about a finished call while the called run is still open', () => {
      mountStep(parentAt('confirm'), 'confirm', [childAt('child-1', 'review', 'r1@confirm')])
      assert.equal(container.querySelector('[data-proc-call-over]'), null)
    })
  })

  describe('a decision that differs from the called run (round 7, item 16)', () => {
    it('says it plainly on the parent step when the runner stored the mismatch', () => {
      const parent = parentAt('confirm')
      parent.state = {
        ...parent.state,
        steps: {
          ...parent.state.steps,
          confirm: {
            ...parent.state.steps.confirm,
            decisionMismatch: {
              stepOutcome: 'approve',
              calledOutcome: 'reject',
              calledRun: 'child-1',
            },
          },
        },
      }
      mountStep(parent, 'confirm', [childAt('child-1', 'review', 'r1@confirm')])
      assert.match(
        container.textContent,
        /The called run decided reject, this step decided approve\./,
      )
    })

    it('shows nothing when the step stored no mismatch', () => {
      mountStep(parentAt('confirm'), 'confirm', [childAt('child-1', 'review', 'r1@confirm')])
      assert.doesNotMatch(container.textContent, /called run decided/)
    })

    // The console derives the mismatch from the runs it decodes; nn-core's own functions decide
    // what is right, so every case is compared with them.
    const parentDone = (outcome) =>
      runOf(MAIN_FILE, graphOf(MAIN), 'r1', [
        { kind: 'step_started', step: 'confirm', attempt: 1 },
        {
          kind: 'step_completed',
          step: 'confirm',
          next: 'approve',
          ...(outcome ? { outcome } : {}),
        },
        { kind: 'step_started', step: 'approve', attempt: 1 },
      ])
    const childDecided = (outcome) => {
      const child = runOf(
        SUB_FILE,
        graphOf(SUB),
        'child-1',
        [
          { kind: 'step_started', step: 'review', attempt: 1 },
          {
            kind: 'step_completed',
            step: 'review',
            next: 'archive',
            ...(outcome ? { outcome } : {}),
          },
          { kind: 'step_started', step: 'archive', attempt: 1 },
        ],
        { caller: 'r1@confirm' },
      )
      child.state = { ...child.state, status: 'completed' }
      return child
    }
    for (const [stepOutcome, calledOutcome] of [
      ['approve', 'reject'],
      ['reject', 'reject'],
      ['approve', undefined],
      [undefined, 'reject'],
    ]) {
      it(`derives it like nn-core: step ${stepOutcome}, called run ${calledOutcome}`, () => {
        const parent = parentDone(stepOutcome)
        const child = childDecided(calledOutcome)
        const decided = core.decidedOutcomeOf(graphOf(SUB), child.state)
        assert.equal(decided, calledOutcome)
        const expected = core.decisionMismatchOf(
          parent.state.steps.confirm.outcome,
          decided === undefined ? [] : [{ run: child.id, outcome: decided }],
        )
        mountStep(parent, 'confirm', [child])
        const shown = /The called run decided (\S+), this step decided (\S+)\./.exec(
          container.textContent,
        )
        if (expected) {
          assert.ok(shown, container.textContent)
          assert.deepEqual([shown[1], shown[2]], [expected.calledOutcome, expected.stepOutcome])
        } else {
          assert.equal(shown, null)
        }
      })
    }
  })

  describe('a link to a step the run has left (round 7, item 15)', () => {
    const mountChild = (child, focusStep) => {
      const payload = payloadOf(parentAt('confirm'), [child])
      stepper.mountRunSheet({
        doc,
        container,
        payload,
        unitData: {
          id: 'child-1@child-1',
          slug: 'child-1',
          name: 'child-1',
          concept: 'Procedure Run',
        },
        viewData: { entry: payload.model.procedureGraphs[1], run: child, focusStep },
        store: store(),
      })
    }
    const banner = () => container.querySelector('[data-proc-turn]')

    it('says the run moved on and whose turn it is, and one click goes to the current step', () => {
      mountChild(childAt('child-1', 'archive', 'r1@confirm'), 'review')
      assert.equal(banner().getAttribute('data-proc-turn'), 'moved-on')
      assert.equal(
        banner().querySelector('span').textContent,
        'The run is now on step "Archive": the agent\'s turn.',
      )
      click(banner().querySelector('button'))
      assert.equal(banner(), null, 'on the current step there is nothing to jump to')
    })

    it('says nothing when the link points at the current step', () => {
      mountChild(childAt('child-1', 'review', 'r1@confirm'), 'review')
      assert.equal(banner(), null)
    })

    it('says nothing for a run that is over', () => {
      const over = childAt('child-1', 'archive', 'r1@confirm')
      over.state = { ...over.state, status: 'completed' }
      mountChild(over, 'review')
      assert.equal(banner(), null)
    })
  })

  describe('the called runs are links (NEW-2, NEW-11)', () => {
    it('links each called run, with its procedure, status and whose turn it is', () => {
      mountStep(parentAt('confirm'), 'confirm', [
        childAt('child-1', 'review', 'r1@confirm'),
        childAt('child-2', 'archive', 'r1@confirm'),
      ])
      const fact = container.querySelector('[data-called-runs="r1@confirm"]')
      const links = [...fact.querySelectorAll('a[data-run-link]')]
      assert.deepEqual(
        links.map((l) => l.getAttribute('data-run-link')),
        ['child-1', 'child-2'],
      )
      for (const l of links) assert.match(l.getAttribute('href'), /^#.*child-/)
      const lines = [...fact.querySelectorAll('.ptv-called-run')].map((l) => l.textContent)
      assert.match(lines[0], /child-1 · Sub Procedure · Open · Your turn/)
      assert.match(lines[1], /child-2 · Sub Procedure · Open · Agent's turn/)
    })

    it('opens the called run when clicked, without following the anchor', () => {
      mountStep(parentAt('confirm'), 'confirm', [childAt('child-1', 'review', 'r1@confirm')])
      const link = container.querySelector('[data-called-runs] a[data-run-link="child-1"]')
      const ev = new doc.defaultView.Event('click', { bubbles: true, cancelable: true })
      link.dispatchEvent(ev)
      assert.equal(ev.defaultPrevented, true)
      assert.equal(opened.length, 1)
      assert.equal(opened[0].element, 'child-1@child-1')
    })

    it('names no turn for a run that is over', () => {
      const over = childAt('child-1', 'review', 'r1@confirm')
      over.state = { ...over.state, status: 'completed' }
      mountStep(parentAt('confirm'), 'confirm', [over])
      const line = container.querySelector('.ptv-called-run').textContent
      assert.match(line, /child-1 · Sub Procedure · Completed$/)
    })
  })

  describe('a step that calls and decides (NEW-9)', () => {
    it('leads with Run <procedure> and holds the decisions until a called run exists', () => {
      mountStep(parentAt('approve'), 'approve')
      const first = container.querySelector('.proc-branches button')
      assert.ok(first.hasAttribute('data-proc-call-run'), 'the call comes first')
      assert.equal(first.textContent, 'Run Sub Procedure')
      assert.deepEqual(
        decisions().map((b) => b.getAttribute('data-proc-outcome')),
        ['approve', 'reject'],
        'the decisions stay',
      )
      for (const b of decisions()) {
        assert.equal(b.disabled, true)
        assert.match(b.title, /Run Sub Procedure first/)
      }
    })

    it('asks for the run with this step as caller, then waits for it', () => {
      mountStep(parentAt('approve'), 'approve')
      click(container.querySelector('[data-proc-call-run]'))
      const start = drafts.find((d) => d.kind === 'run_start')
      assert.equal(start.caller, 'r1@approve')
      const note = container.querySelector('[data-proc-call-requested]')
      assert.match(note.textContent, /Run requested: Sub Procedure/)
      for (const b of decisions()) {
        assert.equal(b.disabled, true)
        assert.match(b.title, /Waiting for the requested run/)
      }
    })

    it('refuses a decision whose handler runs before the run exists', () => {
      mountStep(parentAt('approve'), 'approve')
      const b = decisions()[0]
      b.disabled = false
      click(b)
      assert.equal(stepRequests().length, 0)
      assert.match(
        container.querySelector('.proc-action-error').textContent,
        /Run Sub Procedure first/,
      )
    })

    it('enables the decisions once a called run exists, open or over, and records the label', () => {
      mountStep(parentAt('approve'), 'approve', [childAt('child-1', 'review', 'r1@approve')])
      assert.equal(container.querySelector('[data-proc-call-run]'), null)
      assert.match(container.querySelector('[data-proc-call-open]').textContent, /answer this step/)
      for (const b of decisions()) assert.equal(b.disabled, false)
      click(container.querySelector('[data-proc-outcome="reject"]'))
      const request = stepRequests()[0]
      assert.equal(JSON.parse(request.proposed).requested_outcome, 'reject')
    })

    it('leaves a decision that calls nothing alone', () => {
      // The same decision with its call removed from the graph.
      const noCall = MAIN.replace('call:: sub\nnext:: [approve', 'next:: [approve')
      const g = graphOf(noCall)
      const parent = parentAt('approve')
      const payload = payloadOf(parent)
      payload.model.procedureGraphs[0].graph = g
      stepper.mountRunSheet({
        doc,
        container,
        payload,
        unitData: { id: 'r1@r1', slug: 'r1', name: 'r1', concept: 'Procedure Run' },
        viewData: { entry: payload.model.procedureGraphs[0], run: parent, focusStep: 'approve' },
        store: store(),
      })
      assert.equal(container.querySelector('[data-proc-call-run]'), null)
      for (const b of decisions()) assert.equal(b.disabled, false)
    })
  })

  describe('a plain call task waits for its run too (NEW-13)', () => {
    it('disables Mark as done before Run <procedure> is pressed, and says why', () => {
      mountStep(parentAt('confirm'), 'confirm')
      assert.ok(container.querySelector('[data-proc-call-run]'), 'Run Sub Procedure is offered')
      assert.equal(done().disabled, true)
      assert.match(done().title, /^Run Sub Procedure first/)
    })

    it('records nothing when its handler runs before any run was asked for', () => {
      mountStep(parentAt('confirm'), 'confirm')
      const btn = done()
      btn.disabled = false // a click that gets past the disabled state must still be refused
      click(btn)
      assert.equal(stepRequests().length, 0, 'the step was not completed without a called run')
      assert.match(
        container.querySelector('.proc-action-error').textContent,
        /Run Sub Procedure first/,
      )
    })

    it('stays disabled once the run is requested, and opens once the run exists', () => {
      mountStep(parentAt('confirm'), 'confirm')
      click(container.querySelector('[data-proc-call-run]'))
      assert.equal(done().disabled, true)
      assert.match(done().title, /Waiting for the requested run/)
      drafts.length = 0
      mountStep(parentAt('confirm'), 'confirm', [childAt('child-1', 'review', 'r1@confirm')])
      assert.equal(done().disabled, false)
      click(done())
      assert.equal(stepRequests().length, 1)
    })

    it('does not gate a call this console cannot resolve (nothing to run)', () => {
      const parent = parentAt('confirm')
      const payload = payloadOf(parent)
      payload.model.procedureGraphs[0].graph = graphOf(
        MAIN.replace('call:: sub\nnext:: @approve', 'call:: elsewhere\nnext:: @approve'),
      )
      stepper.mountRunSheet({
        doc,
        container,
        payload,
        unitData: { id: 'r1@r1', slug: 'r1', name: 'r1', concept: 'Procedure Run' },
        viewData: { entry: payload.model.procedureGraphs[0], run: parent, focusStep: 'confirm' },
        store: store(),
      })
      assert.equal(container.querySelector('[data-proc-call-run]'), null)
      assert.equal(done().disabled, false)
    })
  })

  describe('the Run requested note names what actually waits (NEW-13 copy)', () => {
    it('says Mark as done waits on a plain call task', () => {
      mountStep(parentAt('confirm'), 'confirm')
      click(container.querySelector('[data-proc-call-run]'))
      const note = container.querySelector('[data-proc-call-requested]').textContent
      assert.match(note, /Mark as done waits until that run exists\./)
    })

    it('says the decision waits on a decision call step, which has no Mark as done', () => {
      mountStep(parentAt('approve'), 'approve')
      click(container.querySelector('[data-proc-call-run]'))
      const note = container.querySelector('[data-proc-call-requested]').textContent
      assert.match(note, /The decision waits until that run exists\./)
      assert.doesNotMatch(note, /Mark as done/)
    })
  })

  describe('the pause banner and the system-step note say it for a person', () => {
    it('does not point a person at the agent or a runner outside this HTML', () => {
      assert.doesNotMatch(stepper.SYSTEM_STEP_NOTE, /Runner|outside this HTML/)
    })
  })
})
