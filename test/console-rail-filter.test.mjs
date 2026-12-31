import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, nnConsole } from './helpers/console-boot.mjs'

// How many knowledge units Navigator shows: the matches of a query, or every unit at the root.
function shownUnits(document) {
  const text = document.getElementById('nn-tab-navigator').textContent
  const matched = /Matching Knowledge Units \((\d+)\)/.exec(text)
  const total = /(\d+) knowledge units/.exec(text)
  const fromNav = (matched || total || [])[1]
  if (fromNav !== undefined) return Number(fromNav)
  const pill = document.querySelector('[data-nn-filter-count]')
  return Number(pill?.textContent?.match(/(\d+)/)?.[1] || 0)
}

const MODEL = {
  meta: { title: 'Rail Lab', modelId: 'rail-lab', modelVersion: 'V_1-0-0' },
  elements: [
    { id: 'a1', concept: 'Alpha', name: 'A', fields: {}, hash: '0123456789abcdef' },
    { id: 'b1', concept: 'Beta', name: 'B', fields: {}, hash: '0123456789abcdef' },
    { id: 'g1', concept: 'Gamma', name: 'G', fields: {}, hash: '0123456789abcdef' },
  ],
  matrices: [],
}

describe('retired #nn-rail and ScopeFilterBar multi-select concept filter (OR)', () => {
  it('retires #nn-rail from Knowledge in favour of the ScopeFilterBar', () => {
    const { document } = bootConsole({
      model: MODEL,
      schema: { concepts: [{ name: 'Alpha' }, { name: 'Beta' }, { name: 'Gamma' }] },
      config: { needs: ['fulltext-search', 'feedback-export'] },
    })
    assert.equal(document.getElementById('nn-rail'), null, '#nn-rail is retired')
    assert.equal(document.querySelector('aside.nn-rail'), null, 'no rail sidebar rendered')
  })

  it('accumulates concepts on check and toggles one off on uncheck via ScopeFilterBar', () => {
    const { dom, document } = bootConsole({
      model: MODEL,
      schema: { concepts: [{ name: 'Alpha' }, { name: 'Beta' }, { name: 'Gamma' }] },
    })
    const search = document.getElementById('nn-search')
    const cards = () => shownUnits(document)
    const toggleConcept = (name, checked) => {
      const cb = [
        ...document.querySelectorAll(
          '#nn-filter-scope [data-scope-facet="concept"] input[type="checkbox"]',
        ),
      ].find((input) => input.getAttribute('data-facet-value') === name)
      assert.ok(cb, `concept checkbox for ${name}`)
      cb.checked = checked
      cb.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
    }

    toggleConcept('Alpha', true)
    assert.equal(search.value, 'concept:Alpha')
    assert.equal(cards(), 1)

    toggleConcept('Beta', true)
    assert.equal(search.value, 'concept:Alpha concept:Beta')
    assert.equal(cards(), 2, 'two concepts union their elements')

    toggleConcept('Beta', false)
    assert.equal(search.value, 'concept:Alpha', 'unchecking removes the concept')
    assert.equal(cards(), 1)
  })
})

