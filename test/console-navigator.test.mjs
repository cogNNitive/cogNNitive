import { it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import { bootConsole } from './helpers/console-boot.mjs'

it('finds and opens a scene through its series and episode hierarchy', () => {
  const model = {
    meta: {
      title: 'Domain',
      modelId: 'domain',
      models: [
        {
          id: 'series-a',
          title: 'Series A',
          storage: { kind: 'instance', concept: 'Series', slug: 'series-a' },
        },
        {
          id: 'series-a/episode-1',
          title: 'Episode 1',
          storage: { kind: 'instance', concept: 'Video', container: 'series-a', slug: 'episode-1' },
        },
        { id: 'other', title: 'Other' },
      ],
    },
    elements: [
      {
        id: 'series-a/episode-1@scene-3',
        slug: 'scene-3',
        name: 'Scene Three',
        concept: 'Scene',
        modelId: 'series-a/episode-1',
        fields: {},
      },
    ],
    matrices: [],
  }
  const { dom, document } = bootConsole({ model, url: 'http://localhost/#navigator' })
  const panel = document.querySelector('#nn-tab-navigator')
  const search = panel.querySelector('[aria-label="Search Navigator"]')
  assert.ok(search)
  search.value = 'Scene Three'
  search.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
  assert.ok(panel.textContent.includes('Series A'))
  assert.ok(panel.textContent.includes('Episode 1'))
  assert.ok(panel.textContent.includes('Scene Three'))
  assert.ok(!panel.textContent.includes('Other'))
  panel.querySelector('[data-navigator-element="series-a/episode-1@scene-3"]').click()
  assert.match(dom.window.location.hash, /element=series-a%2Fepisode-1%40scene-3/)
  assert.ok(panel.querySelector('[data-nn-component="element-card"]'))
  assert.ok(panel.querySelector('button[aria-label="Navigate to Series A"]'))
  const reopened = bootConsole({ model, url: dom.window.location.href })
  assert.ok(reopened.document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]'))
  reopened.dom.window.close()
  dom.window.close()
})

it('opens Navigator from the header and navigates to a model using a reproducible URL', () => {
  const { document, dom } = bootConsole()
  const tab = document.querySelector('[data-tab="navigator"]')
  assert.ok(tab, 'Navigator appears in the view navigation')
  tab.click()
  assert.match(dom.window.location.hash, /^#navigator/)
  const panel = document.querySelector('#nn-tab-navigator')
  assert.ok(panel?.classList.contains('active'))
  assert.equal(panel.querySelector('[data-navigator-level="domain"]').textContent, 'Domain')
  assert.ok(panel.querySelector('[data-navigator-model]'), 'model list is shown')
  assert.equal(
    panel.querySelector('[data-navigator-model] [data-navigator-level]').textContent,
    'Model',
  )
  panel.querySelector('[data-navigator-model]').click()
  assert.match(dom.window.location.hash, /focus=/)
  const concept = [...panel.querySelectorAll('button')].find(
    (button) => button.querySelector('.nn-navigator-row-label')?.textContent === 'Fleet',
  )
  assert.ok(concept)
  concept.click()
  assert.match(dom.window.location.hash, /concept=Fleet/)
  const element = panel.querySelector('[data-element-table-open]')
  assert.ok(element, 'the existing element table opens a row')
  const elementBadge = element.closest('tr').querySelector('[data-ku-kind="element"]')
  assert.ok(elementBadge)
  elementBadge.click()
  assert.match(dom.window.location.hash, /element=ecto-1/)
  assert.ok(panel.querySelector('[data-nn-component="element-card"]'))
  assert.equal(panel.querySelector('[data-navigator-level="element"]').textContent, 'Element')
  const trail = panel.querySelector('nav[aria-label="Navigator ancestors"]')
  assert.ok(trail)
  assert.deepEqual(
    [...trail.querySelectorAll('[data-navigator-level]')].map((badge) => badge.textContent),
    ['Domain', 'Model', 'Concept'],
  )
  assert.equal(trail.querySelectorAll('button.nn-navigator-parent-action').length, 3)
  assert.ok(trail.querySelector('button[aria-label="Navigate to Fleet"] svg'))
  const url = dom.window.location.href
  const reopened = bootConsole({ url })
  assert.ok(reopened.document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]'))
  reopened.dom.window.close()
  dom.window.close()
})

it('follows a cross-model relation and restores the source from a copied link', () => {
  const model = {
    meta: {
      title: 'Domain',
      modelId: 'domain',
      models: [
        { id: 'alpha', title: 'Alpha', conceptNames: ['Thing'] },
        { id: 'beta', title: 'Beta', conceptNames: ['Thing'] },
      ],
    },
    elements: [
      {
        id: 'one',
        name: 'One',
        modelId: 'alpha',
        concept: 'Thing',
        fields: {},
        relations: [{ field: 'next', target: 'beta@two' }],
      },
      { id: 'two', name: 'Two', modelId: 'beta', concept: 'Thing', fields: {} },
    ],
    matrices: [],
  }
  const url = 'http://localhost/#navigator&focus=alpha&concept=Thing&element=one'
  const { dom, document } = bootConsole({ model, url })
  const panel = document.querySelector('#nn-tab-navigator')
  const link = [...panel.querySelectorAll('.nn-navigator-relations-item button')].find((button) =>
    button.textContent.includes('Two'),
  )
  assert.ok(link)
  link.click()
  assert.match(dom.window.location.hash, /focus=beta/)
  const reopened = bootConsole({ model, url: dom.window.location.href })
  const back = [...reopened.document.querySelectorAll('#nn-tab-navigator button')].find((button) =>
    button.textContent.includes('Back'),
  )
  assert.ok(back)
  back.click()
  assert.match(reopened.dom.window.location.hash, /focus=alpha/)
  reopened.dom.window.close()
  dom.window.close()
})

it('lists distributed instances across models and keeps each row model', () => {
  const model = {
    meta: {
      title: 'Domain',
      modelId: 'domain',
      models: [
        { id: 'shelf/one', title: 'One', family: 'library', conceptNames: ['Book'] },
        { id: 'shelf/two', title: 'Two', family: 'library', conceptNames: ['Book'] },
      ],
    },
    elements: [
      { id: 'shelf/one@one', name: 'First', modelId: 'shelf/one', concept: 'Book', fields: {} },
      { id: 'shelf/two@two', name: 'Second', modelId: 'shelf/two', concept: 'Book', fields: {} },
    ],
    matrices: [],
  }
  const schema = { concepts: [{ name: 'Book', storage: { mode: 'distributed' } }] }
  const { dom, document } = bootConsole({
    model,
    schema,
    url: 'http://localhost/#navigator&focus=shelf%2Fone&concept=Book',
  })
  const panel = document.querySelector('#nn-tab-navigator')
  assert.match(panel.textContent, /First/)
  assert.match(panel.textContent, /Second/)
  const search = panel.querySelector('input[type="search"]')
  search.value = 'Second'
  search.dispatchEvent(new dom.window.Event('change'))
  assert.match(dom.window.location.hash, /q=Second/)
  assert.doesNotMatch(panel.textContent, /First/)
  panel.querySelector('[data-element-table-open="shelf/two@two"]').click()
  assert.match(decodeURIComponent(dom.window.location.hash), /focus=shelf\/two/)
  assert.match(decodeURIComponent(dom.window.location.hash), /address=shelf\/two@two/)
  dom.window.close()
})

it('opens the actual Test Lab distributed instance and its root element', () => {
  const html = readFileSync('test/fixtures/testlab/domaiNN_console.html', 'utf8')
  const modelText = /id="nn-model"[^>]*>([^<]*)</.exec(html)[1]
  const schemaText = /id="nn-schema"[^>]*>([^<]*)</.exec(html)[1]
  const model = JSON.parse(inflateRawSync(Buffer.from(modelText.trim(), 'base64')).toString())
  const schema = JSON.parse(schemaText)
  const { dom, document } = bootConsole({
    model,
    schema,
    url: 'http://localhost/#navigator&focus=verify-lineage-1&concept=Procedure+Execution',
  })
  const panel = document.querySelector('#nn-tab-navigator')
  const row = panel.querySelector('[data-element-table-open="verify-lineage-1@verify-lineage-1"]')
  assert.ok(row)
  const field = [...panel.querySelectorAll('button')].find(
    (button) => button.textContent === 'procedure',
  )
  assert.ok(field)
  field.click()
  assert.match(decodeURIComponent(dom.window.location.hash), /field=procedure/)
  assert.match(panel.textContent, /Address of the Procedure/)
  const conceptButton = panel.querySelector('button[aria-label="Navigate to Procedure Execution"]')
  assert.ok(conceptButton)
  conceptButton.click()
  const reopenedRow = panel.querySelector(
    '[data-element-table-open="verify-lineage-1@verify-lineage-1"]',
  )
  assert.ok(reopenedRow)
  reopenedRow.click()
  assert.ok(panel.querySelector('[data-nn-component="element-card"]'))
  assert.match(
    decodeURIComponent(dom.window.location.hash),
    /address=verify-lineage-1@verify-lineage-1/,
  )
  dom.window.close()
})
