'use strict'

/**
 * scripts/lib/verify-failure-class.js
 *
 * Why a failed `verify` run failed, in one machine-readable word.
 *
 * The CI contract this exists for: a green `pull_request` run is never re-evaluated when
 * `main` moves (ruleset 27391067 has `strict_required_status_checks_policy: false`), so a
 * merge composes changes no run ever saw. On 2026-11-29 that produced five red `main`
 * pushes from derived-artifact drift alone — each one a merge whose parents were green.
 *
 * The `regen` job is the only thing that can repair that drift, and it declared
 * `needs: [verify, quality, spec-integrity]`: a red `verify` skipped it, so the one job
 * that could have fixed the tree never ran and two fix-forwards (#1070, #1071) were done
 * by hand. The repair is to let `regen` run for exactly this failure mode and no other,
 * which needs `verify` to say which mode it failed in. Hence this module: a class, a
 * sentinel line, and a file the workflow reads.
 *
 * `derived-artifact-drift` is deliberately narrow. It means "every step passed except the
 * one derived-artifact gate", never "verify failed somewhere". A test, lint or guard
 * failure is `other`, and `regen` must stay skipped for it.
 *
 * `must-commit-artifact-stale` exists because a committed generated artifact that a test
 * reads does not reproduce, and that failure arrives as a TEST step, which used to land in
 * `other` and leave `main` red (measured 2026-12-01 on b3ec197ea: a green `chore/regen`
 * write-back merged with a green feature PR, and the merge failed
 * `scripts/build/build-preflight-primitives.test.mjs` with
 * `build-preflight-primitives: DRIFT - skills/nn-update/scripts/lib/nn-core.generated.cjs
 * is stale`). The guard prints a marker (`scripts/lib/artifact-staleness.js`) that this
 * classifier reads from the failing step's log, so a genuine broken test — which never
 * prints it — still classifies `other` and keeps the lane skipped.
 */

const fs = require('node:fs')
const path = require('node:path')
const { hasArtifactStaleMarker } = require('./artifact-staleness.js')

/** The step id in scripts/verify.js whose failure this class describes. */
const DRIFT_STEP_ID = 'regen-gate'

/** Printed to stdout so a log search finds the verdict without a log file. */
const SENTINEL = 'verify:failure-class='

/** The file the CI job reads; lives beside the per-step logs `verify` already writes. */
const CLASS_FILE = 'failure-class.txt'

const FAILURE_CLASS =
  /** @type {{ none: 'none', drift: 'derived-artifact-drift', mustCommitStale: 'must-commit-artifact-stale', other: 'other' }} */ ({
    none: 'none',
    drift: 'derived-artifact-drift',
    mustCommitStale: 'must-commit-artifact-stale',
    other: 'other',
  })

/**
 * True when the failing step's log carries the artifact-staleness marker.
 *
 * @param {{ logPath?: string | null } | undefined} step
 * @returns {boolean}
 */
function stepReportsStaleArtifact(step) {
  if (!step || typeof step.logPath !== 'string' || step.logPath === '') return false
  try {
    return hasArtifactStaleMarker(fs.readFileSync(step.logPath, 'utf8'))
  } catch {
    return false
  }
}

/**
 * Classifies a finished run from the steps that failed.
 *
 * The order is load-bearing. A single `regen-gate` failure stays `derived-artifact-drift`
 * even when the pass it ran happened to print the marker: the gate already repairs that
 * case and the class is what its own wiring tests read. The marker only decides a run whose
 * failures are all artifact-staleness verdicts, so one broken test alongside a stale
 * artifact is still `other` and the lane stays skipped.
 *
 * @param {Array<{ id?: string, logPath?: string | null }>} failed - the `failed` array `runSteps` returns.
 * @returns {'none' | 'derived-artifact-drift' | 'must-commit-artifact-stale' | 'other'}
 */
function classifyVerifyFailures(failed) {
  const steps = Array.isArray(failed) ? failed : []
  if (steps.length === 0) return FAILURE_CLASS.none
  if (steps.length === 1 && steps.every((step) => step && step.id === DRIFT_STEP_ID)) {
    return FAILURE_CLASS.drift
  }
  if (steps.every(stepReportsStaleArtifact)) return FAILURE_CLASS.mustCommitStale
  return FAILURE_CLASS.other
}

/**
 * The stdout line carrying the class.
 * @param {string} className
 * @returns {string}
 */
function failureClassLine(className) {
  return `${SENTINEL}${className}`
}

/**
 * What to do about a drift-only failure, in the words the maintainer needs.
 * @returns {string}
 */
function driftSummary() {
  return [
    'verify: the ONLY failing step is the derived-artifact gate, so this is drift and not a broken test.',
    'verify: fix: the `regen` lane repairs it on `main` (merge the chore/regen pull request), or run',
    'verify:      `npm run regen` and commit the files it rewrote.',
  ].join('\n')
}

/**
 * What to do about a committed artifact that does not reproduce, in the words the
 * maintainer needs. The lane regenerates it and proves the tree reproduces before it
 * proposes the write-back, so a human only has to merge that pull request.
 * @returns {string}
 */
function staleArtifactSummary() {
  return [
    'verify: the ONLY failing steps report a committed generated artifact that does not reproduce',
    'verify: from its source, so this is a stale must-commit artifact and not a broken test.',
    'verify: fix: the `regen` lane regenerates it and re-proves the tree (merge the chore/regen',
    'verify:      pull request), or run `npm run regen` and commit the files it rewrote.',
  ].join('\n')
}

/**
 * Writes the class next to the step logs, so the workflow can read it without scraping.
 * A stale file from an earlier run is overwritten on every run, including a passing one.
 *
 * @param {{ logDir: string, className: string }} options
 * @returns {string | null} the file path, or null when it could not be written.
 */
function writeFailureClass({ logDir, className }) {
  if (typeof logDir !== 'string' || logDir === '') return null
  const file = path.join(logDir, CLASS_FILE)
  try {
    const fs = require('node:fs')
    fs.mkdirSync(logDir, { recursive: true })
    fs.writeFileSync(file, `${className}\n`, 'utf8')
    return file
  } catch {
    return null
  }
}

module.exports = {
  DRIFT_STEP_ID,
  SENTINEL,
  CLASS_FILE,
  FAILURE_CLASS,
  classifyVerifyFailures,
  failureClassLine,
  driftSummary,
  staleArtifactSummary,
  writeFailureClass,
}
