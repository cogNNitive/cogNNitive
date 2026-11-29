#!/usr/bin/env node
/**
 * convergence-delta.test.js — plain-node tests for the keyed delta engine.
 *
 * Zero external dependencies; run directly (`node convergence-delta.test.js`)
 * or via scripts/verify.js (it collects every `*.test.js` under skills/).
 */
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {
  parseSourceFamilies,
  recordsFromContent,
  validateKey,
  computeDelta,
  buildProposal,
  buildApplyPlan,
  resolveFamilySnapshots,
} = require('./convergence-delta.js')

const CSV_FROM = 'video_id,views,title\nabc,100,Alpha\ndef,200,Beta\nghi,300,Gamma\n'
const CSV_TO = 'video_id,views,title\nabc,150,Alpha\ndef,200,Beta\njkl,400,Delta\n'

function testParseSourceFamilies() {
  const manifest = [
    '# NN kNNowledge',
    '',
    '## NN Source Family: youtube_analytics_monthly',
    'strategy:: upsert',
    'key:: video_id',
    'concept:: VideoMetric',
    'model:: youtube',
    '',
    '## NN Source Family: brand_prose',
    'strategy:: cite-only',
    '',
  ].join('\n')
  const families = parseSourceFamilies(manifest)
  assert.strictEqual(families.length, 2)
  assert.deepStrictEqual(families[0], {
    family: 'youtube_analytics_monthly',
    strategy: 'upsert',
    key: 'video_id',
    concept: 'VideoMetric',
    model: 'youtube',
  })
  assert.deepStrictEqual(families[1], {
    family: 'brand_prose',
    strategy: 'cite-only',
    key: null,
    concept: null,
    model: null,
  })

  const defaulted = parseSourceFamilies('## NN Source Family: x\nfoo:: bar\n')
  assert.deepStrictEqual(defaulted[0], {
    family: 'x',
    strategy: 'cite-only',
    key: null,
    concept: null,
    model: null,
  })
  console.log('PASS: parseSourceFamilies')
}

function testRecordsFromContent() {
  const records = recordsFromContent(CSV_FROM, '.csv')
  assert.strictEqual(records.length, 3)
  assert.deepStrictEqual(records[0], { video_id: 'abc', views: '100', title: 'Alpha' })

  const json = recordsFromContent('[{"id":"a","n":"1"},{"id":"b","n":"2"}]', '.json')
  assert.strictEqual(json.length, 2)
  assert.strictEqual(json[1].id, 'b')

  assert.throws(() => recordsFromContent('{"id":"a"}', '.json'), /array of objects/)
  console.log('PASS: recordsFromContent')
}

function testValidateKey() {
  const records = recordsFromContent(CSV_FROM, '.csv')
  assert.strictEqual(validateKey(records, 'video_id').ok, true)
  assert.strictEqual(validateKey(records, 'missing').ok, false)
  assert.strictEqual(validateKey(records, undefined).conflicts[0].reason, 'missing_key')

  const dup = recordsFromContent('id,v\na,1\na,2\n', '.csv')
  const dupResult = validateKey(dup, 'id')
  assert.strictEqual(dupResult.ok, false)
  assert.strictEqual(dupResult.conflicts[0].reason, 'duplicate_key')

  const empty = recordsFromContent('id,v\n,1\n', '.csv')
  assert.strictEqual(validateKey(empty, 'id').conflicts[0].reason, 'empty_key')
  console.log('PASS: validateKey')
}

function testComputeDelta() {
  const from = recordsFromContent(CSV_FROM, '.csv')
  const to = recordsFromContent(CSV_TO, '.csv')
  const delta = computeDelta(from, to, 'video_id')
  assert.deepStrictEqual(delta.added, [{ key: 'jkl', fields: { views: '400', title: 'Delta' } }])
  assert.deepStrictEqual(delta.changed, [{ key: 'abc', field: 'views', from: '100', to: '150' }])
  assert.deepStrictEqual(delta.removed, [{ key: 'ghi' }])

  // Deterministic: reversed input order yields the same sorted output.
  const shuffled = [...to].reverse()
  assert.deepStrictEqual(computeDelta(from, shuffled, 'video_id'), delta)
  console.log('PASS: computeDelta')
}

