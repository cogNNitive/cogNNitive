#!/usr/bin/env node
'use strict'

/**
 * Tests for `scripts/build-blueprint-package.mjs`.
 *
 * The three failures it exists to prevent are each reproduced against a real temporary package,
 * because every one of them shipped silently when the first package was built by hand: a zip
 * whose entries use `\`, a manifest whose `contents[]` does not describe the archive, and a
 * package shipped with no sample (or with one that does not cover its schema).
 */

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { dirname, join } = require('node:path')

const { readZip } = require('./lib/zip-read.js')
const { verifyPackageContents } = require('./lib/package-verifier.generated.cjs')

const SCRIPT = join(__dirname, 'build-blueprint-package.mjs')

const SPEC = [
  '---',
  'spec_version: "V_0-1-0"',
  'level: 2',
  'parent_spec:',
  '  name: "iNNfo_V_0-7-0"',
  '  url: "https://example.invalid/iNNfo_V_0-7-0_NN.md"',
  'blueprint_name: "album"',
  'blueprint_version: "V_0-1-0"',
  'title: "Album"',
  '---',
  '',
  '# NN Concept Definition',
  '',
  '## NN Concept Definition: Album',
  'slug:: album',
  'type:: list',
  '',
  '# NN Field Definition',
  '',
  '## NN Field Definition: state',
  'concept:: Album',
  'type:: select',
  'options:: [draft, published]',
  '',
].join('\n')

const MANIFEST = {
  name: 'album',
  version: 'V_0-1-0',
  format_version: 'V_0-5-0',
  license: 'UNLICENSED',
  author: { name: 'test' },
}

const SAMPLE = [
  '## NN Album: One',
  'slug:: one',
  'state:: draft',
  '',
  '## NN Album: Two',
  'slug:: two',
  'state:: published',
  '',
].join('\n')

/** A source folder shaped like a blueprint, with the sample optional. */
const makeSource = ({ sample }) => {
  const dir = mkdtempSync(join(tmpdir(), 'bp-build-src-'))
  writeFileSync(join(dir, 'spec_NN.md'), SPEC)
  writeFileSync(join(dir, 'blueprint.json'), JSON.stringify(MANIFEST, null, 2))
  if (sample !== undefined) {
    mkdirSync(join(dir, 'samples'))
    writeFileSync(join(dir, 'samples', 'series_NN.md'), sample)
  }
  return dir
}

const build = (source, out) =>
  execFileSync(process.execPath, [SCRIPT, source, out], {
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })

test('packs forward-slash entries the installer can read, and contents[] describes them', async () => {
  const source = makeSource({ sample: SAMPLE })
  const out = mkdtempSync(join(tmpdir(), 'bp-build-out-'))
  try {
    build(source, out)

    const zipPath = join(out, 'album_V_0-1-0.zip')
    const entries = readZip(readFileSync(zipPath))
    const names = entries.map((entry) => entry.path)
    // The defect this pins: a Windows archiver writes `samples\series_NN.md`, and the installer
    // refuses any entry holding a backslash.
    assert.ok(names.includes('samples/series_NN.md'), names.join(', '))
    assert.equal(
      names.some((name) => name.includes('\\')),
      false,
      'no entry may use a backslash',
    )

    const manifest = JSON.parse(readFileSync(join(source, 'blueprint.json'), 'utf-8'))
    const readBack = JSON.parse(Buffer.from(entries.find((e) => e.path === 'blueprint.json').data))
    // The SOURCE folder is never written: the manifest the archive carries is the built one.
    assert.equal(manifest.contents, undefined)
    assert.ok(Array.isArray(readBack.contents))
    assert.equal(
      readBack.contents.some((entry) => entry.path === 'samples/series_NN.md'),
      true,
      'the sample is shipping content, so contents[] must list it',
    )

    // The installer's own check, run against the extracted archive: every declared byte matches.
    const extracted = join(out, 'extracted')
    for (const entry of entries) {
      const target = join(extracted, ...entry.path.split('/'))
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, entry.data)
    }
    const verdict = await verifyPackageContents(extracted, readBack)
    assert.equal(verdict.ok, true, JSON.stringify(verdict.problems))
  } finally {
    rmSync(source, { recursive: true, force: true })
    rmSync(out, { recursive: true, force: true })
  }
})

test('refuses a package with no sample instead of shipping unproven schema', () => {
  const source = makeSource({})
  const out = mkdtempSync(join(tmpdir(), 'bp-build-out-'))
  try {
    assert.throws(
      () => build(source, out),
      (error) => {
        const text = `${error.stdout ?? ''}${error.stderr ?? ''}`
        assert.match(text, /needs a sample/)
        return true
      },
    )
  } finally {
    rmSync(source, { recursive: true, force: true })
    rmSync(out, { recursive: true, force: true })
  }
})

test('refuses a sample that does not cover an option the schema declares', () => {
  const source = makeSource({ sample: '## NN Album: One\nslug:: one\nstate:: draft\n' })
  const out = mkdtempSync(join(tmpdir(), 'bp-build-out-'))
  try {
    assert.throws(
      () => build(source, out),
      (error) => {
        const text = `${error.stdout ?? ''}${error.stderr ?? ''}`
        assert.match(text, /does not cover the schema/)
        assert.match(text, /option 'published' never appears/)
        return true
      },
    )
  } finally {
    rmSync(source, { recursive: true, force: true })
    rmSync(out, { recursive: true, force: true })
  }
})
