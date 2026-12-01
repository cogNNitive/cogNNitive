// Issue #912 — Knowledge must skip the element types the Structure view owns.
// The 36 header-only shells are Procedure Execution / Step Run / Change elements
// re-rendered empty in a view that does not own them. The rule is by element TYPE, never
// by structure: every card has `nn-card-head` + `nn-card-collapsed-strip`, so a shape
// classifier deletes all 93 (issue #912 measured both attempts and reverted the patch).
// Both directions are pinned here: an execution-type element never becomes a card, and a
// content element still does.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole } from './helpers/console-boot.mjs'

const cardIds = (document) =>
  [...document.querySelectorAll('#nn-content [data-nn-component="element-card"]')].map((c) =>
    c.getAttribute('data-element-id'),
  )

const element = (modelId, id, concept, name) => ({
  id: `${modelId}@${id}`,
  slug: id,
  concept,
  name,
  description: `${name} carries a description, so it is a real card.`,
  fields: { status: 'draft' },
  markers: {},
  hash: '0123456789abcdef',
  modelId,
  modelTitle: modelId,
  modelFile: `kNNowledge/${modelId}_NN.md`,
  modelDir: 'kNNowledge',
  location: `kNNowledge/${modelId}_NN.md@## ${concept}: ${name}`,
})

// The payload the exporter builds: one summary per model, `blueprint` from `parent_spec`
// and `conceptNames` from the model itself.
const MODEL = {
  meta: {
    title: 'Scope Model',
    model: 'scope-model',
    modelId: 'scope-model',
    changesBlueprintVersion: 'V_0-3-0',
    models: [
      {
        id: 'verify-lineage-1',
        title: 'verify-lineage-1',
        blueprint: 'executions',
        conceptNames: ['Procedure Execution', 'Step Run', 'Run Artifact'],
      },
      {
        id: 'coverage',
        title: 'Coverage',
        blueprint: 'TestLab',
        conceptNames: ['Concept 1'],
      },
    ],
  },
  elements: [
    // Execution-owned types (the shells the issue counted).
    element('verify-lineage-1', 'verify-lineage-1', 'Procedure Execution', 'verify-lineage-1'),
    element('verify-lineage-1', 'open-the-domain-console', 'Step Run', 'Open the Domain Console'),
    element('verify-lineage-1', 'build-report', 'Run Artifact', 'Build Report'),
    // Content, including one whose body row the reverted structure patch removed.
    element('coverage', 'element-1a', 'Concept 1', 'Element 1A'),
    element('coverage', 'field-notes', 'Concept 1', 'Field notes'),
  ],
  matrices: [],
}

const ids = () => cardIds(bootConsole({ model: MODEL }).document)

describe('#912 Knowledge skips the element types the executions blueprint owns', () => {
  it('renders no card for an execution-type element', () => {
    const cards = ids()

    for (const type of ['Procedure Execution', 'Step Run', 'Run Artifact']) {
      const expected = MODEL.elements.filter((e) => e.concept === type).map((e) => e.id)
      assert.ok(expected.length > 0)
      for (const id of expected) {
        assert.ok(!cards.includes(id), `Knowledge must not render the ${type} element ${id}`)
      }
    }
  })

  it('still renders a legitimate knowledge card', () => {
    const cards = ids()
    const knowledge = MODEL.elements.filter((e) => e.modelId === 'coverage').map((e) => e.id)

    assert.deepEqual(cards.slice().sort(), knowledge.slice().sort())
  })
})
