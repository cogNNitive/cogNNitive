import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole } from './helpers/console-boot.mjs'

// One declared edge, crew -> unit, which the card draws as member|@unit. The pair form
// must answer WHICH RELATION, so it has to be narrower than either half of it alone.
const MODEL = {
  meta: { title: 'Relation Lab', modelId: 'relation-lab', modelVersion: 'V_1-0-0' },
  elements: [
    { id: 'unit', concept: 'Fleet', name: 'Unit', fields: {}, hash: '0123456789abcdef' },
    {
      id: 'member',
      concept: 'Fleet',
      name: 'Member',
      fields: { role: 'Interceptor' },
      relations: [{ field: 'crew', target: 'relation-lab@unit' }],
      hash: '0123456789abcdef',
    },
    {
      id: 'loner',
      concept: 'Fleet',
      name: 'Loner',
      fields: { role: 'Scout' },
      hash: '0123456789abcdef',
    },
  ],
  matrices: [],
}
const SCHEMA = { concepts: [{ name: 'Fleet' }] }
const CARD = '[data-nn-component="element-card"]'

function setQuery(document, value) {
  const search = document.getElementById('nn-search')
  search.value = value
  search.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }))
  document.querySelector('#nn-tab-navigator [data-explorer-mode="sheets"]')?.click()
}

function cards(document) {
  return [...document.querySelectorAll('#nn-tab-navigator ' + CARD)]
    .map((c) => c.textContent)
    .join(' ')
}

describe('relation pair filter asks WHICH RELATION', () => {
  it('matches the source of field|@target, not every element carrying that field', () => {
    const { document } = bootConsole({ model: MODEL, schema: SCHEMA })
    setQuery(document, 'field:crew|@unit')
    assert.equal(document.querySelectorAll('#nn-tab-navigator ' + CARD).length, 1)
    assert.match(cards(document), /Member/)
  })

  it('preserves the existing no-op behavior for field: without a value comparison', () => {
    const { document } = bootConsole({ model: MODEL, schema: SCHEMA })
    setQuery(document, 'field:crew')
    assert.equal(
      document.querySelectorAll('#nn-tab-navigator ' + CARD).length,
      3,
      'field:crew has no value comparison and leaves the list unchanged',
    )
  })

  it('distinguishes qualified targets with the same slug in different models', () => {
    const model = structuredClone(MODEL)
    model.elements.push({
      id: 'other',
      concept: 'Fleet',
      name: 'Other',
      fields: {},
      relations: [{ field: 'crew', target: 'another-model@unit' }],
    })
    const { document } = bootConsole({ model, schema: SCHEMA })
    setQuery(document, 'field:crew|@relation-lab@unit')
    assert.equal(document.querySelectorAll('#nn-tab-navigator ' + CARD).length, 1)
    assert.match(cards(document), /Member/)
  })

  it('accepts a model-qualified target on either side', () => {
    const { document } = bootConsole({ model: MODEL, schema: SCHEMA })
    setQuery(document, 'field:crew|@relation-lab@unit')
    assert.equal(
      document.querySelectorAll('#nn-tab-navigator ' + CARD).length,
      1,
      'a qualified target names the same unit',
    )
  })

  it('says why a zero-hit filter cannot be answered by this payload', () => {
    const { document } = bootConsole({ model: MODEL, schema: SCHEMA })
    setQuery(document, 'field:owner|@nobody')
    assert.equal(document.querySelectorAll('#nn-tab-navigator ' + CARD).length, 0)
    const why = document.querySelectorAll('[data-nn-component="element-empty-why"]')
    assert.equal(why.length, 1, 'an unanswerable filter earns the explanation, not silence')
    assert.match(why[0].textContent, /owner/, 'it names the field no element declares')
    assert.match(why[0].textContent, /nobody/, 'it names the target no element reaches')
  })

  it('stays silent when the corpus can answer every part of the filter', () => {
    const { document } = bootConsole({ model: MODEL, schema: SCHEMA })
    setQuery(document, 'role:NobodyHasThisRole')
    assert.equal(
      document.querySelectorAll('#nn-tab-navigator ' + CARD).length,
      0,
      'a real empty result',
    )
    assert.equal(
      document.querySelectorAll('[data-nn-component="element-empty-why"]').length,
      0,
      'a genuine empty result blames nobody',
    )
  })
})
