// @jsdom — the Domain tab: the domaiNN at a glance for someone who does not know it.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { bootConsole, consoleDir, nnConsole } from './helpers/console-boot.mjs'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))

const SCHEMA = {
  concepts: [{ name: 'Client', color: '#2563eb' }, { name: 'Deal' }, { name: 'Risk' }],
  fields: [
    { concept: 'Client', name: 'sector', type: 'string' },
    { concept: 'Client', name: 'owner', type: 'string' },
    { concept: 'Deal', name: 'amount', type: 'number' },
    { concept: 'Deal', name: 'stage', type: 'select' },
  ],
}

const MODEL = {
  meta: {
    title: 'Sales Domain',
    modelId: 'crm',
    domain: { title: 'Sales Domain', modelCount: 3, sourceCount: 4 },
    models: [
      {
        id: 'crm',
        title: 'CRM',
        blueprint: 'business',
        elementCount: 3,
        conceptNames: ['Client', 'Deal'],
        declaredConcepts: ['Client', 'Deal', 'Risk'],
      },
      {
        id: 'pipeline',
        title: 'Pipeline',
        blueprint: 'metrics',
        elementCount: 1,
        conceptNames: ['Deal'],
        declaredConcepts: ['Deal'],
      },
      {
        id: 'changes',
        title: 'Changes',
        blueprint: 'changes',
        elementCount: 1,
        conceptNames: ['Change'],
      },
    ],
  },
  elements: [
    {
      id: 'crm@acme',
      modelId: 'crm',
      concept: 'Client',
      name: 'Acme',
      fields: { sector: 'Retail', owner: 'Ana' },
    },
    { id: 'crm@globex', modelId: 'crm', concept: 'Client', name: 'Globex', fields: { sector: '' } },
    { id: 'crm@d1', modelId: 'crm', concept: 'Deal', name: 'D1', fields: {} },
    { id: 'pipeline@d2', modelId: 'pipeline', concept: 'Deal', name: 'D2', fields: { amount: 10 } },
    { id: 'changes@c1', modelId: 'changes', concept: 'Change', name: 'C1', fields: {} },
  ],
  matrices: [],
  changes: [
    { path: 'changes/a.md', status: 'applied', changes: [] },
    { path: 'changes/b.md', status: 'proposed', changes: [] },
    { path: 'changes/c.md', status: 'proposed', changes: [] },
  ],
}

function boot() {
  return bootConsole({ model: MODEL, schema: SCHEMA })
}

function kpis(document) {
  const out = {}
  document.querySelectorAll('#nn-tab-domain .nn-kpi-card').forEach((card) => {
    out[card.querySelector('.kpi-label').textContent] = card.querySelector('.kpi-value').textContent
  })
  return out
}

