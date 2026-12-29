#!/usr/bin/env node
'use strict'

/**
 * scripts/pr/pr-ready.mjs
 *
 * "Is this pull request ready to merge?" answered by three assertions instead of by a
 * reader re-checking three things in prose at the moment of the merge.
 *
 * `nn-dev-development` 4 stated them, and every one of them was paid for by a real
 * mistake:
 *
 *   1. not-draft          A draft merged by a `gh pr merge` that never asked.
 *   2. checks-on-head     `gh pr checks` reports the branch, not the commit; a green
 *                         head four commits behind a red push is not green. The rollup
 *                         in `gh pr view --json statusCheckRollup` carries no head SHA at
 *                         all, so "on the exact head" cannot be proved from it: this
 *                         reads `/commits/<sha>/check-runs`, which is keyed by the SHA by
 *                         construction.
 *   3. disjoint-from-main The files `main` changed since the merge base, against the
 *                         files this pull request changes. A branch that rewrote a file
 *                         `main` also rewrote is a conflict deferred to merge time.
 *   4. wave-clear         (`chore/regen` only) No other open feature pull request touches
 *                         a gated/generated artifact (`sharedArtifactLabel(path) !== null`).
 *                         Landing `chore/regen` mid-wave ships partial work and forces
 *                         every open PR carrying a generated artifact to rebase twice
 *                         (#1445).
 *
 * Overlap is partitioned with `lib/shared-artifacts.js`, the same authority
 * `pr-overlap` and `pr-board` use: a **hand-written** file both sides touched blocks, a
 * **generated** one (`catalog.json`, `*.bundle.js`, the console export, the lock) is
 * MECHANICAL and allowed, because section 3 says a generated artifact is regenerated
 * after the merge and never negotiated. A strict "nothing may overlap" would fail every
 * pull request in this repository, which is how a gate stops being read.
 *
 *   node scripts/pr/pr-ready.mjs --pr <number> [--base origin/main] [--required a,b,c] [--json]
 *
 * Hermetic inputs, which are what the tests use and what a harness with no network
 * needs: `--pr-json`, `--check-runs-json`, `--main-paths`, `--pr-paths`, `--open-prs-json`.
 *
 * Exit codes: 0 ready, 1 not ready (an assertion failed), 2 nothing could be verified -
 * the same contract `pr-overlap` uses, because "could not check" is not "clean".
 *
 * PowerShell `>` writes UTF-16 and `Out-File -Encoding utf8` writes a BOM, so every JSON
 * input is read BOM-tolerantly here instead of dying on `Unexpected token` (section 1a).
 */

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { sharedArtifactLabel, toPosix } = require('../lib/shared-artifacts.js')

/** The five checks repo ruleset 27391067 requires on `main` (section 4). */
export const REQUIRED_CHECKS = ['verify', 'quality', 'site', 'spec-integrity', 'ui-smoke']

/** Conclusions that do not mean "this check is red". */
const PASSING = new Set(['success', 'skipped', 'neutral'])

/**
 * Parses JSON that may carry a UTF-8 BOM. `pr-overlap` answers a BOM-prefixed file with
 * `Unexpected token`, and the recommended PowerShell redirect produces exactly that.
 *
 * @param {string} raw
 */
export function parseJson(raw) {
  return JSON.parse(raw.replace(/^\uFEFF/, ''))
}

/**
 * Assertion 1: the pull request is not a draft.
 *
 * @param {{ number: number, isDraft?: boolean }} pr
 */
export function assertNotDraft(pr) {
  const ok = pr.isDraft !== true
  return {
    id: 'not-draft',
    name: 'the pull request is not a draft',
    ok,
    detail: ok
      ? '#' + pr.number + ' is READY'
      : '#' + pr.number + ' is a DRAFT - mark it ready first (gh pr ready ' + pr.number + ')',
  }
}

/**
 * Assertion 2: every required check is green on the pull request's current head.
 *
 * A run carrying a `head_sha` other than the head is reported as stale and does not
 * count. Runs fetched from `/commits/<sha>/check-runs` always match; the guard exists so
 * a hand-fed rollup cannot quietly stand in for proof.
 *
 * @param {{ headRefOid: string, checkRuns?: Array<Record<string, any>>, required?: string[] }} input
 */
