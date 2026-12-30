import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  bootConsole,
  bootConsoleFromShell,
  consoleDir,
  nnConsole,
  openModelSheets,
} from './helpers/console-boot.mjs'

const MODEL = {
  meta: {
    title: 'Sort Model',
    modelId: 'sort-model',
    modelVersion: 'V_1-0-0',
    models: [{ id: 'sort-model', title: 'Sort Model' }],
  },
  elements: [
    {
      id: 'a',
      concept: 'Thing',
      name: 'Beta',
      fields: { rank: '3', group: 'x' },
      tags: ['t'],
      hash: '0'.repeat(16),
    },
    {
      id: 'b',
      concept: 'Thing',
      name: 'Alpha',
      fields: { rank: '1', group: 'y' },
      hash: '1'.repeat(16),
    },
    { id: 'c', concept: 'Thing', name: 'Gamma', fields: { rank: '2' }, hash: '2'.repeat(16) },
  ],
}

function click(node) {
  node.dispatchEvent(new node.ownerDocument.defaultView.Event('click', { bubbles: true }))
}

function headKeys(document) {
  return [...document.querySelectorAll('.nn-element-table thead th')].map((th) =>
    th.getAttribute('data-sort-key'),
  )
}

function nameCells(document) {
  return [...document.querySelectorAll('.nn-element-table tbody tr .nn-element-table-name')].map(
    (c) => c.textContent.trim(),
  )
}

