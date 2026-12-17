'use strict'

/**
 * `publish` delivers the candidate `generate` wrote (cogNNitive #1365 §1).
 * Contract: openspec/changes/blueprint-publish/specs/blueprint-package/spec.md.
 *
 * Nothing here reaches the network. `gh` is replaced by an injected runner that answers
 * `auth status`, `pr list` and `pr create` itself and turns `repo clone` into a `git clone` of a
 * local bare repository, which stands in for `cogNNitive/cogNNitive_blueprints`. Every `git`
 * call is the real one, so the branch, the commit and the push are observed on that remote.
 */

const { test, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { execFileSync, spawnSync } = require('node:child_process')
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
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')

const { publishBlueprint, generateBlueprint } = require('./blueprint-publish.js')
const { createZip } = require('./blueprint-package.js')
const { parseArgs } = require('./cli-args.js')

const REPO_ROOT = resolve(__dirname, '..', '..')
const CLI = join(REPO_ROOT, 'scripts', 'skills-manager.js')
const MCP_BUNDLE = join(REPO_ROOT, 'iNNfo', 'packages', 'nn-mcp', 'bin', 'nn-mcp.bundle.js')
const NOTICE =
  'this blueprint is NOT official from Cognitive. Cognitive is not liable for blueprints published by third parties.'

// The clone commits as somebody; a CI runner has no git identity of its own.
for (const [key, value] of Object.entries({
  GIT_AUTHOR_NAME: 'publish-test',
  GIT_AUTHOR_EMAIL: 'publish-test@example.test',
  GIT_COMMITTER_NAME: 'publish-test',
  GIT_COMMITTER_EMAIL: 'publish-test@example.test',
})) {
  process.env[key] = value
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] })

let scratch
let domain
let outDir

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'nn-deliver-test-'))
  domain = join(scratch, 'shelf_NN')
  outDir = join(scratch, '_packages', 'shelf')
  mkdirSync(join(domain, 'specs', 'bluepriNNts', 'shelf'), { recursive: true })
  writeFileSync(join(domain, 'domaiNN_NN.md'), '---\nlevel: 3\ntitle: "shelf"\n---\n')
})

afterEach(() => rmSync(scratch, { recursive: true, force: true }))

/* ── fixtures ───────────────────────────────────────────────────── */

const VERSION = 'V_1-0-0'
const ARCHIVE = `shelf_${VERSION}.zip`
const BRANCH = `publish/shelf-${VERSION}`

/** An owned bluepriNNt and the candidate `generate` would have written for it. */
function makeCandidate({ version = VERSION } = {}) {
  const owned = join(domain, 'specs', 'bluepriNNts', 'shelf')
  const manifest = { name: 'shelf', version, format_version: 'V_0-5-0' }
  writeFileSync(join(owned, 'blueprint.json'), JSON.stringify(manifest))
  writeFileSync(join(owned, 'spec_NN.md'), `---\nblueprint_version: "${version}"\n---\n`)
  const bytes = createZip([
    { path: 'README.md', data: Buffer.from('# Shelf\n') },
    { path: 'blueprint.json', data: Buffer.from(JSON.stringify(manifest)) },
    { path: 'procedures/usage_procedures_NN.md', data: Buffer.from('# Usage\n') },
    { path: 'spec_NN.md', data: Buffer.from(`---\nblueprint_version: "${version}"\n---\n`) },
  ])
  mkdirSync(outDir, { recursive: true })
  const file = `shelf_${version}.zip`
  writeFileSync(join(outDir, file), bytes)
  const digest = sha256(bytes)
  writeFileSync(
    join(outDir, 'versions.json'),
    `${JSON.stringify({ name: 'shelf', versions: [{ version, file, digest: `sha256:${digest}` }] }, null, 2)}\n`,
  )
  return { digest, bytes }
}

/**
 * A packaging run under runs/, in the shape `procedure_record` writes it (one test below
 * records a real one through the engine, so this shape is checked against it).
 */
