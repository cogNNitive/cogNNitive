/* An unsent `kind: 'new'` draft is a card of its own in an element list. A list shows the
   drafts of its own concepts only, and a Step Request (a row of a run, answered in
   Procedures) is never an element card in any list. */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const runtime = require(
  join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console', 'nn-runtime.js'),
)

// nn-runtime's `el()` reads the global `document`; the console browser does too.
function mountDoc() {
  const dom = new JSDOM('<!doctype html><html><body><div id="nn-content"></div></body></html>')
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  return dom.window.document
}

const USERS = [
  { id: 'u1', concept: 'User', name: 'Lucas Cervera', fields: { role: 'admin' } },
  { id: 'u2', concept: 'User', name: 'Ana Ruiz', fields: { role: 'member' } },
]
const stepRequest = {
  kind: 'new',
  concept: 'Step Request',
  element: 'q-001',
  knowledge_id: 'run-1',
  proposed: JSON.stringify({ status: 'pending', action: 'start', step: 'draft' }),
}
const newCompany = { kind: 'new', concept: 'Company', element: 'Acme Corp', knowledge_id: 'm' }
const newUser = { kind: 'new', concept: 'User', element: 'Nadia Okafor', knowledge_id: 'm' }

// One entry per list presentation, each mounting `USERS` with the drafts and options given.
const MOUNTS = {
  cards: (doc, drafts, opts) =>
    runtime.mountElementCards(
      doc,
      USERS,
      drafts,
      {},
      [],
      {},
      {},
      null,
      null,
      'm',
      null,
      null,
      opts,
    ),
  minicards: (doc, drafts, opts) =>
    runtime.mountElementMiniCards(doc, USERS, drafts, [], {}, {}, null, 'm', null, opts),
  badges: (doc, drafts, opts) =>
    runtime.mountElementBadges(doc, USERS, drafts, [], {}, 'm', null, opts),
  table: (doc, drafts, opts) =>
    runtime.mountElementTable(
      doc,
      USERS,
      drafts,
      [],
      { key: null, dir: 'asc' },
      null,
      () => {},
      'm',
      opts,
    ),
}

for (const [view, mount] of Object.entries(MOUNTS)) {
  describe('element list drafts, ' + view + ' view', () => {
    it('never lists a Step Request as an element', () => {
      const doc = mountDoc()
      mount(doc, [stepRequest], undefined)
      const text = doc.body.textContent
      assert.ok(text.includes('Lucas Cervera'), 'the elements are listed')
      assert.ok(!text.includes('q-001'), 'the Step Request is not')
    })

    it('lists only the new drafts of the list concepts when the list is scoped', () => {
      const doc = mountDoc()
      mount(doc, [newCompany, newUser, stepRequest], { scopeConcepts: ['User'] })
      const text = doc.body.textContent
      assert.ok(text.includes('Nadia Okafor'), 'a new User draft belongs to the Users list')
      assert.ok(!text.includes('Acme Corp'), 'a new Company draft does not')
      assert.ok(!text.includes('q-001'), 'a Step Request does not')
    })

    it('keeps every new element draft in an unscoped list', () => {
      const doc = mountDoc()
      mount(doc, [newCompany, newUser], undefined)
      const text = doc.body.textContent
      assert.ok(text.includes('Acme Corp'))
      assert.ok(text.includes('Nadia Okafor'))
    })
  })
}
