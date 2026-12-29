'use strict'

/**
 * scripts/lib/regen-lane-wiring.test.js
 *
 * The deadlock regression test.
 *
 * Measured 2026-11-29: five red `main` pushes in one day, each from a merge whose parents
 * were green, each repaired by hand — #1070 and #1071 are two of those fix-forwards. The
 * mechanism was not a broken gate. `regen` declared `needs: [verify, quality, spec-integrity]`,
 * so the one job that regenerates derived artifacts was skipped exactly when drift made
 * `verify` fail, and nothing ever repaired it.
 *
 * These tests evaluate the REAL conditions read from `.github/workflows/ci.yml`, not a
 * copy of them and not a substring: a condition that forgets `always()`, or that admits
 * every failure, fails here.
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { evaluateCondition } = require('./workflow-condition.js')
const { jobField, splitJobs } = require('../check/check-workflow-reachability.mjs')

const CI_FILE = path.join(__dirname, '..', '..', '.github', 'workflows', 'ci.yml')
const jobs = splitJobs(fs.readFileSync(CI_FILE, 'utf8'))

/**
 * A run of `main` with the given gate results.
 * @param {{
 *   eventName?: string,
 *   ref?: string,
 *   verify?: string,
 *   failureClass?: string,
 *   quality?: string,
 *   site?: string,
 *   specIntegrity?: string,
 *   regen?: string,
 *   pending?: string,
 * }} [overrides]
 * @returns {Record<string, unknown>}
 */
function context(overrides = {}) {
  const {
    eventName = 'push',
    ref = 'refs/heads/main',
    verify = 'success',
    failureClass = 'none',
    quality = 'success',
    site = 'success',
    specIntegrity = 'success',
    regen = 'success',
    pending = 'false',
  } = overrides
  return {
    github: { event_name: eventName, ref },
    needs: {
      verify: { result: verify, outputs: { failure_class: failureClass } },
      quality: { result: quality },
      site: { result: site },
      'spec-integrity': { result: specIntegrity },
      regen: { result: regen, outputs: { pending } },
    },
    functions: { cancelled: () => false },
  }
}

/** @param {string} job @param {Record<string, unknown>} ctx */
const runs = (job, ctx) => evaluateCondition(jobField(jobs.get(job), 'if'), ctx)

test('the jobs under test exist and carry a condition', () => {
  for (const name of ['regen', 'auto-tag', 'publish-web']) {
    assert.ok(jobs.has(name), `ci.yml has no job ${name}`)
    assert.notEqual(jobField(jobs.get(name), 'if'), '', `${name} must have an explicit if:`)
  }
})

test('every job a condition reads is declared in its needs', () => {
  // On 2026-12-01 #1186 narrowed `regen` to `needs: [verify]` and left `if:` reading
  // `needs.quality` and `needs.spec-integrity`. GitHub only populates `needs` for declared
  // dependencies, so both comparisons were false on every push: `regen` was skipped while
  // all five gates stayed green (runs 46694203615, 46698874218, 46702895171), and nothing
  // was tagged for hours. The unit tests below missed it because their `context()` helper
  // injects every key the conditions read, so they never exercised the real `needs` shape.
  const needsOf = (block) => {
    const line = block.split('\n').find((l) => /^\s+needs:/.test(l)) || ''
    const inline = /\[([^\]]*)\]/.exec(line)
    if (inline) {
      return inline[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }
    const scalar = /needs:\s*(\S+)\s*$/.exec(line)
    return scalar ? [scalar[1]] : []
  }
  for (const [name, block] of jobs) {
    const condition = jobField(block, 'if')
    if (condition === '') continue
    const declared = needsOf(block)
    const read = new Set([...condition.matchAll(/needs\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]))
    for (const dep of read) {
      assert.ok(
        declared.includes(dep),
        `${name} reads needs.${dep} but declares needs: [${declared.join(', ')}]; GitHub leaves an undeclared dependency undefined, so the comparison is always false`,
      )
    }
  }
})

test('deadlock: a main push red on derived-artifact drift alone still runs the regen lane', () => {
  const ctx = context({ verify: 'failure', failureClass: 'derived-artifact-drift' })
  assert.equal(
    runs('regen', ctx),
    true,
    'this is the deadlock: verify failed on drift, so regen must run and repair it with no human',
  )
})

test('a green verify still runs the regen lane', () => {
  assert.equal(runs('regen', context()), true)
})

test('a main push red on a real test failure keeps the regen lane skipped', () => {
  assert.equal(runs('regen', context({ verify: 'failure', failureClass: 'other' })), false)
})

test('a main push red on a stale must-commit artifact also runs the regen lane', () => {
  assert.equal(
    runs('regen', context({ verify: 'failure', failureClass: 'must-commit-artifact-stale' })),
    true,
    'a committed artifact that does not reproduce is repaired by the same pass, so the lane must run',
  )
})

test('the verify job forwards the new class instead of collapsing it to other', () => {
  const workflow = fs.readFileSync(CI_FILE, 'utf8')
  assert.match(
    workflow,
    /none\|derived-artifact-drift\|must-commit-artifact-stale\|other/,
    'the case allowlist must carry the class, or ci.yml rewrites it to `other` before regen reads it',
  )
})

test('drift does not excuse a red quality or spec-integrity gate', () => {
  assert.equal(
    runs(
      'regen',
      context({ verify: 'failure', failureClass: 'derived-artifact-drift', quality: 'failure' }),
    ),
    false,
  )
  assert.equal(
    runs(
      'regen',
      context({
        verify: 'failure',
        failureClass: 'derived-artifact-drift',
        specIntegrity: 'failure',
      }),
    ),
    false,
  )
})

