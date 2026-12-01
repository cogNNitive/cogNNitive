'use strict'

/**
 * scripts/check-artifact-exhaustiveness.test.js
 *
 * The guard's own regression test: a generator whose output nobody classified must fail
 * it, and the failure must name both the generator and the path. That is the shape that
 * was missing on 2026-11-29 — `canonical-registry.ts` was invisible to every list, so no
 * check could redden on it.
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')

const {
  checkArtifactExhaustiveness,
  discoverGeneratorScripts,
  writtenPathsOf,
} = require('./check-artifact-exhaustiveness.mjs')
const { GENERATORS, MUST_COMMIT_ARTIFACTS } = require('./lib/artifact-lanes.js')

const REPO_ROOT = path.join(__dirname, '..')

/** A generator entry the tests can point anywhere. */
const synthetic = (overrides = {}) => ({
  id: 'synthetic',
  script: 'scripts/generate-synthetic.mjs',
  outputs: ['artifacts/synthetic.out'],
  ...overrides,
})

test('an unclassified generator output fails, naming the path and the generator', () => {
  const result = checkArtifactExhaustiveness({
    repoRoot: REPO_ROOT,
    generators: [synthetic()],
    discovered: ['scripts/generate-synthetic.mjs'],
    classify: () => [],
    tracked: null,
    mustCommit: [],
    scriptExists: () => true,
  })

  assert.equal(result.ok, false)
  assert.equal(result.errors.length, 1)
  assert.match(result.errors[0], /artifacts\/synthetic\.out/, 'the path must be named')
  assert.match(result.errors[0], /'synthetic'/, 'the generator must be named')
  assert.match(result.errors[0], /generate-synthetic\.mjs/, 'the script must be named')
})

test('the same generator passes once its output is classified', () => {
  const result = checkArtifactExhaustiveness({
    repoRoot: REPO_ROOT,
    generators: [synthetic()],
    discovered: ['scripts/generate-synthetic.mjs'],
    classify: (p) => (p === 'artifacts/synthetic.out' ? ['must-commit'] : []),
    tracked: null,
    mustCommit: [],
    scriptExists: () => true,
  })

  assert.deepEqual(result.errors, [])
  assert.equal(result.ok, true)
  assert.deepEqual(result.checked, { generators: 1, outputs: 1, mustCommit: 0 })
})

test('a generator on disk with no declaration fails', () => {
  const result = checkArtifactExhaustiveness({
    repoRoot: REPO_ROOT,
    generators: [synthetic()],
    discovered: ['scripts/generate-synthetic.mjs', 'scripts/sync-something-new.mjs'],
    classify: () => ['lane-owned'],
    tracked: null,
    mustCommit: [],
    scriptExists: () => true,
  })

  assert.equal(result.ok, false)
  assert.match(result.errors.join('\n'), /sync-something-new\.mjs/)
  assert.match(result.errors.join('\n'), /artifact-lanes\.js/)
})

test('a declaration pointing at a missing script fails instead of silently covering nothing', () => {
  const result = checkArtifactExhaustiveness({
    repoRoot: REPO_ROOT,
    generators: [synthetic({ script: 'scripts/generate-gone.mjs' })],
    discovered: [],
    classify: () => ['lane-owned'],
    tracked: null,
    mustCommit: [],
    scriptExists: () => false,
  })

  assert.equal(result.ok, false)
  assert.match(result.errors.join('\n'), /generate-gone\.mjs/)
})

test('a generator with no outputs must say it is a driver', () => {
  const undeclared = checkArtifactExhaustiveness({
    repoRoot: REPO_ROOT,
    generators: [synthetic({ outputs: [] })],
    discovered: ['scripts/generate-synthetic.mjs'],
    classify: () => ['lane-owned'],
    tracked: null,
    mustCommit: [],
    scriptExists: () => true,
  })
  assert.equal(undeclared.ok, false)
  assert.match(undeclared.errors.join('\n'), /driver:true/)

  const driver = checkArtifactExhaustiveness({
    repoRoot: REPO_ROOT,
    generators: [synthetic({ outputs: [], driver: true })],
    discovered: ['scripts/generate-synthetic.mjs'],
    classify: () => ['lane-owned'],
    tracked: null,
    mustCommit: [],
    scriptExists: () => true,
  })
  assert.equal(driver.ok, true)
})

