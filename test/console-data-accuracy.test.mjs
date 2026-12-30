// @jsdom — what the console states about a domaiNN is true: counts, warnings, recorded
// changes and field values agree with the payload on every surface.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { bootConsole, consoleDir } from './helpers/console-boot.mjs'

const require = createRequire(import.meta.url)
const Studio = require(join(consoleDir, 'studio.js'))

const SCHEMA = {
  concepts: [
    { name: 'Client' },
    { name: 'Artifact' },
    { name: 'Artifact' },
    { name: 'Step' },
    { name: 'Risk' },
  ],
  fields: [
    { concept: 'Client', name: 'manager', type: 'reference' },
    { concept: 'Client', name: 'sources', type: 'string' },
    { concept: 'Client', name: 'sector', type: 'string' },
  ],
}

const MODEL = {
  meta: {
    title: 'Sales Domain',
    modelId: 'crm',
    domain: { title: 'Sales Domain', sourceCount: 2 },
    models: [
      { id: 'crm', title: 'CRM', blueprint: 'business', declaredConcepts: ['Client', 'Risk'] },
      {
        id: 'sop',
        title: 'SOP',
        blueprint: 'procedures',
        structure: 'catalog',
        ownership: 'derived',
        storage: { kind: 'compact' },
      },
      {
        id: 'run-1',
        title: 'run-1',
        blueprint: 'runs',
        structure: 'members',
        storage: { kind: 'instance', concept: 'Procedure Run', slug: 'run-1' },
      },
      { id: 'changes', title: 'Changes', blueprint: 'changes', structure: 'members' },
    ],
    lineageSummary: {
      models: [
        {
          id: 'kNNowledge/crm',
          title: 'kNNowledge/crm',
          total: 1,
          codes: { MODEL_WITHOUT_FILE: 1 },
          acknowledged: 0,
        },
      ],
    },
  },
  elements: [
    {
      id: 'crm@acme',
      slug: 'acme',
      modelId: 'crm',
      concept: 'Client',
      name: 'Acme',
      hash: '0123456789abcdef',
      fields: { manager: '@globex', sources: 'sources/a.md', sector: 'Retail' },
      citations: { sector: [{ path: 'sources/a.md', label: 'a' }] },
      relations: [{ field: 'manager', target: 'crm@globex', targetLabel: 'Globex Corp' }],
      history: [
        {
          id: 'c-07',
          op: 'correction',
          target: 'crm@acme',
          status: 'applied',
          notes: 'Sector corrected',
        },
      ],
    },
    {
      id: 'crm@globex',
      slug: 'globex',
      modelId: 'crm',
      concept: 'Client',
      name: 'Globex Corp',
      fields: {},
    },
    { id: 'sop@s1', modelId: 'sop', concept: 'Step', name: 'S1', fields: {} },
    { id: 'sop@a1', modelId: 'sop', concept: 'Artifact', name: 'A1', fields: {} },
  ],
  matrices: [],
  changes: [],
}

function boot(url) {
  return bootConsole({ model: structuredClone(MODEL), schema: SCHEMA, url })
}

function kpi(document, label) {
  const card = [...document.querySelectorAll('#nn-tab-domain .nn-stat-card')].find(
    (c) => c.querySelector('.nn-stat-label').textContent === label,
  )
  return {
    value: card.querySelector('.nn-stat-value').textContent,
    sub: card.querySelector('.nn-stat-hint').textContent,
  }
}

describe('Overview counts', () => {
  it('calls a concept empty only when no element anywhere uses it', () => {
    const { document } = boot()
    const hint = [...document.querySelectorAll('#nn-tab-domain .nn-summary-attention li')].find(
      (li) => /no elements yet/.test(li.textContent),
    )
    const named = [...hint.querySelectorAll('[data-concept]')].map((n) =>
      n.getAttribute('data-concept'),
    )
    assert.deepEqual(named, ['Risk'])
  })

  it('lists a concept declared by two bluepriNNts once', () => {
    const { document } = boot()
    assert.equal(document.querySelectorAll('#nn-tab-metamodel .nn-schema-concept').length, 4)
  })

  it('counts only instance documents as instances and names the derived ones apart', () => {
    const { document } = boot()
    assert.deepEqual(kpi(document, 'Instances'), { value: '1', sub: 'Procedure Run 1' })
    assert.equal(kpi(document, 'Models').sub, '1 derived document aside')
    assert.equal(document.querySelectorAll('#nn-tab-domain .nn-summary-instance-row').length, 1)
    assert.match(
      document.querySelector('#nn-tab-domain .nn-summary-instances').previousSibling.textContent,
      /1 document\b/,
    )
  })

  it('shows a lineage warning recorded under the file path on that model card', () => {
    const { document } = boot()
    const card = document.querySelector('#nn-tab-domain .nn-summary-model[data-model="crm"]')
    assert.match(card.querySelector('.nn-summary-lineage-warning').textContent, /1 lineage warning/)
  })

  it('refreshes Alerts after warnings are accepted from there', () => {
    const { document } = boot()
    document.querySelector('#nn-domain-subtabs [data-tab="alerts"]').click()
    const alerts = document.querySelector('#nn-tab-alerts')
    alerts.querySelector('[data-nn-action="accept-warnings"]').click()
    document.querySelector('[data-nn-action="confirm-accept-warnings"]').click()
    assert.equal(
      alerts.querySelector('[data-nn-action="accept-warnings"]').textContent,
      'Acceptance queued',
    )
  })
})

