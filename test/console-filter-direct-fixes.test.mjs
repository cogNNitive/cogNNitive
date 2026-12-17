import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, nnConsole, openModelSheets } from './helpers/console-boot.mjs'

const MODEL = {
  meta: { title: 'Filter Lab', modelId: 'filter-lab', modelVersion: 'V_1-0-0' },
  elements: [
    { id: 'a1', concept: 'Alpha', name: 'element 1a', fields: {}, hash: '0'.repeat(16) },
    { id: 'b1', concept: 'Beta', name: 'B', fields: {}, hash: '0'.repeat(16) },
  ],
  matrices: [],
}
const SCHEMA = { concepts: [{ name: 'Alpha' }, { name: 'Beta' }] }

it('treats an empty multivalue field as empty for presence filters', () => {
  const elements = [
    { id: 'empty', fields: { owners: [] } },
    { id: 'filled', fields: { owners: ['Ada'] } },
  ]
  assert.deepEqual(
    nnConsole.filterElements(elements, 'has:owners').map((e) => e.id),
    ['filled'],
  )
  assert.deepEqual(
    nnConsole.filterElements(elements, '!has:owners').map((e) => e.id),
    ['empty'],
  )
})

it('keeps facet alternatives when combining them with an explicit OR group', () => {
  const elements = [
    { id: 'a', concept: 'Alpha', fields: { stage: 'open' } },
    { id: 'b', concept: 'Beta', fields: { stage: 'closed' } },
    { id: 'c', concept: 'Gamma', fields: { stage: 'open' } },
  ]
  const result = nnConsole.filterElements(
    elements,
    'concept:Alpha concept:Beta (stage:open OR stage:closed)',
  )
  assert.deepEqual(
    result.map((e) => e.id),
    ['a', 'b'],
  )
})

it('treats lowercase or as ordinary search text', () => {
  const elements = [
    { id: 'a', name: 'black or white', concept: 'Alpha', fields: {} },
    { id: 'b', name: 'black and white', concept: 'Alpha', fields: {} },
  ]
  assert.deepEqual(
    nnConsole.filterElements(elements, 'black or white').map((e) => e.id),
    ['a'],
  )
})

it('matches concept alternatives by exact name', () => {
  const elements = [
    { id: 'run', concept: 'Run', fields: {} },
    { id: 'step', concept: 'Step Run', fields: {} },
    { id: 'task', concept: 'Task', fields: {} },
  ]
  assert.deepEqual(
    nnConsole.filterElements(elements, 'concept:Run|Task').map((e) => e.id),
    ['run', 'task'],
  )
})

it('filters by exact blueprint with alternatives', () => {
  const elements = [
    { id: 'a', blueprint: 'innovation', fields: {} },
    { id: 'b', blueprint: 'projects', fields: {} },
    { id: 'c', blueprint: 'innovation-extra', fields: {} },
  ]
  assert.deepEqual(
    nnConsole.filterElements(elements, 'blueprint:innovation|projects').map((e) => e.id),
    ['a', 'b'],
  )
})

it('matches model alternatives by identity without matching a longer model id', () => {
  const elements = [
    { id: 'a', modelId: 'alpha', fields: {} },
    { id: 'b', modelId: 'beta', fields: {} },
    { id: 'c', modelId: 'alpha-extra', fields: {} },
  ]
  assert.deepEqual(
    nnConsole.filterElements(elements, 'model:alpha|beta').map((e) => e.id),
    ['a', 'b'],
  )
})

it('does not constrain a hierarchical facet while its value is empty', () => {
  const elements = [{ id: 'a', modelId: 'one', concept: 'Alpha', blueprint: 'projects' }]
  for (const query of ['model:', 'concept:', 'blueprint:']) {
    assert.equal(nnConsole.filterElements(elements, query).length, 1, query)
  }
})

it('filters lifecycle without treating unknown states as active', () => {
  const elements = [
    { id: 'open', lifecycle: { terminal: false }, fields: {} },
    { id: 'closed', lifecycle: { terminal: true }, fields: {} },
    { id: 'unknown', fields: {} },
  ]
  assert.deepEqual(
    nnConsole.filterElements(elements, 'is:active').map((e) => e.id),
    ['open'],
  )
  assert.deepEqual(
    nnConsole.filterElements(elements, 'is:closed').map((e) => e.id),
    ['closed'],
  )
})

