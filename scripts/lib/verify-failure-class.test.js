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
  writeFailureClass,
} = require('./verify-failure-class.js')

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

test('the sentinel line carries the class', () => {
  assert.equal(failureClassLine(FAILURE_CLASS.drift), 'verify:failure-class=derived-artifact-drift')
  assert.equal(failureClassLine(FAILURE_CLASS.other), 'verify:failure-class=other')
})

test('the drift summary is actionable', () => {
  const summary = driftSummary()
  assert.match(summary, /npm run regen/)
  assert.match(summary, /chore\/regen/)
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
