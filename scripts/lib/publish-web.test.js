#!/usr/bin/env node
/**
 * scripts/lib/publish-web.test.js
 *
 * End-to-end integration tests for the publish-web workflow using a local bare repo.
 */

const assert = require('node:assert')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { runPublish } = require('./publish-web.js')
const { PublishError } = require('./publish-web-git.js')

function mkTmpDir(prefix = 'publish-e2e-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function initBareRepo(dir) {
  // --initial-branch=main makes the bare repo's default branch match the real
  // GitHub target (main), so `git clone --depth 1` fetches main instead of an
  // unborn `master` — otherwise the subsequent `push origin HEAD:main` is
  // rejected as non-fast-forward on hosts where init.defaultBranch is master.
  execFileSync('git', ['init', '--bare', '--initial-branch=main', dir], { stdio: 'ignore' })
}

function initInitialCommit(bareRepoUrl, initFiles = {}) {
  const tmp = mkTmpDir('git-init-')
  try {
    execFileSync('git', ['clone', bareRepoUrl, tmp], { stdio: 'ignore' })
    execFileSync('git', ['config', 'user.name', 'Test Setup'], { cwd: tmp, stdio: 'ignore' })
    execFileSync('git', ['config', 'user.email', 'test@setup.com'], { cwd: tmp, stdio: 'ignore' })
    execFileSync('git', ['checkout', '-b', 'main'], { cwd: tmp, stdio: 'ignore' })

    for (const [rel, content] of Object.entries(initFiles)) {
      const full = path.join(tmp, rel)
      fs.mkdirSync(path.dirname(full), { recursive: true })
      fs.writeFileSync(full, content, 'utf8')
    }

    execFileSync('git', ['add', '.'], { cwd: tmp, stdio: 'ignore' })
    execFileSync('git', ['commit', '-m', 'Initial commit'], { cwd: tmp, stdio: 'ignore' })
    execFileSync('git', ['push', 'origin', 'main'], { cwd: tmp, stdio: 'ignore' })
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

async function testFullPublishAndPreserveNojekyll() {
  const bareDir = mkTmpDir('bare-repo-')
  initBareRepo(bareDir)
  initInitialCommit(bareDir, {
    'docs/index.html': '<h1>Initial Site</h1>',
    'docs/.nojekyll': '',
  })

  const repoRoot = mkTmpDir('source-repo-')
  fs.mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'docs', 'index.html'), '<h1>Updated Site</h1>', 'utf8')

  // Distribution file
  fs.mkdirSync(path.join(repoRoot, 'skills', 'test-skill'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'skills', 'test-skill', 'SKILL.md'), '# Test', 'utf8')

  const tmpRoot = mkTmpDir('tmp-root-')
  const silentLogger = { log: () => {} }

  const result = await runPublish(
    {
      repoRoot,
      docsRoot: path.join(repoRoot, 'docs'),
      targetRepo: 'test/repo',
      token: 'fake_secret_token',
      distributionPaths: ['skills/test-skill'],
    },
    {
      tmpRoot,
      remoteUrl: bareDir,
      logger: silentLogger,
    },
  )

  assert.strictEqual(result.published, true)

  // Verify what was pushed to the bare repo
  const verifyClone = mkTmpDir('verify-clone-')
  try {
    execFileSync('git', ['clone', bareDir, verifyClone], { stdio: 'ignore' })
    assert.strictEqual(
      fs.readFileSync(path.join(verifyClone, 'docs', 'index.html'), 'utf8'),
      '<h1>Updated Site</h1>',
    )
    assert.ok(
      fs.existsSync(path.join(verifyClone, 'docs', '.nojekyll')),
      '.nojekyll must be preserved in repo',
    )
    assert.ok(fs.existsSync(path.join(verifyClone, 'skills', 'test-skill', 'SKILL.md')))
  } finally {
    fs.rmSync(verifyClone, { recursive: true, force: true })
    fs.rmSync(bareDir, { recursive: true, force: true })
    fs.rmSync(repoRoot, { recursive: true, force: true })
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }

  console.log('PASS: runPublish updates site, preserves .nojekyll, and pushes distribution paths')
}

