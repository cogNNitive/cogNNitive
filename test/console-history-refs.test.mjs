// An element carries `changeRefs` (positions into the payload's `changes` ledger), never a
// copy of its changes. The browser expands them once at decode (`parseSlots`), from the one
// entry shape the Changes tab renders (`nnUI.ledgerEntryOf`).
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { consoleDir, nnConsole } from './helpers/console-boot.mjs'
import { historyEntries } from './helpers/console-contract.mjs'

const require = createRequire(import.meta.url)
const ui = require(join(consoleDir, 'ui-kit.js'))
const nnReview = require(join(consoleDir, 'review.js'))

const newDoc = () =>
  new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>').window.document

const FIELDS = Object.fromEntries(
  Array.from({ length: 14 }, (_, i) => [i === 0 ? 'url' : `field${i}`, `value ${i}`]),
)

/** A payload whose ledger holds a 14-field set_fields, a comment and an unrelated change. */
function payload() {
  return {
    meta: { title: 'M', modelId: 'm' },
    elements: [
      {
        id: 'e1',
        name: 'Alpha',
        concept: 'Item',
        fields: {},
        changeRefs: [
          [0, 0],
          [1, 0],
        ],
      },
      { id: 'e2', name: 'Beta', concept: 'Item', fields: {} },
    ],
    changes: [
      {
        path: 'changes/dom_b_changes_NN.md',
        status: 'applied',
        author: 'ana',
        appliedAt: '2026-11-06T10:00:00Z',
        changes: [
          {
            id: 'c-0217',
            op: 'set_fields',
            target: 'm@e1',
            from: '{}',
            to: JSON.stringify(FIELDS),
          },
        ],
      },
      {
        path: 'changes/dom_a_changes_NN.md',
        status: 'applied',
        author: 'lucas',
        appliedAt: '2026-11-05T10:00:00Z',
        changes: [
          { id: 'c-0001', op: 'comment', target: 'm@e1', notes: '"Whole element."' },
          { id: 'c-0002', op: 'update_field', target: 'm@e2&name', to: 'B' },
        ],
      },
    ],
  }
}

const decode = () =>
  nnConsole.parseSlots('{}', JSON.stringify(payload())).model.elements.find((e) => e.id === 'e1')

describe('decode expands changeRefs into whole-change history', () => {
  it('builds one history entry per ref, with the changeset facts folded in', () => {
    const el = decode()
    assert.deepEqual(
      el.history.map((h) => h.id),
      ['c-0217', 'c-0001'],
    )
    const [setFields, comment] = el.history
    assert.equal(setFields.op, 'set_fields')
    assert.equal(setFields.author, 'ana', 'the changeset author is folded in')
    assert.equal(setFields.status, 'applied')
    assert.equal(setFields.timestamp, '2026-11-06T10:00:00Z')
    assert.equal(comment.notes, 'Whole element.', 'wrapping quotes are stripped')
  })

  it('shows the change own applied_at over its changeset one', () => {
    const raw = payload()
    raw.changes[1].changes[0].applied_at = '2026-11-04T09:00:00Z'
    const el = nnConsole
      .parseSlots('{}', JSON.stringify(raw))
      .model.elements.find((e) => e.id === 'e1')
    assert.equal(el.history[1].timestamp, '2026-11-04T09:00:00Z')
    assert.equal(el.history[0].timestamp, '2026-11-06T10:00:00Z', 'else the changeset time')
  })

  it('leaves an element without refs without a history', () => {
    const model = nnConsole.parseSlots('{}', JSON.stringify(payload())).model
    assert.equal(model.elements.find((e) => e.id === 'e2').history, undefined)
  })

  it('renders one sheet for the set_fields, listing its fields', () => {
    const el = decode()
    const modal = ui.EditModal(
      { title: el.name, element: el, elementId: el.id, history: el.history },
      { doc: newDoc() },
    )
    const entries = historyEntries(modal)
    assert.deepEqual(entries.map((e) => e.id).sort(), ['c-0001', 'c-0217'])
    const sheet = entries.find((e) => e.id === 'c-0217')
    for (const name of Object.keys(FIELDS)) assert.match(sheet.text, new RegExp(name))
  })

  it('a field-scoped view of url includes the whole set_fields entry', () => {
    const el = decode()
    const scoped = (fieldName) =>
      historyEntries(
        ui.EditModal(
          { title: el.name, element: el, elementId: el.id, fieldName, history: el.history },
          { doc: newDoc() },
        ),
      )
    const url = scoped('url')
    assert.deepEqual(
      url.map((e) => e.id),
      ['c-0217'],
    )
    assert.match(url[0].text, /field13/, 'the entry is whole, not narrowed to the field')
    assert.deepEqual(scoped('not-a-field'), [])
  })

  it('never says the history was truncated', () => {
    const el = decode()
    const modal = ui.EditModal(
      { title: el.name, element: el, elementId: el.id, history: el.history },
      { doc: newDoc() },
    )
    assert.doesNotMatch(modal.textContent, /Showing the last/)
  })
})