function recordRun({
  run = 'pkg1',
  name = 'shelf',
  digest,
  state = 'completed',
  showcase = true,
  procedure = 'bluepriNNt:domainn/procedures/package_domain_as_blueprint_procedures_NN.md',
}) {
  const dir = join(domain, 'runs', run)
  mkdirSync(join(dir, 'outputs', 'package-report'), { recursive: true })
  mkdirSync(join(dir, 'outputs', 'showcase-report'), { recursive: true })
  writeFileSync(
    join(dir, 'outputs', 'package-report', 'package-report.md'),
    `${name}_${VERSION}.zip sha256:${digest} 4 file(s)\n`,
  )
  writeFileSync(join(dir, 'outputs', 'showcase-report', 'showcase-report.md'), 'shown\n')
  const showcaseRows = showcase
    ? `\n## NN Step Run: Showcase Check\nslug:: showcase-check\nstatus:: done\nattempt:: 1\n`
    : ''
  const showcaseArtifact = showcase
    ? `\n## NN Run Artifact: Showcase Report\nslug:: showcase-report\nkind:: file\nstatus:: validated\nvalue:: runs/${run}/outputs/showcase-report/showcase-report.md\nrev:: 00\nstep:: showcase-check\n`
    : ''
  writeFileSync(
    join(dir, `${run}_runs_NN.md`),
    `---\nlevel: 3\ntitle: "${run}"\nclosed: true\n---\n\n# NN Procedure Run\n## NN Procedure Run: ${run}\nslug:: ${run}\nprocedure:: ${procedure}\nparams:: ${JSON.stringify(JSON.stringify({ name }))}\nseq:: 8\nstatus:: ${state}\n\n# NN Step Run\n\n## NN Step Run: Generate and Verify the Package\nslug:: generate-and-verify-the-package\nstatus:: done\nattempt:: 1\nnext:: showcase-check\n${showcaseRows}\n# NN Run Artifact\n\n## NN Run Artifact: Package Report\nslug:: package-report\nkind:: file\nstatus:: validated\nvalue:: runs/${run}/outputs/package-report/package-report.md\nrev:: 00\nstep:: generate-and-verify-the-package\n${showcaseArtifact}`,
  )
}

/** A bare repository standing in for cogNNitive_blueprints, its `main` seeded with `files`. */
function makeRemote(files) {
  const seed = join(scratch, 'seed')
  const bare = join(scratch, 'remote.git')
  mkdirSync(seed, { recursive: true })
  git(seed, 'init', '-q', '-b', 'main')
  for (const [rel, data] of Object.entries(files)) {
    mkdirSync(join(seed, rel, '..'), { recursive: true })
    writeFileSync(join(seed, rel), data)
  }
  git(seed, 'add', '-A')
  git(seed, 'commit', '-q', '-m', 'seed')
  git(scratch, 'clone', '-q', '--bare', seed, bare)
  return bare
}

/** A catalog `main` that already published shelf V_0-9-0, with its extracted tree. */
function publishedRemote(extra = {}) {
  const old = createZip([{ path: 'spec_NN.md', data: Buffer.from('old\n') }])
  return makeRemote({
    'catalog.json': '{"blueprints":{"shelf":{"tier":"free"}}}\n',
    'shelf/shelf_V_0-9-0.zip': old,
    'shelf/spec_NN.md': 'old\n',
    'shelf/stale-file.md': 'gone in the new version\n',
    'shelf/versions.json': `${JSON.stringify(
      {
        name: 'shelf',
        versions: [
          { version: 'V_0-9-0', file: 'shelf_V_0-9-0.zip', digest: `sha256:${sha256(old)}` },
        ],
      },
      null,
      2,
    )}\n`,
    ...extra,
  })
}

/** The injected runner: `gh` is answered here, `git` is real. */
function fakeRunner(remote, { auth = 'ok', openPr = null } = {}) {
  const calls = []
  const real = (cmd, args, opts = {}) => {
    const r = spawnSync(cmd, args, { cwd: opts.cwd, encoding: 'utf-8' })
    return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', error: r.error }
  }
  const answer = (stdout) => ({ status: 0, stdout, stderr: '' })
  const exec = (cmd, args, opts = {}) => {
    calls.push([cmd, ...args].join(' '))
    if (cmd !== 'gh') return real(cmd, args, opts)
    if (args[0] === 'auth') {
      if (auth === 'missing') {
        const error = Object.assign(new Error('spawnSync gh ENOENT'), { code: 'ENOENT' })
        return { status: null, stdout: '', stderr: '', error }
      }
      return auth === 'ok' ? answer('') : { status: 1, stdout: '', stderr: 'not logged in' }
    }
    if (args[0] === 'pr' && args[1] === 'list') {
      return answer(JSON.stringify(openPr ? [{ url: openPr, number: 9 }] : []))
    }
    if (args[0] === 'repo' && args[1] === 'clone')
      return real('git', ['clone', '-q', remote, args[3]])
    if (args[0] === 'pr' && args[1] === 'create') {
      return answer('https://github.com/cogNNitive/cogNNitive_blueprints/pull/9\n')
    }
    return { status: 1, stdout: '', stderr: `unexpected gh ${args.join(' ')}` }
  }
  return { exec, calls }
}

