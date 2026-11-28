// The declared `nature.structure` of a model's blueprint reaches the console payload:
// every structural collection (changes, procedures, executions) carries it in
// `meta.models[]`, and a content model carries none. Read from the committed TestLab
// fixture, so the exporter and the payload builder are both exercised end to end.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { modelOf } from './helpers/console-slots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const fixture = readFileSync(join(here, 'fixtures', 'testlab', 'domaiNN_console.html'), 'utf8')

describe('console payload carries the blueprint-declared structure', () => {
  const models = modelOf(fixture).meta.models
  const structural = models.filter((m) => m.structure)
  const content = models.filter((m) => !m.structure)

  it('declares a structure on every model of a structural blueprint', () => {
    for (const m of models) {
      const expected = [
        'changes',
        'procedures',
        'executions',
        'sources',
        'artifacts',
        'sidecar',
      ].includes(m.blueprint)
      assert.equal(
        Boolean(m.structure),
        expected,
        `${m.id} (${m.blueprint}) must ${expected ? '' : 'not '}declare a structure`,
      )
    }
  })

  it('keeps a content model without structure, including the domain root', () => {
    assert.ok(content.length > 0, 'the TestLab domain holds content models')
    for (const m of content) {
      assert.equal('structure' in m, false, `${m.id} must not carry the key at all`)
    }
  })

  it('splits the fixture into structural and content models', () => {
    assert.ok(structural.some((m) => m.blueprint === 'changes'))
    assert.ok(structural.some((m) => m.blueprint === 'procedures'))
    assert.ok(structural.some((m) => m.blueprint === 'executions'))
    assert.ok(content.some((m) => m.blueprint === 'TestLab'))
  })
})
