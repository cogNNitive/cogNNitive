import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, bootConsoleFromShell, nnConsole } from './helpers/console-boot.mjs'

function click(node) {
  node.dispatchEvent(new node.ownerDocument.defaultView.Event('click', { bubbles: true }))
}

function buildDomainFixture() {
  const models = [
    {
      id: 'innovation-portfolio',
      title: 'Innovation Portfolio',
      blueprint: 'innovation',
      family: 'innovation',
      version: 'V_1-0-0',
      declaredConcepts: ['Program', 'Initiative', 'Person'],
    },
    {
      id: 'projects/alpha',
      title: 'Project Alpha',
      blueprint: 'projects',
      family: 'projects',
      storage: { kind: 'instance', concept: 'Project', slug: 'alpha' },
      lifecycle: { value: 'active', terminal: false },
    },
    {
      id: 'projects/beta',
      title: 'Project Beta',
      blueprint: 'projects',
      family: 'projects',
      storage: { kind: 'instance', concept: 'Project', slug: 'beta' },
      lifecycle: { value: 'archived', terminal: true },
    },
    {
      id: 'runs/run-1',
      title: 'Run 1',
      blueprint: 'runs',
      family: 'runs',
      structure: 'members',
      role: 'procedure-run',
      storage: { kind: 'instance', concept: 'Procedure Run', slug: 'run-1' },
      lifecycle: { value: 'completed', terminal: true },
      conceptNames: ['Procedure Run'],
    },
  ]

  const elements = [
    {
      id: 'innovation-portfolio@prog-1',
      slug: 'prog-1',
      name: 'Cloud Program',
      concept: 'Program',
      modelId: 'innovation-portfolio',
      blueprint: 'innovation',
      fields: {
        status: 'active',
        tags: ['cloud', 'core'],
        owner: '@alice',
      },
      relations: [
        { field: 'owner', target: 'innovation-portfolio@alice', targetLabel: 'Alice Wong' },
      ],
      lifecycle: { value: 'active', terminal: false },
    },
    {
      id: 'innovation-portfolio@init-1',
      slug: 'init-1',
      name: 'Legacy Migration',
      concept: 'Initiative',
      modelId: 'innovation-portfolio',
      blueprint: 'innovation',
      fields: {
        status: 'closed',
        tags: ['cloud', 'legacy'],
        owner: '@alice',
      },
      relations: [
        { field: 'owner', target: 'innovation-portfolio@alice', targetLabel: 'Alice Wong' },
      ],
      lifecycle: { value: 'closed', terminal: true },
    },
    {
      id: 'innovation-portfolio@alice',
      slug: 'alice',
      name: 'Alice Wong',
      concept: 'Person',
      modelId: 'innovation-portfolio',
      blueprint: 'innovation',
      fields: {
        tags: ['core'],
      },
      lifecycle: { value: 'active', terminal: false },
    },
    {
      id: 'projects/alpha@task-1',
      slug: 'task-1',
      name: 'Alpha Kickoff',
      concept: 'Task',
      modelId: 'projects/alpha',
      blueprint: 'projects',
      fields: {
        status: 'active',
        tags: ['delivery'],
      },
      lifecycle: { value: 'active', terminal: false },
    },
    {
      id: 'projects/beta@task-2',
      slug: 'task-2',
      name: 'Beta Archive',
      concept: 'Task',
      modelId: 'projects/beta',
      blueprint: 'projects',
      fields: {
        status: 'archived',
        tags: ['legacy'],
      },
      lifecycle: { value: 'archived', terminal: true },
    },
    {
      id: 'runs/run-1@pr-1',
      slug: 'pr-1',
      name: 'Run One',
      concept: 'Procedure Run',
      modelId: 'runs/run-1',
      blueprint: 'runs',
      fields: { state: 'completed' },
      lifecycle: { value: 'completed', terminal: true },
    },
  ]

  const structural = new Set(models.filter((m) => m.structure).map((m) => m.id))
  elements.forEach((el) => {
    el.scope = structural.has(el.modelId) ? 'structure' : 'content'
  })

  const schema = {
    concepts: [
      {
        name: 'Program',
        fields: [
          { name: 'status', type: 'select', options: ['active', 'closed'] },
          { name: 'tags', type: 'select', multiple: true },
          { name: 'owner', type: 'reference', target: 'Person' },
        ],
      },
      {
        name: 'Initiative',
        fields: [
          { name: 'status', type: 'select', options: ['active', 'closed'] },
          { name: 'tags', type: 'select', multiple: true },
          { name: 'owner', type: 'reference', target: 'Person' },
        ],
      },
      {
        name: 'Person',
        fields: [{ name: 'tags', type: 'select', multiple: true }],
      },
      {
        name: 'Task',
        fields: [
          { name: 'status', type: 'select', options: ['active', 'archived'] },
          { name: 'tags', type: 'select', multiple: true },
        ],
      },
      {
        name: 'Procedure Run',
        fields: [{ name: 'state', type: 'select', options: ['running', 'completed'] }],
      },
    ],
    fields: [
      { name: 'status', type: 'select', options: ['active', 'closed', 'archived'] },
      { name: 'tags', type: 'select', multiple: true },
      { name: 'owner', type: 'reference', target: 'Person' },
    ],
  }

  return {
    model: {
      meta: {
        title: 'Showcase Domain',
        modelId: 'showcase-domain',
        changesBlueprintVersion: '0.2.0',
        models,
      },
      elements,
      matrices: [],
    },
    schema,
  }
}

