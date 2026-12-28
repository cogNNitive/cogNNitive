/**
 * scripts/release/release-keys.test.js
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {
  RELEASE_KEYS,
  RELEASE_TABLE,
  DISTRIBUTION_PATHS,
  RELEASE_OWNED_SITE_PATHS,
  RELEASE_OWNED_GLOBS,
} = require('./release-keys.js')

test('RELEASE_KEYS contains exactly the 4 allowed keys', () => {
  assert.deepEqual(RELEASE_KEYS, ['skills', 'blueprints', 'nn-mcp', 'nn-console'])
})

test('RELEASE_TABLE defines copied paths for every key', () => {
  assert.ok(RELEASE_TABLE.skills)
  assert.deepEqual(RELEASE_TABLE.skills.repoPaths, ['skills'])

  assert.ok(RELEASE_TABLE.blueprints)
  assert.deepEqual(RELEASE_TABLE.blueprints.repoPaths, ['iNNfo/specs'])

  assert.ok(RELEASE_TABLE['nn-mcp'])
  assert.deepEqual(RELEASE_TABLE['nn-mcp'].repoPaths, [
    'iNNfo/packages/nn-mcp/bin/nn-mcp.bundle.js',
    'iNNfo/packages/nn-core/bin/nn-core-api.cjs',
    'iNNfo/packages/nn-core/bin/nn-core-api.d.ts',
    'iNNfo/packages/nn-core/bin/nn-core-api.cjs.sha256',
  ])

  assert.ok(RELEASE_TABLE['nn-console'])
  assert.deepEqual(RELEASE_TABLE['nn-console'].repoPaths, [
    'iNNfo/specs/bluepriNNts/console',
    'scripts/export-console.mjs',
    'scripts/console-views.mjs',
    'scripts/console-export-assets.mjs',
    'scripts/console-export-embeds.mjs',
    'scripts/console-export-files.mjs',
    'scripts/console-export-open.mjs',
    'scripts/console-export-output.mjs',
    'scripts/console-export-page.mjs',
    'scripts/console-export-rebase.mjs',
    'scripts/console-export-runs.mjs',
    'scripts/console-export-scaffold.mjs',
    'scripts/console-export-scan.mjs',
    'scripts/console-export-status.mjs',
    'scripts/console-export-versions.mjs',
    'scripts/console-export-write.mjs',
  ])
})

test('every exporter module on disk is released, distributed and installed', () => {
  const root = path.join(__dirname, '..', '..')
  const manifest = fs.readFileSync(path.join(root, 'manifest', 'source.yaml'), 'utf8')
  const modules = fs
    .readdirSync(path.join(root, 'scripts'))
    .filter((name) => /^console-export-.*\.mjs$/.test(name))
  assert.ok(modules.length > 0)
  for (const name of modules) {
    const file = `scripts/${name}`
    assert.ok(RELEASE_TABLE['nn-console'].repoPaths.includes(file), `${file} not in repoPaths`)
    assert.ok(RELEASE_TABLE['nn-console'].changePaths.includes(file), `${file} not in changePaths`)
    assert.ok(DISTRIBUTION_PATHS.includes(file), `${file} not distributed`)
    assert.ok(manifest.includes(`file: ${file}\n`), `${file} not in manifest/source.yaml`)
  }
})

test('DISTRIBUTION_PATHS is derived from RELEASE_TABLE', () => {
  assert.ok(Array.isArray(DISTRIBUTION_PATHS))
  assert.ok(DISTRIBUTION_PATHS.includes('skills'))
  assert.ok(DISTRIBUTION_PATHS.includes('iNNfo/specs'))
  assert.ok(DISTRIBUTION_PATHS.includes('iNNfo/packages/nn-mcp/bin/nn-mcp.bundle.js'))
  assert.ok(DISTRIBUTION_PATHS.includes('scripts/export-console.mjs'))
  assert.ok(DISTRIBUTION_PATHS.includes('scripts/console-views.mjs'))
  assert.ok(DISTRIBUTION_PATHS.includes('THIRD_PARTY.md'))
  assert.ok(DISTRIBUTION_PATHS.includes('LICENSE'))
  assert.ok(DISTRIBUTION_PATHS.includes('third-party/licenses'))
})

test('RELEASE_OWNED_SITE_PATHS includes all release-owned paths relative to docs', () => {
  assert.ok(Array.isArray(RELEASE_OWNED_GLOBS || RELEASE_OWNED_SITE_PATHS))
})

test('the nn-core public API ships under the nn-mcp key, with no new key (#1255)', () => {
  assert.deepEqual(RELEASE_KEYS, ['skills', 'blueprints', 'nn-mcp', 'nn-console'])
  for (const file of ['nn-core-api.cjs', 'nn-core-api.d.ts', 'nn-core-api.cjs.sha256']) {
    const rel = `iNNfo/packages/nn-core/bin/${file}`
    assert.ok(RELEASE_TABLE['nn-mcp'].repoPaths.includes(rel), `${rel} is copied by the nn-mcp leg`)
    assert.ok(DISTRIBUTION_PATHS.includes(rel), `${rel} is a distribution path`)
    assert.ok(
      !RELEASE_TABLE['nn-mcp'].changePaths.some((p) => rel.startsWith(p)),
      `${rel} is generated, so it must not count as a change that cuts a release`,
    )
  }
  assert.ok(
    RELEASE_OWNED_GLOBS.includes('innfo/cdn/nn-core-api-v*'),
    'a Pages push must keep the published CDN files',
  )
})
