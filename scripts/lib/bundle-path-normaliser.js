'use strict'

/**
 * scripts/lib/bundle-path-normaliser.js
 *
 * esbuild prints the source location of every bundled module into a `// path/to/module.js`
 * comment above it. Those paths are resolved relative to `absWorkingDir`, so the same source
 * renders different bytes depending on where the checkout lives. That made every committed
 * bundle look stale to the `--check` freshness guards on Windows (issue #1455): CI builds under
 * `/home/runner/work/...`, authors build under `C:\Users\...`, and a worktree whose `node_modules`
 * is a junction into another checkout produces `../../<user>/.../<repo>/node_modules/...`.
 *
 * Rewriting those comments so they carry only the marker directory (`node_modules/...`,
 * `iNNfo/...`) keeps the guard honest: it still compares real bytes and still catches a
 * genuinely stale artifact, but a different checkout directory no longer counts as drift.
 *
 * The assumption this replaces was that the relative prefix holds exactly one directory
 * (`../<dir>/node_modules/`). A junction into a nested checkout breaks it, so the old patterns
 * silently left roughly half the comments untouched.
 */

/** Directory names whose leading checkout path is scrubbed. @type {readonly string[]} */
const MARKERS = ['node_modules', 'iNNfo']

// One directory segment: no separator, no quote, no whitespace.
const SEGMENT = '[^/"\\s]+'

/** `../` (one or more), then any number of directory segments, then a marker directory. */
const RELATIVE_PREFIX = new RegExp(
  '^(?:\\.\\.[\\\\/])+(?:' + SEGMENT + '[\\\\/])*(' + MARKERS.join('|') + ')[\\\\/]',
)

/** A POSIX absolute path or a Windows drive path whose last marker directory is scrubbed. */
const ABSOLUTE_PREFIX = new RegExp(
  '^(?:[A-Za-z]:)?[\\\\/](?:' + SEGMENT + '[\\\\/])*?(' + MARKERS.join('|') + ')[\\\\/]',
)

/**
 * Whether a module-comment path still carries checkout-specific information.
 *
 * @param {string} modulePath a `// <path>` comment payload
 * @returns {boolean} true when the path is relative-with-parents or absolute
 */
function isCheckoutDependent(modulePath) {
  return (
    /^\.\.[\\/]/.test(modulePath) || /^[A-Za-z]:[\\/]/.test(modulePath) || /^[\\/]/.test(modulePath)
  )
}

/**
 * Rewrite one module-comment path so it no longer depends on the checkout location.
 *
 * `../../Users/lucas/Documents/GitHub/cogNNitive/node_modules/yaml/dist/x.js` becomes
 * `node_modules/yaml/dist/x.js`; a Windows drive path collapses the same way. Paths that are
 * already checkout-independent (a bare `node_modules/...`, or a repo-relative source path) are
 * returned unchanged.
 *
 * @param {string} modulePath a `// <path>` comment payload
 * @returns {string} the checkout-independent form
 */
function normaliseModulePath(modulePath) {
  const slashed = modulePath.replace(/\\/g, '/')
  if (!isCheckoutDependent(slashed)) return slashed
  const relative = RELATIVE_PREFIX.exec(slashed)
  if (relative) return slashed.slice(relative[0].length - relative[1].length - 1)
  const absolute = ABSOLUTE_PREFIX.exec(slashed)
  if (absolute) return slashed.slice(absolute[0].length - absolute[1].length - 1)
  return slashed
}

/**
 * Matches the checkout prefix esbuild leaves in code, not only comments. It prints the module
 * path twice: as a `// <path>` comment, and as the key of the `__commonJS({...})` wrapper that
 * every CommonJS dependency is trampolined through. Both must be scrubbed, since the committed
 * bundles contain the scrubbed form of both (they were produced before the checkout path grew
 * a nested junction).
 *
 * The pattern requires a marker directory and a trailing `/` so it cannot touch unrelated
 * relative imports, and it is anchored on a quote so only emitted path strings match.
 */
const CODE_PREFIX = new RegExp(
  '(?<=["\'])(?:\\.\\./)+(?:' + SEGMENT + '/)*(' + MARKERS.join('|') + ')/',
  'g',
)

/**
 * Normalise every checkout-dependent path in a rendered bundle: the `// <path>` module
 * comments and the `__commonJS` string keys that repeat them.
 *
 * @param {string} code rendered bundle text
 * @returns {string} the same text with only checkout-independent paths
 */
function normaliseBundlePaths(code) {
  const withComments = code.replace(
    /^\/\/ (.+)$/gm,
    (_line, modulePath) => '// ' + normaliseModulePath(modulePath),
  )
  return withComments.replace(CODE_PREFIX, '$1/')
}

module.exports = { normaliseBundlePaths, normaliseModulePath, isCheckoutDependent, MARKERS }
