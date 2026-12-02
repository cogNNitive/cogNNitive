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
    const ICON =
      '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M0 0h24v24H0z"/></svg>'
    const MENU = [
      {
        key: 'send',
        label: 'Send',
        icon: ICON,
        help: 'Write this console as the one file the agent imports.',
        disabled: false,
      },
      {
        key: 'copy-agent-prompt',
        label: 'Copy prompt',
        icon: ICON,
        help: 'Fallback when the file cannot be attached.',
      },
      { key: 'review', label: 'Review what you send · 2', icon: ICON, help: 'Read-only list.' },
    ]

    it('is ONE control: the header carries no second button', () => {
      const group = UI.TopBarActions(
        { draftsCount: 2, sendLabel: 'Send 2 changes', menuItems: MENU },
        { doc, onSelect: () => {} },
      )
      const inline = group.querySelector('.nn-navbar-actions-inner')
      assert.ok(inline, 'the inline row exists')
      assert.equal(inline.querySelectorAll('.nn-navbar-action-btn').length, 1, 'one control only')
      assert.equal(group.querySelector('.nn-navbar-actions-toggle'), null, 'no second trigger')
      assert.equal(group.querySelectorAll('[data-nn="export-menu"]').length, 1)

      const trigger = group.querySelector('[data-nn="export-menu"]')
      assert.match(trigger.textContent, /Send 2 changes/, 'the label states what is pending')
      assert.equal(trigger.getAttribute('aria-haspopup'), 'menu')
      assert.equal(trigger.getAttribute('aria-expanded'), 'false', 'it starts closed')
    })

    it('keeps the three ways back in the menu, each with its own explanation', () => {
      const group = UI.TopBarActions(
        { draftsCount: 2, menuItems: MENU },
        { doc, onSelect: () => {} },
      )
      const menu = group.querySelector('.nn-navbar-actions-menu')
      assert.ok(menu, 'the menu exists')
      assert.equal(menu.getAttribute('role'), 'menu')
      assert.equal(menu.getAttribute('data-open'), 'false', 'the menu starts closed')
      assert.deepEqual(
        Array.from(menu.querySelectorAll('[role="menuitem"]')).map((b) =>
          b.getAttribute('data-nn-menu'),
        ),
        ['send', 'copy-agent-prompt', 'review'],
        'send, then the prompt fallback, then the read-only review',
      )
      for (const item of menu.querySelectorAll('[data-nn-menu]')) {
        assert.ok(item.querySelector('[data-nn-menu-label]'), 'every item names itself')
        assert.ok(item.querySelector('[data-nn-menu-help]'), 'every item says what it produces')
        assert.ok(item.querySelector('[data-nn-menu-icon] svg'), 'every item carries its icon')
      }
    })

    it('opens and closes the menu from the one control', () => {
      const group = UI.TopBarActions({ draftsCount: 0, menuItems: MENU }, { doc })
      const trigger = group.querySelector('[data-nn="export-menu"]')
      const menu = group.querySelector('.nn-navbar-actions-menu')
      trigger.click()
      assert.equal(trigger.getAttribute('aria-expanded'), 'true')
      assert.equal(menu.getAttribute('data-open'), 'true')
      trigger.click()
      assert.equal(trigger.getAttribute('aria-expanded'), 'false')
      assert.equal(menu.getAttribute('data-open'), 'false')
    })

    it('closes on Escape and on a click outside', () => {
      const group = UI.TopBarActions({ draftsCount: 0, menuItems: MENU }, { doc })
      doc.body.appendChild(group)
      const trigger = group.querySelector('[data-nn="export-menu"]')
      const menu = group.querySelector('.nn-navbar-actions-menu')
      trigger.click()
      trigger.dispatchEvent(
        new doc.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      )
      assert.equal(menu.getAttribute('data-open'), 'false', 'Escape closes it')
      trigger.click()
      assert.equal(menu.getAttribute('data-open'), 'true')
      doc.body.dispatchEvent(new doc.defaultView.Event('click', { bubbles: true }))
      assert.equal(menu.getAttribute('data-open'), 'false', 'a click outside closes it')
    })

    it('reports the chosen key and closes the menu', () => {
      const calls = []
      const group = UI.TopBarActions(
        { draftsCount: 1, menuItems: MENU },
        { doc, onSelect: (key) => calls.push(key) },
      )
      group.querySelector('[data-nn="export-menu"]').click()
      group.querySelector('[data-nn-menu="review"]').click()
      assert.deepEqual(calls, ['review'], 'the menu item reports its key')
      assert.equal(
        group.querySelector('.nn-navbar-actions-menu').getAttribute('data-open'),
        'false',
        'using an item closes the menu',
      )
    })

    it('does not run a disabled item', () => {
      const calls = []
      const group = UI.TopBarActions(
        {
          draftsCount: 0,
          menuItems: [{ key: 'send', label: 'Send', help: 'Nothing is pending.', disabled: true }],
        },
        { doc, onSelect: (key) => calls.push(key) },
      )
      group.querySelector('[data-nn-menu="send"]').click()
      assert.deepEqual(calls, [], 'a disabled item is inert')
    })

    it('reveals nothing on hover: the menu is the only detail surface', () => {
      const group = UI.TopBarActions(
        { draftsCount: 2, sendLabel: 'Send 1 change + 1 action', menuItems: MENU },
        { doc },
      )
      const trigger = group.querySelector('[data-nn="export-menu"]')
      assert.equal(group.querySelector('[data-nn="send-preview"]'), null, 'no hover panel exists')
      trigger.dispatchEvent(new doc.defaultView.Event('mouseenter'))
      assert.equal(
        group.querySelector('[role="tooltip"]'),
        null,
        'nothing is announced as a tooltip',
      )
      assert.equal(
        group.querySelector('.nn-navbar-actions-menu').getAttribute('data-open'),
        'false',
        'hovering does not open the menu either',
      )
    })

    it('still opens with nothing pending, so the review list stays reachable', () => {
      const group = UI.TopBarActions({ draftsCount: 0, menuItems: MENU }, { doc })
      const trigger = group.querySelector('[data-nn="export-menu"]')
      assert.equal(trigger.disabled, false, 'the control is not disabled by an empty pending set')
      assert.match(trigger.textContent, /Nothing to send/)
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