function testBuildProposal() {
  const common = {
    family: 'fam',
    key: 'video_id',
    fromFile: 'fam_20260101T000000Z.csv',
    toFile: 'fam_20260201T000000Z.csv',
  }

  const citeOnly = buildProposal({
    ...common,
    strategy: 'cite-only',
    fromContent: CSV_FROM,
    toContent: CSV_TO,
  })
  assert.strictEqual(citeOnly.empty, true)

  const proposal = buildProposal({
    ...common,
    strategy: 'upsert',
    fromContent: CSV_FROM,
    toContent: CSV_TO,
  })
  assert.strictEqual(proposal.empty, false)
  assert.strictEqual(proposal.added.length, 1)
  assert.strictEqual(proposal.conflicts.length, 0)
  assert.ok(proposal.to.sha256)

  const identical = buildProposal({
    ...common,
    strategy: 'upsert',
    fromContent: CSV_FROM,
    toContent: CSV_FROM,
  })
  assert.strictEqual(identical.empty, true)
  assert.strictEqual(identical.reason, 'up-to-date')

  const applied = buildProposal({
    ...common,
    strategy: 'upsert',
    fromContent: CSV_FROM,
    toContent: CSV_TO,
    appliedToSha: proposal.to.sha256,
  })
  assert.strictEqual(applied.empty, true)

  assert.throws(
    () =>
      buildProposal({
        ...common,
        strategy: 'upsert',
        key: 'nope',
        fromContent: CSV_FROM,
        toContent: CSV_TO,
      }),
    /Invalid convergence key/,
  )
  console.log('PASS: buildProposal')
}

function testBuildApplyPlan() {
  const common = { family: 'fam', key: 'video_id', fromFile: 'a.csv', toFile: 'b.csv' }

  const replaceProposal = buildProposal({
    ...common,
    strategy: 'replace-values',
    fromContent: CSV_FROM,
    toContent: CSV_TO,
  })
  const replacePlan = buildApplyPlan(replaceProposal, 'VideoMetric', 'youtube')
  // ONE propose_changeset payload: every op is a changeset change (target/concept/name/...),
  // each cites the target snapshot, and exactly one bump_version closes the list.
  assert.strictEqual(replacePlan.ops, undefined)
  assert.deepStrictEqual(replacePlan.operations, [
    {
      op: 'add_element',
      target: 'youtube@jkl',
      concept: 'VideoMetric',
      name: 'jkl',
      evidence: 'b.csv',
    },
    // The fields of a new key share one evidence: ONE set_fields, no from.
    {
      op: 'set_fields',
      target: 'youtube@jkl',
      to: '{"title":"Delta","views":"400"}',
      evidence: 'b.csv',
    },
    { op: 'update_field', target: 'youtube@abc&views', from: '100', to: '150', evidence: 'b.csv' },
    { op: 'bump_version', target: 'youtube', to: 'patch' },
  ])
  assert.ok(
    replacePlan.operations.every((op) => !('sources' in op)),
    'the plan carries evidence, never sources',
  )
  assert.ok(
    replacePlan.operations.every((op) => !('fields' in op)),
    'add_element carries no inline fields: its fields follow in one set_fields',
  )
  // Creation-time fields have no `from` precondition: the field does not exist yet.
  // Changed-value updates keep their `from`.
  const creation = replacePlan.operations.filter((op) => op.op === 'set_fields')
  assert.strictEqual(creation.length, 1)
  assert.ok(!('from' in creation[0]), 'creation set_fields omits from')
  assert.strictEqual(replacePlan.operations.filter((o) => o.op === 'bump_version').length, 1)
  assert.strictEqual(replacePlan.review.length, 0)

  const upsertProposal = buildProposal({
    ...common,
    strategy: 'upsert',
    fromContent: CSV_FROM,
    toContent: CSV_TO,
  })
  const upsertPlan = buildApplyPlan(upsertProposal, 'VideoMetric', 'youtube')
  // Creation still emits the new key's fields (there is no value to review for a
  // new key); only CHANGED values wait in review under `upsert`.
  const upsertCreates = upsertPlan.operations.filter(
    (o) => o.op === 'set_fields' || o.op === 'update_field',
  )
  assert.deepStrictEqual(
    upsertCreates.map((o) => [o.op, o.target]),
    [['set_fields', 'youtube@jkl']],
  )
  assert.ok(upsertCreates.every((o) => !('from' in o)))

  // An import of 3 rows x 5 columns (one key + 4 fields) into an empty model is
  // 3 add_element and 3 set_fields, and no update_field.
  const header = 'id,a,b,c,d'
  const rows = ['r1,1,2,3,4', 'r2,5,6,7,8', 'r3,9,10,11,12']
  const importProposal = buildProposal({
    family: 'fam',
    key: 'id',
    strategy: 'replace-values',
    fromFile: 'empty.csv',
    toFile: 'r.csv',
    fromContent: `${header}\n`,
    toContent: `${header}\n${rows.join('\n')}\n`,
  })
  const importOps = buildApplyPlan(importProposal, 'Row', 'm').operations
  const count = (op) => importOps.filter((o) => o.op === op).length
  assert.deepStrictEqual(
    [count('add_element'), count('set_fields'), count('update_field')],
    [3, 3, 0],
  )
  // A single new field stays an update_field.
  const single = buildApplyPlan(
    { ...importProposal, added: [{ key: 'r9', fields: { a: '1' } }], changed: [] },
    'Row',
    'm',
  ).operations
  assert.deepStrictEqual(
    single.map((o) => o.op),
    ['add_element', 'update_field', 'bump_version'],
  )
  assert.strictEqual(upsertPlan.review.length, 1)
  assert.deepStrictEqual(upsertPlan.removed, [{ key: 'ghi' }])

  assert.throws(() => buildApplyPlan(replaceProposal, null, 'youtube'), /concept:: is required/)
  assert.throws(() => buildApplyPlan(replaceProposal, 'VideoMetric', null), /model:: is required/)

  const emptyPlan = buildApplyPlan({ empty: true }, 'VideoMetric', 'youtube')
  assert.deepStrictEqual(emptyPlan, { operations: [], review: [], removed: [] })
  console.log('PASS: buildApplyPlan')
}

