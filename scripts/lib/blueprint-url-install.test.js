'use strict'

/**
 * scripts/lib/blueprint-url-install.test.js
 *
 * Installing a package from a URL (T6, S14-S18).
 *
 * The publisher contract this path reads is `versions.json`, the same document `status`
 * already reads: `<base>/versions.json`, last entry wins, `file` names the archive and
 * `digest` is its sha256. There is no remote instruction document — the installer is not
 * told *how* to install, it is told *what* to fetch and what it must hash to.
 *
 * A URL is not a second installer: the archive is fetched into a scratch file outside the
 * repository and handed to `installBlueprintFromFile`, so every byte promise the file path
 * makes is inherited rather than restated.
 *
 * Fixtures are built here with `node:zlib` instead of `blueprint-package.js`, which needs the
 * built `@cognnitive/nn-core`; the installer under test does not.
 */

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
const http = require('node:http')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { createHash } = require('node:crypto')
const { crc32, deflateRawSync } = require('node:zlib')

const { installBlueprintFromUrl, URL_INSTALL_NOTICE } = require('./blueprint-file-install.js')
const { readProvenance } = require('./blueprint-provenance.js')

let scratch
let blueprints
let downloads

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'nn-blueprint-url-'))
  blueprints = join(scratch, 'bluepriNNts')
  downloads = join(scratch, 'downloads')
})

afterEach(() => rmSync(scratch, { recursive: true, force: true }))

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
/** `versions.json` pins content as `sha256:<hex>`; `contents[]` keeps bare hex. */
const contentDigest = (bytes) => 'sha256:' + sha256(bytes)

/** A minimal deflate ZIP: what every archiver writes, not what the builder writes. */
function zip(files) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const [path, text] of Object.entries(files)) {
    const name = Buffer.from(path, 'utf8')
    const raw = Buffer.from(text, 'utf8')
    const packed = deflateRawSync(raw)
    const crc = crc32(raw)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(8, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(packed.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    locals.push(local, name, packed)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(8, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(packed.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, name)

    offset += 30 + name.length + packed.length
  }
  const directory = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, directory, end])
}

const readme = '# demo\n'

/** A package whose declared `contents[]` digests match its bytes. */
function packageBytes({ name = 'demo', version = 'V_0-1-0', spec = 'level: 2\n', digests } = {}) {
  const contents = digests || [
    { path: 'spec_NN.md', sha256: sha256(Buffer.from(spec, 'utf8')) },
    { path: 'README.md', sha256: sha256(Buffer.from(readme, 'utf8')) },
  ]
  const manifest = {
    name,
    version,
    format_version: 'V_0-5-0',
    license: 'MIT',
    contents,
  }
  return zip({
    'blueprint.json': JSON.stringify(manifest, null, 2) + '\n',
    'spec_NN.md': spec,
    'README.md': readme,
  })
}

/**
 * A publisher: serves `/versions.json` and each version's archive. `versions` are the entries
 * to declare; `archives` maps a `file` path to the bytes served there.
 */
function publish({ versions, archives = {}, versionsStatus = 200 }) {
  return new Promise((resolve) => {
    const seen = []
    const server = http.createServer((req, res) => {
      seen.push(req.url)
      if (req.url === '/versions.json') {
        res.writeHead(versionsStatus)
        res.end(versions === undefined ? 'not found' : JSON.stringify(versions))
        return
      }
      const body = archives[req.url]
      if (body === undefined) {
        res.writeHead(404)
        res.end('not found')
        return
      }
      res.writeHead(200, { 'Content-Type': 'application/zip' })
      res.end(body)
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

/** One publisher serving one good version. */
function publishOne(bytes, overrides = {}) {
  return publish({
    versions: {
      versions: [
        {
          version: 'V_0-1-0',
          tag: 'northwind-v0.1.0',
          file: 'northwind_V_0-1-0.zip',
          digest: contentDigest(bytes),
          ...overrides,
        },
      ],
    },
    archives: { '/northwind_V_0-1-0.zip': bytes },
  })
}

test('installs the latest version a URL publishes, and records that it came from a URL', async () => {
  const older = packageBytes({ version: 'V_0-0-9', spec: 'level: 1\n' })
  const latest = packageBytes({ version: 'V_0-1-0' })
  const server = await publish({
    versions: {
      versions: [
        { version: 'V_0-0-9', file: 'northwind_V_0-0-9.zip', digest: contentDigest(older) },
        { version: 'V_0-1-0', file: 'northwind_V_0-1-0.zip', digest: contentDigest(latest) },
      ],
    },
    archives: {
      '/northwind_V_0-0-9.zip': older,
      '/northwind_V_0-1-0.zip': latest,
    },
  })
  try {
    const result = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
    })
    assert.equal(result.ok, true, result.detail)
    assert.equal(result.name, 'demo')
    assert.equal(result.version, 'V_0-1-0')
    assert.equal(result.source, 'url')
    assert.equal(result.url, server.url)
    assert.equal(result.published_version, 'V_0-1-0')
    assert.match(result.archive_url, /northwind_V_0-1-0\.zip$/)
    assert.ok(!server.seen.includes('/northwind_V_0-0-9.zip'), 'only the latest')

    assert.ok(existsSync(join(blueprints, 'demo', 'spec_NN.md')))
    assert.ok(existsSync(join(blueprints, 'demo', 'README.md')))

    const provenance = readProvenance(blueprints, 'demo')
    assert.equal(provenance.entry.source, 'url')
    assert.equal(provenance.entry.version, 'V_0-1-0')
    assert.equal(provenance.entry.commit, null)
    // The package address is where it came from: recorded, so the unit can be linked to it.
    assert.equal(provenance.entry.distribution_url, server.url)
    assert.equal(provenance.entry.archive_digest, contentDigest(latest))
  } finally {
    await server.close()
  }
})

test('the downloaded archive does not survive the install and never lands in the repository', async () => {
  const server = await publishOne(packageBytes())
  try {
    const result = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
    })
    assert.equal(result.ok, true, result.detail)
    assert.ok(!existsSync(result.download), 'the scratch copy must be removed')
    assert.ok(!result.download.startsWith(process.cwd()), result.download)
    assert.ok(!result.download.startsWith(blueprints), result.download)
  } finally {
    await server.close()
  }
})

test('a digest that versions.json declares differently installs nothing and names the archive', async () => {
  const bytes = packageBytes()
  const server = await publishOne(bytes, { digest: 'sha256:' + '0'.repeat(64) })
  try {
    const result = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
    })
    assert.equal(result.ok, false)
    assert.equal(result.code, 'DIGEST_MISMATCH')
    assert.match(result.detail, /northwind_V_0-1-0\.zip/)
    assert.match(result.detail, /V_0-1-0/)
    assert.equal(existsSync(join(blueprints, 'demo')), false)
    assert.ok(!existsSync(result.download), 'a refused archive is removed too')
  } finally {
    await server.close()
  }
})

