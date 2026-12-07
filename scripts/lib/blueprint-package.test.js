'use strict'

const { test, describe, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { createHash } = require('node:crypto')

const {
  createZip,
  hashPackage,
  renderPublishedTree,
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

  test('never lists dependency, VCS or cache folders', async () => {
    writeTree(scratch, {
      'spec_NN.md': 'x\n',
      'skills/s/package.json': '{}\n',
      'skills/s/node_modules/dep/index.js': 'x\n',
      '.git/HEAD': 'ref\n',
      'skills/s/.cache/a': 'x\n',
    })
    const contents = await hashPackage(scratch)
    assert.deepEqual(
      contents.map((c) => c.path),
      ['skills/s/package.json', 'spec_NN.md'],
    )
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

  /**
   * The README is a machine instruction an agent follows on a machine with no checkout: the
   * command has to be the one that actually exists. `install --blueprint-file` is a subcommand
   * of the skills manager (`scripts/skills-manager.js`), never of `nn-mcp`, which is an MCP
   * server and has no `install` subcommand.
   */
  test('names the skills manager, not nn-mcp, for installing the archive it ships beside', () => {
    const readme = renderReadme(
      manifest({ public: { tagline: 'Model bands', install: 'Put the zip next to a domaiNN.' } }),
    )
    const command =
      'node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js install --blueprint-file music-bands_V_0-1-0.zip'
    assert.match(readme, /## Install/)
    assert.ok(readme.includes(command), `expected the README to carry:\n${command}\n---\n${readme}`)
    assert.equal(readme.includes('nn-mcp install'), false)
  })

  test('preserves declared mixed-case name in title while using the lowercase slug for the zip filename', () => {
    const readme = renderReadme(
      manifest({
        name: 'TestLab',
        version: 'V_0-35-1',
        public: { tagline: 'Test stories', install: 'Install the archive.' },
      }),
    )
    assert.match(readme, /^# TestLab V_0-35-1/)
    assert.ok(
      readme.includes('install --blueprint-file testlab_V_0-35-1.zip'),
      `expected lowercase slug zip filename:\n${readme}`,
    )
  })
})

describe('renderPublishedTree', () => {
  /**
   * The published tree is predictable: `<base>/versions.json` plus the archives beside it. There
   * is no per-publisher instruction document — a compliant package already declares everything
   * an agent needs, and `versions.json` is the one machine file that says what is here.
   *
   * `digest` replaces the 40-hex `commit`: a publisher on a static host pins by content, so a
   * package is curable only when it declares the sha256 of the bytes it ships.
   */

  test('emits one entry per version with the file name and a real sha256 digest', () => {
    const tree = renderPublishedTree({
      name: 'northwind',
      versions: [
        { version: 'V_0-3-0', digest: 'a'.repeat(64) },
        { version: 'V_0-2-0', digest: 'b'.repeat(64) },
      ],
    })
    assert.deepEqual(JSON.parse(tree.files['versions.json']), {
      name: 'northwind',
      versions: [
        { version: 'V_0-2-0', file: 'northwind_V_0-2-0.zip', digest: `sha256:${'b'.repeat(64)}` },
        { version: 'V_0-3-0', file: 'northwind_V_0-3-0.zip', digest: `sha256:${'a'.repeat(64)}` },
      ],
    })
  })

  test('names the archive the packager actually writes', () => {
    const tree = renderPublishedTree({
      name: 'northwind',
      versions: [{ version: 'V_0-3-0', digest: 'a'.repeat(64) }],
    })
    // The same shape zipPackage builds: <name>_<version>.zip
    assert.equal(JSON.parse(tree.files['versions.json']).versions[0].file, 'northwind_V_0-3-0.zip')
  })

  test('lists oldest first, because the installer takes the last entry', () => {
    // The install path (`install --blueprint-url`) resolves `<base>/versions.json` and takes the
    // LAST entry, so the newest version has to be last. Ordering is a contract, not a style.
    const tree = renderPublishedTree({
      name: 'demo',
      versions: [
        { version: 'V_0-10-0', digest: 'c'.repeat(64) },
        { version: 'V_0-2-0', digest: 'b'.repeat(64) },
        { version: 'V_0-9-0', digest: 'd'.repeat(64) },
      ],
    })
    assert.deepEqual(
      JSON.parse(tree.files['versions.json']).versions.map((v) => v.version),
      ['V_0-2-0', 'V_0-9-0', 'V_0-10-0'],
    )
  })

  test('a version with no digest cannot enter the tree', () => {
    assert.throws(
      () =>
        renderPublishedTree({
          name: 'demo',
          versions: [{ version: 'V_0-1-0', digest: null }],
        }),
      /digest/,
    )
  })

  test('a digest that is not a sha256 is refused rather than published', () => {
    assert.throws(
      () =>
        renderPublishedTree({ name: 'demo', versions: [{ version: 'V_0-1-0', digest: 'abc' }] }),
      /sha256/,
    )
  })

  test('a prior entry keeps the file it recorded', () => {
    const tree = renderPublishedTree({
      name: 'northwind',
      versions: [
        { version: 'V_0-1-0', file: 'Northwind_V_0-1-0.zip', digest: 'a'.repeat(64) },
        { version: 'V_0-2-0', digest: 'b'.repeat(64) },
      ],
    })
    assert.deepEqual(
      JSON.parse(tree.files['versions.json']).versions.map((v) => v.file),
      ['Northwind_V_0-1-0.zip', 'northwind_V_0-2-0.zip'],
    )
  })

  test('emits no per-publisher instruction document', () => {
    const tree = renderPublishedTree({ name: 'demo', versions: [] })
    assert.deepEqual(Object.keys(tree.files), ['versions.json'])
  })
})

describe('writePackageArtifacts', () => {
  test('lists the README in contents with the sha256 of the bytes it wrote', async () => {
    writeTree(scratch, { 'spec_NN.md': 'level: 2\n' })
    writeFileSync(join(scratch, 'blueprint.json'), `${JSON.stringify(manifest(), null, 2)}\n`)
    const { manifest: next, readme } = await writePackageArtifacts(scratch)
    assert.deepEqual(
      next.contents.map((c) => c.path),
      ['README.md', 'spec_NN.md'],
    )
    const listed = next.contents.find((c) => c.path === 'README.md')
    const onDisk = readFileSync(join(scratch, 'README.md'), 'utf-8')
    assert.equal(onDisk, readme)
    // An installer copies a README only when contents[] vouches for it, so the hash must be
    // the one of the rendered bytes, not of a previous render.
    assert.equal(listed.sha256, createHash('sha256').update(onDisk, 'utf-8').digest('hex'))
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
