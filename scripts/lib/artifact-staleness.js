'use strict'

/**
 * scripts/lib/artifact-staleness.js
 *
 * The machine marker an artifact freshness guard prints when its committed copy does
 * not reproduce from its source.
 *
 * Why a marker and not a step id. A stale generated artifact can surface two ways in
 * `verify`: as the `regen-gate` step (the pass runs the guard and fails) or as a test
 * that asserts the live repository reproduces (measured 2026-12-01 on b3ec197ea:
 * `scripts/build/build-preflight-primitives.test.mjs` reported
 * `build-preflight-primitives: DRIFT - skills/nn-update/scripts/lib/nn-core.generated.cjs
 * is stale`). A test step is `other`, so the repair lane refused it and `main` stayed red
 * until a human fixed it forward. The step id cannot tell those apart from a genuine test
 * failure; the guard's own verdict can.
 *
 * So the guard prints `verify:artifact-stale=<path>` next to its human-readable report.
 * `scripts/lib/verify-failure-class.js` reads it from the failing step's log and maps the
 * run to `must-commit-artifact-stale`. A test that fails for any other reason never emits
 * the marker, which is what keeps the lane from "repairing" a broken test (the trap #1111
 * closed for `other`).
 */

/** Printed to the step log so the verdict survives the test that embedded it. */
const ARTIFACT_STALE_SENTINEL = 'verify:artifact-stale='

/**
 * The marker line for one stale artifact.
 * @param {string} relPath - repository-relative path of the artifact that did not reproduce.
 * @returns {string}
 */
function artifactStaleLine(relPath) {
  return `${ARTIFACT_STALE_SENTINEL}${relPath}`
}

/**
 * True when `text` carries the marker, i.e. some freshness guard reported an artifact that
 * does not reproduce. Never true for an ordinary assertion failure.
 * @param {unknown} text
 * @returns {boolean}
 */
function hasArtifactStaleMarker(text) {
  return typeof text === 'string' && text.includes(ARTIFACT_STALE_SENTINEL)
}

module.exports = {
  ARTIFACT_STALE_SENTINEL,
  artifactStaleLine,
  hasArtifactStaleMarker,
}
