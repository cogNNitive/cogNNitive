/* The console as a person runs it from an emailed file (procedure-runner-ux S6, S9): slot
   values instead of `{slot}` placeholders, the run's seq on every request, one button per
   branch, the run projected through the real fold once answered, a run requested from a slot
   form, and the "Your turn" inbox first. Drives the real stepper over the real nn-core fold. */
import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mountRunSheet } from './helpers/mount-run-sheet.mjs'
import { runModelOfEvents } from './helpers/run-model-of-events.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const consoleDir = join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console')
const stepperPath = join(consoleDir, 'render-procedure-stepper.js')
const corePath = join(consoleDir, 'nn-procedure-core.js')
const require = createRequire(import.meta.url)
const runtime = require(join(consoleDir, 'nn-runtime.js'))
const payloadCore = require(join(consoleDir, 'console-payload.generated.cjs'))

const FILE = 'procedures/ingest_procedures_NN.md'
const INGEST = `---
level: 3
parent_spec:
  name: "procedures_V_0-7-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Ingest"
slots:
  - { name: batch, kind: value, required: true }
  - { name: language, kind: value, required: false, default: "es" }
---

# NN Procedure

## NN Procedure: Ingest
slug:: ingest

# NN Step

## NN Step: Transcribe
slug:: transcribe
step_type:: task
executor:: engine
command:: node transcribe.js staging/{batch}.wav
output:: @raw-transcript
next:: @review

## NN Step: Review
slug:: review
step_type:: decision
executor:: human
decision:: Is batch {batch} good enough?
input:: @raw-transcript
next:: [approve → @normalize, reject → @discard]

## NN Step: Normalize
slug:: normalize
step_type:: task
executor:: agent

## NN Step: Discard
slug:: discard
step_type:: task
executor:: agent

# NN Artifact

## NN Artifact: Raw Transcript
slug:: raw-transcript
verify:: file:staging/{batch}-transcript.md
`

const REV = 'a'.repeat(64)
const STARTED = [{ kind: 'started', actor: 'engine' }]
const AT_TRANSCRIBE = [...STARTED, { kind: 'step_started', step: 'transcribe', attempt: 1 }]
const DONE_TRANSCRIBE = [
  ...AT_TRANSCRIBE,
  { kind: 'step_completed', step: 'transcribe', next: 'review' },
  {
    kind: 'artifact_validated',
    field: 'raw-transcript',
    value: 'staging/b1-transcript.md',
    rev: REV,
    step: 'transcribe',
  },
]
const AT_REVIEW = [...DONE_TRANSCRIBE, { kind: 'step_started', step: 'review', attempt: 1 }]
const WAITING_REVIEW = [...AT_REVIEW, { kind: 'step_waiting', step: 'review', value: 'a person' }]
/** A run a person decided in: approved at the review, normalized, and finished by the agent. */
const COMPLETED_BY_A_PERSON = [
  ...AT_REVIEW,
  { kind: 'step_completed', step: 'review', outcome: 'approve', next: 'normalize' },
  { kind: 'step_started', step: 'normalize', attempt: 1 },
  { kind: 'step_completed', step: 'normalize' },
]

const graph = () => payloadCore.procedureGraph(payloadCore.parseKnowledge(INGEST))

/** A human task that writes a required deliverable and an optional one (private run outputs). */
const DELIVER = `---
level: 3
parent_spec:
  name: "procedures_V_0-7-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Document"
---

# NN Procedure

## NN Procedure: Document
slug:: document

# NN Step

## NN Step: Write SOP
slug:: write-sop
step_type:: task
executor:: human
output:: [@sop, @notes]
next:: @publish

## NN Step: Publish
slug:: publish
step_type:: task
executor:: agent

# NN Artifact

## NN Artifact: Standard Operating Procedure
slug:: sop
verify:: file:docs/sop.md

## NN Artifact: Notes
slug:: notes
required:: false
verify:: file:docs/notes.md
`
const deliverGraph = () => payloadCore.procedureGraph(payloadCore.parseKnowledge(DELIVER))
const AT_WRITE = [...STARTED, { kind: 'step_started', step: 'write-sop', attempt: 1 }]

function runOf(id, events, opts = {}) {
  const g = opts.graph ?? graph()
  const defRev = 'V_1-0-0'
  const model = runModelOfEvents(events, { defRev, procedure: FILE, state: opts.state })
  model.params = opts.params ?? { batch: 'b1', language: 'es' }
  model.seq = opts.seq ?? 7
  if (opts.claimedAt)
    model.steps.transcribe = { ...model.steps.transcribe, claimedAt: opts.claimedAt }
  return {
    id,
    file: `runs/${id}/${id}_runs_NN.md`,
    closed: !!opts.closed,
    defRev,
    params: model.params,
    seq: model.seq,
    requests: opts.requests ?? {},
    model,
    embeds: opts.embeds ?? {},
    state: payloadCore.foldRun(g, model, { defRev }),
    ...(opts.handoff ? { handoff: opts.handoff } : {}),
  }
}