describe('ScopeFilterBar Row 1 — cascading Blueprints > Models > Concepts (no Domain crumb)', () => {
  it('renders Blueprints, Models, Concepts in #nn-filter-scope without a Domain crumb and shows X / Y count', () => {
    const { model, schema } = buildDomainFixture()
    // The Content scope is Knowledge's old territory: it leaves the structural run out.
    const { dom, document } = bootConsole({
      model,
      schema,
      url: 'http://localhost/#navigator&q=scope:content',
    })

    const scopeRow = document.getElementById('nn-filter-scope')
    assert.ok(scopeRow, '#nn-filter-scope toolbar host exists')
    assert.equal(scopeRow.getAttribute('role'), 'toolbar')

    const bpFacet = scopeRow.querySelector('[data-scope-facet="blueprint"]')
    const modFacet = scopeRow.querySelector('[data-scope-facet="model"]')
    const conFacet = scopeRow.querySelector('[data-scope-facet="concept"]')
    assert.ok(bpFacet, 'Blueprints facet present')
    assert.ok(modFacet, 'Models facet present')
    assert.ok(conFacet, 'Concepts facet present')
    assert.equal(
      scopeRow.querySelector('[data-scope-facet="domain"]'),
      null,
      'no redundant Domain crumb in filter bar',
    )

    // The Content scope is an ordinary query filter: 5 of the 6 units are content (the run is structure).
    const countEl = scopeRow.querySelector('[data-nn-filter-count]')
    assert.ok(countEl, 'X / Y result count badge present')
    assert.match(countEl.textContent, /5\s*\/\s*6/)

    // Structure/Knowledge facet leak fixed: `runs` must NOT appear in Knowledge's Blueprints or Models dropdown
    assert.ok(
      !bpFacet.textContent.includes('runs'),
      'Knowledge scope does not leak structural blueprint runs',
    )
    assert.ok(
      !modFacet.textContent.includes('Run 1'),
      'Knowledge scope does not leak structural model Run 1',
    )

    // Distributed models are grouped by collection inside Models dropdown
    const collectionHeader = modFacet.querySelector('[data-collection-group]')
    assert.ok(collectionHeader, 'distributed instance models are grouped under collection header')
    assert.match(collectionHeader.textContent, /Project/i)

    dom.window.close()
  })

  it('prunes orphaned child selections atomically when deselecting an upstream blueprint', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsole({
      model,
      schema,
      url: 'http://localhost/#explorer&q=blueprint:innovation%20blueprint:projects%20model:projects/alpha%20concept:Task',
    })

    const bpFacet = document.querySelector('#nn-filter-scope [data-scope-facet="blueprint"]')
    const projectsCb = [...bpFacet.querySelectorAll('input[type="checkbox"]')].find(
      (cb) => cb.getAttribute('data-facet-value') === 'projects',
    )
    assert.ok(projectsCb && projectsCb.checked, 'projects blueprint starts checked')

    projectsCb.checked = false
    projectsCb.dispatchEvent(new dom.window.Event('change', { bubbles: true }))

    const searchVal = document.getElementById('nn-search').value
    assert.ok(searchVal.includes('blueprint:innovation'), 'remaining blueprint stays')
    assert.ok(!searchVal.includes('blueprint:projects'), 'deselected blueprint removed')
    assert.ok(!searchVal.includes('model:projects/alpha'), 'orphaned model pruned atomically')
    assert.ok(!searchVal.includes('concept:Task'), 'orphaned concept pruned atomically')

    dom.window.close()
  })

  it('uses aria-disabled (never HTML disabled) for single-option facets unless an active token exists', () => {
    const singleModel = {
      meta: {
        title: 'Single BP',
        modelId: 'single-bp',
        models: [{ id: 'only-model', title: 'Only Model', blueprint: 'solo' }],
      },
      elements: [
        {
          id: 'only-model@a',
          concept: 'Item',
          name: 'A',
          modelId: 'only-model',
          blueprint: 'solo',
          fields: {},
        },
      ],
      matrices: [],
    }
    const { dom, document } = bootConsole({
      model: singleModel,
      schema: { concepts: [{ name: 'Item' }] },
    })

    const bpBtn = document.querySelector(
      '#nn-filter-scope [data-scope-facet="blueprint"] .nn-facet-btn',
    )
    assert.ok(bpBtn, 'Blueprints button stays rendered in place')
    assert.equal(
      bpBtn.getAttribute('aria-disabled'),
      'true',
      'single-option facet is aria-disabled',
    )
    assert.equal(bpBtn.disabled, false, 'HTML disabled is NOT set so focus and tooltips still work')

    // With an active token on blueprint:, it must NEVER be dimmed/disabled
    const search = document.getElementById('nn-search')
    search.value = 'blueprint:solo'
    search.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    const activeBpBtn = document.querySelector(
      '#nn-filter-scope [data-scope-facet="blueprint"] .nn-facet-btn',
    )
    assert.notEqual(
      activeBpBtn.getAttribute('aria-disabled'),
      'true',
      'active filter facet is never dimmed',
    )

    dom.window.close()
  })
})

