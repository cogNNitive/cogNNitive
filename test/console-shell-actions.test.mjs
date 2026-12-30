import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const kitPath = join(resolve(here, '..'), 'iNNfo', 'specs', 'bluepriNNts', 'console', 'ui-kit.js')
const UI = require(kitPath)

describe('console shell actions', () => {
  let doc
  beforeEach(() => {
    doc = new JSDOM('<!doctype html><html><body></body></html>').window.document
  })

  describe('TopBarActions', () => {
    const triggerOf = (group) => group.querySelector('[data-nn="export-menu"]')

    it('is ONE control that states what is pending and opens a dialog', () => {
      let opened = 0
      const group = UI.TopBarActions(
        { draftsCount: 2, sendLabel: 'Copy 2 changes' },
        { doc, onOpen: () => opened++ },
      )
      assert.equal(group.querySelectorAll('button').length, 1, 'one control only')
      const trigger = triggerOf(group)
      assert.equal(trigger.querySelector('[data-nn="send-label"]').textContent, 'Copy 2 changes')
      assert.equal(trigger.getAttribute('aria-haspopup'), 'dialog')
      assert.equal(trigger.getAttribute('aria-expanded'), 'false')
      trigger.click()
      assert.equal(opened, 1)
      assert.equal(trigger.getAttribute('aria-expanded'), 'true')
    })

    it('still opens with nothing pending, so the review list stays reachable', () => {
      let opened = 0
      const trigger = triggerOf(
        UI.TopBarActions({ draftsCount: 0 }, { doc, onOpen: () => opened++ }),
      )
      assert.equal(trigger.disabled, false)
      assert.match(trigger.textContent, /Nothing to copy/)
      trigger.click()
      assert.equal(opened, 1)
    })
  })

  describe('ChipEditor', () => {
    function editor(data, opts = {}) {
      const root = UI.ChipEditor({ ...data, onChange: data.onChange }, { doc, ...opts })
      doc.body.appendChild(root)
      return root
    }

    it('renders the current values as removable chips', () => {
      const root = editor({ values: ['alpha', 'beta'] })
      assert.deepEqual(
        Array.from(root.querySelectorAll('.nn-chip')).map((c) => c.textContent.replace('×', '')),
        ['alpha', 'beta'],
      )
      assert.equal(root.querySelector('.nn-chip-remove').getAttribute('aria-label'), 'Remove alpha')
    })

    it('adds a chip on Enter and reports the whole list', () => {
      const seen = []
      const root = editor({ values: ['alpha'], onChange: (v) => seen.push(v) })
      const input = root.querySelector('.nn-chip-input')
      input.value = 'gamma'
      input.dispatchEvent(
        new doc.defaultView.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
      )
      assert.deepEqual(seen, [['alpha', 'gamma']], 'onChange receives every value')
      assert.equal(input.value, '', 'the input clears after adding')
      assert.equal(root.querySelectorAll('.nn-chip').length, 2)
    })

    it('removes a chip and reports the remaining list', () => {
      const seen = []
      const root = editor({ values: ['alpha', 'beta'], onChange: (v) => seen.push(v) })
      root.querySelectorAll('.nn-chip-remove')[0].click()
      assert.deepEqual(seen, [['beta']])
      assert.deepEqual(
        Array.from(root.querySelectorAll('.nn-chip')).map((c) => c.textContent.replace('×', '')),
        ['beta'],
      )
    })

    it('ignores an empty or repeated value', () => {
      const seen = []
      const root = editor({ values: ['alpha'], onChange: (v) => seen.push(v) })
      const input = root.querySelector('.nn-chip-input')
      input.value = '   '
      input.dispatchEvent(
        new doc.defaultView.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
      )
      input.value = 'ALPHA'
      input.dispatchEvent(
        new doc.defaultView.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
      )
      assert.deepEqual(seen, [], 'nothing changed, nothing reported')
      assert.equal(root.querySelectorAll('.nn-chip').length, 1)
    })

    it('offers declared options through a datalist', () => {
      const root = editor({ values: [], options: ['red', 'green'] })
      const input = root.querySelector('.nn-chip-input')
      const listId = input.getAttribute('list')
      assert.ok(listId, 'the input points at a datalist')
      assert.deepEqual(
        Array.from(doc.getElementById(listId).querySelectorAll('option')).map((o) => o.value),
        ['red', 'green'],
      )
      assert.match(root.textContent, /No values/, 'an empty editor says so')
    })

    it('does not edit when disabled', () => {
      const root = editor({ values: ['alpha'], disabled: true })
      assert.equal(root.querySelector('.nn-chip-input').disabled, true)
      assert.equal(root.querySelector('.nn-chip-remove').disabled, true)
    })
  })
})