describe('ScopeFilterBar model and concept facets scope cleanly per model', () => {
  const TWO_MODELS = {
    meta: {
      title: 'Rail Lab',
      modelId: 'rail-lab',
      modelVersion: 'V_1-0-0',
      models: [
        {
          id: 'shelves/a/one_TestLab',
          title: 'One',
          filePath: 'one.md',
          elementCount: 2,
          blueprint: 'TestLab',
        },
        {
          id: 'shelves/b/two_TestLab',
          title: 'Two',
          filePath: 'two.md',
          elementCount: 3,
          blueprint: 'TestLab',
        },
      ],
    },
    elements: [
      {
        id: 'a1',
        concept: 'Book',
        name: 'A book',
        modelId: 'shelves/a/one_TestLab',
        fields: {},
        hash: '0'.repeat(16),
      },
      {
        id: 'a2',
        concept: 'Chapter',
        name: 'A chapter',
        modelId: 'shelves/a/one_TestLab',
        fields: {},
        hash: '0'.repeat(16),
      },
      {
        id: 'b1',
        concept: 'Book',
        name: 'B book 1',
        modelId: 'shelves/b/two_TestLab',
        fields: {},
        hash: '0'.repeat(16),
      },
      {
        id: 'b2',
        concept: 'Book',
        name: 'B book 2',
        modelId: 'shelves/b/two_TestLab',
        fields: {},
        hash: '0'.repeat(16),
      },
      {
        id: 'b3',
        concept: 'Book',
        name: 'B book 3',
        modelId: 'shelves/b/two_TestLab',
        fields: {},
        hash: '0'.repeat(16),
      },
    ],
    matrices: [],
  }

  it('cascades model selection to concept counts and filters accurately', () => {
    const { dom, document } = bootConsole({
      model: TWO_MODELS,
      schema: { concepts: [{ name: 'Book' }, { name: 'Chapter' }] },
    })
    const search = document.getElementById('nn-search')
    const cards = () => shownUnits(document)
    const toggle = (facet, val, checked) => {
      const cb = [
        ...document.querySelectorAll(
          `#nn-filter-scope [data-scope-facet="${facet}"] input[type="checkbox"]`,
        ),
      ].find((input) => input.getAttribute('data-facet-value') === val)
      assert.ok(cb, `${facet} checkbox for ${val}`)
      cb.checked = checked
      cb.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
    }

    toggle('model', 'shelves/a/one_TestLab', true)
    assert.equal(search.value, 'model:shelves/a/one_TestLab')
    assert.equal(cards(), 2, "model A's two elements")

    toggle('concept', 'Book', true)
    assert.equal(search.value, 'model:shelves/a/one_TestLab concept:Book')
    assert.equal(cards(), 1, "only model A's Book")

    toggle('concept', 'Chapter', true)
    assert.equal(search.value, 'model:shelves/a/one_TestLab concept:Book concept:Chapter')
    assert.equal(cards(), 2, "model A's Book and its Chapter")

    toggle('model', 'shelves/a/one_TestLab', false)
    toggle('concept', 'Book', false)
    toggle('concept', 'Chapter', false)
    assert.equal(search.value, '')
    assert.equal(cards(), 5, 'every element is back')
  })
})

describe('ScopeFilterBar concept facets render addressed knowledge units', () => {
  it('paints concept facet entries as addressed section badges with concept icon', () => {
    const { document } = bootConsole({
      model: MODEL,
      schema: {
        concepts: [{ name: 'Alpha', icon: 'swords' }, { name: 'Beta' }],
      },
    })
    const badge = document.querySelector(
      '#nn-filter-scope [data-scope-facet="concept"] [data-ku-kind="section"]',
    )
    assert.ok(badge, 'concept facet is a Ku section badge')
    assert.match(badge.getAttribute('data-ku-address'), /rail-lab@concept:alpha/i)
    assert.equal(badge.getAttribute('data-ku-home'), 'knowledge')
    assert.ok(badge.querySelector('.nn-ku-icon svg'), 'concept badge renders the concept icon')
  })
})