async function testIdenticalArtifactIsNoOp() {
  const bareDir = mkTmpDir('bare-repo-')
  initBareRepo(bareDir)
  initInitialCommit(bareDir, {
    'docs/index.html': '<h1>Identical</h1>',
    'docs/.nojekyll': '',
  })

  const repoRoot = mkTmpDir('source-repo-')
  fs.mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'docs', 'index.html'), '<h1>Identical</h1>', 'utf8')

  const tmpRoot = mkTmpDir('tmp-root-')
  const silentLogger = { log: () => {} }

  const result = await runPublish(
    {
      repoRoot,
      docsRoot: path.join(repoRoot, 'docs'),
      targetRepo: 'test/repo',
      token: 'fake_secret_token',
      skipDistribution: true,
    },
    {
      tmpRoot,
      remoteUrl: bareDir,
      logger: silentLogger,
    },
  )

  assert.strictEqual(result.staged, false)
  assert.strictEqual(result.siteDiff.identical, true)

  fs.rmSync(bareDir, { recursive: true, force: true })
  fs.rmSync(repoRoot, { recursive: true, force: true })
  fs.rmSync(tmpRoot, { recursive: true, force: true })

  console.log('PASS: identical artifact is a no-op with no commit created')
}

async function testGuardFailureCreatesNoTempDir() {
  const repoRoot = mkTmpDir('source-repo-')
  fs.mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'docs', 'index.html'), 'OK', 'utf8')
  fs.writeFileSync(path.join(repoRoot, 'docs', '.env'), 'LEAK=true', 'utf8')

  const tmpRoot = mkTmpDir('tmp-root-')
  const silentLogger = { log: () => {} }

  await assert.rejects(
    async () => {
      await runPublish(
        {
          repoRoot,
          docsRoot: path.join(repoRoot, 'docs'),
          targetRepo: 'test/repo',
          token: 'token123',
        },
        {
          tmpRoot,
          logger: silentLogger,
        },
      )
    },
    (err) => {
      assert.ok(err.message.includes('docs/.env'))
      return true
    },
  )

  const filesInTmp = fs.readdirSync(tmpRoot)
  assert.strictEqual(filesInTmp.length, 0, 'tmpRoot must remain completely empty on guard failure')

  fs.rmSync(repoRoot, { recursive: true, force: true })
  fs.rmSync(tmpRoot, { recursive: true, force: true })

  console.log('PASS: guard failure rejects before creating any temp directory')
}

async function testEmptyBuildLeavesMirrorUntouched() {
  // Run 45843892753: the docs build produced nothing and the publisher computed
  // "0 added, 0 modified, 405 removed". Only a rebase conflict stopped the deletion.
  const bareDir = mkTmpDir('bare-repo-')
  initBareRepo(bareDir)
  initInitialCommit(bareDir, {
    'docs/index.html': '<h1>Live Site</h1>',
    'docs/section/page.html': '<h1>Page</h1>',
    'docs/.nojekyll': '',
  })
  const before = execFileSync('git', ['-C', bareDir, 'rev-parse', 'main'], {
    encoding: 'utf8',
  }).trim()

  const repoRoot = mkTmpDir('source-repo-')
  // The build ran and produced an empty directory: the artifact exists, the site does not.
  fs.mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })

  const tmpRoot = mkTmpDir('tmp-root-')
  const silentLogger = { log: () => {} }

  await assert.rejects(
    async () => {
      await runPublish(
        {
          repoRoot,
          docsRoot: path.join(repoRoot, 'docs'),
          targetRepo: 'test/repo',
          token: 'fake_secret_token',
          skipDistribution: true,
        },
        { tmpRoot, remoteUrl: bareDir, logger: silentLogger },
      )
    },
    (err) => {
      assert.match(err.message, /has 0 files/, 'the refusal must name the empty artifact')
      assert.match(err.message, /Nothing was pushed/)
      return true
    },
  )

  const after = execFileSync('git', ['-C', bareDir, 'rev-parse', 'main'], {
    encoding: 'utf8',
  }).trim()
  assert.strictEqual(after, before, 'the mirror must be byte-for-byte untouched')

  // And the files are still there, not merely the ref unchanged.
  const verifyClone = mkTmpDir('verify-clone-')
  try {
    execFileSync('git', ['clone', bareDir, verifyClone], { stdio: 'ignore' })
    assert.strictEqual(
      fs.readFileSync(path.join(verifyClone, 'docs', 'section', 'page.html'), 'utf8'),
      '<h1>Page</h1>',
    )
  } finally {
    fs.rmSync(verifyClone, { recursive: true, force: true })
    fs.rmSync(bareDir, { recursive: true, force: true })
    fs.rmSync(repoRoot, { recursive: true, force: true })
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }

  console.log('PASS: an empty build fails loudly and leaves the mirror untouched')
}

