#!/usr/bin/env node
'use strict'

/**
 * scripts/verify.test.js
 *
 * Unit tests for the verify.js worker-pool, `--only` filtering, SLOW_SUITES
 * roster, and the batched `git cat-file --batch` hand-typed-facts scan.
 */

const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync, spawnSync } = require('node:child_process')

const {
  buildSteps,
  filterSteps,
  resolveJobs,
  SLOW_SUITES,
  SERIAL_SUITES,
  checkHandTypedFactsAtRef,
  runVerification,
} = require('./verify.js')

const { makeGitTestRepo } = require('./lib/git-test-repo.js')

const SCRIPTS_DIR = __dirname

test('orchestrator size warns at 800 lines without failing verification', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-lines-'))
  try {
    const file = path.join(root, 'scripts/skills-manager.js')
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const run = () =>
      buildSteps(root)
        .find((step) => step.id === 'line-count')
        .run()
    fs.writeFileSync(file, Array(799).fill('x').join('\n'))
    assert.equal(run().ok, true)
    assert.doesNotMatch(run().output, /warning/i)
    fs.writeFileSync(file, Array(800).fill('x').join('\n'))
    assert.equal(run().ok, true)
    assert.match(run().output, /warning.*800/i)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

/**
 * The console suites are their own group so CI can run them in a job of their own.
 *
 * Measured 2026-12-01 on run 46647157275: of 427 s of step time, 299 s (70%) were 97 console
 * steps and the other 328 steps cost 128 s. One pool of 3 workers (ubuntu-latest has 4 vCPU)
 * spends 299/3 s on the console tail regardless of the other 328 steps, so splitting the two
 * into separate jobs lets each get its own pool.
 */
test('console suites form their own verify group, and the group only partitions', () => {
  const root = makeGitTestRepo({ prefix: 'verify-groups-' })
  try {
    const local = buildSteps(root)
    const consoleOnly = buildSteps(root, { only: 'console' })
    const ids = new Set(local.map((s) => s.id))
    assert.ok(consoleOnly.length > 0, 'the console filter must select steps')
    assert.ok(
      consoleOnly.length < local.length,
      'the console filter must select a strict subset, not the whole run',
    )
    for (const step of consoleOnly) {
      assert.ok(ids.has(step.id), 'a filtered step comes from the same build, never invented')
      const id = `${step.id} ${step.desc} ${step.script || ''}`
      assert.match(id, /console/i, `a console step must be a console step, got: ${id}`)
    }
    // The two CI jobs together must run every step exactly once: a split that dropped a
    // step would green a build nobody verified.
    const rest = local.filter((s) => !consoleOnly.some((c) => c.id === s.id))
    assert.equal(
      consoleOnly.length + rest.length,
      local.length,
      'console and the rest partition the run exactly',
    )
    assert.equal(rest.length, local.length - consoleOnly.length)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
}

function makeGitRepo() {
  return makeGitTestRepo({ prefix: 'verify-test-' })
}

function commitAll(root, msg) {
  git(['add', '-A'], root)
  git(['commit', '-m', msg], root)
}

/** Read-only child-process guards that must be pool-eligible. */
const READ_ONLY_IDS = [
  'test-nn-sources',
  'test-vocabulary',
  'vocabulary-doc',
  'typecheck-scripts',
  'check-licenses',
  'blueprint-catalog',
  'samples-version',
  'procedures-version',
  'usage-procedure',
  'docs-facts-drift',
  'template-immutability',
  'text-encoding',
  'nn-name-regex',
  'nn-name-invariant',
]

test('resolveJobs scales the default pool to min(8, max(1, floor(cpus*0.75)))', () => {
  assert.equal(resolveJobs([], {}, 8), 6, '8 cpus -> floor(6)')
  assert.equal(resolveJobs([], {}, 16), 8, 'capped at 8')
  assert.equal(resolveJobs([], {}, 12), 8, 'floor(9) capped at 8')
  assert.equal(resolveJobs([], {}, 4), 3)
  assert.equal(resolveJobs([], {}, 2), 1)
  assert.equal(resolveJobs([], {}, 1), 1, 'never below 1')
  assert.equal(resolveJobs(['--jobs=2'], {}, 16), 2, '--jobs wins')
  assert.equal(resolveJobs([], { VERIFY_JOBS: '5' }, 16), 5, 'VERIFY_JOBS next')
  assert.throws(() => resolveJobs(['--jobs=0'], {}, 8), /invalid job count/)
})

test('read-only guards are pool-eligible; mutating and in-process steps stay serial', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-steps-'))
  try {
    const steps = buildSteps(root)
    const byId = Object.fromEntries(steps.map((s) => [s.id, s]))
    for (const id of READ_ONLY_IDS) {
      assert.equal(byId[id]?.parallel, true, `${id} should carry parallel: true`)
    }
    for (const id of [
      'blueprint-inventory',
      'console-shell',
      'line-count',
      'skill-script-refs',
      'external-skills',
    ]) {
      assert.equal(byId[id]?.parallel, undefined, `${id} should stay serial`)
    }
    // The referenced-external-skills guard runs in-process so a mis-pinned entry fails
    // the merge gate (verify.js), not only check-integrity.
    assert.equal(typeof byId['external-skills']?.run, 'function')
    // The twelve per-artifact freshness steps are one gate now (npm run check:regen).
    // It writes the tree, so it stays serial, and --fast leaves it out: the pass runs the
    // nn-core and nn-mcp builds.
    assert.equal(byId['regen-gate']?.parallel, undefined, 'regen-gate should stay serial')
    assert.equal(
      buildSteps(root, { fast: true }).some((s) => s.id === 'regen-gate'),
      false,
      'regen-gate is not part of --fast',
    )
    // docs-facts-drift must be a child-process step (never an in-process run).
    assert.equal(typeof byId['docs-facts-drift'].run, 'undefined')
    assert.ok(Array.isArray(byId['docs-facts-drift'].args))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('SLOW_SUITES covers the suites that exceed 7s', () => {
  for (const suite of [
    'scripts/check-licenses.test.mjs',
    'scripts/generate-docs-facts.test.mjs',
    'scripts/pre-push-check.test.js',
    'scripts/skills-manager.test.js',
    'scripts/sync-samples.test.mjs',
    'scripts/verify.test.js',
    'test/console-draft-Reconcile.test.mjs',
    'test/console-golden-parity.test.mjs',
    'test/init-domain-blueprints.test.mjs',
  ]) {
    assert.ok(SLOW_SUITES.has(suite), `${suite} missing from SLOW_SUITES`)
  }
})

test('SERIAL_SUITES stay out of the fast pool and out of SLOW_SUITES', () => {
  for (const suite of SERIAL_SUITES) {
    assert.ok(!SLOW_SUITES.has(suite), `${suite} is both serial and fast-skipped`)
  }
})

test('--only filters steps by id and desc, and zero matches yields an empty list', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-only-'))
  try {
    const byId = buildSteps(root, { only: 'nn-name-regex' })
    assert.equal(byId.length, 1)
    assert.equal(byId[0].id, 'nn-name-regex')

    const byDesc = buildSteps(root, { only: 'Usage Procedure' })
    assert.ok(
      byDesc.some((s) => s.id === 'usage-procedure'),
      'desc substring works',
    )

    assert.deepEqual(buildSteps(root, { only: 'zzz-no-such-step' }), [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('filterSteps matches id, desc, script, cmd, and args case-insensitively', () => {
  const steps = [
    { id: 'a', desc: 'Alpha', cmd: 'node', args: ['scripts/x.mjs'] },
    { id: 'b', desc: 'Beta', script: 'scripts/y.mjs', args: ['--check'] },
  ]
  assert.deepEqual(
    filterSteps(steps, 'ALPHA').map((s) => s.id),
    ['a'],
  )
  assert.deepEqual(
    filterSteps(steps, 'y.mjs').map((s) => s.id),
    ['b'],
  )
  assert.deepEqual(
    filterSteps(steps, '--check').map((s) => s.id),
    ['b'],
  )
  assert.equal(filterSteps(steps, undefined).length, 2)
  assert.equal(filterSteps(steps, '').length, 2)
})

test('console filtering does not depend on the worktree directory name', () => {
  const normal = makeGitTestRepo({ prefix: 'verify-neutral-' })
  const named = makeGitTestRepo({ prefix: 'verify-console-' })
  try {
    for (const options of [{ only: 'console' }, { exclude: 'console' }]) {
      assert.deepEqual(
        buildSteps(named, options).map((step) => step.id),
        buildSteps(normal, options).map((step) => step.id),
      )
    }
  } finally {
    fs.rmSync(normal, { recursive: true, force: true })
    fs.rmSync(named, { recursive: true, force: true })
  }
})

test('runVerification with a zero-match --only returns false without running steps', async () => {
  const ok = await runVerification({ only: 'zzz-no-such-step-xyz' })
  assert.equal(ok, false)
})

test('CLI --only with zero matches exits non-zero with a diagnostic', () => {
  const res = spawnSync(
    process.execPath,
    [path.join(SCRIPTS_DIR, 'verify.js'), '--only=zzz-no-match'],
    {
      cwd: SCRIPTS_DIR,
      encoding: 'utf8',
    },
  )
  assert.equal(res.status, 1)
  assert.match(res.stderr, /matched no steps/)
})

test('checkHandTypedFactsAtRef detects a hand-typed tool count via batched git reads', () => {
  const root = makeGitRepo()
  try {
    const docs = path.join(root, 'docs', 'innfo', 'documentation')
    fs.mkdirSync(docs, { recursive: true })
    fs.writeFileSync(path.join(docs, 'nn-mcp.md'), '# mcp\n\n9 MCP tools\n')
    commitAll(root, 'docs')
    const res = checkHandTypedFactsAtRef(root, 'HEAD', { scriptsDir: SCRIPTS_DIR })
    assert.equal(res.ok, false, res.output)
    assert.match(res.output, /FAIL: hand-typed tool-count/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('checkHandTypedFactsAtRef detects a hand-typed skill version from the manifest', () => {
  const root = makeGitRepo()
  try {
    fs.mkdirSync(path.join(root, 'manifest'), { recursive: true })
    fs.writeFileSync(
      path.join(root, 'manifest', 'source.yaml'),
      'skills:\n  - name: nn-demo\n    description: demo\n',
    )
    const docs = path.join(root, 'docs', 'innfo', 'documentation')
    fs.mkdirSync(docs, { recursive: true })
    fs.writeFileSync(path.join(docs, 'demo.md'), 'nn-demo (V_0-1-2) is documented here\n')
    commitAll(root, 'docs')
    const res = checkHandTypedFactsAtRef(root, 'HEAD', { scriptsDir: SCRIPTS_DIR })
    assert.equal(res.ok, false, res.output)
    assert.match(res.output, /FAIL: hand-typed skill-version/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('checkHandTypedFactsAtRef passes on clean docs', () => {
  const root = makeGitRepo()
  try {
    const docs = path.join(root, 'docs', 'innfo')
    fs.mkdirSync(docs, { recursive: true })
    fs.writeFileSync(path.join(docs, 'x.md'), '# clean\n\nNo counts or versions here.\n')
    commitAll(root, 'docs')
    const res = checkHandTypedFactsAtRef(root, 'HEAD', { scriptsDir: SCRIPTS_DIR })
    assert.equal(res.ok, true, res.output)
    assert.match(res.output, /OK: no hand-typed docs facts/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