function publish(options = {}) {
  const lines = []
  const result = publishBlueprint({
    name: 'shelf',
    domain,
    to: 'curated',
    tmpRoot: scratch,
    log: (line) => lines.push(line),
    ...options,
  })
  return Promise.resolve(result).then((r) => ({ ...r, printed: lines.join('\n') }))
}

const branches = (bare) =>
  git(bare, 'for-each-ref', '--format=%(refname:short)', 'refs/heads')
    .split(/\r?\n/)
    .filter(Boolean)
    .sort()

/** Every file under `dir`, relative, with its sha256: proves a run wrote nothing. */
function snapshot(dir) {
  const out = {}
  const walk = (rel) => {
    for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const path = rel ? `${rel}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(path)
      else out[path] = sha256(readFileSync(join(dir, path)))
    }
  }
  if (existsSync(dir)) walk('')
  return out
}

/* ── Requirement: Publish Delivers A Generated Candidate ─────────── */

test('scenario: nothing was generated: NO_CANDIDATE, nothing written locally or remotely', async () => {
  const owned = join(domain, 'specs', 'bluepriNNts', 'shelf')
  writeFileSync(join(owned, 'blueprint.json'), JSON.stringify({ name: 'shelf', version: VERSION }))
  const remote = publishedRemote()
  const runner = fakeRunner(remote)
  const before = snapshot(scratch)
  const result = await publish({ exec: runner.exec })
  assert.equal(result.ok, false)
  assert.equal(result.code, 'NO_CANDIDATE')
  assert.deepEqual(runner.calls, [], 'nothing contacted')
  assert.deepEqual(snapshot(scratch), before, 'nothing written')
  assert.deepEqual(branches(remote), ['main'])
})

test('a candidate folder holding only an older version is still NO_CANDIDATE', async () => {
  makeCandidate({ version: 'V_0-9-9' })
  const owned = join(domain, 'specs', 'bluepriNNts', 'shelf')
  writeFileSync(join(owned, 'blueprint.json'), JSON.stringify({ name: 'shelf', version: VERSION }))
  const result = await publish({ exec: fakeRunner(publishedRemote()).exec })
  assert.equal(result.code, 'NO_CANDIDATE')
})

test('scenario: the archive changed after generation: DIGEST_MISMATCH, nothing written', async () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  writeFileSync(join(outDir, ARCHIVE), 'tampered')
  const runner = fakeRunner(publishedRemote())
  const before = snapshot(scratch)
  const result = await publish({ exec: runner.exec })
  assert.equal(result.code, 'DIGEST_MISMATCH')
  assert.deepEqual(runner.calls, [])
  assert.deepEqual(snapshot(scratch), before)
})

test('publish never builds: the delivered archive is the byte-identical generated one', async () => {
  const { bytes } = makeCandidate()
  recordRun({ digest: sha256(bytes) })
  const remote = publishedRemote()
  const result = await publish({ exec: fakeRunner(remote).exec })
  assert.equal(result.ok, true, result.detail)
  const shipped = execFileSync('git', ['show', `${BRANCH}:shelf/${ARCHIVE}`], { cwd: remote })
  assert.equal(sha256(shipped), sha256(bytes))
  assert.deepEqual(
    readdirSync(outDir).sort(),
    [ARCHIVE, 'versions.json'],
    'the candidate is untouched',
  )
})

/* ── Requirement: Publish Needs A Recorded Passing Gate ──────────── */

test('scenario: no run recorded: GATE_NOT_PASSED, no branch, commit or pull request', async () => {
  makeCandidate()
  const remote = publishedRemote()
  const runner = fakeRunner(remote)
  const result = await publish({ exec: runner.exec })
  assert.equal(result.code, 'GATE_NOT_PASSED')
  assert.match(result.detail, /package-domain-as-blueprint/)
  assert.deepEqual(runner.calls, [], 'no remote contacted')
  assert.deepEqual(branches(remote), ['main'])
})

test('scenario: the run covers another build: GATE_NOT_PASSED', async () => {
  makeCandidate()
  recordRun({ digest: 'a'.repeat(64) })
  const runner = fakeRunner(publishedRemote())
  const result = await publish({ exec: runner.exec })
  assert.equal(result.code, 'GATE_NOT_PASSED')
  assert.match(result.detail, /digest/)
  assert.deepEqual(runner.calls, [])
})

test('a run that is not completed, or never passed its showcase check, is no gate', async () => {
  const { digest } = makeCandidate()
  recordRun({ run: 'open1', digest, state: 'open' })
  recordRun({ run: 'noshow', digest, showcase: false })
  recordRun({ run: 'other', digest, name: 'cupboard' })
  const result = await publish({ exec: fakeRunner(publishedRemote()).exec })
  assert.equal(result.code, 'GATE_NOT_PASSED')
  assert.match(result.detail, /showcase/)
})

test('no flag skips, forces or fakes the gate', async () => {
  makeCandidate()
  const result = await publish({ exec: fakeRunner(publishedRemote()).exec, force: true })
  assert.equal(result.code, 'GATE_NOT_PASSED')
  const cli = spawnSync(
    process.execPath,
    [CLI, 'publish', 'shelf', '--domain', domain, '--to', 'curated', '--force'],
    { encoding: 'utf-8' },
  )
  assert.notEqual(cli.status, 0)
  assert.match(cli.stderr, /--force/)
})

test('a run the engine records passes the gate it is meant to pass', async () => {
  const { digest } = makeCandidate()
  const store = join(scratch, 'store')
  const shipped = join(REPO_ROOT, 'iNNfo', 'specs', 'bluepriNNts')
  for (const name of readdirSync(shipped)) {
    if (existsSync(join(shipped, name, 'spec_NN.md'))) {
      cpSync(join(shipped, name), join(store, name), { recursive: true })
    }
  }
  const previous = process.env.INNFO_GLOBAL_DIR
  const previousRefresh = process.env.INNFO_CONSOLE_REFRESH
  process.env.INNFO_GLOBAL_DIR = store
  // procedure_record asks for a detached console worker that keeps writing into engine_NN
  // after the call returns; this test is about the delivery gate, so no worker may exist.
  process.env.INNFO_CONSOLE_REFRESH = 'off'
  try {
    const engine = await import(pathToFileURL(MCP_BUNDLE).href)
    const call = async (tool, args) => {
      const r = await engine.dispatchTool(tool, args)
      assert.notEqual(r.isError, true, `${tool}: ${r.content[0].text}`)
      return JSON.parse(r.content[0].text)
    }
    const engineDomain = join(scratch, 'engine_NN')
    await call('init_domain', { dir: engineDomain, name: 'engine' })
    cpSync(
      join(domain, 'specs', 'bluepriNNts', 'shelf'),
      join(engineDomain, 'specs', 'bluepriNNts', 'shelf'),
      {
        recursive: true,
      },
    )
    await call('procedure_start', {
      domain: engineDomain,
      procedure: 'package-domain-as-blueprint',
      params: { name: 'shelf' },
      run: 'pkg1',
      actor: 'agent',
    })
    const steps = [
      ['consolidate-the-declared-structure', {}],
      ['resolve-consolidation-conflicts', { outcome: 'clean', value: 'none' }],
      ['confirm-the-public-story', {}],
      ['list-the-package', { outputs: { 'package-listing': { text: 'spec_NN.md\n' } } }],
      ['gate-private-data', { outcome: 'clear', value: 'none' }],
      [
        'generate-and-verify-the-package',
        { outputs: { 'package-report': { text: `${ARCHIVE} sha256:${digest} 4 file(s)\n` } } },
      ],
    ]
    for (const [step, extra] of steps) {
      await call('procedure_record', {
        domain: engineDomain,
        run: 'pkg1',
        action: 'complete',
        step,
        actor: 'agent',
        ...extra,
      })
    }
    const options = { domain: engineDomain, out: outDir, dryRun: true }
    const before = await publish(options)
    assert.equal(before.code, 'GATE_NOT_PASSED', 'a run still waiting on its showcase check')
    await call('procedure_record', {
      domain: engineDomain,
      run: 'pkg1',
      action: 'complete',
      step: 'showcase-check',
      actor: 'human',
      value: 'pass',
      outputs: { 'showcase-report': { text: 'every concept shown\n' } },
      finish: true,
    })
    const after = await publish(options)
    assert.equal(after.ok, true, after.detail)
  } finally {
    if (previous === undefined) delete process.env.INNFO_GLOBAL_DIR
    else process.env.INNFO_GLOBAL_DIR = previous
    if (previousRefresh === undefined) delete process.env.INNFO_CONSOLE_REFRESH
    else process.env.INNFO_CONSOLE_REFRESH = previousRefresh
  }
})

/* ── Requirement: Curated Publish Opens A Pull Request ───────────── */

test('scenario: a new version is delivered as a pull request', async () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  const remote = publishedRemote()
  const mainBefore = git(remote, 'rev-parse', 'main').trim()
  const runner = fakeRunner(remote)
  const result = await publish({ exec: runner.exec })
  assert.equal(result.ok, true, result.detail)
  assert.equal(result.url, 'https://github.com/cogNNitive/cogNNitive_blueprints/pull/9')
  assert.match(result.printed, /https:\/\/github\.com\/cogNNitive\/cogNNitive_blueprints\/pull\/9/)

  assert.equal(git(remote, 'rev-parse', 'main').trim(), mainBefore, 'main is untouched')
  assert.deepEqual(branches(remote), ['main', BRANCH])
  assert.equal(git(remote, 'rev-list', '--count', `main..${BRANCH}`).trim(), '1', 'one commit')
  assert.equal(
    git(remote, 'log', '-1', '--format=%s', BRANCH).trim(),
    `feat(shelf): publish ${VERSION}`,
  )

  const changed = git(remote, 'diff', '--name-status', 'main', BRANCH).trim().split(/\r?\n/).sort()
  assert.deepEqual(changed, [
    'A\tshelf/README.md',
    'A\tshelf/blueprint.json',
    'A\tshelf/procedures/usage_procedures_NN.md',
    `A\tshelf/${ARCHIVE}`,
    'D\tshelf/stale-file.md',
    'M\tshelf/spec_NN.md',
    'M\tshelf/versions.json',
  ])
  const before = JSON.parse(git(remote, 'show', 'main:shelf/versions.json'))
  const after = JSON.parse(git(remote, 'show', `${BRANCH}:shelf/versions.json`))
  assert.deepEqual(after, {
    name: 'shelf',
    versions: [...before.versions, { version: VERSION, file: ARCHIVE, digest: `sha256:${digest}` }],
  })

  assert.ok(runner.calls.includes('gh auth status'))
  const create = runner.calls.find((c) => c.startsWith('gh pr create'))
  assert.ok(create, runner.calls.join('\n'))
  assert.match(create, /--base main/)
  assert.match(create, new RegExp(`--head ${BRANCH}`))
  assert.equal(
    runner.calls.some((c) => /\bmerge\b|--auto/.test(c)),
    false,
    'never merges',
  )
  assert.equal(
    runner.calls.some((c) => c.startsWith('git') && / push .*\bmain\b/.test(c)),
    false,
    'never pushes main',
  )
})

test('mixed-case bluepriNNt preserves canonical directory name and versions.json name on curated publish (#1442)', async () => {
  const bpName = 'coNNtent'
  const slug = 'conntent'
  const version = 'V_0-38-0'
  const archive = `${slug}_${version}.zip`
  const branch = `publish/${bpName}-${version}`

  const mixedDomain = join(scratch, 'coNNtent_NN')
  const owned = join(mixedDomain, 'specs', 'bluepriNNts', bpName)
  const mixedOut = join(scratch, '_packages', slug)
  mkdirSync(owned, { recursive: true })
  writeFileSync(join(mixedDomain, 'domaiNN_NN.md'), '---\nlevel: 3\ntitle: "coNNtent"\n---\n')
  const manifest = { name: bpName, version, format_version: 'V_0-5-0' }
  writeFileSync(join(owned, 'blueprint.json'), JSON.stringify(manifest))
  writeFileSync(join(owned, 'spec_NN.md'), `---\nblueprint_version: "${version}"\n---\n`)
  const bytes = createZip([
    { path: 'README.md', data: Buffer.from('# coNNtent\n') },
    { path: 'blueprint.json', data: Buffer.from(JSON.stringify(manifest)) },
    { path: 'spec_NN.md', data: Buffer.from(`---\nblueprint_version: "${version}"\n---\n`) },
  ])
  mkdirSync(mixedOut, { recursive: true })
  writeFileSync(join(mixedOut, archive), bytes)
  const digest = sha256(bytes)
  writeFileSync(
    join(mixedOut, 'versions.json'),
    `${JSON.stringify({ name: bpName, versions: [{ version, file: archive, digest: `sha256:${digest}` }] }, null, 2)}\n`,
  )

  // Record a passing packaging run in mixedDomain.
  const runDir = join(mixedDomain, 'runs', 'pkg-mixed')
  mkdirSync(join(runDir, 'outputs', 'package-report'), { recursive: true })
  mkdirSync(join(runDir, 'outputs', 'showcase-report'), { recursive: true })
  writeFileSync(
    join(runDir, 'outputs', 'package-report', 'package-report.md'),
    `${archive} sha256:${digest} 3 file(s)\n`,
  )
  writeFileSync(join(runDir, 'outputs', 'showcase-report', 'showcase-report.md'), 'shown\n')
  writeFileSync(
    join(runDir, 'pkg-mixed_runs_NN.md'),
    `---\nlevel: 3\ntitle: "pkg-mixed"\nclosed: true\n---\n\n# NN Procedure Run\n## NN Procedure Run: pkg-mixed\nslug:: pkg-mixed\nprocedure:: bluepriNNt:domainn/procedures/package_domain_as_blueprint_procedures_NN.md\nparams:: ${JSON.stringify(JSON.stringify({ name: bpName }))}\nseq:: 8\nstatus:: completed\n\n# NN Step Run\n\n## NN Step Run: Showcase Check\nslug:: showcase-check\nstatus:: done\nattempt:: 1\n\n# NN Run Artifact\n\n## NN Run Artifact: Package Report\nslug:: package-report\nkind:: file\nstatus:: validated\nvalue:: runs/pkg-mixed/outputs/package-report/package-report.md\nrev:: 00\nstep:: generate-and-verify-the-package\n\n## NN Run Artifact: Showcase Report\nslug:: showcase-report\nkind:: file\nstatus:: validated\nvalue:: runs/pkg-mixed/outputs/showcase-report/showcase-report.md\nrev:: 00\nstep:: showcase-check\n`,
  )

  const oldArchive = `${slug}_V_0-37-0.zip`
  const oldBytes = createZip([{ path: 'spec_NN.md', data: Buffer.from('old\n') }])
  const remote = makeRemote({
    [`${bpName}/${oldArchive}`]: oldBytes,
    [`${bpName}/spec_NN.md`]: 'old\n',
    [`${bpName}/versions.json`]: `${JSON.stringify(
      {
        name: bpName,
        versions: [{ version: 'V_0-37-0', file: oldArchive, digest: `sha256:${sha256(oldBytes)}` }],
      },
      null,
      2,
    )}\n`,
  })

  // Dry run reports canonical package directory and branch.
  const dry = await publish({ name: bpName, domain: mixedDomain, dryRun: true })
  assert.equal(dry.ok, true, dry.detail)
  assert.equal(dry.branch, branch)
  assert.ok(dry.printed.includes(`${bpName}/${archive}`), dry.printed)
  assert.ok(dry.printed.includes(`${bpName}/versions.json`), dry.printed)

  // Real curated publish writes into coNNtent/ (never conntent/) and passes verifyRepo.
  const runner = fakeRunner(remote)
  const result = await publish({ name: bpName, domain: mixedDomain, exec: runner.exec })
  assert.equal(result.ok, true, result.detail)
  assert.equal(result.branch, branch)
  assert.deepEqual(branches(remote), ['main', branch])
  const changed = git(remote, 'diff', '--name-status', 'main', branch).trim().split(/\r?\n/).sort()
  assert.deepEqual(changed, [
    `A\t${bpName}/README.md`,
    `A\t${bpName}/blueprint.json`,
    `A\t${bpName}/${archive}`,
    `M\t${bpName}/spec_NN.md`,
    `M\t${bpName}/versions.json`,
  ])
  const after = JSON.parse(git(remote, 'show', `${branch}:${bpName}/versions.json`))
  assert.equal(after.name, bpName)
  assert.equal(after.versions.length, 2)
  assert.deepEqual(after.versions[1], {
    version,
    file: archive,
    digest: `sha256:${digest}`,
  })
})