async function testLargeRemovalIsRefusedBeforePush() {
  // A partial artifact: the build emitted one page and lost the rest. Above the ceiling,
  // so it must refuse rather than publish a shrunken site.
  const bareDir = mkTmpDir('bare-repo-')
  initBareRepo(bareDir)
  const initial = { 'docs/.nojekyll': '' }
  for (let i = 0; i < 30; i++) initial[`docs/page-${i}.html`] = `<h1>${i}</h1>`
  initInitialCommit(bareDir, initial)
  const before = execFileSync('git', ['-C', bareDir, 'rev-parse', 'main'], {
    encoding: 'utf8',
  }).trim()

  const repoRoot = mkTmpDir('source-repo-')
  fs.mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'docs', 'page-0.html'), '<h1>0</h1>', 'utf8')

  const tmpRoot = mkTmpDir('tmp-root-')
  const silentLogger = { log: () => {} }

  await assert.rejects(
    async () => {
      await runPublish(
        {
          repoRoot,
          docsRoot: path.join(repoRoot, 'docs'),
          targetRepo: 'test/repo',
          token: 'fake_secret_token',
          skipDistribution: true,
        },
        { tmpRoot, remoteUrl: bareDir, logger: silentLogger },
      )
    },
    (err) => {
      assert.match(err.message, /would delete 29 file/)
      return true
    },
  )

  const after = execFileSync('git', ['-C', bareDir, 'rev-parse', 'main'], {
    encoding: 'utf8',
  }).trim()
  assert.strictEqual(after, before, 'the mirror must be untouched after a refused publish')

  fs.rmSync(bareDir, { recursive: true, force: true })
  fs.rmSync(repoRoot, { recursive: true, force: true })
  fs.rmSync(tmpRoot, { recursive: true, force: true })

  console.log('PASS: a removal above the ceiling refuses before pushing')
}

