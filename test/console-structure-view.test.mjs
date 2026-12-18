// Navigator's Content scope shows content; its Structure scope shows the declared
// collections. Both read the same `meta.models[]` slice and keep the shared filters, so the
// split is the blueprint's own `nature` declaration and nothing else.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { bootConsole, consoleDir } from './helpers/console-boot.mjs'
import { modelOf } from './helpers/console-slots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
// The model as the browser holds it after decode: the `Change` units are built from the
// embedded ledger then, not shipped as elements.
const nnUI = createRequire(import.meta.url)(join(consoleDir, 'ui-kit.js'))
const payload = nnUI.expandLedger(
  modelOf(readFileSync(join(here, 'fixtures', 'testlab', 'domaiNN_console.html'), 'utf8')),
)

const structuralIds = new Set(payload.meta.models.filter((m) => m.structure).map((m) => m.id))
const contentIds = new Set(payload.meta.models.filter((m) => !m.structure).map((m) => m.id))
const structuralElements = payload.elements.filter((e) => structuralIds.has(e.modelId))
const contentElements = payload.elements.filter((e) => contentIds.has(e.modelId))

// The `changes` collection's element ids carry no `<model>@` prefix, so the card id maps
// back to its model through the payload itself.
const modelByElementId = new Map(payload.elements.map((e) => [e.id, e.modelId]))
const modelOfCard = (id) => modelByElementId.get(id)

/** The element ids Navigator is currently showing, from the rendered cards. */
function cardIds(document) {
  return [...document.querySelectorAll('#nn-tab-navigator [data-nn-component="element-card"]')].map(
    (c) => c.getAttribute('data-element-id'),
  )
}

/** The model rows Navigator lists at the domain root. */
function modelIds(document) {
  return [...document.querySelectorAll('#nn-tab-navigator [data-navigator-model]')].map((n) =>
    n.getAttribute('data-navigator-model'),
  )
}

function bootOnFixture(hash = '') {
  return bootConsole({ model: payload, url: 'http://localhost/' + hash })
}

describe('Navigator Content shows content, Structure shows the declared collections', () => {
  it('the fixture has both halves, so the split is measurable', () => {
    assert.ok(structuralElements.length > 0, 'the TestLab holds structural units')
    assert.ok(contentElements.length > 0, 'the TestLab holds content units')
    assert.equal(structuralElements.length + contentElements.length, payload.elements.length)
  })

  it('the Content scope lists no collection of changes, procedures or runs', () => {
    const { document } = bootOnFixture('#navigator&scope=content')
    const ids = modelIds(document)

    assert.equal(ids.length, contentIds.size, 'every content model is listed')
    for (const id of ids) assert.ok(contentIds.has(id), `Content must not list ${id}`)
    for (const blueprint of ['changes', 'procedures', 'runs']) {
      const leaked = ids.filter((id) => {
        const model = payload.meta.models.find((m) => m.id === id)
        return model && model.blueprint === blueprint
      })
      assert.deepEqual(leaked, [], `Content must list no ${blueprint} collection`)
    }
  })

  it('the Structure scope lists only the declared collections', () => {
    const { document } = bootOnFixture('#navigator&scope=structure')
    const ids = modelIds(document)

    // Contained collections are reached through their parent, so the root lists the top ones.
    assert.ok(ids.length > 0 && ids.length <= structuralIds.size, 'declared collections are listed')
    for (const id of ids) assert.ok(structuralIds.has(id), `Structure must not list ${id}`)
    assert.deepEqual(
      ids.filter((id) => contentIds.has(id)),
      [],
      'Structure must list no content model',
    )
  })

  it('the search filter keeps working on the Structure slice', () => {
    const { document } = bootOnFixture('#navigator&scope=structure&mode=sheets')
    const search = document.getElementById('nn-search')
    assert.ok(search, 'the filter bar is available on Structure')
    search.value = 'concept:Change'
    search.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }))

    const ids = cardIds(document)
    const expected = structuralElements.filter((e) => e.concept === 'Change')
    assert.equal(ids.length, expected.length, 'the filter narrows to the Change concept')
    assert.deepEqual(ids.slice().sort(), expected.map((e) => e.id).sort())
    for (const id of ids) assert.ok(structuralIds.has(modelOfCard(id)), `${id} is structural`)
  })

  it('switches back to Content without leaving the Structure collections behind', () => {
    const { document } = bootOnFixture('#navigator&scope=structure')
    const contentButton = [...document.querySelectorAll('#nn-tab-navigator .nn-viewmode-btn')].find(
      (b) => b.textContent === 'Content',
    )
    assert.ok(contentButton, 'the scope switch offers Content')
    contentButton.click()

    const ids = modelIds(document)
    assert.equal(ids.length, contentIds.size)
    assert.ok(ids.every((id) => contentIds.has(id)))
  })

  it('keeps one Navigator panel active for every scope', () => {
    const { document } = bootOnFixture('#navigator&scope=structure')
    const panel = document.getElementById('nn-tab-navigator')
    assert.ok(panel.classList.contains('active'), 'Structure shows the Navigator panel')
    assert.equal(
      document.querySelector('.nn-view-tab[data-tab="structure"]'),
      null,
      'no tab of its own',
    )

    const legacy = bootOnFixture('#structure')
    assert.ok(
      legacy.document.getElementById('nn-tab-navigator').classList.contains('active'),
      'the legacy #structure link lands in Navigator',
    )
  })
})
