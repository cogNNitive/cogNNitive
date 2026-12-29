import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { REQUIRED_CHECKS } from './pr-ready.mjs'

/**
 * scripts/pr/pr-ready.mjs - the three merge assertions `nn-dev-development` section 4 states
 * in prose, now checked: not a draft, every required check green on the exact head, and
 * no hand-written file that `main` also changed since the merge base.
 *
 * Every case feeds the four inputs the tool accepts on the command line, so nothing here
 * needs a git repository, a network or a `gh` login: the judgement is what is under test.
 * The exit contract is 0 ready, 1 not ready, 2 nothing could be verified.
 */

const SCRIPT = join(import.meta.dirname, 'pr-ready.mjs')
const HEAD = 'a'.repeat(40)
const STALE = 'b'.repeat(40)

const HAND_WRITTEN = 'iNNfo/specs/bluepriNNts/console/nn-runtime.js'
const GENERATED = ['iNNfo/specs/bluepriNNts/catalog.json', 'package.json']

/** @param {string} name */
const green = (name) => ({ name, status: 'completed', conclusion: 'success', head_sha: HEAD })

const ALL_GREEN = REQUIRED_CHECKS.map(green)

const readyPr = { number: 1088, isDraft: false, headRefOid: HEAD }

/**
 * Runs the CLI against temp fixtures.
 * @param {{
 *   pr?: Record<string, unknown>,
 *   checks?: unknown,
 *   mainPaths?: string[],
 *   prPaths?: string[],
 *   openPrs?: unknown,
 *   extra?: string[],
 *   raw?: { pr?: string, checks?: string, openPrs?: string },
 * }} input
 */
function run({
  pr = readyPr,
  checks = ALL_GREEN,
  mainPaths = [],
  prPaths = [],
  openPrs = null,
  extra = [],
  raw = {},
} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pr-ready-'))
  const files = {
    pr: join(dir, 'pr.json'),
    checks: join(dir, 'checks.json'),
    main: join(dir, 'main-paths.txt'),
    prPaths: join(dir, 'pr-paths.txt'),
  }
  writeFileSync(files.pr, raw.pr ?? JSON.stringify(pr))
  writeFileSync(files.checks, raw.checks ?? JSON.stringify(checks))
  writeFileSync(files.main, mainPaths.join('\n'))
  writeFileSync(files.prPaths, prPaths.join('\n'))
  const args = [
    SCRIPT,
    '--pr-json',
    files.pr,
    '--check-runs-json',
    files.checks,
    '--main-paths',
    files.main,
    '--pr-paths',
    files.prPaths,
  ]
  if (openPrs !== null || raw.openPrs !== undefined) {
    const openPrsFile = join(dir, 'open-prs.json')
    writeFileSync(openPrsFile, raw.openPrs ?? JSON.stringify(openPrs))
    args.push('--open-prs-json', openPrsFile)
  }
  args.push(...extra)
  const res = spawnSync(process.execPath, args, { encoding: 'utf-8' })
  return { code: res.status, out: `${res.stdout}${res.stderr}` }
}

describe('pr-ready: a ready pull request passes all three assertions', () => {
  it('exits 0 and says READY', () => {
    const { code, out } = run({ prPaths: [HAND_WRITTEN], mainPaths: ['docs/other.md'] })
    assert.equal(code, 0)
    assert.match(out, /READY/)
    assert.doesNotMatch(out, /NOT READY/)
    for (const id of ['not-draft', 'checks-on-head', 'disjoint-from-main']) {
      assert.match(out, new RegExp(`\\[PASS\\] \\d/3 ${id}`))
    }
  })

  it('reports each assertion by number so a reader can name the failure', () => {
    const { out } = run()
    assert.match(out, /\[PASS\] 1\/3 not-draft/)
    assert.match(out, /\[PASS\] 2\/3 checks-on-head/)
    assert.match(out, /\[PASS\] 3\/3 disjoint-from-main/)
  })
})

