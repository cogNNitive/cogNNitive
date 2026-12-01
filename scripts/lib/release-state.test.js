#!/usr/bin/env node
'use strict'

/**
 * scripts/lib/release-state.test.js
 *
 * `release_tag` is release state, not catalog content (decided 2026-12-01, issue #1158).
 * Two guards compare a committed catalog against a freshly rendered one:
 *
 *   1. `scripts/blueprint-catalog.mjs --check` (the spec catalog), and
 *   2. `scripts/regen.js --check` (the `docs/innfo/blueprints/catalog.json` mirror).
 *
 * They used to disagree: the first normalised `release_tag` away and the second compared
 * byte for byte, so a session that changed one blueprint had to commit a restamp of every
 * entry in the mirror — a decision nobody made. This proves they now agree: a diff that is
 * only a restamp passes BOTH, and a real content change still fails BOTH.
 */

const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { test } = require('node:test')

const { withoutReleaseTag } = require('./release-state.js')
const { checkRegen } = require('./regen-gate.js')
const { makeGitTestRepo } = require('./git-test-repo.js')

const REPO_ROOT = path.resolve(__dirname, '..', '..')
const CATALOG_GENERATOR = path.join(REPO_ROOT, 'scripts', 'blueprint-catalog.mjs')
const DOCS_CATALOG_MIRROR = 'docs/innfo/blueprints/catalog.json'

/** A tiny rendered catalog with `release_tag` on every entry. */
function catalog({ tag = 'blueprints-v1.0.0', version = 'V_0-1-0' } = {}) {
  return (
    JSON.stringify(
      {
        generator: 'scripts/blueprint-catalog.mjs',
        blueprints: {
          business: {
            name: 'business',
            adopted: version,
            versions: [{ blueprint_version: version, url: 'https://x/business/spec_NN.md' }],
            release_tag: tag,
          },
        },
      },
      null,
      2,
    ) + '\n'
  )
}

/** Writes `{ relativePath: content }` under `root`. */
function writeFiles(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel.split('/').join(path.sep))
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content)
  }
}

test('withoutReleaseTag normalises string and null values and keeps content', () => {
  const text = catalog({ tag: 'blueprints-v9.9.9' }).replace(
    '"release_tag": "blueprints-v9.9.9"',
    '"release_tag": null',
  )
  const norm = withoutReleaseTag(text)
  assert.equal(norm.includes('blueprints-v9.9.9'), false, 'a tag value is normalised away')
  assert.equal(norm.includes('"release_tag": null'), false, 'a null value is normalised away')
  assert.match(norm, /"release_tag": "<release-state>"/)
  assert.match(norm, /V_0-1-0/, 'content is untouched')
  assert.equal(
    withoutReleaseTag(catalog({ tag: 'blueprints-v1.0.0' })),
    withoutReleaseTag(catalog({ tag: 'blueprints-v2.0.0' })),
    'a restamp alone is invisible to the mask',
  )
})

test('regen gate: a restamp-only mirror diff passes, a content change fails', () => {
  const root = makeGitTestRepo({
    prefix: 'release-state-gate-',
    files: { [DOCS_CATALOG_MIRROR]: catalog({ tag: 'blueprints-v1.0.0' }) },
  })
  try {
    // The pass copies the spec catalog, whose release_tag moved to a newer tag. Nothing the
    // mirror says about content changed, so the gate must not demand a commit.
    const restamp = checkRegen({
      root,
      runPass: () => {
        writeFiles(root, { [DOCS_CATALOG_MIRROR]: catalog({ tag: 'blueprints-v2.0.0' }) })
        return { status: 0, output: '' }
      },
      outputs: [DOCS_CATALOG_MIRROR],
      stampMasked: [{ path: DOCS_CATALOG_MIRROR, mask: withoutReleaseTag }],
    })
    assert.equal(restamp.ok, true, 'a restamp is release state, not drift')
    assert.deepEqual(restamp.paths, [])

    // A blueprint version bump does change content, so the mirror still has to be committed.
    const content = checkRegen({
      root,
      runPass: () => {
        writeFiles(root, {
          [DOCS_CATALOG_MIRROR]: catalog({ tag: 'blueprints-v2.0.0', version: 'V_0-2-0' }),
        })
        return { status: 0, output: '' }
      },
      outputs: [DOCS_CATALOG_MIRROR],
      stampMasked: [{ path: DOCS_CATALOG_MIRROR, mask: withoutReleaseTag }],
    })
    assert.equal(content.ok, false, 'a real content change is still drift')
    assert.deepEqual(content.paths, [DOCS_CATALOG_MIRROR])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

/** Builds a minimal bluepriNNts tree and renders its catalog. */
function catalogFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'release-state-catalog-'))
  const templates = path.join(root, 'templates')
  const body = (version, description) =>
    `---\nspec_version: "V_0-2-1"\nlevel: 2\nblueprint_version: "${version}"\n` +
    `title: "T"\ndescription: "${description}"\n---\n`
  for (const name of ['business', 'documentation']) {
    fs.mkdirSync(path.join(templates, name), { recursive: true })
    fs.writeFileSync(
      path.join(templates, name, 'spec_NN.md'),
      body('V_0-1-0', 'Use when testing.'),
    )
  }
  const out = path.join(root, 'catalog.json')
  return { root, templates, out, body }
}

test('blueprint-catalog guard agrees: a restamp-only diff passes, a content change fails', () => {
  const { root, templates, out, body } = catalogFixture()
  const run = (...args) =>
    spawnSync(process.execPath, [CATALOG_GENERATOR, ...args, '--root', templates, '--out', out], {
      encoding: 'utf8',
    })
  try {
    assert.equal(
      run('--release-tag', 'blueprints-v1.0.0').status,
      0,
      'render the committed catalog',
    )
    assert.equal(
      run('--release-tag', 'blueprints-v2.0.0', '--check').status,
      0,
      'a different tag alone is not drift',
    )

    // A real content change moves `when_to_use`, so the committed catalog is stale.
    fs.writeFileSync(
      path.join(templates, 'business', 'spec_NN.md'),
      body('V_0-1-0', 'Use when shipping a change.'),
    )
    assert.equal(
      run('--release-tag', 'blueprints-v2.0.0', '--check').status,
      1,
      'a content change still fails the same guard',
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('both guards are wired to the one shared normaliser', () => {
  const generator = fs.readFileSync(
    path.join(REPO_ROOT, 'scripts', 'blueprint-catalog.mjs'),
    'utf8',
  )
  const regen = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'regen.js'), 'utf8')
  assert.match(generator, /from '\.\/lib\/release-state\.js'/, 'the generator imports the helper')
  assert.match(regen, /require\('\.\/lib\/release-state\.js'\)/, 'regen imports the helper')
  assert.match(
    regen,
    /path: DOCS_CATALOG_MIRROR, mask: withoutReleaseTag/,
    'regen masks the docs mirror with it',
  )
})
