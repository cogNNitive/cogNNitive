// @jsdom — an element's connections (one hop away) on its page, and the addresses
// of removed views.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole } from './helpers/console-boot.mjs'

const SCHEMA = {
  concepts: [{ name: 'Client', color: '#2563eb' }, { name: 'Deal' }, { name: 'Metric' }],
  fields: [{ concept: 'Deal', name: 'client', type: 'reference', target_concepts: ['Client'] }],
}

const MODEL = {
  meta: {
    title: 'D',
    modelId: 'crm',
    domain: { title: 'Sales Domain' },
    models: [
      { id: 'crm', title: 'CRM', blueprint: 'business' },
      { id: 'kpi', title: 'KPIs', blueprint: 'metrics' },
    ],
  },
  elements: [
    { id: 'crm@acme', modelId: 'crm', concept: 'Client', name: 'Acme', fields: {} },
    { id: 'crm@globex', modelId: 'crm', concept: 'Client', name: 'Globex', fields: {} },
    { id: 'crm@solo', modelId: 'crm', concept: 'Client', name: 'Solo', fields: {} },
    {
      id: 'crm@d1',
      modelId: 'crm',
      concept: 'Deal',
      name: 'Big deal',
      fields: { client: 'crm@acme', partner: '[[Globex]]' },
    },
    {
      id: 'crm@d2',
      modelId: 'crm',
      concept: 'Deal',
      name: 'Small deal',
      fields: { client: 'acme' },
    },
    {
      id: 'kpi@win',
      modelId: 'kpi',
      concept: 'Metric',
      name: 'Win rate',
      fields: {},
      relations: [{ field: 'deal', target: 'crm@d1' }],
    },
  ],
  matrices: [],
}

function boot(hash) {
  return bootConsole({ model: MODEL, schema: SCHEMA, url: 'http://localhost/' + hash })
}

/** Opens the Connections section of the element page, as a click on its summary does. */
function openConnections(document) {
  const section = document.querySelector('#nn-tab-navigator details.nn-connections')
  section.open = true
  section.dispatchEvent(new document.defaultView.Event('toggle'))
  return section
}

const nodeIds = (section) =>
  [...section.querySelectorAll('.nn-graph-node')].map((g) => g.getAttribute('data-node-id'))

describe('Element connections', () => {
  it('counts the linked elements and draws them around the element, with labelled links', () => {
    const { document } = boot('#crm@d1')
    const section = openConnections(document)
    assert.equal(section.querySelector('summary').textContent, 'Connections (3)')
    assert.deepEqual(nodeIds(section), ['crm@d1', 'crm@acme', 'crm@globex', 'kpi@win'])
    assert.deepEqual(
      [...section.querySelectorAll('.nn-graph-edge-label')].map((l) => l.textContent),
      ['client', 'partner', 'deal'],
    )
  })

  it('follows field addresses and names in both directions', () => {
    const { document } = boot('#crm@acme')
    const section = openConnections(document)
    assert.deepEqual(nodeIds(section), ['crm@acme', 'crm@d1', 'crm@d2'])
  })

  it('opens a neighbour clicked in the drawing', () => {
    const { document } = boot('#crm@d1')
    openConnections(document)
      .querySelector('[data-node-id="crm@acme"]')
      .dispatchEvent(new document.defaultView.Event('click'))
    assert.match(document.defaultView.location.hash, /acme/)
  })

  it('adds no section to an element without links', () => {
    const { document } = boot('#crm@solo')
    assert.ok(document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]'))
    assert.equal(document.querySelector('.nn-connections'), null)
  })
})

describe('Addresses of removed views', () => {
  const active = (document, id) => document.getElementById(id).classList.contains('active')

  it('sends #map to the Schema', () => {
    const { document } = boot('#map')
    assert.ok(active(document, 'nn-tab-metamodel'))
    assert.equal(document.querySelector('.nn-tab[data-tab="map"]'), null)
  })

  it('sends #map with an element to that element in the Navigator', () => {
    const { document } = boot('#map&element=crm%40d1')
    assert.ok(active(document, 'nn-tab-navigator'))
    assert.match(document.defaultView.location.hash, /crm(@|%40)d1/)
    assert.ok(document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]'))
  })

  it('sends #users to the Navigator filtered by User', () => {
    const { document } = boot('#users')
    assert.ok(active(document, 'nn-tab-navigator'))
    assert.equal(document.getElementById('nn-search').value, 'concept:User')
  })

  it('opens the About dialog for #versions', () => {
    const { document } = boot('#versions')
    assert.match(document.querySelector('#nn-about-dialog').textContent, /About Sales Domain/)
    assert.equal(document.defaultView.location.hash, '')
  })
})