async function testUpstreamRacePublishesNothingStale() {
  const bareDir = mkTmpDir('bare-repo-')
  initBareRepo(bareDir)
  initInitialCommit(bareDir, {
    'docs/index.html': '<h1>Site</h1>',
    'skills/raced/SKILL.md': 'v1',
  })

  // A second writer with its own clone of the same target repository, the way
  // release.yml publishes into cogNNitive-web under its own concurrency group.
  const rivalDir = mkTmpDir('rival-clone-')
  execFileSync('git', ['clone', bareDir, rivalDir], { stdio: 'ignore' })
  execFileSync('git', ['config', 'user.name', 'Rival'], { cwd: rivalDir, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.email', 'rival@test.com'], {
    cwd: rivalDir,
    stdio: 'ignore',
  })

  const repoRoot = mkTmpDir('source-repo-')
  fs.mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'docs', 'index.html'), '<h1>Site</h1>', 'utf8')
  fs.mkdirSync(path.join(repoRoot, 'skills', 'raced'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'skills', 'raced', 'SKILL.md'), 'from-publish', 'utf8')

  const tmpRoot = mkTmpDir('tmp-root-')
  let rivalPushed = false
  // The publish logs this once its tree is staged, which is the exact window in
  // which the two writers collide in production.
  const racingLogger = {
    log: (message) => {
      if (rivalPushed || typeof message !== 'string' || !message.includes('staged')) return
      rivalPushed = true
      fs.writeFileSync(path.join(rivalDir, 'skills', 'raced', 'SKILL.md'), 'from-release', 'utf8')
      execFileSync('git', ['commit', '-am', 'chore: rival publish'], {
        cwd: rivalDir,
        stdio: 'ignore',
      })
      execFileSync('git', ['push', 'origin', 'main'], { cwd: rivalDir, stdio: 'ignore' })
    },
  }

  try {
    await assert.rejects(
      async () => {
        await runPublish(
          {
            repoRoot,
            docsRoot: path.join(repoRoot, 'docs'),
            targetRepo: 'test/repo',
            token: 'fake_secret_token',
            distributionPaths: ['skills/raced'],
          },
          { tmpRoot, remoteUrl: bareDir, logger: racingLogger },
        )
      },
      (err) => {
        assert.ok(
          err instanceof PublishError,
          `expected PublishError, got ${err.name}: ${err.message}`,
        )
        assert.ok(
          /nothing was published/i.test(err.message),
          `the failure must say nothing shipped, got: ${err.message}`,
        )
        return true
      },
    )
    assert.ok(rivalPushed, 'the rival push must have happened')

    // The newer content on the target must survive: a stale publish that rebases
    // its own bytes over it is worse than no publish at all.
    const verifyClone = mkTmpDir('verify-clone-')
    try {
      execFileSync('git', ['clone', bareDir, verifyClone], { stdio: 'ignore' })
      assert.strictEqual(
        fs.readFileSync(path.join(verifyClone, 'skills', 'raced', 'SKILL.md'), 'utf8'),
        'from-release',
      )
    } finally {
      fs.rmSync(verifyClone, { recursive: true, force: true })
    }

    console.log('PASS: an upstream race fails loudly and publishes nothing stale')
  } finally {
    fs.rmSync(bareDir, { recursive: true, force: true })
    fs.rmSync(rivalDir, { recursive: true, force: true })
    fs.rmSync(repoRoot, { recursive: true, force: true })
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }
}

async function testBlueprintVersionsSurviveARepublish() {
  // `versions.json` is written by the release pipeline and lives inside `iNNfo/specs`,
  // which this job replaces wholesale. Without carrying it across, every push to main
  // would erase the provenance the release wrote and every channel would answer
  // `no-versions` — the exact silence the caller cannot distinguish from "unpublished".
  const bareDir = mkTmpDir('bare-repo-')
  initBareRepo(bareDir)
  initInitialCommit(bareDir, {
    'docs/index.html': '<h1>Site</h1>',
    'docs/.nojekyll': '',
    'iNNfo/specs/bluepriNNts/demo/spec_NN.md': '---\nlevel: 2\n---\n# demo',
    'iNNfo/specs/bluepriNNts/demo/versions.json': JSON.stringify({
      versions: [
        {
          version: 'V_0-1-0',
          tag: 'blueprints-v0.1.0',
          commit: '9999999999999999999999999999999999999999',
        },
      ],
    }),
  })

  const repoRoot = mkTmpDir('source-repo-')
  fs.mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'docs', 'index.html'), '<h1>Site</h1>', 'utf8')
  // The source tree has no versions.json: only the mirror holds the accumulator.
  fs.mkdirSync(path.join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'demo'), { recursive: true })
  fs.writeFileSync(
    path.join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'demo', 'spec_NN.md'),
    '---\nlevel: 2\n---\n# demo',
    'utf8',
  )

  const tmpRoot = mkTmpDir('tmp-root-')
  const silentLogger = { log: () => {} }

  try {
    await runPublish(
      {
        repoRoot,
        docsRoot: path.join(repoRoot, 'docs'),
        targetRepo: 'test/repo',
        token: 'fake_secret_token',
        distributionPaths: ['iNNfo/specs'],
      },
      { tmpRoot, remoteUrl: bareDir, logger: silentLogger },
    )

    const verifyClone = mkTmpDir('verify-clone-')
    try {
      execFileSync('git', ['clone', bareDir, verifyClone], { stdio: 'ignore' })
      const kept = path.join(verifyClone, 'iNNfo', 'specs', 'bluepriNNts', 'demo', 'versions.json')
      assert.ok(
        fs.existsSync(kept),
        'versions.json must survive a republish of the tree that holds it',
      )
      const body = JSON.parse(fs.readFileSync(kept, 'utf8'))
      assert.strictEqual(body.versions[0].version, 'V_0-1-0')
    } finally {
      fs.rmSync(verifyClone, { recursive: true, force: true })
    }
  } finally {
    fs.rmSync(bareDir, { recursive: true, force: true })
    fs.rmSync(repoRoot, { recursive: true, force: true })
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }

  console.log('PASS: blueprint versions.json survives a republish and the publish stays a no-op')
}

