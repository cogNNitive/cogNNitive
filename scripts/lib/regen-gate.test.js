#!/usr/bin/env node
'use strict'

/**
 * scripts/lib/regen-gate.test.js
 *
 * Behaviour tests for the derived-artifact gate (`npm run check:regen`): the pass runs
 * first, then a tracked-path diff decides. Every case runs git for real against a
 * throwaway repository in the OS temp dir — never this repository's history — and
 * asserts through the public interface of the module (`checkRegen`, `listChangedPaths`,
 * `parseRegenMode`, `formatFailure`), not its internals.
 *
 * The last block asserts the wiring in `scripts/verify.js`: the twelve per-artifact
 * freshness steps are one gate, the gate is serial, and `--fast` leaves it out.
 */

const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')

const {
  checkRegen,
  formatFailure,
  listChangedPaths,
  parseRegenMode,
  passOutputGlobs,
} = require('./regen-gate.js')
const { FRESHNESS_GUARDS } = require('./freshness-guards.js')
const { GENERATORS, globToRegExp } = require('./artifact-lanes.js')
const { buildSteps } = require('../verify.js')

const repoRoot = path.resolve(__dirname, '..', '..')

/** Runs git in `cwd` and returns trimmed stdout. */
function git(cwd, ...args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

const { makeGitTestRepo } = require('./git-test-repo.js')

/** Creates a throwaway git repository with `files` committed on `main`. */
function makeRepo(files) {
  return makeGitTestRepo({ prefix: 'regen-gate-test-', files })
}

/** Writes `{ relativePath: content }` under `root`, creating parent directories. */
function writeFiles(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel.split('/').join(path.sep))
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content)
  }
}

test('parseRegenMode reads --check as the gate and anything else as a write pass', () => {
  assert.equal(parseRegenMode([]), 'write', 'npm run regen writes')
  assert.equal(parseRegenMode(['--check']), 'check', 'npm run check:regen compares')
  assert.equal(
    parseRegenMode(['--verbose', '--check']),
    'check',
    '--check wins next to another flag',
  )
  assert.equal(parseRegenMode(['--checker']), 'write', 'only the exact flag counts')
})

