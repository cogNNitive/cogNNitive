#!/usr/bin/env node

/**
 * scripts/check-samples-coverage.test.mjs
 *
 * The sample parity guard compares bytes between the SSOT and the published
 * copy. It never asked whether either one actually satisfies the blueprint it
 * ships with: a sample can be perfectly in sync with `test/_samples_nn` and
 * still miss a concept, a `select` option or a declared conditional field, and
 * `sync-samples --check` stays green. This suite pins the missing half.
 */

import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { checkPublishedSampleCoverage } from './check-samples-coverage.mjs'

function fixtureRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'check-samples-coverage-'))
}

const SPEC = `---
blueprint_version: "V_0-1-0"
---

# NN Field Definition

## NN Concept Definition: Shelf

type:: list

## NN Field Definition: status

concept:: Shelf
type:: select
options:: [draft, published]
`

function writeBlueprint(root, bp, spec = SPEC) {
  const dir = path.join(root, bp)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'spec_NN.md'), spec, 'utf8')
}

function writeSample(root, bp, name, body) {
  const dir = path.join(root, bp, 'samples')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, name), body, 'utf8')
}

const results = []
function test(name, fn) {
  try {
    fn()
    results.push({ name, ok: true })
    console.log(`ok ${name}`)
  } catch (err) {
    results.push({ name, ok: false, err })
    console.error(`not ok ${name}\n  ${err.message}`)
  }
}

console.log('Running check-samples-coverage unit tests...')

test('a sample that covers every concept and select option passes', () => {
  const root = fixtureRoot()
  writeBlueprint(root, 'shelf')
  writeSample(
    root,
    'shelf',
    'Demo_V_0-1-0_shelf_NN.md',
    '## NN Shelf: Draft one\nstatus:: draft\n\n## NN Shelf: Live one\nstatus:: published\n',
  )
  const res = checkPublishedSampleCoverage({ blueprintsRoot: root })
  assert.deepStrictEqual(res.failures, [])
})

test('a select option that never appears fails, naming the option', () => {
  const root = fixtureRoot()
  writeBlueprint(root, 'shelf')
  writeSample(root, 'shelf', 'Demo_V_0-1-0_shelf_NN.md', '## NN Shelf: Draft one\nstatus:: draft\n')
  const res = checkPublishedSampleCoverage({ blueprintsRoot: root })
  assert.strictEqual(res.failures.length, 1)
  assert.match(res.failures[0].detail, /option 'published' never appears/)
})

test('a declared concept with no sample element fails', () => {
  const root = fixtureRoot()
  writeBlueprint(root, 'shelf')
  writeSample(root, 'shelf', 'Demo_V_0-1-0_shelf_NN.md', '# nothing shaped like a shelf\n')
  const res = checkPublishedSampleCoverage({ blueprintsRoot: root })
  assert.match(res.failures.map((f) => f.detail).join('\n'), /concept 'Shelf' has no sample/)
})

test('a blueprint with no samples directory is not judged', () => {
  const root = fixtureRoot()
  writeBlueprint(root, 'shelf')
  const res = checkPublishedSampleCoverage({ blueprintsRoot: root })
  assert.deepStrictEqual(res.failures, [])
})

test('an unknown blueprint directory without a spec is skipped, not invented', () => {
  const root = fixtureRoot()
  fs.mkdirSync(path.join(root, 'no-spec'), { recursive: true })
  const res = checkPublishedSampleCoverage({ blueprintsRoot: root })
  assert.deepStrictEqual(res.failures, [])
})

const failed = results.filter((r) => !r.ok)
if (failed.length > 0) {
  console.error(`\n${failed.length} test(s) failed.`)
  process.exit(1)
}
console.log('\nAll check-samples-coverage unit tests passed!')
