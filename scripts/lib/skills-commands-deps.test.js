'use strict'

/**
 * Orchestration of `install --blueprint` with declared dependencies (delta
 * `blueprint-package-resolution`).
 *
 * The network edge is the only thing replaced: `downloadFile` and `extractTarball` are patched on
 * their modules before a fresh load of skills-commands, exactly like scripts/skills-manager.test.js.
 * The fake archive is a real directory tree, so everything past the edge (catalog lookup, plan,
 * manifest read, projection, lock) runs for real. Each test asserts files on disk, the lock and
 * the thrown message, never an internal call.
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const evictSkillsCommands = require('./test-fixtures/evict-skills-commands.js')

const githubClientPath = require.resolve('./github-client.js')
const atomicFsPath = require.resolve('./atomic-fs.js')
const commandsPath = require.resolve('./skills-commands.js')

/**
 * Builds a sandbox: a fake catalog, a fake archive per release tag, and a fresh module load.
 * @param {Record<string, { version: string, deps?: Array<{name: string, version: string}>, pin?: string }>} units
 *   `version` is what the archive's blueprint.json says; `pin` is what the catalog adopts (defaults to it).
 */
function sandbox(units) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-deps-'))
  const fixtures = path.join(tmp, 'fixtures')
  const catalog = { blueprints: {} }
  for (const [name, unit] of Object.entries(units)) {
    const root = path.join(fixtures, `${name}-tag`)
    const pkg = path.join(root, 'repo-abc', 'iNNfo', 'specs', 'bluepriNNts', name)
    fs.mkdirSync(pkg, { recursive: true })
    fs.writeFileSync(
      path.join(pkg, 'spec_NN.md'),
      `---\nblueprint_version: "${unit.version}"\nlevel: 2\n---\n# ${name}`,
    )
    fs.writeFileSync(
      path.join(pkg, 'blueprint.json'),
      JSON.stringify({
        name,
        version: unit.version,
        format_version: 'V_0-5-0',
        distribution_url: `https://raw.githubusercontent.com/o/r/main/iNNfo/specs/bluepriNNts/${name}`,
        ...(unit.deps ? { dependencies: unit.deps } : {}),
      }),
    )
    catalog.blueprints[name] = {
      name,
      adopted: unit.pin || unit.version,
      tier: 'free',
      access: 'public',
      release_tag: `${name}-tag`,
    }
  }
  const catalogPath = path.join(tmp, 'catalog.json')
  fs.writeFileSync(catalogPath, JSON.stringify(catalog))
  // One unreachable channel (and an injected fetch) keeps a catalog miss offline and independent of the machine's own channels.
  const channelsPath = path.join(tmp, 'channels.json')
  fs.writeFileSync(
    channelsPath,
    JSON.stringify({
      channels: [
        {
          name: 'offline',
          distribution_url:
            'https://raw.githubusercontent.com/offline/none/main/iNNfo/specs/bluepriNNts',
        },
      ],
    }),
  )
  const home = path.join(tmp, 'home')
  fs.mkdirSync(home, { recursive: true })

  const downloads = []
  const github = require(githubClientPath)
  const atomic = require(atomicFsPath)
  const real = {
    downloadFile: github.downloadFile,
    resolveRef: github.resolveRef,
    extractTarball: atomic.extractTarball,
  }
  github.downloadFile = async (url, dest) => {
    downloads.push(url)
    // The raw-file fallback after a failed extraction is offline too, so a broken archive stays broken.
    if (url.includes('raw.githubusercontent.com')) throw new Error('offline')
    fs.writeFileSync(dest, url.split('/').pop(), 'utf-8')
  }
  github.resolveRef = async () => null
  const extractions = {}
  const failOnExtraction = {}
  atomic.extractTarball = (tarFile, destDir) => {
    const tag = fs.readFileSync(tarFile, 'utf-8')
    extractions[tag] = (extractions[tag] || 0) + 1
    if (failOnExtraction[tag] <= extractions[tag]) throw new Error(`network down (${tag})`)
    const src = path.join(fixtures, tag)
    if (!fs.existsSync(src)) throw new Error(`no fixture archive for ${tag}`)
    fs.cpSync(src, destDir, { recursive: true })
  }
  evictSkillsCommands()
  const { cmdInstallBlueprint } = require(commandsPath)

  const savedEnv = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE }
  process.env.HOME = home
  process.env.USERPROFILE = home

  const blueprintsDir = path.join(tmp, 'out', 'bluepriNNts')
  const skillsDir = path.join(tmp, 'out', 'skills')
  const stateFile = path.join(tmp, 'out', 'state.json')
  fs.mkdirSync(path.join(tmp, 'out'), { recursive: true })

  return {
    blueprintsDir,
    downloads,
    /** Makes every extraction of a tag from the nth on throw: the preflight read passes, the real install breaks. */
    failExtraction: (tag, nth) => {
      failOnExtraction[tag] = nth
    },
    lockFile: () => path.join(blueprintsDir, '.blueprint-lock.json'),
    install: (name, extra = {}) =>
      cmdInstallBlueprint({
        blueprint: name,
        catalogPath,
        channelsPath,
        fetchString: async () => {
          throw new Error('offline')
        },
        repo: 'o/r',
        blueprintsDir,
        skillsDir,
        stateFile,
        yes: true,
        ...extra,
      }),
    onDisk: (name) => fs.existsSync(path.join(blueprintsDir, name, 'spec_NN.md')),
    lock: () => {
      const file = path.join(blueprintsDir, '.blueprint-lock.json')
      return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')).blueprints : {}
    },
    cleanup: () => {
      github.downloadFile = real.downloadFile
      github.resolveRef = real.resolveRef
      atomic.extractTarball = real.extractTarball
      evictSkillsCommands()
      for (const [k, v] of Object.entries(savedEnv)) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
      fs.rmSync(tmp, { recursive: true, force: true })
    },
  }
}

