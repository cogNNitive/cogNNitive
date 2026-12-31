import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')

global.nnIcons = require(join(consoleDir, 'nn-icons.js'))
const UI = require(join(consoleDir, 'ui-kit.js'))

let window
let document

beforeEach(() => {
  const { JSDOM } = require('jsdom')
  window = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'http://localhost',
  }).window
  document = window.document
  global.window = window
  global.document = document
})

const mount = (node) => document.body.appendChild(node)
const key = (node, name) =>
  node.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true }))

describe('Tabs', () => {
  const make = (seen) =>
    mount(
      UI.Tabs(
        {
          items: [
            { id: 'a', label: 'A', attrs: { 'data-x': 'a' } },
            { id: 'b', label: 'B', count: 2 },
            { id: 'c', label: 'C', disabled: true },
          ],
          active: 'a',
          ariaLabel: 'Letters',
          onSelect: (id) => seen.push(id),
        },
        { doc: document },
      ),
    )

  it('is a labelled tablist with one tabbable, selected tab', () => {
    const list = make([])
    assert.equal(list.getAttribute('role'), 'tablist')
    assert.equal(list.getAttribute('aria-label'), 'Letters')
    const tabs = [...list.querySelectorAll('[role="tab"]')]
    assert.deepEqual(
      tabs.map((t) => [t.getAttribute('aria-selected'), t.getAttribute('tabindex')]),
      [
        ['true', '0'],
        ['false', '-1'],
        ['false', '-1'],
      ],
    )
    assert.equal(tabs[0].getAttribute('data-x'), 'a')
    assert.equal(tabs[1].querySelector('.nn-tab-count').textContent, '2')
  })

  it('moves with the arrow keys and skips disabled tabs', () => {
    const seen = []
    const tabs = [...make(seen).querySelectorAll('[role="tab"]')]
    key(tabs[0], 'ArrowRight')
    assert.equal(document.activeElement, tabs[1])
    key(tabs[1], 'ArrowRight')
    assert.equal(document.activeElement, tabs[0])
    assert.deepEqual(seen, ['b', 'a'])
  })
})

describe('KpiGrid', () => {
  it('shows one card per item, with a text or node label', () => {
    const unit = document.createElement('em')
    unit.textContent = 'Unit'
    const grid = mount(
      UI.KpiGrid(
        { items: [{ label: 'Files', value: 3, hint: 'on disk' }, { label: unit }] },
        { doc: document },
      ),
    )
    const cards = [...grid.querySelectorAll('.nn-stat-card')]
    assert.equal(cards.length, 2)
    assert.equal(cards[0].querySelector('.nn-stat-value').textContent, '3')
    assert.equal(cards[0].querySelector('.nn-stat-hint').textContent, 'on disk')
    assert.equal(cards[1].querySelector('.nn-stat-label em'), unit)
  })

  it('rejects a bare array: custom views call it with { items }', () => {
    assert.throws(() => UI.KpiGrid([{ label: 'Files' }], { doc: document }), TypeError)
  })
})

describe('StackedBar', () => {
  it('leaves zero entries out of the bar and the legend', () => {
    const picked = []
    const node = mount(
      UI.StackedBar(
        {
          segments: [
            { label: 'A', value: 3, color: 'red' },
            { label: 'Z', value: 0, color: 'blue' },
            { label: 'B', value: 1, color: 'green', display: '1 KB' },
          ],
          ariaLabel: 'Share',
          onPick: (s) => picked.push(s.label),
        },
        { doc: document },
      ),
    )
    const names = (sel) => [...node.querySelectorAll(sel)].map((n) => n.dataset.segment)
    assert.deepEqual(names('.nn-stacked-seg'), ['A', 'B'])
    assert.deepEqual(names('.nn-stacked-legend li'), ['A', 'B'])
    assert.equal(node.querySelector('.nn-stacked-seg').style.width, '75%')
    assert.equal(
      node.querySelector('[role="img"]').getAttribute('aria-label'),
      'Share: A 3, B 1 KB',
    )
    node.querySelector('.nn-stacked-seg').click()
    assert.deepEqual(picked, ['A'])
  })
})

