'use strict'

const { test, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} = require('node:fs')
const { tmpdir } = require('node:os')
const { dirname, join, resolve } = require('node:path')

const { publishBlueprint, forkBlueprint, packageSlug } = require('./blueprint-publish.js')
const { installBlueprintFromFile } = require('./blueprint-file-install.js')
const { readProvenance, recordProvenance } = require('./blueprint-provenance.js')
const { readZip } = require('./zip-read.js')

// `init_domain` hydrates the core bluepriNNts from the global store, so the throwaway domaiNN
// needs one: a store holding every package the repository ships, as the skills-manager lays
// them out (the engine is loaded in-process and reads INNFO_GLOBAL_DIR).
const SHIPPED_BLUEPRINTS = resolve(__dirname, '..', '..', 'iNNfo', 'specs', 'bluepriNNts')
const CORE_STORE = mkdtempSync(join(tmpdir(), 'nn-publish-core-store-'))
for (const name of readdirSync(SHIPPED_BLUEPRINTS)) {
  if (existsSync(join(SHIPPED_BLUEPRINTS, name, 'spec_NN.md'))) {
    cpSync(join(SHIPPED_BLUEPRINTS, name), join(CORE_STORE, name), { recursive: true })
  }
}
process.env.INNFO_GLOBAL_DIR = CORE_STORE
process.on('exit', () => rmSync(CORE_STORE, { recursive: true, force: true }))

/**
 * Publishing an owned bluepriNNt (S4) and forking an installed one (S3).
 *
 * The promise of `publish`: a package reaches the output folder only after it was installed into
 * a throwaway domaiNN, its samples validated, one instance of every distributed concept created
 * and `check_domain` passed. A package that fails any of that writes nothing and leaves the
 * throwaway domaiNN on disk for the author to inspect.
 */

const MCP_BUNDLE = resolve(
  __dirname,
  '..',
  '..',
  'iNNfo',
  'packages',
  'nn-mcp',
  'bin',
  'nn-mcp.bundle.js',
)

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

const SPEC = `---
spec_version: "V_0-5-0"
level: 2
parent_spec:
  name: "iNNfo_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"
blueprint_version: "V_0-1-0"
title: "Shelf App"
---

# NN index

* [[Note]]
* [[Shelf]]
  * [[Book]]

# NN Concept Definition

## NN Concept Definition: Note
icon:: sticky-note
type:: list
color:: yellow
weight:: 110

## NN Concept Definition: Shelf
icon:: library
type:: list
color:: blue
weight:: 100
storage:: distributed
placement:: "shelves/{slug}/"

## NN Concept Definition: Book
icon:: book
type:: list
color:: green
weight:: 90
storage:: distributed
container:: Shelf
placement:: "{container}/books/{slug}/"

# NN Field Definition

## NN Field Definition: summary
concept:: *
type:: string
description:: One line.

# NN Matrix Definition
`

const SAMPLE = `---
level: 3
parent_spec:
  name: "shelf"
  url: "specs/bluepriNNts/shelf/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Demo"
---

# NN Note

## NN Note: First
slug:: first
summary:: The first note.
`

let scratch
let domain

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'nn-publish-test-'))
  domain = join(scratch, 'shelf_NN')
  const owned = join(domain, 'specs', 'bluepriNNts', 'shelf')
  mkdirSync(join(owned, 'procedures'), { recursive: true })
  mkdirSync(join(domain, 'kNNowledge'), { recursive: true })
  writeFileSync(join(owned, 'spec_NN.md'), SPEC)
  writeFileSync(join(domain, 'domaiNN_NN.md'), '---\nlevel: 3\ntitle: "shelf"\n---\n')
  writeFileSync(join(owned, 'procedures', 'usage_procedures_NN.md'), '# Usage\n')
  writeFileSync(
    join(owned, 'blueprint.json'),
    JSON.stringify({
      name: 'shelf',
      version: 'V_0-1-0',
      format_version: 'V_0-5-0',
      license: 'MIT',
    }),
  )
  writeFileSync(join(domain, 'kNNowledge', 'demo_shelf_NN.md'), SAMPLE)
  // A model of another bluepriNNt is not a sample of this one.
  writeFileSync(
    join(domain, 'kNNowledge', 'other_blank_NN.md'),
    SAMPLE.replace('name: "shelf"', 'name: "blank"'),
  )
})

