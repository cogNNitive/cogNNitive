// The Knowledge view shows content; the Structure view shows the declared collections.
// Both read the same `meta.models[]` slice and keep the explorer's cards and filters,
// so the split is the blueprint's own `nature` declaration and nothing else.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bootConsole } from './helpers/console-boot.mjs'
import { modelOf } from './helpers/console-slots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const payload = modelOf(
  readFileSync(join(here, 'fixtures', 'testlab', 'domaiNN_console.html'), 'utf8'),
)

const structuralIds = new Set(payload.meta.models.filter((m) => m.structure).map((m) => m.id))
const contentIds = new Set(payload.meta.models.filter((m) => !m.structure).map((m) => m.id))
const structuralElements = payload.elements.filter((e) => structuralIds.has(e.modelId))
const contentElements = payload.elements.filter((e) => contentIds.has(e.modelId))

/** The element ids the explorer is currently showing, from the rendered cards. */
function cardIds(document) {
  return [...document.querySelectorAll('#nn-content [data-nn-component="element-card"]')].map((c) =>
    c.getAttribute('data-element-id'),
  )
}

// The `changes` collection's element ids carry no `<model>@` prefix, so the card id maps
// back to its model through the payload itself.
const modelByElementId = new Map(payload.elements.map((e) => [e.id, e.modelId]))
const modelOfCard = (id) => modelByElementId.get(id)
const tab = (document, id) => document.querySelector('.nn-view-tab[data-tab="' + id + '"]')

function bootOnFixture() {
  return bootConsole({ model: payload })
}

describe('Knowledge shows content, Structure shows the declared collections', () => {
  it('the fixture has both halves, so the split is measurable', () => {
    assert.ok(structuralElements.length > 0, 'the TestLab holds structural units')
    assert.ok(contentElements.length > 0, 'the TestLab holds content units')
    assert.equal(structuralElements.length + contentElements.length, payload.elements.length)
  })

  it('Knowledge renders no card of changes, procedures or executions', () => {
    const { document } = bootOnFixture()
    const ids = cardIds(document)

    assert.equal(ids.length, contentElements.length, 'every content unit is rendered')
    for (const id of ids) {
      assert.ok(contentIds.has(modelOfCard(id)), `Knowledge must not show ${id}`)
    }
    for (const blueprint of ['changes', 'procedures', 'executions']) {
      const leaked = ids.filter((id) => {
        const model = payload.meta.models.find((m) => m.id === modelOfCard(id))
        return model && model.blueprint === blueprint
      })
      assert.deepEqual(leaked, [], `Knowledge must show no ${blueprint} card`)
    }
  })

  it('offers the Structure tab and renders only the declared collections there', () => {
    const { document } = bootOnFixture()
    const button = tab(document, 'structure')
    assert.ok(button, 'the Structure tab exists when a blueprint declares structure')

    button.click()
    const ids = cardIds(document)

    // Execution concepts (Procedure Execution, Step Run) are ceded to the view that
    // owns them: Knowledge drops them, Structure must render every one of them.
    //
    // The explorer mounts one RENDER_PAGE-sized window at a time (100 in nn-runtime.js),
    // so a fixture that declares more structural units than a page shows a full page
    // rather than every unit. Both numbers are asserted: a smaller fixture must render
    // all of them, a wider one must fill exactly one page.
    const PAGE = 100
    const expected = Math.min(structuralElements.length, PAGE)
    assert.equal(ids.length, expected, 'Structure renders the whole slice, page by page')
    for (const id of ids) {
      assert.ok(structuralIds.has(modelOfCard(id)), `Structure must not show content unit ${id}`)
    }
    const leaked = ids.filter((id) => contentIds.has(modelOfCard(id)))
    assert.deepEqual(leaked, [], 'Structure must show no content card')
  })

  it('the search filter keeps working on the Structure slice', () => {
    const { document } = bootOnFixture()
    tab(document, 'structure').click()

    const search = document.getElementById('nn-search')
    assert.ok(search, 'the filter bar is available on Structure')
    search.value = 'concept:Change'
    search.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }))

    const ids = cardIds(document)
    const expected = structuralElements.filter((e) => e.concept === 'Change')
    assert.equal(ids.length, expected.length, 'the filter narrows to the Change concept')
    assert.deepEqual(ids.slice().sort(), expected.map((e) => e.id).sort())
  })

  it('switches back to Knowledge without leaving the Structure cards behind', () => {
    const { document } = bootOnFixture()
    tab(document, 'structure').click()
    tab(document, 'explorer').click()

    const ids = cardIds(document)
    assert.equal(ids.length, contentElements.length)
    assert.ok(ids.every((id) => contentIds.has(modelOfCard(id))))
  })

  it('keeps the shared explorer panel active for both tabs', () => {
    const { document } = bootOnFixture()
    const panel = document.getElementById('nn-tab-explorer')

    tab(document, 'structure').click()
    assert.ok(panel.classList.contains('active'), 'Structure shows the shared explorer panel')

    tab(document, 'explorer').click()
    assert.ok(panel.classList.contains('active'), 'Knowledge keeps the same panel active')
  })
})
