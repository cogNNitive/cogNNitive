'use strict'

/**
 * scripts/lib/blueprint-package-seam.test.js
 *
 * The two seams the package/distribution PoC measured and the suite did not cross:
 *
 *   1. builder -> installer: the archive and the published tree the builder writes
 *      (`writePackageArtifacts` + `zipPackage` + `renderPublishedTree`) install through the
 *      real URL installer, and the files that land are the files that were shipped.
 *   2. channel -> installer: a channel entry whose `versions.json` pins by digest resolves,
 *      and the bytes that resolution verified are the bytes that get installed.
 *
 * Each half was already tested alone; these tests join them. Both are regression tests
 * against today's code — the digest-pinned channel failure the PoC reproduced (a resolver
 * that dropped `downloadFile`) was fixed in #1119, merged as #1138.
 */

const { test, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require('node:fs')
const http = require('node:http')
const { tmpdir } = require('node:os')
const { dirname, join } = require('node:path')

const {
  archiveNameFor,
  digestOfArchive,
  renderPublishedTree,
  writePackageArtifacts,
  zipPackage,
} = require('./blueprint-package.js')
const { installBlueprintFromUrl } = require('./blueprint-file-install.js')
const { resolveBlueprintInChannels } = require('./blueprint-channels.js')
const { readProvenance } = require('./blueprint-provenance.js')

let scratch
let blueprints

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'nn-blueprint-seam-'))
  blueprints = join(scratch, 'bluepriNNts')
})

afterEach(() => rmSync(scratch, { recursive: true, force: true }))

/** The authored content of the package; the emitter adds `blueprint.json` and `README.md`. */
const PACKAGE_FILES = {
  'spec_NN.md': '---\nlevel: 2\n---\n\n# Demo blueprint\n',
  'procedures/a_procedures_NN.md': '# Procedure a\n\nstep:: do the thing\n',
}

/** The authored files every emitted manifest must vouch for. */
const AUTHORED = ['spec_NN.md', 'procedures/a_procedures_NN.md']

function buildPackage(root, { name = 'demo', version = 'V_0-1-0' } = {}) {
  for (const [rel, body] of Object.entries(PACKAGE_FILES)) {
    const file = join(root, rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, body, 'utf-8')
  }
  writeFileSync(
    join(root, 'blueprint.json'),
    JSON.stringify(
      {
        name,
        version,
        format_version: 'V_0-5-0',
        license: 'MIT',
        author: { name: 'Seam Fixture' },
        public: { tagline: 'A package the builder emits' },
      },
      null,
      2,
    ) + '\n',
    'utf-8',
  )
  return root
}

/**
 * Runs the real emitter over `packageDir` and lays its output out the way a static host
 * publishes it: `versions.json` and the archive beside it.
 */
async function emitAndPublish(packageDir, publishDir) {
  const { manifest } = await writePackageArtifacts(packageDir)
  mkdirSync(publishDir, { recursive: true })

  const archiveName = archiveNameFor(manifest.name, manifest.version)
  const archivePath = join(publishDir, archiveName)
  await zipPackage(packageDir, archivePath, { exclude: [archiveName] })
  const digest = await digestOfArchive(archivePath)

  const tree = renderPublishedTree({
    name: manifest.name,
    versions: [{ version: manifest.version, digest }],
  })
  for (const [rel, body] of Object.entries(tree.files)) {
    writeFileSync(join(publishDir, rel), body, 'utf-8')
  }
  return {
    manifest,
    archiveName,
    digest,
    versions: JSON.parse(tree.files['versions.json']),
  }
}

/** A static publisher over a directory, on loopback: no credentials, no real remote. */
function publish(dir) {
  const seen = []
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent(String(req.url || '/').split('?')[0]).replace(/^\/+/, '')
      seen.push('/' + rel)
      try {
        const body = readFileSync(join(dir, rel))
        res.writeHead(200, {
          'Content-Type': rel.endsWith('.json') ? 'application/json' : 'application/octet-stream',
        })
        res.end(body)
      } catch (_) {
        res.writeHead(404)
        res.end('not found')
      }
    })
    server.listen(0, '127.0.0.1', () =>
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        seen,
        close: () => new Promise((r) => server.close(r)),
      }),
    )
  })
}

/**
 * The bytes that matter are the ones the manifest vouches for. The installer lands exactly
 * the paths `contents[]` lists, byte for byte, and drops the README when no entry lists it.
 * Reading the list from the installed manifest keeps this honest without pinning which
 * generated files the emitter lists (README was added to `contents[]` after this suite).
 *
 * @returns {string[]} the listed paths, after checking them against the disk
 */
