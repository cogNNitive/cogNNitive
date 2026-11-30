#!/usr/bin/env node
'use strict'

/**
 * scripts/lib/stale-must-commit-wiring.test.js
 *
 * The must-commit staleness gate only means something in CI if two things are true, and
 * neither is visible from the module's own tests:
 *
 *  1. `verify` opts into it — `NN_PR_DERIVED_IN_WORKSPACE=1` on the step. The local gate
 *     must stay silent, or every author would be red for artifacts they are forbidden to
 *     commit (their edit may be uncommitted, and the lane owns the rest).
 *  2. The materialize step still runs BEFORE verify. If that order flipped, the PR's
 *     checkout would be pristine at verify time and the comparison would be meaningless.
 *
 * The check reads `.github/workflows/ci.yml` as text, the same way the other workflow
 * guards do, so a hand edit that drops either half reddens here.
 */

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const CI = path.join(__dirname, '..', '..', '.github', 'workflows', 'ci.yml')

test('the verify step opts into the must-commit gate', () => {
  const workflow = fs.readFileSync(CI, 'utf8')

  assert.match(
    workflow,
    /NN_PR_DERIVED_IN_WORKSPACE: \$\{\{\s*github\.event_name == 'pull_request' && github\.head_ref != 'chore\/regen' && '1' \|\| ''\s*\}\}/,
    'verify must pass NN_PR_DERIVED_IN_WORKSPACE=1 on a feature pull request',
  )
})

test('the PR materializes its derived artifacts before verify runs', () => {
  const workflow = fs.readFileSync(CI, 'utf8')
  const verifyJob = workflow.slice(
    workflow.indexOf('  verify:'),
    workflow.indexOf('  # ── Site build:'),
  )
  const materialize = verifyJob.indexOf('Materialize derived artifacts in workspace (feature PR)')
  const gate = verifyJob.indexOf('Run Deterministic Verification')

  assert.notEqual(materialize, -1, 'the verify job must still materialize derived artifacts')
  assert.notEqual(gate, -1, 'the verify job must still run the deterministic gate')
  assert.ok(
    materialize < gate,
    'materialize must precede verify: the gate compares the pass against the committed copy',
  )
})