export function assertChecksOnHead({ headRefOid, checkRuns, required = REQUIRED_CHECKS }) {
  const runs = Array.isArray(checkRuns) ? checkRuns : []
  const problems = []
  const onHead = new Map()

  for (const run of runs) {
    const name = String((run && run.name) || '(unnamed)')
    if (run && run.head_sha && headRefOid && run.head_sha !== headRefOid) {
      problems.push({ name, reason: 'stale: ran on ' + String(run.head_sha).slice(0, 7) })
      continue
    }
    onHead.set(name, run)
  }

  for (const name of required) {
    const run = onHead.get(name)
    if (!run) {
      problems.push({ name, reason: 'missing: the required check reported nothing' })
      continue
    }
    const status = String(run.status || '').toLowerCase()
    const conclusion = String(run.conclusion || '').toLowerCase()
    if (status !== 'completed') {
      problems.push({ name, reason: 'pending: status is ' + (status || 'unknown') })
    } else if (!PASSING.has(conclusion)) {
      problems.push({ name, reason: 'failed: conclusion is ' + (conclusion || 'none') })
    }
  }

  for (const [name, run] of onHead) {
    if (required.includes(name)) continue
    const conclusion = String((run && run.conclusion) || '').toLowerCase()
    const status = String((run && run.status) || '').toLowerCase()
    if (status === 'completed' && conclusion && !PASSING.has(conclusion)) {
      problems.push({ name, reason: 'failed: conclusion is ' + conclusion })
    }
  }

  const ok = problems.length === 0
  return {
    id: 'checks-on-head',
    name: 'every required check is green on the exact head',
    ok,
    detail: ok
      ? String(required.length) +
        '/' +
        String(required.length) +
        ' required checks green on ' +
        String(headRefOid).slice(0, 7)
      : String(problems.length) +
        ' problem(s) on ' +
        String(headRefOid).slice(0, 7) +
        ': ' +
        problems.map((p) => p.name + ' (' + p.reason + ')').join(', '),
    problems,
  }
}

/**
 * Assertion 3: hand-written files `main` changed since the merge base are disjoint from
 * the files this pull request changes.
 *
 * @param {{ mainPaths?: string[], prPaths?: string[] }} input
 */
export function assertDisjoint({ mainPaths, prPaths }) {
  const mine = new Set((prPaths || []).map(toPosix))
  const shared = [...new Set((mainPaths || []).map(toPosix))]
    .filter((path) => mine.has(path))
    .sort()

  const blocking = shared.filter((path) => sharedArtifactLabel(path) === null)
  const mechanical = shared
    .filter((path) => sharedArtifactLabel(path) !== null)
    .map((path) => ({ path, label: sharedArtifactLabel(path) }))

  const changed = (prPaths || []).length
  const ok = blocking.length === 0
  return {
    id: 'disjoint-from-main',
    name: 'main changed no hand-written file this pull request also changes',
    ok,
    detail: ok
      ? String(changed) +
        ' changed path(s), 0 hand-written shared with main' +
        (mechanical.length > 0
          ? ', ' + String(mechanical.length) + ' generated (regen after merge)'
          : '')
      : String(blocking.length) + ' hand-written file(s) changed by both: ' + blocking.join(', '),
    blocking,
    mechanical,
  }
}

/** The branch name of the CI write-back lane (`nn-dev-orchestrator` §4.3). */
export const REGEN_BRANCH = 'chore/regen'

/**
 * Assertion 4 (`chore/regen` only): no other open feature PR touches a gated/generated
 * artifact while landing the write-back lane. Merging `chore/regen` mid-wave moves
 * versions and derived artifacts under every open PR in the wave (#1445).
 *
 * @param {{
 *   pr: { number: number, headRefName?: string },
 *   openPrs?: Array<{
 *     number: number,
 *     headRefName?: string,
 *     isDraft?: boolean,
 *     files?: Array<{ path: string } | string>,
 *   }>,
 * }} input
 */
export function assertWaveClear({ pr, openPrs }) {
  const prs = Array.isArray(openPrs) ? openPrs : []
  /** @type {Array<{ number: number, headRefName: string, isDraft: boolean, artifacts: string[] }>} */
  const blockers = []

  for (const other of prs) {
    if (!other || other.number === pr.number || other.headRefName === REGEN_BRANCH) continue
    const paths = (Array.isArray(other.files) ? other.files : []).map((entry) =>
      toPosix(typeof entry === 'string' ? entry : entry.path),
    )
    const artifacts = [...new Set(paths.filter((p) => sharedArtifactLabel(p) !== null))].sort()
    if (artifacts.length > 0) {
      blockers.push({
        number: other.number,
        headRefName: String(other.headRefName || ''),
        isDraft: other.isDraft === true,
        artifacts,
      })
    }
  }

  blockers.sort((a, b) => a.number - b.number)
  const ok = blockers.length === 0
  return {
    id: 'wave-clear',
    name: 'no open feature pull request touches a gated artifact while landing chore/regen',
    ok,
    detail: ok
      ? 'no open feature pull request touches a gated artifact'
      : String(blockers.length) +
        ' open feature PR(s) touch gated artifacts (finish the wave before merging chore/regen): ' +
        blockers.map((b) => '#' + b.number + ' (' + b.artifacts.join(', ') + ')').join('; '),
    blockers,
  }
}