describe('Model Explorer element table view', () => {
  it('defaults to cards and offers a Cards/Table toggle', () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document, { mode: 'cards' })
    const group = document.querySelector('#nn-tab-navigator [aria-label="Presentation mode"]')
    assert.ok(group, 'toolbar rendered')
    const btns = group.querySelectorAll('.nn-tab')
    assert.equal(btns.length, 4)
    assert.equal(
      [...btns].find((b) => b.classList.contains('active')).getAttribute('data-explorer-mode'),
      'cards',
      'cards active by default',
    )
    assert.ok(document.querySelector('#nn-tab-navigator [data-nn-component="element-mini"]'))
    assert.equal(document.querySelector('.nn-element-table'), null)
  })

  it('switches to a table with one row per element and field columns', () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document, { mode: 'table' })
    const table = document.querySelector('.nn-element-table')
    assert.ok(table, 'table rendered')
    const keys = headKeys(document)
    assert.ok(keys.includes('name'), 'the name column is sortable')
    assert.ok(keys.includes('rank') && keys.includes('group') && keys.includes('tags'))
    const rows = table.querySelectorAll('tbody tr')
    assert.equal(rows.length, 3)
    assert.equal(rows[0].getAttribute('data-element-id'), 'a', 'payload order before sorting')
    assert.equal(
      document.querySelector('.nn-card:not(.nn-model-card)'),
      null,
      'element cards replaced by the table',
    )
  })

  it('renders field definition badges in headers and value badges in cells', () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document, { mode: 'table' })
    const rankHead = document.querySelector('.nn-element-table th[data-sort-key="rank"]')
    assert.ok(rankHead.querySelector('[data-ku-kind="field"]'), 'header field badge')
    const names = document.querySelectorAll(
      '.nn-element-table tbody td.nn-element-table-name [data-ku-kind="element"]',
    )
    assert.equal(names.length, 3, 'name cells are element badges')
    const cells = document.querySelectorAll(
      '.nn-element-table tbody td.nn-element-table-cell [data-ku-kind="value"][data-field="rank"]',
    )
    assert.equal(cells.length, 3, 'field cells are value badges')
    assert.ok(cells[0].getAttribute('data-ku-address'))
  })

  it('sorts by name ascending then descending', () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document, { mode: 'table' })
    click(
      document.querySelector('.nn-element-table th[data-sort-key="name"] .nn-element-table-sort'),
    )
    assert.deepEqual(nameCells(document), ['Alpha', 'Beta', 'Gamma'])
    assert.equal(
      document
        .querySelector('.nn-element-table th[data-sort-key="name"]')
        .getAttribute('aria-sort'),
      'ascending',
    )
    click(
      document.querySelector('.nn-element-table th[data-sort-key="name"] .nn-element-table-sort'),
    )
    assert.deepEqual(nameCells(document), ['Gamma', 'Beta', 'Alpha'])
    assert.equal(
      document
        .querySelector('.nn-element-table th[data-sort-key="name"]')
        .getAttribute('aria-sort'),
      'descending',
    )
  })

  it('shows a muted double triangle that becomes a single dark one when sorted', () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document, { mode: 'table' })
    const ctl = () =>
      document.querySelector('.nn-element-table th[data-sort-key="name"] .nn-element-table-sort')
    assert.ok(ctl(), 'every header carries a sort control')
    assert.equal(ctl().getAttribute('data-dir'), 'none', 'unsorted by default')
    assert.ok(ctl().querySelector('.nn-element-table-sort-up'), 'up triangle present')
    assert.ok(ctl().querySelector('.nn-element-table-sort-down'), 'down triangle present')
    click(ctl())
    assert.equal(ctl().getAttribute('data-dir'), 'asc', 'the rebuilt control marks ascending')
    click(ctl())
    assert.equal(ctl().getAttribute('data-dir'), 'desc', 'the rebuilt control marks descending')
  })

  it('clicking a header field badge + opens the unit modal without sorting', () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document, { mode: 'table' })
    const before = nameCells(document)
    const rankTh = document.querySelector('.nn-element-table th[data-sort-key="rank"]')
    const more = rankTh.querySelector('.nn-ku-more')
    assert.ok(more, 'header badge keeps its + affordance')
    click(more)
    assert.equal(
      document
        .querySelector('.nn-element-table th[data-sort-key="rank"]')
        .getAttribute('aria-sort'),
      null,
      'clicking + does not sort the column',
    )
    assert.deepEqual(nameCells(document), before, 'rows stay in payload order')
    assert.ok(
      document.querySelector('[data-nn-component="ku-info-panel"]'),
      'the unit modal opened',
    )
  })

  it('sorts numeric field values numerically, not lexically', () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document, { mode: 'table' })
    click(
      document.querySelector('.nn-element-table th[data-sort-key="rank"] .nn-element-table-sort'),
    )
    const rankIdx = headKeys(document).indexOf('rank')
    const ranks = [...document.querySelectorAll('.nn-element-table tbody tr')].map((tr) =>
      tr.children[rankIdx].textContent.trim(),
    )
    assert.deepEqual(ranks, ['1', '2', '3'])
  })

  it('the search filter narrows the table rows', () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document, { mode: 'table' })
    const search = document.getElementById('nn-search')
    search.value = 'Alpha'
    search.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }))
    const rows = document.querySelectorAll('.nn-element-table tbody tr')
    assert.equal(rows.length, 1)
    assert.match(rows[0].textContent, /Alpha/)
  })

  it('mounts in a caller host and exposes an optional row action without replacing Navigator', () => {
    const { document } = bootConsole({ model: MODEL })
    const explorerContent = document.getElementById('nn-tab-navigator')
    const originalContent = explorerContent.innerHTML
    const host = document.createElement('section')
    document.body.appendChild(host)
    const picked = []

    nnConsole.mountElementTable(
      document,
      MODEL.elements,
      [],
      [],
      { key: 'name', dir: 'asc' },
      { fields: [] },
      () => {},
      'sort-model',
      { target: host, onPick: (element) => picked.push(element.id) },
    )

    assert.ok(host.querySelector('.nn-element-table'), 'table mounts in the supplied host')
    assert.equal(explorerContent.innerHTML, originalContent, 'Navigator content stays untouched')
    const open = host.querySelector('[data-element-table-open="b"]')
    assert.ok(open, 'each row exposes an accessible open action')
    click(open)
    assert.deepEqual(picked, ['b'])
  })

  it('renders the toggle from the real artifact shell', () => {
    const { document } = bootConsoleFromShell()
    openModelSheets(document, { mode: 'sheets', modelId: 'ghost-busters' })
    assert.ok(document.querySelector('[data-explorer-mode="table"]'), 'toggle present')
    assert.ok(document.querySelector('#nn-tab-navigator .nn-card'), 'shell still renders cards')
  })
})

