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
 */

const path = require('node:path')

/** The step id in scripts/verify.js whose failure this class describes. */
const DRIFT_STEP_ID = 'regen-gate'

/** Printed to stdout so a log search finds the verdict without a log file. */
const SENTINEL = 'verify:failure-class='

/** The file the CI job reads; lives beside the per-step logs `verify` already writes. */
const CLASS_FILE = 'failure-class.txt'

const FAILURE_CLASS =
  /** @type {{ none: 'none', drift: 'derived-artifact-drift', other: 'other' }} */ ({
    none: 'none',
    drift: 'derived-artifact-drift',
    other: 'other',
  })

/**
 * Classifies a finished run from the steps that failed.
 *
 * @param {Array<{ id?: string }>} failed - the `failed` array `runSteps` returns.
 * @returns {'none' | 'derived-artifact-drift' | 'other'}
 */
function classifyVerifyFailures(failed) {
  const steps = Array.isArray(failed) ? failed : []
  if (steps.length === 0) return FAILURE_CLASS.none
  const driftOnly = steps.length === 1 && steps.every((step) => step && step.id === DRIFT_STEP_ID)
  return driftOnly ? FAILURE_CLASS.drift : FAILURE_CLASS.other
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
  writeFailureClass,
}
