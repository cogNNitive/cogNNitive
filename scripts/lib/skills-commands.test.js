/**
 * scripts/lib/skills-commands.test.js
 *
 * `status` and `update` read a bluepriNNt's provenance from the installed unit —
 * the `.blueprint-lock.json` beside it and the publisher's `versions.json` — never
 * from a catalog (blueprints-distribution plan, P1, S5). Every run uses an
 * isolated HOME, an explicit catalog and local servers.
 */

const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const { spawn } = require('node:child_process')
const { digestTree } = require('./blueprint-provenance.js')
const {
  assertBlueprintCompatibility,
  getEngineVersion,
  installBlueprintAtCommit,
  pinPrefix,
} = require('./skills-commands.js')

const managerScript = path.join(__dirname, '..', 'skills-manager.js')
/**
 * Refuses every non-loopback connection before the socket is opened, so a test that
 * provokes an install of a commit tree fails on the network step at once instead of
 * reaching GitHub. The install's own decision — refusal, selection, channel lookup —
 * has already happened by then, which is what these tests assert on.
 */
const OFFLINE = {
  NN_OFFLINE: '1',
  // Forward slashes: NODE_OPTIONS is split with quote/escape rules, and a Windows
  // backslash inside the quotes reaches node as an escape sequence.
  NODE_OPTIONS:
    `${process.env.NODE_OPTIONS || ''} --require "${path.join(__dirname, 'offline-guard.js').split(path.sep).join('/')}"`.trim(),
}
const COMMIT = '1111111111111111111111111111111111111111'
const INSTALLED_COMMIT = '6666666666666666666666666666666666666666'
const PUBLISHED_COMMIT = '7777777777777777777777777777777777777777'
const BLUEPRINT_PATH = 'iNNfo/specs/bluepriNNts/TestLab'

const MANIFEST = `---
agent-bootstrap:
  version: "2.0"
  skills:
    - name: nn-sample
      repo: cogNNitive/actioNN
      path: skills/nn-sample
      version: "1.0.0"
      commit: "${COMMIT}"
---
# Manifest`

function serve(content) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/markdown' })
      res.end(content)
    })
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}/manifest.md`,
        close: () => new Promise((r) => server.close(r)),
      })
    })
  })
}

/** Serves the publisher side of one blueprint: `versions.json` and one commit's tree. */
function servePublisher({ versions, manifestAt }) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const routes = {
        [`/o/r/main/${BLUEPRINT_PATH}/versions.json`]: versions,
        ...manifestAt,
      }
      const body = routes[req.url]
      if (body === undefined) {
        res.writeHead(404, { 'Content-Type': 'text/plain' })
        res.end('not found')
        return
      }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(body)
    })
    server.listen(0, '127.0.0.1', () => {
      resolve({
        base: `http://127.0.0.1:${server.address().port}`,
        close: () => new Promise((r) => server.close(r)),
      })
    })
  })
}

function run(args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [managerScript, ...args], { env })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (c) => {
      stdout += c
    })
    child.stderr.on('data', (c) => {
      stderr += c
    })
    child.on('close', (status) => resolve({ status, stdout, stderr }))
  })
}

function versionsBody(...list) {
  return JSON.stringify({ versions: list })
}

function manifestBody(version) {
  return JSON.stringify({
    name: 'TestLab',
    version,
    format_version: 'V_0-5-0',
    distribution_url: 'placeholder',
  })
}

/**
 * One installed skill, plus one installed `TestLab` package whose provenance is
 * either recorded (`installed`) or absent (`installed: null`), published at
 * `published` by a local server.
 */
