import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')

global.nnIcons = require(join(consoleDir, 'nn-icons.js'))
const UI = require(join(consoleDir, 'ui-kit.js'))

describe('DataTable', () => {
  let document
  let window

  beforeEach(() => {
    const { JSDOM } = require('jsdom')
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
      url: 'http://localhost',
    })
    window = dom.window
    document = window.document
    global.window = window
    global.document = document
    UI.ensureTokens(document)
  })

  describe('exports', () => {
    it('exposes DataTable on the public API', () => {
      assert.equal(typeof UI.DataTable, 'function')
    })
  })

  describe('DataTable', () => {
    const columns = [
      { key: 'name', label: 'Name', kind: 'element' },
      { key: 'role', label: 'Role' },
    ]
    const rows = [
      { id: 'ecto-1', name: 'Ecto-1', concept: 'Vehicle', fields: { role: 'Interceptor' } },
    ]

    it('renders a data-table with headers, element badge and field text', () => {
      const node = UI.DataTable({ columns, rows, emptyText: 'none' }, { doc: document })
      document.body.appendChild(node)
      assert.equal(node.getAttribute('data-nn-component'), 'data-table')
      const ths = [...node.querySelectorAll('thead th')].map((t) => t.textContent)
      assert.deepEqual(ths, ['Name', 'Role'])
      assert.ok(node.querySelector('[data-nn-component="ku-unit"][data-element-id="ecto-1"]'))
      assert.equal(node.querySelector('tbody [data-col="role"]').textContent, 'Interceptor')
    })

    it('calls onEdit with the element id when the element cell is activated', () => {
      const seen = []
      const node = UI.DataTable({ columns, rows }, { doc: document, onEdit: (id) => seen.push(id) })
      document.body.appendChild(node)
      const badge = node.querySelector('[role="button"]')
      assert.ok(badge)
      badge.dispatchEvent(new window.Event('click', { bubbles: true }))
      assert.deepEqual(seen, ['ecto-1'])
    })

    it('falls back to onSelect when no onEdit is given', () => {
      const seen = []
      const node = UI.DataTable(
        { columns, rows },
        { doc: document, onSelect: (id) => seen.push(id) },
      )
      document.body.appendChild(node)
      node
        .querySelector('[role="button"]')
        .dispatchEvent(new window.Event('click', { bubbles: true }))
      assert.deepEqual(seen, ['ecto-1'])
    })

    it('renders the empty state when there are no rows', () => {
      const node = UI.DataTable(
        { columns, rows: [], emptyText: 'No hay elementos' },
        { doc: document },
      )
      document.body.appendChild(node)
      const empty = node.querySelector('.nn-grid-empty')
      assert.equal(empty.textContent, 'No hay elementos')
      assert.equal(empty.colSpan, 2)
    })

    it('rejects invalid data', () => {
      assert.throws(() => UI.DataTable({ rows: [] }, { doc: document }), /data\.columns/)
      assert.throws(() => UI.DataTable({ columns: [] }, { doc: document }), /data\.rows/)
    })

    it('sorts a sortable column and says so', () => {
      const node = UI.DataTable(
        {
          columns: [{ key: 'n', label: 'N', sortable: true }],
          rows: [
            { id: 'b', n: 'b' },
            { id: 'a', n: 'a' },
          ],
        },
        { doc: document },
      )
      document.body.appendChild(node)
      const order = () => [...node.querySelectorAll('tbody tr')].map((r) => r.textContent)
      const head = node.querySelector('thead th')
      assert.equal(head.getAttribute('aria-sort'), 'none')
      node.querySelector('button.nn-grid-sort').click()
      assert.deepEqual(order(), ['a', 'b'])
      assert.equal(head.getAttribute('aria-sort'), 'ascending')
      node.querySelector('button.nn-grid-sort').click()
      assert.deepEqual(order(), ['b', 'a'])
      assert.equal(head.getAttribute('aria-sort'), 'descending')
    })

    it('owns a self-contained horizontal scroll port (no Tailwind dependency)', () => {
      const node = UI.DataTable(
        { columns: [{ key: 'c', label: 'C' }], rows: [] },
        { doc: document },
      )
      document.body.appendChild(node)
      assert.ok(node.classList.contains('nn-grid-scroll'))
      const style = document.head.querySelector('style[data-nn-tokens]')
      assert.ok(style, 'token style injected')
      assert.match(style.textContent, /\.nn-grid-scroll\{[^}]*overflow:auto/)
    })
  })
})
