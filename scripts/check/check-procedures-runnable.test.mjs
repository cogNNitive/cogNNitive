#!/usr/bin/env node

/**
 * scripts/check/check-procedures-runnable.test.mjs
 *
 * Unit tests for scripts/check/check-procedures-runnable.mjs, plus the guarantee itself on the
 * shipped tree: every shipped procedure is runnable, and the iNNtake audio ingestion is a
 * real engine procedure with a guarded human review.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkProceduresRunnable, loadCore } from './check-procedures-runnable.mjs'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const core = await loadCore()

function fixtureRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'check-procedures-runnable-'))
}

function writeDoc(root, rel, body) {
  const file = path.join(root, rel)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(
    file,
    `---\nlevel: 3\nknowledge_version: "V_0-1-0"\n---\n\n# NN Step\n\n${body}`,
    'utf8',
  )
}

const RUNNABLE = `## NN Procedure: Do It
slug:: do-it
summary:: Does it.

### NN Step: First
slug:: first
next:: @second
executor:: agent

### NN Step: Second
slug:: second
executor:: human
`

test('a runnable procedure passes', async () => {
  const root = fixtureRoot()
  writeDoc(root, 'demo/procedures/do_it_procedures_NN.md', RUNNABLE)
  const res = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.deepEqual(res.failures, [])
  assert.equal(res.ok, true)
  assert.equal(res.checked, 1)
})

test('an old-form procedure fails with MISSING_SLUG naming the file and the step', async () => {
  const root = fixtureRoot()
  writeDoc(
    root,
    'demo/procedures/old_procedures_NN.md',
    `## NN Procedure: Old
### NN Step: Step One
next:: [[Step Two]]
tool:: [[AI Agent]]

### NN Step: Step Two
`,
  )
  const res = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.equal(res.ok, false)
  const missing = res.failures.filter((f) => f.code === 'MISSING_SLUG')
  assert.deepEqual(
    missing.map((f) => [f.target, f.step]),
    [
      ['demo/procedures/old_procedures_NN.md', 'step-one'],
      ['demo/procedures/old_procedures_NN.md', 'step-two'],
    ],
  )
})

test('a next naming no step fails with UNKNOWN_NEXT', async () => {
  const root = fixtureRoot()
  writeDoc(
    root,
    'demo/procedures/broken_procedures_NN.md',
    RUNNABLE.replace('next:: @second', 'next:: @nowhere'),
  )
  const res = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.equal(res.ok, false)
  assert.ok(res.failures.some((f) => f.code === 'UNKNOWN_NEXT' && f.step === 'first'))
})

test('a loop back to an earlier step fails with CYCLE', async () => {
  const root = fixtureRoot()
  writeDoc(
    root,
    'demo/procedures/loop_procedures_NN.md',
    RUNNABLE.replace('slug:: second\n', 'slug:: second\nnext:: @first\n'),
  )
  const res = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.equal(res.ok, false)
  assert.ok(res.failures.some((f) => f.code === 'CYCLE'))
})

test('a document without a Procedure header fails with PROCEDURE_HEADER_COUNT', async () => {
  const root = fixtureRoot()
  writeDoc(root, 'demo/procedures/bare_procedures_NN.md', '## NN Step: A\nslug:: a\n')
  const res = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.ok(res.failures.some((f) => f.code === 'PROCEDURE_HEADER_COUNT'))
})

test('a step left outside the header fails with STEP_NOT_UNDER_PROCEDURE', async () => {
  const root = fixtureRoot()
  writeDoc(
    root,
    'demo/procedures/loose_procedures_NN.md',
    `${RUNNABLE}
# NN Step

## NN Step: Loose
slug:: loose
`,
  )
  const res = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.ok(res.failures.some((f) => f.code === 'STEP_NOT_UNDER_PROCEDURE' && f.step === 'loose'))
})

test('a legacy Work procedure fails with actionable LEGACY_WORK_STEP diagnostic', async () => {
  const root = fixtureRoot()
  writeDoc(
    root,
    'demo/procedures/legacy_work_procedures_NN.md',
    `## NN Procedure: Legacy
slug:: legacy

### NN Work: Old Step
slug:: old-step
`,
  )
  const res = await checkProceduresRunnable({ blueprintsRoot: root, core })
  const legacy = res.failures.find((f) => f.code === 'LEGACY_WORK_STEP')
  assert.ok(legacy, 'LEGACY_WORK_STEP expected')
  assert.ok(legacy.detail.includes('--procedure-steps'), legacy.detail)
})

test('a declared procedure with no steps passes', async () => {
  const root = fixtureRoot()
  writeDoc(
    root,
    'demo/procedures/rfp_procedures_NN.md',
    '## NN Procedure: RFP\nslug:: rfp\nsummary:: Answers an RFP.\n',
  )
  const res = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.deepEqual(res.failures, [])
})

test('a call to a Procedure slug of the same folder passes; a missing one or a file name fails', async () => {
  const root = fixtureRoot()
  writeDoc(root, 'demo/procedures/do_it_procedures_NN.md', RUNNABLE)
  const use = (steps) => `## NN Procedure: Use\nslug:: use\nsummary:: Uses it.\n\n${steps}`
  writeDoc(
    root,
    'demo/procedures/usage_procedures_NN.md',
    use(
      '### NN Step: Do it\nslug:: call-do-it\ncall:: do-it\nnext:: @call-slot\n\n### NN Step: Slot\nslug:: call-slot\ncall:: {post_step}\n',
    ),
  )
  const ok = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.deepEqual(ok.failures, [])

  writeDoc(
    root,
    'demo/procedures/usage_procedures_NN.md',
    use(
      '### NN Step: Gone\nslug:: gone\ncall:: gone\nnext:: @file\n\n### NN Step: File\nslug:: file\ncall:: do_it_procedures_NN.md\n',
    ),
  )
  const bad = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.deepEqual(
    bad.failures.map((f) => [f.step, f.code]),
    [
      ['file', 'CALL_NOT_A_PROCEDURE_SLUG'],
      ['gone', 'CALL_TARGET_NOT_FOUND'],
    ],
  )
})

test('a call to <package>/<slug> passes when that package ships the slug; an unknown package or slug fails', async () => {
  const root = fixtureRoot()
  writeDoc(root, 'shipper/procedures/do_it_procedures_NN.md', RUNNABLE)
  const use = (call) =>
    `## NN Procedure: Use\nslug:: use\nsummary:: Uses it.\n\n### NN Step: Cross\nslug:: cross\ncall:: ${call}\n`
  writeDoc(root, 'demo/procedures/usage_procedures_NN.md', use('shipper/do-it'))
  const ok = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.deepEqual(ok.failures, [])

  writeDoc(root, 'demo/procedures/usage_procedures_NN.md', use('ghost/do-it'))
  const noPackage = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.deepEqual(
    noPackage.failures.map((f) => [f.step, f.code]),
    [['cross', 'CALL_PACKAGE_NOT_FOUND']],
  )

  writeDoc(root, 'demo/procedures/usage_procedures_NN.md', use('shipper/gone'))
  const noSlug = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.deepEqual(
    noSlug.failures.map((f) => [f.step, f.code]),
    [['cross', 'CALL_TARGET_NOT_FOUND']],
  )
})

test('two documents of one folder sharing a Procedure slug fail, and so does a call to it', async () => {
  const root = fixtureRoot()
  writeDoc(root, 'demo/procedures/do_it_procedures_NN.md', RUNNABLE)
  writeDoc(root, 'demo/procedures/do_it_again_procedures_NN.md', RUNNABLE)
  writeDoc(
    root,
    'demo/procedures/usage_procedures_NN.md',
    '## NN Procedure: Use\nslug:: use\nsummary:: Uses it.\n\n### NN Step: Do it\nslug:: call-do-it\ncall:: do-it\n',
  )
  const res = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.deepEqual(
    res.failures.map((f) => [f.target, f.step, f.code]),
    [
      ['demo/procedures/do_it_again_procedures_NN.md', null, 'DUPLICATE_PROCEDURE_SLUG'],
      ['demo/procedures/do_it_procedures_NN.md', null, 'DUPLICATE_PROCEDURE_SLUG'],
      ['demo/procedures/usage_procedures_NN.md', 'call-do-it', 'CALL_TARGET_AMBIGUOUS'],
    ],
  )
})

test('only *_procedures_NN.md documents directly under procedures/ are checked', async () => {
  const root = fixtureRoot()
  writeDoc(root, 'demo/procedures/do_it_procedures_NN.md', RUNNABLE)
  writeDoc(root, 'demo/procedures/notes_NN.md', '## NN Step: Loose\n')
  writeDoc(root, 'demo/samples/Sample_V_0-1-0_procedures_NN.md', '## NN Step: Loose\n')
  // A suite fixture: shipped inside procedures/ so the runner can copy it, but broken on
  // purpose. It is never a shipped procedure.
  writeDoc(root, 'demo/procedures/tests/broken_procedures_NN.md', '## NN Step: Loose\n')
  const res = await checkProceduresRunnable({ blueprintsRoot: root, core })
  assert.equal(res.checked, 1)
  assert.equal(res.ok, true)
})

test('every shipped procedure is runnable', async () => {
  const res = await checkProceduresRunnable({ core })
  const lines = res.failures.map((f) => `${f.target} ${f.step ?? ''} ${f.code}`)
  assert.deepEqual(lines, [])
  assert.ok(res.checked >= 5, `only ${res.checked} procedure documents were found`)
})

test('iNNtake audio ingestion runs engine steps and a guarded human review', () => {
  const file = path.join(
    REPO_ROOT,
    'iNNfo/specs/bluepriNNts/sources/procedures/import_and_transcribe_audio_procedures_NN.md',
  )
  const graph = core.procedureGraph(core.parseKnowledge(fs.readFileSync(file, 'utf8')))
  const errors = graph.diagnostics.filter((d) => d.severity === 'error')
  assert.deepEqual(errors, [], 'no error diagnostic')
  assert.ok(graph.start, 'one start step')
  assert.ok(graph.slots.length > 0, 'the run takes slots')

  const steps = Object.values(graph.steps)
  const engine = steps.filter((s) => s.executor === 'engine')
  assert.ok(engine.length > 0, 'no engine step')
  for (const s of engine) assert.ok(s.command, `engine step ${s.slug} has no command`)
  assert.ok(
    steps.some((s) => s.executor === 'agent'),
    'the transcription is agent work',
  )

  const decisions = steps.filter((s) => s.stepType === 'decision' && s.executor === 'human')
  assert.equal(decisions.length, 1, 'one human review decision')
  const [review] = decisions
  assert.ok(review.decision, 'the review asks a question')
  assert.equal(review.next.length, 2, 'the review has two branches')
  // The branches are labelled on the review step itself: `next:: [token → @step, ...]`.
  const guards = review.edges.map((e) => e.guard)
  for (const g of guards)
    assert.equal(g.kind, 'outcome', `branch label ${JSON.stringify(g)} is not an outcome token`)
  assert.equal(
    new Set(guards.map((g) => g.token)).size,
    2,
    'the two branches are labelled with different outcomes',
  )

  const artifacts = Object.values(graph.artifacts)
  assert.ok(
    artifacts.some((a) => /^file:/.test(a.verify ?? '')),
    'no artifact verifies a file',
  )
})