describe('Universal Explorer Sort dropdown', () => {
  it('restores sort from a copied link and keeps it in the URL', () => {
    const { dom, document } = bootConsole({
      model: MODEL,
      url: 'http://localhost/#navigator&focus=sort-model&mode=sheets&sort=name&dir=desc',
    })
    assert.match(document.getElementById('nn-sort-btn').textContent, /Sort: name/)
    const cardIds = [
      ...document.querySelectorAll('#nn-tab-navigator .nn-card:not(.nn-model-card)'),
    ].map((c) => c.id)
    assert.deepEqual(cardIds, ['el-c', 'el-a', 'el-b'])
    assert.match(dom.window.location.hash, /sort=name/)
    dom.window.close()
  })
  it('renders the sort dropdown in the filter bar', () => {
    const { document } = bootConsole({ model: MODEL })
    const sortBtn = document.getElementById('nn-sort-btn')
    assert.ok(sortBtn, 'sort button exists')
    assert.match(sortBtn.textContent, /Sort/)
  })

  it('sorts Cards view when selecting a field from the dropdown', () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document)
    let cardIds = [
      ...document.querySelectorAll('#nn-tab-navigator .nn-card:not(.nn-model-card)'),
    ].map((c) => c.id)
    assert.deepEqual(cardIds, ['el-a', 'el-b', 'el-c'])

    click(document.getElementById('nn-sort-btn'))
    const sortMenu = document.querySelector('.nn-sort-menu')
    assert.ok(sortMenu.classList.contains('open'))

    const nameBtn = [...sortMenu.querySelectorAll('.nn-facet-item')].find((b) =>
      b.textContent.includes('Name'),
    )
    assert.ok(nameBtn, 'Name option present')
    click(nameBtn)

    assert.match(document.location.hash, /sort=name/)

    cardIds = [...document.querySelectorAll('#nn-tab-navigator .nn-card:not(.nn-model-card)')].map(
      (c) => c.id,
    )
    assert.deepEqual(cardIds, ['el-b', 'el-a', 'el-c'])

    click(document.getElementById('nn-sort-btn'))
    const descBtn = [...document.querySelectorAll('.nn-sort-menu button')].find((b) =>
      b.textContent.includes('Desc'),
    )
    assert.ok(descBtn, 'Desc button present')
    click(descBtn)

    cardIds = [...document.querySelectorAll('#nn-tab-navigator .nn-card:not(.nn-model-card)')].map(
      (c) => c.id,
    )
    assert.deepEqual(cardIds, ['el-c', 'el-a', 'el-b'])
  })

  it('sorts Badges view and MiniCards view', () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document)
    click(document.getElementById('nn-sort-btn'))
    const nameBtn = [...document.querySelectorAll('.nn-sort-menu .nn-facet-item')].find((b) =>
      b.textContent.includes('Name'),
    )
    click(nameBtn)

    click(document.querySelector('[data-explorer-mode="badges"]'))
    const badgeUnits = [
      ...document.querySelectorAll('.nn-element-badges-wrap [data-nn-component="ku-unit"]'),
    ].map((u) => u.textContent.trim())
    assert.ok(badgeUnits[0].includes('Alpha'))
    assert.ok(badgeUnits[1].includes('Beta'))
    assert.ok(badgeUnits[2].includes('Gamma'))

    click(document.querySelector('[data-explorer-mode="cards"]'))
    const miniCards = [
      ...document.querySelectorAll('.nn-element-minicards-grid [data-nn-component="element-mini"]'),
    ].map((m) => m.textContent.trim())
    assert.equal(miniCards.length, 3)
    assert.ok(miniCards[0].includes('Alpha'))
    assert.ok(miniCards[1].includes('Beta'))
    assert.ok(miniCards[2].includes('Gamma'))
  })

  it('syncs sort state bi-directionally between Table headers and Header Sort dropdown', async () => {
    const { document } = bootConsole({ model: MODEL })
    openModelSheets(document, { mode: 'table' })

    click(
      document.querySelector('.nn-element-table th[data-sort-key="rank"] .nn-element-table-sort'),
    )
    // The shell follows the address, and the address change is announced asynchronously.
    for (let i = 0; i < 50; i++) {
      if (/Sort: rank/.test(document.getElementById('nn-sort-btn').textContent)) break
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    const sortBtn = document.getElementById('nn-sort-btn')
    assert.match(sortBtn.textContent, /Sort: rank/)

    const clearBtn = document.querySelector('.nn-sort-dropdown .nn-facet-clear')
    assert.ok(clearBtn, 'clear sort button present')
    click(clearBtn)
    assert.equal(
      document
        .querySelector('.nn-element-table th[data-sort-key="rank"]')
        .getAttribute('aria-sort'),
      null,
    )
    assert.match(document.getElementById('nn-sort-btn').textContent, /Sort/)
  })
})

