// @jsdom — Navigator: one statement per fact on each level, and Files without repeats.
/* global structuredClone */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole } from './helpers/console-boot.mjs'

const MODEL = {
  meta: {
    title: 'D',
    modelId: 'crm',
    domain: { title: 'Sales Domain' },
    models: [{ id: 'crm', title: 'CRM', declaredConcepts: ['Client', 'Deal', 'Empty'] }],
  },
  elements: [
    {
      id: 'crm@acme',
      modelId: 'crm',
      concept: 'Client',
      name: 'Acme',
      fields: { tier: 'gold' },
      relations: [{ target: 'crm@big', field: 'deal' }],
    },
    { id: 'crm@zen', modelId: 'crm', concept: 'Client', name: 'Zen', fields: { tier: 'gold' } },
    { id: 'crm@big', modelId: 'crm', concept: 'Deal', name: 'Big', fields: {} },
  ],
  matrices: [],
  files: {
    inventory: [{ path: 'sources/a.csv', category: 'sources', sidecar: { exists: false } }],
    stats: { sidecarMissingCount: 1 },
    lineage: { 'sources/a.csv': { unitIds: ['crm@acme'] } },
  },
}
MODEL.elements[0].citations = { tier: [{ path: 'sources/a.csv' }] }

const SCHEMA = {
  concepts: [
    {
      name: 'Client',
      fields: [{ name: 'tier', type: 'select', options: ['gold', 'silver'], description: 'Rank.' }],
    },
    { name: 'Deal' },
    { name: 'Empty' },
  ],
}

function boot(hash) {
  const { document } = bootConsole({
    model: structuredClone(MODEL),
    schema: structuredClone(SCHEMA),
    url: 'http://localhost/' + hash,
  })
  return { document, host: document.getElementById('nn-tab-navigator') }
}

const kuLabels = (root, selector) =>
  [...root.querySelectorAll(selector + ' [data-nn-component="ku-unit"]')].map((n) =>
    n.textContent.trim(),
  )

describe('Navigator levels', () => {
  it('lists the concepts of a model as units, empty ones folded away', () => {
    const { host } = boot('#navigator&focus=crm')
    assert.deepEqual(kuLabels(host, '.nn-explorer-concepts > [data-explorer-concept]'), [
      'Client',
      'Deal',
    ])
    const empty = host.querySelector('.nn-explorer-empty-concepts')
    assert.equal(empty.querySelector('summary').textContent, '1 concept without elements')
    assert.deepEqual(kuLabels(empty, '[data-explorer-concept]'), ['Empty'])
    assert.equal(host.querySelector('.nn-explorer-component-pill'), null)
  })

  it('does not repeat on the model card what the sections below list', () => {
    const { host } = boot('#navigator&focus=crm')
    const card = host.querySelector('.nn-model-card')
    assert.match(card.textContent, /Nature/)
    assert.doesNotMatch(card.textContent, /Elements|Concepts/)
  })

  it('opens a concept from its unit', () => {
    const { document, host } = boot('#navigator&focus=crm')
    host.querySelector('[data-explorer-concept="Client"] [data-nn-component="ku-unit"]').click()
    assert.equal(
      document.querySelector('#nn-tab-navigator .nn-breadcrumb-current .nn-breadcrumb-label')
        .textContent,
      'Client',
    )
  })

  it('lists the fields of a concept as units', () => {
    const { host } = boot('#navigator&focus=crm&concept=Client')
    assert.deepEqual(kuLabels(host, '[data-explorer-field]'), ['tier'])
  })

  it('names the level once: no level badge beside the breadcrumb', () => {
    for (const hash of ['#navigator&focus=crm&concept=Client', '#crm@acme']) {
      const { host } = boot(hash)
      assert.equal(host.querySelector('[data-navigator-level]'), null, hash)
    }
  })

  it('shows the field definition and the values in use', () => {
    const { host } = boot('#navigator&focus=crm&concept=Client&field=tier')
    const def = host.querySelector('.nn-explorer-field')
    assert.match(def.textContent, /select/)
    assert.match(def.textContent, /Rank\./)
    assert.match(def.textContent, /silver/)
    assert.deepEqual(
      [...def.querySelectorAll('[data-explorer-value]')].map((n) => n.textContent),
      ['gold · 2'],
    )
  })

  it('has the help button on Browse only', () => {
    assert.ok(boot('#navigator').host.querySelector('[data-explorer-info-btn]'))
    assert.equal(boot('#files').host.querySelector('[data-explorer-info-btn]'), null)
  })
})

describe('Navigator element page', () => {
  it('puts Back at the start of the breadcrumb row', () => {
    const { host } = boot('#navigator&focus=crm&element=crm%40acme&from=%23domain')
    const trail = host.querySelector('.nn-breadcrumb')
    const back = trail.parentElement.firstElementChild
    assert.equal(back.textContent, '\u2190 Back')
    assert.ok(trail.parentElement.classList.contains('nn-trail-row'))
  })

  it('has Connections and no second list of relations', () => {
    const { host } = boot('#crm@acme')
    assert.ok(host.querySelector('details.nn-connections'))
    assert.equal(host.querySelector('[data-navigator-graph]'), null)
  })
})

describe('Concept said once', () => {
  it('leaves the concept off cards and table when the list has one concept', () => {
    const one = boot('#navigator&focus=crm&concept=Client').host
    assert.equal(one.querySelectorAll('.nn-mini [data-ku-kind="section"]').length, 0)
    const table = boot('#navigator&focus=crm&concept=Client&mode=table').host
    assert.ok(![...table.querySelectorAll('th')].some((th) => th.textContent.startsWith('Concept')))
  })

  it('keeps the concept when the list mixes concepts', () => {
    const mixed = boot('#navigator&focus=crm').host
    assert.equal(mixed.querySelectorAll('.nn-mini [data-ku-kind="section"]').length, 3)
    const table = boot('#navigator&focus=crm&mode=table').host
    assert.ok([...table.querySelectorAll('th')].some((th) => th.textContent.startsWith('Concept')))
  })

  it('does not repeat a lone concept filter as a chip under the search box', () => {
    const { document } = boot('#navigator&q=concept%3AClient')
    assert.equal(document.querySelector('#nn-active-filters .nn-active-filter-pill'), null)
    assert.equal(document.getElementById('nn-search').value, 'concept:Client')
  })

  it('keeps the chips when other filters are combined with the concept', () => {
    const { document } = boot('#navigator&q=concept%3AClient%20tier%3Agold')
    assert.equal(document.querySelectorAll('#nn-active-filters .nn-active-filter-pill').length, 2)
  })

  it('names an unknown concept as it was typed', () => {
    const { document } = boot('#navigator&q=concept%3AVisitor')
    assert.match(document.querySelector('#nn-active-filters').textContent, /Concept: Visitor/)
  })
})

describe('Files without repeats', () => {
  it('counts integrity signals as a way to Alerts, with no panel of its own', () => {
    const { host } = boot('#files')
    assert.equal(host.querySelector('.nn-integrity-alert'), null)
    const link = host.querySelector('.nn-files-dashboard a[href="#alerts"]')
    assert.equal(link.textContent, '1 file has an integrity alert.')
  })

  it('drops the reverse lineage that repeats the knowledge units, with a breadcrumb', () => {
    const { host } = boot('#files&path=sources%2Fa.csv')
    const detail = host.querySelector('.nn-files-detail')
    assert.equal(detail.querySelector('.nn-lineage-tier'), null)
    assert.equal(
      detail.querySelector('nav.nn-breadcrumb [aria-current="page"]').textContent,
      'sources/a.csv',
    )
  })
})