describe('field facet: tags: is exact membership (AND), | is any-of', () => {
  const el = (id, tags, fields = {}) => ({
    id,
    concept: 'C',
    name: id,
    fields: { ...fields, tags },
  })
  const ids = (list, q) => nnConsole.filterElements(list, q).map((e) => e.id)

  it('repeated tags: tokens narrow with AND', () => {
    const list = [el('A', ['ai', 'pricing']), el('B', ['ai'])]
    assert.deepEqual(ids(list, 'tags:ai tags:pricing'), ['A'])
    assert.deepEqual(ids(list, 'tags:ai'), ['A', 'B'])
  })

  it('tags: is exact membership, not substring, and case-insensitive', () => {
    const list = [el('R', ['retail']), el('A', ['ai'])]
    assert.deepEqual(ids(list, 'tags:ai'), ['A'])
    assert.deepEqual(ids(list, 'tags:AI'), ['A'])
  })

  it('tags:a|b widens with OR within one token', () => {
    const list = [el('A', ['ai']), el('B', ['pricing']), el('C', ['ops'])]
    assert.deepEqual(ids(list, 'tags:ai|pricing'), ['A', 'B'])
  })

  it('mixes AND and any-of', () => {
    const list = [el('A', ['core', 'ai']), el('B', ['core', 'pricing']), el('C', ['ai'])]
    assert.deepEqual(ids(list, 'tags:core tags:ai|pricing'), ['A', 'B'])
  })

  it('works for any multi-valued field', () => {
    const list = [
      { id: 'A', concept: 'C', name: 'A', fields: { labels: ['x', 'y'] } },
      { id: 'B', concept: 'C', name: 'B', fields: { labels: ['y'] } },
    ]
    assert.deepEqual(ids(list, 'labels:x'), ['A'])
  })

  it('matches inherited concept-level values', () => {
    const list = [
      {
        id: 'I',
        concept: 'C',
        name: 'I',
        fields: {},
        inherited: { tags: { value: ['core'], from: 'C' } },
      },
    ]
    assert.deepEqual(ids(list, 'tags:core'), ['I'])
  })

  it('a Field named tags IS a facet source', () => {
    const list = [el('F', ['ai'])]
    assert.deepEqual(ids(list, 'tags:ai'), ['F'])
  })

  it('legacy tag: / tag-any: tokens are not special', () => {
    const list = [el('A', ['ai'])]
    assert.deepEqual(ids(list, 'tag:ai'), [], 'no Field named tag')
    assert.deepEqual(ids(list, 'tag-any:ai'), [], 'no Field named tag-any')
  })

  it('an operator with no value constrains nothing while typing', () => {
    const list = [el('A', ['ai']), el('B', ['pricing'])]
    assert.deepEqual(ids(list, 'tags:'), ['A', 'B'])
    assert.deepEqual(ids(list, 'tags:ai tags:'), ['A'])
  })
})

describe('element and dynamic field qualifiers', () => {
  const el = (id, name, fields = {}, relations = []) => ({
    id,
    name,
    concept: 'Device',
    fields,
    relations,
  })
  const ids = (list, q) => nnConsole.filterElements(list, q).map((e) => e.id)

  const items = [
    el('ecto-1', 'Ghost Mobile', { role: 'Interceptor', priority: 5, year: '1984' }),
    el('trap-1', 'Muon Trap', { role: 'Containment', priority: 3, year: '1984' }),
    el('pack-1', 'Proton Pack', { priority: 2, year: '1983' }, [
      { field: 'assignedTo', targetLabel: 'Peter' },
    ]),
  ]

  it('filters by element id or name', () => {
    assert.deepEqual(ids(items, 'element:ecto'), ['ecto-1'])
    assert.deepEqual(ids(items, 'element:"Ghost Mobile"'), ['ecto-1'])
    assert.deepEqual(ids(items, 'id:trap-1'), ['trap-1'])
    assert.deepEqual(ids(items, '-element:pack'), ['ecto-1', 'trap-1'])
  })

  it('filters by direct field name and value', () => {
    assert.deepEqual(ids(items, 'role:Interceptor'), ['ecto-1'])
    assert.deepEqual(ids(items, 'role:containment'), ['trap-1'])
    assert.deepEqual(ids(items, '-role:Interceptor'), ['trap-1', 'pack-1'])
  })

  it('filters using field:name=value syntax', () => {
    assert.deepEqual(ids(items, 'field:role=Interceptor'), ['ecto-1'])
    assert.deepEqual(ids(items, 'field:role:Containment'), ['trap-1'])
  })

  it('filters numbers with comparison operators', () => {
    assert.deepEqual(ids(items, 'priority:>3'), ['ecto-1'])
    assert.deepEqual(ids(items, 'priority:>=3'), ['ecto-1', 'trap-1'])
    assert.deepEqual(ids(items, 'priority:<3'), ['pack-1'])
    assert.deepEqual(ids(items, 'priority:<=3'), ['trap-1', 'pack-1'])
  })

  it('resolves field values from relations if field is empty', () => {
    assert.deepEqual(ids(items, 'assignedTo:Peter'), ['pack-1'])
  })

  it('supports negation with both - and ! prefixes', () => {
    assert.deepEqual(ids(items, '!role:Interceptor'), ['trap-1', 'pack-1'])
    assert.deepEqual(ids(items, '-priority:>3'), ['trap-1', 'pack-1'])
  })

  it('supports explicit OR and parentheses grouping (x OR y) AND z', () => {
    // (role:Interceptor OR role:Containment) AND priority:>3 -> only ecto-1 (priority 5, trap-1 is priority 3)
    assert.deepEqual(ids(items, '(role:Interceptor OR role:Containment) AND priority:>3'), [
      'ecto-1',
    ])
    // role:Interceptor OR role:Containment without priority constraint -> ecto-1, trap-1
    assert.deepEqual(ids(items, 'role:Interceptor OR role:Containment'), ['ecto-1', 'trap-1'])
    // (year:1984 OR year:1983) AND priority:<=3 -> trap-1, pack-1
    assert.deepEqual(ids(items, '(year:1984 OR year:1983) AND priority:<=3'), ['trap-1', 'pack-1'])
  })
})