function assertContentsMatchDisk(installedDir, packageDir) {
  const manifest = JSON.parse(readFileSync(join(installedDir, 'blueprint.json'), 'utf-8'))
  const listed = manifest.contents.map((entry) => entry.path)

  for (const rel of AUTHORED) {
    assert.ok(listed.includes(rel), `${rel} must be vouched for by contents[]`)
  }
  for (const rel of listed) {
    const installed = readFileSync(join(installedDir, rel))
    const declared = manifest.contents.find((entry) => entry.path === rel).sha256
    assert.equal(createHash('sha256').update(installed).digest('hex'), declared, rel)
    assert.deepEqual(
      installed,
      readFileSync(join(packageDir, rel)),
      `${rel} must install unchanged`,
    )
  }

  // `blueprint.json` is the manifest itself: it lands unchanged, outside `contents[]`.
  assert.deepEqual(
    readFileSync(join(installedDir, 'blueprint.json')),
    readFileSync(join(packageDir, 'blueprint.json')),
    'blueprint.json must install unchanged',
  )
  // README is a render: it is installed exactly when `contents[]` vouches for it.
  assert.equal(existsSync(join(installedDir, 'README.md')), listed.includes('README.md'))
  return listed
}

test('the archive the builder emits installs from its published URL, byte for byte', async () => {
  const packageDir = buildPackage(join(scratch, 'source', 'demo'))
  const published = await emitAndPublish(packageDir, join(scratch, 'published'))
  const server = await publish(join(scratch, 'published'))

  try {
    const installed = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: join(scratch, 'downloads'),
    })

    assert.equal(installed.ok, true, installed.detail)
    assert.equal(installed.name, 'demo')
    assert.equal(installed.version, published.manifest.version)
    assert.equal(installed.published_version, published.manifest.version)
    assert.equal(installed.archive_url, `${server.url}/${published.archiveName}`)

    // The pin the builder wrote is the pin the installer verified: one archive, one digest.
    assert.equal(published.versions.versions.at(-1).digest, 'sha256:' + published.digest)

    const installedDir = join(blueprints, 'demo')
    assertContentsMatchDisk(installedDir, packageDir)

    const provenance = readProvenance(blueprints, 'demo').entry
    assert.equal(provenance.source, 'url')
    assert.equal(provenance.distribution_url, server.url)
    assert.equal(provenance.archive_digest, 'sha256:' + published.digest)
  } finally {
    await server.close()
  }
})

test('a channel entry pinned to a digest resolves, and installs the bytes it verified', async () => {
  const packageDir = buildPackage(join(scratch, 'source', 'demo'), { version: 'V_0-2-0' })
  const channelPath = 'owner/repo/main/iNNfo/specs/bluepriNNts'
  const unitDir = join(scratch, 'channel', ...channelPath.split('/'), 'demo')
  const published = await emitAndPublish(packageDir, unitDir)
  const server = await publish(join(scratch, 'channel'))
  const channelUrl = `${server.url}/${channelPath}`
  const archiveUrl = `${channelUrl}/demo/${published.archiveName}`

  // The resolver is given both halves of the publisher contract. A digest entry is proven
  // by hashing the archive, so the downloader handed in here is the one that must be used:
  // a resolver that drops it would fall back to the real client, not to these bytes.
  const fetched = []
  const downloaded = []
  const deps = {
    fetchString: async (url) => {
      fetched.push(url)
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Failed to fetch ${url}, status: ${response.status}`)
      return response.text()
    },
    downloadFile: async (url, dest) => {
      downloaded.push(url)
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Failed to download ${url}, status: ${response.status}`)
      writeFileSync(dest, Buffer.from(await response.arrayBuffer()))
    },
  }

  try {
    const resolved = await resolveBlueprintInChannels(
      { name: 'demo', channels: [{ name: 'probe', distribution_url: channelUrl }] },
      deps,
    )

    assert.equal(resolved.ok, true, JSON.stringify(resolved.tried))
    assert.equal(resolved.channel.name, 'probe')
    assert.equal(resolved.distribution_url, `${channelUrl}/demo`)
    assert.equal(resolved.entry.version, 'V_0-2-0')
    assert.equal(resolved.entry.commit, undefined)
    assert.equal(resolved.entry.digest, 'sha256:' + published.digest)
    // The injected downloader did the verification; nothing else fetched the archive.
    assert.deepEqual(downloaded, [archiveUrl])
    assert.ok(fetched.includes(`${channelUrl}/demo/versions.json`), fetched.join(', '))

    const installed = await installBlueprintFromUrl({
      url: resolved.distribution_url,
      blueprintsDir: blueprints,
      source: 'channel',
      expectedName: 'demo',
      resolved: {
        entry: resolved.entry,
        archive: resolved.archive,
        archiveUrl: resolved.archive_url,
      },
    })

    assert.equal(installed.ok, true, installed.detail)
    assert.equal(installed.source, 'channel')
    assert.equal(installed.version, 'V_0-2-0')

    // The bytes that were hashed are the bytes that landed: the archive is never fetched twice.
    assert.deepEqual(downloaded, [archiveUrl])
    const installedDir = join(blueprints, 'demo')
    assertContentsMatchDisk(installedDir, packageDir)

    const provenance = readProvenance(blueprints, 'demo').entry
    assert.equal(provenance.source, 'channel')
    assert.equal(provenance.distribution_url, resolved.distribution_url)
    assert.equal(provenance.archive_digest, 'sha256:' + published.digest)
  } finally {
    await server.close()
  }
})