describe('Element table ergonomics', () => {
  const shellCss = () =>
    readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8').replace(/\s+/g, ' ')

  function mountTable(document, sortState = { key: 'name', dir: 'asc' }) {
    const host = document.createElement('section')
    document.body.appendChild(host)
    nnConsole.mountElementTable(
      document,
      MODEL.elements,
      [],
      [],
      sortState,
      { fields: [] },
      () => {},
      'sort-model',
      { target: host, onPick: () => {} },
    )
    return host
  }

  function drag(handle, fromX, toX) {
    const view = handle.ownerDocument.defaultView
    const fire = (target, type, x) =>
      target.dispatchEvent(
        new view.MouseEvent(type, { bubbles: true, clientX: x, button: 0, pointerId: 1 }),
      )
    fire(handle, 'pointerdown', fromX)
    fire(handle.ownerDocument, 'pointermove', toX)
    fire(handle.ownerDocument, 'pointerup', toX)
  }

  it('mirrors the horizontal scrollbar above the table', () => {
    const { document } = bootConsole({ model: MODEL })
    const host = mountTable(document)
    const top = host.querySelector('.nn-element-table-topscroll')
    const wrap = host.querySelector('.nn-element-table-wrap')
    assert.ok(top && wrap, 'top scroller and table wrapper both render')
    assert.equal(top.nextElementSibling, wrap, 'the mirror sits directly above the table')
    const spacer = top.querySelector('.nn-element-table-topscroll-spacer')
    const table = host.querySelector('.nn-element-table')
    assert.equal(spacer.style.width, table.style.width, 'the spacer is as wide as the table')

    let wrapLeft = 0
    let topLeft = 0
    Object.defineProperty(wrap, 'scrollLeft', { get: () => wrapLeft, set: (v) => (wrapLeft = v) })
    Object.defineProperty(top, 'scrollLeft', { get: () => topLeft, set: (v) => (topLeft = v) })
    topLeft = 80
    top.dispatchEvent(new document.defaultView.Event('scroll'))
    assert.equal(wrapLeft, 80, 'scrolling the mirror scrolls the table')
    wrapLeft = 20
    wrap.dispatchEvent(new document.defaultView.Event('scroll'))
    assert.equal(topLeft, 20, 'scrolling the table scrolls the mirror')
  })

  it('declares one <col> per header and a resize handle on every data header', () => {
    const { document } = bootConsole({ model: MODEL })
    const host = mountTable(document)
    const table = host.querySelector('.nn-element-table')
    const ths = table.querySelectorAll('thead th')
    assert.equal(table.querySelectorAll('colgroup > col').length, ths.length)
    const dataHeads = [...ths].filter((th) => th.getAttribute('data-sort-key'))
    assert.ok(dataHeads.length >= 3)
    dataHeads.forEach((th) =>
      assert.ok(th.querySelector('.nn-element-table-resizer'), 'handle on ' + th.dataset.sortKey),
    )
  })

  it('dragging a handle resizes its column and the table, and survives a re-sort', () => {
    const { document } = bootConsole({ model: MODEL })
    const host = mountTable(document)
    const table = () => host.querySelector('.nn-element-table')
    const colOf = (key) => {
      const ths = [...table().querySelectorAll('thead th')]
      const i = ths.findIndex((th) => th.getAttribute('data-sort-key') === key)
      return table().querySelectorAll('colgroup > col')[i]
    }
    const before = parseInt(colOf('rank').style.width, 10)
    const tableBefore = parseInt(table().style.width, 10)
    drag(table().querySelector('th[data-sort-key="rank"] .nn-element-table-resizer'), 100, 160)
    assert.equal(parseInt(colOf('rank').style.width, 10), before + 60)
    assert.equal(parseInt(table().style.width, 10), tableBefore + 60)

    // A narrower drag never collapses the column below its minimum.
    drag(table().querySelector('th[data-sort-key="rank"] .nn-element-table-resizer'), 500, 0)
    assert.ok(parseInt(colOf('rank').style.width, 10) >= 48, 'minimum width holds')

    drag(table().querySelector('th[data-sort-key="rank"] .nn-element-table-resizer'), 0, 200)
    const resized = parseInt(colOf('rank').style.width, 10)
    mountTable(document, { key: 'rank', dir: 'asc' }) // a sort remounts the table
    const again = document.querySelectorAll('.nn-element-table')
    assert.ok(again.length >= 1)
    const last = again[again.length - 1]
    const ths = [...last.querySelectorAll('thead th')]
    const i = ths.findIndex((th) => th.getAttribute('data-sort-key') === 'rank')
    assert.equal(parseInt(last.querySelectorAll('colgroup > col')[i].style.width, 10), resized)
  })

  it('a resize drag does not trigger the header sort', () => {
    const { document } = bootConsole({ model: MODEL })
    const host = mountTable(document, null)
    drag(host.querySelector('th[data-sort-key="rank"] .nn-element-table-resizer'), 0, 40)
    assert.equal(
      host.querySelector('th[data-sort-key="rank"]').getAttribute('aria-sort'),
      null,
      'the column is still unsorted',
    )
  })

  it('keeps full text reachable on hover for every truncated cell', () => {
    const { document } = bootConsole({ model: MODEL })
    const host = mountTable(document)
    const nameTd = host.querySelector('tbody tr td.nn-element-table-name')
    assert.ok(nameTd.getAttribute('title'), 'the name cell carries the full name')
    const rankTd = host.querySelector('tbody td.nn-element-table-cell')
    assert.ok(rankTd.getAttribute('title'), 'field cells carry the full value')
  })

  it('shell CSS: bounded scroll port, fixed layout, ellipsis through the badge', () => {
    const css = shellCss()
    assert.match(css, /\.nn-element-table-wrap \{[^}]*max-height:/, 'wrapper scrolls vertically')
    assert.match(css, /\.nn-element-table \{[^}]*table-layout: fixed/, 'fixed layout')
    assert.match(css, /\.nn-element-table-topscroll \{[^}]*overflow-x: auto/, 'mirror scroller')
    assert.match(css, /\.nn-element-table-resizer \{[^}]*cursor: col-resize/, 'resize cursor')
    assert.match(
      css,
      /\.nn-element-table td \.nn-ku-label[^{]*\{[^}]*text-overflow: ellipsis/,
      'badge label truncates',
    )
    assert.doesNotMatch(
      css,
      /\.nn-element-table th, \.nn-element-table td \{[^}]*max-width: 320px/,
      'the fixed 320px cap is gone: widths come from the <col> elements',
    )
  })
})