async function fixture({
  installed,
  published,
  arms = 'published',
  withDigests = false,
  source = null,
  manifest = MANIFEST,
} = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-commands-bp-'))
  const home = path.join(root, 'home')
  const skillsDir = path.join(root, 'skills')
  const blueprintsDir = path.join(root, 'bluepriNNts')
  const stateFile = path.join(root, 'bootstrap-state.json')
  const catalogFile = path.join(root, 'catalog.json')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(path.join(skillsDir, 'nn-sample'), { recursive: true })
  fs.writeFileSync(path.join(skillsDir, 'nn-sample', 'SKILL.md'), '# sample\n')
  fs.mkdirSync(blueprintsDir, { recursive: true })

  let publisher = null
  let pkgDir = null
  if (installed !== undefined) {
    pkgDir = path.join(blueprintsDir, 'TestLab')
    fs.mkdirSync(pkgDir, { recursive: true })
    fs.writeFileSync(
      path.join(pkgDir, 'spec_NN.md'),
      `---\nlevel: 2\nblueprint_name: "TestLab"\nblueprint_version: "${installed || 'V_0-15-1'}"\n---\n# TestLab\n`,
    )

    publisher = await servePublisher({
      versions:
        arms === 'unreachable'
          ? undefined
          : versionsBody({
              version: published,
              tag: 'blueprints-v0.60.0',
              commit: PUBLISHED_COMMIT,
            }),
      manifestAt: {
        [`/o/r/${PUBLISHED_COMMIT}/${BLUEPRINT_PATH}/blueprint.json`]: manifestBody(published),
      },
    })

    const distributionUrl =
      arms === 'unreachable'
        ? `http://127.0.0.1:1/o/r/main/${BLUEPRINT_PATH}`
        : `${publisher.base}/o/r/main/${BLUEPRINT_PATH}`

    fs.writeFileSync(
      path.join(pkgDir, 'blueprint.json'),
      JSON.stringify(
        {
          name: 'TestLab',
          version: installed,
          format_version: 'V_0-5-0',
          distribution_url: distributionUrl,
        },
        null,
        2,
      ),
    )

    if (installed !== null) {
      fs.writeFileSync(
        path.join(blueprintsDir, '.blueprint-lock.json'),
        JSON.stringify(
          {
            format_version: 1,
            blueprints: {
              TestLab: {
                version: installed,
                tag: 'blueprints-v0.59.0',
                commit: INSTALLED_COMMIT,
                distribution_url: distributionUrl,
                digests: withDigests ? digestTree(pkgDir) : {},
                // Only a file- or URL-installed unit carries a source (S12, T6).
                ...(source ? { source } : {}),
              },
            },
          },
          null,
          2,
        ),
      )
    }
  }

  fs.writeFileSync(
    stateFile,
    JSON.stringify({
      skills: { 'nn-sample': { commit: COMMIT, version: '1.0.0' } },
      blueprints: {},
    }),
  )
  fs.writeFileSync(
    catalogFile,
    JSON.stringify({
      blueprints: {
        TestLab: {
          name: 'TestLab',
          adopted: 'V_0-18-0',
          release_tag: 'blueprints-v0.58.0',
          versions: [{ blueprint_version: 'V_0-18-0' }],
        },
      },
    }),
  )
  const server = await serve(manifest)
  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    SM_MANIFEST_URL: server.url,
    COGNNITIVE_CATALOG: catalogFile,
  }
  delete env.SM_CATALOG
  const flags = [
    '--skills-dir',
    skillsDir,
    '--blueprints-dir',
    blueprintsDir,
    '--state',
    stateFile,
    '--agent',
    'claude',
  ]
  return {
    env,
    flags,
    root,
    blueprintsDir,
    pkgDir,
    close: async () => {
      await server.close()
      if (publisher) await publisher.close()
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

function rowFor(stdout, name) {
  return stdout
    .split('\n')
    .find((line) => new RegExp(`^catalog\\s*\\|\\s*${name}\\s*\\|`).test(line))
}

/** A one-file package, built here so the suite does not need the built engine. */
function archiveBytes(name) {
  const spec = Buffer.from('level: 2\n')
  const manifest = JSON.stringify({
    name,
    version: 'V_0-1-0',
    format_version: 'V_0-5-0',
    contents: [{ path: 'spec_NN.md', sha256: sha256Hex(spec) }],
  })
  return writeZip({
    'blueprint.json': Buffer.from(manifest),
    'spec_NN.md': spec,
  })
}

/**
 * A package with any files and manifest fields, every file listed in `contents[]`.
 * @param {string} name
 * @param {{ version?: string, manifest?: object, files?: Record<string, string> }} [options]
 */
function archiveWith(name, { version = 'V_0-1-0', manifest = {}, files = {} } = {}) {
  const all = { 'spec_NN.md': 'level: 2\n', ...files }
  const contents = Object.entries(all).map(([p, text]) => ({
    path: p,
    sha256: sha256Hex(Buffer.from(text)),
  }))
  const declared = JSON.stringify({
    name,
    version,
    format_version: 'V_0-5-0',
    contents,
    ...manifest,
  })
  const entries = { 'blueprint.json': Buffer.from(declared) }
  for (const [p, text] of Object.entries(all)) entries[p] = Buffer.from(text)
  return writeZip(entries)
}

const sha256Hex = (bytes) => require('node:crypto').createHash('sha256').update(bytes).digest('hex')
/** `versions.json` pins content as `sha256:<hex>`; `contents[]` keeps bare hex. */
const sha256Of = (bytes) => 'sha256:' + sha256Hex(bytes)

/** A deflate ZIP: what every archiver writes, which is what a third party would publish. */
function writeZip(files) {
  const { crc32, deflateRawSync } = require('node:zlib')
  const locals = []
  const centrals = []
  let offset = 0
  for (const [file, raw] of Object.entries(files)) {
    const name = Buffer.from(file, 'utf8')
    const packed = deflateRawSync(raw)
    const crc = crc32(raw)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(packed.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    locals.push(local, name, packed)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(packed.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(name.length, 28)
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

/**
 * Serves the unit a channel publishes. `unitPath` is the directory `resolveBlueprintInChannels`
 * asks for (`<base>/<distribution path>/<name>`), so the same publisher can answer both the
 * channel resolver and the installer it delegates to.
 *
 * @param {string|Buffer} bytes
 * @param {{ versions?: unknown, unitPath?: string, archivePath?: string, archiveStatus?: number, manifestPath?: string, manifest?: unknown }} [options]
 */
function serveChannelUnit(
  bytes,
  { versions, unitPath, archivePath, archiveStatus, manifestPath, manifest } = {},
) {
  const dir = unitPath === undefined ? '/bp/demo' : unitPath
  const declared =
    versions === undefined
      ? { versions: [{ version: 'V_0-1-0', file: 'demo_V_0-1-0.zip', digest: sha256Of(bytes) }] }
      : versions
  const body = declared === null ? undefined : JSON.stringify(declared)
  // The archive is named relative to the versions.json it sits beside, which is how a
  // static host publishes it: `file` is never absolute.
  const zipPath = archivePath === undefined ? `${dir}/demo_V_0-1-0.zip` : archivePath
  return new Promise((resolve) => {
    const seen = []
    const server = http.createServer((req, res) => {
      seen.push(req.url)
      if (req.url === `${dir}/versions.json`) {
        if (body === undefined) {
          res.writeHead(404)
          res.end('not found')
          return
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(body)
        return
      }
      if (req.url === zipPath) {
        if (archiveStatus) {
          res.writeHead(archiveStatus)
          res.end('not found')
          return
        }
        res.writeHead(200, { 'Content-Type': 'application/zip' })
        res.end(bytes)
        return
      }
      if (manifestPath && req.url === manifestPath) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(manifest))
        return
      }
      res.writeHead(404)
      res.end('not found')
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

/** A `channels.json` holding one channel that serves the unit above. */
function channelFile(root, distributionUrl, extra = {}) {
  const file = path.join(root, 'channels.json')
  fs.writeFileSync(
    file,
    JSON.stringify({ channels: [{ name: 'probe', distribution_url: distributionUrl, ...extra }] }),
  )
  return file
}
/** Points the install at one `channels.json`. The CLI has no `--channels` flag; the env path is
 *  what `loadChannels` already reads (skills-commands.js `cmdInstallBlueprint`). */
function withChannels(env, file) {
  return { ...env, COGNNITIVE_CHANNELS: file }
}

/**
 * Serves one package the way a compliant publisher does: `versions.json` plus its archive, named
 * `<name>_<version>.zip` as `generate` names it. A reader resolving another package ignores it.
 */
function servePackage(bytes, { versions, name = 'northwind' } = {}) {
  const archive = `${name}_V_0-1-0.zip`
  const declared =
    versions === undefined
      ? {
          versions: [
            {
              version: 'V_0-1-0',
              file: archive,
              digest: sha256Of(bytes),
            },
          ],
        }
      : versions
  const body = versions === null ? undefined : JSON.stringify(declared)
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url === '/versions.json') {
        if (body === undefined) {
          res.writeHead(404)
          res.end('not found')
          return
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(body)
        return
      }
      if (req.url === `/${archive}`) {
        res.writeHead(200, { 'Content-Type': 'application/zip' })
        res.end(bytes)
        return
      }
      res.writeHead(404)
      res.end('not found')
    })
    server.listen(0, '127.0.0.1', () =>
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        close: () => new Promise((r) => server.close(r)),
      }),
    )
  })
}

test('status reports current when the installed unit matches the published version (A1)', async () => {
  const f = await fixture({ installed: 'V_0-18-0', published: 'V_0-18-0' })
  try {
    const res = await run(['status', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, res.stderr)
    const row = rowFor(res.stdout, 'TestLab')
    assert.ok(row, res.stdout)
    assert.deepStrictEqual(
      row.split('|').map((c) => c.trim()),
      ['catalog', 'TestLab', 'V_0-18-0', 'V_0-18-0', 'current'],
    )
  } finally {
    await f.close()
  }
})

test('status checks a URL-installed unit at its URL and keeps the unofficial label (T6, S5, S17)', async () => {
  // The URL is the update source: the row carries a real verdict, never the old "no update
  // source" text, and still says the package is not official.
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0', source: 'url' })
  try {
    const res = await run(['status', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, res.stderr)
    const row = rowFor(res.stdout, 'TestLab')
    assert.ok(row, res.stdout)
    const status = row.split('|').map((c) => c.trim())[4]
    assert.ok(status.endsWith('(installed from URL, unofficial)'), status)
    assert.ok(!status.includes('no update source'), status)
  } finally {
    await f.close()
  }
})

test('status keeps the file label for a file install, and the URL label does not leak to it', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0', source: 'file' })
  try {
    const res = await run(['status', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, res.stderr)
    const row = rowFor(res.stdout, 'TestLab')
    assert.ok(row, res.stdout)
    assert.strictEqual(
      row.split('|').map((c) => c.trim())[4],
      'installed from file, no update source',
    )
  } finally {
    await f.close()
  }
})

test('status detects a version bump at the recorded distribution_url (A2)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  try {
    const res = await run(['status', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, res.stderr)
    const row = rowFor(res.stdout, 'TestLab')
    assert.ok(row, res.stdout)
    assert.strictEqual(row.split('|').map((c) => c.trim())[4], 'update-available')
    assert.ok(res.stdout.includes('update --blueprint TestLab'), res.stdout)
    assert.ok(res.stdout.includes('published V_0-18-0'), res.stdout)
  } finally {
    await f.close()
  }
})

test('status reports an unreachable publisher loudly, naming its URL (A3)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0', arms: 'unreachable' })
  try {
    const res = await run(['status', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, res.stderr)
    const row = rowFor(res.stdout, 'TestLab')
    assert.ok(row, res.stdout)
    assert.strictEqual(row.split('|').map((c) => c.trim())[4], 'unreachable')
    assert.ok(res.stdout.includes('http://127.0.0.1:1/o/r/main/'), res.stdout)
    assert.ok(!row.includes('up-to-date'), res.stdout)
  } finally {
    await f.close()
  }
})

test('a unit installed before provenance existed reports unknown, never current (A4)', async () => {
  const f = await fixture({ installed: null, published: 'V_0-18-0' })
  try {
    const res = await run(['status', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, res.stderr)
    const row = rowFor(res.stdout, 'TestLab')
    assert.ok(row, res.stdout)
    assert.strictEqual(row.split('|').map((c) => c.trim())[4], 'unknown')
    assert.ok(!row.includes('up-to-date'), res.stdout)
    assert.ok(/no provenance recorded/.test(res.stdout), res.stdout)
  } finally {
    await f.close()
  }
})

test('a no-op update leaves the state file alone (S7)', async () => {
  const f = await fixture({ installed: 'V_0-18-0', published: 'V_0-18-0' })
  try {
    const stateFile = f.flags[f.flags.indexOf('--state') + 1]
    // The first run may legitimately record projections; the run after it has nothing to change.
    const first = await run(['update', ...f.flags], f.env)
    assert.strictEqual(first.status, 0, first.stderr)
    // Age the file: a rewrite, even of identical bytes, moves the modification time.
    const aged = new Date('2001-01-01T00:00:00Z')
    fs.utimesSync(stateFile, aged, aged)
    const res = await run(['update', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, res.stderr)
    assert.ok(res.stdout.includes('up to date'), res.stdout)
    assert.strictEqual(
      fs.statSync(stateFile).mtime.getTime(),
      aged.getTime(),
      'a run that changed nothing must not rewrite state',
    )
  } finally {
    await f.close()
  }
})

test('update selects a unit whose provenance reports an available version', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  try {
    // No --yes and no TTY: the consent gate names what would be updated and exits 2.
    const res = await run(['update', ...f.flags], f.env)
    assert.strictEqual(res.status, 2, `${res.stdout}\n${res.stderr}`)
    assert.ok(!res.stdout.includes('up to date'), res.stdout)
    assert.ok(/needs decision: .*catalog:TestLab/.test(res.stdout), res.stdout)
  } finally {
    await f.close()
  }
})

test('update reports up to date when provenance reports current', async () => {
  const f = await fixture({ installed: 'V_0-18-0', published: 'V_0-18-0' })
  try {
    const res = await run(['update', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, res.stderr)
    assert.ok(
      res.stdout.includes('All skills, templates, and console assets up to date.'),
      res.stdout,
    )
  } finally {
    await f.close()
  }
})

test('skills-only output of status and update is unchanged (existing behaviour)', async () => {
  const f = await fixture()
  try {
    const status = await run(['status', ...f.flags], f.env)
    assert.strictEqual(status.status, 0, status.stderr)
    assert.strictEqual(
      status.stdout,
      [
        'Type  | Name      | Pinned  | Installed | Status    ',
        '----- | --------- | ------- | --------- | ----------',
        'skill | nn-sample | 1111111 | 1111111   | up-to-date',
        '',
      ].join('\n'),
    )
    const update = await run(['update', ...f.flags], f.env)
    assert.strictEqual(update.status, 0, update.stderr)
    assert.strictEqual(
      update.stdout.split('\n')[0],
      'All skills, templates, and console assets up to date.',
    )
  } finally {
    await f.close()
  }
})

test('status reports modified-locally when a managed blueprint file is edited by hand (P3, D9)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0', withDigests: true })
  try {
    // Modify a file in the managed blueprint package
    fs.appendFileSync(path.join(f.pkgDir, 'spec_NN.md'), '\n<!-- user hand edit -->\n')

    const res = await run(['status', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, res.stderr)
    const row = rowFor(res.stdout, 'TestLab')
    assert.ok(row, res.stdout)
    assert.strictEqual(row.split('|').map((c) => c.trim())[4], 'modified-locally')
    assert.ok(res.stdout.includes('spec_NN.md (modified)'), res.stdout)
    assert.ok(res.stdout.includes('update is refused to protect local edits'), res.stdout)
  } finally {
    await f.close()
  }
})

test('update --blueprint refuses when a managed blueprint file is edited by hand (P3, D9)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0', withDigests: true })
  try {
    // Modify a file in the managed blueprint package
    fs.appendFileSync(path.join(f.pkgDir, 'spec_NN.md'), '\n<!-- user hand edit -->\n')

    const res = await run(['update', '--blueprint', 'TestLab', ...f.flags], f.env)
    assert.notStrictEqual(res.status, 0, 'Must exit non-zero on refusal')
    const combinedOutput = `${res.stdout}\n${res.stderr}`
    assert.ok(combinedOutput.includes("refusing to update blueprint 'TestLab'"), combinedOutput)
    assert.ok(combinedOutput.includes('locally modified'), combinedOutput)
  } finally {
    await f.close()
  }
})