/** Runs `fn` with a sandbox and always cleans it, capturing console output. */
async function withSandbox(units, fn) {
  const sb = sandbox(units)
  const logs = []
  const realLog = console.log
  console.log = (...a) => logs.push(a.join(' '))
  try {
    await fn(sb, logs)
  } finally {
    console.log = realLog
    sb.cleanup()
  }
}

test('stub self-check: an unknown tag fails loudly, so a green test cannot come from a no-op stub', async () => {
  await withSandbox({ a: { version: 'V_0-1-0' } }, async (sb) => {
    await sb.install('a')
    assert.ok(sb.onDisk('a'), 'a plain install reaches the disk through the stubs')
    assert.ok(
      sb.downloads.some((u) => u.endsWith('/a-tag')),
      'the stub saw the real download request',
    )
    await assert.rejects(sb.install('ghost'), /ghost/, 'a unit nobody publishes must fail')
  })
})

test('a mutual pair is refused with nothing written (2.2)', async () => {
  await withSandbox(
    {
      a: { version: 'V_0-1-0', deps: [{ name: 'b', version: '^V_0-1-0' }] },
      b: { version: 'V_0-1-0', deps: [{ name: 'a', version: '^V_0-1-0' }] },
    },
    async (sb) => {
      await assert.rejects(sb.install('a'), /dependency cycle: a -> b -> a/)
      assert.equal(sb.onDisk('a'), false, 'the root must not be installed')
      assert.equal(sb.onDisk('b'), false, 'the dependency must not be installed')
      assert.deepEqual(Object.keys(sb.lock()), [], 'the lock must stay empty')
    },
  )
})

test('a catalog pin outside the declared range is refused with nothing written (1.3, 2.2)', async () => {
  await withSandbox(
    {
      a: { version: 'V_0-1-0', deps: [{ name: 'b', version: '^V_0-2-0' }] },
      b: { version: 'V_0-1-0' },
    },
    async (sb) => {
      await assert.rejects(sb.install('a'), /'b'.*V_0-1-0.*\^V_0-2-0/s)
      assert.equal(sb.onDisk('a'), false)
      assert.equal(sb.onDisk('b'), false)
    },
  )
})

test('--force does not let an out-of-range pin through (1.3)', async () => {
  await withSandbox(
    {
      a: { version: 'V_0-1-0', deps: [{ name: 'b', version: '^V_0-2-0' }] },
      b: { version: 'V_0-1-0' },
    },
    async (sb) => {
      await assert.rejects(sb.install('a', { force: true }), /'b'.*V_0-1-0.*\^V_0-2-0/s)
      assert.equal(sb.onDisk('b'), false)
    },
  )
})

test('an installed out-of-range dependency needs --force, and --force replaces it (--force path)', async () => {
  await withSandbox(
    {
      a: { version: 'V_0-1-0', deps: [{ name: 'b', version: '^V_0-1-0' }] },
      b: { version: 'V_0-1-0' },
    },
    async (sb) => {
      await sb.install('b')
      // The lock is the truth about what is installed: record b below the declared floor.
      const lock = JSON.parse(fs.readFileSync(sb.lockFile(), 'utf-8'))
      lock.blueprints.b.version = 'V_0-0-5'
      fs.writeFileSync(sb.lockFile(), JSON.stringify(lock))

      await assert.rejects(sb.install('a'), /'b' is installed at V_0-0-5.*pass --force/s)
      assert.equal(sb.onDisk('a'), false, 'the refusal happens before the root is written')

      await sb.install('a', { force: true })
      assert.equal(sb.onDisk('a'), true)
      assert.equal(sb.lock().b.version, 'V_0-1-0', 'b was replaced by the catalog pin')
    },
  )
})

test('nested dependencies are all installed and all reported once (2.3)', async () => {
  await withSandbox(
    {
      a: { version: 'V_0-1-0', deps: [{ name: 'b', version: '^V_0-1-0' }] },
      b: { version: 'V_0-1-0', deps: [{ name: 'c', version: '^V_0-1-0' }] },
      c: { version: 'V_0-1-0' },
    },
    async (sb, logs) => {
      await sb.install('a')
      assert.deepEqual(Object.keys(sb.lock()).sort(), ['a', 'b', 'c'])
      const summaries = logs.filter((l) => l.includes('dependencies installed:'))
      assert.equal(summaries.length, 1, `one summary expected, got: ${summaries.join(' | ')}`)
      assert.match(summaries[0], /b, c/)
      const downloadsOfC = sb.downloads.filter((u) => u.endsWith('/c-tag')).length
      assert.ok(downloadsOfC >= 1)
    },
  )
})

test('a dependency that fails mid-install names what was left installed (2.2)', async () => {
  await withSandbox(
    {
      a: {
        version: 'V_0-1-0',
        deps: [
          { name: 'b', version: '^V_0-1-0' },
          { name: 'c', version: '^V_0-1-0' },
        ],
      },
      b: { version: 'V_0-1-0' },
      c: { version: 'V_0-1-0' },
    },
    async (sb) => {
      // c's archive reads fine during the preflight and breaks on the real install.
      sb.failExtraction('c-tag', 2)
      await assert.rejects(
        sb.install('a'),
        (err) =>
          /network down \(c-tag\)/.test(err.message) && /already installed: a, b/.test(err.message),
      )
      assert.deepEqual(Object.keys(sb.lock()).sort(), ['a', 'b'])
    },
  )
})