describe('Domain tab', () => {
  it('shows local diagnostics in Alerts, persists acknowledgements in changesets, and reactivates changed fingerprints', () => {
    const item = { status: 'invalid', name: 'model', detail: 'Missing required field' }
    const model = {
      ...MODEL,
      meta: {
        ...MODEL.meta,
        preflight: {
          scope: 'local-snapshot',
          items: [item],
        },
      },
    }
    const { document } = bootConsole({ model, schema: SCHEMA })
    assert.equal(document.querySelector('.nn-summary-diagnostics'), null)
    const alertsTab = document.querySelector('#nn-domain-subtabs [data-tab="alerts"]')
    assert.ok(alertsTab)
    alertsTab.click()
    const alerts = document.querySelector('#nn-tab-alerts')
    assert.match(alerts.textContent, /Missing required field/)
    alerts.querySelector('button').click()
    const saved = JSON.parse(window.localStorage.getItem('nn-console:v4:crm'))
    assert.equal(saved.drafts[0].kind, 'domain_alert_ack')
    assert.equal(saved.drafts[0].target, 'crm')

    const fingerprint = JSON.stringify([item.status, item.name, item.detail])
    const applied = {
      ...model,
      changes: [
        {
          path: 'changes/ack_alert_NN.md',
          status: 'applied',
          applied_at: '2026-12-12T12:00:00.000Z',
          changes: [
            {
              id: 'c-01',
              op: 'comment',
              target: 'crm',
              status: 'applied',
              notes: 'Domain diagnostic acknowledgement: ' + encodeURIComponent(fingerprint),
            },
          ],
        },
      ],
    }
    const acknowledged = bootConsole({ model: applied, schema: SCHEMA }).document
    acknowledged.querySelector('#nn-domain-subtabs [data-tab="alerts"]').click()
    assert.match(
      acknowledged.querySelector('#nn-tab-alerts').textContent,
      /Acknowledged in changeset c-01/,
    )

    const changed = {
      ...model,
      meta: {
        ...model.meta,
        preflight: {
          scope: 'local-snapshot',
          items: [{ ...item, detail: 'Missing two required fields' }],
        },
      },
      changes: applied.changes,
    }
    const reactivated = bootConsole({ model: changed, schema: SCHEMA }).document
    reactivated.querySelector('#nn-domain-subtabs [data-tab="alerts"]').click()
    const activeAlerts = reactivated.querySelector('#nn-tab-alerts')
    assert.match(activeAlerts.textContent, /Missing two required fields/)
    assert.match(activeAlerts.textContent, /Queue acknowledgement/)
  })
  it('is the first tab of the core band', () => {
    const { document } = boot()
    const tabs = [...document.querySelectorAll('.nn-view-tab')].map((b) => b.dataset.tab)
    assert.equal(tabs[0], 'domain')
    assert.equal(document.querySelector('.nn-view-tab[data-tab="domain"]').textContent, 'Domain')
    assert.ok(tabs.indexOf('metamodel') > 0)
  })

  it('counts content only in Elements and names the derived documents apart (#948)', () => {
    // The changes ledger and the procedure catalogs are derived documents: the exporter
    // fabricates them, so counting their elements makes the number follow the change
    // history instead of the model.
    const model = {
      ...MODEL,
      meta: {
        ...MODEL.meta,
        models: [
          ...MODEL.meta.models,
          {
            id: 'usage_procedures',
            title: 'Usage procedures',
            blueprint: 'procedures',
            elementCount: 2,
            conceptNames: ['Procedure'],
            ownership: 'derived',
          },
        ],
      },
      elements: [
        ...MODEL.elements,
        {
          id: 'usage@p1',
          modelId: 'usage_procedures',
          concept: 'Procedure',
          name: 'P1',
          fields: {},
        },
        {
          id: 'usage@p2',
          modelId: 'usage_procedures',
          concept: 'Procedure',
          name: 'P2',
          fields: {},
        },
      ],
    }
    const { document } = bootConsole({ model, schema: SCHEMA })

    assert.equal(kpis(document).Elements, '4', 'only the content elements count')

    const card = [...document.querySelectorAll('#nn-tab-domain .nn-kpi-card')].find(
      (c) => c.querySelector('.kpi-label').textContent === 'Elements',
    )
    assert.match(card.querySelector('.kpi-sub').textContent, /3 in derived documents/)
  })

  it('shows the domaiNN in numbers, leaving the change log out of models and elements', () => {
    const { document } = boot()
    assert.deepEqual(kpis(document), {
      Models: '2',
      Instances: '0',
      Concepts: '3',
      Elements: '4',
      Sources: '4',
      'Pending changes': '2',
      'Fields filled': '38%',
    })
  })

  it('has one card per model with its bluepriNNt, size and completeness', () => {
    const { document } = boot()
    const cards = [...document.querySelectorAll('#nn-tab-domain .nn-summary-model')]
    assert.deepEqual(
      cards.map((c) => [
        c.querySelector('.nn-summary-model-title').textContent,
        c.querySelector('.nn-summary-model-blueprint').textContent,
        c.querySelector('.nn-summary-model-stats').textContent,
      ]),
      [
        ['CRM', 'business', '3 elements · 2 concepts · 33% fields filled'],
        ['Pipeline', 'metrics', '1 element · 1 concept · 50% fields filled'],
      ],
    )
  })

  it('lists what to look at: empty concepts, thin concepts and pending changes', () => {
    const { document } = boot()
    const items = [...document.querySelectorAll('#nn-tab-domain .nn-summary-attention li')].map(
      (li) => li.textContent,
    )
    assert.deepEqual(items, [
      'Risk has no elements yet.',
      'Deal: only 25% of its fields are filled.',
      '2 changes are waiting for review.',
    ])
  })

  it('names every empty concept in one hint', () => {
    const schema = { ...SCHEMA, concepts: [...SCHEMA.concepts, { name: 'Lead' }, { name: 'Task' }] }
    const { document } = bootConsole({ model: MODEL, schema })
    const first = document.querySelector('#nn-tab-domain .nn-summary-attention li')
    assert.equal(first.textContent, 'Risk, Lead and Task have no elements yet.')
    assert.deepEqual(
      [...first.querySelectorAll('[data-concept]')].map((a) => a.dataset.concept),
      ['Risk', 'Lead', 'Task'],
    )
  })

  it('lists every concept its bluepriNNt declares, empty ones too, with their counts', () => {
    const { document } = boot()
    const rows = [
      ...document.querySelectorAll(
        '#nn-tab-domain .nn-summary-model[data-model="crm"] .nn-summary-model-legend li',
      ),
    ]
    assert.deepEqual(
      rows.map((li) => [
        li.querySelector('.nn-ku-label').textContent,
        li.querySelector('.nn-summary-count').textContent,
      ]),
      [
        ['Client', '2'],
        ['Deal', '1'],
        ['Risk', '0'],
      ],
    )
    assert.equal(rows[0].querySelector('.nn-summary-dot').style.background, 'rgb(37, 99, 235)')
  })

  it('opens the concept window when a concept on a card is clicked', () => {
    const { document } = boot()
    document
      .querySelector(
        '#nn-tab-domain .nn-summary-model[data-model="crm"] [data-concept="Deal"] .nn-ku',
      )
      .click()
    const dialog = document.querySelector('dialog.nn-ku-info-panel')
    assert.ok(dialog, 'the concept window is open')
    assert.equal(dialog.querySelector('.nn-ku-info-title').textContent, 'Deal')
    assert.equal(dialog.getAttribute('data-nn-address'), 'crm@concept:deal')
  })

  it('opens the concept window when a concept in a hint is clicked', () => {
    const { document } = boot()
    document
      .querySelector('#nn-tab-domain .nn-summary-attention [data-concept="Deal"] .nn-ku')
      .click()
    assert.equal(
      document.querySelector('dialog.nn-ku-info-panel .nn-ku-info-title').textContent,
      'Deal',
    )
  })

  it('opens Knowledge filtered by the model a card names', () => {
    const { document } = boot()
    document
      .querySelector(
        '#nn-tab-domain .nn-summary-model[data-model="pipeline"] .nn-summary-model-open',
      )
      .click()
    assert.equal(document.getElementById('nn-search').value, 'model:pipeline')
  })

  it('explains the vocabulary in the Versions tab, not in the header popover', () => {
    const model = {
      ...MODEL,
      meta: {
        ...MODEL.meta,
        versions: { catalog: 'available', blueprints: [], installation: null },
      },
    }
    const { document } = bootConsole({
      model,
      schema: SCHEMA,
      before: (doc) =>
        doc.body.insertAdjacentHTML(
          'afterbegin',
          '<header class="nn-navbar"><div class="nn-brand"><h1 id="nn-domain-title"></h1><div id="nn-navbar-extra"></div></div></header>',
        ),
    })
    const legends = document.querySelectorAll('.nn-vocab-legend')
    assert.equal(legends.length, 1)
    assert.ok(legends[0].closest('#nn-tab-versions'), 'legend lives in the Versions tab')
    assert.equal(
      document.querySelector('.nn-navbar-info-popover .nn-vocab-legend'),
      null,
      'the glossary left the header popover',
    )
    const text = legends[0].textContent
    for (const term of ['bluepriNNt', 'concept', 'element', 'field'])
      assert.ok(text.includes(term), term)
  })

  it('states the upgrade contract once, in the Versions tab, one line and a link', () => {
    const model = {
      ...MODEL,
      meta: {
        ...MODEL.meta,
        versions: { catalog: 'available', blueprints: [], installation: null },
      },
    }
    const { document } = bootConsole({
      model,
      schema: SCHEMA,
      before: (doc) =>
        doc.body.insertAdjacentHTML(
          'afterbegin',
          '<header class="nn-navbar"><div class="nn-brand"><h1 id="nn-domain-title"></h1><div id="nn-navbar-extra"></div></div></header>',
        ),
    })
    const notes = document.querySelectorAll('.nn-contract-note')
    assert.equal(notes.length, 1, 'the contract note appears once, in the Versions tab')
    assert.ok(notes[0].closest('#nn-tab-versions'), 'the note lives in the Versions tab')
    assert.equal(document.querySelector('.nn-navbar-info-popover .nn-contract-note'), null)
    const text = notes[0].textContent
    assert.ok(/files are yours/i.test(text), 'names the data guarantee')
    assert.ok(/warn/i.test(text), 'says an upgrade warns, never rewrites silently')
    const link = notes[0].querySelector('a')
    assert.ok(link, 'links to the full contract')
    assert.equal(
      link.getAttribute('href'),
      'https://cognnitive.com/documentation/#/content/concepts/upgrade-contract',
    )
    assert.equal(link.getAttribute('target'), '_blank')
    assert.match(link.getAttribute('rel'), /noopener/)
  })

  it('shows the search and filter bar only on Navigator', () => {
    const { document } = boot()
    const toolbar = document.querySelector('.nn-toolbar')
    const tab = (id) => document.querySelector(`.nn-view-tab[data-tab="${id}"]`)
    tab('navigator').click()
    assert.notEqual(toolbar.style.display, 'none')
    tab('domain').click()
    assert.equal(toolbar.style.display, 'none')
    tab('navigator').click()
    assert.notEqual(toolbar.style.display, 'none')
  })

  it('mounts custom model sheets on the domain model card with the summary under Generic', () => {
    const sheets = nnConsole.createSheetRegistry()
    sheets.register({
      id: 'crm-sheet',
      title: 'CRM sheet',
      unit: 'model',
      concept: 'business',
      order: 50,
      mount(ctx) {
        ctx.container.textContent = 'DOMAIN MODEL SHEET'
      },
    })
    const { document } = bootConsole({ model: MODEL, schema: SCHEMA, sheets })
    const card = document.querySelector('#nn-tab-domain .nn-summary-model[data-model="crm"]')
    const tabs = [...card.querySelectorAll('.nn-sheet-tab')].map(
      (tab) => tab.getAttribute('aria-label') || tab.textContent,
    )
    assert.deepEqual(tabs, ['CRM sheet', 'Generic'])
    assert.equal(
      card.querySelector('.nn-sheet-panel[data-sheet-id="crm-sheet"]').textContent,
      'DOMAIN MODEL SHEET',
    )
    const generic = card.querySelector('.nn-sheet-panel[data-sheet-id="generic"]')
    assert.ok(generic.querySelector('.nn-summary-model-legend'), 'summary is the Generic tab body')
    assert.equal(
      document.querySelector(
        '#nn-tab-domain .nn-summary-model[data-model="pipeline"] .nn-sheet-tabs',
      ),
      null,
      'a model with no matching model sheet keeps the plain summary card',
    )
  })

  it('draws each model card as a stacked bar by concept with native DOM track', () => {
    const { document } = boot()
    const bar = document.querySelector(
      '#nn-tab-domain .nn-summary-model[data-model="crm"] .nn-summary-model-chart',
    )
    const track = bar.querySelector('.nn-summary-bar-track')
    assert.ok(track, 'renders a native progress track')
    const segs = Array.from(track.querySelectorAll('.nn-summary-bar-seg'))
    assert.deepEqual(
      segs.map((s) => [s.getAttribute('data-concept'), s.getAttribute('title')]),
      [
        ['Client', 'Client: 2'],
        ['Deal', 'Deal: 1'],
      ],
    )
    assert.ok(
      segs[0].style.background.includes('2563eb') ||
        segs[0].style.background.includes('37, 99, 235'),
    )
  })

  it('still renders its numbers when ECharts is missing', () => {
    const { document } = boot()
    assert.equal(kpis(document).Models, '2')
    assert.equal(document.querySelectorAll('#nn-tab-domain .nn-summary-model').length, 2)
  })

  it('is not shown for a console with no models', () => {
    const { document } = bootConsole()
    assert.equal(document.querySelector('.nn-view-tab[data-tab="domain"]'), null)
  })

  it('is where the domaiNN console lands, unless the URL carries a search', () => {
    const config = { needs: ['feedback-export'], defaultView: 'domain' }
    const active = (document) => document.querySelector('.nn-view-tab.active').dataset.tab
    assert.equal(active(bootConsole({ model: MODEL, schema: SCHEMA, config }).document), 'domain')
    const searched = bootConsole({
      model: MODEL,
      schema: SCHEMA,
      config,
      url: 'http://localhost/#q=Acme',
    })
    assert.equal(active(searched.document), 'navigator')
  })

  it('holds Schema and Map as its sub-tabs instead of top-level tabs', () => {
    const { document } = boot()
    const top = [...document.querySelectorAll('#nn-view-tabs .nn-view-tab')].map(
      (b) => b.dataset.tab,
    )
    assert.ok(top.includes('domain') && top.includes('navigator'), top.join(','))
    assert.ok(
      !top.includes('metamodel') && !top.includes('map') && !top.includes('versions'),
      top.join(','),
    )
    const subnav = document.getElementById('nn-domain-subtabs')
    assert.equal(subnav.getAttribute('aria-label'), 'Domain views')
    const sub = [...subnav.querySelectorAll('.nn-view-tab')]
    assert.deepEqual(
      sub.map((b) => b.dataset.tab),
      ['domain', 'alerts', 'metamodel', 'map', 'users'],
    )
    assert.deepEqual(
      sub.map((b) => b.textContent),
      ['Overview', 'Alerts', 'Schema', 'Map', 'Users'],
    )
  })

  it('keeps Domain lit while a sub-tab shows, and hides the sub-tabs elsewhere', () => {
    const { document } = boot()
    const subnav = document.getElementById('nn-domain-subtabs')
    const topDomain = document.querySelector('#nn-view-tabs .nn-view-tab[data-tab="domain"]')
    subnav.querySelector('[data-tab="metamodel"]').click()
    assert.ok(document.getElementById('nn-tab-metamodel').classList.contains('active'))
    assert.ok(!document.getElementById('nn-tab-domain').classList.contains('active'))
    assert.ok(topDomain.classList.contains('active'), 'Domain stays lit')
    assert.ok(subnav.querySelector('[data-tab="metamodel"]').classList.contains('active'))
    assert.ok(!subnav.querySelector('[data-tab="domain"]').classList.contains('active'))
    assert.equal(subnav.style.display, 'flex')

    document.querySelector('#nn-view-tabs .nn-view-tab[data-tab="navigator"]').click()
    assert.equal(subnav.style.display, 'none')
    assert.ok(!topDomain.classList.contains('active'))
  })

  it('opens a sub-tab from its hash route, with Domain lit', () => {
    const { document } = bootConsole({ model: MODEL, schema: SCHEMA, url: 'http://localhost/#map' })
    assert.ok(document.getElementById('nn-tab-map').classList.contains('active'))
    assert.ok(
      document
        .querySelector('#nn-view-tabs .nn-view-tab[data-tab="domain"]')
        .classList.contains('active'),
    )
    assert.equal(document.getElementById('nn-domain-subtabs').style.display, 'flex')
  })

  it('is the landing tab the whole-domaiNN export asks for', () => {
    const html = readFileSync(join(here, 'fixtures', 'testlab', 'domaiNN_console.html'), 'utf8')
    const config = JSON.parse(/id="nn-config">([\s\S]*?)<\/script>/.exec(html)[1])
    assert.equal(config.defaultView, 'domain')
  })

  it('splits Models and Instances in the KPI row and counts content accurately (#947)', () => {
    const model = {
      meta: {
        title: 'Content Domain',
        modelId: 'domain',
        models: [
          {
            id: 'book-defaults',
            title: 'Book Defaults',
            blueprint: 'testlab',
            storage: { kind: 'compact' },
            elementCount: 5,
          },
          {
            id: 'model-catalog',
            title: 'Model Catalog',
            blueprint: 'testlab',
            storage: { kind: 'compact' },
            elementCount: 3,
          },
          {
            id: 'shelf-1',
            title: 'Shelf 1',
            blueprint: 'testlab',
            storage: { kind: 'instance', concept: 'Shelf', container: null, slug: 'shelf-1' },
            elementCount: 7,
          },
          {
            id: 'shelf-1/ep-1',
            title: 'Ep 1',
            blueprint: 'testlab',
            storage: { kind: 'instance', concept: 'Book', container: 'shelf-1', slug: 'ep-1' },
            elementCount: 13,
          },
          {
            id: 'shelf-1/ep-2',
            title: 'Ep 2',
            blueprint: 'testlab',
            storage: { kind: 'instance', concept: 'Book', container: 'shelf-1', slug: 'ep-2' },
            elementCount: 10,
          },
          {
            id: 'exec-1',
            title: 'Exec 1',
            blueprint: 'runs',
            storage: {
              kind: 'instance',
              concept: 'Procedure Run',
              container: null,
              slug: 'exec-1',
            },
            elementCount: 2,
          },
        ],
      },
      elements: [
        {
          id: 'shelf-1@shelf-1',
          modelId: 'shelf-1',
          concept: 'Shelf',
          slug: 'shelf-1',
          name: 'Shelf 1',
          status: 'published',
        },
        {
          id: 'shelf-1/ep-1@ep-1',
          modelId: 'shelf-1/ep-1',
          concept: 'Book',
          slug: 'ep-1',
          name: 'Ep 1',
          status: 'delivered',
        },
        {
          id: 'shelf-1/ep-2@ep-2',
          modelId: 'shelf-1/ep-2',
          concept: 'Book',
          slug: 'ep-2',
          name: 'Ep 2',
          status: 'draft',
        },
        {
          id: 'exec-1@exec-1',
          modelId: 'exec-1',
          concept: 'Procedure Run',
          slug: 'exec-1',
          name: 'Exec 1',
          fields: { state: 'completed' },
        },
      ],
      changes: [],
    }
    const schema = {
      concepts: [
        {
          name: 'Shelf',
          storage: { mode: 'distributed', placement: 'shelves/{slug}/' },
          declaredBy: { family: 'testlab', name: 'TestLab_V_0-32-7' },
        },
        {
          name: 'Book',
          storage: {
            mode: 'distributed',
            container: 'Shelf',
            placement: 'shelves/{container}/volumes/{slug}/',
          },
          declaredBy: { family: 'testlab', name: 'TestLab_V_0-32-7' },
        },
        {
          name: 'Procedure Run',
          storage: { mode: 'distributed', placement: 'runs/{slug}/' },
          declaredBy: { family: 'runs', name: 'runs_V_0-7-2' },
        },
      ],
    }
    const { document } = bootConsole({ model, schema })
    const kpiElements = kpis(document)
    assert.equal(kpiElements.Models, '2')
    assert.equal(kpiElements.Instances, '4')

    // Subtitle checks
    const modelCard = [...document.querySelectorAll('#nn-tab-domain .nn-kpi-card')].find(
      (c) => c.querySelector('.kpi-label').textContent === 'Models',
    )
    assert.equal(modelCard.querySelector('.kpi-sub').textContent, 'structural documents')

    const instCard = [...document.querySelectorAll('#nn-tab-domain .nn-kpi-card')].find(
      (c) => c.querySelector('.kpi-label').textContent === 'Instances',
    )
    assert.equal(
      instCard.querySelector('.kpi-sub').textContent,
      'Shelf 1 · Book 2 · Procedure Run 1',
    )

    // Section headers
    const sectionHeads = [
      ...document.querySelectorAll('#nn-tab-domain .nn-summary-section-head'),
    ].map((h) => [
      h.querySelector('.nn-summary-section').textContent,
      h.querySelector('.nn-summary-section-meta').textContent,
    ])
    assert.deepEqual(sectionHeads, [
      ['Models', '2 structural documents'],
      ['Instance Models', '4 documents · 3 distributed concepts'],
    ])

    // Instances grouping and nesting
    const rootGroups = [
      ...document.querySelectorAll(
        '#nn-tab-domain .nn-summary-instances > .nn-summary-instance-group',
      ),
    ]
    assert.equal(rootGroups.length, 2, 'Shelf and Procedure Run root groups')

    // Shelf group
    const seriesGroup = rootGroups[0]
    assert.equal(seriesGroup.querySelector('.nn-summary-group-title').textContent, 'Shelf')
    assert.equal(seriesGroup.querySelector('.nn-summary-group-count').textContent, '1 instance')
    assert.equal(
      seriesGroup.querySelector('.nn-summary-group-blueprint').textContent,
      'TestLab_V_0-32-7',
    )

    // Shelf instance row
    const seriesRow = seriesGroup.querySelector('.nn-summary-instance-row[data-model="shelf-1"]')
    assert.ok(seriesRow, 'shelf-1 row exists')
    assert.equal(seriesRow.querySelector('.nn-summary-instance-id').textContent, 'shelf-1')
    assert.equal(seriesRow.querySelector('.nn-summary-instance-elements').textContent, '1 element')
    assert.equal(seriesRow.querySelector('.nn-summary-instance-status').textContent, 'published')
    assert.equal(
      seriesRow.querySelector('.nn-summary-instance-link').getAttribute('href'),
      'artifacts/shelf-1_console/shelf-1_console.html',
    )

    // Nested Book group inside shelf-1
    const nestedVideoGroup = seriesGroup.querySelector('.nn-summary-instance-group--nested')
    assert.ok(nestedVideoGroup, 'nested book group exists inside shelf')
    assert.equal(nestedVideoGroup.querySelector('.nn-summary-group-title').textContent, 'Book')
    assert.equal(
      nestedVideoGroup.querySelector('.nn-summary-group-container').textContent,
      'container: Shelf',
    )
    assert.equal(
      nestedVideoGroup.querySelector('.nn-summary-group-count').textContent,
      '2 instances',
    )

    // Book instance rows
    const ep1Row = nestedVideoGroup.querySelector(
      '.nn-summary-instance-row[data-model="shelf-1/ep-1"]',
    )
    assert.ok(ep1Row, 'ep1 row exists')
    assert.equal(ep1Row.querySelector('.nn-summary-instance-id').textContent, 'shelf-1/ep-1')
    assert.equal(ep1Row.querySelector('.nn-summary-instance-status').textContent, 'delivered')

    const ep2Row = nestedVideoGroup.querySelector(
      '.nn-summary-instance-row[data-model="shelf-1/ep-2"]',
    )
    assert.ok(ep2Row, 'ep2 row exists')
    assert.equal(ep2Row.querySelector('.nn-summary-instance-status').textContent, 'draft')
  })

  it('handles edge case 1: distributed blueprint with 0 instances renders collapsed group (#947)', () => {
    const model = {
      meta: {
        title: 'Empty Domain',
        modelId: 'domain',
        models: [
          {
            id: 'settings',
            title: 'Settings',
            blueprint: 'base',
            storage: { kind: 'compact' },
            elementCount: 1,
          },
        ],
      },
      elements: [
        { id: 'settings@cfg', modelId: 'settings', concept: 'Setting', slug: 'cfg', name: 'Cfg' },
      ],
      changes: [],
    }
    const schema = {
      concepts: [
        { name: 'Setting' },
        {
          name: 'CustomInstance',
          storage: { mode: 'distributed', placement: 'custom/{slug}/' },
          declaredBy: { family: 'custom', name: 'custom_V_1-0-0' },
        },
      ],
    }
    const { document } = bootConsole({ model, schema })
    const group = document.querySelector('#nn-tab-domain .nn-summary-instance-group')
    assert.ok(group, 'group exists')
    assert.equal(group.hasAttribute('open'), false, 'group with 0 instances is collapsed')
    assert.equal(group.querySelector('.nn-summary-group-title').textContent, 'CustomInstance')
    assert.equal(group.querySelector('.nn-summary-group-count').textContent, '0 instances')
    assert.equal(group.querySelector('.nn-summary-group-blueprint').textContent, 'custom_V_1-0-0')
  })

  it('handles edge case 2: PLACEMENT_MISMATCH renders in Unplaced instances group with a warning (#947)', () => {
    const model = {
      meta: {
        title: 'Misplaced Domain',
        modelId: 'domain',
        models: [
          {
            id: 'cfg',
            title: 'Cfg',
            blueprint: 'base',
            storage: { kind: 'compact' },
            elementCount: 1,
          },
          {
            id: 'lost-ep',
            title: 'Lost Ep',
            blueprint: 'testlab',
            storage: {
              kind: 'instance',
              concept: 'Book',
              container: null,
              slug: 'lost-ep',
              placement: 'PLACEMENT_MISMATCH',
            },
            elementCount: 3,
          },
        ],
      },
      elements: [
        {
          id: 'lost-ep@lost-ep',
          modelId: 'lost-ep',
          concept: 'Book',
          slug: 'lost-ep',
          name: 'Lost Ep',
          status: 'draft',
        },
      ],
      changes: [],
    }
    const schema = {
      concepts: [
        {
          name: 'Shelf',
          storage: { mode: 'distributed', placement: 'shelves/{slug}/' },
          declaredBy: { family: 'testlab' },
        },
        {
          name: 'Book',
          storage: {
            mode: 'distributed',
            container: 'Shelf',
            placement: 'shelves/{container}/volumes/{slug}/',
          },
          declaredBy: { family: 'testlab' },
        },
      ],
    }
    const { document } = bootConsole({ model, schema })
    const warnGroup = document.querySelector('#nn-tab-domain .nn-summary-instance-group--warning')
    assert.ok(warnGroup, 'unplaced warning group exists')
    assert.ok(warnGroup.hasAttribute('open'), 'warning group is open')
    assert.equal(
      warnGroup.querySelector('.nn-summary-group-title').textContent,
      'Unplaced instances',
    )
    assert.equal(warnGroup.querySelector('.nn-summary-group-count').textContent, '1 instance')
    const row = warnGroup.querySelector('.nn-summary-instance-row[data-model="lost-ep"]')
    assert.ok(row, 'lost-ep row is in unplaced group')
    assert.ok(
      row.querySelector('.nn-summary-instance-warning-badge'),
      'row carries placement mismatch badge',
    )
  })

  it('handles edge case 3: compact model holding distributed elements renders warning (#947)', () => {
    const model = {
      meta: {
        title: 'Mixed Domain',
        modelId: 'domain',
        models: [
          {
            id: 'mixed-model',
            title: 'Mixed Model',
            blueprint: 'base',
            conceptNames: ['Book'],
            storage: { kind: 'compact', problem: 'mixed' },
            elementCount: 2,
          },
        ],
      },
      elements: [
        { id: 'mixed-model@v1', modelId: 'mixed-model', concept: 'Book', slug: 'v1', name: 'V1' },
      ],
      changes: [],
    }
    const schema = {
      concepts: [{ name: 'Book', storage: { mode: 'distributed', placement: 'books/{slug}/' } }],
    }
    const { document } = bootConsole({ model, schema })
    const card = document.querySelector(
      '#nn-tab-domain .nn-summary-model[data-model="mixed-model"]',
    )
    assert.ok(card, 'mixed-model card exists')
    const warn = card.querySelector('.nn-summary-model-warning')
    assert.ok(warn, 'card carries mixed storage warning')
    assert.match(warn.textContent, /Holds distributed elements \(mixed storage\)/)
  })

  it('handles edge case 4: console scoped to a model shows single group with no section headers (#947)', () => {
    const model = {
      meta: {
        title: 'Scoped Domain',
        modelId: 'domain',
        consoleScope: { models: ['crm'] },
        models: [
          {
            id: 'crm',
            title: 'CRM',
            blueprint: 'business',
            storage: { kind: 'compact' },
            elementCount: 3,
          },
          {
            id: 'shelf-1',
            title: 'Shelf 1',
            blueprint: 'testlab',
            storage: { kind: 'instance', concept: 'Shelf', slug: 'shelf-1' },
            elementCount: 5,
          },
        ],
      },
      elements: [{ id: 'crm@c1', modelId: 'crm', concept: 'Client', slug: 'c1', name: 'C1' }],
      changes: [],
    }
    const schema = {
      concepts: [{ name: 'Client' }, { name: 'Shelf', storage: { mode: 'distributed' } }],
    }
    const { document } = bootConsole({ model, schema })
    const sectionHeads = document.querySelectorAll('#nn-tab-domain .nn-summary-section-head')
    assert.equal(sectionHeads.length, 0, 'no section headers when scoped to a single model')
    const card = document.querySelector('#nn-tab-domain .nn-summary-model[data-model="crm"]')
    assert.ok(card, 'scoped model card renders directly')
  })

  it('secondary defect: conceptHome resolves to blueprint rather than an instance (#947)', () => {
    const model = {
      meta: {
        title: 'Content Domain',
        modelId: 'domain',
        models: [
          // Instance model comes first
          {
            id: 'shelves/e01',
            title: 'E01',
            blueprint: 'testlab',
            declaredConcepts: ['Shelf', 'Book'],
            conceptNames: ['Book'],
            storage: { kind: 'instance', concept: 'Book', slug: 'e01' },
          },
          {
            id: 'settings',
            title: 'Settings',
            blueprint: 'admin',
            declaredConcepts: ['Config'],
            conceptNames: ['Config'],
            storage: { kind: 'compact' },
          },
        ],
      },
      elements: [
        {
          id: 'shelves/e01@e01',
          modelId: 'shelves/e01',
          concept: 'Book',
          slug: 'e01',
          name: 'E01',
        },
      ],
      changes: [{ path: 'changes/c1.md', status: 'proposed', changes: [] }],
    }
    const schema = {
      concepts: [
        {
          name: 'Book',
          storage: { mode: 'distributed' },
          declaredBy: { family: 'testlab', name: 'TestLab_V_0-32-7' },
        },
        {
          name: 'Shelf',
          storage: { mode: 'distributed' },
          declaredBy: { family: 'testlab', name: 'TestLab_V_0-32-7' },
        },
        { name: 'Config', declaredBy: { family: 'admin', name: 'admin_V_1-0-0' } },
      ],
    }
    const { document } = bootConsole({ model, schema })
    // Attention hint for empty concept 'Shelf': should target specs/testlab, never shelves/e01
    const seriesRef = document.querySelector(
      '#nn-tab-domain .nn-summary-attention [data-concept="Shelf"] .nn-ku',
    )
    assert.ok(seriesRef, 'Shelf badge in attention exists')
    seriesRef.click()
    const dialog = document.querySelector('dialog.nn-ku-info-panel')
    assert.ok(dialog, 'dialog opened')
    const addr = dialog.getAttribute('data-nn-address')
    assert.ok(!addr.startsWith('shelves/e01'), `address "${addr}" must not target the instance`)
    assert.ok(
      addr.includes('specs/testlab') || addr.includes('specs/TestLab'),
      `address "${addr}" targets the blueprint`,
    )
  })
})

