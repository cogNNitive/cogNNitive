// Argument parsing and the "never inside the repository" guard. Pure and filesystem-free
// except for the path arithmetic, which resolves against a made-up root.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { join, resolve } from 'node:path'

import { parseArgs, USAGE, DEFAULT_THRESHOLD } from '../../scripts/preview/cli.mjs'
import { resolveOutputDir } from '../../scripts/preview/report.mjs'

/**
 * An absolute directory that is not the real repository, built with the platform's own
 * separator: a literal `C:\\repo` is a relative name on POSIX, which is exactly the kind of
 * test that passes on the maintainer's machine and fails in CI.
 *
 * @param {string} [name]
 */
function makeRoot(name = 'repo') {
  return join(resolve('/'), name)
}

test('cli: --baseline and --diff each set their mode and directory', () => {
  const base = parseArgs(['--baseline', 'temp/preview/base'])
  assert.equal(base.mode, 'baseline')
  assert.equal(base.dir, 'temp/preview/base')
  assert.equal(base.threshold, DEFAULT_THRESHOLD)
  const diff = parseArgs(['--diff', 'temp/preview/base', '--threshold', '2'])
  assert.equal(diff.mode, 'diff')
  assert.equal(diff.threshold, 2)
})

test('cli: no mode is an error, and the message says what to pass', () => {
  assert.throws(() => parseArgs([]), /--baseline <dir> or --diff <dir>/)
})

test('cli: both modes at once is refused', () => {
  assert.throws(() => parseArgs(['--baseline', 'a', '--diff', 'b']), /exclusive/)
})

test('cli: an option without a value is an error, not a silent default', () => {
  assert.throws(() => parseArgs(['--baseline']), /needs a value/)
  assert.throws(() => parseArgs(['--diff', '--json']), /needs a value/)
})

test('cli: unknown arguments are refused rather than ignored', () => {
  assert.throws(
    () => parseArgs(['--baseline', 'a', '--frobnicate']),
    /unknown argument: --frobnicate/,
  )
})

test('cli: --only, --json, --no-diff-images and --help are recognised', () => {
  const options = parseArgs(['--baseline', 'a', '--only', 'explorer', '--json', '--no-diff-images'])
  assert.equal(options.only, 'explorer')
  assert.equal(options.format, 'json')
  assert.equal(options.writeDiffs, false)
  assert.match(USAGE, /--baseline <dir>/)
  assert.equal(parseArgs(['--help']).help, true)
})

test('cli: --threshold rejects a non-numeric value at parse time', () => {
  assert.throws(() => parseArgs(['--baseline', 'a', '--threshold', 'lots']), /number of percent/)
})

test('output dir: temp/ inside the repository is allowed', () => {
  const repoRoot = makeRoot()
  assert.equal(
    resolveOutputDir('temp/preview/base', { repoRoot, what: 'baseline' }),
    join(repoRoot, 'temp', 'preview', 'base'),
  )
})

test('output dir: a path inside the repository outside temp/ is refused', () => {
  const repoRoot = makeRoot()
  assert.throws(
    () => resolveOutputDir('artifacts/preview', { repoRoot, what: 'diff' }),
    (error) => error.code === 'PREVIEW_INSIDE_REPO' && /never committed/.test(error.message),
  )
  assert.throws(
    () =>
      resolveOutputDir(join(repoRoot, 'test', 'preview', 'base'), { repoRoot, what: 'baseline' }),
    /refusing to write inside the repository/,
  )
})

test('output dir: a directory outside the repository is allowed as-is', () => {
  const repoRoot = makeRoot()
  const outside = makeRoot('shots')
  assert.equal(resolveOutputDir(outside, { repoRoot, what: 'baseline' }), outside)
  assert.equal(resolveOutputDir(resolve(outside), { repoRoot, what: 'diff' }), resolve(outside))
})
