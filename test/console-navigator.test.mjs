import { it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import { bootConsole } from './helpers/console-boot.mjs'

it('drills through generic instance containment and opens members without searching', () => {
  const model = {
    meta: {
      title: 'Domain',
      modelId: 'domain',
      models: [
        {
          id: 'alpha',
          title: 'Alpha',
          storage: { kind: 'instance', concept: 'Project', slug: 'alpha' },
        },
        {
          id: 'alpha/beta',
          title: 'Beta',
          storage: { kind: 'instance', concept: 'Phase', container: 'alpha', slug: 'beta' },
        },
      ],
    },
    elements: [
      {
        id: 'alpha@alpha',
        slug: 'alpha',
        name: 'Alpha',
        concept: 'Project',
        modelId: 'alpha',
        fields: {},
      },
      {
        id: 'alpha/beta@beta',
        slug: 'beta',
        name: 'Beta',
        concept: 'Phase',
        modelId: 'alpha/beta',
        fields: {},
      },
      {
        id: 'alpha/beta@task',
        slug: 'task',
        name: 'Task',
        concept: 'Work',
        modelId: 'alpha/beta',
        fields: {},
      },
    ],
    matrices: [],
  }
  const { dom, document } = bootConsole({ model, url: 'http://localhost/#navigator' })
  const panel = document.querySelector('#nn-tab-navigator')
  panel.querySelector('[data-navigator-model="alpha"]').click()
  assert.ok(panel.querySelector('[data-navigator-child="alpha/beta"]'), 'model shows its child')
  panel.querySelector('[data-navigator-child="alpha/beta"]').click()
  assert.ok(
    panel.querySelector('[data-navigator-member="alpha/beta@task"]'),
    'child model shows members',
  )
  panel.querySelector('[data-navigator-member="alpha/beta@task"]').click()
  assert.ok(panel.querySelector('[data-nn-component="element-card"]'))
  assert.ok(
    [...panel.querySelectorAll('nav[aria-label="Breadcrumb"] a')].some((link) =>
      link.textContent.includes('Alpha'),
    ),
  )
  dom.window.close()
  const series = bootConsole({
    model,
    url: 'http://localhost/#navigator&focus=alpha&concept=Project&element=alpha%40alpha',
  })
  assert.ok(
    series.document.querySelector('[data-navigator-contained="alpha/beta"]'),
    'instance element exposes contained model',
  )
  series.dom.window.close()
})

it('groups the domain root by content, collections and records instead of listing every model', () => {
  // The shape of a growing domaiNN: content to work on, a collection that nests, and a set of
  // records that only grows. All forty-one rows used to look the same.
  const model = {
    meta: {
      title: 'Domain',
      modelId: 'domain',
      models: [
        {
          id: 'video-defaults',
          title: 'Video Defaults',
          storage: { kind: 'compact' },
          elementCount: 1,
        },
        {
          id: 'series',
          title: 'A Series',
          storage: { kind: 'instance', concept: 'Series', slug: 'series' },
        },
        {
          id: 'series/episode',
          title: 'An Episode',
          storage: { kind: 'instance', concept: 'Video', container: 'series', slug: 'episode' },
        },
        {
          id: 'run-open',
          title: 'run-open',
          storage: { kind: 'instance', concept: 'Procedure Run', slug: 'run-open' },
          structure: 'members',
          lifecycle: { field: 'state', value: 'open', terminal: false },
        },
        {
          id: 'run-done',
          title: 'run-done',
          storage: { kind: 'instance', concept: 'Procedure Run', slug: 'run-done' },
          structure: 'members',
          lifecycle: { field: 'state', value: 'completed', terminal: true },
        },
        {
          id: 'run-failed',
          title: 'run-failed',
          storage: { kind: 'instance', concept: 'Procedure Run', slug: 'run-failed' },
          structure: 'members',
          lifecycle: { field: 'state', value: 'failed', terminal: true },
        },
        {
          id: 'procedures_thing',
          title: 'procedures_thing',
          storage: { kind: 'compact' },
          structure: 'catalog',
          ownership: 'derived',
        },
      ],
    },
    elements: [],
    matrices: [],
  }
  const { dom, document } = bootConsole({ model, url: 'http://localhost/#navigator' })
  const panel = document.querySelector('#nn-tab-navigator')
  const group = (name) => panel.querySelector('[data-navigator-group="' + name + '"]')

  assert.ok(group('content'), 'content has its own group')
  assert.ok(group('collections'), 'content collections have their own group')
  assert.ok(group('records'), 'records have their own group')

  assert.ok(
    group('content').querySelector('[data-navigator-model="video-defaults"]'),
    'a content compact model is content, not a record',
  )
  assert.ok(
    group('collections').querySelector('[data-navigator-model="series"]'),
    'a content collection is content, not a record',
  )
  assert.equal(
    group('records').querySelector('[data-navigator-model="run-open"]') !== null,
    true,
    'a working run is reachable without opening its group',
  )
  assert.equal(
    group('records').querySelector('[data-navigator-model="run-done"]'),
    null,
    'a terminal record is collapsed by default',
  )
  assert.match(
    group('records').textContent,
    /2 (closed|cerradas)/,
    'the collapsed records are counted where a person can see them',
  )
  assert.match(
    group('records').textContent,
    /1 failed/,
    'a failed record is called out, not silent',
  )

  // Never a silent filter: the toggle brings every model back.
  const toggle = group('records').querySelector('[data-navigator-toggle]')
  assert.ok(toggle, 'records offer a toggle')
  toggle.click()
  assert.ok(
    group('records').querySelector('[data-navigator-model="run-done"]'),
    'the toggle reveals closed records',
  )
  dom.window.close()
})

it('resolves a relation using its full model address when slugs collide', () => {
  const model = {
    meta: {
      modelId: 'domain',
      models: [
        { id: 'first', title: 'First' },
        { id: 'second', title: 'Second' },
      ],
    },
    elements: [
      {
        id: 'first@same',
        slug: 'same',
        name: 'Wrong',
        modelId: 'first',
        concept: 'Thing',
        fields: {},
      },
      {
        id: 'first@source',
        slug: 'source',
        name: 'Source',
        modelId: 'first',
        concept: 'Thing',
        fields: {},
        relations: [{ field: 'link', target: 'second@same' }],
      },
      {
        id: 'second@same',
        slug: 'same',
        name: 'Right',
        modelId: 'second',
        concept: 'Thing',
        fields: {},
      },
    ],
    matrices: [],
  }
  const { dom, document } = bootConsole({
    model,
    url: 'http://localhost/#navigator&focus=first&concept=Thing&element=first%40source',
  })
  const link = document.querySelector('[data-navigator-graph] button')
  assert.equal(link.textContent, 'Right')
  link.click()
  assert.match(dom.window.location.hash, /^#second@same\?/)
  dom.window.close()
})

it('shows incoming references declared in element fields', () => {
  const model = {
    meta: { modelId: 'alpha', models: [{ id: 'alpha', title: 'Alpha' }] },
    elements: [
      {
        id: 'alpha@source',
        slug: 'source',
        name: 'Source',
        modelId: 'alpha',
        concept: 'Thing',
        fields: { link: '@target' },
      },
      {
        id: 'alpha@target',
        slug: 'target',
        name: 'Target',
        modelId: 'alpha',
        concept: 'Thing',
        fields: {},
      },
    ],
    matrices: [],
  }
  const { dom, document } = bootConsole({
    model,
    url: 'http://localhost/#navigator&focus=alpha&concept=Thing&element=alpha%40target',
  })
  const link = document.querySelector(
    '[data-navigator-graph] [data-navigator-direction="in"] button',
  )
  assert.equal(link.textContent, 'Source')
  dom.window.close()
})

it('finds and opens a member through a generic model hierarchy', () => {
  const model = {
    meta: {
      title: 'Domain',
      modelId: 'domain',
      models: [
        {
          id: 'project-a',
          title: 'Project A',
          storage: { kind: 'instance', concept: 'Project', slug: 'project-a' },
        },
        {
          id: 'project-a/phase-1',
          title: 'Phase 1',
          storage: { kind: 'instance', concept: 'Phase', container: 'project-a', slug: 'phase-1' },
        },
        { id: 'other', title: 'Other' },
      ],
    },
    elements: [
      {
        id: 'project-a/phase-1@task-3',
        slug: 'task-3',
        name: 'Task Three',
        concept: 'Task',
        modelId: 'project-a/phase-1',
        fields: { status: 'active' },
      },
    ],
    matrices: [],
  }
  const { dom, document } = bootConsole({ model, url: 'http://localhost/#navigator' })
  const panel = document.querySelector('#nn-tab-navigator')
  // The tree keeps the name search it always had: a model row is a way in, not a result.
  dom.window.location.hash = '#navigator&q=Task%20Three'
  dom.window.dispatchEvent(new dom.window.Event('hashchange'))
  const row = panel.querySelector('[data-navigator-model="project-a/phase-1"]')
  assert.ok(row, 'the model that holds the matching element stays reachable')
  assert.ok(!panel.textContent.includes('Other'), 'and a model with no match does not')
  // Opening that model is what shows the shared bar and the elements it keeps.
  row.click()
  assert.match(
    decodeURIComponent(dom.window.location.hash.replace(/\+/g, ' ')),
    /q=Task Three/,
    'navigation keeps the current query',
  )
  assert.equal(
    panel.querySelectorAll('.nn-navigator-filter-strip').length,
    0,
    'Navigator uses the unified shell filter bar instead of a local strip',
  )
  const toolbar = document.querySelector('.nn-toolbar')
  assert.ok(toolbar && toolbar.style.display !== 'none', 'shell toolbar is visible on Model sheet')
  assert.ok(toolbar.querySelector('.nn-facet-dropdown'), 'the facets Knowledge shows')
  assert.equal(document.querySelectorAll('#nn-sort-btn').length, 1, 'sort button id is unique')
  // The same facets Knowledge shows are here, and choosing one writes the same token.
  const conceptFacet = toolbar.querySelector('[data-scope-facet="concept"]')
  assert.ok(conceptFacet, 'the concept facet is mounted in the unified scope toolbar')
  const checkbox = conceptFacet.querySelector('.nn-facet-checkbox')
  checkbox.checked = true
  const historyLength = dom.window.history.length
  checkbox.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
  assert.equal(
    dom.window.history.length,
    historyLength,
    'changing a facet replaces the current history entry',
  )
  assert.match(
    decodeURIComponent(dom.window.location.hash.replace(/\+/g, ' ')),
    /q=Task Three concept:Task/,
  )
  assert.equal(
    document.querySelectorAll('#nn-filter-scope').length,
    1,
    'single scope bar host in document',
  )
  assert.ok(
    document.querySelectorAll('#nn-active-filters .nn-active-filter-pill').length >= 1,
    'active chips render in unified active-filters host',
  )
  // A reader reaches that element the way the view offers: through the concept it names.
  const conceptRow = [...panel.querySelectorAll('button')].find(
    (b) => b.querySelector('.nn-navigator-row-label')?.textContent === 'Task',
  )
  assert.ok(conceptRow, 'the concept the filter names is a way in')
  conceptRow.click()
  const elementRow = panel.querySelector('[data-element-table-open="project-a/phase-1@task-3"]')
  assert.ok(elementRow, 'and its table lists the element the filter keeps')
  elementRow.click()
  assert.equal(dom.window.location.hash, '#project-a/phase-1@task-3?q=Task%20Three%20concept:Task')
  assert.ok(panel.querySelector('[data-nn-component="element-card"]'))
  assert.ok(
    [...panel.querySelectorAll('nav[aria-label="Breadcrumb"] a')].some((link) =>
      link.textContent.includes('Project A'),
    ),
  )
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
  assert.equal(dom.window.location.hash, '#ghost-busters')
  const concept = [...panel.querySelectorAll('button')].find(
    (button) => button.querySelector('.nn-navigator-row-label')?.textContent === 'Fleet',
  )
  assert.ok(concept)
  concept.click()
  assert.equal(dom.window.location.hash, '#ghost-busters@concept:fleet')
  const element = panel.querySelector('[data-element-table-open]')
  assert.ok(element, 'the existing element table opens a row')
  const elementBadge = element.closest('tr').querySelector('[data-ku-kind="element"]')
  assert.ok(elementBadge)
  elementBadge.click()
  assert.equal(dom.window.location.hash, '#ghost-busters@ecto-1')
  const card = panel.querySelector('[data-nn-component="element-card"]')
  assert.ok(card)
  assert.equal(card.querySelector('.nn-card-path')?.textContent, 'ghost-busters@ecto-1')
  assert.equal(panel.querySelector('[data-navigator-level="element"]').textContent, 'Element')
  const trail = panel.querySelector('nav[aria-label="Breadcrumb"]')
  assert.ok(trail)
  assert.deepEqual(
    [...trail.querySelectorAll('.nn-breadcrumb-level')].map((level) => level.textContent),
    ['Domain', 'Model', 'Concept', 'Element'],
  )
  assert.equal(trail.querySelectorAll('a.nn-breadcrumb-link').length, 3)
  assert.equal(trail.querySelector('.nn-breadcrumb-current').getAttribute('aria-current'), 'page')
  const conceptCrumb = [...trail.querySelectorAll('a.nn-breadcrumb-link')].find((link) =>
    link.textContent.includes('Fleet'),
  )
  assert.ok(conceptCrumb)
  const conceptHash = conceptCrumb.getAttribute('href')
  conceptCrumb.click()
  assert.equal(dom.window.location.hash, conceptHash)
  assert.equal(conceptHash, '#ghost-busters@concept:fleet')
  const url = dom.window.location.href
  const reopened = bootConsole({ url })
  assert.ok(reopened.document.querySelector('#nn-tab-navigator [data-element-table-open]'))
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
  assert.match(dom.window.location.hash, /^#beta@two\?from=/)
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
  // The bar writes the query into the address; the view answers it from there.
  dom.window.location.hash = '#navigator&focus=shelf%2Fone&concept=Book&q=Second'
  dom.window.dispatchEvent(new dom.window.Event('hashchange'))
  assert.match(dom.window.location.hash, /q=Second/)
  assert.doesNotMatch(panel.textContent, /First/)
  panel.querySelector('[data-element-table-open="shelf/two@two"]').click()
  assert.equal(dom.window.location.hash, '#shelf/two@two?q=Second')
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
    url: 'http://localhost/#navigator&focus=verify-lineage-1&concept=Procedure+Run',
  })
  const panel = document.querySelector('#nn-tab-navigator')
  const row = panel.querySelector('[data-element-table-open="verify-lineage-1@verify-lineage-1"]')
  assert.ok(row)
  // The field is the row under the Fields heading, never an item of the Sort menu.
  const fieldsHead = [...panel.querySelectorAll('h3')].find((h) => h.textContent === 'Fields')
  assert.ok(fieldsHead, 'the concept lists its fields')
  const field = [...panel.querySelectorAll('button.btn.btn-ghost.btn-sm')].find(
    (button) => button.textContent === 'procedure',
  )
  assert.ok(field, 'the field button is the one the sheet opens')
  field.click()
  assert.equal(dom.window.location.hash, '#verify-lineage-1@concept:procedure-run&procedure')
  assert.match(panel.textContent, /Address of the Procedure/)
  const conceptCrumb = [...panel.querySelectorAll('nav[aria-label="Breadcrumb"] a')].find((link) =>
    link.textContent.includes('Procedure Run'),
  )
  assert.ok(conceptCrumb)
  conceptCrumb.click()
  const reopenedRow = panel.querySelector(
    '[data-element-table-open="verify-lineage-1@verify-lineage-1"]',
  )
  assert.ok(reopenedRow)
  reopenedRow.click()
  assert.ok(panel.querySelector('[data-nn-component="element-card"]'))
  assert.equal(dom.window.location.hash, '#verify-lineage-1@verify-lineage-1')
  dom.window.close()
})

// Issue #1506: the element sheet listed only the fields written in the document, so a
// declared field with no value was invisible and could not be filled from the Navigator.
it('lists every declared concept field on the element sheet, empty ones included', () => {
  const model = {
    meta: { modelId: 'alpha', models: [{ id: 'alpha', title: 'Alpha' }] },
    elements: [
      {
        id: 'alpha@show',
        slug: 'show',
        name: 'Show',
        modelId: 'alpha',
        concept: 'Series',
        fields: { title: 'Best practices', language: 'es' },
      },
    ],
    matrices: [],
  }
  const schema = {
    concepts: [
      {
        name: 'Series',
        fields: [
          { name: 'title', type: 'text' },
          { name: 'language', type: 'text' },
          { name: 'budget', type: 'number' },
          { name: 'captions', type: 'select' },
        ],
      },
    ],
  }
  const { dom, document } = bootConsole({
    model,
    schema,
    url: 'http://localhost/#navigator&focus=alpha&concept=Series&element=alpha%40show',
  })
  const card = document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
  assert.ok(card, 'the element sheet renders')
  const names = [...card.querySelectorAll('[data-ku-pair="field"]')].map((b) =>
    b.getAttribute('data-field'),
  )
  assert.deepEqual(
    names,
    ['title', 'language', 'budget', 'captions'],
    'written first, then declared',
  )
  const empty = card.querySelector('[data-ku-pair="field"][data-field="budget"]')
  assert.equal(empty.getAttribute('data-field-empty'), 'true', 'an unset field is marked empty')
  assert.ok(
    empty.closest('.nn-ku-wrap').querySelector('[data-ku-more]'),
    'an unset field keeps the badge affordance that opens its edit modal',
  )
  dom.window.close()
})