describe('ScopeFilterBar Collapsed 1-line mode (localStorage, not uiState)', () => {
  it('collapses to 1-line summary, persists to localStorage, expands on level click, and shows Undo toast on Clear', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsole({
      model,
      schema,
      url: 'http://localhost/#explorer&q=blueprint:innovation%20tags:cloud',
    })

    const toolbar = document.querySelector('.nn-filter-zone')
    const collapseBtn = document.querySelector('[data-nn-filter-collapse]')
    assert.ok(collapseBtn, 'Collapse toggle present')
    assert.equal(collapseBtn.getAttribute('aria-expanded'), 'true')

    click(collapseBtn)
    assert.ok(toolbar.classList.contains('is-collapsed'), 'toolbar switches to collapsed mode')
    assert.equal(
      dom.window.localStorage.getItem('nn.console.filterBarCollapsed'),
      '1',
      'collapse preference stored in localStorage',
    )

    const summary = document.getElementById('nn-filter-summary')
    assert.ok(summary, 'summary strip exists')
    assert.match(summary.textContent, /innovation/i, 'summary displays active blueprint name')
    assert.match(summary.textContent, /\+1 filter/i, 'summary counts active non-scope filters')
    assert.match(summary.textContent, /2\s*\/\s*6/, 'summary displays matched / total')

    const expandBtn = summary.querySelector('[data-nn-filter-expand]')
    assert.ok(expandBtn, 'Expand button present in summary')
    assert.equal(expandBtn.getAttribute('aria-expanded'), 'false')
    assert.equal(document.activeElement, expandBtn, 'focus returns to toggle on collapse')

    // Clicking Clear in collapsed mode clears query and offers Undo toast
    const clearBtn = summary.querySelector('[data-nn-filter-clear]')
    assert.ok(clearBtn, 'Clear button present when query active')
    click(clearBtn)
    assert.equal(document.getElementById('nn-search').value, '')
    const undoBtn = document.querySelector('[data-nn="toast"] .nn-toast-action')
    assert.ok(undoBtn, 'Undo toast action shown after Clear')
    click(undoBtn)
    assert.equal(
      document.getElementById('nn-search').value,
      'blueprint:innovation tags:cloud',
      'clicking Undo restores previous query',
    )

    // Clicking a collapsed level chip expands and opens that dropdown
    const bpChip = document.querySelector('#nn-filter-summary [data-summary-facet="blueprint"]')
    assert.ok(bpChip, 'collapsed level chip present')
    click(bpChip)
    assert.ok(!toolbar.classList.contains('is-collapsed'), 'clicking chip expands toolbar')
    assert.ok(
      document
        .querySelector('#nn-filter-scope [data-scope-facet="blueprint"] .nn-facet-menu')
        .classList.contains('open'),
      'clicking chip opens that level dropdown directly',
    )

    dom.window.close()
  })
})