test('a file that fails its contents[] digest still names the file that failed', async () => {
  const bytes = packageBytes({
    digests: [
      { path: 'spec_NN.md', sha256: '0'.repeat(64) },
      { path: 'README.md', sha256: sha256(Buffer.from(readme, 'utf8')) },
    ],
  })
  const server = await publishOne(bytes)
  try {
    const result = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
    })
    assert.equal(result.ok, false)
    assert.equal(result.code, 'CONTENT_MISMATCH')
    assert.match(result.detail, /spec_NN\.md/)
    assert.equal(existsSync(join(blueprints, 'demo')), false)
  } finally {
    await server.close()
  }
})

test('an address with no versions.json is not installable as a package, and downloads nothing', async () => {
  const server = await publish({ versions: undefined, versionsStatus: 404 })
  try {
    const result = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
    })
    assert.equal(result.ok, false)
    assert.equal(result.code, 'NO_VERSIONS')
    assert.match(result.detail, /versions\.json/)
    assert.deepEqual(server.seen, ['/versions.json'], 'nothing else is fetched')
    assert.equal(existsSync(join(blueprints, 'demo')), false)
  } finally {
    await server.close()
  }
})

test('an entry that declares no digest is refused, and says where the loose archive goes', async () => {
  const bytes = packageBytes()
  const server = await publishOne(bytes, { digest: undefined })
  try {
    const result = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
    })
    assert.equal(result.ok, false)
    assert.equal(result.code, 'NOT_COMPLIANT')
    assert.match(result.detail, /--blueprint-file/)
    assert.ok(!server.seen.includes('/northwind/northwind_V_0-1-0.zip'), 'nothing is downloaded')
    assert.equal(existsSync(join(blueprints, 'demo')), false)
  } finally {
    await server.close()
  }
})

test('refuses anything that is not http(s) before touching the network', async () => {
  for (const url of ['file:///etc/passwd', 'ftp://example.test/x.zip', 'northwind.zip', '']) {
    const result = await installBlueprintFromUrl({
      url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
    })
    assert.equal(result.ok, false, url)
    assert.equal(result.code, 'UNSUPPORTED_URL', url)
  }
})

test('an entry pinned by commit is still readable: the old path is not broken (T6)', async () => {
  const commit = 'a'.repeat(40)
  const fetched = await require('./blueprint-provenance.js').fetchPublishedVersions(
    'https://example.test/pkg',
    {
      fetchString: async () =>
        JSON.stringify({
          versions: [
            { version: 'V_0-1-0', tag: 'v0.1.0', commit },
            { version: 'V_0-2-0', file: 'x.zip', digest: contentDigest(Buffer.from('x')) },
          ],
        }),
    },
  )
  assert.equal(fetched.ok, true)
  assert.equal(fetched.versions[0].commit, commit)
  assert.equal(fetched.versions[1].digest, contentDigest(Buffer.from('x')))
})

test('the third-party notice is the maintainer sentence, not a paraphrase', () => {
  assert.equal(
    URL_INSTALL_NOTICE,
    'this blueprint is NOT official from Cognitive. Cognitive is not liable for blueprints published by third parties.',
  )
})

