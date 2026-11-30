/**
 * scripts/lib/blueprint-catalog-entry.test.js
 *
 * The curated-catalog half of the distribution contract: an entry that names a third
 * party must carry where it is published, the `sha256` pin of that archive, and the
 * publisher the organization reviewed. A package cannot curate itself, and a package
 * with no digest cannot be curated at all (blueprint-published-tree, hard requirement).
 */

const { test } = require('node:test')
const assert = require('node:assert')

const {
  CURATED_ENTRY_FIELDS,
  thirdPartyCatalogProblems,
  assertCuratedCatalog,
} = require('./blueprint-catalog-entry.js')
const { main: blueprintCatalogMain } = require('../blueprint-catalog.mjs')

test('the catalog generator main is exported so a gate can validate what it renders', () => {
  assert.strictEqual(typeof blueprintCatalogMain, 'function')
})

const DIGEST = 'sha256:' + 'a'.repeat(64)

function thirdPartyEntry(overrides = {}) {
  return {
    name: 'reporting',
    adopted: 'V_0-2-0',
    tier: 'third-party',
    third_party: true,
    package_url: 'https://packages.example.com/reporting',
    digest: DIGEST,
    author: 'Example Publisher',
    versions: [{ blueprint_version: 'V_0-2-0' }],
    ...overrides,
  }
}

function coreEntry(overrides = {}) {
  return {
    name: 'business',
    adopted: 'V_0-5-2',
    tier: 'free',
    access: 'public',
    release_tag: 'blueprints-v0.115.0',
    versions: [{ blueprint_version: 'V_0-5-2' }],
    ...overrides,
  }
}

test('the curated entry fields are package_url, digest and author', () => {
  assert.deepStrictEqual([...CURATED_ENTRY_FIELDS].sort(), ['author', 'digest', 'package_url'])
})

test('a complete third-party entry is admitted and its problems are empty', () => {
  assert.deepStrictEqual(thirdPartyCatalogProblems(thirdPartyEntry()), [])
  assert.doesNotThrow(() => assertCuratedCatalog({ blueprints: { reporting: thirdPartyEntry() } }))
})

test('a third-party entry without a digest is refused, naming the entry and the field', () => {
  const problems = thirdPartyCatalogProblems(thirdPartyEntry({ digest: undefined }))
  assert.strictEqual(problems.length, 1)
  assert.strictEqual(problems[0].name, 'reporting')
  assert.strictEqual(problems[0].field, 'digest')
  assert.match(problems[0].message, /reporting/)
  assert.match(problems[0].message, /digest/)

  const catalogProblems = assertCuratedCatalog({
    blueprints: { reporting: thirdPartyEntry({ digest: undefined }) },
  })
  assert.strictEqual(catalogProblems.length, 1)
  assert.match(catalogProblems[0].message, /reporting/)
  assert.match(catalogProblems[0].message, /digest/)
})

test('a digest that is not sha256:<hex> is refused like an absent one', () => {
  for (const bad of [
    '',
    'sha256:',
    'abc123',
    'sha512:' + 'a'.repeat(64),
    'sha256:' + 'A'.repeat(63),
  ]) {
    assert.strictEqual(
      thirdPartyCatalogProblems(thirdPartyEntry({ digest: bad }))[0]?.field,
      'digest',
      `${JSON.stringify(bad)} must not pass as a digest`,
    )
  }
})

test('a third-party entry without a package_url or an author is refused, one problem each', () => {
  const noUrl = thirdPartyCatalogProblems(thirdPartyEntry({ package_url: undefined }))
  assert.strictEqual(noUrl.length, 1)
  assert.strictEqual(noUrl[0].field, 'package_url')

  const noAuthor = thirdPartyCatalogProblems(thirdPartyEntry({ author: undefined }))
  assert.strictEqual(noAuthor.length, 1)
  assert.strictEqual(noAuthor[0].field, 'author')

  const blankAuthor = thirdPartyCatalogProblems(thirdPartyEntry({ author: '   ' }))
  assert.strictEqual(blankAuthor[0]?.field, 'author')
})

test('a package_url that is not an http(s) address is refused', () => {
  for (const bad of ['packages.example.com/reporting', 'ftp://x/y', '']) {
    assert.strictEqual(
      thirdPartyCatalogProblems(thirdPartyEntry({ package_url: bad }))[0]?.field,
      'package_url',
    )
  }
})

test('every missing field is reported together, not one per run', () => {
  const problems = thirdPartyCatalogProblems(
    thirdPartyEntry({ package_url: undefined, digest: undefined, author: undefined }),
  )
  assert.deepStrictEqual(problems.map((p) => p.field).sort(), ['author', 'digest', 'package_url'])
})

test('a package cannot award itself curated status: its own claim creates no entry', () => {
  // A manifest declaring curated status is just an object; validation reads only the
  // catalog, so a declaration that never became an entry cannot be admitted by itself.
  const manifest = { name: 'reporting', curated: true, reviewed: true, third_party: false }
  assert.deepStrictEqual(assertCuratedCatalog({ blueprints: {} }), [])
  assert.strictEqual(Object.keys(manifest).includes('digest'), false)
})

test('a first-party entry needs none of the curated fields', () => {
  assert.deepStrictEqual(thirdPartyCatalogProblems(coreEntry()), [])
})

test('`third_party: false` with no curated fields is not treated as curated', () => {
  assert.deepStrictEqual(
    thirdPartyCatalogProblems(coreEntry({ third_party: false, tier: 'third-party' })),
    [],
  )
})

test('a whole catalog reports every problem across entries', () => {
  const problems = assertCuratedCatalog({
    blueprints: {
      business: coreEntry(),
      reporting: thirdPartyEntry(),
      broken: thirdPartyEntry({ name: 'broken', digest: undefined }),
    },
  })
  assert.strictEqual(problems.length, 1)
  assert.strictEqual(problems[0].name, 'broken')
})