describe('ScopeFilterBar Row 2 — Tags popover, Fields (has:/!has:/refs), Lifecycle, Review', () => {
  it('provides a dedicated Tags popover with search, frequency-sorted chips, and Any (OR) / All (AND) rewrite', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsole({ model, schema })

    const tagsWrap = document.querySelector('#nn-filter-facets [data-facet="tags"]')
    assert.ok(tagsWrap, 'dedicated Tags popover mounted')
    click(tagsWrap.querySelector('.nn-facet-btn'))

    const chips = [...tagsWrap.querySelectorAll('[data-tag-chip]')]
    assert.ok(chips.length >= 3, 'renders tag chips')

    // Click two tags in default mode (Any/OR or All/AND) and toggle between them
    const cloudChip = chips.find((c) => c.getAttribute('data-tag-chip') === 'cloud')
    click(cloudChip)
    assert.match(document.getElementById('nn-search').value, /tags:cloud/)

    const tagsWrap2 = document.querySelector('#nn-filter-facets [data-facet="tags"]')
    const coreChip = [...tagsWrap2.querySelectorAll('[data-tag-chip]')].find(
      (c) => c.getAttribute('data-tag-chip') === 'core',
    )
    click(coreChip)

    // Toggle to Any (OR) -> single pipe token tags:cloud|core
    const anyBtn = document.querySelector('#nn-filter-facets [data-tags-mode="or"]')
    assert.ok(anyBtn, 'Any (OR) mode button present')
    click(anyBtn)
    assert.match(document.getElementById('nn-search').value, /tags:(cloud\|core|core\|cloud)/)

    // Toggle to All (AND) -> separate tokens tags:cloud tags:core
    const allBtn = document.querySelector('#nn-filter-facets [data-tags-mode="and"]')
    assert.ok(allBtn, 'All (AND) mode button present')
    click(allBtn)
    const qAnd = document.getElementById('nn-search').value
    assert.ok(qAnd.includes('tags:cloud') && qAnd.includes('tags:core') && !qAnd.includes('|'))

    dom.window.close()
  })

  it('adds Has any value / Is empty rows and resolves reference targets in Fields step 2', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsole({ model, schema })

    const fieldsWrap = document.querySelector('#nn-filter-facets [data-facet="fields"]')
    assert.ok(fieldsWrap, 'Fields dropdown present')
    click(fieldsWrap.querySelector('.nn-facet-btn'))

    const ownerItem = [...fieldsWrap.querySelectorAll('.nn-facet-item')].find((b) =>
      b.textContent.includes('owner'),
    )
    assert.ok(ownerItem, 'owner field listed in step 1')
    click(ownerItem)

    const hasRow = fieldsWrap.querySelector('[data-field-presence="has"]')
    const emptyRow = fieldsWrap.querySelector('[data-field-presence="empty"]')
    assert.ok(hasRow, 'Has any value fixed row present')
    assert.ok(emptyRow, 'Is empty fixed row present')

    // Reference target label resolved from refs
    assert.match(fieldsWrap.textContent, /Alice Wong/, 'reference target name resolved')
    const refCb = fieldsWrap.querySelector('input[data-ref-target="alice"]')
    assert.ok(refCb, 'reference target checkbox present')
    refCb.checked = true
    refCb.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
    assert.equal(
      document.getElementById('nn-search').value,
      'field:owner|@alice',
      'reference selection emits canonical field:<rel>|@<slug>',
    )
    assert.match(
      document.querySelector('#nn-filter-scope [data-nn-filter-count]').textContent,
      /2\s*\/\s*6/,
      'the selected reference target actually narrows the result set to the two owner edges',
    )

    // Now test Is empty toggle
    const fieldsWrap2 = document.querySelector('#nn-filter-facets [data-facet="fields"]')
    click(fieldsWrap2.querySelector('.nn-facet-btn'))
    const ownerItem2 = [...fieldsWrap2.querySelectorAll('.nn-facet-item')].find((b) =>
      b.textContent.includes('owner'),
    )
    click(ownerItem2)
    const emptyCb = fieldsWrap2.querySelector(
      '[data-field-presence="empty"] input[type="checkbox"]',
    )
    emptyCb.checked = true
    emptyCb.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
    assert.match(document.getElementById('nn-search').value, /!has:owner/)

    dom.window.close()
  })

  it('renders Active only toggle OFF by default when terminal lifecycle exists, and hides it when none exist', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsole({ model, schema })

    const activeBtn = document.querySelector('#nn-filter-facets [data-nn-lifecycle-toggle]')
    assert.ok(activeBtn, 'Active only toggle rendered when terminal elements exist')
    assert.equal(activeBtn.getAttribute('aria-pressed'), 'false', 'OFF by default')

    click(activeBtn)
    assert.equal(document.getElementById('nn-search').value, 'is:active')
    assert.equal(
      document
        .querySelector('#nn-filter-facets [data-nn-lifecycle-toggle]')
        .getAttribute('aria-pressed'),
      'true',
    )
    dom.window.close()

    // Domain with no terminal lifecycle hides toggle
    const plain = {
      meta: { title: 'Plain', modelId: 'plain', models: [{ id: 'plain', title: 'Plain' }] },
      elements: [{ id: 'plain@a', concept: 'Item', name: 'A', modelId: 'plain', fields: {} }],
      matrices: [],
    }
    const { dom: dom2, document: doc2 } = bootConsole({
      model: plain,
      schema: { concepts: [{ name: 'Item' }] },
    })
    assert.equal(
      doc2.querySelector('#nn-filter-facets [data-nn-lifecycle-toggle]'),
      null,
      'Active only auto-hides when universe has no terminal lifecycle',
    )
    dom2.window.close()
  })

  it('auto-hides Review filter when no drafts/reviewed exist and shows it plus modal deep link when drafts exist', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document, res } = bootConsole({ model, schema })

    assert.equal(
      document.querySelector('#nn-filter-facets [data-facet="review"]'),
      null,
      'Review control hidden with 0 drafts/reviewed',
    )

    res.state.store.addDraft({
      element_id: 'innovation-portfolio@prog-1',
      base_hash: '0'.repeat(16),
      kind: 'comment',
      comment: 'Check program scope',
    })
    res.state.refreshUi()

    const reviewWrap = document.querySelector('#nn-filter-facets [data-facet="review"]')
    assert.ok(reviewWrap, 'Review control appears once a draft exists')

    // Feedback modal includes "Inspect affected elements in Knowledge" deep link
    const inspectBtn = document.querySelector('#nn-feedback-modal [data-nn="inspect-drafts"]')
    assert.ok(inspectBtn, 'Inspect affected elements link exists in feedback modal')
    const modal = document.getElementById('nn-feedback-modal')
    modal.setAttribute('open', '')
    click(inspectBtn)
    assert.equal(document.getElementById('nn-search').value, 'is:draft')
    assert.equal(modal.hasAttribute('open'), false, 'modal closes on navigation')

    dom.window.close()
  })
})