it('distinguishes content and structure by model nature', () => {
  const elements = [
    { id: 'content', scope: 'content', fields: {} },
    { id: 'structure', scope: 'structure', fields: {} },
  ]
  assert.deepEqual(
    nnConsole.filterElements(elements, 'scope:structure').map((e) => e.id),
    ['structure'],
  )
})

it('preserves an OR clause when a concept facet is selected', () => {
  const { dom, document } = bootConsole({ model: MODEL, schema: SCHEMA })
  const facets = document.createElement('div')
  const active = document.createElement('div')
  document.body.append(facets, active)
  let query = ''
  nnConsole.renderFilterBar(
    document,
    { meta: MODEL.meta, elements: MODEL.elements, schema: SCHEMA },
    (value) => {
      query = value
    },
    '(stage:open OR stage:closed)',
    null,
    null,
    { facetsHost: facets, activeHost: active },
  )
  const label = [...facets.querySelectorAll('label')].find((item) =>
    item.textContent.includes('Alpha'),
  )
  const checkbox = label.querySelector('input')
  checkbox.checked = true
  checkbox.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
  assert.match(query, /\(stage:open OR stage:closed\)/)
  assert.match(query, /concept:Alpha/)
  dom.window.close()
})

it('preserves an OR clause when the concept facet is cleared', () => {
  const { dom, document } = bootConsole({ model: MODEL, schema: SCHEMA })
  const facets = document.createElement('div')
  document.body.append(facets)
  let query = ''
  nnConsole.renderFilterBar(
    document,
    { meta: MODEL.meta, elements: MODEL.elements, schema: SCHEMA },
    (value) => {
      query = value
    },
    'concept:Alpha (stage:open OR stage:closed)',
    null,
    null,
    { facetsHost: facets },
  )
  facets.querySelector('[title="Clear concepts filter"]').click()
  assert.equal(query, '(stage:open OR stage:closed)')
  dom.window.close()
})

it('shows OR between independently selected concepts', () => {
  const { dom, document } = bootConsole({ model: MODEL, schema: SCHEMA })
  const facets = document.createElement('div')
  const active = document.createElement('div')
  document.body.append(facets, active)
  nnConsole.renderFilterBar(
    document,
    { meta: MODEL.meta, elements: MODEL.elements },
    () => {},
    'concept:Alpha concept:Beta',
    null,
    null,
    { facetsHost: facets, activeHost: active },
  )
  assert.equal(active.querySelector('.nn-op-btn.active')?.textContent, 'OR')
  dom.window.close()
})

it('preserves an OR clause when a text pill is removed', () => {
  const { dom, document } = bootConsole({ model: MODEL, schema: SCHEMA })
  const facets = document.createElement('div')
  const active = document.createElement('div')
  document.body.append(facets, active)
  let query = ''
  nnConsole.renderFilterBar(
    document,
    { meta: MODEL.meta, elements: MODEL.elements },
    (value) => {
      query = value
    },
    'needle (status:open OR status:closed)',
    null,
    null,
    { facetsHost: facets, activeHost: active },
  )
  ;[...active.querySelectorAll('.nn-active-filter-pill')]
    .find((pill) => pill.textContent.includes('needle'))
    .querySelector('.nn-filter-pill-remove')
    .click()
  assert.equal(query, '(status:open OR status:closed)')
  dom.window.close()
})

it('counts concept options against the other filters without excluding alternatives', () => {
  const { dom, document } = bootConsole({ model: MODEL, schema: SCHEMA })
  const facets = document.createElement('div')
  document.body.append(facets)
  const elements = [
    { id: 'a', concept: 'Alpha', fields: { stage: 'open' } },
    { id: 'b', concept: 'Beta', fields: { stage: 'open' } },
    { id: 'c', concept: 'Beta', fields: { stage: 'closed' } },
  ]
  nnConsole.renderFilterBar(
    document,
    { meta: MODEL.meta, elements },
    () => {},
    'concept:Alpha stage:open',
    null,
    null,
    { facetsHost: facets },
  )
  const beta = [...facets.querySelectorAll('label')].find((item) =>
    item.textContent.includes('Beta'),
  )
  assert.match(beta.textContent, /1\s*$/)
  dom.window.close()
})