/**
 * Runs the readiness assertions and reports whether the pull request is ready.
 *
 * @param {{
 *   pr: { number: number, isDraft?: boolean, headRefOid?: string, headRefName?: string },
 *   checkRuns?: Array<Record<string, any>>,
 *   mainPaths?: string[],
 *   prPaths?: string[],
 *   openPrs?: Array<{
 *     number: number,
 *     headRefName?: string,
 *     isDraft?: boolean,
 *     files?: Array<{ path: string } | string>,
 *   }>,
 *   required?: string[],
 * }} input
 */
export function evaluate({
  pr,
  checkRuns,
  mainPaths,
  prPaths,
  openPrs,
  required = REQUIRED_CHECKS,
}) {
  /** @type {Array<Record<string, any>>} */
  const assertions = [
    assertNotDraft(pr),
    assertChecksOnHead({ headRefOid: pr.headRefOid || '', checkRuns, required }),
    assertDisjoint({ mainPaths, prPaths }),
  ]
  if (pr.headRefName === REGEN_BRANCH) {
    assertions.push(assertWaveClear({ pr, openPrs }))
  }
  return {
    number: pr.number,
    head: pr.headRefOid || '',
    ready: assertions.every((assertion) => assertion.ok),
    assertions,
  }
}

const usage = [
  'usage: node scripts/pr/pr-ready.mjs --pr <number> [--base origin/main] [--required a,b,c] [--json]',
  '',
  '  Merge assertions from nn-dev-development section 4, checked instead of restated:',
  '    1. not-draft           the pull request is not a draft',
  '    2. checks-on-head      every required check is green on the current head SHA',
  '    3. disjoint-from-main  main changed no hand-written file this pull request also changes',
  '    4. wave-clear          (chore/regen only) no open feature PR touches a gated artifact',
  '',
  '  Generated files both sides touched are MECHANICAL and allowed (regen after the merge).',
  '  Exit 0 ready.  Exit 1 not ready.  Exit 2 nothing could be verified.',
].join('\n')

/** @param {string[]} argv */
function parseArgs(argv) {
  const flags = {
    pr: null,
    base: 'origin/main',
    required: REQUIRED_CHECKS,
    json: false,
    help: false,
    prJson: null,
    checkRunsJson: null,
    mainPaths: null,
    prPaths: null,
    openPrsJson: null,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--json') flags.json = true
    else if (arg === '--help' || arg === '-h') flags.help = true
    else if (arg === '--pr') flags.pr = argv[++i]
    else if (arg === '--base') flags.base = argv[++i]
    else if (arg === '--required')
      flags.required = argv[++i]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    else if (arg === '--pr-json') flags.prJson = argv[++i]
    else if (arg === '--check-runs-json') flags.checkRunsJson = argv[++i]
    else if (arg === '--main-paths') flags.mainPaths = argv[++i]
    else if (arg === '--pr-paths') flags.prPaths = argv[++i]
    else if (arg === '--open-prs-json') flags.openPrsJson = argv[++i]
    else throw new Error('unknown argument: ' + arg)
  }
  return flags
}

/** @param {string[]} args */
function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