describe('Actionable Filtered Empty State & Cross-Tab Out-of-Scope Warning', () => {
  it('offers 1-click per-atom removal suggestions and Clear all filters when 0 elements match', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsole({
      model,
      schema,
      url: 'http://localhost/#navigator&q=concept:Program%20status:archived',
    })

    const empty = document.querySelector('#nn-tab-navigator [data-nn-component="element-empty"]')
    assert.ok(empty, 'empty filter state rendered')
    assert.match(empty.textContent, /0 of 6/)

    const removeBtn = [...empty.querySelectorAll('[data-remove-atom]')].find((b) =>
      b.textContent.includes('status:archived'),
    )
    assert.ok(removeBtn, '1-click suggestion to remove excluding atom status:archived')
    assert.match(removeBtn.textContent, /1 result/i)

    click(removeBtn)
    assert.equal(document.getElementById('nn-search').value, 'concept:Program')
    assert.equal(document.querySelectorAll('#nn-tab-navigator [data-navigator-member]').length, 1)

    dom.window.close()
  })

  it('flags active pills that match 0 elements in the current tab scope', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsole({
      model,
      schema,
      url: 'http://localhost/#explorer&q=concept:NonExistent',
    })

    const pill = document.querySelector('#nn-active-filters .nn-active-filter-pill')
    assert.ok(pill, 'pill rendered')
    assert.equal(
      pill.getAttribute('data-filter-outside-scope'),
      'true',
      'marks atom outside current view scope',
    )

    dom.window.close()
  })
})

