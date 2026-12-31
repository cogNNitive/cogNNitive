import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { discoverViews } from '../scripts/console-views.mjs'
import { nnConsole, bootConsole, openModelSheets } from './helpers/console-boot.mjs'

const SHEET = (id, over = {}) =>
  `registerSheet({ id: ${JSON.stringify(id)}, title: ${JSON.stringify(over.title || id)}, ` +
  `unit: ${JSON.stringify(over.unit || 'element')}, order: ${over.order ?? 50}, ` +
  `concept: ${JSON.stringify(over.concept || 'Fleet')}, mount: function (ctx) { ` +
  `ctx.container.textContent = 'CUSTOM SHEET ' + ctx.unit.id; return { custom: true } } })`

describe('registerSheet contract', () => {
  it('accepts model sheets, matched by the model blueprint', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.register({
      id: 'model-insight',
      title: 'Insight',
      unit: 'model',
      concept: 'business',
      order: 50,
      mount() {},
    })
    assert.deepEqual(
      registry.forUnit('model', 'business').map((s) => s.id),
      ['model-insight'],
    )
    assert.equal(registry.forUnit('model', 'other').length, 0)
    assert.equal(registry.forUnit('element', 'business').length, 0)
  })

  it('accepts a valid definition and keeps it in registration order', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.register({
      id: 'scene',
      title: 'Scene',
      unit: 'element',
      concept: 'Scene',
      order: 90,
      mount() {},
    })
    registry.register({ id: 'scene', title: 'Scene', unit: 'concept', order: 90, mount() {} })
    assert.deepEqual(
      registry.list().map((s) => `${s.unit}/${s.id}`),
      ['element/scene', 'concept/scene'],
    )
  })

  for (const [field, bad, over] of [
    ['title', '', {}],
    ['unit', 'no-such-unit', {}],
    ['unit', undefined, {}],
    ['order', Number.NaN, {}],
    ['mount', undefined, {}],
    ['concept', '', {}],
    ['concept', 42, {}],
  ]) {
    it(`rejects an invalid ${field}, naming field and id`, () => {
      const registry = nnConsole.createSheetRegistry()
      const def = Object.defineProperty(
        {
          id: 'scene',
          title: 'Scene',
          unit: 'element',
          concept: 'Scene',
          order: 50,
          mount() {},
          ...over,
        },
        field,
        { value: bad, enumerable: true, configurable: true, writable: true },
      )
      assert.throws(
        () => registry.register(def),
        (err) => err.message.includes('"scene"') && err.message.includes(field),
      )
      assert.equal(registry.list().length, 0)
    })
  }

  it('rejects ids that are not slugs, and the built-in sheet id', () => {
    const registry = nnConsole.createSheetRegistry()
    for (const id of ['Scene', 'my_sheet', '-a', 'a--b', 'a b', '']) {
      assert.throws(
        () => registry.register({ id, title: 'T', unit: 'element', order: 1, mount() {} }),
        /id/,
        id,
      )
    }
    assert.throws(
      () => registry.register({ id: 'generic', title: 'T', unit: 'element', order: 1, mount() {} }),
      /reserved/,
    )
  })

  it('replaces a sheet with the same (unit, concept, id) instead of failing', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.register({
      id: 'scene',
      title: 'Scene',
      unit: 'element',
      concept: 'Scene',
      order: 90,
      mount() {},
      source: 'bluepriNNt:coNNtent/assets/x.js',
    })
    assert.equal(
      registry.register({
        id: 'scene',
        title: 'Scene',
        unit: 'element',
        concept: 'Scene',
        order: 90,
        mount() {},
        source: 'domaiNN:consoles/sheets/x.js',
      }),
      'scene',
    )
    const list = registry.list()
    assert.equal(list.length, 1)
    assert.equal(list[0].source, 'domaiNN:consoles/sheets/x.js')
  })

  it('keeps a different concept, unit or id as a separate sheet', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.register({
      id: 'scene',
      title: 'Scene',
      unit: 'element',
      concept: 'Scene',
      order: 90,
      mount() {},
    })
    registry.register({
      id: 'scene',
      title: 'Scene',
      unit: 'element',
      concept: 'Layer',
      order: 90,
      mount() {},
    })
    registry.register({
      id: 'scene',
      title: 'Scene',
      unit: 'concept',
      concept: 'Scene',
      order: 90,
      mount() {},
    })
    registry.register({
      id: 'scene-timeline',
      title: 'Timeline',
      unit: 'element',
      concept: 'Scene',
      order: 91,
      mount() {},
    })
    assert.equal(registry.list().length, 4)
  })

  it('lists the sheets of one unit and concept by (order, id), the ones without a concept last', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.register({ id: 'any', title: 'Any', unit: 'element', order: 1, mount() {} })
    registry.register({
      id: 'scene',
      title: 'Scene',
      unit: 'element',
      concept: 'Scene',
      order: 90,
      mount() {},
    })
    registry.register({
      id: 'concept',
      title: 'Concept',
      unit: 'concept',
      concept: 'Concept',
      order: 90,
      mount() {},
    })
    registry.register({
      id: 'layer',
      title: 'Layer',
      unit: 'element',
      concept: 'Layer',
      order: 80,
      mount() {},
    })
    registry.register({
      id: 'scene-b',
      title: 'B',
      unit: 'element',
      concept: 'Scene',
      order: 90,
      mount() {},
    })
    assert.deepEqual(
      registry.forUnit('element', 'Scene').map((s) => s.id),
      ['scene', 'scene-b', 'any'],
    )
    assert.deepEqual(
      registry.forUnit('element', 'Other').map((s) => s.id),
      ['any'],
    )
  })

  it('sheetRegistrar derives the id and source, and rejects a mismatching declared id', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.registrar(
      'scene',
      'domaiNN:consoles/sheets/scene.js',
    )({
      title: 'Scene',
      unit: 'element',
      concept: 'Scene',
      order: 50,
      mount() {},
    })
    const [sheet] = registry.list()
    assert.equal(sheet.id, 'scene')
    assert.equal(sheet.source, 'domaiNN:consoles/sheets/scene.js')
    assert.throws(
      () =>
        registry.registrar(
          'other',
          'x.js',
        )({ id: 'scene', title: 'T', unit: 'element', order: 1, mount() {} }),
      /"other".*scene/,
    )
  })

  it('exposes the default registry through registerSheet and sheetRegistrar', () => {
    assert.equal(typeof nnConsole.registerSheet, 'function')
    assert.equal(typeof nnConsole.sheetRegistrar('x', 's'), 'function')
  })
})