describe('an omitted ledger explains itself in the element modal', () => {
  const open = (extra, opts) => {
    const el = decode()
    return ui.EditModal(
      { title: el.name, element: el, elementId: 'business@enterprise', ...extra },
      { doc: newDoc(), ...opts },
    )
  }
  const historyPanel = (modal) => modal.querySelector('[data-tab="history"]')

  it('says the domaiNN holds too much history and offers a prompt naming the element', async () => {
    const copied = []
    const modal = open(
      { historyOmitted: true },
      {
        copyText: (text) => {
          copied.push(text)
          return Promise.resolve(true)
        },
      },
    )
    const panel = historyPanel(modal)
    assert.match(panel.textContent, /too much history/i)
    assert.doesNotMatch(panel.textContent, /No recorded changes for this element/)
    const button = panel.querySelector('button.nn-history-copy-prompt')
    assert.ok(button, 'a copy-prompt button is offered')
    button.dispatchEvent(new button.ownerDocument.defaultView.Event('click', { bubbles: true }))
    await Promise.resolve()
    assert.equal(copied.length, 1)
    assert.match(copied[0], /business@enterprise/)
  })

  it('shows no explanation while the ledger is embedded', () => {
    const panel = historyPanel(open({}, {}))
    assert.doesNotMatch(panel.textContent, /too much history/i)
    assert.equal(panel.querySelector('button.nn-history-copy-prompt'), null)
  })
})

describe('an omitted ledger reaches the element modal through the review controller', () => {
  it('shows the note and names the qualified element in the copied prompt', async () => {
    const dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', {
      url: 'http://localhost',
    })
    const doc = dom.window.document
    const prevWindow = global.window
    const prevDocument = global.document
    global.window = dom.window
    global.document = doc
    try {
      const copied = []
      const ctl = nnReview.createReviewController(doc, {
        elements: [
          {
            id: 'business@enterprise',
            slug: 'enterprise',
            modelId: 'business',
            concept: 'Entity',
            name: 'Enterprise',
            fields: {},
            hash: '0123456789abcdef',
          },
        ],
        store: nnReview.createDraftStore(null, 'business'),
        meta: { modelId: 'business', changesOmitted: true },
        copyText: (text) => {
          copied.push(text)
          return Promise.resolve(true)
        },
      })
      ctl.openEdit({ elementId: 'business@enterprise', info: true })
      const panel = doc.querySelector('[data-tab="history"]')
      assert.ok(panel, 'the element modal opened')
      assert.match(panel.textContent, /too much history/i)
      const button = panel.querySelector('button.nn-history-copy-prompt')
      assert.ok(button, 'a copy-prompt button is offered')
      button.dispatchEvent(new dom.window.Event('click', { bubbles: true }))
      await Promise.resolve()
      assert.equal(copied.length, 1)
      assert.match(copied[0], /"business@enterprise"/)
    } finally {
      global.window = prevWindow
      global.document = prevDocument
    }
  })
})

describe('the copy-prompt button survives a refused clipboard', () => {
  it('goes back to "Copy prompt" instead of staying stuck', async () => {
    const el = decode()
    const modal = ui.EditModal(
      { title: el.name, element: el, elementId: 'business@enterprise', historyOmitted: true },
      { doc: newDoc(), copyText: () => Promise.reject(new Error('denied')) },
    )
    const button = modal.querySelector('button.nn-history-copy-prompt')
    button.dispatchEvent(new button.ownerDocument.defaultView.Event('click', { bubbles: true }))
    await new Promise((r) => setTimeout(r, 2200))
    assert.equal(button.textContent, 'Copy prompt')
  })
})

describe('decode builds the Change units from the ledger', () => {
  const withChangesModel = () => {
    const raw = payload()
    raw.meta.models = [
      { id: 'changes', title: 'Changes', blueprint: 'changes', structure: 'members' },
    ]
    raw.changes[0].reviewer = 'lucas'
    raw.changes[1].changes[0].evidence = 'sources/brief.md@## Overview'
    return raw
  }
  const units = (raw) =>
    nnConsole
      .parseSlots('{}', JSON.stringify(raw))
      .model.elements.filter((e) => e.concept === 'Change')

  it('adds one unit per ledger change, in ledger order', () => {
    assert.deepEqual(
      units(withChangesModel()).map((u) => u.id),
      ['dom_b_changes_NN#c-0217', 'dom_a_changes_NN#c-0001', 'dom_a_changes_NN#c-0002'],
    )
  })

  it('a unit carries the change, its changeset facts and its collection identity', () => {
    const [setFields, comment] = units(withChangesModel())
    assert.equal(setFields.fields['to.url'], 'value 0', 'set_fields shows one row per field')
    assert.equal(setFields.fields.reviewer, 'lucas')
    assert.equal(setFields.modelId, 'changes')
    assert.equal(setFields.blueprint, 'changes')
    assert.equal(setFields.ownership, 'derived')
    assert.equal(setFields.scope, 'structure')
    assert.equal(setFields.location, 'dom_b_changes_NN@## NN Change: c-0217')
    assert.match(setFields.hash, /^[0-9a-f]{16}$/)
    assert.deepEqual(comment.citations.evidence, [
      {
        origin: 'document',
        unchecked: true,
        path: 'sources/brief.md',
        href: 'sources/brief.md',
        anchor: '## Overview',
        changeId: 'c-0001',
      },
    ])
  })

  it('the hash moves with the content and only with it', () => {
    const a = units(withChangesModel())[0].hash
    assert.equal(units(withChangesModel())[0].hash, a)
    const changed = withChangesModel()
    changed.changes[0].changes[0].notes = 'why'
    assert.notEqual(units(changed)[0].hash, a)
  })

  it('builds no unit when the payload declares no changes collection', () => {
    assert.deepEqual(units(payload()), [])
  })
})

describe('the ledger expansion is idempotent', () => {
  it('a model expanded twice keeps one Change unit per change', () => {
    const raw = payload()
    raw.meta.models = [{ id: 'changes', title: 'Changes', blueprint: 'changes' }]
    const once = ui.expandLedger(JSON.parse(JSON.stringify(raw)))
    const twice = ui.expandLedger(ui.expandLedger(JSON.parse(JSON.stringify(raw))))
    const count = (m) => m.elements.filter((e) => e.concept === 'Change').length
    assert.equal(count(once), 3)
    assert.equal(count(twice), 3)
  })
})