describe('filter help and field facet values (S4/U4)', () => {
  it('offers a two-step field facet and keeps the AND/OR help on hover', () => {
    const MODEL = {
      meta: { title: 'Rail Lab', modelId: 'rail-lab', modelVersion: 'V_1-0-0' },
      elements: [
        {
          id: 'a',
          concept: 'C',
          name: 'A',
          fields: { tags: ['ai', 'pricing'] },
          hash: '0'.repeat(16),
        },
      ],
      matrices: [],
    }
    const schema = {
      concepts: [{ name: 'C', fields: [{ name: 'tags', type: 'select', multiple: true }] }],
    }
    const { document } = bootConsole({ model: MODEL, schema })
    const toolbar = document.querySelector('.nn-toolbar')
    // The shell fixture already provides the filter hosts; reuse them (creating a
    // duplicate id would leave getElementById pointing at the fixture's empty div).
    const host = document.getElementById('nn-filter-facets')

    // Two tokens so an AND/OR connector is rendered between them.
    nnConsole.renderFilterBar(
      document,
      { meta: MODEL.meta, elements: MODEL.elements, schema },
      () => {},
      'tags:ai role:Interceptor',
    )

    // The explanation is NOT visible UI any more. It lives on the AND/OR connector's
    // tooltip (a segmented control, asserted in the dedicated test below where two
    // clauses make the connector render).
    assert.equal(document.querySelector('[data-nn-filter-help]'), null, 'no visible help block')
    assert.doesNotMatch(
      toolbar.textContent || '',
      /combine with AND/,
      'the sentence is out of the UI',
    )

    // Level 1: only the FIELD name. Its values appear only after choosing it.
    const fieldsWrap = Array.from(host.querySelectorAll('.nn-facet-dropdown')).find((w) =>
      /Fields/.test(w.textContent),
    )
    assert.ok(fieldsWrap, 'the Fields facet dropdown')
    const fieldsBtn = fieldsWrap.querySelector('.nn-facet-btn')
    fieldsBtn.dispatchEvent(new document.defaultView.Event('click', { bubbles: true }))
    const firstField = fieldsWrap.querySelector('.nn-facet-menu .nn-facet-item')
    assert.ok(firstField, 'a field row in the first step')
    assert.match(firstField.textContent, /tags/)
    assert.doesNotMatch(
      host.textContent,
      /pricing/,
      'values are not listed before picking the field',
    )
    firstField.dispatchEvent(new document.defaultView.Event('click', { bubbles: true }))
    assert.match(host.textContent, /ai/, 'the tags value is listed after picking the field')
    assert.match(host.textContent, /pricing/, 'every value of the multi-valued field is listed')
  })

  it('renders the AND/OR segmented control with its tooltip hint and rewrites the query on toggle', () => {
    const MODEL = {
      meta: { title: 'Rail Lab', modelId: 'rail-lab', modelVersion: 'V_1-0-0' },
      elements: [
        { id: 'a', concept: 'C', name: 'A', fields: { tags: ['ai'] }, hash: '0'.repeat(16) },
      ],
      matrices: [],
    }
    const schema = {
      concepts: [{ name: 'C', fields: [{ name: 'tags', type: 'select', multiple: true }] }],
    }
    const { document } = bootConsole({ model: MODEL, schema })
    // The connector and the addressed pills live in the active-filters host, which
    // the shell fixture provides.
    const active = document.getElementById('nn-active-filters')

    let nextQuery = null
    nnConsole.renderFilterBar(
      document,
      { meta: MODEL.meta, elements: MODEL.elements, schema },
      (q) => {
        nextQuery = q
      },
      // Two clauses so an AND/OR connector renders between them.
      'tags:ai role:Interceptor',
    )

    const toggle = active.querySelector('.nn-op-toggle')
    assert.ok(toggle, 'the connector is a segmented control (.nn-op-toggle)')
    assert.equal(toggle.getAttribute('role'), 'group', 'the connector is a labelled group')
    assert.match(
      toggle.getAttribute('title') || '',
      /combine with AND/i,
      'the AND/OR explanation lives on the tooltip',
    )
    assert.doesNotMatch(
      active.textContent || '',
      /combine with AND/i,
      'and not in the visible text',
    )

    const buttons = Array.from(toggle.querySelectorAll('.nn-op-btn'))
    assert.equal(buttons.length, 2, 'one button per connector value')
    assert.equal(toggle.querySelector('.nn-op-btn.active').textContent, 'AND')

    const orBtn = buttons.find((b) => b.textContent === 'OR')
    orBtn.dispatchEvent(new document.defaultView.Event('click', { bubbles: true }))
    assert.equal(
      nextQuery,
      '(tags:ai OR role:Interceptor)',
      'clicking the opposite option rewrites the query',
    )
  })
})