describe('Navigator element page', () => {
  it('names the referenced element, shows sources once and keeps field citations', () => {
    const { document } = boot('http://localhost/#navigator&focus=crm&element=crm%40acme')
    const card = document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
    assert.ok(card, 'the element card renders')
    assert.doesNotMatch(card.textContent, /@globex/)
    assert.match(card.textContent, /Globex Corp/)
    assert.equal(card.querySelectorAll('.nn-card-fields [data-field="sources"]').length, 0)
    assert.ok(card.querySelector('[data-nn-component="citation-icon"][data-field="sector"]'))
  })

  it('uses the singular for one element', () => {
    const { document } = bootConsole({
      model: {
        meta: { modelId: 'crm', models: [{ id: 'crm', title: 'CRM' }] },
        elements: [{ id: 'crm@a', modelId: 'crm', concept: 'Client', name: 'A', fields: {} }],
        matrices: [],
      },
      schema: SCHEMA,
      url: 'http://localhost/#navigator',
    })
    const row = document.querySelector('[data-navigator-model="crm"]')
    assert.match(row.textContent, /1 element(?!s)/)
  })
})

describe('Knowledge unit details panel', () => {
  function conceptPanel() {
    const { document } = boot()
    document
      .querySelector('#nn-tab-domain .nn-summary-concept-ref[data-concept="Client"] [data-ku-more]')
      .click()
    let panel = document.querySelector('[data-nn-component="ku-info-panel"]')
    if (!panel) {
      document.querySelector('[data-ku-action="info"]').click()
      panel = document.querySelector('[data-nn-component="ku-info-panel"]')
    }
    return panel
  }

  it('lists the recorded changes of the unit and offers no tab without data', () => {
    const panel = conceptPanel()
    const tabs = [...panel.querySelectorAll('[data-nn-tab]')].map((b) => b.dataset.nnTab)
    assert.deepEqual(tabs, ['view', 'history'])
    const history = panel.querySelector('[data-tab="history"]')
    assert.ok(history.querySelector('[data-nn-component="change-history"]'))
    assert.match(history.textContent, /Sector corrected/)
  })
})

describe('Mini cards', () => {
  it('never nests a button inside a button and opens from a keyboard reachable control', () => {
    const { document } = boot('http://localhost/#navigator&focus=crm&concept=Client')
    const mini = document.querySelector('#nn-tab-navigator [data-element-id="crm@acme"]')
    assert.ok(mini)
    assert.equal(mini.tagName, 'DIV')
    assert.equal(mini.querySelectorAll('button button').length, 0)
    const open = mini.querySelector('button.nn-mini-open')
    assert.equal(open.getAttribute('aria-label'), 'Open Acme')
    open.click()
    assert.match(document.defaultView.location.hash, /acme/)
  })
})

describe('A domaiNN without users', () => {
  it('names the users document with two capital Ns', () => {
    const { document } = boot('http://localhost/#users')
    const panel = document.querySelector('#nn-tab-navigator')
    assert.match(panel.textContent, /kNNowledge\/users_NN\.md/)
    assert.doesNotMatch(panel.textContent, /kNNNowledge/)
  })
})

describe('renderGraph edge labels', () => {
  it('stacks the labels of edges between the same two nodes, above the nodes', () => {
    const { window } = new JSDOM('<!doctype html><div id="h"></div>')
    const host = window.document.getElementById('h')
    Studio.renderGraph(host, {
      width: 400,
      height: 200,
      nodes: [
        { id: 'a', x: 50, y: 100 },
        { id: 'b', x: 350, y: 100 },
      ],
      edges: [
        { source: 'a', target: 'b', label: 'owner' },
        { source: 'b', target: 'a', label: 'sibling' },
      ],
    })
    const ys = [...host.querySelectorAll('.nn-graph-edge-label text')].map((t) =>
      Number(t.getAttribute('y')),
    )
    assert.equal(ys.length, 2)
    assert.ok(Math.abs(ys[0] - ys[1]) >= 16, `labels overlap: ${ys}`)
    const layers = [...host.querySelector('svg').children].map((g) => g.getAttribute('class'))
    assert.ok(layers.indexOf('nn-graph-edge-labels') > layers.indexOf('nn-graph-nodes'))
  })
})