function payload(runs, g = graph()) {
  return {
    schema: { concepts: [] },
    model: {
      meta: { modelId: 'intake', domainId: 'intake-1234' },
      elements: [],
      matrices: [],
      procedureGraphs: [
        {
          file: FILE,
          title: 'Ingest',
          graph: g,
          slots: [
            { name: 'batch', kind: 'value', required: true },
            { name: 'language', kind: 'value', required: false, default: 'es' },
          ],
          runs,
        },
      ],
    },
  }
}

/** The console's store facade, as nn-runtime hands it to an editable view. */
function storeSpy() {
  const drafts = []
  let n = 0
  return {
    drafts,
    ctx: {
      store: {
        drafts: () => drafts.slice(),
        propose: (p) => {
          const d = { ...p, id: 'd' + ++n }
          drafts.push(d)
          return d
        },
        remove: (id) => {
          const i = drafts.findIndex((d) => d.id === id)
          if (i !== -1) drafts.splice(i, 1)
        },
      },
    },
  }
}

describe('procedure runner UX (standalone console)', () => {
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

  const click = (el) => el.dispatchEvent(new doc.defaultView.Event('click'))
  const mountOnRun = (c, data, ctx) => mountRunSheet(stepper, c, data, ctx)
  const row = (slug) => container.querySelector(`.ptv-row[data-step="${slug}"]`)
  const panelStep = () =>
    container.querySelector('[data-step-panel]').getAttribute('data-step-panel')
  const text = () => container.textContent

  it('opens the first human task of a locally prepared run and keeps its answer with the start', () => {
    const spy = storeSpy()
    const data = payload([], deliverGraph())
    const entry = data.model.procedureGraphs[0]
    entry.slots = []
    delete entry.graph.steps['write-sop'].stepType
    const mount = () =>
      stepper.mountProcedureSheet({
        doc,
        container,
        payload: data,
        unitData: { name: 'Document', modelFile: FILE },
        viewData: { entry },
        ...spy.ctx,
      })
    mount()
    click(container.querySelector('[data-ptv-run]'))
    assert.match(text(), /prepared locally/i)
    const start = spy.drafts.find((d) => d.kind === 'run_start')
    assert.ok(start.run)
    assert.ok(container.querySelector('[data-proc-output="sop"]'), text())
    const editor = container.querySelector('[data-proc-output="sop"]')
    editor.value = 'First draft'
    editor.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    click(container.querySelector('[data-proc-action="complete"]'))
    assert.equal(spy.drafts.filter((d) => d.concept === 'Step Request').length, 2)
    assert.equal(spy.drafts[1].knowledge_id, start.run)
    mount()
    assert.match(text(), /prepared locally/i)
    assert.match(text(), /Publish/)
  })

  describe('a locally prepared run opened inside its procedure (procedure UX)', () => {
    const prepare = () => {
      const spy = storeSpy()
      const data = payload([])
      const entry = data.model.procedureGraphs[0]
      entry.slots = []
      entry.graph.slots = []
      const sections = []
      const mount = () =>
        stepper.mountProcedureSheet({
          doc,
          container,
          payload: data,
          unitData: { name: 'Ingest', modelFile: FILE },
          viewData: { entry },
          addSection: (s) => sections.push(s),
          ...spy.ctx,
        })
      mount()
      return { spy, sections, mount }
    }

    it('says once that the agent has the first task, without a second note or a self link', () => {
      const { mount } = prepare()
      click(container.querySelector('[data-ptv-run]'))
      assert.equal(container.querySelectorAll('.ptv-notice').length, 1)
      assert.match(container.querySelector('.ptv-notice').textContent, /prepared locally/i)
      assert.match(container.querySelector('.ptv-notice').textContent, /Copy/)
      assert.equal(
        container.querySelector('.ptv-system-note'),
        null,
        'no second "nothing to do" note',
      )
      assert.ok(container.querySelector('[data-proc-agent-hint]'), 'the resume instruction stays')
      assert.equal(
        container.querySelector('[data-exec-open-definition]'),
        null,
        'it is already the procedure',
      )
      assert.doesNotMatch(
        [...container.querySelectorAll('h3')].map((h) => h.textContent).join('|'),
        /Procedure Run/,
      )
      mount()
    })

    it('counts the open local run in the Runs tab', () => {
      const { sections, mount } = prepare()
      assert.equal(sections.find((s) => s.id === 'runs').title, 'Runs (0)')
      click(container.querySelector('[data-ptv-run]'))
      sections.length = 0
      mount()
      assert.equal(sections.find((s) => s.id === 'runs').title, 'Runs (1)')
    })
  })

  it('resolves {slot} placeholders from the run params in the question', () => {
    mountOnRun(container, payload([runOf('r1', WAITING_REVIEW)]), storeSpy().ctx)
    assert.match(container.querySelector('.proc-actions-title').textContent, /batch b1 good/)
    assert.doesNotMatch(text(), /\{batch\}/, 'no raw placeholder anywhere')
  })

  it('fillSlots marks a slot with no value instead of printing raw braces', () => {
    assert.equal(stepper.fillSlots('a {x} b {y}', { x: '1' }), 'a 1 b ‹y›')
  })

  it('pins every request to the seq of the run the person saw', () => {
    const spy = storeSpy()
    mountOnRun(container, payload([runOf('r1', WAITING_REVIEW, { seq: 7 })]), spy.ctx)
    click(container.querySelector('[data-proc-outcome="approve"]'))
    assert.equal(JSON.parse(spy.drafts[0].proposed).base_seq, 7)
  })

  it('answers with one button per branch, with an optional note as the reason', () => {
    const spy = storeSpy()
    mountOnRun(container, payload([runOf('r1', WAITING_REVIEW)]), spy.ctx)
    const labels = [...container.querySelectorAll('.exec-step-card [data-proc-outcome]')].map(
      (b) => b.textContent,
    )
    assert.deepEqual(labels, ['Approve', 'Reject'])
    container.querySelector('[data-proc-reason]').value = 'clean audio'
    click(container.querySelector('[data-proc-outcome="reject"]'))
    assert.equal(spy.drafts.length, 1)
    const fields = JSON.parse(spy.drafts[0].proposed)
    assert.equal(spy.drafts[0].concept, 'Step Request')
    assert.equal(fields.action, 'complete')
    assert.equal(fields.step, 'review')
    assert.equal(fields.requested_outcome, 'reject')
    assert.equal(fields.requested_value, 'clean audio')
  })

  it('projects the run through the fold once answered, and undoes it until sent', () => {
    const spy = storeSpy()
    mountOnRun(container, payload([runOf('r1', WAITING_REVIEW)]), spy.ctx)
    click(container.querySelector('[data-proc-outcome="approve"]'))

    assert.equal(row('normalize').getAttribute('data-status'), 'current', 'the run advanced')
    assert.ok(container.querySelector('[data-proc-projected]'), 'the sheet says it is projected')
    assert.equal(panelStep(), 'normalize')
    assert.match(
      container.querySelector('.ptv-system-note').textContent,
      /Press Copy in the top bar to send your requests/,
    )

    click(row('review'))
    assert.match(container.querySelector('[data-proc-waiting]').textContent, /Decision 'approve'/)
    click(container.querySelector('[data-proc-undo]'))
    assert.equal(spy.drafts.length, 0, 'the answer is gone')
    assert.equal(row('review').getAttribute('data-status'), 'waiting', 'back to the export')
    assert.ok(container.querySelector('[data-proc-outcome="approve"]'), 'and can be answered again')
  })

  it('exports the typed presentation of a slot and keeps legacy slots as they were', async () => {
    const { slotDeclarationsOf } = await import('../scripts/export-console.mjs')
    const output = { directory: 'procedures', suffix: '_procedures_NN.md' }
    assert.deepEqual(
      slotDeclarationsOf({
        slots: [
          'plain',
          { name: 'legacy', default: 3 },
          {
            name: 'count',
            type: 'number',
            label: 'How many',
            default: 3,
            options: ['x', 4],
            source: 'markdown-files',
            output: { ...output, extra: 1 },
          },
          { name: 'bad', source: 'elsewhere', output: { directory: 1, suffix: '' } },
        ],
      }),
      [
        { name: 'plain', kind: 'value', required: true },
        { name: 'legacy', kind: 'value', required: true, default: '3' },
        {
          name: 'count',
          kind: 'value',
          required: true,
          default: 3,
          type: 'number',
          label: 'How many',
          options: ['x'],
          source: 'markdown-files',
          output,
        },
        { name: 'bad', kind: 'value', required: true },
      ],
    )
  })

  it('exports the Document SOP start values as typed fields', async () => {
    const { slotDeclarationsOf } = await import('../scripts/export-console.mjs')
    const sop = readFileSync(
      join(consoleDir, '..', 'procedures', 'procedures', 'document_sop_procedures_NN.md'),
      'utf8',
    )
    const slots = slotDeclarationsOf(payloadCore.parseKnowledge(sop).frontmatter)
    assert.deepEqual(
      slots.map((s) => [s.name, s.type, s.source, s.output?.directory]),
      [
        ['intake', 'select', 'markdown-files', undefined],
        ['sop', 'string', undefined, 'procedures'],
      ],
    )
  })

  it('answers a not yet started human decision in one response: start, then the outcome', () => {
    const spy = storeSpy()
    mountOnRun(container, payload([runOf('r1', DONE_TRANSCRIBE)]), spy.ctx)
    assert.equal(container.querySelector('[data-proc-action="start"]'), null)
    const approve = container.querySelector('[data-proc-outcome="approve"]')
    assert.ok(approve, 'the outcomes are offered without a separate start submission')
    assert.ok(container.querySelector('[data-proc-outcome="reject"]'))
    click(approve)
    const sent = spy.drafts.map((d) => JSON.parse(d.proposed))
    assert.deepEqual(
      sent.map((f) => [f.action, f.step, f.base_seq]),
      [
        ['start', 'review', 7],
        ['complete', 'review', 7],
      ],
    )
    assert.equal(sent[0].requested_outcome, undefined)
    assert.equal(sent[1].requested_outcome, 'approve')
    assert.ok(container.querySelector('[data-proc-projected]'))
  })

  it('marks a not yet started linear human task done with start and complete', () => {
    const run = runOf('r1', [
      ...AT_REVIEW,
      { kind: 'step_completed', step: 'review', outcome: 'approve', next: 'normalize' },
    ])
    const data = payload([run])
    data.model.procedureGraphs[0].graph.steps.normalize.executor = 'human'
    const spy = storeSpy()
    mountOnRun(container, data, spy.ctx)
    const done = container.querySelector('[data-proc-action="complete"]')
    assert.equal(done?.textContent, 'Mark as done')
    click(done)
    assert.deepEqual(
      spy.drafts.map((d) => JSON.parse(d.proposed).action),
      ['start', 'complete'],
    )
  })

  it('leaves no start draft behind when the answer itself is refused', () => {
    const spy = storeSpy()
    const propose = spy.ctx.store.propose
    spy.ctx.store.propose = (p) => {
      if (JSON.parse(p.proposed).action === 'complete') throw new Error('read-only export')
      return propose(p)
    }
    mountOnRun(container, payload([runOf('r1', DONE_TRANSCRIBE)]), spy.ctx)
    click(container.querySelector('[data-proc-outcome="approve"]'))
    assert.deepEqual(spy.drafts, [])
    assert.match(text(), /read-only export/)
  })

  it('discards pending changes only after confirmation from the handoff dialog', () => {
    let drafts = [{ id: 'one' }]
    doc.__nnConsoleState = {
      store: {
        drafts: () => drafts,
        clearDrafts: () => {
          drafts = []
        },
      },
      refreshUi() {},
    }
    dom.window.confirm = () => false
    let dialog = stepper.openSendHandoff(doc, dom.window)
    click(dialog.querySelector('[data-proc-send-discard]'))
    assert.equal(drafts.length, 1)
    dom.window.confirm = () => true
    click(dialog.querySelector('[data-proc-send-discard]'))
    assert.equal(drafts.length, 0)
    assert.equal(doc.querySelector('[data-proc-send-handoff]'), null)
  })

  it('says the system runs the step the export itself is at, with no send note', () => {
    mountOnRun(container, payload([runOf('r1', AT_TRANSCRIBE)]), storeSpy().ctx)
    const note = container.querySelector('.ptv-system-note')
    assert.match(note.textContent, new RegExp(stepper.SYSTEM_STEP_NOTE.replace(/\./g, '\\.')))
    assert.match(note.textContent, /You have nothing to send/)
  })

  it('requests a new run of the procedure document, asking only for what has no default', () => {
    const spy = storeSpy()
    const data = payload([])
    const entry = data.model.procedureGraphs[0]
    stepper.mountProcedureSheet({
      doc,
      container,
      payload: data,
      unitData: { name: 'Ingest', modelFile: FILE },
      viewData: { entry },
      ...spy.ctx,
    })
    click(container.querySelector('[data-ptv-run]'))
    const dialog = doc.querySelector('[data-proc-sheet-start]')
    assert.deepEqual(
      [...dialog.querySelectorAll('input')].map((i) => i.name),
      ['batch'],
    )
    click(dialog.querySelector('.proc-start-submit'))
    assert.equal(spy.drafts.length, 0, 'a required slot left empty refuses the request')
    assert.match(
      dialog.querySelector('[role="alert"]').textContent,
      /Fill in all required start values/,
      'the refusal is said in the dialog',
    )
    dialog.querySelector('input[name="batch"]').value = 'b2'
    click(dialog.querySelector('.proc-start-submit'))
    const start = spy.drafts.find((d) => d.kind === 'run_start')
    // `procedure_start` resolves a domain-relative document path or a procedure id, never the
    // bare file stem.
    assert.equal(start.procedure, FILE)
    assert.deepEqual(start.params, { batch: 'b2', language: 'es' })
  })

  it('an engine step says the system runs it, with the agent instruction collapsed', () => {
    mountOnRun(container, payload([runOf('r-c', AT_TRANSCRIBE)]), storeSpy().ctx)
    assert.equal(panelStep(), 'transcribe')
    const card = container.querySelector('[data-proc-step-response="transcribe"]')
    assert.match(card.textContent, new RegExp(stepper.SYSTEM_STEP_NOTE.replace(/\./g, '\\.')))
    const hint = card.querySelector('details[data-proc-agent-hint]')
    assert.ok(hint, 'the instruction is there for the owner')
    assert.equal(hint.hasAttribute('open'), false, 'collapsed')
    assert.match(hint.textContent, /procedure_record \{"run":"r-c"/)
    assert.equal(card.querySelector('[data-proc-action]'), null, 'nothing to click for a person')
    assert.match(hint.querySelector('summary').textContent, /only to resume this step/i)
    assert.doesNotMatch(hint.querySelector('summary').textContent, /^Copy/)
  })

  it('offers the final handoff of a completed run: two choices, one draft, undone until sent', () => {
    const spy = storeSpy()
    mountOnRun(
      container,
      payload([runOf('r-z', COMPLETED_BY_A_PERSON, { state: 'completed', closed: true })]),
      spy.ctx,
    )
    const card = container.querySelector('[data-proc-handoff]')
    assert.ok(card, 'a completed run asks what to do with its result')
    const labels = [...card.querySelectorAll('[data-proc-handoff-choice]')].map(
      (b) => b.textContent,
    )
    assert.deepEqual(labels, ['Send to the administrator', 'Register with the agent'])
    assert.deepEqual(spy.drafts, [], 'looking at the choices writes nothing')

    click(card.querySelector('[data-proc-handoff-choice="administrator"]'))
    assert.equal(spy.drafts.length, 1)
    assert.equal(spy.drafts[0].kind, 'run_handoff')
    assert.equal(spy.drafts[0].run, 'r-z')
    assert.equal(spy.drafts[0].choice, 'administrator')
    const chosen = container.querySelector('[data-proc-handoff]')
    assert.equal(chosen.querySelector('[data-proc-handoff-choice]'), null, 'one choice per run')
    assert.match(chosen.textContent, /Your choice: administrator \(not sent yet\)/)
    click(chosen.querySelector('[data-proc-send-open]'))
    assert.ok(doc.querySelector('dialog[data-proc-send-handoff]'), 'the Send dialog opens')
    click(doc.querySelector('[data-proc-send-close]'))

    click(container.querySelector('[data-proc-handoff] .proc-undo'))
    assert.equal(spy.drafts.length, 0, 'the choice is gone')
    click(container.querySelector('[data-proc-handoff-choice="agent"]'))
    assert.equal(spy.drafts[0].choice, 'agent')
  })

  it('counts a completed run a person decided in as their turn until they choose its handoff', () => {
    const spy = storeSpy()
    const data = payload([
      runOf('r-sys', DONE_TRANSCRIBE, { state: 'completed', closed: true }),
      runOf('r-done', COMPLETED_BY_A_PERSON, { state: 'completed', closed: true }),
    ])
    const waiting = () =>
      stepper.inboxOf(data.model.procedureGraphs, spy.drafts.slice()).map((i) => i.run.id)
    // A run only the system walked asks nobody; the one a person decided in is their turn.
    assert.deepEqual(waiting(), ['r-done'])
    mountRunSheet(stepper, container, data, spy.ctx, 'r-done')
    click(container.querySelector('[data-proc-handoff-choice="agent"]'))
    assert.deepEqual(waiting(), [], 'a chosen handoff is no longer waiting on the person')
  })

  it('shows a recorded handoff as done: no choice is offered again, and nothing waits', () => {
    const spy = storeSpy()
    const data = payload([
      runOf('r-done', COMPLETED_BY_A_PERSON, {
        state: 'completed',
        closed: true,
        handoff: { run: 'r-done', choice: 'agent', by: 'ana', at: '2026-11-25T10:00:00.000Z' },
      }),
    ])
    assert.deepEqual(stepper.inboxOf(data.model.procedureGraphs, []), [])
    mountOnRun(container, data, spy.ctx)
    const card = container.querySelector('[data-proc-handoff]')
    assert.ok(card, 'the run still says what became of its result')
    assert.equal(card.querySelector('[data-proc-handoff-choice]'), null)
    assert.match(card.textContent, /Handed off: agent \(by ana\)/)
    assert.deepEqual(spy.drafts, [])
  })

  it('offers no handoff before the run completes, or when it failed', () => {
    for (const [events, state] of [
      [WAITING_REVIEW, undefined],
      [DONE_TRANSCRIBE, 'failed'],
      [DONE_TRANSCRIBE, 'cancelled'],
    ]) {
      container.innerHTML = ''
      mountOnRun(
        container,
        payload([runOf('r-x', events, { state, closed: !!state })]),
        storeSpy().ctx,
      )
      assert.equal(container.querySelector('[data-proc-handoff]'), null, String(state))
    }
  })

  it('shows the embedded input the person reviews, without folder access', () => {
    mountOnRun(
      container,
      payload([
        runOf('r1', WAITING_REVIEW, {
          embeds: {
            'raw-transcript': {
              path: 'staging/b1-transcript.md',
              kind: 'text',
              bytes: 20,
              text: '## a.wav\nhello world',
            },
          },
        }),
      ]),
      storeSpy().ctx,
    )
    const embed = container.querySelector('[data-proc-embed="raw-transcript"]')
    assert.ok(embed, 'the input is beside the answer')
    assert.match(embed.textContent, /hello world/)
  })

  describe('private run outputs: the person writes the deliverable of their step', () => {
    const deliver = (events, opts = {}) => {
      const g = deliverGraph()
      return payload([runOf('r1', events, { ...opts, graph: g })], g)
    }
    const editorOf = (slug) => container.querySelector(`[data-proc-output="${slug}"]`)
    const typeInto = (el, value) => {
      el.value = value
      el.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }))
    }
    const doneButton = () => container.querySelector('[data-proc-action="complete"]')
    const hint = () => container.querySelector('[data-proc-output-hint]')

    it('offers an editor for each declared output the step has not validated yet', () => {
      mountOnRun(container, deliver(AT_WRITE), storeSpy().ctx)
      assert.ok(editorOf('sop'), 'the required deliverable')
      assert.ok(editorOf('notes'), 'the optional one')
      assert.match(container.querySelector('.exec-step-card').textContent, /Your deliverable/)
      assert.ok(container.querySelector('input[type="file"][data-proc-output-file="sop"]'))
      assert.ok(container.querySelector('[data-proc-output-name="sop"]'))

      const validated = [
        ...AT_WRITE,
        {
          kind: 'artifact_validated',
          field: 'sop',
          value: 'runs/r1/outputs/sop/sop.md',
          rev: REV,
          step: 'write-sop',
        },
      ]
      mountOnRun(container, deliver(validated), storeSpy().ctx)
      assert.equal(editorOf('sop'), null, 'this step already validated it')
      assert.ok(editorOf('notes'))
    })

    it('keeps "Mark as done" disabled until the required deliverable is written, naming it', () => {
      const spy = storeSpy()
      mountOnRun(container, deliver(AT_WRITE), spy.ctx)
      assert.equal(doneButton().disabled, true)
      assert.match(hint().textContent, /Standard Operating Procedure/)
      assert.doesNotMatch(hint().textContent, /Notes/, 'an optional output never blocks')
      click(doneButton())
      assert.deepEqual(spy.drafts, [], 'a disabled button proposes nothing')

      typeInto(editorOf('sop'), '# SOP\nStep one.')
      assert.equal(doneButton().disabled, false)
      assert.equal(hint().textContent, '')
    })

    it('carries the deliverables on the complete request, leaving out an empty optional one', () => {
      const spy = storeSpy()
      mountOnRun(container, deliver(AT_WRITE), spy.ctx)
      typeInto(editorOf('sop'), '# SOP\nStep one.')
      typeInto(container.querySelector('[data-proc-output-name="sop"]'), 'sop-v1.md')
      click(doneButton())
      assert.equal(spy.drafts.length, 1)
      const fields = JSON.parse(spy.drafts[0].proposed)
      assert.equal(fields.action, 'complete')
      assert.equal(fields.step, 'write-sop')
      assert.equal(
        fields.requested_outputs,
        JSON.stringify({ sop: { name: 'sop-v1.md', text: '# SOP\nStep one.' } }),
      )

      // The card follows the projected run; the answered step shows the undo.
      click(row('write-sop'))
      click(container.querySelector('[data-proc-undo]'))
      assert.equal(spy.drafts.length, 0, 'undo removes the request and its deliverable')
      assert.equal(editorOf('sop').value, '# SOP\nStep one.', 'what was typed comes back')
      assert.equal(container.querySelector('[data-proc-output-name="sop"]').value, 'sop-v1.md')
      typeInto(editorOf('notes'), 'a note')
      typeInto(container.querySelector('[data-proc-output-name="sop"]'), '')
      click(doneButton())
      assert.equal(
        JSON.parse(spy.drafts[0].proposed).requested_outputs,
        JSON.stringify({ sop: { text: '# SOP\nStep one.' }, notes: { text: 'a note' } }),
      )
    })

    it('starts and completes a step not started yet, the deliverable on the completion only', () => {
      const spy = storeSpy()
      mountOnRun(container, deliver(STARTED), spy.ctx)
      typeInto(editorOf('sop'), 'body')
      click(doneButton())
      const sent = spy.drafts.map((d) => JSON.parse(d.proposed))
      assert.deepEqual(
        sent.map((f) => f.action),
        ['start', 'complete'],
      )
      assert.equal(sent[0].requested_outputs, undefined)
      assert.equal(sent[1].requested_outputs, JSON.stringify({ sop: { text: 'body' } }))
    })

    it('refuses a deliverable over 256 KiB and proposes nothing', () => {
      const spy = storeSpy()
      mountOnRun(container, deliver(AT_WRITE), spy.ctx)
      // 128 Ki + 1 two-byte characters: under 256 Ki characters, over 256 KiB of UTF-8.
      typeInto(editorOf('sop'), 'é'.repeat(128 * 1024 + 1))
      click(doneButton())
      assert.deepEqual(spy.drafts, [])
      assert.match(container.querySelector('.proc-action-error').textContent, /256 KiB/)
      assert.match(
        container.querySelector('.proc-action-error').textContent,
        /Standard Operating Procedure/,
      )
    })

    it('keeps what the person typed when the view renders again', () => {
      mountOnRun(container, deliver(AT_WRITE), storeSpy().ctx)
      typeInto(editorOf('sop'), 'draft text')
      typeInto(container.querySelector('[data-proc-output-name="sop"]'), 'mine.md')
      // Inspect another step, then come back: the card is rebuilt from scratch.
      click(row('publish'))
      assert.equal(editorOf('sop'), null)
      click(row('write-sop'))
      assert.equal(editorOf('sop').value, 'draft text')
      assert.equal(container.querySelector('[data-proc-output-name="sop"]').value, 'mine.md')
      assert.equal(doneButton().disabled, false)
    })

    it('loads a text file into the deliverable and its name', async () => {
      mountOnRun(container, deliver(AT_WRITE), storeSpy().ctx)
      const picker = container.querySelector('[data-proc-output-file="sop"]')
      const file = new dom.window.File(['# From disk'], 'sop-draft.md', { type: 'text/markdown' })
      Object.defineProperty(picker, 'files', { value: [file], configurable: true })
      picker.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }))
      const deadline = Date.now() + 2000
      while (editorOf('sop').value !== '# From disk' && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 5))
      }
      assert.equal(editorOf('sop').value, '# From disk')
      assert.equal(container.querySelector('[data-proc-output-name="sop"]').value, 'sop-draft.md')
      assert.equal(doneButton().disabled, false)
    })

    it('keeps the outcome buttons of a decision disabled until its required output is written', () => {
      const data = payload([runOf('r1', WAITING_REVIEW)])
      const g = data.model.procedureGraphs[0].graph
      g.steps.review.outputs = ['verdict']
      g.artifacts.verdict = {
        slug: 'verdict',
        name: 'Verdict',
        kind: 'file',
        required: true,
        producers: ['review'],
      }
      const spy = storeSpy()
      mountOnRun(container, data, spy.ctx)
      const approve = () => container.querySelector('[data-proc-outcome="approve"]')
      assert.equal(approve().disabled, true)
      assert.equal(container.querySelector('[data-proc-outcome="reject"]').disabled, true)
      assert.match(hint().textContent, /Verdict/)
      typeInto(editorOf('verdict'), 'looks fine')
      assert.equal(approve().disabled, false)
      click(approve())
      const fields = JSON.parse(spy.drafts[0].proposed)
      assert.equal(fields.requested_outcome, 'approve')
      assert.equal(fields.requested_outputs, JSON.stringify({ verdict: { text: 'looks fine' } }))
    })

    it('a step that declares no output answers as before, with no deliverable field', () => {
      const spy = storeSpy()
      mountOnRun(container, payload([runOf('r1', WAITING_REVIEW)]), spy.ctx)
      assert.equal(container.querySelector('[data-proc-output]'), null)
      assert.equal(container.querySelector('[data-proc-outcome="approve"]').disabled, false)
      click(container.querySelector('[data-proc-outcome="approve"]'))
      const fields = JSON.parse(spy.drafts[0].proposed)
      assert.deepEqual(Object.keys(fields).sort(), [
        'action',
        'base_seq',
        'requested_outcome',
        'status',
        'step',
      ])
    })
  })
})