afterEach(() => rmSync(scratch, { recursive: true, force: true }))

const run = (opts = {}) =>
  publishBlueprint({
    name: 'shelf',
    domain,
    mcpBundle: MCP_BUNDLE,
    tmpRoot: scratch,
    quiet: true,
    ...opts,
  })

test('packageSlug lowercases the bluepriNNt name into a package slug', () => {
  assert.equal(packageSlug('TestLab'), 'testlab')
  assert.equal(packageSlug('Design Presets'), 'design-presets')
})

test('publish writes the verified archive and versions.json to --out and deletes the throwaway', async () => {
  const out = join(scratch, 'out')
  const result = await run({ out })

  assert.equal(result.ok, true, result.detail)
  assert.equal(result.name, 'shelf')
  assert.equal(result.version, 'V_0-1-0')
  assert.equal(result.archive, join(out, 'shelf_V_0-1-0.zip'))
  assert.deepEqual(readdirSync(out).sort(), ['shelf_V_0-1-0.zip', 'versions.json'])

  const bytes = readFileSync(result.archive)
  const entries = readZip(bytes)
  const byPath = new Map(entries.map((e) => [e.path, e.data]))
  const manifest = JSON.parse(byPath.get('blueprint.json').toString('utf-8'))
  assert.equal(manifest.name, 'shelf')
  const listed = manifest.contents.map((c) => c.path)
  assert.deepEqual(listed, [
    'README.md',
    'procedures/usage_procedures_NN.md',
    'samples/demo_shelf_NN.md',
    'spec_NN.md',
  ])
  for (const entry of manifest.contents) {
    assert.equal(entry.sha256, sha256(byPath.get(entry.path)), entry.path)
  }

  const versions = JSON.parse(readFileSync(join(out, 'versions.json'), 'utf-8'))
  assert.deepEqual(versions.versions, [
    { version: 'V_0-1-0', file: 'shelf_V_0-1-0.zip', digest: `sha256:${sha256(bytes)}` },
  ])

  assert.deepEqual(result.checks.samples, ['demo_shelf_NN.md'])
  assert.deepEqual(result.checks.instances, ['probe-shelf', 'probe-shelf/probe-book'])
  assert.equal(result.checks.invalid, 0)
  assert.equal(existsSync(result.throwaway), false, 'the throwaway domaiNN is deleted on success')
})

