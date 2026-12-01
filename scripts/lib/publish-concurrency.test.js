#!/usr/bin/env node
/**
 * scripts/lib/publish-concurrency.test.js
 *
 * One concurrency group for everything that writes `cogNNitive-web`.
 *
 * Evidence: run 45843892753. `publish-web` (ci.yml) and `release (<tag>)` (release.yml)
 * both push `main` in the mirror under different groups — `publish-web` and `release` —
 * so they ran concurrently and `git pull --rebase` could not replay the publish commit
 * over the release's push (`b8ac825..d12da67`).
 *
 * The test binds the check to the publisher command, not to a job name, so renaming a
 * job cannot silently drop it out of the group. GitHub cannot be asked from here whether
 * it really queues them; what can be pinned is that the two writers agree on one name.
 */

const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

const REPO_ROOT = path.join(__dirname, '..', '..')
const CI = path.join(REPO_ROOT, '.github', 'workflows', 'ci.yml')
const RELEASE = path.join(REPO_ROOT, '.github', 'workflows', 'release.yml')

/** Names of the commands that push to the mirror repository. */
const PUBLISHERS = ['scripts/publish-web.mjs', 'run-release.js']

/**
 * Splits a workflow into its jobs: `{ name, lines }`, keyed by the 2-space job key.
 *
 * @param {string} text
 * @returns {Array<{ name: string, lines: string[] }>}
 */
function jobsOf(text) {
  const lines = text.split(/\r?\n/)
  const jobs = []
  for (let i = 0; i < lines.length; i++) {
    const m = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(lines[i])
    if (!m) continue
    let end = lines.length
    for (let j = i + 1; j < lines.length; j++) {
      if (/^ {2}[A-Za-z0-9_-]+:\s*$/.test(lines[j])) {
        end = j
        break
      }
    }
    jobs.push({ name: m[1], lines: lines.slice(i + 1, end) })
  }
  return jobs
}

/**
 * Reads `concurrency.group` from a job block, ignoring falsy non-matches and comments.
 *
 * @param {string[]} lines
 * @returns {string|null}
 */