describe('Domain tab: blueprint procedures', () => {
  it('lists the blueprint procedures on the first page the console opens', () => {
    const schemaWithProcedures = {
      ...SCHEMA,
      procedures: [
        {
          id: 'usage',
          name: 'Using the Innovation Blueprint',
          path: 'procedures/usage_procedures_NN.md',
          source: 'bluepriNNt:innovation',
          status: 'selected',
        },
        {
          id: 'score-innovation-pipeline',
          name: 'Score Innovation Pipeline',
          path: 'procedures/score_innovation_pipeline_procedures_NN.md',
          source: 'bluepriNNt:innovation',
          status: 'selected',
        },
      ],
    }
    const { document } = bootConsole({ model: MODEL, schema: schemaWithProcedures })
    const domain = document.querySelector('#nn-tab-domain')
    assert.ok(domain, 'domain tab is rendered')
    assert.match(domain.textContent, /Blueprint procedures/)
    assert.match(domain.textContent, /Using the Innovation Blueprint/)
    assert.match(domain.textContent, /Score Innovation Pipeline/)
  })

  it('does not show the blueprint procedures block when the schema carries none', () => {
    const { document } = bootConsole({ model: MODEL, schema: SCHEMA })
    const domain = document.querySelector('#nn-tab-domain')
    assert.doesNotMatch(domain.textContent, /Blueprint procedures/)
  })
})

