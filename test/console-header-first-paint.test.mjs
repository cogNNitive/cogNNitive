/* The header counts what is pending. A run request the agent already imported (its run is in
   the payload) is not pending, and the count must not say it is while the console paints for
   the first time: the stale "Copy 1 action" used to stay on screen until the review controller,
   created after that paint, dropped the draft. */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { bootConsole, MODEL, consoleDir } from './helpers/console-boot.mjs'

const ui = createRequire(import.meta.url)(join(consoleDir, 'ui-kit.js'))

const RUN = 'sim2-calls'
const withImportedRun = {
  ...MODEL,
  procedureGraphs: [
    {
      file: 'procedures/callee_procedures_NN.md',
      title: 'Callee',
      graph: { steps: {} },
      slots: [],
      runs: [{ id: RUN, requests: {}, state: {} }],
    },
  ],
}
const importedStart = {
  id: 'fb-001',
  kind: 'run_start',
  procedure: 'procedures/callee_procedures_NN.md',
  params: {},
  run: RUN,
}
const newStart = { ...importedStart, id: 'fb-002', run: 'local-not-imported-yet' }

function bootRecordingHeader(drafts) {
  const labels = []
  const { document, res, dom } = bootConsole({
    model: withImportedRun,
    drafts: { drafts },
    before(doc) {
      const navbar = doc.createElement('nav')
      navbar.className = 'nn-navbar'
      doc.body.prepend(navbar)
      const original = ui.TopBarActions
      ui.TopBarActions = function (data, opts) {
        labels.push(data && data.sendLabel)
        return original.call(this, data, opts)
      }
      before.restore = () => (ui.TopBarActions = original)
    },
  })
  before.restore()
  return { labels, document, res, dom }
}
const before = {}

describe('the header the first time it paints', () => {
  it('does not count a run request the payload shows as imported', () => {
    const { labels, res, dom } = bootRecordingHeader([importedStart])
    assert.ok(labels.length > 0, 'the header was built')
    assert.equal(labels[0], 'Nothing to copy', `first label: ${labels[0]}`)
    assert.equal(res.state.store.drafts().length, 0, 'the settled draft is gone from the store')
    dom.window.close()
  })

  it('still counts a request that was not imported', () => {
    const { labels, res, dom } = bootRecordingHeader([importedStart, newStart])
    assert.equal(labels[0], 'Copy 1 action')
    assert.deepEqual(
      res.state.store.drafts().map((d) => d.id),
      ['fb-002'],
    )
    dom.window.close()
  })
})