describe('ctx.filter.configure & Navigator unified shell bar migration', () => {
  it('lets custom views configure elements/promote/sortable while legacy onChange keeps Knowledge universe', () => {
    const { model, schema } = buildDomainFixture()
    const registry = nnConsole.createViewRegistry()
    const legacyCalls = []
    const configuredCalls = []

    registry.register({
      id: 'legacy-view',
      title: 'Legacy View',
      icon: 'list',
      order: 30,
      kind: 'editable',
      mount(ctx) {
        ctx.filter.onChange((els, q, meta) => {
          legacyCalls.push({ count: els.length, q, meta })
        })
      },
    })

    registry.register({
      id: 'custom-board',
      title: 'Custom Board',
      icon: 'kanban',
      order: 31,
      kind: 'editable',
      mount(ctx) {
        const subset = model.elements.filter((e) => e.blueprint === 'innovation')
        ctx.filter.configure({
          elements: subset,
          models: model.meta.models.filter((m) => m.blueprint === 'innovation'),
          promote: ['status'],
          sortable: false,
          onChange(els, q, meta) {
            configuredCalls.push({ count: els.length, q, meta })
          },
        })
      },
    })

    const { dom, document } = bootConsole({ model, schema, registry })

    // Switch to custom-board
    click(document.querySelector('.nn-view-tab[data-tab="custom-board"]'))
    assert.ok(
      document.querySelector('#nn-filter-facets [data-promoted-field="status"]'),
      'promoted field rendered as direct facet dropdown',
    )
    assert.equal(
      document.getElementById('nn-sort-btn'),
      null,
      'Sort hidden when sortable: false and no active sort',
    )
    assert.ok(
      configuredCalls.some((c) => c.count === 3),
      'configured view receives its own element subset',
    )

    // Switch to legacy-view: receives Knowledge universe (5) with additive 3rd arg meta
    click(document.querySelector('.nn-view-tab[data-tab="legacy-view"]'))
    const search = document.getElementById('nn-search')
    search.value = 'tags:cloud'
    search.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    const lastLegacy = legacyCalls[legacyCalls.length - 1]
    assert.equal(lastLegacy.count, 2, 'legacy view still gets filtered Knowledge elements')
    assert.equal(lastLegacy.q, 'tags:cloud')
    assert.equal(lastLegacy.meta.matched, 2)

    dom.window.close()
  })

  it('migrates Navigator to the unified shell bar, groups Domain by Blueprint, shows Blueprint chip on Model, wires sort, and hides bar on Element leaf', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsole({ model, schema, url: 'http://localhost/#navigator' })

    const toolbar = document.querySelector('.nn-toolbar')
    const panel = document.getElementById('nn-tab-navigator')

    // 1. Domain root: unified shell toolbar is visible (search box visible!), zero local strips
    assert.notEqual(
      toolbar.style.display,
      'none',
      'shell toolbar is visible on Navigator Domain root',
    )
    assert.equal(
      panel.querySelectorAll('.nn-navigator-filter-strip').length,
      0,
      'no duplicate local filter strip in Navigator',
    )
    // The root groups what it lists by nature: content, collections and records
    const groups = panel.querySelectorAll('[data-navigator-group]')
    assert.ok(groups.length >= 1, 'Domain root groups its models')

    // Typing in #nn-search filters Navigator immediately
    const search = document.getElementById('nn-search')
    search.value = 'Cloud Program'
    search.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    // A search answers with the matching units themselves.
    assert.ok(panel.querySelector('[data-navigator-member="innovation-portfolio@prog-1"]'))
    assert.equal(panel.querySelector('[data-navigator-member^="projects/alpha"]'), null)

    // Clear search and open Model sheet
    search.value = ''
    search.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    click(panel.querySelector('[data-navigator-model="innovation-portfolio"]'))

    assert.ok(
      panel.querySelector('[data-navigator-blueprint-chip]'),
      'Model sheet displays Blueprint as a type chip',
    )
    assert.equal(
      panel.querySelectorAll('.nn-navigator-filter-strip').length,
      0,
      'Model sheet uses shell toolbar instead of local strip',
    )
    assert.notEqual(toolbar.style.display, 'none', 'shell toolbar visible on Model sheet')

    // Sorting on Model sheet actually sorts element rows
    click(document.getElementById('nn-sort-btn'))
    const nameOpt = [...document.querySelectorAll('.nn-sort-menu .nn-facet-item')].find((b) =>
      b.textContent.includes('Name'),
    )
    click(nameOpt)
    const namesAsc = [
      ...panel.querySelectorAll('[data-navigator-member] [data-ku-kind="element"] .nn-ku-label'),
    ].map((n) => n.textContent.trim())
    assert.deepEqual(namesAsc, ['Alice Wong', 'Cloud Program', 'Legacy Migration'])

    // Opening leaf Element sheet hides toolbar while preserving query in memory
    click(panel.querySelector('[data-navigator-member="innovation-portfolio@prog-1"]'))
    assert.equal(toolbar.style.display, 'none', 'shell toolbar hidden on Element detail leaf')

    dom.window.close()
  })
})