test('a must-commit entry matching no tracked file fails as stale', () => {
  const result = checkArtifactExhaustiveness({
    repoRoot: REPO_ROOT,
    generators: [],
    discovered: [],
    classify: () => ['lane-owned'],
    tracked: ['scripts/verify.js'],
    mustCommit: [{ glob: 'some/gone/path.ts', reason: 'stale' }],
    scriptExists: () => true,
  })

  assert.equal(result.ok, false)
  assert.match(result.errors.join('\n'), /some\/gone\/path\.ts/)
  assert.match(result.errors.join('\n'), /stale/)
})

test('discovery finds the generators that write into the skills tree', () => {
  const found = discoverGeneratorScripts(REPO_ROOT)
  assert.ok(found.includes('scripts/generate-canonical-registry.mjs'))
  assert.ok(
    found.includes(
      'iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/build-field-registry.mjs',
    ),
  )
  assert.equal(
    found.some((file) => /\.test\./.test(file)),
    false,
    'a suite is not a generator',
  )
})

test('a generator writing a path its own outputs do not list fails (E5)', () => {
  // The 2026-11-30 shape: build-preflight-primitives wrote six bundles while `outputs`
  // named three, and `SHARED_ARTIFACTS`' catch-all `.generated.*` shape passed all six, so
  // E3 was blind to the gap. E5 reads the script instead of trusting the list.
  const result = checkArtifactExhaustiveness({
    repoRoot: REPO_ROOT,
    generators: [synthetic({ outputs: ['artifacts/synthetic.out'] })],
    discovered: ['scripts/generate-synthetic.mjs'],
    classify: () => ['lane-owned'],
    tracked: null,
    mustCommit: [],
    scriptExists: () => true,
    writtenPaths: () => ['artifacts/synthetic.out', 'artifacts/undeclared-mirror.generated.cjs'],
  })

  assert.equal(result.ok, false)
  assert.equal(result.errors.length, 1)
  assert.match(
    result.errors[0],
    /undeclared-mirror\.generated\.cjs/,
    'the missing path must be named',
  )
  assert.match(result.errors[0], /'synthetic'/, 'the generator must be named')
  assert.match(result.errors[0], /outputs/, 'the fix must name the list to extend')
})

test('E5 stays silent when a script cannot be read statically', () => {
  const result = checkArtifactExhaustiveness({
    repoRoot: REPO_ROOT,
    generators: [synthetic()],
    discovered: ['scripts/generate-synthetic.mjs'],
    classify: () => ['lane-owned'],
    tracked: null,
    mustCommit: [],
    scriptExists: () => true,
    writtenPaths: () => null,
  })

  assert.deepEqual(result.errors, [], 'an unreadable destination is not evidence of a missing one')
})

test('writtenPathsOf reads every out: path.join of the primitives generator', () => {
  const written = writtenPathsOf(REPO_ROOT, 'scripts/build-preflight-primitives.mjs')
  assert.ok(Array.isArray(written), 'the generator states its destinations literally')
  assert.equal(written.length, 7, 'six preflight bundles plus the nn-update core bundle')
  assert.ok(written.includes('skills/nn-preflight/scripts/lib/blueprint-channels.generated.cjs'))
  assert.ok(written.includes('skills/nn-preflight/scripts/lib/fs-noise.generated.cjs'))
  assert.equal(
    written.some((p) => p.startsWith('/') || /^[A-Za-z]:/.test(p)),
    false,
    'an absolute path must never leak into the comparison',
  )
})
test('this repository is exhaustively classified right now', () => {
  const result = checkArtifactExhaustiveness({ repoRoot: REPO_ROOT })
  assert.deepEqual(
    result.errors,
    [],
    'a new generator output must be classified in artifact-lanes.js',
  )
  assert.equal(result.checked.generators, GENERATORS.length)
  assert.equal(result.checked.mustCommit, MUST_COMMIT_ARTIFACTS.length)
})