function testResolveFamilySnapshots() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conv-snap-'))
  try {
    const nnDir = path.join(dir, 'sources', 'import')
    fs.mkdirSync(nnDir, { recursive: true })
    fs.writeFileSync(path.join(nnDir, 'fam_20260101T000000Z.csv'), CSV_FROM)
    fs.writeFileSync(path.join(nnDir, 'fam_20260201T000000Z.csv'), CSV_TO)
    fs.writeFileSync(path.join(nnDir, 'other_20260201T000000Z.csv'), CSV_FROM)
    fs.writeFileSync(path.join(nnDir, 'fam_20260301T000000Z.md'), 'profile, not citable\n')

    // Staging is scratch: a member there is never a snapshot.
    fs.mkdirSync(path.join(nnDir, 'staging'), { recursive: true })
    fs.writeFileSync(path.join(nnDir, 'staging', 'fam_20260901T000000Z.csv'), CSV_TO)
    // A sidecar is metadata, not a snapshot.
    fs.writeFileSync(path.join(nnDir, 'fam_20260201T000000Z.csv_sidecar_NN.md'), 'sidecar\n')

    const snaps = resolveFamilySnapshots(dir, 'fam')
    assert.strictEqual(snaps.length, 2)
    assert.strictEqual(snaps[0].timestamp, '20260101T000000Z')
    assert.strictEqual(snaps[1].timestamp, '20260201T000000Z')

    // The unsuffixed hand-dropped member is the first member of the family.
    fs.writeFileSync(path.join(nnDir, 'fam.csv'), CSV_FROM)
    const withFirst = resolveFamilySnapshots(dir, 'fam')
    assert.strictEqual(withFirst.length, 3)
    assert.strictEqual(withFirst[0].fileName, 'fam.csv')
    assert.strictEqual(withFirst[2].timestamp, '20260201T000000Z')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
  console.log('PASS: resolveFamilySnapshots')
}

function runAll() {
  try {
    testParseSourceFamilies()
    testRecordsFromContent()
    testValidateKey()
    testComputeDelta()
    testBuildProposal()
    testBuildApplyPlan()
    testResolveFamilySnapshots()
    console.log('\nAll convergence-delta tests passed.')
  } catch (err) {
    console.error(`\nconvergence-delta tests FAILED: ${err.message}`)
    process.exit(1)
  }
}

runAll()