describe('Navigator model sheet lists only the concepts the filter keeps', () => {
  it('shows only concept rows with matching elements when concepts are filtered', () => {
    const model = {
      meta: {
        title: 'Filter Lab',
        modelId: 'filter-lab',
        models: [{ id: 'portfolio', title: 'Portfolio', blueprint: 'project' }],
      },
      elements: [
        {
          id: 'p@a',
          concept: 'Artifact',
          name: 'A',
          modelId: 'portfolio',
          blueprint: 'project',
          fields: {},
        },
        {
          id: 'p@d',
          concept: 'Deliverable',
          name: 'D',
          modelId: 'portfolio',
          blueprint: 'project',
          fields: {},
        },
        {
          id: 'p@r',
          concept: 'Risk',
          name: 'R',
          modelId: 'portfolio',
          blueprint: 'project',
          fields: {},
        },
        {
          id: 'p@t',
          concept: 'Task',
          name: 'T',
          modelId: 'portfolio',
          blueprint: 'project',
          fields: {},
        },
        {
          id: 'p@l',
          concept: 'Lesson',
          name: 'L',
          modelId: 'portfolio',
          blueprint: 'project',
          fields: {},
        },
      ],
      matrices: [],
    }
    const { dom, document } = bootConsole({
      model,
      schema: {
        concepts: [
          { name: 'Artifact' },
          { name: 'Deliverable' },
          { name: 'Risk' },
          { name: 'Task' },
          { name: 'Lesson' },
        ],
      },
      url: 'http://localhost/#navigator&focus=portfolio&q=blueprint:project%20concept:Artifact%20concept:Deliverable',
    })

    const panel = document.getElementById('nn-tab-navigator')
    const conceptRows = [...panel.querySelectorAll('.nn-explorer-component-pill')].map((n) =>
      n.textContent.replace(/\s*\(\d+\)$/, '').trim(),
    )
    assert.deepEqual(
      conceptRows.sort(),
      ['Artifact', 'Deliverable'],
      'concept rows follow the filtered element list',
    )

    dom.window.close()
  })
})

