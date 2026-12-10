'use strict'

/**
 * scripts/lib/bundle-path-normaliser.test.js
 *
 * Pins the fix for issue #1455: tsup/esbuild print each bundled module's location, and that
 * location is resolved relative to the checkout. CI builds under `/home/runner/work/...`;
 * a Windows author builds under `C:\Users\...`, and a worktree whose `node_modules` is a
 * junction into another checkout yields `../../<user>/.../<repo>/node_modules/...`. Every
 * `--check` freshness guard then reported drift on a tree nobody had touched, so authors
 * pushed with `--no-verify` and skipped lint and typecheck with it.
 *
 * The normaliser must scrub the checkout prefix without ever hiding a genuinely stale
 * artifact, so these tests lock both halves of that contract.
 */

const test = require('node:test')
const assert = require('node:assert/strict')

const {
  MARKERS,
  isCheckoutDependent,
  normaliseBundlePaths,
  normaliseModulePath,
} = require('./bundle-path-normaliser.js')

const NESTED =
  '../../Users/lucas/Documents/GitHub/cogNNitive/node_modules/yaml/dist/nodes/identity.js'

test('the junctioned nested prefix that broke the guards is scrubbed', () => {
  // This is the exact shape a worktree whose node_modules is a junction emitted. The old
  // patterns assumed a single directory after `../`, so it survived them untouched.
  assert.equal(normaliseModulePath(NESTED), 'node_modules/yaml/dist/nodes/identity.js')
})

test('single-level, repo-relative and drive-absolute prefixes all collapse', () => {
  assert.equal(normaliseModulePath('../node_modules/yaml/dist/x.js'), 'node_modules/yaml/dist/x.js')
  assert.equal(
    normaliseModulePath('../../../a/b/c/node_modules/z/node.js'),
    'node_modules/z/node.js',
  )
  assert.equal(
    normaliseModulePath('C:\\Users\\lucas\\repo\\node_modules\\yaml\\dist\\x.js'),
    'node_modules/yaml/dist/x.js',
  )
  assert.equal(
    normaliseModulePath('/home/runner/work/repo/node_modules/yaml/dist/x.js'),
    'node_modules/yaml/dist/x.js',
  )
})

test('the iNNfo marker is scrubbed the same way as node_modules', () => {
  assert.deepEqual([...MARKERS], ['node_modules', 'iNNfo'])
  assert.equal(
    normaliseModulePath('../../Users/lucas/repo/iNNfo/packages/nn-core/src/a.ts'),
    'iNNfo/packages/nn-core/src/a.ts',
  )
})

test('already-checkout-independent paths are returned unchanged', () => {
  for (const path of ['node_modules/x.js', 'src/local.ts', 'iNNfo/packages/nn-core/src/a.ts']) {
    assert.equal(normaliseModulePath(path), path)
  }
})

test('only checkout-dependent paths are reported as such', () => {
  assert.equal(isCheckoutDependent(NESTED), true)
  assert.equal(isCheckoutDependent('../node_modules/x.js'), true)
  assert.equal(isCheckoutDependent('C:\\repo\\node_modules\\x.js'), true)
  assert.equal(isCheckoutDependent('node_modules/x.js'), false)
  assert.equal(isCheckoutDependent('src/local.ts'), false)
})

test('renderings from two different checkout directories are byte-identical', () => {
  // The property the guard depends on: the same source renders the same bytes anywhere.
  const render = (root) =>
    [
      'var require_identity = __commonJS({',
      '  "' + root + '/node_modules/yaml/dist/nodes/identity.js"(exports2) {',
      '    "use strict";',
      '  }',
      '});',
      '// ' + root + '/node_modules/yaml/dist/nodes/identity.js',
    ].join('\n')

  const windows = render('../../Users/lucas/Documents/GitHub/cogNNitive')
  const ci = render('../../../home/runner/work/cogNNitive/cogNNitive')

  assert.equal(normaliseBundlePaths(windows), normaliseBundlePaths(ci))
  assert.equal(
    normaliseBundlePaths(windows),
    [
      'var require_identity = __commonJS({',
      '  "node_modules/yaml/dist/nodes/identity.js"(exports2) {',
      '    "use strict";',
      '  }',
      '});',
      '// node_modules/yaml/dist/nodes/identity.js',
    ].join('\n'),
  )
})

test('both places esbuild prints the path are scrubbed: the comment and the __commonJS key', () => {
  const bundle = '// ' + NESTED + '\n"' + NESTED + '"(e) {}'
  const out = normaliseBundlePaths(bundle)
  assert.equal(out.includes('Users/lucas'), false, 'no checkout path may survive')
  assert.equal(out.split('node_modules/yaml/dist/nodes/identity.js').length - 1, 2)
})

test('unrelated relative imports and URLs are left alone', () => {
  const bundle = 'const a = "./local.js";\nconst b = "https://example.test/x";\n// src/local.ts'
  assert.equal(normaliseBundlePaths(bundle), bundle)
})
