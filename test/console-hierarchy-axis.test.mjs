import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, nnConsole } from './helpers/console-boot.mjs'

const ELEMENTS = [
  {
    id: 'series',
    slug: 'series',
    name: 'Series',
    concept: 'Series',
    modelId: 'catalog',
    fields: {},
  },
  {
    id: 'episode',
    slug: 'episode',
    name: 'Episode',
    concept: 'Video',
    modelId: 'series/episode',
    fields: { container: 'series' },
  },
  {
    id: 'scene',
    slug: 'scene',
    name: 'Scene',
    concept: 'Scene',
    modelId: 'series/episode',
    fields: { parentSlug: 'episode' },
  },
  {
    id: 'layer',
    slug: 'layer',
    name: 'Layer',
    concept: 'Layer',
    modelId: 'series/episode',
    parentSlug: 'scene',
    fields: {},
  },
]

describe('configurable hierarchy axis', () => {
  it('resolves parentSlug and container through a declared resolver chain', () => {
    assert.equal(
      nnConsole.resolveAxisParent(ELEMENTS[1], ELEMENTS, ['container', 'parentSlug']).id,
      'series',
    )
    assert.equal(
      nnConsole.resolveAxisParent(ELEMENTS[2], ELEMENTS, ['container', 'parentSlug']).id,
      'episode',
    )
    assert.equal(
      nnConsole.resolveAxisParent(ELEMENTS[3], ELEMENTS, ['container', 'parentSlug']).id,
      'scene',
    )
  })

  it('allows an ordinary declared field such as col to act as the parent reference', () => {
    const elements = [
      { id: 'column-a', slug: 'column-a', modelId: 'm1', fields: {} },
      { id: 'column-b', slug: 'column-b', modelId: 'm2', fields: { col: 'column-a' } },
      { id: 'column-c', slug: 'column-c', modelId: 'm1', fields: { col: 'column-a' } },
    ]
    assert.equal(nnConsole.resolveAxisParent(elements[1], elements, 'col'), elements[0])
    assert.equal(
      nnConsole.resolveAxisParent(elements[1], elements, { field: 'col', sameModel: true }),
      null,
    )
    assert.equal(
      nnConsole.resolveAxisParent(elements[2], elements, { field: 'col', sameModel: true }),
      elements[0],
    )
    assert.equal(
      nnConsole.resolveAxisParent(elements[2], elements, { resolver: ['container', 'col'] }),
      elements[0],
    )
  })

  it('resolves a distributed instance and its non-instance child scenes and layers', () => {
    const models = [
      {
        id: 'hombre-decimo',
        storage: { kind: 'instance', concept: 'Series', slug: 'hombre-decimo' },
      },
      {
        id: 'hombre-decimo/e01-georec',
        storage: {
          kind: 'instance',
          concept: 'Video',
          slug: 'e01-georec',
          container: 'hombre-decimo',
        },
      },
    ]
    const realElements = [
      {
        id: 'hombre-decimo@hombre-decimo',
        slug: 'hombre-decimo',
        name: 'Hombre Decimo',
        concept: 'Series',
        modelId: 'hombre-decimo',
        fields: {},
      },
      {
        id: 'hombre-decimo/e01-georec@e01-georec',
        slug: 'e01-georec',
        name: 'E01 Georec',
        concept: 'Video',
        modelId: 'hombre-decimo/e01-georec',
        fields: {},
      },
      {
        id: 'hombre-decimo/e01-georec@00-gancho',
        slug: '00-gancho',
        name: '00 Gancho',
        concept: 'Scene',
        modelId: 'hombre-decimo/e01-georec',
        fields: {},
      },
      {
        id: 'hombre-decimo/e01-georec@avatar-gancho',
        slug: 'avatar-gancho',
        name: 'Avatar Gancho',
        concept: 'Layer',
        modelId: 'hombre-decimo/e01-georec',
        parentSlug: '00-gancho',
        fields: {},
      },
    ]
    assert.equal(
      nnConsole.resolveAxisParent(realElements[0], realElements, ['container', 'parentSlug'], {
        models,
      }),
      null,
    )
    assert.equal(
      nnConsole.resolveAxisParent(realElements[1], realElements, ['container', 'parentSlug'], {
        models,
      }),
      realElements[0],
    )
    assert.equal(
      nnConsole.resolveAxisParent(realElements[2], realElements, ['container', 'parentSlug'], {
        models,
      }),
      realElements[1],
    )
    assert.equal(
      nnConsole.resolveAxisParent(realElements[3], realElements, ['container', 'parentSlug'], {
        models,
      }),
      realElements[2],
    )
  })

  it('resolves a distributed instance to its containing model element', () => {
    const episode = { ...ELEMENTS[1], fields: {} }
    const models = [
      { id: 'series', storage: { kind: 'distributed' } },
      { id: 'series/episode', storage: { kind: 'instance', container: 'Video' } },
    ]
    assert.equal(
      nnConsole.resolveAxisParent(episode, ELEMENTS, 'container', { models }).id,
      'series',
    )
  })

  it('parses and preserves the selected hierarchy axis in shared view links', () => {
    assert.equal(nnConsole.parseViewHash('#explorer&q=Scene&g=content').g, 'content')
    assert.equal(
      nnConsole.buildViewHash('explorer', 'Episode', '#explorer&q=Scene&g=content'),
      '#explorer&q=Episode&g=content',
    )
  })

  it('renders a hierarchy as expandable treegrid rows in document order', () => {
    const { dom, document } = bootConsole({ url: 'http://localhost/#explorer&g=content' })
    const host = document.createElement('section')
    document.body.appendChild(host)

    nnConsole.mountElementTable(
      document,
      ELEMENTS,
      [],
      [],
      { key: 'name', dir: 'asc' },
      { fields: [] },
      () => {},
      'catalog',
      {
        target: host,
        onPick: () => {},
        selectedId: 'scene',
        hierarchy: {
          axes: [{ id: 'content', resolver: ['container', 'parentSlug'] }],
        },
      },
    )

    const table = host.querySelector('.nn-element-table')
    assert.equal(table.getAttribute('role'), 'treegrid')
    assert.equal(
      table.querySelector('[data-element-table-open="scene"]').getAttribute('aria-current'),
      'true',
    )
    const rows = [...table.querySelectorAll('tbody tr[data-element-id]')]
    assert.deepEqual(
      rows.map((row) => row.dataset.elementId),
      ['series', 'episode', 'scene', 'layer'],
    )
    assert.deepEqual(
      rows.map((row) => row.getAttribute('aria-level')),
      ['1', '2', '3', '4'],
    )
    assert.equal(rows[0].getAttribute('aria-expanded'), 'true')

    rows[0].querySelector('[data-treegrid-toggle]').click()
    assert.equal(rows[0].getAttribute('aria-expanded'), 'false')
    assert.equal(rows[1].hidden, true)
    assert.equal(rows[2].hidden, true)
    assert.equal(rows[3].hidden, true)
    dom.window.close()
  })

  it('keeps cyclic elements reachable without expanding forever', () => {
    const { dom, document } = bootConsole()
    const host = document.createElement('section')
    document.body.appendChild(host)
    const cyclic = [
      { id: 'one', name: 'One', concept: 'Thing', fields: { parentSlug: 'two' } },
      { id: 'two', name: 'Two', concept: 'Thing', fields: { parentSlug: 'one' } },
    ]
    nnConsole.mountElementTable(document, cyclic, [], [], {}, { fields: [] }, () => {}, '', {
      target: host,
      hierarchy: { resolver: 'parentSlug' },
    })
    assert.equal(host.querySelectorAll('tbody tr[data-element-id]').length, 2)
    dom.window.close()
  })

  it('keeps later paginated descendants hidden beneath a collapsed parent', () => {
    const { dom, document } = bootConsole()
    const host = document.createElement('section')
    document.body.appendChild(host)
    const many = [
      { id: 'root', name: 'Root', concept: 'Thing', fields: {} },
      ...Array.from({ length: 119 }, (_, index) => ({
        id: `child-${index}`,
        name: `Child ${index}`,
        concept: 'Thing',
        fields: { parentSlug: 'root' },
      })),
    ]
    nnConsole.mountElementTable(document, many, [], [], {}, { fields: [] }, () => {}, '', {
      target: host,
      hierarchy: { resolver: 'parentSlug' },
    })
    host.querySelector('[data-treegrid-toggle]').click()
    host.querySelector('.nn-load-more').click()
    const rows = [...host.querySelectorAll('tbody tr[data-element-id]')]
    assert.equal(rows.length, 120)
    assert.ok(rows.slice(1).every((row) => row.hidden))
    dom.window.close()
  })

  it('offers declared structures in a dedicated View button outside Filter and stores the axis in the URL', () => {
    const { dom, document } = bootConsole({ url: 'http://localhost/#explorer&q=scene' })
    const changes = []
    nnConsole.renderFilterBar(
      document,
      { meta: {}, elements: ELEMENTS },
      () => {},
      'scene',
      null,
      null,
      {
        hierarchy: {
          axes: [{ id: 'content', label: 'Series → Episodes → Scenes → Layers' }],
          onChange: (value) => changes.push(value),
        },
      },
    )

    const viewBtn = document.querySelector('[data-nn-view-btn="true"]')
    const viewMenu = document.querySelector('[data-nn-view-menu="true"]')
    assert.ok(viewBtn, 'dedicated View button is rendered')
    assert.match(viewBtn.textContent, /View/)
    assert.ok(viewMenu, 'View popover menu is rendered')
    assert.equal(
      viewBtn.closest('[data-nn-filter-hub-menu="true"]'),
      null,
      'View button sits outside the Filter Hub popover',
    )
    assert.equal(
      document.querySelector('[data-nn-filter-hub-menu="true"] [data-facet="structure"]'),
      null,
      'Filter Hub no longer contains Structure',
    )

    viewBtn.click()
    assert.ok(viewMenu.classList.contains('open'), 'View menu opens on click')
    const option = viewMenu.querySelector('[data-hierarchy-axis="content"]')
    assert.ok(option, 'declared axis option is listed in View menu')
    option.click()

    assert.equal(dom.window.location.hash, '#navigator&q=scene&g=content')
    assert.deepEqual(changes, ['content'])
    dom.window.close()
  })

  it('wires hierarchy declarations from ctx.filter.configure into the dedicated View control', () => {
    const registry = nnConsole.createViewRegistry()
    let restoredAxis = ''
    registry.register({
      id: 'hierarchy-demo',
      title: 'Hierarchy',
      icon: 'network',
      order: 20,
      kind: 'editable',
      mount(ctx) {
        restoredAxis = ctx.filter.getHierarchy()
        ctx.filter.configure({
          elements: ELEMENTS,
          hierarchy: {
            axes: [
              { id: 'content', label: 'Content hierarchy', resolver: ['container', 'parentSlug'] },
            ],
          },
        })
      },
    })
    const { dom, document } = bootConsole({
      registry,
      model: { meta: { title: 'Hierarchy test', modelId: 'catalog' }, elements: ELEMENTS },
      url: 'http://localhost/#hierarchy-demo&g=content',
    })
    assert.equal(restoredAxis, 'content')
    const viewBtn = document.querySelector('[data-nn-view-btn="true"]')
    assert.ok(viewBtn.classList.contains('active'), 'View button marks active axis')
    assert.equal(
      document
        .querySelector('[data-nn-view-menu="true"] [data-hierarchy-axis="content"]')
        .getAttribute('aria-checked'),
      'true',
    )
    dom.window.close()
  })

  it('re-notifies a view and preserves its tab when View changes from an empty hash', () => {
    const registry = nnConsole.createViewRegistry()
    const seen = []
    registry.register({
      id: 'hierarchy-demo',
      title: 'Hierarchy',
      icon: 'network',
      order: 20,
      kind: 'editable',
      mount(ctx) {
        ctx.filter.configure({
          elements: ELEMENTS,
          hierarchy: {
            axes: [
              { id: 'content', label: 'Content hierarchy', resolver: ['container', 'parentSlug'] },
            ],
          },
          onChange(filtered, query, meta) {
            seen.push({
              count: filtered.length,
              axis: ctx.filter.getHierarchy(),
              metaAxis: meta.hierarchy,
            })
          },
        })
      },
    })
    const { dom, document } = bootConsole({
      registry,
      config: { defaultView: 'hierarchy-demo' },
      model: { meta: { title: 'Hierarchy test', modelId: 'catalog' }, elements: ELEMENTS },
    })

    document.querySelector('[data-nn-view-btn="true"]').click()
    document.querySelector('[data-nn-view-menu="true"] [data-hierarchy-axis="content"]').click()

    assert.equal(dom.window.location.hash, '#hierarchy-demo&g=content')
    assert.deepEqual(seen[seen.length - 1], {
      count: ELEMENTS.length,
      axis: 'content',
      metaAxis: 'content',
    })
    dom.window.close()
  })

  it('infers containment and reference-field axes from schema, models, and elements', () => {
    const models = [
      {
        id: 'hombre-decimo',
        storage: { kind: 'instance', concept: 'Series', slug: 'hombre-decimo' },
      },
      {
        id: 'hombre-decimo/e01-georec',
        storage: {
          kind: 'instance',
          concept: 'Video',
          slug: 'e01-georec',
          container: 'hombre-decimo',
        },
      },
    ]
    const realElements = [
      {
        id: 'hombre-decimo@hombre-decimo',
        slug: 'hombre-decimo',
        name: 'Hombre Decimo',
        concept: 'Series',
        modelId: 'hombre-decimo',
        fields: {},
      },
      {
        id: 'hombre-decimo/e01-georec@e01-georec',
        slug: 'e01-georec',
        name: 'E01 GeoRec',
        concept: 'Video',
        modelId: 'hombre-decimo/e01-georec',
        fields: { col: '@hombre-decimo' },
      },
      {
        id: 'hombre-decimo/e01-georec@00-gancho',
        slug: '00-gancho',
        name: '00 Gancho',
        concept: 'Scene',
        modelId: 'hombre-decimo/e01-georec',
        fields: {},
      },
      {
        id: 'hombre-decimo/e01-georec@avatar-gancho',
        slug: 'avatar-gancho',
        name: 'Avatar Gancho',
        concept: 'Layer',
        modelId: 'hombre-decimo/e01-georec',
        parentSlug: '00-gancho',
        fields: {},
      },
    ]
    const schema = {
      concepts: [
        {
          name: 'Video',
          fields: [
            { name: 'col', type: 'reference' },
            { name: 'unused_ref', type: 'reference' },
            { name: 'title', type: 'string' },
          ],
        },
      ],
    }

    const axes = nnConsole.inferHierarchyAxes(realElements, models, schema)
    assert.deepEqual(
      axes.map((a) => a.id),
      ['containment', 'col'],
    )
    assert.deepEqual(axes[0].resolver, ['container', 'parentSlug'])
    assert.equal(axes[1].resolver, 'col')
  })

  it('auto-discovers View axes in Navigator Model and Concept sheets and renders treegrid', () => {
    const models = [
      {
        id: 'hombre-decimo',
        title: 'Hombre Decimo',
        blueprint: 'conntent',
        storage: { kind: 'instance', concept: 'Series', slug: 'hombre-decimo' },
      },
      {
        id: 'hombre-decimo/e01-georec',
        title: 'E01 GeoRec',
        blueprint: 'conntent',
        storage: {
          kind: 'instance',
          concept: 'Video',
          slug: 'e01-georec',
          container: 'hombre-decimo',
        },
      },
    ]
    const navElements = [
      {
        id: 'hombre-decimo@hombre-decimo',
        slug: 'hombre-decimo',
        name: 'Hombre Decimo',
        concept: 'Series',
        modelId: 'hombre-decimo',
        fields: {},
      },
      {
        id: 'hombre-decimo/e01-georec@e01-georec',
        slug: 'e01-georec',
        name: 'E01 GeoRec',
        concept: 'Video',
        modelId: 'hombre-decimo/e01-georec',
        fields: {},
      },
      {
        id: 'hombre-decimo/e01-georec@00-gancho',
        slug: '00-gancho',
        name: '00 Gancho',
        concept: 'Scene',
        modelId: 'hombre-decimo/e01-georec',
        fields: {},
      },
      {
        id: 'hombre-decimo/e01-georec@avatar-gancho',
        slug: 'avatar-gancho',
        name: 'Avatar Gancho',
        concept: 'Layer',
        modelId: 'hombre-decimo/e01-georec',
        parentSlug: '00-gancho',
        fields: { col: '@00-gancho' },
      },
      {
        id: 'hombre-decimo/e01-georec@titulo-gancho',
        slug: 'titulo-gancho',
        name: 'Titulo Gancho',
        concept: 'Layer',
        modelId: 'hombre-decimo/e01-georec',
        parentSlug: '00-gancho',
        fields: { col: '@avatar-gancho' },
      },
    ]
    const schema = {
      concepts: [
        { name: 'Series', fields: [] },
        { name: 'Video', fields: [] },
        { name: 'Scene', fields: [] },
        { name: 'Layer', fields: [{ name: 'col', type: 'reference' }] },
      ],
    }

    const { dom, document } = bootConsole({
      model: { meta: { title: 'Content', modelId: 'content', models }, elements: navElements },
      schema,
      url: 'http://localhost/#navigator',
    })

    // Domain root defaults to standard Navigator model tree, with View button available
    const domainViewBtn = document.querySelector('[data-nn-view-btn="true"]')
    assert.ok(domainViewBtn, 'Navigator Domain root exposes View button automatically')
    domainViewBtn.click()
    document.querySelector('[data-nn-view-menu="true"] [data-hierarchy-axis="containment"]').click()
    assert.match(dom.window.location.hash, /#navigator&g=containment/)
    const navPanel = document.getElementById('nn-tab-navigator')
    const domainTable = navPanel.querySelector('.nn-element-table[role="treegrid"]')
    assert.ok(domainTable, 'Navigator Domain root renders treegrid when containment is selected')
    document.querySelector('[data-nn-view-btn="true"]').click()
    document.querySelector('[data-nn-view-menu="true"] [data-hierarchy-axis=""]').click()
    assert.ok(
      navPanel.querySelector('[data-navigator-model="hombre-decimo"]'),
      'switching View back to Flat restores Navigator Domain model tree',
    )
    assert.equal(navPanel.querySelector('.nn-element-table'), null)

    // Model sheet defaults to Flat (preserving standard Navigator rows), with View button ready
    dom.window.location.hash = '#navigator&focus=hombre-decimo'
    dom.window.dispatchEvent(new dom.window.Event('hashchange'))
    const viewBtn = document.querySelector('[data-nn-view-btn="true"]')
    assert.ok(viewBtn, 'Navigator Model sheet exposes View button automatically')
    viewBtn.click()
    document.querySelector('[data-nn-view-menu="true"] [data-hierarchy-axis="containment"]').click()

    assert.match(dom.window.location.hash, /#navigator&.*g=containment/)
    const modelTable = navPanel.querySelector('.nn-element-table[role="treegrid"]')
    assert.ok(modelTable, 'Navigator Model sheet renders treegrid when containment is selected')
    const modelRows = [...modelTable.querySelectorAll('tbody tr[data-element-id]')]
    assert.deepEqual(
      modelRows.map((r) => `${r.dataset.elementId}@L${r.getAttribute('aria-level')}`),
      [
        'hombre-decimo@hombre-decimo@L1',
        'hombre-decimo/e01-georec@e01-georec@L2',
        'hombre-decimo/e01-georec@00-gancho@L3',
        'hombre-decimo/e01-georec@avatar-gancho@L4',
        'hombre-decimo/e01-georec@titulo-gancho@L4',
      ],
    )

    // Concept sheet with reference field `col` renders treegrid along `col`
    dom.window.location.hash = '#navigator&focus=hombre-decimo/e01-georec&concept=Layer&g=col'
    dom.window.dispatchEvent(new dom.window.Event('hashchange'))
    const conceptTable = navPanel.querySelector('.nn-element-table[role="treegrid"]')
    assert.ok(conceptTable, 'Navigator Concept sheet renders treegrid for reference field axis')
    const conceptRows = [...conceptTable.querySelectorAll('tbody tr[data-element-id]')]
    assert.deepEqual(
      conceptRows.map((r) => `${r.dataset.elementId}@L${r.getAttribute('aria-level')}`),
      ['hombre-decimo/e01-georec@avatar-gancho@L1', 'hombre-decimo/e01-georec@titulo-gancho@L2'],
    )
    dom.window.close()
  })
})
