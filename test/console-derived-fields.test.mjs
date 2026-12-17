/* A field the exporter derives (a run's current_step, started_at, updated_at) is not in any
   document, so the Navigator must not offer to change it: opening it gives a comment-only
   modal. A stored field of the same element keeps the full Propose control. */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { nnConsole, bootConsole } from './helpers/console-boot.mjs'
import { openUnitModal } from './helpers/console-contract.mjs'

const MODEL = {
  meta: { title: 'Runs', model: 'runs', modelId: 'runs' },
  elements: [
    {
      id: 'run-1@run-1',
      slug: 'run-1',
      concept: 'Procedure Run',
      name: 'run-1',
      modelId: 'run-1',
      fields: {
        status: 'open',
        seq: '1',
        current_step: 'Name the group',
        started_at: '2026-12-01T10:00:05.000Z',
        updated_at: '2026-12-02T08:30:00.000Z',
      },
      derivedFields: ['current_step', 'started_at', 'updated_at'],
    },
  ],
}

function boot() {
  const registry = nnConsole.createViewRegistry()
  registry.register({
    id: 'probe',
    title: 'probe',
    icon: 'chart',
    order: 20,
    kind: 'editable',
    mount() {},
  })
  const booted = bootConsole({
    registry,
    model: MODEL,
    schema: { concepts: [{ name: 'Procedure Run' }] },
  })
  booted.document.querySelector('.nn-view-tab[data-tab="probe"]').click()
  return { ...booted, controller: booted.res.controller }
}

describe('derived fields are read-only in the Navigator', () => {
  it('opens a derived field as a comment-only modal', () => {
    const booted = boot()
    for (const field of ['current_step', 'started_at', 'updated_at']) {
      const modal = openUnitModal(booted, { elementId: 'run-1@run-1', field })
      assert.equal(modal.offersPropose(), false, `${field} must not offer a value proposal`)
      modal.close()
    }
  })

  it('keeps Propose on a stored field of the same element', () => {
    const booted = boot()
    const modal = openUnitModal(booted, { elementId: 'run-1@run-1', field: 'seq' })
    assert.equal(modal.offersPropose(), true)
  })
})

describe('the query the Runs section links to selects exactly one procedure’s runs', () => {
  const row = (id, concept, procedure) => ({
    id,
    slug: id,
    name: id,
    concept,
    fields: { procedure },
  })
  const rows = [
    row('a-1', 'Procedure Run', 'kNNowledge/procedures/review_procedures_NN.md'),
    row('a-2', 'Procedure Run', 'kNNowledge/procedures/review_procedures_NN.md'),
    row('b-1', 'Procedure Run', 'bluepriNNt:domainn/procedures/publish_procedures_NN.md'),
    row('step', 'Step Run', 'kNNowledge/procedures/review_procedures_NN.md'),
  ]

  it('keeps the quoted concept and the quoted procedure path, drops the rest', () => {
    const q = 'concept:"Procedure Run" procedure:"kNNowledge/procedures/review_procedures_NN.md"'
    assert.deepEqual(
      nnConsole.filterElements(rows, q, {}).map((r) => r.id),
      ['a-1', 'a-2'],
    )
  })

  it('selects a package procedure whose path carries a colon', () => {
    const q =
      'concept:"Procedure Run" procedure:"bluepriNNt:domainn/procedures/publish_procedures_NN.md"'
    assert.deepEqual(
      nnConsole.filterElements(rows, q, {}).map((r) => r.id),
      ['b-1'],
    )
  })
})
