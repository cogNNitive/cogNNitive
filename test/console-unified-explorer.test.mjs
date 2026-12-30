import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole } from './helpers/console-boot.mjs'

function samplePayload(opts = {}) {
  const withMatrices = opts.withMatrices !== false
  const withFiles = opts.withFiles !== false
  return {
    meta: {
      title: 'Unified Domain',
      modelId: 'unified-domain',
      models: [
        {
          id: 'series-a',
          title: 'Series A',
          blueprint: 'content',
          storage: { kind: 'instance', concept: 'Series', slug: 'series-a' },
          declaredConcepts: ['Series'],
          elementCount: 1,
        },
        {
          id: 'series-a/ep-1',
          title: 'Episode 1',
          blueprint: 'content',
          storage: { kind: 'instance', concept: 'Video', container: 'series-a', slug: 'ep-1' },
          declaredConcepts: ['Video', 'Scene'],
          elementCount: 2,
        },
        {
          id: 'catalog-1',
          title: 'Model Catalog',
          blueprint: 'content',
          storage: { kind: 'compact' },
          declaredConcepts: ['Provider'],
          elementCount: 1,
        },
        {
          id: 'run-open',
          title: 'run-open',
          blueprint: 'executions',
          structure: 'members',
          storage: { kind: 'instance', concept: 'Procedure Execution', slug: 'run-open' },
          lifecycle: { field: 'state', value: 'open', terminal: false },
          elementCount: 1,
        },
        {
          id: 'changes',
          title: 'Changes',
          blueprint: 'changes',
          structure: 'members',
          storage: { kind: 'compact' },
          lifecycle: { field: 'state', value: 'applied', terminal: true },
          elementCount: 1,
        },
      ],
    },
    elements: [
      {
        id: 'series-a@series-a',
        slug: 'series-a',
        name: 'Series A',
        concept: 'Series',
        modelId: 'series-a',
        blueprint: 'content',
        scope: 'content',
        fields: { language: 'es' },
      },
      {
        id: 'series-a/ep-1@ep-1',
        slug: 'ep-1',
        name: 'Episode 1',
        concept: 'Video',
        modelId: 'series-a/ep-1',
        blueprint: 'content',
        scope: 'content',
        fields: { status: 'delivered', provider: '@catalog-1@wavespeed' },
        relations: [{ field: 'provider', target: 'catalog-1@wavespeed', targetLabel: 'wavespeed' }],
      },
      {
        id: 'series-a/ep-1@scene-1',
        slug: 'scene-1',
        name: '00 Gancho',
        concept: 'Scene',
        modelId: 'series-a/ep-1',
        blueprint: 'content',
        scope: 'content',
        fields: { kind: 'Apertura' },
        citations: { kind: [{ origin: 'source', path: 'sources/intro.md', anchor: 'hook' }] },
      },
      {
        id: 'catalog-1@wavespeed',
        slug: 'wavespeed',
        name: 'wavespeed',
        concept: 'Provider',
        modelId: 'catalog-1',
        blueprint: 'content',
        scope: 'content',
        fields: { capability: 'avatar' },
      },
      {
        id: 'run-open@run-open',
        slug: 'run-open',
        name: 'Open Execution',
        concept: 'Procedure Execution',
        modelId: 'run-open',
        blueprint: 'executions',
        scope: 'structure',
        fields: { state: 'open' },
      },
      {
        id: 'changes@c-1',
        slug: 'c-1',
        name: 'Change 1',
        concept: 'Change',
        modelId: 'changes',
        blueprint: 'changes',
        scope: 'structure',
        fields: { state: 'applied' },
      },
    ],
    matrices: withMatrices
      ? [
          {
            name: 'Scene Matrix',
            slug: 'scene-matrix',
            modelId: 'series-a/ep-1',
            source: 'Scene',
            target: 'Provider',
            rows: ['00 Gancho'],
            cols: ['wavespeed'],
            cells: { '00 Gancho': { wavespeed: 'active' } },
          },
        ]
      : [],
    files: withFiles
      ? {
          inventory: [
            {
              id: 'sources/intro.md',
              path: 'sources/intro.md',
              category: 'source',
              size: 120,
              citationsCount: 1,
            },
          ],
          origins: [],
          stats: { totalFiles: 1, totalSize: 120 },
          lineage: {},
        }
      : undefined,
  }
}

