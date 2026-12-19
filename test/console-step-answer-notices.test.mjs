/* What the person sees on a step they answer in the Run sheet: a rejected Step Request does
   not vanish silently (N2), a human step that calls another procedure leads with Run of that
   procedure and keeps "Mark as done" second (N6), and a decision with labelled edges shows one
   button per label even when two labels lead to the same step (N8). Real stepper, real fold. */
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

## NN Step: Resolve
slug:: resolve
step_type:: decision
executor:: human
decision:: Credit or correct?
next:: [credit → @confirm, correction → @confirm]

## NN Step: Confirm
slug:: confirm
step_type:: task
executor:: human
call:: sub
next:: @check

## NN Step: Check
slug:: check
step_type:: task
executor:: human
`
const SUB = `${HEADER('Sub')}
# NN Step

## NN Step: Work
slug:: work
step_type:: task
executor:: agent
`

const graphOf = (text) => payloadCore.procedureGraph(payloadCore.parseKnowledge(text))

function runAt(id, step, extra = {}, { paused = false } = {}) {
  const g = graphOf(MAIN)
  const path = ['resolve', 'confirm', 'check']
  const events = [{ kind: 'started', actor: 'agent' }]
  for (const done of path.slice(0, path.indexOf(step))) {
    const next = path[path.indexOf(done) + 1]
    events.push(
      { kind: 'step_started', step: done, attempt: 1 },
      {
        kind: 'step_completed',
        step: done,
        next,
        ...(done === 'resolve' ? { outcome: 'credit' } : {}),
      },
    )
  }
  events.push({ kind: 'step_started', step, attempt: 1 })
  if (paused) events.push({ kind: 'interrupted' })
  const model = runModelOfEvents(events, { defRev: 'V_1-0-0', procedure: MAIN_FILE })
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
    state: payloadCore.foldRun(g, model, { defRev: 'V_1-0-0' }),
    ...extra,
  }
}

function payloadOf(run, extraRuns = []) {
  const mainElements = ['resolve', 'confirm', 'check'].map((slug) => ({
    id: `main@${slug}`,
    slug,
    name: slug,
    concept: 'Step',
    modelFile: MAIN_FILE,
    modelId: 'main',
    fields: {},
  }))
  return {
    schema: { concepts: [] },
    model: {
      meta: { modelId: 'main', domainId: 'main-1234' },
      elements: [
        ...mainElements,
        {
          id: 'sub@sub',
          slug: 'sub',
          name: 'Sub',
          concept: 'Procedure',
          modelFile: SUB_FILE,
          modelId: 'sub',
          fields: {},
        },
      ],
      matrices: [],
      procedureGraphs: [
        { file: MAIN_FILE, title: 'Main', graph: graphOf(MAIN), slots: [], runs: [run] },
        { file: SUB_FILE, title: 'Sub', graph: graphOf(SUB), slots: [], runs: extraRuns },
      ],
    },
  }
}

describe('the step panel of a Run sheet', () => {
  let dom
  let doc
  let container
  let stepper
  let drafts
  let opened

  const click = (el) => el.dispatchEvent(new doc.defaultView.Event('click'))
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
  const mountStep = (run, focusStep, payload = payloadOf(run)) => {
    const entry = payload.model.procedureGraphs[0]
    stepper.mountRunSheet({
      doc,
      container,
      payload,
      unitData: { id: `${run.id}@${run.id}`, slug: run.id, name: run.id, concept: 'Procedure Run' },
      viewData: { entry, run, focusStep },
      store: store(),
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

  describe('a rejected Step Request (N2)', () => {
    const rejected = (extra = {}) => ({
      'q-001': {
        action: 'complete',
        status: 'rejected',
        step: 'resolve',
        outcome: 'credit',
        reason: 'The step is not active in this run',
        ...extra,
      },
    })

    it('stays on the step it came from, with its reason, while the step is current again', () => {
      mountStep(runAt('r1', 'resolve', { requests: rejected() }), 'resolve')
      const notice = container.querySelector('[data-proc-rejected]')
      assert.ok(notice, 'a notice says the answer was not accepted')
      assert.match(notice.textContent, /not accepted/i)
      assert.match(notice.textContent, /The step is not active in this run/)
      assert.match(notice.textContent, /credit/)
    })

    it('says the same for a request the runner found out of date', () => {
      mountStep(
        runAt('r1', 'resolve', { requests: rejected({ status: 'stale', reason: 'seq moved' }) }),
        'resolve',
      )
      const notice = container.querySelector('[data-proc-rejected]')
      assert.ok(notice)
      assert.match(notice.textContent, /seq moved/)
    })

    const PAUSED_REASON = 'RUN_PAUSED: The run is paused; record resume first.'
    const STALE_REASON =
      'Step "resolve" moved to status "pending" before the complete request was consumed.'

    it("names the pause, not a later request's stale reason, as the cause", () => {
      mountStep(
        runAt('r1', 'resolve', {
          requests: {
            ...rejected({ reason: PAUSED_REASON }),
            'q-002': {
              action: 'complete',
              status: 'stale',
              step: 'resolve',
              outcome: 'credit',
              reason: STALE_REASON,
            },
          },
        }),
        'resolve',
      )
      const text = container.querySelector('[data-proc-rejected]').textContent
      assert.match(text, /run was paused/i)
      assert.doesNotMatch(text, /moved to status/)
      assert.doesNotMatch(text, /RUN_PAUSED/)
      assert.match(text, /Answer it again below\.$/)
    })

    it('never doubles the full stop when the runner reason already ends with one', () => {
      mountStep(
        runAt('r1', 'resolve', {
          requests: rejected({ status: 'stale', reason: STALE_REASON }),
        }),
        'resolve',
      )
      const text = container.querySelector('[data-proc-rejected]').textContent
      assert.doesNotMatch(text, /\.\./)
      assert.match(text, /consumed\. Answer it again below\.$/)
    })

    it('shows why a paused run is paused, from the request it refused', () => {
      mountStep(
        runAt('r1', 'resolve', { requests: rejected({ reason: PAUSED_REASON }) }, { paused: true }),
        'resolve',
      )
      const alert = [...container.querySelectorAll('.ptv-alert')].find((a) =>
        /paused/i.test(a.textContent),
      )
      assert.ok(alert, container.textContent)
      assert.match(alert.textContent, /^Run is paused\./)
      assert.match(alert.textContent, /q-001 was refused while the run was paused/)
      assert.doesNotMatch(alert.textContent, /record resume first/)
    })

    it('says it for a person: who paused it, when, and no parentheses or runner jargon', () => {
      const reason =
        'RUN_PAUSED: The run is paused (paused by agent at 2026-12-19T04:28:23.195Z; no pause reason is recorded): record resume first.'
      mountStep(
        runAt('r1', 'resolve', { requests: rejected({ reason }) }, { paused: true }),
        'resolve',
      )
      const alert = [...container.querySelectorAll('.ptv-alert')].find((a) =>
        /paused/i.test(a.textContent),
      )
      assert.equal(
        alert.textContent,
        'Run is paused by agent since 19 Dec 2026, 04:28 UTC. ' +
          'Request q-001 was refused while the run was paused. No pause reason was recorded.',
      )
      assert.doesNotMatch(alert.textContent, /[()]|T04:|record resume|RUN_PAUSED/)
    })

    it('says only that the run is paused when nothing recorded why', () => {
      mountStep(runAt('r1', 'resolve', {}, { paused: true }), 'resolve')
      const alert = [...container.querySelectorAll('.ptv-alert')].find((a) =>
        /paused/i.test(a.textContent),
      )
      assert.equal(alert.textContent, 'Run is paused.')
    })

    it('is not shown on a step the rejected request was not made on', () => {
      mountStep(runAt('r1', 'confirm', { requests: rejected() }), 'confirm')
      assert.equal(container.querySelector('[data-proc-rejected]'), null)
    })

    it('goes away once a newer request on the step is on its way', () => {
      mountStep(
        runAt('r1', 'resolve', {
          requests: {
            ...rejected(),
            'q-002': { action: 'complete', status: 'pending', step: 'resolve', outcome: 'credit' },
          },
        }),
        'resolve',
      )
      assert.equal(container.querySelector('[data-proc-rejected]'), null)
    })

    it('does not show an accepted request as rejected', () => {
      mountStep(
        runAt('r1', 'resolve', { requests: rejected({ status: 'done', reason: undefined }) }),
        'resolve',
      )
      assert.equal(container.querySelector('[data-proc-rejected]'), null)
    })
  })

  describe('a human step that calls a procedure (N6)', () => {
    it('leads with Run of the called procedure and keeps Mark as done second', () => {
      mountStep(runAt('r1', 'confirm'), 'confirm')
      const buttons = [...container.querySelectorAll('.proc-branches button')]
      assert.equal(buttons.length, 2, buttons.map((b) => b.textContent).join(' | '))
      assert.match(buttons[0].textContent, /^Run Sub$/)
      assert.ok(buttons[0].hasAttribute('data-proc-call-run'))
      assert.equal(buttons[1].textContent, 'Mark as done')
      assert.ok(buttons[1].classList.contains('proc-action-secondary'))
      assert.ok(!buttons[0].classList.contains('proc-action-secondary'))
    })

    it('asks for the called run with the calling run and step as its caller', () => {
      mountStep(runAt('r1', 'confirm'), 'confirm')
      click(container.querySelector('[data-proc-call-run]'))
      const start = drafts.find((d) => d.kind === 'run_start')
      assert.ok(start, 'a run_start was proposed')
      assert.equal(start.procedure, SUB_FILE)
      assert.equal(start.caller, 'r1@confirm')
    })

    it('leads with Mark as done again once the step has called a run', () => {
      const called = runAt('child-1', 'work', { caller: 'r1@confirm' })
      mountStep(runAt('r1', 'confirm'), 'confirm', payloadOf(runAt('r1', 'confirm'), [called]))
      assert.equal(container.querySelector('[data-proc-call-run]'), null)
      assert.equal(container.querySelector('.proc-branches button').textContent, 'Mark as done')
    })

    it('says the run was requested and waits for the copy, while the request is a draft (NEW-2)', () => {
      mountStep(runAt('r1', 'confirm'), 'confirm')
      click(container.querySelector('[data-proc-call-run]'))
      const note = container.querySelector('[data-proc-call-requested]')
      assert.ok(note, container.textContent)
      assert.match(note.textContent, /Run requested/)
      assert.match(note.textContent, /Sub/)
      assert.match(note.textContent, /Press Copy in the top bar to send it/)
      assert.equal(container.querySelector('[data-proc-call-run]'), null)
      const done = container.querySelector('.proc-branches button[data-proc-action="complete"]')
      assert.ok(done.classList.contains('proc-action-secondary'))
      assert.match(done.title, /requested run/i)
      assert.match(note.textContent, /Mark as done waits/)
    })

    it('shows the link to the new run once the agent imported it, and no request note', () => {
      const called = runAt('child-1', 'work', { caller: 'r1@confirm' })
      mountStep(runAt('r1', 'confirm'), 'confirm', payloadOf(runAt('r1', 'confirm'), [called]))
      assert.equal(container.querySelector('[data-proc-call-requested]'), null)
      assert.ok(container.querySelector('[data-called-runs] [data-run-link="child-1"]'))
    })

    it('leaves a human step that calls nothing with Mark as done alone', () => {
      mountStep(runAt('r1', 'check'), 'check')
      assert.equal(container.querySelector('[data-proc-call-run]'), null)
      assert.equal(container.querySelector('.proc-branches button').textContent, 'Mark as done')
    })
  })

  describe('the pause the runner stored (round 7, item 11)', () => {
    const banner = () =>
      [...container.querySelectorAll('.ptv-alert')].find((a) => /paused/i.test(a.textContent))
    const rejected = (reason) => ({
      'q-001': {
        action: 'complete',
        status: 'rejected',
        step: 'resolve',
        outcome: 'credit',
        reason,
      },
    })
    const pausedRun = (pause, extra = {}) => {
      const run = runAt('r1', 'resolve', extra, { paused: true })
      run.state = { ...run.state, pause }
      return run
    }

    it('always says who paused it and when, and the reason they gave', () => {
      mountStep(
        pausedRun({
          by: 'agent',
          at: '2026-12-19T04:28:23.195Z',
          reason: 'Waiting for the supplier.',
        }),
        'resolve',
      )
      assert.equal(
        banner().textContent,
        'Paused by agent on 19 Dec 2026, 04:28 UTC. Reason: Waiting for the supplier.',
      )
    })

    it('says nothing about a reason when none was given, and shows no refused request without one', () => {
      mountStep(pausedRun({ by: 'lucas', at: '2026-12-19T04:28:23.195Z' }), 'resolve')
      assert.equal(banner().textContent, 'Paused by lucas on 19 Dec 2026, 04:28 UTC.')
      assert.doesNotMatch(banner().textContent, /reason|[()]|resume/i)
    })

    it('adds the refused request after the pause, in plain words', () => {
      mountStep(
        pausedRun(
          { by: 'agent', at: '2026-12-19T04:28:23.195Z' },
          { requests: rejected('RUN_PAUSED: The run is paused; record resume first.') },
        ),
        'resolve',
      )
      assert.equal(
        banner().textContent,
        'Paused by agent on 19 Dec 2026, 04:28 UTC. Request q-001 was refused while the run was paused.',
      )
    })
  })

  describe('a procedure is named the same everywhere (round 7, item 14)', () => {
    it('shows the procedure name, not the title of the document it sits in', () => {
      const run = runAt('local-mkx1-abc', 'resolve')
      const payload = payloadOf(run)
      payload.model.elements.push({
        id: 'main@main',
        slug: 'main',
        name: 'Process Supplier Invoice',
        concept: 'Procedure',
        modelFile: MAIN_FILE,
        modelId: 'main',
        fields: {},
      })
      payload.model.procedureGraphs[0].title = 'Administrative Scenario'
      mountStep(run, 'resolve', payload)
      const link = container.querySelector('[data-exec-open-definition]')
      assert.equal(link.textContent, 'Process Supplier Invoice')
      assert.doesNotMatch(container.textContent, /Administrative Scenario/)
      assert.match(
        container.querySelector('[data-proc-scope-chip="run"]').textContent,
        /local-mkx1-abc/,
      )
    })

    it('falls back to the document title when the procedure has no element', () => {
      mountStep(runAt('r1', 'resolve'), 'resolve')
      assert.equal(container.querySelector('[data-exec-open-definition]').textContent, 'Main')
    })

    it('shows when the run started when its id carries a stamp', () => {
      mountStep(runAt('inv-20261204T0930', 'resolve'), 'resolve')
      assert.match(
        container.querySelector('.ptv-sheet-meta').textContent,
        /^started 2026-12-04 09:30/,
      )
    })
  })

  describe('a decision with labelled edges (N8)', () => {
    it('shows one button per label, even when two labels lead to the same step', () => {
      mountStep(runAt('r1', 'resolve'), 'resolve')
      const buttons = [...container.querySelectorAll('.proc-branches button[data-proc-outcome]')]
      assert.deepEqual(
        buttons.map((b) => b.getAttribute('data-proc-outcome')),
        ['credit', 'correction'],
      )
      assert.equal(
        container.querySelector('[data-proc-action="complete"]:not([data-proc-outcome])'),
        null,
      )
    })

    it('records the label that was chosen', () => {
      mountStep(runAt('r1', 'resolve'), 'resolve')
      click(container.querySelector('[data-proc-outcome="correction"]'))
      const request = drafts.find((d) => d.concept === 'Step Request')
      assert.equal(JSON.parse(request.proposed).requested_outcome, 'correction')
    })
  })
})