it('counts model options against the other filters without excluding alternatives', () => {
  const { dom, document } = bootConsole({ model: MODEL, schema: SCHEMA })
  const facets = document.createElement('div')
  document.body.append(facets)
  const elements = [
    { id: 'a', modelId: 'one', concept: 'Alpha', fields: {} },
    { id: 'b', modelId: 'two', concept: 'Alpha', fields: {} },
    { id: 'c', modelId: 'two', concept: 'Beta', fields: {} },
  ]
  const meta = {
    models: [
      { id: 'one', title: 'One', elementCount: 1 },
      { id: 'two', title: 'Two', elementCount: 2 },
    ],
  }
  nnConsole.renderFilterBar(
    document,
    { meta, elements },
    () => {},
    'model:one concept:Alpha',
    null,
    null,
    { facetsHost: facets },
  )
  const two = [...facets.querySelectorAll('label')].find((item) => item.textContent.includes('Two'))
  assert.match(two.textContent, /1\s*$/)
  dom.window.close()
})

it('offers fields only from the selected model and concept', () => {
  const { dom, document } = bootConsole({ model: MODEL, schema: SCHEMA })
  const facets = document.createElement('div')
  document.body.append(facets)
  const elements = [
    { id: 'a', modelId: 'one', concept: 'Alpha', fields: { owner: 'Ada' } },
    { id: 'b', modelId: 'two', concept: 'Beta', fields: { budget: 10 } },
  ]
  nnConsole.renderFilterBar(
    document,
    { meta: MODEL.meta, elements },
    () => {},
    'model:one concept:Alpha',
    null,
    null,
    { facetsHost: facets },
  )
  assert.ok(
    [...facets.querySelectorAll('button')].some((button) => button.textContent.includes('owner')),
  )
  assert.ok(
    ![...facets.querySelectorAll('button')].some((button) => button.textContent.includes('budget')),
  )
  dom.window.close()
})

function setQuery(document, value) {
  const search = document.getElementById('nn-search')
  search.value = value
  search.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }))
}

function click(node) {
  node.dispatchEvent(new node.ownerDocument.defaultView.Event('click', { bubbles: true }))
}

describe('Navigator presentation modes show an empty state when the filter matches nothing', () => {
  for (const mode of ['sheets', 'cards', 'badges', 'table']) {
    it(`${mode} view renders the no-match message`, () => {
      const { document } = bootConsole({ model: MODEL, schema: SCHEMA })
      openModelSheets(document, { mode })
      setQuery(document, 'zzz-no-such-thing')
      assert.match(
        document.getElementById('nn-tab-navigator').textContent,
        /No elements match the current filter\./,
      )
    })
  }
})

describe('removing a free-text pill keeps the other phrases intact', () => {
  it('re-quotes multiword tokens when rebuilding the query', () => {
    const { document } = bootConsole({ model: MODEL, schema: SCHEMA })
    const toolbar = document.querySelector('.nn-toolbar')
    for (const id of ['nn-filter-facets', 'nn-active-filters']) {
      const host = document.createElement('div')
      host.id = id
      toolbar.appendChild(host)
    }
    let next = null
    nnConsole.renderFilterBar(
      document,
      { meta: MODEL.meta, elements: MODEL.elements, schema: SCHEMA },
      (q) => {
        next = q
      },
      '"element 1a" zzz status:draft',
    )
    const pills = [...document.querySelectorAll('#nn-active-filters .nn-active-filter-pill')]
    const zzz = pills.find((p) => p.textContent.includes('zzz'))
    assert.ok(zzz, 'zzz pill rendered')
    click(zzz.querySelector('.nn-filter-pill-remove'))
    assert.equal(next, '"element 1a" status:draft')
  })
})

describe('an unknown is: value is flagged in the active-filter pill', () => {
  function pillFor(query) {
    const { document } = bootConsole({ model: MODEL, schema: SCHEMA })
    const toolbar = document.querySelector('.nn-toolbar')
    for (const id of ['nn-filter-facets', 'nn-active-filters']) {
      const host = document.createElement('div')
      host.id = id
      toolbar.appendChild(host)
    }
    nnConsole.renderFilterBar(
      document,
      { meta: MODEL.meta, elements: MODEL.elements, schema: SCHEMA },
      () => {},
      query,
    )
    return document.querySelector('#nn-active-filters .nn-active-filter-pill[data-filter-key="is"]')
  }

  it('marks is:bogus as unknown', () => {
    const pill = pillFor('is:bogus')
    assert.ok(pill, 'is pill rendered')
    assert.equal(pill.getAttribute('data-filter-invalid'), 'true')
    assert.match(pill.getAttribute('title') || '', /unknown.*draft, reviewed, changed/i)
  })

  it('does not mark valid is: values', () => {
    const pill = pillFor('is:draft')
    assert.ok(pill)
    assert.equal(pill.getAttribute('data-filter-invalid'), null)
  })
})