test('catalog.json is never edited', async () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  const remote = publishedRemote()
  const result = await publish({ exec: fakeRunner(remote).exec })
  assert.equal(result.ok, true, result.detail)
  assert.equal(git(remote, 'diff', '--name-only', 'main', BRANCH, '--', 'catalog.json').trim(), '')
})

test('scenario: the repository gate fails: nothing pushed, each violation printed', async () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  // A package on main lists an archive that is not there: verifyRepo reports it on any branch.
  const remote = publishedRemote({
    'other/versions.json': `${JSON.stringify({
      name: 'other',
      versions: [
        { version: 'V_0-1-0', file: 'other_V_0-1-0.zip', digest: `sha256:${'b'.repeat(64)}` },
      ],
    })}\n`,
  })
  const runner = fakeRunner(remote)
  const result = await publish({ exec: runner.exec })
  assert.equal(result.ok, false)
  assert.equal(result.code, 'REPO_GATE_FAILED')
  assert.match(result.printed, /other\/other_V_0-1-0\.zip: missing/)
  assert.deepEqual(branches(remote), ['main'], 'nothing pushed')
  assert.equal(
    runner.calls.some((c) => c.startsWith('gh pr create')),
    false,
  )
})

/* ── Requirement: Publish Never Rewrites A Published Version ─────── */

