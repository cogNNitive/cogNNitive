import { test } from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'

/**
 * The newest iNNfo meta-spec and the runtime agree on what `icon::` accepts.
 *
 * `icon` used to be documented as a free-form "Lucide icon identifier" while the engine
 * refused anything outside the generated console catalog (`INVALID_ICON`): the spec said
 * `spaceship` was fine, the validator said it was not. V_0-10-0 closes the field over the
 * catalog, and this gate keeps the two halves from drifting apart again. It reads the
 * catalog and the name list the generator writes, never a copy of them.
 */

const ROOT = path.resolve(import.meta.dirname, '..')
const SPECS = path.join(ROOT, 'iNNfo', 'specs')
const CATALOG = path.join(ROOT, 'iNNfo', 'specs', 'bluepriNNts', 'console', 'nn-icons.js')
const NAMES = path.join(
  ROOT,
  'iNNfo',
  'packages',
  'nn-core',
  'src',
  'schema',
  'icon-names.generated.ts',
)

const read = (p) => fs.readFileSync(p, 'utf8')

/** The newest published L1: the highest `V_x-y-z` between `iNNfo_V_` and `_NN.md`. */
function newestMetaSpec() {
  const versions = fs
    .readdirSync(SPECS)
    .map((name) => /^iNNfo_V_(\d+)-(\d+)-(\d+)_NN\.md$/.exec(name))
    .filter(Boolean)
    .sort(
      (a, b) =>
        Number(a[1]) - Number(b[1]) || Number(a[2]) - Number(b[2]) || Number(a[3]) - Number(b[3]),
    )
  assert.ok(versions.length > 0, 'at least one published iNNfo meta-spec exists')
  return versions[versions.length - 1][0]
}

/** The metaschema block of one `## NN Field Definition: <name>`. */
function fieldDefinition(spec, name) {
  const parts = spec.split(`## NN Field Definition: ${name}\n`)
  assert.ok(parts.length > 1, `the metaschema declares a Field Definition for ${name}`)
  const rest = parts[1]
  return rest.slice(0, rest.indexOf('\n\n'))
}

/**
 * The names the console map carries, in file order. An entry is a name followed by an
 * inline `<svg...>` template; the template's own keys (`svg:`, `rule:`) are not names.
 */
const catalogNames = () =>
  [...read(CATALOG).matchAll(/^\s+"([^"]+)": "?</gm)].map((match) => match[1])

/** The names the engine validates against, in file order. */
const generatedNames = () =>
  [...read(NAMES).matchAll(/'([^']+)'/g)]
    .map((match) => match[1])
    .filter((name) => !name.includes('/'))

test('the newest meta-spec closes `icon` over the generated console catalog', () => {
  const spec = read(path.join(SPECS, newestMetaSpec()))

  const field = fieldDefinition(spec, 'icon')
  assert.match(field, /^type:: string$/m, 'icon is still a string')
  assert.match(
    field,
    /^options_source:: .*iNNfo\/specs\/bluepriNNts\/console\/nn-icons\.js/m,
    'icon names the console catalog as its member set instead of enumerating it',
  )
  assert.match(field, /INVALID_ICON/, 'icon states what an unknown name is')

  const section = spec.slice(spec.indexOf('#### Icon'), spec.indexOf('\n### Field Definition'))
  assert.ok(section.length > 200, 'the closed set has its own section')
  assert.match(section, /scripts\/generate-nn-icons\.mjs/, 'the section names the generator')
  assert.match(section, /icon-names\.generated\.ts/, 'the section names the validated name list')

  // The member set is named, never enumerated: an `options_source::` value that lists
  // catalog names would be the drift this field exists to prevent. (`icon:: users` in the
  // authoring example is a usage, not a declaration.)
  const names = new Set(catalogNames())
  const declaredAsList = spec
    .split('\n')
    .filter((line) => /^options_source:: /.test(line))
    .flatMap((line) =>
      line
        .replace(/^[a-z_]+:: /, '')
        .replace(/[[\]]/g, '')
        .split(','),
    )
    .map((value) => value.trim())
    .filter((value) => names.has(value))
  assert.deepEqual(declaredAsList, [], 'the spec never inlines catalog names')
})

test('the catalog and the name list the engine validates are the same set', () => {
  const map = catalogNames()
  assert.ok(map.length > 1000, `the catalog carries the Lucide set (found ${map.length})`)
  assert.deepEqual(generatedNames(), map, 'both halves come from one generator run')
  assert.equal(new Set(map).size, map.length, 'the catalog carries no duplicate name')
})

test('every catalog name is lowercase kebab-case, which is what the spec declares', () => {
  const off = catalogNames().filter((name) => !/^[a-z0-9-]+$/.test(name))
  assert.deepEqual(
    off,
    [],
    'a catalog name outside the declared form needs a new meta-spec version',
  )
})