describe('ScopeFilterBar Single-Line Command Bar (Mockup B — Linear style)', () => {
  it('consolidates non-scope facets and quick filters inside a Filter Hub popover with active count badge', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsole({ model, schema })

    const hub = document.querySelector('#nn-filter-facets .nn-filter-hub')
    assert.ok(hub, 'Filter Hub wrapper rendered inside #nn-filter-facets')

    const hubBtn = hub.querySelector('[data-nn-filter-hub-btn="true"]')
    const hubMenu = hub.querySelector('[data-nn-filter-hub-menu="true"]')
    assert.ok(hubBtn, 'Filter Hub trigger button present')
    assert.ok(hubMenu, 'Filter Hub popover panel present')
    assert.equal(hubBtn.getAttribute('aria-expanded'), 'false', 'hub starts closed')
    assert.equal(hubBtn.getAttribute('aria-haspopup'), 'dialog')
    assert.ok(hubBtn.querySelector('svg'), 'Filter Hub button renders Lucide filter icon')
    assert.equal(
      hubBtn.querySelector('[data-nn-filter-hub-count]'),
      null,
      'no active count badge when 0 non-scope filters are active',
    )

    // Structured sections inside popover: Facets (extensible flex/grid) + Quick filters
    const facetsSec = hubMenu.querySelector('[data-hub-section="facets"]')
    const quickSec = hubMenu.querySelector('[data-hub-section="quick"]')
    assert.ok(facetsSec, 'Facets section inside Filter Hub')
    assert.ok(quickSec, 'Quick filters section inside Filter Hub')
    assert.ok(facetsSec.querySelector('[data-facet="tags"]'), 'Tags mounted in Facets section')
    assert.ok(facetsSec.querySelector('[data-facet="fields"]'), 'Fields mounted in Facets section')
    assert.ok(
      quickSec.querySelector('[data-nn-lifecycle-toggle]'),
      'Active only toggle mounted in Quick filters section',
    )

    // Clicking hub trigger opens popover; clicking Tags inside keeps hub open
    click(hubBtn)
    assert.ok(hubMenu.classList.contains('open'), 'hub popover opens on trigger click')
    assert.equal(hubBtn.getAttribute('aria-expanded'), 'true')

    click(facetsSec.querySelector('[data-facet="tags"] .nn-facet-btn'))
    assert.ok(
      hubMenu.classList.contains('open'),
      'opening a facet inside the hub keeps the hub popover open',
    )
    assert.ok(
      facetsSec.querySelector('[data-facet="tags"] .nn-facet-menu').classList.contains('open'),
      'nested Tags menu opens inside the hub',
    )

    // Selecting a tag updates the hub active badge and keeps hub open on re-render
    const cloudChip = [...facetsSec.querySelectorAll('[data-tag-chip]')].find(
      (c) => c.getAttribute('data-tag-chip') === 'cloud',
    )
    click(cloudChip)
    const hubBtnAfter = document.querySelector('#nn-filter-facets [data-nn-filter-hub-btn="true"]')
    const hubMenuAfter = document.querySelector(
      '#nn-filter-facets [data-nn-filter-hub-menu="true"]',
    )
    assert.ok(hubBtnAfter.classList.contains('active'), 'hub trigger shows active state')
    assert.equal(
      hubBtnAfter.querySelector('[data-nn-filter-hub-count]')?.textContent?.trim(),
      '1',
      'hub badge counts active non-scope filters',
    )
    assert.ok(hubMenuAfter.classList.contains('open'), 'hub remains open across facet toggle')

    // Escape closes hub popover and nested menus
    document.dispatchEvent(
      new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    assert.ok(!hubMenuAfter.classList.contains('open'), 'Escape closes Filter Hub popover')
    assert.equal(hubBtnAfter.getAttribute('aria-expanded'), 'false')

    dom.window.close()
  })

  it('renders iconized utility buttons (Sort, Copy link, Collapse/Expand) with aria-labels and zero nested buttons', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsole({
      model,
      schema,
      url: 'http://localhost/#explorer&q=blueprint:innovation%20tags:cloud%20is:active',
    })

    // Zero nested interactive <span role="button"> inside any <button> in the filter toolbar
    const nestedButtons = document.querySelectorAll(
      '.nn-filter-zone button [role="button"], .nn-filter-zone button button',
    )
    assert.equal(
      nestedButtons.length,
      0,
      'no nested role="button" or <button> inside <button> in .nn-filter-zone',
    )

    // Scope buttons use borderless crumb styling with SVG chevron carets (no raw Unicode ▼)
    const scopeBtns = [
      ...document.querySelectorAll('#nn-filter-scope .nn-scope-trail .nn-facet-btn'),
    ]
    assert.ok(scopeBtns.length >= 3, 'all 3 scope crumb buttons present')
    scopeBtns.forEach((b) => {
      assert.ok(b.classList.contains('nn-scope-crumb'), 'scope button uses borderless crumb class')
      assert.ok(
        !b.textContent.includes('\u25bc'),
        'no raw Unicode downward triangle in scope crumb',
      )
    })

    // Utility actions are compact icon buttons with aria-label + SVG
    const sortBtn = document.getElementById('nn-sort-btn')
    const copyBtn = document.querySelector('#nn-filter-scope [data-nn-filter-copy="true"]')
    const collapseBtn = document.querySelector('#nn-filter-scope [data-nn-filter-collapse="true"]')
    assert.ok(sortBtn && sortBtn.classList.contains('nn-icon-btn'), 'Sort uses compact icon button')
    assert.ok(sortBtn.getAttribute('aria-label'), 'Sort icon button has aria-label')
    assert.ok(sortBtn.querySelector('svg'), 'Sort icon button renders SVG')

    assert.ok(copyBtn && copyBtn.classList.contains('nn-icon-btn'), 'Copy link uses icon button')
    assert.equal(copyBtn.getAttribute('aria-label'), 'Copy filtered link')
    assert.ok(copyBtn.querySelector('svg'), 'Copy link renders SVG icon')

    assert.ok(
      collapseBtn && collapseBtn.classList.contains('nn-icon-btn'),
      'Collapse uses icon button',
    )
    assert.ok(collapseBtn.getAttribute('aria-label'), 'Collapse icon button has aria-label')
    assert.ok(collapseBtn.querySelector('svg'), 'Collapse renders SVG icon')
    assert.ok(!collapseBtn.textContent.includes('\u25b4'), 'no raw Unicode triangle in Collapse')

    // Active filters strip hosts the Clear action (with no SVG inside #nn-active-filters)
    const activeStrip = document.getElementById('nn-active-filters')
    const stripClear = activeStrip.querySelector('[data-nn-filter-clear="true"]')
    assert.ok(stripClear, 'Clear action sits on the active filters strip')
    click(stripClear)
    assert.equal(document.getElementById('nn-search').value, '', 'Clear resets active query')

    dom.window.close()
  })

  it('hardens #nn-search in artifact_shell.html (autocomplete/spellcheck + / shortcut focus)', () => {
    const { model, schema } = buildDomainFixture()
    const { dom, document } = bootConsoleFromShell({ model, schema })

    const search = document.getElementById('nn-search')
    assert.equal(search.getAttribute('autocomplete'), 'off', 'autocomplete disabled on search')
    assert.equal(search.getAttribute('spellcheck'), 'false', 'spellcheck disabled on search')
    assert.ok(
      document.querySelector('#nn-search-wrap .nn-search-kbd'),
      '/ keyboard shortcut hint rendered inside #nn-search-wrap',
    )

    // Pressing '/' focuses #nn-search when not typing in an input
    document.body.focus()
    const ev = new dom.window.KeyboardEvent('keydown', {
      key: '/',
      bubbles: true,
      cancelable: true,
    })
    document.dispatchEvent(ev)
    assert.equal(document.activeElement, search, 'pressing / focuses #nn-search')

    dom.window.close()
  })
})
