import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const core = require('../iNNfo/specs/bluepriNNts/console/console-payload.generated.cjs')
const text = readFileSync(
  new URL(
    '../iNNfo/specs/bluepriNNts/domaiNN/procedures/create_knowledge_model_procedures_NN.md',
    import.meta.url,
  ),
  'utf8',
)

test('a proposed changeset is reviewed before its application is recorded', () => {
  const graph = core.procedureGraph(core.parseKnowledge(text))
  assert.equal(graph.artifacts['model-proposal'].kind, 'file')
  assert.deepEqual(graph.steps['propose-model-changeset'].outputs, ['model-proposal'])
  assert.deepEqual(graph.steps['review-model-changeset'].inputs, ['model-proposal'])
  assert.equal(graph.artifacts['model-changeset'].kind, 'changeset')
  assert.deepEqual(graph.steps['apply-and-validate-model'].outputs, ['model-changeset'])
  assert.deepEqual(graph.steps['confirm-validated-model'].inputs, ['model-changeset'])
  assert.equal(graph.artifacts['validated-model'].at, undefined)
  assert.equal(graph.artifacts['validated-model'].verify, undefined)
})
