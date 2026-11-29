'use strict'

const { test, describe, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

const {
  createZip,
  hashPackage,
  renderReadme,
  sha256,
  writePackageArtifacts,
  zipPackage,
} = require('./blueprint-package.js')

/**
 * Packaging is the only step whose output someone else's installer verifies, so the contract
 * pinned here is: the hashes describe the shipped bytes, the README never carries the source
 * domain, and the archive is byte-identical across runs.
 */

let scratch

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'nn-blueprint-package-'))
})

afterEach(() => rmSync(scratch, { recursive: true, force: true }))

function writeTree(root, files) {
  for (const [path, body] of Object.entries(files)) {
    const abs = join(root, path)
    mkdirSync(join(abs, '..'), { recursive: true })
    writeFileSync(abs, body)
  }
}

const manifest = (extra = {}) => ({
  name: 'music-bands',
  version: 'V_0-1-0',
  format_version: 'V_0-5-0',
  license: 'MIT',
  author: { name: 'Someone' },
  public: { tagline: 'Model bands', problem: 'Rosters live in notes', value: 'One source' },
  ...extra,
})

describe('hashPackage', () => {
  test('lists every file sorted, with the hash of its bytes', async () => {
    writeTree(scratch, { 'spec_NN.md': 'level: 2\n', 'procedures/a_procedures_NN.md': 'a\n' })
    const contents = await hashPackage(scratch)
    assert.deepEqual(
      contents.map((c) => c.path),
      ['procedures/a_procedures_NN.md', 'spec_NN.md'],
    )
    assert.equal(contents[1].sha256, sha256(Buffer.from('level: 2\n')))
  })

  test('omits excluded files', async () => {
    writeTree(scratch, { 'spec_NN.md': 'x\n', 'music-bands_V_0-1-0.zip': 'zip' })
    const contents = await hashPackage(scratch, { exclude: ['music-bands_V_0-1-0.zip'] })
    assert.deepEqual(
      contents.map((c) => c.path),
      ['spec_NN.md'],
    )
  })
})

describe('renderReadme', () => {
  test('renders the public sections and the contents list', () => {
    const readme = renderReadme({
      ...manifest(),
      contents: [{ path: 'spec_NN.md', sha256: 'a'.repeat(64) }],
    })
    assert.match(readme, /^# music-bands V_0-1-0/)
    assert.match(readme, /Model bands/)
    assert.match(readme, /## What it solves/)
    assert.match(readme, /Rosters live in notes/)
    assert.match(readme, /- `spec_NN\.md`/)
    assert.match(readme, /MIT — Someone/)
  })

  test('projects origin away instead of refusing the manifest', () => {
    const readme = renderReadme(manifest({ origin: { domain: 'acme-consulting_NN' } }))
    assert.match(readme, /Model bands/)
    assert.equal(readme.includes('acme-consulting'), false)
  })

  test('a published render contains no origin value', () => {
    const { origin: _origin, ...published } = manifest({
      origin: { domain: 'acme-consulting_NN', domain_commit: 'f'.repeat(40) },
    })
    const readme = renderReadme(published)
    assert.equal(readme.includes('acme-consulting'), false)
    assert.equal(readme.includes('f'.repeat(40)), false)
  })
})

describe('writePackageArtifacts', () => {
  test('writes contents and README, excluding the manifest and the README itself', async () => {
    writeTree(scratch, { 'spec_NN.md': 'level: 2\n' })
    writeFileSync(join(scratch, 'blueprint.json'), `${JSON.stringify(manifest(), null, 2)}\n`)
    const { manifest: next } = await writePackageArtifacts(scratch)
    assert.deepEqual(
      next.contents.map((c) => c.path),
      ['spec_NN.md'],
    )
    const readme = readFileSync(join(scratch, 'README.md'), 'utf-8')
    assert.match(readme, /Model bands/)
  })

  test('is idempotent: a second run produces the same bytes', async () => {
    writeTree(scratch, { 'spec_NN.md': 'level: 2\n' })
    writeFileSync(join(scratch, 'blueprint.json'), `${JSON.stringify(manifest(), null, 2)}\n`)
    await writePackageArtifacts(scratch)
    const first = readFileSync(join(scratch, 'blueprint.json'), 'utf-8')
    const firstReadme = readFileSync(join(scratch, 'README.md'), 'utf-8')
    await writePackageArtifacts(scratch)
    assert.equal(readFileSync(join(scratch, 'blueprint.json'), 'utf-8'), first)
    assert.equal(readFileSync(join(scratch, 'README.md'), 'utf-8'), firstReadme)
  })
})

describe('createZip', () => {
  const entries = () => [
    { path: 'spec_NN.md', data: Buffer.from('level: 2\n') },
    { path: 'procedures/a_procedures_NN.md', data: Buffer.from('a\n') },
  ]

  test('writes a store-only archive with a local header and an end record', () => {
    const zip = createZip(entries())
    assert.equal(zip.readUInt32LE(0), 0x04034b50)
    assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50)
    assert.equal(zip.readUInt16LE(zip.length - 12), 2) // entries in the central directory
    assert.ok(zip.includes(Buffer.from('procedures/a_procedures_NN.md')))
  })

  test('is deterministic: the same input yields the same bytes', () => {
    assert.deepEqual(createZip(entries()), createZip(entries()))
  })
})

describe('zipPackage', () => {
  test('archives every file and records the entry count', async () => {
    writeTree(scratch, { 'spec_NN.md': 'level: 2\n', 'README.md': '# x\n' })
    const out = join(scratch, 'out.zip')
    const result = await zipPackage(scratch, out, { exclude: ['out.zip'] })
    assert.equal(result.files, 2)
    assert.equal(readFileSync(out).readUInt32LE(0), 0x04034b50)
  })
})