// Boots the console and shows the model's elements as Navigator sheets, where an element's
// custom sheet mounts into its card.
function bootNavigatorSheets(registry) {
  const booted = bootConsole({ sheets: registry })
  openModelSheets(booted.document)
  return booted
}

describe('element sheet tabs', () => {
  it('renders the plain card when no custom sheet matches the concept', () => {
    const registry = nnConsole.createSheetRegistry()
    const { document } = bootNavigatorSheets(registry)
    // No custom sheet: the card body is the generic rows, no strip anywhere.
    assert.equal(document.querySelector('.nn-sheet-tabs'), null)
    const card = document.getElementById('el-ecto-1')
    assert.equal(card.getAttribute('data-nn-component'), 'element-card')
  })

  it('keeps the folded card exactly as the generic card was', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.register({
      id: 'fleet',
      title: 'Fleet sheet',
      unit: 'element',
      concept: 'Fleet',
      order: 90,
      mount(ctx) {
        ctx.container.textContent = 'CUSTOM BODY'
      },
    })
    const { document } = bootNavigatorSheets(registry)
    const card = document.getElementById('el-ecto-1')
    // The head is untouched and is the only thing a folded card shows; the sheet lives in
    // the body (with the unit's canonical address in the footer), so opening the card is
    // what reveals it.
    assert.deepEqual(
      [...card.children].map((child) => child.className.split(' ')[0]),
      ['nn-card-head', 'nn-card-body', 'nn-card-footer'],
    )
    assert.ok(card.querySelector('.nn-card-head [data-ku-kind="element"]'))
    // Folded: only the head is visible. The body exists (it mounts lazily) but the card is
    // not open, so nothing of the sheet is on screen.
    assert.equal(card.getAttribute('data-open'), 'false')
    assert.equal(card.querySelector('.nn-card-head .nn-card-count').textContent, '1 field')
  })

  it('shows the custom sheet first and the generic card as its last tab', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.register({
      id: 'fleet',
      title: 'Fleet sheet',
      unit: 'element',
      concept: 'Fleet',
      order: 90,
      mount(ctx) {
        ctx.container.textContent = 'CUSTOM BODY'
      },
    })
    const { document, res } = bootNavigatorSheets(registry)
    res.elements[0]
    const card = document.getElementById('el-ecto-1')
    card.__mountBody()
    const sheet = card.querySelector('.nn-sheet')
    const tabs = [...sheet.querySelectorAll('.nn-tab')].map(
      (t) => t.getAttribute('aria-label') || t.textContent,
    )
    assert.deepEqual(tabs, ['Generic'], 'one sheet needs no tab of its own')
    assert.equal(sheet.querySelector('[role="tablist"]'), null, 'no tab strip for one sheet')
    const genericTab = sheet.querySelector('.nn-tab[data-sheet-id="generic"]')
    assert.ok(genericTab.classList.contains('nn-sheet-tab-generic'))
    assert.ok(genericTab.querySelector('svg'), 'Generic tab renders as an info icon')
    const custom = sheet.querySelector('.nn-sheet-panel[data-sheet-id="fleet"]')
    assert.ok(custom.classList.contains('active'))
    assert.equal(custom.textContent, 'CUSTOM BODY')
    const generic = sheet.querySelector('.nn-sheet-panel[data-sheet-id="generic"]')
    assert.equal(generic.hidden, true)
    assert.equal(generic.querySelectorAll('.nn-card-desc').length, 1)
    // The info control shows the fields and, pressed again, the sheet.
    assert.equal(genericTab.getAttribute('aria-pressed'), 'false')
    genericTab.click()
    assert.equal(genericTab.getAttribute('aria-pressed'), 'true')
    assert.equal(generic.hidden, false)
    assert.equal(custom.hidden, true)
    genericTab.click()
    assert.equal(genericTab.getAttribute('aria-pressed'), 'false')
    assert.equal(custom.hidden, false)
  })

  it('switches to the generic rows through their tab', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.register({
      id: 'fleet',
      title: 'Fleet sheet',
      unit: 'element',
      concept: 'Fleet',
      order: 90,
      mount(ctx) {
        ctx.container.textContent = 'CUSTOM BODY'
      },
    })
    const { document } = bootNavigatorSheets(registry)
    const card = document.getElementById('el-ecto-1')
    card.__mountBody()
    const sheet = card.querySelector('.nn-sheet')
    sheet.querySelector('.nn-tab[data-sheet-id="generic"]').click()
    const generic = sheet.querySelector('.nn-sheet-panel[data-sheet-id="generic"]')
    assert.equal(generic.hidden, false)
    assert.equal(
      sheet.querySelector('.nn-sheet-panel[data-sheet-id="fleet"]').classList.contains('active'),
      false,
    )
  })

  it('ignores a sheet for another unit or another concept', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.register({
      id: 'scene',
      title: 'Scene sheet',
      unit: 'element',
      concept: 'Scene',
      order: 90,
      mount() {},
    })
    registry.register({
      id: 'field',
      title: 'Field sheet',
      unit: 'field',
      concept: 'Fleet',
      order: 90,
      mount() {},
    })
    const { document } = bootNavigatorSheets(registry)
    assert.equal(document.querySelector('.nn-sheet-tabs'), null)
  })

  it('hands the sheet the element and the same facades a view mounts with', () => {
    const registry = nnConsole.createSheetRegistry()
    let seen = null
    registry.register({
      id: 'fleet',
      title: 'Fleet sheet',
      unit: 'element',
      concept: 'Fleet',
      order: 90,
      mount(ctx) {
        seen = ctx
      },
    })
    const { document } = bootNavigatorSheets(registry)
    document.getElementById('el-ecto-1').__mountBody()
    assert.equal(seen.unitData.id, 'ecto-1')
    assert.equal(seen.unitData.concept, 'Fleet')
    assert.equal(typeof seen.store.propose, 'function')
    assert.equal(typeof seen.store.drafts, 'function')
    assert.equal(typeof seen.openModal, 'function')
    assert.equal(typeof seen.changeset.count, 'function')
  })

  it('reports a custom sheet that cannot mount and keeps the tabs usable', () => {
    const registry = nnConsole.createSheetRegistry()
    registry.register({
      id: 'boom',
      title: 'Boom',
      unit: 'element',
      concept: 'Fleet',
      order: 90,
      mount() {
        throw new Error('boom')
      },
    })
    const { document } = bootNavigatorSheets(registry)
    const card = document.getElementById('el-ecto-1')
    card.__mountBody()
    const panel = card.querySelector('.nn-sheet-panel[data-sheet-id="boom"]')
    assert.match(panel.textContent, /failed to mount: boom/)
    const genericTab = card.querySelector('.nn-tab[data-sheet-id="generic"]')
    assert.equal(genericTab.getAttribute('aria-label'), 'Generic')
    assert.ok(genericTab.querySelector('svg'))
  })

  describe('model sheet tabs', () => {
    const MODEL = {
      meta: {
        title: 'Sheet Domain',
        modelId: 'sheet-domain',
        models: [
          {
            id: 'series-a',
            title: 'Series A',
            blueprint: 'content',
            declaredConcepts: ['Series'],
            elementCount: 1,
          },
        ],
      },
      elements: [
        {
          id: 'series-a@one',
          modelId: 'series-a',
          concept: 'Series',
          name: 'One',
          description: 'One model element.',
          fields: { status: 'draft' },
        },
      ],
      matrices: [],
    }

    it('mounts a custom model sheet on the Navigator model card with Generic last', () => {
      const registry = nnConsole.createSheetRegistry()
      let seen = null
      registry.register({
        id: 'model-insight',
        title: 'Insight',
        unit: 'model',
        concept: 'content',
        order: 50,
        mount(ctx) {
          seen = ctx
          ctx.container.textContent = 'MODEL SHEET ' + ctx.unitData.id
        },
      })
      const { dom, document } = bootConsole({
        model: MODEL,
        schema: { concepts: [{ name: 'Series' }] },
        sheets: registry,
        url: 'http://localhost/#navigator',
      })
      document.querySelector('#nn-tab-navigator [data-navigator-model="series-a"]').click()
      const card = document.querySelector('#nn-tab-navigator [data-nn-model-card="series-a"]')
      assert.ok(card, 'renders the model as a shared card')
      assert.ok(card.querySelector('[data-navigator-blueprint-chip]'))
      const tabs = [...card.querySelectorAll('.nn-tab')].map(
        (tab) => tab.getAttribute('aria-label') || tab.textContent,
      )
      assert.deepEqual(tabs, ['Generic'])
      const custom = card.querySelector('.nn-sheet-panel[data-sheet-id="model-insight"]')
      assert.equal(custom.textContent, 'MODEL SHEET series-a')
      assert.equal(seen.unitData.id, 'series-a')
      assert.equal(seen.concept, 'content')
      assert.equal(card.querySelector('.nn-sheet-panel[data-sheet-id="generic"]').hidden, true)
      card.querySelector('.nn-tab[data-sheet-id="generic"]').click()
      const generic = card.querySelector('.nn-sheet-panel[data-sheet-id="generic"]')
      assert.equal(generic.hidden, false)
      assert.match(generic.textContent, /Blueprint/)
      dom.window.close()
    })

    it('renders a plain model card when no model sheet matches the blueprint', () => {
      const registry = nnConsole.createSheetRegistry()
      registry.register({
        id: 'model-insight',
        title: 'Insight',
        unit: 'model',
        concept: 'other-blueprint',
        order: 50,
        mount() {},
      })
      const { dom, document } = bootConsole({
        model: MODEL,
        schema: { concepts: [{ name: 'Series' }] },
        sheets: registry,
        url: 'http://localhost/#navigator',
      })
      document.querySelector('#nn-tab-navigator [data-navigator-model="series-a"]').click()
      const card = document.querySelector('#nn-tab-navigator [data-nn-model-card="series-a"]')
      assert.ok(card)
      assert.equal(card.querySelector('.nn-sheet-tabs'), null)
      assert.match(card.textContent, /Blueprint/)
      dom.window.close()
    })
  })

  it('registers first-class custom sheet sections between the main tab and the right-aligned Generic icon', () => {
    const registry = nnConsole.createSheetRegistry()
    let mountedSecond = 0
    registry.register({
      id: 'fleet',
      title: 'Fleet sheet',
      unit: 'element',
      concept: 'Fleet',
      order: 90,
      mount(ctx) {
        ctx.container.textContent = 'MAIN'
        ctx.addSection({
          id: 'history',
          title: 'History (2)',
          mount(panel) {
            mountedSecond++
            panel.textContent = 'HISTORY PANEL'
          },
        })
      },
    })
    const { document } = bootNavigatorSheets(registry)
    const card = document.getElementById('el-ecto-1')
    card.__mountBody()
    const sheet = card.querySelector('.nn-sheet')
    const tabs = [...sheet.querySelectorAll('.nn-tab')].map(
      (t) => t.getAttribute('aria-label') || t.textContent,
    )
    assert.deepEqual(tabs, ['Fleet sheet', 'History (2)', 'Generic'])
    assert.equal(mountedSecond, 0, 'section mounts lazily on first open')
    sheet.querySelector('.nn-tab[data-sheet-id="fleet:history"]').click()
    assert.equal(mountedSecond, 1)
    assert.equal(
      sheet.querySelector('.nn-sheet-panel[data-sheet-id="fleet:history"]').textContent,
      'HISTORY PANEL',
    )
  })
})