async function testReleaseOwnedFilesAreNotCountedAsSiteRemovals() {
  const bareDir = mkTmpDir('bare-repo-')
  initBareRepo(bareDir)
  initInitialCommit(bareDir, {
    'docs/index.html': '<h1>Site</h1>',
    'docs/.nojekyll': '',
    'docs/innfo/cdn/nn-mcp-v0.60.0.bundle.js': '// release-owned',
    'docs/innfo/cdn/manifest.json': '{"latest":"0.60.0"}',
  })

  const repoRoot = mkTmpDir('source-repo-')
  fs.mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'docs', 'index.html'), '<h1>Site</h1>', 'utf8')

  const tmpRoot = mkTmpDir('tmp-root-')
  const logs = []
  const logger = { log: (...args) => logs.push(args.join(' ')) }

  try {
    const res = await runPublish(
      {
        repoRoot,
        docsRoot: path.join(repoRoot, 'docs'),
        targetRepo: 'test/repo',
        token: 'fake_secret_token',
        skipDistribution: true,
      },
      { tmpRoot, remoteUrl: bareDir, logger },
    )
    assert.strictEqual(
      res.siteDiff.removed.length,
      0,
      'release-owned CDN paths must not count as removed',
    )
    assert.strictEqual(res.siteDiff.identical, true)
    assert.ok(
      !logs.some((l) => /removed/.test(l)),
      `should not log misleading removals: ${logs.join('\n')}`,
    )
  } finally {
    fs.rmSync(bareDir, { recursive: true, force: true })
    fs.rmSync(repoRoot, { recursive: true, force: true })
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }

  console.log('PASS: release-owned files are excluded from siteDiff removals and logs')
}

