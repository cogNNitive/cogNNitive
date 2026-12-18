/* "Review what you copy": a pending Step Request reads as what the person did on which step
   ("Confirm invoice facts: done"), not as "Add element `q-001`", and the dialog lists what is
   about to be copied only: the applied history belongs to the Changes tab. */
import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')
global.nnIcons = require(join(consoleDir, 'nn-icons.js'))
const nnConsole = require(join(consoleDir, 'nn-runtime.js'))
const nnReview = require(join(consoleDir, 'review.js'))

const FILE = 'procedures/invoice_procedures_NN.md'
const graphs = [
  {
    file: FILE,
    title: 'Invoice',
    graph: {
      steps: {
        'confirm-facts': { slug: 'confirm-facts', name: 'Confirm invoice facts' },
        resolve: { slug: 'resolve', name: 'Resolve the invoice' },
      },
    },
    runs: [{ id: 'run-1' }],
  },
]
const request = (name, fields, run = 'run-1') => ({
  kind: 'new',
  knowledge_id: run,
  concept: 'Step Request',
  element: name,
  element_slug: name,
  proposed: JSON.stringify({ status: 'pending', base_seq: 3, ...fields }),
})

describe('the review list of a pending run answer', () => {
  let dom
  let document
  let store
  let state

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>', {
      url: 'http://localhost',
    })
    document = dom.window.document
    global.window = dom.window
    global.document = document
    global.localStorage = dom.window.localStorage
    dom.window.localStorage.clear()
    store = nnReview.createDraftStore(dom.window.localStorage, 'invoice')
    state = {
      modelTitle: 'Invoice',
      modelVersion: 'V_1-0-0',
      elements: [],
      procedureGraphs: graphs,
      changes: [
        {
          id: 'cs-1',
          status: 'applied',
          author: 'ana',
          changes: [{ op: 'update_field', target: 'a@b&c', from: '1', to: '2', status: 'applied' }],
        },
      ],
      store,
    }
  })

  const renderDialogList = () => {
    const host = document.getElementById('host')
    nnConsole.renderReviewTab(document, state, { needs: [] }, null, host)
    return host
  }

  it('names the step and what was done, not the request id', () => {
    store.addDraft(request('q-001', { action: 'complete', step: 'confirm-facts' }))
    store.addDraft(
      request('q-002', { action: 'complete', step: 'resolve', requested_outcome: 'credit' }),
    )
    const text = renderDialogList().textContent
    assert.match(text, /Confirm invoice facts: done/)
    assert.match(text, /Resolve the invoice: credit/)
    assert.doesNotMatch(text, /Add element/)
  })

  it('says started, failed and waiting for the other actions', () => {
    store.addDraft(request('q-001', { action: 'start', step: 'confirm-facts' }))
    store.addDraft(
      request('q-002', { action: 'fail', step: 'confirm-facts', requested_value: 'x' }),
    )
    store.addDraft(request('q-003', { action: 'wait', step: 'resolve', requested_value: 'y' }))
    const text = renderDialogList().textContent
    assert.match(text, /Confirm invoice facts: started/)
    assert.match(text, /Confirm invoice facts: failed/)
    assert.match(text, /Resolve the invoice: waiting/)
  })

  it('falls back to the step slug when the run or step is not in the payload', () => {
    store.addDraft(request('q-001', { action: 'complete', step: 'unknown-step' }, 'ghost-run'))
    assert.match(renderDialogList().textContent, /unknown-step: done/)
  })

  it('leaves the applied history out of the dialog and keeps it in the Changes tab', () => {
    store.addDraft(request('q-001', { action: 'complete', step: 'confirm-facts' }))
    const dialogList = renderDialogList()
    assert.equal(dialogList.querySelector('.nn-changes-applied'), null)
    assert.equal(dialogList.querySelector('[data-nn-component="change-history"]'), null)
    assert.equal(dialogList.querySelector('button[data-nn-revert], .nn-revert'), null)

    document.body.insertAdjacentHTML('beforeend', '<div id="nn-tab-review"></div>')
    nnConsole.renderReviewTab(document, state, { needs: [] })
    assert.ok(document.querySelector('#nn-tab-review .nn-changes-applied'))
  })

  it('lists the pending items by those labels in the copy summary too', () => {
    store.addDraft(request('q-001', { action: 'complete', step: 'confirm-facts' }))
    const summary = nnConsole.pendingSummary
      ? (() => {
          document.__nnConsoleState = state
          return nnConsole.pendingSummary()
        })()
      : null
    assert.ok(summary, 'the runtime exposes the pending summary')
    assert.match(summary.items[0].label, /Confirm invoice facts: done/)
  })
})
