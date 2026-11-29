#!/usr/bin/env node
/**
 * tests for scripts/check-workflow-reachability.mjs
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
} from '../scripts/check-workflow-reachability.mjs'

const repoRoot = path.resolve(import.meta.dirname, '..')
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

test('the live workflow has every dispatch input reachable', () => {
  const res = checkWorkflowReachability(repoRoot)
  assert.equal(res.ok, true, res.lines.join('\n'))
})

test('a push-only auto-tag is reported as unreachable, which is the #1049 regression', () => {
  const patched = original.replace(
    /if: >-\s*\n\s*always\(\) &&[\s\S]*?needs\.regen\.outputs\.pending != 'true'/,
    "if: github.ref == 'refs/heads/main' && github.event_name == 'push'",
  )
  assert.notEqual(patched, original, 'the fixture must actually change the guard')
  const res = guardOn(patched)
  assert.equal(res.ok, false)
  assert.match(res.errors.join('\n'), /auto-tag.*unreachable/)
})

test('admitting dispatch without always() is still unreachable through the skipped need', () => {
  const patched = original.replace(/if: >-\s*\n\s*always\(\) &&/, 'if: >-\n      ')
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
  assert.match(ifText, /always\(\)/)
  assert.match(ifText, /workflow_dispatch/)
  const needs = jobField(jobs.get('auto-tag'), 'needs')
  assert.match(needs, /regen/)
})