const SCHEMA = {
  concepts: [
    {
      name: 'Series',
      storage: { mode: 'distributed' },
      fields: [{ name: 'language', type: 'text' }],
    },
    {
      name: 'Video',
      storage: { mode: 'distributed', container: 'Series' },
      fields: [
        { name: 'status', type: 'text' },
        { name: 'provider', type: 'reference', target_concepts: ['Provider'] },
      ],
    },
    { name: 'Scene', fields: [{ name: 'kind', type: 'text' }] },
    { name: 'Provider', fields: [{ name: 'capability', type: 'text' }] },
  ],
}

describe('Unified Explorer view', () => {
  it('keeps a selected file in a shareable Navigator link', () => {
    const first = bootConsole({
      model: samplePayload(),
      schema: SCHEMA,
      url: 'http://localhost/#files',
    })
    first.document.querySelector('.nn-file-row[data-path="sources/intro.md"]').click()
    const hash = first.dom.window.location.hash
    assert.match(hash, /path=sources%2Fintro.md/)
    const second = bootConsole({
      model: samplePayload(),
      schema: SCHEMA,
      url: 'http://localhost/' + hash,
    })
    assert.ok(second.document.querySelector('.nn-file-row[data-path="sources/intro.md"].active'))
    first.dom.window.close()
    second.dom.window.close()
  })
  for (const [hash, subtab] of [
    ['#files', 'files'],
    ['#matrices', 'matrices'],
  ]) {
    it(`opens the retired ${hash} link in Navigator`, () => {
      const { dom, document } = bootConsole({
        model: samplePayload(),
        schema: SCHEMA,
        url: 'http://localhost/' + hash,
      })
      assert.equal(document.__nnConsoleState.tabs.current(), 'navigator')
      const panel = document.querySelector('#nn-tab-navigator')
      assert.ok(panel.classList.contains('active'))
      const active = panel.querySelector('[data-explorer-subtab="' + subtab + '"]')
      assert.equal(active?.getAttribute('aria-current'), 'page')
      dom.window.close()
    })
  }
  it('keeps the focused model when changing presentation and reloading its link', () => {
    const first = bootConsole({
      model: samplePayload(),
      schema: SCHEMA,
      url: 'http://localhost/#series-a',
    })
    first.document.querySelector('#nn-tab-navigator [data-explorer-mode="table"]').click()
    const hash = first.dom.window.location.hash
    assert.match(hash, /^#series-a\?/)
    const second = bootConsole({
      model: samplePayload(),
      schema: SCHEMA,
      url: 'http://localhost/' + hash,
    })
    assert.ok(second.document.querySelector('[data-explorer-model-sheet="series-a"]'))
    assert.ok(second.document.querySelector('#nn-tab-navigator [data-element-table-open]'))
    first.dom.window.close()
    second.dom.window.close()
  })
  it('updates the displayed unit when a canonical link changes while open', async () => {
    const { dom, document } = bootConsole({ model: samplePayload(), schema: SCHEMA })
    dom.window.location.hash = '#series-a/ep-1@scene-1'
    const deadline = Date.now() + 5000
    while (
      !document.querySelector('#nn-tab-navigator [data-element-id="series-a/ep-1@scene-1"]') &&
      Date.now() < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    const card = document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
    assert.equal(card?.getAttribute('data-element-id'), 'series-a/ep-1@scene-1')
    dom.window.close()
  })
  it('opens a canonical knowledge-unit link in the unified view', () => {
    const { dom, document } = bootConsole({
      model: samplePayload(),
      schema: SCHEMA,
      url: 'http://localhost/#series-a/ep-1@scene-1',
    })
    const panel = document.querySelector('#nn-tab-navigator')
    assert.ok(panel && panel.classList.contains('active'), 'the unified view is active')
    assert.match(panel.textContent, /00 Gancho/)
    dom.window.close()
  })
  it('registers Explorer alongside existing Navigator, Knowledge, and Structure tabs', () => {
    const { dom, document } = bootConsole({ model: samplePayload(), schema: SCHEMA })
    const tabs = [...document.querySelectorAll('#nn-view-tabs .nn-view-tab')].map(
      (b) => b.dataset.tab,
    )
    assert.ok(!tabs.includes('unified-explorer'), 'only the unified Navigator is visible')
    assert.ok(tabs.includes('navigator'), 'Navigator remains intact')
    assert.ok(!tabs.includes('explorer'), 'Knowledge tab is retired')
    assert.equal(
      document.querySelector('.nn-view-tab[data-tab="navigator"]').textContent.trim(),
      'Navigator',
    )
    dom.window.close()
  })

  it('shows adaptive sub-tabs (Browse, Files, Matrices) and hides Matrices when empty', () => {
    const withAll = bootConsole({
      model: samplePayload({ withMatrices: true, withFiles: true }),
      schema: SCHEMA,
      url: 'http://localhost/#navigator',
    })
    const panel = withAll.document.querySelector('#nn-tab-navigator')
    const subtabs = [...panel.querySelectorAll('[data-explorer-subtab]')].map((b) =>
      b.getAttribute('data-explorer-subtab'),
    )
    assert.deepEqual(subtabs, ['browse', 'files', 'matrices'])
    withAll.dom.window.close()

    const noMatrices = bootConsole({
      model: samplePayload({ withMatrices: false, withFiles: true }),
      schema: SCHEMA,
      url: 'http://localhost/#navigator',
    })
    const panel2 = noMatrices.document.querySelector('#nn-tab-navigator')
    const subtabs2 = [...panel2.querySelectorAll('[data-explorer-subtab]')].map((b) =>
      b.getAttribute('data-explorer-subtab'),
    )
    assert.deepEqual(subtabs2, ['browse', 'files'])
    noMatrices.dom.window.close()
  })

  it('unifies Content, Collections, and Structure with scope filter and collapsible records', () => {
    const { dom, document } = bootConsole({
      model: samplePayload(),
      schema: SCHEMA,
      url: 'http://localhost/#navigator',
    })
    const panel = document.querySelector('#nn-tab-navigator')
    assert.ok(panel.querySelector('[data-explorer-model="series-a"]'), 'shows Collections')
    assert.ok(panel.querySelector('[data-explorer-model="catalog-1"]'), 'shows Content')
    assert.ok(panel.querySelector('[data-explorer-model="run-open"]'), 'shows active Structure')
    // Closed/ledger record (`changes`) is collapsed behind a toggle at root
    assert.equal(panel.querySelector('[data-explorer-model="changes"]'), null)
    const toggle = panel.querySelector('[data-explorer-toggle="records"]')
    assert.ok(toggle, 'records toggle is present')
    toggle.click()
    assert.ok(
      panel.querySelector('[data-explorer-model="changes"]'),
      'toggle reveals closed records',
    )

    // Model scope lives inside the shared Filter hub, not as a loose selector above the list.
    assert.equal(
      panel.querySelector('[data-explorer-scope]'),
      null,
      'no standalone model scope selector',
    )
    const openHub = () => document.querySelector('[data-nn-filter-hub-btn]').click()
    openHub()
    const scopeSection = document.querySelector('[data-hub-section="model-scope"]')
    assert.ok(scopeSection, 'Filter hub offers the Model scope section')
    assert.deepEqual(
      [...scopeSection.querySelectorAll('[data-nn-scope-option]')].map((b) =>
        b.getAttribute('data-nn-scope-option'),
      ),
      ['all', 'content', 'structure'],
    )

    document.querySelector('[data-nn-scope-option="content"]').click()
    assert.equal(document.getElementById('nn-search').value, 'scope:content')
    assert.equal(panel.querySelector('[data-explorer-model="run-open"]'), null)
    assert.ok(panel.querySelector('[data-explorer-model="catalog-1"]'))
    assert.ok(
      document.querySelector('[data-filter-key="scope"]'),
      'scope is a normal active filter pill',
    )
    assert.match(
      document.querySelector('[data-nn-filter-hub-btn]').textContent,
      /1/,
      'Filter button counts the active scope filter',
    )

    document.querySelector('[data-nn-scope-option="structure"]').click()
    assert.equal(panel.querySelector('[data-explorer-model="catalog-1"]'), null)
    assert.ok(panel.querySelector('[data-explorer-model="run-open"]'))

    document.querySelector('[data-nn-scope-option="all"]').click()
    assert.equal(document.getElementById('nn-search').value, '')
    assert.ok(panel.querySelector('[data-explorer-model="catalog-1"]'))
    assert.equal(document.querySelectorAll('[data-filter-key="scope"]').length, 0)

    // Inside a single model the scope facets do not apply (all units share one nature).
    panel.querySelector('[data-explorer-model="series-a"]').click()
    assert.equal(
      document.querySelector('[data-hub-section="model-scope"]'),
      null,
      'Model scope disappears where every element has the same nature',
    )
    dom.window.close()
  })

  it('renders transversal KU results on root search with Sheets/Cards/Badges/Table modes and drills into KU sheet', () => {
    const { dom, document } = bootConsole({
      model: samplePayload(),
      schema: SCHEMA,
      url: 'http://localhost/#navigator&q=wavespeed',
    })
    const panel = document.querySelector('#nn-tab-navigator')
    assert.ok(panel.querySelector('[data-explorer-mode="sheets"]'))
    assert.ok(panel.querySelector('[data-explorer-mode="cards"]'))
    assert.ok(panel.querySelector('[data-explorer-mode="badges"]'))
    assert.ok(panel.querySelector('[data-explorer-mode="table"]'))

    // Switch to Badges mode and click a KU badge to open full sheet inside Explorer
    panel.querySelector('[data-explorer-mode="badges"]').click()
    const badgeWrap = panel.querySelector('[data-nn-component="element-badges-view"]')
    assert.ok(badgeWrap, 'Badges mode renders element badges')
    const pick = [...badgeWrap.querySelectorAll('[data-nn-component="ku-unit"]')].find((el) =>
      el.textContent.includes('wavespeed'),
    )
    assert.ok(pick, 'matching KU badge is shown directly at root search')
    pick.click()

    const card = panel.querySelector('[data-nn-component="element-card"]')
    assert.ok(card, 'clicking KU opens its full ElementCard inside Explorer')
    assert.match(card.textContent, /wavespeed/)
    dom.window.close()
  })

  it('drills Series -> Video -> Concept -> KU inside Explorer with presentation mode switching', () => {
    const { dom, document } = bootConsole({
      model: samplePayload(),
      schema: SCHEMA,
      url: 'http://localhost/#navigator',
    })
    const panel = document.querySelector('#nn-tab-navigator')
    panel.querySelector('[data-explorer-model="series-a"]').click()
    assert.ok(panel.querySelector('[data-explorer-child="series-a/ep-1"]'), 'shows contained Video')
    panel.querySelector('[data-explorer-child="series-a/ep-1"]').click()

    assert.ok(panel.querySelector('[data-explorer-concept="Scene"]'), 'lists Concept component')
    assert.ok(
      panel.querySelector('[data-explorer-matrix="scene-matrix"]'),
      'lists Matrix component',
    )
    panel.querySelector('[data-explorer-concept="Scene"]').click()

    assert.ok(panel.querySelector('[data-explorer-field="kind"]'), 'lists Field component')
    panel.querySelector('[data-explorer-mode="cards"]').click()
    const mini = panel.querySelector('[data-nn-component="element-minicards-view"]')
    assert.ok(mini, 'Concept level supports Cards mode')
    const cardBtn = mini.querySelector('[data-nn-component="element-mini"]')
    assert.ok(cardBtn, 'renders mini-card button')
    cardBtn.click()
    const full = panel.querySelector('[data-nn-component="element-card"]')
    assert.ok(full, 'opens full ElementCard for 00 Gancho')
    dom.window.close()
  })

  it('toggles both help sections from one borderless info button', () => {
    const { dom, document } = bootConsole({
      model: samplePayload(),
      schema: SCHEMA,
      url: 'http://localhost/#navigator',
    })
    const panel = document.querySelector('#nn-tab-navigator')
    const controls = panel.querySelector('.nn-explorer-subcontrols')
    const trigger = controls.querySelector('[data-explorer-info-btn]')
    assert.ok(trigger, 'renders one info trigger')
    assert.ok(trigger.classList.contains('nn-explorer-info-btn'))
    assert.equal(trigger.getAttribute('aria-expanded'), 'false')
    assert.equal(
      panel.querySelector('[data-explorer-help-menu]'),
      null,
      'no dropdown menu of options',
    )
    assert.equal(
      panel.querySelector('[data-explorer-onboarding]'),
      null,
      'sections start collapsed',
    )
    assert.equal(panel.querySelector('[data-explorer-help-panel]'), null)

    trigger.click()
    assert.equal(
      panel.querySelector('[data-explorer-info-btn]').getAttribute('aria-expanded'),
      'true',
    )
    assert.ok(
      panel.querySelector('[data-explorer-onboarding]'),
      'expands the complete onboarding guide section',
    )
    const help = panel.querySelector('[data-explorer-help-panel]')
    assert.ok(help, 'expands the complete search tips section')
    assert.equal(panel.querySelectorAll('[data-explorer-help-panel]').length, 1)

    panel.querySelector('[data-explorer-info-btn]').click()
    assert.equal(
      panel.querySelector('[data-explorer-info-btn]').getAttribute('aria-expanded'),
      'false',
    )
    assert.equal(panel.querySelector('[data-explorer-onboarding]'), null)
    assert.equal(panel.querySelector('[data-explorer-help-panel]'), null)

    panel.querySelector('[data-explorer-info-btn]').click()
    const tip = panel.querySelector('[data-explorer-help-panel] [data-explorer-help-query]')
    assert.ok(tip, 'includes clickable example query')
    tip.click()
    assert.ok(document.getElementById('nn-search').value.length > 0, 'populates search input')
    dom.window.close()
  })

  it('renders Files and Matrices sub-tabs inside Explorer', () => {
    const { dom, document } = bootConsole({
      model: samplePayload({ withMatrices: true, withFiles: true }),
      schema: SCHEMA,
      url: 'http://localhost/#navigator',
    })
    const panel = document.querySelector('#nn-tab-navigator')
    panel.querySelector('[data-explorer-subtab="matrices"]').click()
    assert.match(panel.textContent, /Scene Matrix/)

    panel.querySelector('[data-explorer-subtab="files"]').click()
    assert.match(panel.textContent, /intro\.md/)
    const fileItem = [
      ...panel.querySelectorAll(
        '.nn-files-sidebar [role="button"], .nn-files-sidebar button, .nn-file-item',
      ),
    ].find((n) => n.textContent.includes('intro.md'))
    if (fileItem) {
      fileItem.click()
      assert.match(panel.textContent, /sources\/intro\.md/)
    }
    dom.window.close()
  })
})