test('scenario: the version is already published: VERSION_EXISTS, no pull request', async () => {
  const { digest, bytes } = makeCandidate()
  recordRun({ digest })
  const remote = makeRemote({
    [`shelf/${ARCHIVE}`]: bytes,
    'shelf/versions.json': `${JSON.stringify({
      name: 'shelf',
      versions: [{ version: VERSION, file: ARCHIVE, digest: `sha256:${digest}` }],
    })}\n`,
  })
  const runner = fakeRunner(remote)
  const result = await publish({ exec: runner.exec })
  assert.equal(result.code, 'VERSION_EXISTS', 'refused even for identical bytes')
  assert.equal(
    runner.calls.some((c) => c.startsWith('gh pr create')),
    false,
  )
  assert.deepEqual(branches(remote), ['main'])
})

test('scenario: a foreign index is refused: PACKAGE_MISMATCH, nothing pushed', async () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  const remote = makeRemote({
    'shelf/versions.json': `${JSON.stringify({ name: 'cupboard', versions: [] })}\n`,
  })
  const runner = fakeRunner(remote)
  const result = await publish({ exec: runner.exec })
  assert.equal(result.code, 'PACKAGE_MISMATCH')
  assert.deepEqual(branches(remote), ['main'])
  assert.equal(git(remote, 'show', 'main:shelf/versions.json').includes('cupboard'), true)
})

