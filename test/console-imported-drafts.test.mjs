/* After import_console applies and consumes a saved console, the regenerated console holds
   what the agent wrote: the run, its request rows, its handoff. The browser still holds the
   drafts that asked for them. On load the console drops every draft the payload shows was
   already imported, and keeps the rest (a new answer, a request that differs from its row). */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')

global.nnIcons = require(join(consoleDir, 'nn-icons.js'))
require(join(consoleDir, 'ui-kit.js'))
const nnReview = require(join(consoleDir, 'review.js'))

const stepRequest = (run, name, fields) => ({
  kind: 'new',
  concept: 'Step Request',
  element: name,
  element_slug: name,
  knowledge_id: run,
  proposed: JSON.stringify({ status: 'pending', ...fields }),
})

/** What the regenerated payload says: sim2-review exists, holds q-001 (consumed) and a handoff. */
const RUNS = [
  {
    id: 'sim2-review',
    requests: { 'q-001': { action: 'start', step: 'draft', baseSeq: 1, status: 'done' } },
  },
  { id: 'sim2-done', requests: {}, handoff: { choice: 'agent' } },
]

function boot(drafts) {
  const dom = new JSDOM('<!doctype html><body></body>')
  global.window = dom.window
  global.document = dom.window.document
  const store = nnReview.createDraftStore(null, 'calls')
  drafts.forEach((d) => store.addDraft(d))
  nnReview.createReviewController(dom.window.document, {
    meta: { modelId: 'calls', title: 'Calls' },
    elements: [],
    needs: [],
    store,
    runs: RUNS,
  })
  return store.drafts()
}

describe('drafts the agent already imported are dropped on load', () => {
  it('drops a run start whose run exists, a consumed request and a recorded handoff', () => {
    const left = boot([
      { kind: 'run_start', procedure: 'procedures/review_procedures_NN.md', run: 'sim2-review' },
      stepRequest('sim2-review', 'q-001', { action: 'start', step: 'draft', base_seq: 1 }),
      { kind: 'run_handoff', run: 'sim2-done', choice: 'agent' },
    ])
    assert.deepEqual(left, [])
  })

  it('keeps what the payload does not show', () => {
    const left = boot([
      // A run nobody has started yet.
      { kind: 'run_start', procedure: 'procedures/review_procedures_NN.md', run: 'local-xyz' },
      // A new answer on a run the agent holds.
      stepRequest('sim2-review', 'q-002', { action: 'complete', step: 'draft', base_seq: 2 }),
      // The same name with another content: the importer reports it as a conflict, the person decides.
      stepRequest('sim2-review', 'q-001', { action: 'complete', step: 'draft', base_seq: 1 }),
      // A run that is completed but not handed off yet.
      { kind: 'run_handoff', run: 'sim2-review', choice: 'agent' },
    ])
    assert.deepEqual(
      left.map((d) => d.run || d.element_slug),
      ['local-xyz', 'q-002', 'q-001', 'sim2-review'],
    )
  })

  it('does nothing when the payload carries no runs', () => {
    const dom = new JSDOM('<!doctype html><body></body>')
    global.document = dom.window.document
    const store = nnReview.createDraftStore(null, 'calls')
    store.addDraft({ kind: 'run_start', procedure: 'p', run: 'a' })
    nnReview.createReviewController(dom.window.document, {
      meta: { modelId: 'calls', title: 'Calls' },
      elements: [],
      needs: [],
      store,
    })
    assert.equal(store.drafts().length, 1)
  })
})