test('publish leaves node_modules, .git and cache folders out of the archive', async () => {
  const owned = join(domain, 'specs', 'bluepriNNts', 'shelf')
  const skill = join(owned, 'skills', 'nn-shelf')
  const put = (rel, body = 'x\n') => {
    mkdirSync(dirname(join(skill, rel)), { recursive: true })
    writeFileSync(join(skill, rel), body)
  }
  put('SKILL.md', '---\nname: nn-shelf\n---\n')
  put('package.json', '{"name":"nn-shelf","dependencies":{"left-pad":"1.3.0"}}\n')
  put('node_modules/left-pad/index.js')
  put('.git/HEAD')
  put('.cache/entry')
  put('scripts/__pycache__/x.pyc')
  const result = await run({ out: join(scratch, 'out') })
  assert.equal(result.ok, true, result.detail)
  const paths = readZip(readFileSync(result.archive)).map((e) => e.path)
  assert.ok(paths.includes('skills/nn-shelf/package.json'), paths.join(', '))
  assert.ok(paths.includes('skills/nn-shelf/SKILL.md'))
  assert.deepEqual(
    paths.filter((p) => /(^|\/)(node_modules|\.git|\.cache|__pycache__)\//.test(p)),
    [],
  )
})

test('publish defaults --out to <parent of the domaiNN>/_packages/', async () => {
  const result = await run()
  assert.equal(result.ok, true, result.detail)
  assert.equal(result.archive, join(scratch, '_packages', 'shelf_V_0-1-0.zip'))
})

test('the published archive installs into another domaiNN with install --blueprint-file', async () => {
  const published = await run({ out: join(scratch, 'out') })
  assert.equal(published.ok, true, published.detail)
  const blueprintsDir = join(scratch, 'consumer_NN', 'specs', 'bluepriNNts')
  const installed = await installBlueprintFromFile({ file: published.archive, blueprintsDir })
  assert.equal(installed.ok, true, installed.detail)
  assert.equal(installed.name, 'shelf')
  assert.ok(existsSync(join(blueprintsDir, 'shelf', 'samples', 'demo_shelf_NN.md')))
  assert.equal(readProvenance(blueprintsDir, 'shelf').entry.source, 'file')
})

test('a package whose throwaway check fails writes no archive and keeps the throwaway domaiNN', async () => {
  writeFileSync(
    join(domain, 'kNNowledge', 'broken_shelf_NN.md'),
    SAMPLE.replace(/# NN Note[\s\S]*$/, 'no elements\n'),
  )
  const out = join(scratch, 'out')
  const result = await run({ out })

  assert.equal(result.ok, false)
  assert.equal(result.code, 'SAMPLE_INVALID')
  assert.match(result.detail, /broken_shelf_NN\.md/)
  assert.equal(existsSync(join(out, 'shelf_V_0-1-0.zip')), false)
  assert.equal(existsSync(join(out, 'versions.json')), false)
  assert.ok(result.throwaway && existsSync(join(result.throwaway, 'domaiNN_NN.md')))
})

test('a spec whose distributed concept cannot be instantiated writes no archive', async () => {
  const spec = join(domain, 'specs', 'bluepriNNts', 'shelf', 'spec_NN.md')
  writeFileSync(spec, SPEC.replace('container:: Shelf', 'container:: Cupboard'))
  const out = join(scratch, 'out')
  const result = await run({ out })

  assert.equal(result.ok, false)
  assert.match(result.detail, /Cupboard/)
  assert.equal(existsSync(out), false)
  assert.ok(existsSync(result.throwaway))
})

test('publish refuses a --domain that is not a domaiNN', async () => {
  rmSync(join(domain, 'domaiNN_NN.md'))
  const result = await run({ out: join(scratch, 'out') })
  assert.equal(result.ok, false)
  assert.equal(result.code, 'NOT_A_DOMAIN')
  assert.equal(result.throwaway, null)
})

test('publish refuses a bluepriNNt the domaiNN installed instead of owning', async () => {
  const blueprintsDir = join(domain, 'specs', 'bluepriNNts')
  recordProvenance(blueprintsDir, 'shelf', {
    version: 'V_0-1-0',
    tag: null,
    commit: null,
    distribution_url: null,
    digests: {},
    source: 'file',
    archive_digest: null,
  })
  const result = await run({ out: join(scratch, 'out') })
  assert.equal(result.ok, false)
  assert.equal(result.code, 'NOT_OWNED')
  assert.equal(result.throwaway, null)
})

test('publish refuses a version that is already published with other bytes', async () => {
  const out = join(scratch, 'out')
  assert.equal((await run({ out })).ok, true)
  // Same bytes again: idempotent.
  assert.equal((await run({ out })).ok, true)
  writeFileSync(
    join(domain, 'specs', 'bluepriNNts', 'shelf', 'procedures', 'usage_procedures_NN.md'),
    '# Changed\n',
  )
  const again = await run({ out })
  assert.equal(again.ok, false)
  assert.equal(again.code, 'VERSION_EXISTS')
})

test('fork copies an installed bluepriNNt as an owned one under a new name', async () => {
  const published = await run({ out: join(scratch, 'out') })
  const blueprintsDir = join(scratch, 'consumer_NN', 'specs', 'bluepriNNts')
  await installBlueprintFromFile({ file: published.archive, blueprintsDir })

  const forked = forkBlueprint({
    from: 'shelf',
    as: 'my-shelf',
    domain: join(scratch, 'consumer_NN'),
  })
  assert.equal(forked.ok, true, forked.detail)
  const manifest = JSON.parse(
    readFileSync(join(blueprintsDir, 'my-shelf', 'blueprint.json'), 'utf-8'),
  )
  assert.equal(manifest.name, 'my-shelf')
  assert.equal(manifest.contents, undefined, 'a fork is edited in place: no frozen contents[]')
  assert.equal(manifest.distribution_url, undefined)
  assert.equal(
    readProvenance(blueprintsDir, 'my-shelf').entry,
    null,
    'a fork is owned: no lock entry',
  )
  assert.ok(
    readProvenance(blueprintsDir, 'shelf').entry,
    'the installed original keeps its lock entry',
  )
  assert.ok(existsSync(join(blueprintsDir, 'my-shelf', 'spec_NN.md')))
})

test('fork refuses an owned source and an existing target', () => {
  const owned = forkBlueprint({ from: 'shelf', as: 'copy', domain })
  assert.equal(owned.ok, false)
  assert.equal(owned.code, 'NOT_INSTALLED')
  mkdirSync(join(domain, 'specs', 'bluepriNNts', 'taken'))
  recordProvenance(join(domain, 'specs', 'bluepriNNts'), 'shelf', {
    version: 'V_0-1-0',
    tag: null,
    commit: null,
    distribution_url: null,
    digests: {},
    source: 'file',
    archive_digest: null,
  })
  const taken = forkBlueprint({ from: 'shelf', as: 'taken', domain })
  assert.equal(taken.ok, false)
  assert.equal(taken.code, 'TARGET_EXISTS')
})

/* ── the skills-manager CLI ─────────────────────────────────────── */

const { spawnSync } = require('node:child_process')

const CLI = resolve(__dirname, '..', 'skills-manager.js')
const cli = (...args) =>
  spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf-8',
    env: { ...process.env, TMPDIR: scratch, TEMP: scratch, TMP: scratch },
  })