/* ── Requirement: Publish Fails Closed Without gh ───────────────── */

test('scenario: gh is not authenticated: GH_UNAVAILABLE, no clone, branch or commit', async () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  const remote = publishedRemote()
  for (const auth of ['denied', 'missing']) {
    const runner = fakeRunner(remote, { auth })
    const result = await publish({ exec: runner.exec })
    assert.equal(result.code, 'GH_UNAVAILABLE', auth)
    assert.deepEqual(runner.calls, ['gh auth status'], auth)
  }
  assert.deepEqual(branches(remote), ['main'])
})

test('scenario: the run is repeated while the pull request is open', async () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  const remote = publishedRemote()
  const open = 'https://github.com/cogNNitive/cogNNitive_blueprints/pull/9'
  const runner = fakeRunner(remote, { openPr: open })
  const result = await publish({ exec: runner.exec })
  assert.equal(result.ok, true)
  assert.equal(result.url, open)
  assert.match(result.printed, /pull\/9/)
  assert.equal(
    runner.calls.some((c) => c.startsWith('gh repo clone')),
    false,
  )
  assert.equal(
    runner.calls.some((c) => c.startsWith('gh pr create')),
    false,
  )
  assert.deepEqual(branches(remote), ['main'])
})

/* ── Requirement: Third-Party Publish Writes Nothing Remote ─────── */