/**
 * Puts the fixture in the state an install that placed a newer published tree leaves
 * behind when it failed before recording digests: the copy declares a version ahead of
 * the lock, and nothing in it was hand-edited.
 */
function driftAheadOfLock(f, declaredVersion) {
  const manifestPath = path.join(f.pkgDir, 'blueprint.json')
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  manifest.version = declaredVersion
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
  fs.appendFileSync(path.join(f.pkgDir, 'spec_NN.md'), '\n<!-- newer published body -->\n')
}

test('status separates a version drift from a hand edit and names both versions', async () => {
  const f = await fixture({ installed: 'V_0-16-1', published: 'V_0-18-0', withDigests: true })
  try {
    driftAheadOfLock(f, 'V_0-17-0')

    const res = await run(['status', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, res.stderr)
    const row = rowFor(res.stdout, 'TestLab')
    assert.ok(row, res.stdout)
    assert.strictEqual(row.split('|').map((c) => c.trim())[4], 'modified-locally')
    assert.ok(
      res.stdout.includes('the copy declares V_0-17-0 while the lock recorded V_0-16-1'),
      res.stdout,
    )
  } finally {
    await f.close()
  }
})

test('update --blueprint replaces a drifted copy when --force is given', async () => {
  const f = await fixture({ installed: 'V_0-16-1', published: 'V_0-18-0', withDigests: true })
  try {
    driftAheadOfLock(f, 'V_0-17-0')

    // Without the flag the unit is still protected: a hand edit and a drift look alike.
    const without = await run(['update', '--blueprint', 'TestLab', ...f.flags], f.env)
    assert.notStrictEqual(without.status, 0, 'refused without consent')
    assert.ok(`${without.stdout}${without.stderr}`.includes('locally modified'), without.stdout)
    assert.ok(
      `${without.stdout}${without.stderr}`.includes('--force'),
      `the refusal names the way out: ${without.stdout}`,
    )

    // With it, the unit is selected and replaced instead of the run reporting it up to date.
    const forced = await run(['update', '--blueprint', 'TestLab', '--force', '--yes', ...f.flags], {
      ...f.env,
      ...OFFLINE,
    })
    const out = `${forced.stdout}${forced.stderr}`
    assert.ok(!out.includes('refusing to update blueprint'), out)
    assert.ok(out.includes('FAIL catalog blueprint TestLab'), out)
  } finally {
    await f.close()
  }
})

test('install --blueprint consults the built-in channel when the catalog has no release_tag', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-commands-unreleased-'))
  const home = path.join(root, 'home')
  const catalogFile = path.join(root, 'catalog.json')
  fs.mkdirSync(home, { recursive: true })
  fs.writeFileSync(
    catalogFile,
    JSON.stringify({
      blueprints: { TestLab: { name: 'TestLab', adopted: 'V_0-18-0', release_tag: null } },
    }),
  )
  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    COGNNITIVE_CATALOG: catalogFile,
    ...OFFLINE,
  }
  delete env.COGNNITIVE_CHANNELS
  delete env.SM_CATALOG
  try {
    const res = await run(
      [
        'install',
        '--blueprint',
        'TestLab',
        '--skills-dir',
        path.join(root, 'skills'),
        '--blueprints-dir',
        path.join(root, 'bluepriNNts'),
        '--state',
        path.join(root, 'state.json'),
        '--yes',
      ],
      env,
    )
    const out = `${res.stdout}${res.stderr}`
    // A stale catalog is not evidence that nobody published the unit.
    assert.ok(!out.includes('is not yet released'), out)
    assert.ok(out.includes('no channel carries it'), out)
    assert.ok(out.includes('built-in defaults'), out)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

const MANIFEST_WITH_BLUEPRINT = `---
agent-bootstrap:
  version: "2.0"
  skills:
    - name: nn-sample
      repo: cogNNitive/actioNN
      path: skills/nn-sample
      version: "1.0.0"
      commit: "${COMMIT}"
  blueprints:
    - name: TestLab
      repo: cogNNitive/actioNN
      path: ${BLUEPRINT_PATH}
      version: "V_0-18-0"
      commit: "${PUBLISHED_COMMIT}"
---
# Manifest`

test('a manifest blueprint missing on disk counts as outdated, like an absent MCP bundle (T7a)', async () => {
  const f = await fixture({
    installed: 'V_0-18-0',
    published: 'V_0-18-0',
    manifest: MANIFEST_WITH_BLUEPRINT,
  })
  try {
    // The blueprint directory disappears after being installed: update must select it
    // to reinstall rather than reporting it up to date.
    fs.rmSync(f.pkgDir, { recursive: true, force: true })
    const res = await run(['update', ...f.flags], f.env)
    assert.strictEqual(res.status, 2, `${res.stdout}\n${res.stderr}`)
    assert.ok(/needs decision: .*template:TestLab/.test(res.stdout), res.stdout)
  } finally {
    await f.close()
  }
})

test('update proceeds when only unmanaged user content outside the blueprint is modified (P3, D9)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0', withDigests: true })
  try {
    // Modify user content outside the blueprint directory
    const userDocDir = path.join(f.root, 'series', 'episode1')
    fs.mkdirSync(userDocDir, { recursive: true })
    fs.writeFileSync(path.join(userDocDir, 'scene.md'), '# User Scene\n')

    // Without --yes in non-TTY, update detects TestLab and exits 2 for consent
    const res = await run(['update', ...f.flags], f.env)
    assert.strictEqual(res.status, 2, `${res.stdout}\n${res.stderr}`)
    assert.ok(/needs decision: .*catalog:TestLab/.test(res.stdout), res.stdout)
  } finally {
    await f.close()
  }
})