function concurrencyGroupOf(lines) {
  const start = lines.findIndex((l) => /^ {4}concurrency:\s*$/.test(l))
  if (start === -1) return null
  for (let i = start + 1; i < lines.length; i++) {
    const m = /^ {6}group:\s*(.+?)\s*$/.exec(lines[i])
    if (m) return m[1].replace(/^["']|["']$/g, '').trim()
    // Any line indented less than the group key ends the block.
    if (lines[i].trim() !== '' && !/^ {6,}/.test(lines[i])) return null
  }
  return null
}

/**
 * Reads `concurrency.cancel-in-progress` from a job block as written.
 *
 * @param {string[]} lines
 * @returns {string|null}
 */
function cancelInProgressOf(lines) {
  for (const line of lines) {
    const m = /^ {6}cancel-in-progress:\s*(.+?)\s*$/.exec(line)
    if (m) return m[1]
  }
  return null
}

/**
 * Reads `concurrency.queue` from a job block. GitHub's default is `single`: one pending
 * entry per group, and a newer arrival cancels it.
 *
 * @param {string[]} lines
 * @returns {string|null}
 */
function queueOf(lines) {
  for (const line of lines) {
    const m = /^ {6}queue:\s*(.+?)\s*$/.exec(line)
    if (m) return m[1].replace(/^["']|["']$/g, '').trim()
  }
  return null
}

/**
 * Every job in a workflow that runs a publisher command.
 *
 * @param {string} file
 * @returns {Array<{ file: string, name: string, group: string|null, cancel: string|null }>}
 */
function publisherJobs(file) {
  const text = fs.readFileSync(file, 'utf8')
  return jobsOf(text)
    .filter((job) => PUBLISHERS.some((cmd) => job.lines.some((l) => l.includes(cmd))))
    .map((job) => ({
      file: path.basename(file),
      name: job.name,
      group: concurrencyGroupOf(job.lines),
      cancel: cancelInProgressOf(job.lines),
      queue: queueOf(job.lines),
    }))
}

function testBothPublishersAreFound() {
  const found = [...publisherJobs(CI), ...publisherJobs(RELEASE)]
  const files = found.map((j) => j.file)
  assert.ok(files.includes('ci.yml'), 'the publish-web job must be found in ci.yml')
  assert.ok(files.includes('release.yml'), 'the release job must be found in release.yml')
  console.log(`PASS: both publishers found (${found.map((j) => `${j.file}#${j.name}`).join(', ')})`)
}

function testPublishersShareOneGroup() {
  const found = [...publisherJobs(CI), ...publisherJobs(RELEASE)]
  const groups = [...new Set(found.map((j) => j.group))]

  for (const job of found) {
    assert.ok(
      job.group,
      `${job.file}#${job.name} publishes to the mirror without a concurrency group`,
    )
  }
  assert.strictEqual(
    groups.length,
    1,
    `every job that writes cogNNitive-web must share one concurrency group, found: ${groups.join(', ')}`,
  )
  assert.strictEqual(groups[0], 'publish-cognnitive-web')
  console.log(`PASS: one shared group across ${found.length} publishers — ${groups[0]}`)
}

function testNoPublisherUsesTheOldPerWorkflowGroup() {
  const found = [...publisherJobs(CI), ...publisherJobs(RELEASE)]
  for (const job of found) {
    assert.notStrictEqual(
      job.group,
      'publish-web',
      `${job.file}#${job.name} still uses the old ci-only group`,
    )
    assert.notStrictEqual(
      job.group,
      'release',
      `${job.file}#${job.name} still uses the old release-only group`,
    )
  }
  console.log('PASS: the old per-workflow groups are gone')
}

function testRegenWaitsOnlyForVerify() {
  // `regen` reads `needs.verify.outputs.failure_class`; it also gates on `quality` and
  // `spec-integrity` being green, so all three must be in `needs:`. Narrowing `needs:` to
  // `[verify]` while the `if:` still read the other two is what killed the lane on
  // 2026-12-01 (#1186): an undeclared dependency is undefined, so the condition was always
  // false and `regen` was skipped on every push. The invariant is that `needs:` and `if:`
  // agree, which `regen-lane-wiring.test.js` now asserts for every job.
  const source = fs.readFileSync(CI, 'utf8')
  const regen = source.slice(source.indexOf('\n  regen:'))
  const needsLine = (regen.split('\n').find((l) => /^\s+needs:/.test(l)) || '').trim()
  const declared = needsLine
    .replace(/^needs:\s*\[|\]$/g, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const condition = regen.slice(regen.indexOf('if:'), regen.indexOf('runs-on'))
  const read = new Set([...condition.matchAll(/needs\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]))
  for (const dep of read) {
    assert.ok(
      declared.includes(dep),
      `regen reads needs.${dep} but declares needs: [${declared.join(', ')}]`,
    )
  }
  console.log(`PASS: regen needs and if agree (${declared.join(', ')})`)
}

function testReleaseMatrixSerialisesThroughTheGroupNotMaxParallel() {
  // Two tags in one wave are two pushes to cogNNitive-web, so they must not overlap. The
  // shared `publish-cognnitive-web` group already serialises every publisher. A
  // `max-parallel: 1` on the matrix serialises a second time and hides which mechanism is
  // load-bearing: with the group present, removing it changes nothing but wall time.
  // Measured 2026-12-01: two tags in one wave spent 1.9 min then 2.0 min back to back inside
  // an 8.8 min run, and the second leg waited on the first through `max-parallel: 1`.
  const ci = require('node:fs').readFileSync(CI, 'utf8')
  assert.doesNotMatch(
    ci,
    /max-parallel:\s*1/,
    'the release matrix must serialise through publish-cognnitive-web, not through max-parallel',
  )
  console.log('PASS: the release matrix relies on the shared group for exclusivity')
}

function testNothingInterruptsARunningPublish() {
  const found = [...publisherJobs(CI), ...publisherJobs(RELEASE)]
  for (const job of found) {
    assert.strictEqual(
      job.cancel,
      'false',
      `${job.file}#${job.name} must set cancel-in-progress: false — a cancelled push is a half-written mirror`,
    )
  }
  console.log('PASS: no publisher cancels a running push')
}

function testPublishersQueueInsteadOfEvictingEachOther() {
  // `cancel-in-progress: false` protects a RUNNING publish. It does nothing for a PENDING
  // one: GitHub keeps a single pending entry per group by default (`queue: single`), so each
  // new arrival cancels the job already waiting. A three-tag wave dispatches three legs into
  // one group, and the third evicted the second.
  //
  // Measured 2026-12-01, run 46715902025 (main 8112e350d): release (blueprints-v0.119.1)
  // started 19:37:33 and was cancelled 1s later with ZERO steps run, while skills-v5.3.4 and
  // nn-mcp-v0.76.0 succeeded. The tag existed, its payload never reached cogNNitive-web, and
  // the run was green — versions.json kept V_0-35-0 @ blueprints-v0.119.0 until a manual
  // dispatch repaired it. The two-leg wave before it (46647157275) was fine, which is why
  // nothing noticed: one pending entry is enough for two legs and not for three.
  //
  // `queue: max` lets up to 100 runs wait in the group, so every leg is eventually published
  // in FIFO order and none is dropped.
  const found = [...publisherJobs(CI), ...publisherJobs(RELEASE)]
  for (const job of found) {
    assert.strictEqual(
      job.queue,
      'max',
      `${job.file}#${job.name} must set queue: max, or a later leg evicts a pending one`,
    )
  }
  console.log('PASS: publishers queue instead of evicting each other')
}

function testGroupIsCaseInsensitiveStable() {
  // GitHub treats group names case-insensitively; two spellings would still collide but
  // would read as two groups to a human. Keep one spelling.
  const found = [...publisherJobs(CI), ...publisherJobs(RELEASE)]
  const lowered = new Set(found.map((j) => j.group.toLowerCase()))
  assert.strictEqual(lowered.size, 1, 'the group name must not be spelled two ways')
  console.log('PASS: the group name has one spelling')
}

function runAll() {
  try {
    testBothPublishersAreFound()
    testPublishersShareOneGroup()
    testNoPublisherUsesTheOldPerWorkflowGroup()
    testReleaseMatrixSerialisesThroughTheGroupNotMaxParallel()
    testRegenWaitsOnlyForVerify()
    testNothingInterruptsARunningPublish()
    testPublishersQueueInsteadOfEvictingEachOther()
    testGroupIsCaseInsensitiveStable()
    console.log('\nAll publish-concurrency tests passed!')
  } catch (err) {
    console.error(`\npublish-concurrency tests FAILED: ${err.message}`)
    console.error(err.stack)
    process.exit(1)
  }
}

runAll()