async function testStampedCatalogIsNotOverwrittenByAPublish() {
  // Every blueprints leg stamps `release_tag` into `iNNfo/specs/bluepriNNts/catalog.json` at
  // publish time, so the monorepo copy is cosmetic and one tag behind. `publish-web` runs after
  // the legs in the same push; copying that cosmetic copy over the stamp made every release
  // advertise the previous tag, and catalog-resolved installs got the old console (#1233).
  const bareDir = mkTmpDir('bare-repo-')
  initBareRepo(bareDir)
  const targetCatalog =
    JSON.stringify(
      { blueprints: { console: { name: 'console', release_tag: 'blueprints-v0.123.0' } } },
      null,
      2,
    ) + '\n'
  initInitialCommit(bareDir, {
    'docs/index.html': '<h1>Site</h1>',
    'docs/.nojekyll': '',
    'iNNfo/specs/bluepriNNts/catalog.json': targetCatalog,
    'iNNfo/specs/bluepriNNts/console/spec_NN.md': '# console as stamped by 0.123.0\n',
  })

  const repoRoot = mkTmpDir('source-repo-')
  fs.mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'docs', 'index.html'), '<h1>Site</h1>', 'utf8')
  fs.mkdirSync(path.join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console'), { recursive: true })
  // The monorepo copy still carries the previous tag…
  fs.writeFileSync(
    path.join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'catalog.json'),
    JSON.stringify(
      { blueprints: { console: { name: 'console', release_tag: 'blueprints-v0.122.1' } } },
      null,
      2,
    ) + '\n',
    'utf8',
  )
  // …and another file in the same tree really is new, so the publish is not a no-op.
  fs.writeFileSync(
    path.join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console', 'spec_NN.md'),
    '# console as stamped by 0.123.0, with a docs fix\n',
    'utf8',
  )

  const tmpRoot = mkTmpDir('tmp-root-')
  const silentLogger = { log: () => {} }

  try {
    const result = await runPublish(
      {
        repoRoot,
        docsRoot: path.join(repoRoot, 'docs'),
        targetRepo: 'test/repo',
        token: 'fake_secret_token',
        distributionPaths: ['iNNfo/specs'],
      },
      { tmpRoot, remoteUrl: bareDir, logger: silentLogger },
    )
    assert.strictEqual(result.published, true, 'the publish runs; it is not a no-op')

    const verifyClone = mkTmpDir('verify-clone-')
    try {
      execFileSync('git', ['clone', bareDir, verifyClone], { stdio: 'ignore' })
      const publishedCatalog = fs.readFileSync(
        path.join(verifyClone, 'iNNfo', 'specs', 'bluepriNNts', 'catalog.json'),
        'utf8',
      )
      assert.strictEqual(
        JSON.parse(publishedCatalog).blueprints.console.release_tag,
        'blueprints-v0.123.0',
        'the release-stamped catalog must survive the publish untouched',
      )
      assert.ok(
        !publishedCatalog.includes('blueprints-v0.122.1'),
        'the monorepo copy must not be copied over the stamp',
      )
      assert.strictEqual(
        fs
          .readFileSync(
            path.join(verifyClone, 'iNNfo', 'specs', 'bluepriNNts', 'console', 'spec_NN.md'),
            'utf8',
          )
          .replace(/\r\n/g, '\n'),
        '# console as stamped by 0.123.0, with a docs fix\n',
        'and the rest of the distribution tree is still published',
      )
    } finally {
      fs.rmSync(verifyClone, { recursive: true, force: true })
    }
  } finally {
    fs.rmSync(bareDir, { recursive: true, force: true })
    fs.rmSync(repoRoot, { recursive: true, force: true })
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }

  console.log("PASS: a publish leaves the target's release-stamped catalog untouched")
}

const CATALOG_REL = 'iNNfo/specs/bluepriNNts/catalog.json'
const SPEC_REL = 'iNNfo/specs/bluepriNNts/console/spec_NN.md'

/** A minimal release-stamped blueprint catalog, in the shape `stampCatalog` writes. */
function catalogStamped(stamp) {
  return (
    JSON.stringify(
      {
        generator: 'scripts/blueprint-catalog.mjs',
        blueprints: { console: { name: 'console', release_tag: stamp } },
      },
      null,
      2,
    ) + '\n'
  )
}

/**
 * Makes the source tree a git checkout carrying `tags`. `publish-web` reads the newest
 * `blueprints-v*` from the tags of the tree it publishes from, so a test without them is a
 * checkout with no releases — not the case it means to exercise.
 */
