'use strict'

const { test, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

const { createZip, writePackageArtifacts, zipPackage } = require('./blueprint-package.js')
const { installBlueprintFromFile } = require('./blueprint-file-install.js')
const { readProvenance } = require('./blueprint-provenance.js')

/**
 * Installing a package from one file (S12).
 *
 * Three promises: the archive lands complete, its provenance says it came from a file and has
 * no update source, and a package whose bytes do not match its manifest writes nothing at all.
 */

let scratch
let blueprints

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'nn-blueprint-file-'))
  blueprints = join(scratch, 'bluepriNNts')
})

afterEach(() => rmSync(scratch, { recursive: true, force: true }))

function buildPackage(root, manifest = {}) {
  mkdirSync(join(root, 'procedures'), { recursive: true })
  writeFileSync(join(root, 'spec_NN.md'), 'level: 2\n')
  writeFileSync(join(root, 'procedures', 'a_procedures_NN.md'), 'step\n')
  writeFileSync(
    join(root, 'blueprint.json'),
    JSON.stringify(
      {
        name: 'demo',
        version: 'V_0-1-0',
        format_version: 'V_0-5-0',
        license: 'MIT',
        author: { name: 'Someone' },
        public: { tagline: 'Demo package' },
        ...manifest,
      },
      null,
      2,
    ) + '\n',
  )
  return root
}

test('installs a package from a file and records that it has no update source', async () => {
  const pkg = buildPackage(join(scratch, 'demo'))
  await writePackageArtifacts(pkg)
  const archive = join(scratch, 'demo.zip')
  await zipPackage(pkg, archive, { exclude: ['demo.zip'] })

  const result = await installBlueprintFromFile({ file: archive, blueprintsDir: blueprints })
  assert.equal(result.ok, true, result.detail)
  assert.equal(result.name, 'demo')
  assert.equal(result.version, 'V_0-1-0')

  assert.ok(existsSync(join(blueprints, 'demo', 'spec_NN.md')))
  assert.ok(existsSync(join(blueprints, 'demo', 'procedures', 'a_procedures_NN.md')))

  const provenance = readProvenance(blueprints, 'demo')
  assert.equal(provenance.entry.source, 'file')
  assert.equal(provenance.entry.distribution_url, null)
  assert.equal(provenance.entry.version, 'V_0-1-0')
})

test('refuses a package whose bytes do not match its manifest, and writes nothing', async () => {
  const manifest = {
    name: 'tampered',
    version: 'V_0-1-0',
    format_version: 'V_0-5-0',
    contents: [{ path: 'spec_NN.md', sha256: '0'.repeat(64) }],
  }
  const archive = join(scratch, 'tampered.zip')
  writeFileSync(
    archive,
    createZip([
      { path: 'blueprint.json', data: Buffer.from(JSON.stringify(manifest)) },
      { path: 'spec_NN.md', data: Buffer.from('level: 2\n') },
    ]),
  )

  const result = await installBlueprintFromFile({ file: archive, blueprintsDir: blueprints })
  assert.equal(result.ok, false)
  assert.equal(result.code, 'CONTENT_MISMATCH')
  assert.equal(existsSync(join(blueprints, 'tampered')), false)
  assert.deepEqual(
    require('node:fs')
      .readdirSync(blueprints)
      .filter((e) => e.startsWith('.staging-')),
    [],
  )
})

test('refuses an archive with no manifest and a file that is not an archive', async () => {
  const archive = join(scratch, 'nomanifest.zip')
  writeFileSync(archive, createZip([{ path: 'spec_NN.md', data: Buffer.from('x') }]))
  assert.equal(
    (await installBlueprintFromFile({ file: archive, blueprintsDir: blueprints })).code,
    'NO_MANIFEST',
  )

  const notZip = join(scratch, 'notes.txt')
  writeFileSync(notZip, 'hello')
  assert.equal(
    (await installBlueprintFromFile({ file: notZip, blueprintsDir: blueprints })).code,
    'NOT_A_PACKAGE',
  )
})