/** @param {string} file */
const readPaths = (file) =>
  readFileSync(file, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

function main() {
  const flags = parseArgs(process.argv.slice(2))
  if (flags.help) {
    console.log(usage)
    return 0
  }

  let pr
  try {
    pr = flags.prJson
      ? parseJson(readFileSync(flags.prJson, 'utf8'))
      : JSON.parse(
          execFileSync(
            'gh',
            [
              'pr',
              'view',
              String(flags.pr || ''),
              '--json',
              'number,isDraft,headRefOid,headRefName',
            ],
            { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
          ),
        )
  } catch (err) {
    console.error(
      'pr-ready: cannot read the pull request, so nothing was verified (' + err.message + ')',
    )
    return 2
  }

  const headRefOid = String(pr.headRefOid || '')
  if (!headRefOid) {
    console.error(
      'pr-ready: the pull request carries no headRefOid, so "on the exact head" cannot be proved',
    )
    return 2
  }

  let checkRuns
  try {
    checkRuns = flags.checkRunsJson
      ? parseJson(readFileSync(flags.checkRunsJson, 'utf8'))
      : JSON.parse(
          execFileSync(
            'gh',
            [
              'api',
              'repos/{owner}/{repo}/commits/' + headRefOid + '/check-runs',
              '--jq',
              '.check_runs',
            ],
            { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
          ),
        )
  } catch (err) {
    console.error(
      'pr-ready: cannot read the check runs for ' +
        headRefOid.slice(0, 7) +
        ', so nothing was verified (' +
        err.message +
        ')',
    )
    return 2
  }

  let mainPaths
  let prPaths
  try {
    if (flags.mainPaths && flags.prPaths) {
      mainPaths = readPaths(flags.mainPaths)
      prPaths = readPaths(flags.prPaths)
    } else {
      // The head may live only on the remote. Fetching it is read-only for the tree.
      try {
        git(['rev-parse', '--verify', headRefOid + '^{commit}'])
      } catch {
        if (!pr.headRefName)
          throw new Error('the head commit is not local and the pull request names no branch')
        git(['fetch', 'origin', pr.headRefName + ':refs/pr-ready/' + pr.headRefName, '--quiet'])
      }
      const mergeBase = git(['merge-base', flags.base, headRefOid])
      mainPaths = git(['diff', '--name-only', '--diff-filter=d', mergeBase + '..' + flags.base])
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
      prPaths = git(['diff', '--name-only', '--diff-filter=d', mergeBase + '..' + headRefOid])
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
    }
  } catch (err) {
    console.error(
      'pr-ready: cannot compare this pull request with ' +
        flags.base +
        ', so nothing was verified (' +
        err.message +
        ').\n' +
        'fix: confirm the head is reachable (git fetch origin) and the merge base exists',
    )
    return 2
  }

  let openPrs
  if (pr.headRefName === REGEN_BRANCH) {
    try {
      openPrs = flags.openPrsJson
        ? parseJson(readFileSync(flags.openPrsJson, 'utf8'))
        : JSON.parse(
            execFileSync(
              'gh',
              [
                'pr',
                'list',
                '--state',
                'open',
                '--limit',
                '200',
                '--json',
                'number,headRefName,isDraft,files',
              ],
              { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
            ),
          )
    } catch (err) {
      console.error(
        'pr-ready: cannot read open pull requests to verify wave-clear for ' +
          REGEN_BRANCH +
          ', so nothing was verified (' +
          err.message +
          ')',
      )
      return 2
    }
  }

  const report = evaluate({
    pr,
    checkRuns,
    mainPaths,
    prPaths,
    openPrs,
    required: flags.required,
  })

  if (flags.json) {
    console.log(JSON.stringify({ ...report, base: flags.base }, null, 2))
    return report.ready ? 0 : 1
  }

  const total = report.assertions.length
  console.log(
    'pr-ready: #' + report.number + ' (head ' + report.head.slice(0, 7) + ') vs ' + flags.base,
  )
  report.assertions.forEach((assertion, i) => {
    const label = assertion.ok ? 'PASS' : 'FAIL'
    console.log(
      '  [' +
        label +
        '] ' +
        (i + 1) +
        '/' +
        total +
        ' ' +
        assertion.id.padEnd(18) +
        ' - ' +
        assertion.detail,
    )
    for (const problem of assertion.problems || [])
      console.log('         ' + problem.name + ': ' + problem.reason)
    for (const entry of assertion.mechanical || [])
      console.log('         MECHANICAL ' + entry.path + ' (' + entry.label + ')')
    for (const blocker of assertion.blockers || [])
      console.log(
        '         BLOCKING #' +
          blocker.number +
          (blocker.isDraft ? ' (draft)' : '') +
          ' ' +
          blocker.artifacts.join(', '),
      )
  })
  const failed = report.assertions.filter((assertion) => !assertion.ok)
  if (report.ready) {
    console.log(
      total === 3
        ? 'READY - all three assertions passed.'
        : 'READY - all ' + total + ' assertions passed.',
    )
    return 0
  }
  console.log(
    'NOT READY - ' +
      failed.length +
      ' of ' +
      total +
      ' assertion(s) failed: ' +
      failed.map((a) => a.id).join(', '),
  )
  return 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main()
}