test('listChangedPaths reports tracked changes and ignores an untracked file', () => {
  const root = makeRepo({ 'src.ts': 'one\n', 'art.js': 'generated one\n' })
  try {
    const clean = listChangedPaths({ root })
    assert.equal(clean.ok, true, 'a clean tree is readable')
    assert.deepEqual(clean.paths, [], 'a clean tree has no drift')

    writeFiles(root, { 'art.js': 'generated two\n' })
    assert.deepEqual(listChangedPaths({ root }).paths, ['art.js'], 'a rewritten artifact is drift')

    writeFiles(root, { 'notes.txt': 'scratch\n' })
    assert.deepEqual(
      listChangedPaths({ root }).paths,
      ['art.js'],
      'an untracked scratch file is not drift: the gate compares tracked paths only',
    )

    fs.rmSync(path.join(root, 'art.js'))
    assert.deepEqual(
      listChangedPaths({ root }).paths,
      ['art.js'],
      'a deleted artifact is drift too',
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('listChangedPaths reports a clear error outside a git work tree', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'regen-gate-nogit-'))
  try {
    const res = listChangedPaths({ root })
    assert.equal(res.ok, false, 'no git means no comparison')
    assert.match(String(res.error), /git/i, 'the error names the failing tool')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('formatFailure names every path and the command that fixes it', () => {
  const message = formatFailure(['a/b.js', 'c/d.cjs'])
  assert.match(message, /a\/b\.js/, 'first path listed')
  assert.match(message, /c\/d\.cjs/, 'second path listed')
  assert.match(message, /2 path\(s\)/, 'the count is stated')
  assert.match(message, /npm run regen/, 'the fix command is printed')
})

test('checkRegen is green when the pass changes nothing and leaves the tree untouched', () => {
  const root = makeRepo({ 'art.js': 'generated\n' })
  try {
    let ran = 0
    const res = checkRegen({ root, runPass: () => ((ran += 1), { status: 0, output: '' }) })
    assert.equal(ran, 1, 'the pass runs')
    assert.equal(res.ok, true, 'nothing changed: green')
    assert.deepEqual(res.paths, [], 'no paths reported')
    assert.equal(git(root, 'status', '--porcelain'), '', 'a passing gate leaves the tree clean')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('checkRegen goes red on a stale artifact and names it', () => {
  const root = makeRepo({ 'src.ts': 'v2\n', 'art.js': 'generated from v1\n' })
  try {
    // The pass reproduces the artifact from the source, exactly as `npm run regen` does.
    const res = checkRegen({
      root,
      runPass: () => {
        writeFiles(root, { 'art.js': 'generated from v2\n' })
        return { status: 0, output: '' }
      },
    })
    assert.equal(res.ok, false, 'a pass that moves a tracked path is drift')
    assert.deepEqual(res.paths, ['art.js'], 'the stale artifact is the one named')
    assert.match(res.message, /art\.js/)
    assert.match(res.message, /npm run regen/, 'the reader is told how to fix it')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('checkRegen reports the artifact a dirty source change moved, and not the source itself', () => {
  const root = makeRepo({ 'src.ts': 'v1\n', 'art.js': 'generated from v1\n' })
  try {
    // The author's work in progress: a source edit not committed yet. The pass rewrites the
    // artifact from it. The artifact differs from HEAD, so the gate names it; the source file
    // is hand-written and off the pass's surface, so it is not the gate's business.
    writeFiles(root, { 'src.ts': 'v2\n' })
    const res = checkRegen({
      root,
      outputs: ['art.js'],
      runPass: () => {
        writeFiles(root, { 'art.js': 'generated from v2\n' })
        return { status: 0, output: '' }
      },
    })
    assert.equal(res.ok, false, 'the artifact itself does not match HEAD: that IS drift')
    assert.deepEqual(res.paths, ['art.js'], 'only the path the pass owns is reported')
    assert.equal(
      res.paths.includes('src.ts'),
      false,
      "the author's own uncommitted edit is not the gate's business",
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('checkRegen judges an artifact that was already dirty before the pass, against HEAD', () => {
  // The measured defect, twice in one day: a session regenerated a bundle, so the bundle was
  // already modified in its worktree; the pass reproduced those same bytes; the old gate
  // subtracted the path as "already dirty" and went green, while the same content failed in
  // CI on the clean checkout. The verdict has to be the same on both, so the comparison is
  // against HEAD and the pre-existing modification cannot mask anything.
  const root = makeRepo({ 'src.ts': 'v1\n', 'art.js': 'generated from v1\n' })
  try {
    writeFiles(root, { 'src.ts': 'v2\n', 'art.js': 'generated from v2\n' })
    const res = checkRegen({
      root,
      outputs: ['art.js'],
      runPass: () => {
        // Deterministic: the generator reproduces exactly the bytes already on disk.
        writeFiles(root, { 'art.js': 'generated from v2\n' })
        return { status: 0, output: '' }
      },
    })
    assert.equal(res.ok, false, 'a dirty artifact cannot mask drift by being dirty already')
    assert.deepEqual(res.paths, ['art.js'], 'the path that differs from HEAD is named')
    assert.match(res.message, /art\.js/, 'the failure names the file to commit')
    assert.match(res.message, /HEAD/, 'the failure says what the bytes are compared against')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('checkRegen is green when an already-dirty artifact matches HEAD after the pass', () => {
  // A path that was dirty before and is rewritten back to the committed bytes is healed, not
  // drift: the pass produced exactly what HEAD carries, which is all the gate claims.
  const root = makeRepo({ 'art.js': 'generated from v1\n' })
  try {
    writeFiles(root, { 'art.js': 'scratch, wrong\n' })
    const res = checkRegen({
      root,
      outputs: ['art.js'],
      runPass: () => {
        writeFiles(root, { 'art.js': 'generated from v1\n' })
        return { status: 0, output: '' }
      },
    })
    assert.equal(res.ok, true, 'the pass restored the committed bytes: nothing to report')
    assert.deepEqual(res.paths, [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('checkRegen fails the gate when the pass itself fails', () => {
  const root = makeRepo({ 'art.js': 'generated\n' })
  try {
    const res = checkRegen({ root, runPass: () => ({ status: 1, output: 'boom: tsc failed' }) })
    assert.equal(res.ok, false, 'a failed pass is a failed gate')
    assert.match(res.message, /boom: tsc failed/, 'the pass output survives into the message')
    assert.match(res.message, /npm run regen/, 'the fix command is still printed')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

const SHARED_BUNDLE = 'iNNfo/packages/nn-mcp/bin/nn-mcp.bundle.js'

test('tolerant: a shared artifact that moves with its source belongs to the lane, not the branch', () => {
  const root = makeRepo({ 'src.ts': 'v1\n', [SHARED_BUNDLE]: 'bundle from v1\n' })
  try {
    const res = checkRegen({
      root,
      tolerant: true,
      outputs: [SHARED_BUNDLE],
      runPass: () => {
        writeFiles(root, { [SHARED_BUNDLE]: 'bundle from v1, rebuilt\n' })
        return { status: 0, output: '' }
      },
    })
    assert.equal(res.ok, true, 'the write-back lane owns that file after the merge')
    assert.deepEqual(res.allowed, [SHARED_BUNDLE], 'the artifact is named as the lane work')
    assert.match(res.message, /committed on/, 'the message says where it lands')
    assert.match(res.message, /build bundle/, 'the reader sees which class of file it is')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('tolerant: a path the generator is not allowed to own still fails the gate', () => {
  const root = makeRepo({ 'src.ts': 'v1\n', 'scripts/hand-written.mjs': 'a\n' })
  try {
    const res = checkRegen({
      root,
      tolerant: true,
      // The pass declares one output; writing a second, clean-before path is a generator
      // outside its surface, and no lane waiver covers that.
      outputs: [SHARED_BUNDLE],
      runPass: () => {
        writeFiles(root, { 'scripts/hand-written.mjs': 'b\n' })
        return { status: 0, output: '' }
      },
    })
    assert.equal(res.ok, false, 'a generator writing outside its surface is never waived')
    assert.deepEqual(res.paths, ['scripts/hand-written.mjs'], 'the foreign path is the one named')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

const FIXTURE = 'test/fixtures/testlab/domaiNN_console.html'
/** Same shape as `withoutStamps`: the export wall clock carries no content. */
const maskStamps = (text) => text.replace(/"generated":\s*"[^"]*"/g, '"generated":"<stamp>"')

test('stampMasked: a fixture whose only difference is its wall clock does not fail the gate', () => {
  const root = makeRepo({
    [FIXTURE]: '<html>{"generated":"2026-01-01T00:00:00Z","body":"x"}</html>\n',
  })
  try {
    const res = checkRegen({
      root,
      outputs: [FIXTURE],
      stampMasked: [{ path: FIXTURE, mask: maskStamps }],
      runPass: () => {
        writeFiles(root, {
          [FIXTURE]: '<html>{"generated":"2026-12-01T00:00:00Z","body":"x"}</html>\n',
        })
        return { status: 0, output: '' }
      },
    })
    assert.equal(res.ok, true, 'the export timestamp is not content drift')
    assert.deepEqual(res.paths, [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('stampMasked: content drift in the fixture fails, even when it was already dirty', () => {
  const committed = '<html>{"generated":"2026-01-01T00:00:00Z","body":"x"}</html>\n'
  const drifted = '<html>{"generated":"2026-01-01T00:00:00Z","body":"y"}</html>\n'
  const root = makeRepo({ [FIXTURE]: committed })
  try {
    writeFiles(root, { [FIXTURE]: drifted })
    const res = checkRegen({
      root,
      outputs: [FIXTURE],
      stampMasked: [{ path: FIXTURE, mask: maskStamps }],
      runPass: () => {
        writeFiles(root, { [FIXTURE]: drifted })
        return { status: 0, output: '' }
      },
    })
    assert.equal(res.ok, false, 'the wall clock is masked, the content is not')
    assert.deepEqual(res.paths, [FIXTURE])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the check surface resolves every guard the pass runs and leaves the stamped catalog out', () => {
  // Mirrors the pass's own list in `scripts/regen.js`: every freshness guard the pass does not
  // skip, the four docs generators, the console fixture and the two copies `syncCopies` makes.
  const generatorIds = [
    ...FRESHNESS_GUARDS.map((g) => g.id).filter((id) => id !== 'blueprint-catalog'),
    'docs-facts',
    'vocabulary-doc',
    'video-parameters-doc',
    'docs-master',
    'console-fixture',
  ]
  const { globs, missing } = passOutputGlobs({
    generatorIds,
    extraPaths: ['docs/innfo/blueprints/catalog.json', 'docs/update/manifest-next.md'],
  })
  assert.deepEqual(missing, [], 'every generator the pass runs declares the paths it writes')

  const onSurface = (p) => globs.some((glob) => globToRegExp(glob).test(p))
  for (const artifact of [
    'iNNfo/packages/nn-mcp/bin/nn-mcp.bundle.js',
    'iNNfo/specs/bluepriNNts/console/nn-console.bundle.js',
    'skills/nn-preflight/SKILL.md',
    'iNNfo/packages/nn-core/src/schema/canonical-registry.ts',
    'docs/documentation/master.md',
    'docs/update/manifest-next.md',
    'package-lock.json',
    FIXTURE,
  ]) {
    assert.ok(onSurface(artifact), `${artifact} is judged against HEAD`)
  }
  assert.equal(
    onSurface('iNNfo/specs/bluepriNNts/catalog.json'),
    false,
    'the release-stamped catalog is left alone: its own --check normalises release_tag',
  )
  assert.equal(onSurface('scripts/regen.js'), false, 'a hand-written file is never on the surface')
})

test('a generator with no declared output is named instead of silently unjudged', () => {
  const { missing } = passOutputGlobs({ generatorIds: ['ghost'], generators: GENERATORS })
  assert.deepEqual(missing, ['ghost'])
})

test('verify.js carries one derived-artifact gate instead of the twelve freshness steps', () => {
  const steps = buildSteps(repoRoot, {})
  const byId = Object.fromEntries(steps.map((s) => [s.id, s]))

  const gate = byId['regen-gate']
  assert.ok(gate, 'the gate step exists in the full gate')
  // The claim is "the tolerant split is on", not "this exact array". Pinning the whole array
  // made the test pass locally and fail in CI: `--stale-must-commit` is appended only when
  // `NN_PR_DERIVED_IN_WORKSPACE=1`, which ci.yml sets on a feature PR and a developer's
  // shell does not. The argv's shape is covered end to end by
  // scripts/lib/stale-must-commit-wiring.test.js; here only the tolerant half matters.
  assert.ok(
    gate.args.includes('--tolerant'),
    'the gate runs with the tolerant split: a derived artifact belongs to the write-back lane',
  )
  assert.equal(gate.parallel, undefined, 'the gate writes the tree, so it never shares the pool')

  for (const id of [
    'preflight-primitives',
    'skills-manager-bundle',
    'skill-shared-rules',
    'core-mirror',
    'console-payload',
    'console-bundle',
    'mcp-bundle',
    'canonical-registry',
    'samples-parity',
    'version-parity',
    'console-shells-fresh',
  ]) {
    assert.equal(byId[id], undefined, `${id} is replaced by the gate, not kept alongside it`)
  }

  // Kept on purpose: the catalog's --check normalises release_tag, which the gate cannot.
  assert.ok(byId['blueprint-catalog'], 'the release-state catalog keeps its own check')
  // Kept on purpose: a rebuild comparison with the wall-clock stamps masked, plus the
  // first-difference diagnostic the gate's path list cannot give.
  assert.ok(byId['console-fixture'], 'the console fixture keeps its own check')

  const fastIds = buildSteps(repoRoot, { fast: true }).map((s) => s.id)
  assert.equal(
    fastIds.includes('regen-gate'),
    false,
    '--fast stays out of the gate: the pass builds',
  )
})

test('the two unwired generators joined the shared freshness list', () => {
  const ids = FRESHNESS_GUARDS.map((g) => g.id)
  assert.ok(ids.includes('address-module'), 'nn-address.generated.js has a regen step again')
  assert.ok(ids.includes('field-registry'), 'field-registry.generated.json has a regen step again')
})