describe('Users sub-tab', () => {
  const USER_MODEL = {
    meta: {
      title: 'Users Lab',
      domain: { title: 'Users Lab', models: [{ id: 'users', title: 'Users' }] },
      modelId: 'users',
      models: [{ id: 'users', title: 'Users', blueprint: 'users' }],
    },
    elements: [
      {
        id: 'users@lucas',
        slug: 'lucas',
        concept: 'User',
        name: 'Lucas Cervera',
        modelId: 'users',
        blueprint: 'users',
        fields: { role: 'admin', steward_of: ['blueprint:innovation'] },
      },
      {
        id: 'users@ana',
        slug: 'ana',
        concept: 'User',
        name: 'Ana Ruiz',
        modelId: 'users',
        blueprint: 'users',
        fields: { role: 'member' },
      },
    ],
  }
  const USER_SCHEMA = { concepts: [{ name: 'User' }] }

  it('places the Users sub-tab right before Versions', () => {
    const { document } = boot()
    const sub = [...document.querySelectorAll('#nn-domain-subtabs .nn-view-tab')].map(
      (b) => b.dataset.tab,
    )
    const iUsers = sub.indexOf('users')
    assert.ok(iUsers >= 0, sub.join(','))
    const next = sub.slice(iUsers + 1)
    // Users sits to the right of the other domain sub-tabs, before Versions when present.
    if (sub.includes('versions')) assert.equal(next[0], 'versions', sub.join(','))
  })

  it('explains how to create users and shows the AI prompt when there are none', () => {
    const { document } = boot()
    const host = document.getElementById('nn-tab-users')
    assert.match(host.textContent, /No users yet/)
    assert.match(host.textContent, /users bluepriNNt/)
    const pre = host.querySelector('[data-nn="users-prompt"]')
    assert.ok(pre, 'the AI prompt is offered')
    assert.match(pre.textContent, /users bluepriNNt/)
  })

  it('lists the domaiNN users as element sheets with role and curated area', () => {
    const { document } = bootConsole({ model: USER_MODEL, schema: USER_SCHEMA })
    const host = document.getElementById('nn-tab-users')
    const cards = [...host.querySelectorAll('.nn-card[data-nn-user]')]
    assert.equal(cards.length, 2)
    const lucas = host.querySelector('.nn-card[data-nn-user="lucas"]')
    assert.equal(lucas.getAttribute('data-nn-component'), 'element-card')
    assert.match(lucas.textContent, /Lucas Cervera/)
    assert.match(lucas.textContent, /admin/)
    assert.match(lucas.textContent, /blueprint:innovation/)
    assert.match(host.querySelector('.nn-card[data-nn-user="ana"]').textContent, /Ana Ruiz/)
    assert.match(host.textContent, /2 users in this domaiNN/)
  })
})
