/* A Step Request the agent HELD (a paste-only import with `held_requests`, #1737 round 7, item 9)
   is neither written to the run nor consumed, so the console must keep it as a draft: the file the
   person saves afterwards is what completes the step. This follows the draft through the console
   side of that loop: paste import -> regenerated console -> save -> reload. */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, MODEL, nnConsole } from './helpers/console-boot.mjs'

const stepRequest = (name, fields) => ({
  id: `d-${name}`,
  kind: 'new',
  concept: 'Step Request',
  element: name,
  element_slug: name,
  knowledge_id: 'r1',
  proposed: JSON.stringify({ status: 'pending', ...fields }),
})

/** What the regenerated payload says after the paste import: r1 holds q-001 (consumed), not q-002. */
const modelAfterPasteImport = () => ({
  ...MODEL,
  procedureGraphs: [
    {
      file: 'procedures/review_procedures_NN.md',
      title: 'Review',
      slots: [],
      runs: [
        {
          id: 'r1',
          requests: { 'q-001': { action: 'start', step: 'draft', baseSeq: 1, status: 'done' } },
        },
      ],
    },
  ],
})

const DRAFTS = {
  drafts: [
    // Written by the paste import: the run holds its row, so the draft is dropped.
    stepRequest('q-001', { action: 'start', step: 'draft', base_seq: 1 }),
    // Held by the paste import: the run holds no row for it.
    stepRequest('q-002', { action: 'complete', step: 'draft', base_seq: 2 }),
  ],
}

const slugsOf = (drafts) => drafts.map((d) => d.element_slug)

describe('a held Step Request survives the console side of the loop (item 9)', () => {
  it('stays a pending draft when the regenerated console loads, and the consumed one goes', () => {
    const { document } = bootConsole({ model: modelAfterPasteImport(), drafts: DRAFTS })
    const store = document.__nnConsoleState.store
    assert.deepEqual(slugsOf(store.drafts()), ['q-002'])
  })

  it('is carried by the file the person saves, and by the console opened from that file', async () => {
    const { document } = bootConsole({ model: modelAfterPasteImport(), drafts: DRAFTS })
    const res = await nnConsole.saveSnapshot(document, document.__nnConsoleState, {
      forceDownload: true,
    })
    assert.ok(res.ok, 'saveSnapshot succeeded')
    const saved = JSON.parse(document.getElementById('nn-drafts').textContent)
    assert.deepEqual(slugsOf(saved.drafts), ['q-002'])
    assert.equal(JSON.parse(saved.drafts[0].proposed).action, 'complete')

    // Opened again from that file in a browser with no stored drafts: the slot alone carries it.
    const reopened = bootConsole({ model: modelAfterPasteImport(), drafts: saved })
    assert.deepEqual(slugsOf(reopened.document.__nnConsoleState.store.drafts()), ['q-002'])
  })

  it('is not dropped by a request of the same run that the agent did write', () => {
    // q-001 is in the run; the held q-002 is not. Neither the run nor its other row settles it.
    const { document } = bootConsole({
      model: modelAfterPasteImport(),
      drafts: { drafts: [DRAFTS.drafts[1]] },
    })
    assert.deepEqual(slugsOf(document.__nnConsoleState.store.drafts()), ['q-002'])
  })
})