describe('Dialog', () => {
  it('closes on the close button and Escape, gives focus back and removes itself', () => {
    const opener = mount(document.createElement('button'))
    for (const close of [
      (d) => d.querySelector('.nn-dialog-close').click(),
      (d) => key(d, 'Escape'),
    ]) {
      let closed = 0
      const dialog = UI.Dialog({ title: 'T', onClose: () => closed++ }, { doc: document })
      opener.focus()
      dialog.present()
      assert.equal(dialog.getAttribute('aria-labelledby'), dialog.querySelector('h2').id)
      dialog.querySelector('.nn-dialog-close').focus()
      close(dialog)
      assert.equal(closed, 1)
      assert.equal(dialog.isConnected, false)
      assert.equal(document.activeElement, opener)
    }
  })

  it('wraps Tab inside the dialog and keeps a sticky dialog open on the backdrop', () => {
    const last = document.createElement('button')
    const dialog = UI.Dialog({ title: 'T', footer: [last], sticky: true }, { doc: document })
    // jsdom lays nothing out: give every node a box so the trap counts it as visible.
    window.Element.prototype.getClientRects = () => [1]
    // jsdom lays nothing out: give every node a box so the trap counts it as visible.
    window.Element.prototype.getClientRects = () => [1]
    dialog.present()
    last.focus()
    key(dialog, 'Tab')
    assert.equal(document.activeElement, dialog.querySelector('.nn-dialog-close'))
    dialog.click()
    assert.equal(dialog.isConnected, true)
  })
})

describe('StatusBadge', () => {
  const badge = (status) => UI.StatusBadge({ status }, { doc: document })

  it('derives one tone per status', () => {
    assert.equal(badge('done').getAttribute('data-tone'), 'ok')
    assert.equal(badge('local').getAttribute('data-tone'), 'unsent')
    assert.equal(badge('whatever').getAttribute('data-tone'), 'muted')
    assert.equal(badge('done').textContent, 'done')
  })
})

describe('FactList', () => {
  it('pairs each label with its text or its nodes', () => {
    const badge = UI.StatusBadge({ status: 'done' }, { doc: document })
    const list = UI.FactList(
      {
        items: [
          { label: 'Next', value: 'Review' },
          { label: 'State', children: [badge], attrs: { 'data-fact': 'state' } },
        ],
      },
      { doc: document },
    )
    assert.equal(list.tagName, 'DL')
    assert.deepEqual(
      [...list.children].map((n) => n.tagName + ':' + n.textContent),
      ['DT:Next', 'DD:Review', 'DT:State', 'DD:done'],
    )
    assert.ok(list.querySelector('[data-fact="state"]').contains(badge))
  })
})

describe('SearchInput, EmptyState and NavRow', () => {
  it('reports what is typed in a labelled search box', () => {
    const seen = []
    const input = mount(
      UI.SearchInput(
        { placeholder: 'Search files', onInput: (v) => seen.push(v) },
        {
          doc: document,
        },
      ),
    )
    assert.equal(input.getAttribute('aria-label'), 'Search files')
    input.value = 'ab'
    input.dispatchEvent(new window.Event('input'))
    assert.deepEqual(seen, ['ab'])
  })

  it('says why a list is empty', () => {
    const node = UI.EmptyState({ message: 'Nothing here' }, { doc: document })
    assert.equal(node.querySelector('.nn-empty-message').textContent, 'Nothing here')
  })

  it('opens from the row or its button', () => {
    let opened = 0
    const row = mount(
      UI.NavRow({ label: 'Plan', meta: '3', onSelect: () => opened++ }, { doc: document }),
    )
    row.querySelector('.nn-nav-row-open').click()
    row.querySelector('.nn-nav-row-meta').click()
    assert.equal(opened, 2)
    assert.equal(row.querySelector('button').getAttribute('aria-label'), 'Open Plan')
  })
})

describe('KuInfoPanel changes', () => {
  it('shows authors and reviewers as their user', () => {
    const panel = UI.KuInfoPanel(
      { kind: 'document', nature: 'kNNowledge', home: 'x', address: 'x', label: 'x' },
      {
        doc: document,
        changes: [
          {
            id: 'c1',
            status: 'applied',
            author: 'ana',
            reviewer: 'ana',
            date: '2026-01-01',
            changes: [{ target: 'x@Concept:el', op: 'update', new: 'v' }],
          },
        ],
        userOf: (name) => ({ username: name, name: 'Ana Admin' }),
        renderAvatar: (doc) => doc.createElement('i'),
      },
    )
    // Parties are built when the sheet is opened.
    panel.querySelector('.nn-card-toggle').click()
    const party = panel.querySelector('.nn-change-party[data-nn-user="ana"]')
    assert.ok(party, 'the party resolves to a user')
    assert.match(party.textContent, /Ana Admin/)
    assert.ok(party.querySelector('i'))
  })
})

describe('the nn-console skill', () => {
  it('names only components the kit exports', () => {
    const skill = readFileSync(join(here, '..', 'skills', 'nn-console', 'SKILL.md'), 'utf8')
    const named = [...new Set([...skill.matchAll(/ctx\.ui\.([A-Za-z_]\w*)/g)].map((m) => m[1]))]
    assert.ok(named.length > 5, 'the skill names the components')
    assert.deepEqual(
      named.filter((name) => !(name in UI)),
      [],
    )
  })
})