test('a pull request never runs the regen lane', () => {
  assert.equal(
    runs('regen', context({ eventName: 'pull_request', ref: 'refs/pull/1/merge' })),
    false,
  )
})

test('auto-tag does not proceed on a red main just because regen ran', () => {
  const ctx = context({
    verify: 'failure',
    failureClass: 'derived-artifact-drift',
    regen: 'success',
    pending: 'false',
  })
  assert.equal(runs('auto-tag', ctx), false, 'a green regen is a repair, not a gate')
  assert.equal(
    runs('auto-tag', context({ pending: 'false' })),
    true,
    'and it still plans on a green main',
  )
})

test('publish-web does not proceed on a red main just because regen ran', () => {
  const ctx = context({
    verify: 'failure',
    failureClass: 'derived-artifact-drift',
    regen: 'success',
  })
  assert.equal(
    runs('publish-web', ctx),
    false,
    'publishing the docs of a rejected tree is the silent release',
  )
  assert.equal(runs('publish-web', context()), true)
})

// ── Release guard (dev-process-friction D1). A tag is irreversible, so `auto-tag` must prove
//    every gate it depends on instead of inferring it from an absent output.

test('injected failure: regen failing before it writes its outputs cuts no tag', () => {
  // A regen that dies before `regen-writeback.js` appends to GITHUB_OUTPUT leaves `pending`
  // empty. `pending != 'true'` read that as "nothing pending" and tagged a tree whose
  // write-back never happened.
  assert.equal(runs('auto-tag', context({ regen: 'failure', pending: '' })), false)
})

test('a cancelled or skipped regen cuts no tag on a push', () => {
  assert.equal(runs('auto-tag', context({ regen: 'cancelled', pending: '' })), false)
  assert.equal(runs('auto-tag', context({ regen: 'skipped', pending: '' })), false)
})

test('a green regen that still has a write-back open cuts no tag', () => {
  assert.equal(runs('auto-tag', context({ pending: 'true' })), false)
})

test('a cancelled run cuts no tag', () => {
  const ctx = context()
  ctx.functions = { cancelled: () => true }
  assert.equal(runs('auto-tag', ctx), false)
})

test('workflow_dispatch still requires the four gates', () => {
  const dispatch = { eventName: 'workflow_dispatch', regen: 'skipped', pending: '' }
  assert.equal(runs('auto-tag', context(dispatch)), true, 'a green manual run plans')
  for (const gate of ['verify', 'site', 'quality', 'specIntegrity']) {
    assert.equal(
      runs('auto-tag', context({ ...dispatch, [gate]: 'failure' })),
      false,
      `a manual run with a red ${gate} must not tag`,
    )
  }
})

test('auto-tag and publish-web act on the tested commit, never on a re-fetched main', () => {
  for (const name of ['auto-tag', 'publish-web']) {
    const block = jobs.get(name)
    assert.doesNotMatch(
      block,
      /git checkout --detach FETCH_HEAD/,
      `${name} must not check out whatever origin/main is at run time`,
    )
    assert.match(
      block,
      /node scripts\/release\/tested-sha-guard\.js/,
      `${name} must run the tested-SHA guard before it acts`,
    )
  }
})

test('the workflow carries no dead tier or branch trigger', () => {
  const source = fs.readFileSync(CI_FILE, 'utf8')

  // `--fast` was selected for `refs/heads/session/` pushes, but `push` only triggers on
  // `main` and `dev`, and `dev` no longer exists on origin: the tier was unreachable.
  assert.doesNotMatch(
    source,
    /refs\/heads\/session\//,
    'the --fast expression cannot be reached by any trigger the workflow declares',
  )
  assert.doesNotMatch(source, /branches:\s*\[[^\]]*\bdev\b/, 'dev is gone from origin')
  assert.match(source, /branches:\s*\[main\]/, 'push is triggered by main alone')

  // The smoke opens the console the PR exports, so a views change has to re-run it.
  assert.match(
    source,
    /scripts\/export-console\.mjs scripts\/console-views\.mjs/,
    'a change to the console views must run the smoke',
  )

  // The write-back is authored with the maintainer token, not the workflow token.
  const writeBack = fs.readFileSync(
    path.join(__dirname, '..', '..', 'scripts', 'regen-writeback.js'),
    'utf8',
  )
  assert.doesNotMatch(
    writeBack,
    /GH_TOKEN` comes from the workflow \(`secrets\.GITHUB_TOKEN`\)/,
    'the token comment must name the credential the workflow actually passes',
  )
  assert.match(writeBack, /secrets\.REGEN_PR_TOKEN/)
})
test('the regen lane is serialised and never cancels (#1171)', () => {
  // Back-to-back merges ran regen twice at once. The newest merge added a dependency the
  // other install predated, and the loser failed on a module it never loaded. A shared
  // group serialises the lane; cancel-in-progress must stay false, because a cancelled
  // regen never writes pending and auto-tag then waits on a value that never arrives.
  const job = jobs.get('regen')
  assert.match(job, /^\s{4}concurrency:\s*$/m, 'the regen job must declare a concurrency block')
  assert.match(job, /regen/, 'the group must be regen-specific')
  assert.match(job, /^\s{6}cancel-in-progress:\s*false\s*$/m, 'regen must never cancel')
})
