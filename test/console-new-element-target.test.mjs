/* A draft that ADDS an element (a Step Request) is addressed to the model it names in
   `knowledge_id`. It is never resolved against an element that merely shares its slug: runs
   number their requests q-001, q-002 each, so another run's q-001 must not steal the target. */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')

global.nnIcons = require(join(consoleDir, 'nn-icons.js'))
require(join(consoleDir, 'ui-kit.js'))
const runtime = require(join(consoleDir, 'nn-runtime.js'))

const META = {
  title: 'Calls',
  modelId: 'calls',
  modelVersion: 'V_1-0-0',
  changesBlueprintVersion: 'V_0-3-0',
  models: [{ id: 'sim2-calls' }, { id: 'sim2-review' }],
}
const ELEMENTS = [
  {
    id: 'sim2-calls@q-001',
    slug: 'q-001',
    concept: 'Step Request',
    name: 'q-001',
    fields: {},
    modelId: 'sim2-calls',
  },
]
const requestDraft = {
  id: 'fb-001',
  kind: 'new',
  concept: 'Step Request',
  element: 'q-001',
  element_slug: 'q-001',
  element_id: '',
  knowledge_id: 'sim2-review',
  proposed: JSON.stringify({ status: 'pending', action: 'start', step: 'draft', base_seq: 1 }),
}

describe('a new Step Request targets the run it names', () => {
  it('saved export, with the console elements', () => {
    const out = runtime.composeSavedExport({
      meta: META,
      drafts: [requestDraft],
      reviewer: 'ana',
      elements: ELEMENTS,
    })
    assert.ok(out.ok, JSON.stringify(out))
    assert.match(out.changesetText, /^target:: sim2-review@Step Request$/m)
    assert.doesNotMatch(out.changesetText, /sim2-calls@Step Request/)
  })

  it('clipboard export, from the live state', () => {
    const state = Object.assign(
      {},
      {
        meta: META,
        modelId: 'calls',
        elements: ELEMENTS,
        store: { drafts: () => [requestDraft] },
      },
    )
    const out = runtime.composePendingChangeset(state, 'ana')
    assert.ok(out.ok, JSON.stringify(out))
    assert.match(out.changesetText, /^target:: sim2-review@Step Request$/m)
  })
})