describe('collectProcedureRuns carries what the standalone console needs', () => {
  const runDoc = (artifactValue, rev = REV) => `---
level: 3
parent_spec:
  name: "runs"
  url: "specs/bluepriNNts/runs/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "r1"
---

# NN Procedure Run
## NN Procedure Run: r1
slug:: r1
def_rev:: V_1-0-0
params:: "{\\"batch\\":\\"b1\\"}"
procedure:: ${FILE}
seq:: 9
status:: open

# NN Step Run
## NN Step Run: Transcribe
slug:: transcribe
status:: done
attempt:: 1
next:: review

## NN Step Run: Review
slug:: review
status:: waiting
attempt:: 1
waiting_on:: a person

# NN Run Artifact
## NN Run Artifact: Raw Transcript
slug:: raw-transcript
kind:: file
status:: validated
value:: ${artifactValue}
rev:: ${rev}
step:: transcribe

# NN Step Request
## NN Step Request: q-001
slug:: q-001
status:: stale
action:: complete
step:: review
base_seq:: 3
reason:: moved
`

  async function exportOf(context, artifactValue, files, customRev) {
    const { mkdtempSync, rmSync, mkdirSync, writeFileSync } = await import('node:fs')
    const { createHash } = await import('node:crypto')
    const { tmpdir } = await import('node:os')
    const { collectProcedureRuns } = await import('../scripts/export-console.mjs')
    const root = mkdtempSync(join(tmpdir(), 'nn-proc-ux-'))
    context.after(() => rmSync(root, { recursive: true, force: true }))
    for (const [rel, content] of Object.entries(files)) {
      mkdirSync(dirname(join(root, rel)), { recursive: true })
      writeFileSync(join(root, rel), content)
    }
    const model = (rel, content) => ({
      filePath: join(root, rel),
      content,
      fm: payloadCore.parseFrontmatter(content),
    })
    const fileContent = files[artifactValue]
    const rev =
      customRev ??
      (fileContent != null ? createHash('sha256').update(fileContent).digest('hex') : REV)
    const procedure = model(FILE, INGEST)
    const run = model('runs/r1/r1_runs_NN.md', runDoc(artifactValue, rev))
    return collectProcedureRuns({
      root,
      models: [procedure, run],
      payloadModels: [procedure, run],
      wholeDomain: true,
      helper: payloadCore,
      compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
    })
  }

  it('the run seq, its requests, its rows, the slot declarations and the reviewed file', async (context) => {
    const [entry] = await exportOf(context, 'staging/b1-transcript.md', {
      'staging/b1-transcript.md': '## a.wav\nhello',
    })
    assert.deepEqual(entry.slots, [
      { name: 'batch', kind: 'value', required: true },
      { name: 'language', kind: 'value', required: false, default: 'es' },
    ])
    const [r1] = entry.runs
    assert.equal(r1.seq, 9, 'a request must pin this, not 0')
    assert.equal(r1.requests['q-001'].status, 'stale')
    assert.equal(r1.model.steps.review.status, 'waiting')
    assert.deepEqual(r1.embeds['raw-transcript'], {
      path: 'staging/b1-transcript.md',
      kind: 'text',
      bytes: 14,
      text: '## a.wav\nhello',
    })
  })

  it('the handoff an import recorded beside the run, and nothing for a broken record', async (context) => {
    const handoff = {
      run: 'r1',
      choice: 'administrator',
      by: 'ana',
      at: '2026-11-25T10:00:00.000Z',
    }
    const [entry] = await exportOf(context, 'staging/b1-transcript.md', {
      'runs/r1/handoff.json': JSON.stringify(handoff),
    })
    assert.deepEqual(entry.runs[0].handoff, handoff)
    for (const broken of ['{', JSON.stringify({ ...handoff, choice: 'publish' })]) {
      const [again] = await exportOf(context, 'staging/b1-transcript.md', {
        'runs/r1/handoff.json': broken,
      })
      assert.equal(again.runs[0].handoff, undefined, broken)
    }
  })

  it('embeds a private run output, a file the run keeps under runs/<run>/outputs/', async (context) => {
    const value = 'runs/r1/outputs/raw-transcript/notes.md'
    const [entry] = await exportOf(context, value, { [value]: '# Notes\nwritten by a person' })
    assert.deepEqual(entry.runs[0].embeds['raw-transcript'], {
      path: value,
      kind: 'text',
      bytes: 27,
      text: '# Notes\nwritten by a person',
    })
  })

  it('never embeds a file outside the domain, whatever path the run recorded', async (context) => {
    const [entry] = await exportOf(context, '../outside.md', {})
    assert.deepEqual(entry.runs[0].embeds['raw-transcript'], {
      path: '../outside.md',
      omitted: 'missing',
    })
  })
})

describe('changeset download name', () => {
  it("is named after the domain's workspace_id with the runner's UTC stamp", () => {
    const state = runtime.exportStateOf({
      title: 'sim-intake Domain',
      modelId: 'sim-intake',
      workspaceId: 'intake-sim',
      changesBlueprintVersion: 'V_0-1-0',
    })
    state.store = { drafts: () => [] }
    state.exportedAt = '2026-11-23T11:28:06Z'
    const out = runtime.composeExport(state, 'lucas')
    assert.equal(out.ok, true)
    assert.equal(out.changesetFilename, 'intake-sim_lucas_20261123T112806Z_changes_NN.md')
  })
})