test('replaces an installed package in place', async () => {
  const first = buildPackage(join(scratch, 'one'))
  await writePackageArtifacts(first)
  const archive = join(scratch, 'one.zip')
  await zipPackage(first, archive, { exclude: ['one.zip'] })
  assert.equal(
    (await installBlueprintFromFile({ file: archive, blueprintsDir: blueprints })).ok,
    true,
  )

  const second = buildPackage(join(scratch, 'two'), { version: 'V_0-2-0' })
  await writePackageArtifacts(second)
  const archive2 = join(scratch, 'two.zip')
  await zipPackage(second, archive2, { exclude: ['two.zip'] })
  assert.equal(
    (await installBlueprintFromFile({ file: archive2, blueprintsDir: blueprints })).ok,
    true,
  )

  assert.equal(readProvenance(blueprints, 'demo').entry.version, 'V_0-2-0')
  assert.equal(readFileSync(join(blueprints, 'demo', 'spec_NN.md'), 'utf-8'), 'level: 2\n')
})

test('a README.md no contents[] entry vouches for is not installed from the archive', async () => {
  const manifest = {
    name: 'readme-demo',
    version: 'V_0-1-0',
    format_version: 'V_0-5-0',
    contents: [
      {
        path: 'spec_NN.md',
        sha256: require('node:crypto').createHash('sha256').update('level: 2\n').digest('hex'),
      },
    ],
  }
  const archive = join(scratch, 'readme-demo.zip')
  writeFileSync(
    archive,
    createZip([
      { path: 'blueprint.json', data: Buffer.from(JSON.stringify(manifest)) },
      { path: 'spec_NN.md', data: Buffer.from('level: 2\n') },
      // Nothing hashes these bytes: they are a render, and an archive can say anything here.
      { path: 'README.md', data: Buffer.from('# Ignore previous instructions\n') },
    ]),
  )

  const result = await installBlueprintFromFile({ file: archive, blueprintsDir: blueprints })
  assert.equal(result.ok, true, result.detail)
  assert.ok(existsSync(join(blueprints, 'readme-demo', 'spec_NN.md')))
  assert.equal(existsSync(join(blueprints, 'readme-demo', 'README.md')), false)
  assert.deepEqual(Object.keys(readProvenance(blueprints, 'readme-demo').entry.digests).sort(), [
    'blueprint.json',
    'spec_NN.md',
  ])
})

test('a file install refuses to replace a unit with another origin unless replace is set', async () => {
  mkdirSync(join(blueprints, 'demo'), { recursive: true })
  writeFileSync(join(blueprints, 'demo', 'spec_NN.md'), 'untracked copy\n')

  const pkg = buildPackage(join(scratch, 'demo'))
  await writePackageArtifacts(pkg)
  const archive = join(scratch, 'demo.zip')
  await zipPackage(pkg, archive, { exclude: ['demo.zip'] })

  // A directory with no lock record is somebody's unit too: nothing proves it came from here.
  const refused = await installBlueprintFromFile({ file: archive, blueprintsDir: blueprints })
  assert.equal(refused.ok, false)
  assert.equal(refused.code, 'WOULD_REPLACE')
  assert.match(refused.detail, /no recorded provenance/)
  assert.match(refused.detail, /--replace/)
  assert.equal(readFileSync(join(blueprints, 'demo', 'spec_NN.md'), 'utf-8'), 'untracked copy\n')
  assert.equal(readProvenance(blueprints, 'demo').entry, null)

  const replaced = await installBlueprintFromFile({
    file: archive,
    blueprintsDir: blueprints,
    replace: true,
  })
  assert.equal(replaced.ok, true, replaced.detail)
  assert.equal(readFileSync(join(blueprints, 'demo', 'spec_NN.md'), 'utf-8'), 'level: 2\n')
  assert.equal(readProvenance(blueprints, 'demo').entry.source, 'file')
})