test('skills-manager publish writes the archive and prints where it went', () => {
  const out = join(scratch, 'out')
  const run = cli(
    'publish',
    'shelf',
    '--domain',
    domain,
    '--out',
    out,
    '--mcp-dir',
    dirname(MCP_BUNDLE),
  )
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /published shelf V_0-1-0/)
  assert.ok(existsSync(join(out, 'shelf_V_0-1-0.zip')))
})

test('skills-manager publish exits 1, writes nothing and prints the throwaway path on failure', () => {
  writeFileSync(
    join(domain, 'kNNowledge', 'broken_shelf_NN.md'),
    SAMPLE.replace(/# NN Note[\s\S]*$/, 'no elements\n'),
  )
  const out = join(scratch, 'out')
  const run = cli(
    'publish',
    'shelf',
    '--domain',
    domain,
    '--out',
    out,
    '--mcp-dir',
    dirname(MCP_BUNDLE),
  )
  assert.equal(run.status, 1)
  assert.match(run.stderr, /SAMPLE_INVALID/)
  assert.match(run.stderr, /throwaway domaiNN kept at /)
  assert.equal(existsSync(out), false)
})

test('skills-manager fork copies an installed bluepriNNt as an owned one', async () => {
  const published = await run({ out: join(scratch, 'out') })
  const consumer = join(scratch, 'consumer_NN')
  await installBlueprintFromFile({
    file: published.archive,
    blueprintsDir: join(consumer, 'specs', 'bluepriNNts'),
  })
  const forked = cli('fork', 'shelf', '--as', 'my-shelf', '--domain', consumer)
  assert.equal(forked.status, 0, forked.stderr)
  assert.match(forked.stdout, /forked shelf as my-shelf/)
  assert.ok(existsSync(join(consumer, 'specs', 'bluepriNNts', 'my-shelf', 'blueprint.json')))
})

test('the usage banner documents publish, fork and their options', () => {
  const help = cli('--help')
  assert.equal(help.status, 0)
  for (const fragment of [
    'publish <name> --domain <dir>',
    'fork <installed-name> --as <new-name>',
    '--out <dir>',
    '--domain <dir>',
    '--as <name>',
  ]) {
    assert.ok(help.stdout.includes(fragment), fragment)
  }
})

test('a domaiNN with no models yet publishes a package without samples', async () => {
  rmSync(join(domain, 'kNNowledge'), { recursive: true })
  const result = await run({ out: join(scratch, 'out') })
  assert.equal(result.ok, true, result.detail)
  assert.deepEqual(result.checks.samples, [])
})

/* ── case-sensitive mixed-case bluepriNNts ──────────────────────── */

const { execFileSync } = require('node:child_process')
const { pathToFileURL } = require('node:url')

/**
 * Enables NTFS per-directory case sensitivity on Windows so mixed-case path bugs reproduce on
 * developer machines, not only on Linux CI. On POSIX filesystems that are already case-sensitive
 * (Linux), the probe confirms it without touching fsutil.
 */
function ensureCaseSensitiveDir(dir) {
  if (process.platform === 'win32') {
    execFileSync('fsutil.exe', ['file', 'setCaseSensitiveInfo', dir, 'enable'], {
      stdio: 'pipe',
    })
  }
  const probe = join(dir, 'CaseProbe')
  writeFileSync(probe, 'ok')
  const isCaseSensitive = !existsSync(join(dir, 'caseprobe'))
  rmSync(probe, { force: true })
  assert.equal(isCaseSensitive, true, `${dir} must be case-sensitive for this test`)
}

test('mixed-case bluepriNNt publishes, installs, resolves samples, and forks on a case-sensitive fs', async () => {
  const csRoot = mkdtempSync(join(tmpdir(), 'nn-publish-cs-'))
  try {
    ensureCaseSensitiveDir(csRoot)

    const bpName = 'ShelfNN'
    const slug = 'shelfnn'
    const csDomain = join(csRoot, 'ShelfNN_NN')
    const owned = join(csDomain, 'specs', 'bluepriNNts', bpName)
    mkdirSync(join(owned, 'procedures'), { recursive: true })
    mkdirSync(join(csDomain, 'kNNowledge'), { recursive: true })
    writeFileSync(join(owned, 'spec_NN.md'), SPEC)
    writeFileSync(join(csDomain, 'domaiNN_NN.md'), '---\nlevel: 3\ntitle: "ShelfNN"\n---\n')
    writeFileSync(join(owned, 'procedures', 'usage_procedures_NN.md'), '# Usage\n')
    writeFileSync(
      join(owned, 'blueprint.json'),
      JSON.stringify({
        name: bpName,
        version: 'V_0-1-0',
        format_version: 'V_0-5-0',
        license: 'MIT',
        public: { tagline: 'Mixed-case shelf', install: 'Install the archive.' },
      }),
    )
    const mixedSample = SAMPLE.replace('name: "shelf"', `name: "${bpName}"`).replace(
      'url: "specs/bluepriNNts/shelf/spec_NN.md"',
      `url: "specs/bluepriNNts/${bpName}/spec_NN.md"`,
    )
    writeFileSync(join(csDomain, 'kNNowledge', 'demo_ShelfNN_NN.md'), mixedSample)

    const out = join(csRoot, 'out')
    const published = await publishBlueprint({
      name: bpName,
      domain: csDomain,
      out,
      mcpBundle: MCP_BUNDLE,
      tmpRoot: csRoot,
      quiet: true,
    })
    assert.equal(published.ok, true, published.detail)
    assert.equal(published.name, bpName)
    assert.equal(published.slug, slug)
    assert.equal(published.archive, join(out, `${slug}_V_0-1-0.zip`))

    // Archive carries declared name in blueprint.json, lowercase slug in zip filename / versions.json / README install line.
    const entries = readZip(readFileSync(published.archive))
    const byPath = new Map(entries.map((e) => [e.path, e.data]))
    const manifest = JSON.parse(byPath.get('blueprint.json').toString('utf-8'))
    assert.equal(manifest.name, bpName)
    const readme = byPath.get('README.md').toString('utf-8')
    assert.match(readme, /^# ShelfNN V_0-1-0/)
    assert.ok(
      readme.includes(`install --blueprint-file ${slug}_V_0-1-0.zip`),
      `README should reference lowercase archive name:\n${readme}`,
    )
    const versions = JSON.parse(readFileSync(join(out, 'versions.json'), 'utf-8'))
    assert.equal(versions.versions[0].file, `${slug}_V_0-1-0.zip`)

    // Install into a separate case-sensitive consumer domaiNN: folder and lock preserve declared case.
    const consumer = join(csRoot, 'consumer_NN')
    const consumerBlueprints = join(consumer, 'specs', 'bluepriNNts')
    mkdirSync(consumerBlueprints, { recursive: true })
    writeFileSync(join(consumer, 'domaiNN_NN.md'), '---\nlevel: 3\ntitle: "consumer"\n---\n')

    const installed = await installBlueprintFromFile({
      file: published.archive,
      blueprintsDir: consumerBlueprints,
    })
    assert.equal(installed.ok, true, installed.detail)
    assert.equal(installed.name, bpName)
    assert.equal(installed.path, join(consumerBlueprints, bpName))
    assert.equal(existsSync(join(consumerBlueprints, bpName, 'spec_NN.md')), true)
    assert.equal(existsSync(join(consumerBlueprints, slug)), false)
    assert.equal(readProvenance(consumerBlueprints, bpName).entry.source, 'file')
    assert.equal(readProvenance(consumerBlueprints, slug).entry, null)

    // The installed sample resolves against the case-preserved folder via nn-mcp validate_knowledge.
    // A domaiNN resolves only what it carries: give the hand-built consumer the meta-spec chain
    // the package pins, as hydration would.
    for (const meta of ['iNNfo_V_0-9-0_NN.md', 'defiNNition_V_0-1-0_NN.md']) {
      cpSync(join(SHIPPED_BLUEPRINTS, '..', meta), join(consumer, 'specs', meta))
    }
    const mcp = await import(pathToFileURL(MCP_BUNDLE).href)
    const sampleContent = readFileSync(
      join(consumerBlueprints, bpName, 'samples', 'demo_ShelfNN_NN.md'),
      'utf-8',
    )
    const checked = await mcp.dispatchTool('validate_knowledge', {
      domain: consumer,
      content: sampleContent,
    })
    const body = JSON.parse(checked.content[0].text)
    assert.equal(body.valid, true, checked.content[0].text)

    // Fork preserves case for both the installed source and the owned target.
    const forked = forkBlueprint({ from: bpName, as: 'MyShelfNN', domain: consumer })
    assert.equal(forked.ok, true, forked.detail)
    assert.equal(existsSync(join(consumerBlueprints, 'MyShelfNN', 'spec_NN.md')), true)
    const forkedManifest = JSON.parse(
      readFileSync(join(consumerBlueprints, 'MyShelfNN', 'blueprint.json'), 'utf-8'),
    )
    assert.equal(forkedManifest.name, 'MyShelfNN')
    assert.equal(readProvenance(consumerBlueprints, 'MyShelfNN').entry, null)
  } finally {
    rmSync(csRoot, { recursive: true, force: true })
  }
})