test('plain http is refused for anything but a loopback address, before any request', async () => {
  for (const url of ['http://example.test/pkg', 'http://10.0.0.5/pkg']) {
    const result = await installBlueprintFromUrl({
      url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
    })
    assert.equal(result.ok, false, url)
    assert.equal(result.code, 'UNSUPPORTED_URL', url)
    assert.match(result.detail, /https/, url)
  }
  assert.equal(existsSync(join(blueprints, 'demo')), false)
})

test('the version installed is the highest one that verifies, whatever order versions.json lists', async () => {
  const older = packageBytes({ version: 'V_0-1-0', spec: 'level: 1\n' })
  const newer = packageBytes({ version: 'V_0-2-0' })
  const server = await publish({
    versions: {
      // Newest first: "the last entry" would pick the older one.
      versions: [
        { version: 'V_0-2-0', file: 'northwind_V_0-2-0.zip', digest: contentDigest(newer) },
        { version: 'V_0-1-0', file: 'northwind_V_0-1-0.zip', digest: contentDigest(older) },
      ],
    },
    archives: { '/northwind_V_0-1-0.zip': older, '/northwind_V_0-2-0.zip': newer },
  })
  try {
    const result = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
    })
    assert.equal(result.ok, true, result.detail)
    assert.equal(result.version, 'V_0-2-0')
    assert.equal(result.published_version, 'V_0-2-0')
    assert.equal(readProvenance(blueprints, 'demo').entry.version, 'V_0-2-0')
    // One archive, fetched once: verification and install share the same bytes.
    assert.deepEqual(
      server.seen.filter((p) => p.endsWith('.zip')),
      ['/northwind_V_0-2-0.zip'],
    )
  } finally {
    await server.close()
  }
})

test('a URL install refuses to replace a unit installed from another origin unless told to', async () => {
  // An official install: recorded by the catalog path, with no `source`.
  mkdirSync(join(blueprints, 'demo'), { recursive: true })
  writeFileSync(join(blueprints, 'demo', 'spec_NN.md'), 'official\n')
  writeFileSync(
    join(blueprints, '.blueprint-lock.json'),
    JSON.stringify({
      format_version: 1,
      blueprints: {
        demo: {
          version: 'V_0-9-0',
          tag: 'blueprints-v0.9.0',
          commit: 'a'.repeat(40),
          distribution_url: 'https://raw.githubusercontent.com/o/r/main/bp/demo',
          digests: {},
        },
      },
    }),
  )
  const server = await publishOne(packageBytes())
  try {
    const refused = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
    })
    assert.equal(refused.ok, false)
    assert.equal(refused.code, 'WOULD_REPLACE')
    assert.match(refused.detail, /--replace/)
    assert.equal(readFileSync(join(blueprints, 'demo', 'spec_NN.md'), 'utf8'), 'official\n')
    assert.equal(readProvenance(blueprints, 'demo').entry.version, 'V_0-9-0')

    const replaced = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
      replace: true,
    })
    assert.equal(replaced.ok, true, replaced.detail)
    assert.equal(readFileSync(join(blueprints, 'demo', 'spec_NN.md'), 'utf8'), 'level: 2\n')
    assert.equal(readProvenance(blueprints, 'demo').entry.source, 'url')
  } finally {
    await server.close()
  }
})

test('re-installing from the same address replaces without asking', async () => {
  const server = await publishOne(packageBytes())
  try {
    const options = { url: server.url, blueprintsDir: blueprints, downloadsDir: downloads }
    assert.equal((await installBlueprintFromUrl(options)).ok, true)
    const again = await installBlueprintFromUrl(options)
    assert.equal(again.ok, true, again.detail)
  } finally {
    await server.close()
  }
})

test("an index that lists only another package's archives installs nothing", async () => {
  // `northwind_V_0-1-0.zip` is the name `generate` gives a northwind archive: not demo's.
  const server = await publishOne(packageBytes())
  try {
    const result = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
      expectedName: 'demo',
    })
    assert.equal(result.ok, false)
    assert.equal(result.code, 'PACKAGE_MISMATCH')
    assert.match(result.detail, /northwind_V_0-1-0\.zip/)
    assert.equal(existsSync(join(blueprints, 'demo')), false)
  } finally {
    await server.close()
  }
})

test('a package whose manifest names another unit than the one asked for installs nothing', async () => {
  // A file name that does not follow `<slug>_<version>.zip` says nothing about its package, so
  // the manifest inside the archive is what refuses it.
  const bytes = packageBytes({ name: 'business' })
  const server = await publish({
    versions: {
      versions: [{ version: 'V_0-1-0', file: 'package.zip', digest: contentDigest(bytes) }],
    },
    archives: { '/package.zip': bytes },
  })
  try {
    const result = await installBlueprintFromUrl({
      url: server.url,
      blueprintsDir: blueprints,
      downloadsDir: downloads,
      expectedName: 'demo',
    })
    assert.equal(result.ok, false)
    assert.equal(result.code, 'NAME_MISMATCH')
    assert.match(result.detail, /business/)
    assert.equal(existsSync(join(blueprints, 'business')), false)
    assert.equal(existsSync(join(blueprints, 'demo')), false)
  } finally {
    await server.close()
  }
})