test('scenario: the author prints the upload list', async () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  const runner = fakeRunner(publishedRemote())
  const before = snapshot(scratch)
  const result = await publish({
    to: 'third-party',
    address: 'https://example.test/shelf',
    exec: runner.exec,
  })
  assert.equal(result.ok, true, result.detail)
  assert.deepEqual(runner.calls, [], 'no gh, no host')
  assert.deepEqual(snapshot(scratch), before, 'nothing written')
  const lines = result.printed.split('\n')
  assert.ok(lines.includes(join(outDir, ARCHIVE)), result.printed)
  assert.ok(lines.includes(join(outDir, 'versions.json')), result.printed)
  assert.match(result.printed, /package address: https:\/\/example\.test\/shelf$/m)
  assert.ok(result.printed.includes(NOTICE))
})

test('third-party without --address says the address depends on the host', async () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  const result = await publish({ to: 'third-party', exec: fakeRunner(publishedRemote()).exec })
  assert.equal(result.ok, true, result.detail)
  assert.match(result.printed, /depends on where you host/)
  assert.ok(result.printed.includes(NOTICE))
})

test('third-party publish is gated too', async () => {
  makeCandidate()
  const result = await publish({ to: 'third-party', exec: fakeRunner(publishedRemote()).exec })
  assert.equal(result.code, 'GATE_NOT_PASSED')
})

/* ── Requirement: Dry Run Writes Nothing ────────────────────────── */

test('scenario: a dry run changes nothing', async () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  const remote = publishedRemote()
  const runner = fakeRunner(remote)
  const before = snapshot(scratch)
  const result = await publish({ dryRun: true, exec: runner.exec })
  assert.equal(result.ok, true, result.detail)
  assert.deepEqual(runner.calls, [], 'no clone, push or gh call')
  assert.deepEqual(branches(remote), ['main'])
  assert.deepEqual(snapshot(scratch), before)
  assert.match(result.printed, new RegExp(`feat\\(shelf\\): publish ${VERSION}`))
  for (const path of [
    `shelf/${ARCHIVE}`,
    'shelf/versions.json',
    'shelf/spec_NN.md',
    'shelf/README.md',
  ]) {
    assert.ok(result.printed.includes(path), path)
  }
})