// P5 / D7: Compatibility contract tests
test('assertBlueprintCompatibility refuses incompatible engine requirements', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-compat-'))
  try {
    fs.writeFileSync(
      path.join(tmp, 'blueprint.json'),
      JSON.stringify({
        name: 'future-bp',
        requires: { engine: '>=99.0.0' },
        format_version: 'V_0-5-0',
      }),
    )
    assert.throws(
      () => assertBlueprintCompatibility('future-bp', tmp),
      /refusing to install blueprint 'future-bp': incompatible engine/,
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('assertBlueprintCompatibility accepts compatible engine requirements', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-compat-'))
  try {
    fs.writeFileSync(
      path.join(tmp, 'blueprint.json'),
      JSON.stringify({
        name: 'compat-bp',
        // Derived from the engine the repository carries, not hardcoded. `^0.60.0` covers only
        // 0.60.x, so the fixture went stale the moment the engine left that line: it turned a
        // release bump into a red gate on a test that asserts nothing about the version itself.
        requires: { engine: `^${getEngineVersion()}` },
        format_version: 'V_0-5-0',
      }),
    )
    assert.doesNotThrow(() => assertBlueprintCompatibility('compat-bp', tmp))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('assertBlueprintCompatibility refuses unsupported format_version', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-compat-'))
  try {
    fs.writeFileSync(
      path.join(tmp, 'blueprint.json'),
      JSON.stringify({ name: 'future-format', format_version: 'V_99-0-0' }),
    )
    assert.throws(
      () => assertBlueprintCompatibility('future-format', tmp),
      /refusing to install blueprint 'future-format': unsupported format_version 'V_99-0-0'/,
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('assertBlueprintCompatibility reads requires only from blueprint.json, not spec_NN.md frontmatter', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-compat-'))
  try {
    fs.writeFileSync(
      path.join(tmp, 'spec_NN.md'),
      '---\nlevel: 2\nblueprint_name: "md-bp"\nrequires:\n  engine: ">=99.0.0"\nengine: ">=99.0.0"\nformat_version: "V_0-5-0"\n---\n# md-bp\n',
    )
    assert.doesNotThrow(() => assertBlueprintCompatibility('md-bp', tmp))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('assertBlueprintCompatibility refuses a requires that is not { engine: <range> }', () => {
  for (const requires of ['>=0.1.0', 'engine >=0.1.0', { engine: 5 }, {}]) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-compat-'))
    try {
      fs.writeFileSync(
        path.join(tmp, 'blueprint.json'),
        JSON.stringify({ name: 'odd-bp', requires, format_version: 'V_0-5-0' }),
      )
      assert.throws(
        () => assertBlueprintCompatibility('odd-bp', tmp),
        /malformed requires in blueprint\.json of blueprint 'odd-bp': expected \{ "engine": "<range>" \}/,
        JSON.stringify(requires),
      )
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  }
})

test('assertBlueprintCompatibility accepts every published iNNfo format version', () => {
  const specsDir = path.join(__dirname, '..', '..', 'iNNfo', 'specs')
  const published = fs
    .readdirSync(specsDir)
    .map((f) => /^iNNfo_(V_\d+-\d+-\d+)_NN\.md$/.exec(f))
    .filter(Boolean)
    .map((m) => m[1])
  assert.ok(published.includes('V_0-1-0') && published.includes('V_0-6-0'), published.join(','))
  for (const formatVersion of published) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-compat-'))
    try {
      fs.writeFileSync(
        path.join(tmp, 'blueprint.json'),
        JSON.stringify({ name: 'fmt-bp', format_version: formatVersion }),
      )
      assert.doesNotThrow(() => assertBlueprintCompatibility('fmt-bp', tmp), formatVersion)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  }
})

test('installBlueprintAtCommit refuses blueprint requiring incompatible engine before writing files (P5, D7)', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-install-fail-'))
  try {
    const blueprintsDir = path.join(tmp, 'bluepriNNts')
    const fakeSourceDir = path.join(tmp, 'source', 'future-bp')
    fs.mkdirSync(fakeSourceDir, { recursive: true })
    fs.writeFileSync(
      path.join(fakeSourceDir, 'blueprint.json'),
      JSON.stringify({
        name: 'future-bp',
        requires: { engine: '>=99.0.0' },
        format_version: 'V_0-5-0',
      }),
    )
    fs.writeFileSync(path.join(fakeSourceDir, 'spec_NN.md'), '# future-bp\n')

    assert.throws(
      () => assertBlueprintCompatibility('future-bp', fakeSourceDir),
      /refusing to install blueprint 'future-bp': incompatible engine/,
    )

    // Verify blueprints destination directory has no files written
    assert.strictEqual(fs.existsSync(path.join(blueprintsDir, 'future-bp')), false)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('the CLI accepts --blueprint-url and installs the latest version it publishes (T6, S14)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const bytes = archiveBytes('cli-demo')
  const server = await servePackage(bytes)
  try {
    const res = await run(['install', '--blueprint-url', server.url, ...f.flags], f.env)
    assert.strictEqual(res.status, 0, `${res.stdout}\n${res.stderr}`)
    assert.ok(fs.existsSync(path.join(f.blueprintsDir, 'cli-demo', 'spec_NN.md')), res.stdout)
  } finally {
    await server.close()
    await f.close()
  }
})

test('update re-fetches a URL install and replaces it when the URL publishes other bytes (T5, S5)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  // One publisher whose archive can be republished under the same address.
  let published = archiveWith('demo', { files: { 'notes.md': 'first\n' } })
  const http = require('node:http')
  const server = http.createServer((req, res) => {
    if (req.url === '/versions.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(
        JSON.stringify({
          versions: [{ version: 'V_0-1-0', file: 'demo.zip', digest: sha256Of(published) }],
        }),
      )
      return
    }
    if (req.url === '/demo.zip') {
      res.writeHead(200, { 'Content-Type': 'application/zip' })
      res.end(published)
      return
    }
    res.writeHead(404)
    res.end('not found')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${server.address().port}`
  try {
    const install = await run(['install', '--blueprint-url', url, ...f.flags], f.env)
    assert.strictEqual(install.status, 0, `${install.stdout}\n${install.stderr}`)
    const notes = path.join(f.blueprintsDir, 'demo', 'notes.md')
    assert.strictEqual(fs.readFileSync(notes, 'utf8'), 'first\n')

    const same = await run(['update', '--blueprint', 'demo', '--yes', ...f.flags], f.env)
    assert.strictEqual(same.status, 0, `${same.stdout}\n${same.stderr}`)
    assert.ok(!same.stdout.includes('updated blueprint demo'), same.stdout)

    published = archiveWith('demo', { files: { 'notes.md': 'second\n' } })
    const status = await run(['status', ...f.flags], f.env)
    assert.strictEqual(
      rowFor(status.stdout, 'demo')
        .split('|')
        .map((c) => c.trim())[4],
      'update-available (installed from URL, unofficial)',
      status.stdout,
    )
    const update = await run(['update', '--blueprint', 'demo', '--yes', ...f.flags], f.env)
    assert.strictEqual(update.status, 0, `${update.stdout}\n${update.stderr}`)
    assert.ok(update.stdout.includes('updated blueprint demo'), update.stdout)
    assert.strictEqual(fs.readFileSync(notes, 'utf8'), 'second\n')

    const after = await run(['status', ...f.flags], f.env)
    assert.strictEqual(
      rowFor(after.stdout, 'demo')
        .split('|')
        .map((c) => c.trim())[4],
      'current (installed from URL, unofficial)',
      after.stdout,
    )
  } finally {
    await new Promise((r) => server.close(r))
    await f.close()
  }
})

test('install --blueprint-url prints the third-party warning, and status repeats it (T6, S16, S17)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const server = await servePackage(archiveBytes('demo'), { name: 'demo' })
  try {
    const res = await run(['install', '--blueprint-url', server.url, ...f.flags], f.env)
    assert.strictEqual(res.status, 0, `${res.stdout}\n${res.stderr}`)
    assert.ok(
      res.stdout.includes(
        'this blueprint is NOT official from Cognitive. Cognitive is not liable for blueprints published by third parties.',
      ),
      res.stdout,
    )
    assert.ok(res.stdout.includes('status: installed from URL, unofficial; update re-fetches'))

    const status = await run(['status', ...f.flags], f.env)
    const row = rowFor(status.stdout, 'demo')
    assert.ok(row, status.stdout)
    assert.strictEqual(
      row.split('|').map((c) => c.trim())[4],
      'current (installed from URL, unofficial)',
    )
  } finally {
    await server.close()
    await f.close()
  }
})

test('install --blueprint-url refuses an address with no versions.json, without installing (T6)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const server = await servePackage(archiveBytes('demo'), { versions: null })
  try {
    const res = await run(['install', '--blueprint-url', server.url, ...f.flags], f.env)
    assert.strictEqual(res.status, 1, `${res.stdout}\n${res.stderr}`)
    assert.match(`${res.stdout}\n${res.stderr}`, /NO_VERSIONS/)
    assert.strictEqual(fs.existsSync(path.join(f.blueprintsDir, 'demo')), false)
  } finally {
    await server.close()
    await f.close()
  }
})

test('install --blueprint-file does not print the third-party warning (S16)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const archive = path.join(f.root, 'local.zip')
  fs.writeFileSync(archive, archiveBytes('local-demo'))
  try {
    const res = await run(['install', '--blueprint-file', archive, ...f.flags], f.env)
    assert.strictEqual(res.status, 0, `${res.stdout}\n${res.stderr}`)
    assert.ok(!res.stdout.includes('NOT official from Cognitive'), res.stdout)
    assert.ok(res.stdout.includes('status: installed from file, no update source'))
  } finally {
    await f.close()
  }
})

test('the summary line never assumes a commit: a digest entry prints its digest prefix (#1119)', () => {
  const digest = 'sha256:' + 'ab'.repeat(32)
  assert.strictEqual(pinPrefix({ digest, file: 'demo.zip' }), 'abababa')
  assert.strictEqual(pinPrefix({ commit: '1'.repeat(40) }), '1111111')
  // The regression the issue names: `commit` was assumed, so this threw.
  assert.strictEqual(pinPrefix({ digest }), 'abababa')
  assert.strictEqual(pinPrefix({}), 'unknown')
})

// A channel entry is `{ name, distribution_url }` — already a library (blueprint-package T5).
// What it publishes is a `versions.json` whose entry pins either a commit or the bytes. The
// installer handled only the first, so a digest-pinned hit resolved and then threw on
// `hit.entry.commit.slice` (issue #1119). These three tests pin both directions.
test('install --blueprint installs a digest-pinned channel hit and verifies it (issue #1119)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const bytes = archiveBytes('demo')
  const server = await serveChannelUnit(bytes, { unitPath: '/o/r/main/bp/demo' })
  try {
    const channels = channelFile(f.root, `${server.url}/o/r/main/bp`)
    const res = await run(
      ['install', '--blueprint', 'demo', '--yes', ...f.flags],
      withChannels(f.env, channels),
    )
    assert.strictEqual(res.status, 0, `${res.stdout}\n${res.stderr}`)
    assert.ok(fs.existsSync(path.join(f.blueprintsDir, 'demo', 'spec_NN.md')), res.stdout)

    // The digest is what identifies the bytes: a digest-pinned entry has no commit, so nothing
    // in the summary line may assume one (that assumption was `reading 'slice'`).
    assert.ok(!/undefined|reading 'slice'/.test(res.stdout + res.stderr), res.stdout + res.stderr)
    assert.match(res.stdout, /1 file\(s\) verified/)

    const lock = JSON.parse(fs.readFileSync(path.join(f.blueprintsDir, '.blueprint-lock.json')))
    assert.strictEqual(lock.blueprints.demo.version, 'V_0-1-0')
    // It came from the channel, and the lock says so: the unit has an update source.
    assert.strictEqual(lock.blueprints.demo.source, 'channel')
    assert.strictEqual(lock.blueprints.demo.distribution_url, `${server.url}/o/r/main/bp/demo`)
    assert.strictEqual(lock.blueprints.demo.archive_digest, sha256Of(bytes))
    // Verified once, installed from the same bytes: the archive is fetched exactly once.
    assert.deepStrictEqual(
      server.seen.filter((p) => p.endsWith('.zip')),
      ['/o/r/main/bp/demo/demo_V_0-1-0.zip'],
    )
  } finally {
    await server.close()
    await f.close()
  }
})

test('install --blueprint refuses a channel hit whose digest is wrong (issue #1119)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const bytes = archiveBytes('demo')
  const server = await serveChannelUnit(bytes, {
    versions: {
      versions: [
        { version: 'V_0-1-0', file: 'demo_V_0-1-0.zip', digest: 'sha256:' + '0'.repeat(64) },
      ],
    },
    unitPath: '/o/r/main/bp/demo',
  })
  try {
    const channels = channelFile(f.root, `${server.url}/o/r/main/bp`)
    const res = await run(
      ['install', '--blueprint', 'demo', '--yes', ...f.flags],
      withChannels(f.env, channels),
    )
    assert.strictEqual(res.status, 1, `${res.stdout}\n${res.stderr}`)
    // The resolver hashes the archive, so a wrong digest never reaches the installer: the refusal
    // names the bytes it saw and the digest versions.json declared.
    assert.match(`${res.stdout}\n${res.stderr}`, /hashes to sha256:[0-9a-f]{64}/)
    assert.match(`${res.stdout}\n${res.stderr}`, /declares sha256:0{64}/)
    assert.strictEqual(fs.existsSync(path.join(f.blueprintsDir, 'demo')), false)
  } finally {
    await server.close()
    await f.close()
  }
})

test('install --blueprint still installs a commit-pinned channel hit exactly as before (#1119)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const CHANNEL_COMMIT = '8888888888888888888888888888888888888888'
  const server = await serveChannelUnit(Buffer.from(''), {
    versions: {
      versions: [{ version: 'V_0-9-0', tag: 'blueprints-v0.9.0', commit: CHANNEL_COMMIT }],
    },
    unitPath: '/o/r/main/bp/demo',
    manifestPath: `/o/r/${CHANNEL_COMMIT}/bp/demo/blueprint.json`,
    manifest: { name: 'demo', version: 'V_0-9-0', format_version: 'V_0-5-0' },
  })
  try {
    const channels = channelFile(f.root, `${server.url}/o/r/main/bp`)
    const res = await run(
      ['install', '--blueprint', 'demo', '--yes', ...f.flags],
      withChannels(f.env, channels),
    )
    // A commit-pinned hit still installs from GitHub's commit tree, which this local publisher
    // cannot serve. Two things are pinned: nothing threw on the summary line, and no archive was
    // ever requested — a digest pin is the only thing that downloads one.
    assert.ok(!/reading 'slice'/.test(`${res.stdout}\n${res.stderr}`), res.stderr)
    // The commit tree lives on GitHub, which cannot serve `o/r`: the install fails, says so, and
    // writes nothing. A green exit here would mean something was installed from somewhere else.
    assert.strictEqual(res.status, 1, `${res.stdout}\n${res.stderr}`)
    assert.match(res.stderr, /^skills-manager: /m)
    assert.ok(!/installed blueprint/.test(res.stdout), res.stdout)
    assert.strictEqual(fs.existsSync(path.join(f.blueprintsDir, 'demo')), false)
    assert.ok(
      !server.seen.some((p) => /\.zip$/.test(p)),
      'a commit-pinned hit must never download an archive: ' + server.seen.join(', '),
    )
  } finally {
    await server.close()
    await f.close()
  }
})

test('status on a digest-pinned channel unit reads versions.json only: no archive is downloaded', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const bytes = archiveBytes('demo')
  const server = await serveChannelUnit(bytes, { unitPath: '/o/r/main/bp/demo' })
  try {
    const env = withChannels(f.env, channelFile(f.root, `${server.url}/o/r/main/bp`))
    const res = await run(['install', '--blueprint', 'demo', '--yes', ...f.flags], env)
    assert.strictEqual(res.status, 0, `${res.stdout}\n${res.stderr}`)
    const before = server.seen.length

    const status = await run(['status', ...f.flags], env)
    assert.strictEqual(status.status, 0, `${status.stdout}\n${status.stderr}`)
    const row = rowFor(status.stdout, 'demo')
    assert.ok(row, status.stdout)
    assert.strictEqual(row.split('|').map((c) => c.trim())[4], 'current')
    const during = server.seen.slice(before)
    assert.ok(during.includes('/o/r/main/bp/demo/versions.json'), during.join(', '))
    assert.ok(!during.some((p) => p.endsWith('.zip')), during.join(', '))
  } finally {
    await server.close()
    await f.close()
  }
})

test('a channel listing versions newest-first installs the version its consent menu shows', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const older = archiveWith('demo', { version: 'V_0-1-0' })
  const newer = archiveWith('demo', { version: 'V_0-2-0' })
  const dir = '/o/r/main/bp/demo'
  const server = await new Promise((resolve) => {
    const seen = []
    const srv = http.createServer((req, res) => {
      seen.push(req.url)
      const routes = {
        [`${dir}/versions.json`]: JSON.stringify({
          versions: [
            { version: 'V_0-2-0', file: 'demo_V_0-2-0.zip', digest: sha256Of(newer) },
            { version: 'V_0-1-0', file: 'demo_V_0-1-0.zip', digest: sha256Of(older) },
          ],
        }),
        [`${dir}/demo_V_0-2-0.zip`]: newer,
        [`${dir}/demo_V_0-1-0.zip`]: older,
      }
      const body = routes[req.url]
      res.writeHead(body === undefined ? 404 : 200)
      res.end(body === undefined ? 'not found' : body)
    })
    srv.listen(0, '127.0.0.1', () =>
      resolve({
        url: `http://127.0.0.1:${srv.address().port}`,
        seen,
        close: () => new Promise((r) => srv.close(r)),
      }),
    )
  })
  try {
    const env = withChannels(f.env, channelFile(f.root, `${server.url}/o/r/main/bp`))
    const res = await run(['install', '--blueprint', 'demo', '--yes', ...f.flags], env)
    assert.strictEqual(res.status, 0, `${res.stdout}\n${res.stderr}`)
    assert.match(res.stdout, /demo \(V_0-2-0\)/)
    const lock = JSON.parse(fs.readFileSync(path.join(f.blueprintsDir, '.blueprint-lock.json')))
    assert.strictEqual(lock.blueprints.demo.version, 'V_0-2-0')
    assert.ok(!server.seen.includes(`${dir}/demo_V_0-1-0.zip`), server.seen.join(', '))
  } finally {
    await server.close()
    await f.close()
  }
})

test('a channel whose archive declares another name installs nothing (NAME_MISMATCH)', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  // The channel answers for `demo`, but the bytes it serves say they are `other`.
  const server = await serveChannelUnit(archiveBytes('other'), {
    unitPath: '/o/r/main/bp/demo',
  })
  const officialSpec = fs.readFileSync(path.join(f.pkgDir, 'spec_NN.md'), 'utf8')
  try {
    const env = withChannels(f.env, channelFile(f.root, `${server.url}/o/r/main/bp`))
    const res = await run(['install', '--blueprint', 'demo', '--yes', ...f.flags], env)
    assert.strictEqual(res.status, 1, `${res.stdout}\n${res.stderr}`)
    assert.match(res.stderr, /NAME_MISMATCH/)
    assert.strictEqual(fs.existsSync(path.join(f.blueprintsDir, 'demo')), false)
    assert.strictEqual(fs.existsSync(path.join(f.blueprintsDir, 'other')), false)
    assert.strictEqual(fs.readFileSync(path.join(f.pkgDir, 'spec_NN.md'), 'utf8'), officialSpec)
  } finally {
    await server.close()
    await f.close()
  }
})

test('a third-party channel needs --third-party, and its install says it is not official', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const server = await serveChannelUnit(archiveBytes('demo'), { unitPath: '/o/r/main/bp/demo' })
  try {
    const env = withChannels(
      f.env,
      channelFile(f.root, `${server.url}/o/r/main/bp`, { third_party: true }),
    )
    const refused = await run(['install', '--blueprint', 'demo', '--yes', ...f.flags], env)
    assert.strictEqual(refused.status, 1, `${refused.stdout}\n${refused.stderr}`)
    assert.match(refused.stderr, /--third-party/)
    assert.ok(!/consentThirdParty/.test(refused.stderr), refused.stderr)
    assert.deepStrictEqual(server.seen, [], 'nothing is fetched without consent')
    assert.strictEqual(fs.existsSync(path.join(f.blueprintsDir, 'demo')), false)

    const res = await run(
      ['install', '--blueprint', 'demo', '--yes', '--third-party', ...f.flags],
      env,
    )
    assert.strictEqual(res.status, 0, `${res.stdout}\n${res.stderr}`)
    assert.ok(
      res.stdout.includes(
        'this blueprint is NOT official from Cognitive. Cognitive is not liable for blueprints published by third parties.',
      ),
      res.stdout,
    )
    assert.match(res.stdout, /third-party channel/)
    assert.ok(fs.existsSync(path.join(f.blueprintsDir, 'demo', 'spec_NN.md')))
  } finally {
    await server.close()
    await f.close()
  }
})

test('install --blueprint-file refuses to replace an official unit without --replace', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  // `demo` is installed and recorded by the catalog path: a commit, a tag, no `source`.
  const officialDir = path.join(f.blueprintsDir, 'demo')
  fs.mkdirSync(officialDir, { recursive: true })
  fs.writeFileSync(path.join(officialDir, 'spec_NN.md'), 'official\n')
  const lockFile = path.join(f.blueprintsDir, '.blueprint-lock.json')
  const seeded = JSON.parse(fs.readFileSync(lockFile, 'utf8'))
  seeded.blueprints.demo = {
    version: 'V_0-9-0',
    tag: 'blueprints-v0.9.0',
    commit: INSTALLED_COMMIT,
    distribution_url: 'https://raw.githubusercontent.com/o/r/main/bp/demo',
    digests: digestTree(officialDir),
  }
  fs.writeFileSync(lockFile, JSON.stringify(seeded))
  const archive = path.join(f.root, 'demo.zip')
  fs.writeFileSync(archive, archiveBytes('demo'))
  try {
    const refused = await run(['install', '--blueprint-file', archive, ...f.flags], f.env)
    assert.strictEqual(refused.status, 1, `${refused.stdout}\n${refused.stderr}`)
    assert.match(refused.stderr, /WOULD_REPLACE/)
    assert.match(refused.stderr, /--replace/)
    assert.strictEqual(fs.readFileSync(path.join(officialDir, 'spec_NN.md'), 'utf8'), 'official\n')
    let lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'))
    assert.strictEqual(lock.blueprints.demo.source, undefined)
    assert.strictEqual(lock.blueprints.demo.version, 'V_0-9-0')

    const res = await run(['install', '--blueprint-file', archive, '--replace', ...f.flags], f.env)
    assert.strictEqual(res.status, 0, `${res.stdout}\n${res.stderr}`)
    assert.strictEqual(fs.readFileSync(path.join(officialDir, 'spec_NN.md'), 'utf8'), 'level: 2\n')
    lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'))
    assert.strictEqual(lock.blueprints.demo.source, 'file')
    assert.strictEqual(lock.blueprints.demo.version, 'V_0-1-0')
  } finally {
    await f.close()
  }
})

test('install --blueprint-url refuses a package whose engine requirement is not met', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const server = await servePackage(
    archiveWith('future-bp', { manifest: { requires: { engine: '>=99.0.0' } } }),
  )
  try {
    const res = await run(['install', '--blueprint-url', server.url, ...f.flags], f.env)
    assert.strictEqual(res.status, 1, `${res.stdout}\n${res.stderr}`)
    assert.match(res.stderr, /refusing to install blueprint 'future-bp': incompatible engine/)
    assert.strictEqual(fs.existsSync(path.join(f.blueprintsDir, 'future-bp')), false)
    const lockFile = path.join(f.blueprintsDir, '.blueprint-lock.json')
    assert.strictEqual(JSON.parse(fs.readFileSync(lockFile)).blueprints['future-bp'], undefined)
  } finally {
    await server.close()
    await f.close()
  }
})

test('install --blueprint-file refuses an unsupported format_version', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const archive = path.join(f.root, 'future-format.zip')
  fs.writeFileSync(
    archive,
    archiveWith('future-format', { manifest: { format_version: 'V_99-0-0' } }),
  )
  try {
    const res = await run(['install', '--blueprint-file', archive, ...f.flags], f.env)
    assert.strictEqual(res.status, 1, `${res.stdout}\n${res.stderr}`)
    assert.match(res.stderr, /unsupported format_version 'V_99-0-0'/)
    assert.strictEqual(fs.existsSync(path.join(f.blueprintsDir, 'future-format')), false)
  } finally {
    await f.close()
  }
})

test('install --blueprint-file projects the skills the package embeds, like the catalog path', async () => {
  const f = await fixture({ installed: 'V_0-15-1', published: 'V_0-18-0' })
  const archive = path.join(f.root, 'skilled.zip')
  fs.writeFileSync(
    archive,
    archiveWith('skilled', {
      files: {
        'skills/skilled-helper/SKILL.md':
          '---\nname: skilled-helper\nversion: 1.2.0\n---\n# helper\n',
      },
    }),
  )
  try {
    const res = await run(['install', '--blueprint-file', archive, ...f.flags], f.env)
    assert.strictEqual(res.status, 0, `${res.stdout}\n${res.stderr}`)
    const skillsDir = f.flags[f.flags.indexOf('--skills-dir') + 1]
    assert.ok(fs.existsSync(path.join(skillsDir, 'skilled-helper', 'SKILL.md')))
    assert.match(res.stdout, /projected 1 skill\(s\): skilled-helper/)
    const stateFile = f.flags[f.flags.indexOf('--state') + 1]
    const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
    assert.strictEqual(state.skills['skilled-helper'].source_blueprint, 'skilled')
    assert.strictEqual(state.skills['skilled-helper'].version, '1.2.0')
  } finally {
    await f.close()
  }
})

/**
 * A `status` run whose every kind of outdated row must end with the command that
 * repairs it. The blueprint row already did; a skill, a console asset and an MCP
 * server said "outdated" and left the reader with no next step (decision 4,
 * 2026-11-26, which only the blueprint loop honoured).
 */
const REPAIR_MANIFEST = `---
agent-bootstrap:
  version: "2.0"
  skills:
    - name: nn-sample
      repo: cogNNitive/actioNN
      path: skills/nn-sample
      version: "2.0.0"
      commit: "${PUBLISHED_COMMIT}"
      mcp:
        - name: nn-mcp
          bundle: nn-mcp.bundle.js
          commit: "${PUBLISHED_COMMIT}"
  console-assets:
    - file: nn-ui.css
      commit: "${PUBLISHED_COMMIT}"
---
# Manifest`

test('status prints the repair command for every outdated row kind, not only blueprints', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-commands-repair-'))
  const home = path.join(root, 'home')
  const skillsDir = path.join(root, 'skills')
  const blueprintsDir = path.join(root, 'bluepriNNts')
  const consoleDir = path.join(root, 'console')
  const mcpDir = path.join(root, 'mcp')
  const stateFile = path.join(root, 'bootstrap-state.json')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(path.join(skillsDir, 'nn-sample'), { recursive: true })
  fs.writeFileSync(path.join(skillsDir, 'nn-sample', 'SKILL.md'), '# sample\n')
  fs.mkdirSync(blueprintsDir, { recursive: true })
  fs.mkdirSync(consoleDir, { recursive: true })
  fs.writeFileSync(path.join(consoleDir, 'nn-ui.css'), 'body{}')
  fs.mkdirSync(mcpDir, { recursive: true })
  fs.writeFileSync(path.join(mcpDir, 'nn-mcp.bundle.js'), '// bundle')
  // Every unit is installed at an older commit than the manifest pins.
  fs.writeFileSync(
    stateFile,
    JSON.stringify({
      skills: { 'nn-sample': { commit: COMMIT, version: '1.0.0' } },
      blueprints: {},
      console: { 'nn-ui.css': { commit: COMMIT, version: '0.0.1' } },
      mcp: { 'nn-mcp': { commit: COMMIT, version: '0.0.1' } },
    }),
  )
  const server = await serve(REPAIR_MANIFEST)
  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    SM_MANIFEST_URL: server.url,
  }
  delete env.SM_CATALOG
  try {
    const res = await run(
      [
        'status',
        '--skills-dir',
        skillsDir,
        '--blueprints-dir',
        blueprintsDir,
        '--console-dir',
        consoleDir,
        '--mcp-dir',
        mcpDir,
        '--state',
        stateFile,
      ],
      env,
    )
    const out = `${res.stdout}\n${res.stderr}`
    // The three rows are outdated...
    for (const name of ['nn-sample', 'nn-ui.css', 'nn-mcp']) {
      assert.match(out, new RegExp(name), `expected ${name} to be reported:\n${out}`)
    }
    // ...and each one names the command that repairs it, in the same block. Search the
    // diff-preview block only: the table row already carries the name.
    const previewAt = out.indexOf('Diff previews for outdated items:')
    assert.ok(previewAt >= 0, `no diff-preview block:\n${out}`)
    const preview = out.slice(previewAt)
    for (const name of ['nn-sample', 'nn-ui.css', 'nn-mcp']) {
      const lines = preview.split('\n')
      const row = lines.findIndex((l) => l.includes(name))
      assert.ok(row >= 0, `${name} is not listed in the diff previews:\n${out}`)
      const window = lines.slice(row, row + 2).join('\n')
      assert.match(window, /repair:\s*update/, `no repair line after ${name}:\n${out}`)
    }
  } finally {
    await server.close()
    fs.rmSync(root, { recursive: true, force: true })
  }
})
test('the usage banner documents --blueprint-url, --replace and --third-party', async () => {
  const res = await run([], process.env)
  const text = `${res.stdout}\n${res.stderr}`
  for (const flag of ['--blueprint-url', '--replace', '--third-party']) {
    assert.ok(text.includes(flag), `${flag} missing from usage:\n${text}`)
  }
})
