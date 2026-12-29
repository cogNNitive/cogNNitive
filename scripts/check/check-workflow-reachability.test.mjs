#!/usr/bin/env node
/**
 * tests for scripts/check/check-workflow-reachability.mjs
 *
 * The point of this guard is that a gate can be correct and unreachable at the same time.
 * So the tests prove it against the two real regressions from 2026-11-29, on a temp copy of
 * the workflow, not on the live file.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  checkWorkflowReachability,
  conditionAdmitsEvent,
  splitJobs,
  jobField,
} from './check-workflow-reachability.mjs'

const repoRoot = path.resolve(import.meta.dirname, '..', '..')
const ciPath = path.join(repoRoot, '.github', 'workflows', 'ci.yml')
const original = fs.readFileSync(ciPath, 'utf8')

/** Runs the guard against a scratch tree whose ci.yml holds `text`. */
function guardOn(text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reach-guard-'))
  fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true })
  fs.writeFileSync(path.join(dir, '.github', 'workflows', 'ci.yml'), text, 'utf8')
  const res = checkWorkflowReachability(dir)
  fs.rmSync(dir, { recursive: true, force: true })
  return res
}

/**
 * Replaces one job's `if:` and leaves every other job alone.
 *
 * The first two fixtures used to patch the first `always() &&` in the file. That worked
 * only while `auto-tag` owned the only such condition: once `regen` gained `always()` for
 * the derived-artifact-drift repair, the pattern rewrote `regen` and swallowed the jobs in
 * between, and the failures it produced named the wrong job. Anchor on the job name.
 *
 * @param {string} text
 * @param {string} job
 * @param {string[]} conditionLines - the replacement lines, already indented.
 * @returns {string}
 */
function patchJobIf(text, job, conditionLines) {
  const lines = text.split('\n')
  const start = lines.indexOf(`  ${job}:`)
  assert.notEqual(start, -1, `job ${job} not found in the workflow`)
  let ifIndex = -1
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^ {2}\S/.test(lines[i])) break // next job
    if (/^ {4}if:/.test(lines[i])) {
      ifIndex = i
      break
    }
  }
  assert.notEqual(ifIndex, -1, `job ${job} has no if:`)
  let end = ifIndex + 1
  while (end < lines.length && !/^ {4}\S/.test(lines[end]) && !/^ {2}\S/.test(lines[end])) end += 1
  lines.splice(ifIndex, end - ifIndex, ...conditionLines)
  return lines.join('\n')
}

test('the live workflow has every dispatch input reachable', () => {
  const res = checkWorkflowReachability(repoRoot)
  assert.equal(res.ok, true, res.lines.join('\n'))
})

test('a push-only auto-tag is reported as unreachable, which is the #1049 regression', () => {
  const patched = patchJobIf(original, 'auto-tag', [
    "    if: github.ref == 'refs/heads/main' && github.event_name == 'push'",
  ])
  assert.notEqual(patched, original, 'the fixture must actually change the guard')
  const res = guardOn(patched)
  assert.equal(res.ok, false)
  assert.match(res.errors.join('\n'), /auto-tag.*unreachable/)
})

test('admitting dispatch without always() is still unreachable through the skipped need', () => {
  // The second layer of the 2026-11-29 incident: `regen` cannot start on a dispatch, and a
  // dependant that names the event without `always()` inherits the skip.
  const patched = patchJobIf(
    patchJobIf(original, 'regen', [
      "    if: github.ref == 'refs/heads/main' && github.event_name == 'push'",
    ]),
    'auto-tag',
    [
      '    if: >-',
      "      (github.event_name == 'push' || github.event_name == 'workflow_dispatch')",
    ],
  )
  assert.notEqual(patched, original, 'the fixture must actually strip always()')
  const res = guardOn(patched)
  assert.equal(res.ok, false)
  assert.match(res.errors.join('\n'), /depends on `regen`.*always\(\)/)
})

test('conditionAdmitsEvent models the push gate without an expression evaluator', () => {
  assert.equal(conditionAdmitsEvent("github.event_name == 'push'", 'workflow_dispatch'), false)
  assert.equal(
    conditionAdmitsEvent("always() && github.event_name == 'push'", 'workflow_dispatch'),
    true,
  )
  assert.equal(
    conditionAdmitsEvent(
      "(github.event_name == 'push' || github.event_name == 'workflow_dispatch')",
      'workflow_dispatch',
    ),
    true,
  )
  assert.equal(conditionAdmitsEvent('', 'workflow_dispatch'), true)
})

test('splitJobs and jobField read indentation, including a folded if:', () => {
  const jobs = splitJobs(original)
  assert.ok(jobs.has('auto-tag'), 'auto-tag must be found as a job')
  assert.ok(jobs.has('regen'), 'regen must be found as a job')
  const ifText = jobField(jobs.get('auto-tag'), 'if')
  assert.match(ifText, /!cancelled\(\)/)
  assert.match(ifText, /workflow_dispatch/)
  const needs = jobField(jobs.get('auto-tag'), 'needs')
  assert.match(needs, /regen/)
})