// The filter bar is the one place that renders the facet dropdowns and the active
// chips. The Navigator mounts the same bar in its own panel (no duplicate ids), so the
// markup it produces is a contract: identical nodes, in the same order, for the same
// query. This test freezes that shape.
describe('renderFilterBar markup', () => {
  const MODEL = {
    meta: { title: 'Rail Lab', modelId: 'rail-lab', modelVersion: 'V_1-0-0' },
    elements: [
      {
        id: 'a1',
        concept: 'Alpha',
        name: 'A',
        fields: { status: 'active' },
        hash: '0123456789abcdef',
      },
      {
        id: 'b1',
        concept: 'Beta',
        name: 'B',
        fields: { status: 'paused' },
        hash: '0123456789abcdef',
      },
    ],
    matrices: [],
  }
  const schema = {
    concepts: [
      {
        name: 'Alpha',
        fields: [{ name: 'status', type: 'select', options: ['active', 'paused'] }],
      },
      { name: 'Beta', fields: [{ name: 'status', type: 'select', options: ['active', 'paused'] }] },
    ],
  }
  const state = { meta: MODEL.meta, elements: MODEL.elements, schema }

  it('renders the same node shape wherever a host is passed', () => {
    const { document } = bootConsole({ model: MODEL, schema })
    const shapeOf = (root) => root.innerHTML.replace(/\s+/g, ' ').trim()

    nnConsole.renderFilterBar(document, state, () => {}, 'concept:Alpha status:active')
    const byId = shapeOf(document.getElementById('nn-filter-facets'))
    const byScopeId = shapeOf(document.getElementById('nn-filter-scope'))
    assert.match(byId, /nn-facet-dropdown/)
    assert.match(byId, /Clear filters/)

    const own = document.createElement('div')
    const ownScope = document.createElement('div')
    const ownSummary = document.createElement('div')
    nnConsole.renderFilterBar(
      document,
      state,
      () => {},
      'concept:Alpha status:active',
      null,
      null,
      {
        facetsHost: own,
        scopeHost: ownScope,
        summaryHost: ownSummary,
      },
    )
    assert.equal(
      shapeOf(own),
      byId,
      'a named facets host receives exactly the markup the shell host receives',
    )
    assert.equal(
      shapeOf(ownScope),
      byScopeId,
      'a named scope host receives exactly the markup the shell scope host receives',
    )
  })

  it('routes the active chips to the host it is given, and leaves the shell untouched', () => {
    const { document } = bootConsole({ model: MODEL, schema })
    const shellActive = document.getElementById('nn-active-filters')
    const ownActive = document.createElement('div')
    nnConsole.renderFilterBar(document, state, () => {}, 'concept:Alpha', null, null, {
      activeHost: ownActive,
    })
    assert.equal(shellActive.innerHTML, '', 'the shell chip host is not written to')
    assert.match(ownActive.innerHTML, /nn-active-filter-pill/, 'the panel host holds the chip')
  })
})