describe('pr-ready: assertion 1 - the pull request is not a draft', () => {
  it('exits 1 and names the assertion and the PR', () => {
    const { code, out } = run({ pr: { ...readyPr, isDraft: true } })
    assert.equal(code, 1)
    assert.match(out, /\[FAIL\] 1\/3 not-draft/)
    assert.match(out, /DRAFT/)
    assert.match(out, /NOT READY/)
  })

  it('treats a missing isDraft as ready rather than guessing a draft', () => {
    const { code } = run({ pr: { number: 1, headRefOid: HEAD } })
    assert.equal(code, 0)
  })
})

describe('pr-ready: assertion 2 - every required check is green on the exact head', () => {
  it('exits 1 when a required check is still running', () => {
    const checks = ALL_GREEN.map((c) =>
      c.name === 'verify' ? { ...c, status: 'in_progress', conclusion: null } : c,
    )
    const { code, out } = run({ checks })
    assert.equal(code, 1)
    assert.match(out, /\[FAIL\] 2\/3 checks-on-head/)
    assert.match(out, /verify: pending/)
  })

  it('exits 1 when a required check failed', () => {
    const checks = ALL_GREEN.map((c) =>
      c.name === 'quality' ? { ...c, conclusion: 'failure' } : c,
    )
    const { code, out } = run({ checks })
    assert.equal(code, 1)
    assert.match(out, /quality: failed/)
  })

  it('exits 1 when a required check is missing entirely', () => {
    const { code, out } = run({ checks: ALL_GREEN.filter((c) => c.name !== 'ui-smoke') })
    assert.equal(code, 1)
    assert.match(out, /ui-smoke: missing/)
  })

  it('does not count a check that ran on a different commit as green on the head', () => {
    const checks = ALL_GREEN.map((c) =>
      c.name === 'spec-integrity' ? { ...c, head_sha: STALE } : c,
    )
    const { code, out } = run({ checks })
    assert.equal(code, 1)
    assert.match(out, /spec-integrity: stale/)
    assert.match(out, new RegExp(STALE.slice(0, 7)))
  })

  it('exits 1 when a non-required check on the head is red', () => {
    const { code, out } = run({
      checks: [
        ...ALL_GREEN,
        { name: 'extra-lint', status: 'completed', conclusion: 'failure', head_sha: HEAD },
      ],
    })
    assert.equal(code, 1)
    assert.match(out, /extra-lint: failed/)
  })

  it('accepts skipped and neutral as not-red', () => {
    const checks = ALL_GREEN.map((c) => (c.name === 'site' ? { ...c, conclusion: 'skipped' } : c))
    assert.equal(run({ checks }).code, 0)
  })
})

describe('pr-ready: assertion 3 - main changed no hand-written file this PR also changes', () => {
  it('exits 1 and names the shared hand-written file', () => {
    const { code, out } = run({ prPaths: [HAND_WRITTEN], mainPaths: [HAND_WRITTEN] })
    assert.equal(code, 1)
    assert.match(out, /\[FAIL\] 3\/3 disjoint-from-main/)
    assert.match(out, /nn-runtime\.js/)
  })

  it('allows a generated file both sides touched, and says so', () => {
    const { code, out } = run({ prPaths: GENERATED, mainPaths: GENERATED })
    assert.equal(code, 0)
    assert.match(out, /\[PASS\] 3\/3 disjoint-from-main/)
    assert.match(out, /MECHANICAL/)
    assert.match(out, /catalog\.json/)
  })

  it('still blocks when a generated and a hand-written overlap arrive together', () => {
    const { code, out } = run({
      prPaths: [...GENERATED, HAND_WRITTEN],
      mainPaths: [...GENERATED, HAND_WRITTEN],
    })
    assert.equal(code, 1)
    assert.match(out, /nn-runtime\.js/)
    assert.match(out, /MECHANICAL/)
  })

  it('ignores a Windows separator on either side', () => {
    const win = 'iNNfo\\specs\\bluepriNNts\\console\\nn-runtime.js'
    assert.equal(run({ prPaths: [win], mainPaths: [HAND_WRITTEN] }).code, 1)
  })
})

describe('pr-ready: every failure is reported, not just the first', () => {
  it('exits 1 and lists all three assertion ids', () => {
    const checks = ALL_GREEN.map((c) => ({ ...c, status: 'in_progress', conclusion: null }))
    const { code, out } = run({
      pr: { ...readyPr, isDraft: true },
      checks,
      prPaths: [HAND_WRITTEN],
      mainPaths: [HAND_WRITTEN],
    })
    assert.equal(code, 1)
    assert.match(out, /not-draft, checks-on-head, disjoint-from-main/)
  })
})