test('a dry run still applies every local refusal', async () => {
  makeCandidate()
  const result = await publish({ dryRun: true, exec: fakeRunner(publishedRemote()).exec })
  assert.equal(result.code, 'GATE_NOT_PASSED')
})

/* ── the CLI ────────────────────────────────────────────────────── */

const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf-8' })

test('skills-manager publish --dry-run prints the pull request it would open', () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  const run = cli('publish', 'shelf', '--domain', domain, '--to', 'curated', '--dry-run')
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, new RegExp(`feat\\(shelf\\): publish ${VERSION}`))
  assert.match(run.stdout, new RegExp(BRANCH))
})

test('skills-manager publish --to third-party --address prints the upload list and the address', () => {
  const { digest } = makeCandidate()
  recordRun({ digest })
  const run = cli(
    'publish',
    'shelf',
    '--domain',
    domain,
    '--to',
    'third-party',
    '--address',
    'https://example.test/shelf',
  )
  assert.equal(run.status, 0, run.stderr)
  assert.ok(run.stdout.split(/\r?\n/).includes(join(outDir, ARCHIVE)), run.stdout)
  assert.match(run.stdout, /https:\/\/example\.test\/shelf/)
})

test('skills-manager publish exits 1 with the refusal code', () => {
  makeCandidate()
  const run = cli('publish', 'shelf', '--domain', domain, '--to', 'curated')
  assert.equal(run.status, 1)
  assert.match(run.stderr, /GATE_NOT_PASSED/)
})

test('skills-manager publish refuses an unknown target', () => {
  const run = cli('publish', 'shelf', '--domain', domain, '--to', 'elsewhere')
  assert.equal(run.status, 1)
  assert.match(run.stderr, /--to curated\|third-party/)
})

test('the usage banner documents publish and its options', () => {
  const help = cli('--help')
  assert.equal(help.status, 0)
  for (const fragment of [
    'publish <name> --domain <dir> --to <curated|third-party>',
    '--address <base-url>',
    '--dry-run',
    'GATE_NOT_PASSED',
  ]) {
    assert.ok(help.stdout.includes(fragment), fragment)
  }
})

/* ── touched commands keep their behaviour ──────────────────────── */

test('install keeps parsing --third-party as consent, next to publish --to third-party', () => {
  const install = parseArgs([
    'install',
    '--blueprint',
    'shelf',
    '--third-party',
    '--blueprint-url',
    'u',
  ])
  assert.equal(install.thirdParty, true)
  assert.equal(install.blueprint, 'shelf')
  assert.equal(install.blueprintUrl, 'u')
  assert.equal(install.to, null)
  const publishArgs = parseArgs(['publish', 'shelf', '--to', 'third-party'])
  assert.equal(publishArgs.to, 'third-party')
  assert.equal(publishArgs.thirdParty, false)
})

test('generate still writes the candidate publish delivers', async () => {
  const owned = join(domain, 'specs', 'bluepriNNts', 'shelf')
  writeFileSync(
    join(owned, 'spec_NN.md'),
    '---\nlevel: 2\nblueprint_version: "V_0-1-0"\ntitle: "Shelf"\n---\n\n# NN Concept Definition\n\n## NN Concept Definition: Note\ntype:: list\n',
  )
  writeFileSync(
    join(owned, 'blueprint.json'),
    JSON.stringify({ name: 'shelf', version: 'V_0-1-0', format_version: 'V_0-5-0' }),
  )
  const store = join(scratch, 'store')
  const shipped = join(REPO_ROOT, 'iNNfo', 'specs', 'bluepriNNts')
  for (const name of readdirSync(shipped)) {
    if (existsSync(join(shipped, name, 'spec_NN.md'))) {
      cpSync(join(shipped, name), join(store, name), { recursive: true })
    }
  }
  const previous = process.env.INNFO_GLOBAL_DIR
  process.env.INNFO_GLOBAL_DIR = store
  try {
    const generated = await generateBlueprint({
      name: 'shelf',
      domain,
      mcpBundle: MCP_BUNDLE,
      tmpRoot: scratch,
      quiet: true,
    })
    assert.equal(generated.ok, true, generated.detail)
    assert.equal(generated.archive, join(outDir, 'shelf_V_0-1-0.zip'))
    recordRun({ digest: generated.digest })
    const result = await publish({ dryRun: true })
    assert.equal(result.ok, true, result.detail)
  } finally {
    if (previous === undefined) delete process.env.INNFO_GLOBAL_DIR
    else process.env.INNFO_GLOBAL_DIR = previous
  }
})
