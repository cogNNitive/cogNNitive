'use strict'

/**
 * scripts/lib/artifact-lanes.test.js
 *
 * Locks the classification this repository decided on 2026-11-29, and the two decisions
 * behind it that are easy to undo by accident:
 *   - `canonical-registry.ts` is must-commit and NOT lane-owned. Declaring it lane-owned
 *     would accept the bug: the lane would keep rewriting a file branches are supposed to
 *     carry, and `main` would keep going red on merges nobody could review.
 *   - a path may belong to both lanes (the test-gated artifacts and the built skill modules
 *     are regenerated on `main` AND required in the branch's diff).
 */

const test = require('node:test')
const assert = require('node:assert/strict')

const {
  GENERATORS,
  LANE_OWNED,
  MUST_COMMIT,
  artifactLanes,
  describeLane,
  generatorsFor,
  globToRegExp,
} = require('./artifact-lanes.js')

const CANONICAL_REGISTRY = 'iNNfo/packages/nn-core/src/schema/canonical-registry.ts'

test('canonical-registry.ts is must-commit and never lane-owned', () => {
  const lanes = artifactLanes(CANONICAL_REGISTRY)
  assert.deepEqual(lanes, [MUST_COMMIT])
  assert.equal(lanes.includes(LANE_OWNED), false, 'declaring it lane-owned accepts the drift bug')

  const described = describeLane(CANONICAL_REGISTRY)
  assert.equal(described.laneLabel, null, 'it must not match a SHARED_ARTIFACTS shape')
  assert.match(described.mustCommitReason, /spec/i, 'the reason must say what makes it drift')
})

test('the test-gated artifacts belong to both lanes', () => {
  for (const path of [
    'iNNfo/specs/bluepriNNts/console/nn-console.bundle.js',
    'test/fixtures/testlab/domaiNN_console.html',
    'skills/nn-skills-lifecycle/scripts/skills-manager.js',
  ]) {
    const lanes = artifactLanes(path)
    assert.ok(lanes.includes(LANE_OWNED), `${path} is regenerated on main`)
    assert.ok(lanes.includes(MUST_COMMIT), `${path} is also required in the branch diff`)
  }
})

test('every built skill module belongs to both lanes, so the feature PR carries it (#1227)', () => {
  for (const path of [
    'skills/nn-sources/scripts/lib/nn-core.generated.cjs',
    'skills/nn-update/scripts/lib/nn-core.generated.cjs',
    'skills/nn-preflight/scripts/lib/fs-noise.generated.cjs',
  ]) {
    const lanes = artifactLanes(path)
    assert.ok(lanes.includes(LANE_OWNED), `${path} is still regenerated on main`)
    assert.ok(lanes.includes(MUST_COMMIT), `${path} must ride in the branch that changes it`)
    assert.match(describeLane(path).mustCommitReason, /skills release/, 'the reason says why')
  }
})

test('blueprint.json is generated from its spec and owned by the regen lane', () => {
  const manifest = 'iNNfo/specs/bluepriNNts/example/blueprint.json'
  assert.deepEqual(artifactLanes(manifest), [LANE_OWNED])
  assert.deepEqual(generatorsFor(manifest), [
    { id: 'blueprint-manifests', glob: 'iNNfo/specs/bluepriNNts/*/blueprint.json' },
  ])
})

test('hand-written sources stay unclassified', () => {
  for (const path of [
    'scripts/verify.js',
    'scripts/lib/artifact-lanes.js',
    'openspec/config.yaml',
  ]) {
    assert.deepEqual(artifactLanes(path), [], `${path} is hand-authored, not a generator output`)
  }
})

test('every declared generator output is classified', () => {
  const unclassified = []
  for (const generator of GENERATORS) {
    for (const glob of generator.outputs || []) {
      if (artifactLanes(glob).length === 0) unclassified.push(`${generator.id} -> ${glob}`)
    }
  }
  assert.deepEqual(unclassified, [])
})

test('generatorsFor names the script behind a path', () => {
  assert.deepEqual(generatorsFor(CANONICAL_REGISTRY), [
    { id: 'canonical-registry', glob: CANONICAL_REGISTRY },
  ])
  assert.deepEqual(generatorsFor('scripts/verify.js'), [])
})

test('globToRegExp: * is one segment, ** is any depth including none', () => {
  const skill = globToRegExp('skills/*/SKILL.md')
  assert.equal(skill.test('skills/nn-innfo/SKILL.md'), true)
  assert.equal(skill.test('skills/nn-innfo/nested/SKILL.md'), false)

  const docs = globToRegExp('docs/documentation/**/*.md')
  assert.equal(docs.test('docs/documentation/content/vocabulary.md'), true)
  // `**/` covers zero segments as well, so the master page is inside this glob by design.
  assert.equal(docs.test('docs/documentation/master.md'), true)
  assert.equal(docs.test('docs/other/vocabulary.md'), false)
})
