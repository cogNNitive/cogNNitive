// Issue #912 — Navigator's Content scope must skip the models a run-recording blueprint owns.
// Procedure Run / Step Run / Run Artifact elements belong to the Structure scope, and the
// rule is the model's declared `role`, never a shape classifier. Both directions are pinned
// here: an execution-type model is not listed under Content, and a content model still is.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole } from './helpers/console-boot.mjs'

// The model rows Navigator lists under the Content scope.
const contentModels = (model) => {
  const { document } = bootConsole({ model, url: 'http://localhost/#navigator&q=scope:content' })
  return [...document.querySelectorAll('#nn-tab-navigator [data-navigator-model]')].map((n) =>
    n.getAttribute('data-navigator-model'),
  )
}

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

// The payload the exporter builds: one summary per model, carrying the blueprint's
// declared `nature.role` and the `conceptNames` the model itself declares. The runtime
// selects the models a view owns by `role`, never by a blueprint name.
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
        blueprint: 'runs',
        role: 'procedure-run',
        conceptNames: ['Procedure Run', 'Step Run', 'Run Artifact'],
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
    element('verify-lineage-1', 'verify-lineage-1', 'Procedure Run', 'verify-lineage-1'),
    element('verify-lineage-1', 'open-the-domain-console', 'Step Run', 'Open the Domain Console'),
    element('verify-lineage-1', 'build-report', 'Run Artifact', 'Build Report'),
    // Content, including one whose body row the reverted structure patch removed.
    element('coverage', 'element-1a', 'Concept 1', 'Element 1A'),
    element('coverage', 'field-notes', 'Concept 1', 'Field notes'),
  ],
  matrices: [],
}

const RUN = 'verify-lineage-1'

describe('#912 the Content scope skips the models a run-recording blueprint owns', () => {
  it('lists no execution-type model', () => {
    const listed = contentModels(MODEL)

    for (const type of ['Procedure Run', 'Step Run', 'Run Artifact']) {
      assert.ok(MODEL.elements.some((e) => e.concept === type))
    }
    assert.ok(!listed.includes(RUN), 'the run model must not be listed under Content')
  })

  it('still lists a legitimate content model', () => {
    assert.deepEqual(contentModels(MODEL), ['coverage'])
  })

  it('selects by the declared role, not by the blueprint name', () => {
    // The runtime reads `role`, so renaming or replacing the blueprint changes nothing.
    const renamed = JSON.parse(JSON.stringify(MODEL))
    const runModel = renamed.meta.models.find((m) => m.id === RUN)
    runModel.blueprint = 'some-other-run-blueprint'
    runModel.role = 'procedure-run'
    assert.ok(!contentModels(renamed).includes(RUN))
  })

  it('leaves a model that declares no role in Content, whatever its blueprint is named', () => {
    const unroled = JSON.parse(JSON.stringify(MODEL))
    const runModel = unroled.meta.models.find((m) => m.id === RUN)
    delete runModel.role
    runModel.blueprint = 'some-other-run-blueprint'
    assert.ok(contentModels(unroled).includes(RUN), 'a model that declares no role is content')
  })
})