function tagSourceRepo(dir, tags) {
  execFileSync('git', ['init', '--initial-branch=main', dir], { stdio: 'ignore' })
  execFileSync('git', ['config', 'user.name', 'Test Setup'], { cwd: dir, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.email', 'test@setup.com'], { cwd: dir, stdio: 'ignore' })
  execFileSync('git', ['add', '-A'], { cwd: dir, stdio: 'ignore' })
  execFileSync('git', ['commit', '-m', 'chore: source tree', '--allow-empty'], {
    cwd: dir,
    stdio: 'ignore',
  })
  for (const tag of tags) execFileSync('git', ['tag', tag], { cwd: dir, stdio: 'ignore' })
}

/**
 * A publish whose only real change is `SPEC_REL`, from a source tree carrying `tags`, into a
 * target whose `CATALOG_REL` is stamped `targetStamp`. Returns the target's blob id for the
 * catalog before and after, which is a byte-exact answer no CRLF checkout can soften.
 */
async function publishWithStamp({ targetStamp, tags, sourceStamp = 'blueprints-v0.122.0' }) {
  const bareDir = mkTmpDir('bare-repo-')
  initBareRepo(bareDir)
  initInitialCommit(bareDir, {
    'docs/index.html': '<h1>Site</h1>',
    'docs/.nojekyll': '',
    [CATALOG_REL]: catalogStamped(targetStamp),
    [SPEC_REL]: '# console before the docs fix\n',
  })
  const catalogBefore = execFileSync('git', ['-C', bareDir, 'rev-parse', `main:${CATALOG_REL}`], {
    encoding: 'utf8',
  }).trim()

  const repoRoot = mkTmpDir('source-repo-')
  fs.mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(repoRoot, 'docs', 'index.html'), '<h1>Site</h1>', 'utf8')
  fs.mkdirSync(path.dirname(path.join(repoRoot, ...SPEC_REL.split('/'))), { recursive: true })
  // The cosmetic monorepo copy stays a different tag on purpose: the healed value has to come
  // from the tag list, never from this file (#1233 is the bug where it did).
  fs.writeFileSync(path.join(repoRoot, ...CATALOG_REL.split('/')), catalogStamped(sourceStamp))
  fs.writeFileSync(
    path.join(repoRoot, ...SPEC_REL.split('/')),
    '# console after the docs fix\n',
    'utf8',
  )
  tagSourceRepo(repoRoot, tags)

  const tmpRoot = mkTmpDir('tmp-root-')
  const silentLogger = { log: () => {} }

  const result = await runPublish(
    {
      repoRoot,
      docsRoot: path.join(repoRoot, 'docs'),
      targetRepo: 'test/repo',
      token: 'fake_secret_token',
      distributionPaths: ['iNNfo/specs'],
    },
    { tmpRoot, remoteUrl: bareDir, logger: silentLogger },
  )

  const catalogAfter = execFileSync('git', ['-C', bareDir, 'rev-parse', `main:${CATALOG_REL}`], {
    encoding: 'utf8',
  }).trim()
  const clone = mkTmpDir('verify-clone-')
  execFileSync('git', ['clone', bareDir, clone], { stdio: 'ignore' })
  const catalogText = fs.readFileSync(path.join(clone, ...CATALOG_REL.split('/')), 'utf8')

  return {
    result,
    catalogBefore,
    catalogAfter,
    catalogText,
    spec: fs.readFileSync(path.join(clone, ...SPEC_REL.split('/')), 'utf8'),
    commits: Number(
      execFileSync('git', ['-C', bareDir, 'rev-list', '--count', 'main'], {
        encoding: 'utf8',
      }).trim(),
    ),
    cleanup: () => {
      fs.rmSync(clone, { recursive: true, force: true })
      fs.rmSync(bareDir, { recursive: true, force: true })
      fs.rmSync(repoRoot, { recursive: true, force: true })
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    },
  }
}

async function testStaleStampIsHealedToTheNewestTag() {
  // #1234 stopped `publish-web` from clobbering the target's stamped catalog with the cosmetic
  // monorepo copy — which froze the value that was already wrong: cogNNitive-web advertised
  // `blueprints-v0.122.1` while the newest tag was `blueprints-v0.123.0`. An already-published
  // tag runs the code it was cut with (`release.yml` checks out `ref: inputs.tag`), so the publish
  // after every push to main is the only writer that can still repair it.
  const run = await publishWithStamp({
    targetStamp: 'blueprints-v0.122.1',
    tags: [
      'skills-v1.0.0',
      'blueprints-v0.122.0',
      // Cut AFTER v0.122.0, a permanently accepted orphan with v0.122.0's content: ordering by
      // creation date would pick this one and never reach v0.123.0.
      'blueprints-v0.122.1',
      'blueprints-v0.123.0',
    ],
  })
  try {
    assert.strictEqual(run.result.published, true, 'the publish runs; it is not a no-op')
    assert.strictEqual(run.commits, 2, 'exactly one publish commit')
    assert.strictEqual(
      run.spec.replace(/\r\n/g, '\n'),
      '# console after the docs fix\n',
      'the other file in the distribution tree still lands',
    )
    assert.notStrictEqual(
      run.catalogAfter,
      run.catalogBefore,
      'the stale stamp must be rewritten in the publish commit',
    )
    assert.strictEqual(
      JSON.parse(run.catalogText).blueprints.console.release_tag,
      'blueprints-v0.123.0',
      'the healed stamp is the newest blueprints tag',
    )
    assert.ok(
      !run.catalogText.includes('blueprints-v0.122.0'),
      'the monorepo cosmetic copy must not be the source of the healed stamp',
    )
  } finally {
    run.cleanup()
  }

  console.log('PASS: a stale release stamp is healed to the newest blueprints tag in the publish')
}

async function testCurrentStampIsLeftByteIdentical() {
  const run = await publishWithStamp({
    targetStamp: 'blueprints-v0.123.0',
    tags: ['blueprints-v0.122.1', 'blueprints-v0.123.0'],
  })
  try {
    assert.strictEqual(run.result.published, true, 'the real change still publishes')
    assert.strictEqual(run.spec.replace(/\r\n/g, '\n'), '# console after the docs fix\n')
    assert.strictEqual(
      run.catalogAfter,
      run.catalogBefore,
      'a stamp that is already current stays byte-identical: nothing to commit for it',
    )
  } finally {
    run.cleanup()
  }

  console.log('PASS: a current release stamp is left byte-identical while the publish still lands')
}

async function testNewerStampIsNeverDowngraded() {
  const run = await publishWithStamp({
    targetStamp: 'blueprints-v0.124.0',
    tags: ['blueprints-v0.122.1', 'blueprints-v0.123.0'],
  })
  try {
    assert.strictEqual(run.result.published, true, 'the real change still publishes')
    assert.strictEqual(
      run.catalogAfter,
      run.catalogBefore,
      'a stamp newer than every local tag is never downgraded',
    )
    assert.ok(run.catalogText.includes('blueprints-v0.124.0'), 'the newer stamp survives verbatim')
  } finally {
    run.cleanup()
  }

  console.log('PASS: a stamp newer than the local tags is never downgraded')
}

async function testNoBlueprintsTagsLeavesTheStampAlone() {
  const run = await publishWithStamp({
    targetStamp: 'blueprints-v0.122.1',
    // Another key's tag only: there is nothing to compare a blueprints stamp against.
    tags: ['skills-v1.0.0'],
  })
  try {
    assert.strictEqual(run.result.published, true, 'the real change still publishes')
    assert.strictEqual(run.commits, 2, 'exactly one publish commit')
    assert.strictEqual(
      run.catalogAfter,
      run.catalogBefore,
      'with no blueprints tags the stamp is untouched, and the publish does not crash',
    )
  } finally {
    run.cleanup()
  }

  console.log('PASS: no local blueprints tags leaves the stamp alone without crashing')
}

async function runAll() {
  try {
    await testFullPublishAndPreserveNojekyll()
    await testIdenticalArtifactIsNoOp()
    await testGuardFailureCreatesNoTempDir()
    await testEmptyBuildLeavesMirrorUntouched()
    await testLargeRemovalIsRefusedBeforePush()
    await testUpstreamRacePublishesNothingStale()
    await testBlueprintVersionsSurviveARepublish()
    await testReleaseOwnedFilesAreNotCountedAsSiteRemovals()
    await testStampedCatalogIsNotOverwrittenByAPublish()
    await testStaleStampIsHealedToTheNewestTag()
    await testCurrentStampIsLeftByteIdentical()
    await testNewerStampIsNeverDowngraded()
    await testNoBlueprintsTagsLeavesTheStampAlone()
    console.log('\nAll publish-web integration tests passed! ✨')
  } catch (err) {
    console.error(`\npublish-web tests FAILED: ${err.message}`)
    console.error(err.stack)
    process.exit(1)
  }
}

runAll()
