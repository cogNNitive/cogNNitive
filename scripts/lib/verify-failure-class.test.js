'use strict'

/**
 * scripts/lib/verify-failure-class.test.js
 *
 * The signal `ci.yml` gates the repair lane on. The interesting assertions are the
 * negative ones: a class that is too generous turns "the lane repairs drift" into "the
 * lane runs on every red main", which is the blanket `ignore verify` this must never be.
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const {
  CLASS_FILE,
  FAILURE_CLASS,
  classifyVerifyFailures,
  driftSummary,
  failureClassLine,
  staleArtifactSummary,
  writeFailureClass,
} = require('./verify-failure-class.js')
const { artifactStaleLine } = require('./artifact-staleness.js')

test('drift alone is its own class', () => {
  assert.equal(classifyVerifyFailures([{ id: 'regen-gate' }]), FAILURE_CLASS.drift)
})

test('anything else is other — the lane must stay skipped', () => {
  assert.equal(classifyVerifyFailures([{ id: 'typecheck-scripts' }]), FAILURE_CLASS.other)
  assert.equal(
    classifyVerifyFailures([{ id: 'test-core' }, { id: 'regen-gate' }]),
    FAILURE_CLASS.other,
  )
  assert.equal(
    classifyVerifyFailures([{ id: 'regen-gate' }, { id: 'artifact-lanes' }]),
    FAILURE_CLASS.other,
  )
  assert.equal(classifyVerifyFailures([{}]), FAILURE_CLASS.other)
})

test('a clean run is none', () => {
  assert.equal(classifyVerifyFailures([]), FAILURE_CLASS.none)
  assert.equal(classifyVerifyFailures(undefined), FAILURE_CLASS.none)
})

/** Writes a step log and returns the `{ id, logPath }` a failed step carries. */
function failingStep(logDir, id, text) {
  const logPath = path.join(logDir, `${id}.log`)
  fs.writeFileSync(logPath, text)
  return { id, logPath }
}

test('a stale must-commit artifact is its own class, even when a test reported it', () => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-class-'))
  try {
    // The measured shape (2026-12-01, b3ec197ea): the preflight test asserts the live repo
    // reproduces and embeds the guard's stderr, marker included, in its assertion message.
    const step = failingStep(
      logDir,
      'test-scripts-build-preflight-primitives-test-mjs',
      [
        'Test failure: AssertionError: build-preflight-primitives: DRIFT - skills/nn-update/scripts/lib/nn-core.generated.cjs is stale.',
        artifactStaleLine('skills/nn-update/scripts/lib/nn-core.generated.cjs'),
      ].join('\n'),
    )
    assert.equal(classifyVerifyFailures([step]), FAILURE_CLASS.mustCommitStale)
  } finally {
    fs.rmSync(logDir, { recursive: true, force: true })
  }
})

test('a broken test is still other — the lane must never repair it', () => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-class-'))
  try {
    const broken = failingStep(
      logDir,
      'test-scripts-build-preflight-primitives-test-mjs',
      'AssertionError [ERR_ASSERTION]: exports planDomainScaffold\n1 !== 0',
    )
    assert.equal(classifyVerifyFailures([broken]), FAILURE_CLASS.other)

    // A stale artifact alongside a real broken test is not a lane case either: the lane
    // cannot make the second one reproduce, so it must stay skipped.
    const stale = failingStep(logDir, 'stale', artifactStaleLine('a/b.generated.cjs'))
    assert.equal(classifyVerifyFailures([stale, broken]), FAILURE_CLASS.other)
  } finally {
    fs.rmSync(logDir, { recursive: true, force: true })
  }
})

test('a marker without a readable log is not evidence — other, not the lane', () => {
  assert.equal(
    classifyVerifyFailures([{ id: 'test-x', logPath: path.join(os.tmpdir(), 'missing-log') }]),
    FAILURE_CLASS.other,
  )
})

test('the sentinel line carries the class', () => {
  assert.equal(failureClassLine(FAILURE_CLASS.drift), 'verify:failure-class=derived-artifact-drift')
  assert.equal(
    failureClassLine(FAILURE_CLASS.mustCommitStale),
    'verify:failure-class=must-commit-artifact-stale',
  )
  assert.equal(failureClassLine(FAILURE_CLASS.other), 'verify:failure-class=other')
})

test('the drift summary is actionable', () => {
  const summary = driftSummary()
  assert.match(summary, /npm run regen/)
  assert.match(summary, /chore\/regen/)
})

test('the stale-artifact summary is actionable and names the lane', () => {
  const summary = staleArtifactSummary()
  assert.match(summary, /npm run regen/)
  assert.match(summary, /chore\/regen/)
  assert.match(summary, /not a broken test/)
})

test('writeFailureClass writes and overwrites the file the workflow reads', () => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-class-'))
  try {
    const file = writeFailureClass({ logDir, className: FAILURE_CLASS.drift })
    assert.equal(path.basename(file), CLASS_FILE)
    assert.equal(fs.readFileSync(file, 'utf8').trim(), FAILURE_CLASS.drift)

    writeFailureClass({ logDir, className: FAILURE_CLASS.none })
    assert.equal(
      fs.readFileSync(file, 'utf8').trim(),
      FAILURE_CLASS.none,
      'a stale class must not survive',
    )
  } finally {
    fs.rmSync(logDir, { recursive: true, force: true })
  }
})

test('writeFailureClass creates the log directory and tolerates none', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-class-'))
  try {
    const logDir = path.join(root, 'nested', 'logs')
    const file = writeFailureClass({ logDir, className: FAILURE_CLASS.other })
    assert.ok(fs.existsSync(file))
    assert.equal(writeFailureClass({ logDir: '', className: FAILURE_CLASS.none }), null)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