describe('pr-ready: input traps that used to read as a verdict', () => {
  it('reads JSON that carries a UTF-8 BOM instead of dying on Unexpected token', () => {
    const { code, out } = run({
      raw: { pr: `\uFEFF${JSON.stringify(readyPr)}` },
    })
    assert.equal(code, 0)
    assert.doesNotMatch(out, /Unexpected token/)
  })

  it('exits 2 - not 1 - when the pull request cannot be read at all', () => {
    const { code } = run({ raw: { pr: '{ not json' } })
    assert.equal(code, 2)
  })

  it('exits 2 when the pull request carries no head SHA, because "exact head" is then unprovable', () => {
    const { code, out } = run({ pr: { number: 7, isDraft: false } })
    assert.equal(code, 2)
    assert.match(out, /headRefOid/)
  })

  it('prints usage on --help and exits 0', () => {
    const res = spawnSync(process.execPath, [SCRIPT, '--help'], { encoding: 'utf-8' })
    assert.equal(res.status, 0)
    assert.match(res.stdout, /not-draft/)
  })
})

describe('pr-ready: --json is the same verdict for a machine', () => {
  it('emits ready, head and the three assertion ids', () => {
    const { code, out } = run({
      prPaths: [HAND_WRITTEN],
      mainPaths: [HAND_WRITTEN],
      extra: ['--json'],
    })
    assert.equal(code, 1)
    const report = JSON.parse(out)
    assert.equal(report.ready, false)
    assert.equal(report.head, HEAD)
    assert.deepEqual(
      report.assertions.map((a) => a.id),
      ['not-draft', 'checks-on-head', 'disjoint-from-main'],
    )
    assert.deepEqual(report.assertions[2].blocking, [HAND_WRITTEN])
  })
})

describe('pr-ready: assertion 4 - chore/regen waits for open feature PRs touching gated artifacts', () => {
  const regenPr = { number: 1444, isDraft: false, headRefOid: HEAD, headRefName: 'chore/regen' }

  it('exits 1 when an open feature PR touches a gated artifact', () => {
    const { code, out } = run({
      pr: regenPr,
      openPrs: [
        { number: 1444, headRefName: 'chore/regen', files: [{ path: 'package.json' }] },
        {
          number: 1440,
          headRefName: 'session/testlab-workspace-id',
          files: [
            { path: 'scripts/export-console.mjs' },
            { path: 'iNNfo/specs/bluepriNNts/console/nn-console.bundle.js' },
          ],
        },
      ],
    })
    assert.equal(code, 1)
    assert.match(out, /\[FAIL\] 4\/4 wave-clear/)
    assert.match(out, /#1440/)
    assert.match(out, /nn-console\.bundle\.js/)
    assert.match(out, /NOT READY/)
  })

  it('exits 0 when open feature PRs touch only unshared hand-written files', () => {
    const { code, out } = run({
      pr: regenPr,
      openPrs: [
        { number: 1444, headRefName: 'chore/regen', files: [{ path: 'package.json' }] },
        {
          number: 1453,
          headRefName: 'docs/document-nature-block',
          files: [{ path: 'docs/documentation/content/concepts/nature.md' }],
        },
      ],
    })
    assert.equal(code, 0)
    assert.match(out, /\[PASS\] 4\/4 wave-clear/)
    assert.match(out, /READY/)
  })

  it('exits 0 when no other PR is open', () => {
    const { code, out } = run({
      pr: regenPr,
      openPrs: [{ number: 1444, headRefName: 'chore/regen', files: [{ path: 'package.json' }] }],
      extra: ['--json'],
    })
    assert.equal(code, 0)
    const report = JSON.parse(out)
    assert.equal(report.ready, true)
    assert.deepEqual(
      report.assertions.map((a) => a.id),
      ['not-draft', 'checks-on-head', 'disjoint-from-main', 'wave-clear'],
    )
  })

  it('exits 2 when open PRs JSON is unreadable for chore/regen', () => {
    const { code } = run({
      pr: regenPr,
      raw: { openPrs: '{ broken json' },
    })
    assert.equal(code, 2)
  })
})
