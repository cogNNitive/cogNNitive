'use strict'

const test = require('node:test')
const assert = require('node:assert')
const { execFileSync } = require('node:child_process')
const { mkdirSync, mkdtempSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const {
  planAutoTags,
  partitionPlanByApproval,
  bump,
  bumpFor,
  readRepoState,
  pathspecsFor,
  generatedUnder,
} = require('./plan-auto-tags.js')
const { NonConventionalCommitError } = require('./conventional-commit.js')
const { WRITE_BACK_SUBJECT } = require('../lib/regen-writeback.js')

const repoRoot = resolve(__dirname, '..', '..')

const noChanges = { skills: [], blueprints: [], 'nn-mcp': [], 'nn-console': [] }

/** A commit entry as `readRepoState` returns it: the guard needs the SHA to name it. */
const commit = (sha, message) => ({ sha, message })

test('bumpFor: feat is minor, fix is patch, bang or BREAKING CHANGE is major', () => {
  assert.strictEqual(bumpFor(['fix(x): a', 'docs: b']), 'patch')
  assert.strictEqual(bumpFor(['fix(x): a', 'feat(y): b']), 'minor')
  assert.strictEqual(bumpFor(['feat(y)!: b']), 'major')
  assert.strictEqual(bumpFor(['fix: a\n\nBREAKING CHANGE: gone']), 'major')
})

test('a bang escalates only the key its scope names (#skills-v5.0.0)', () => {
  // The incident: two `!` subjects that were breaking for nn-mcp and for blueprints edited
  // files under `skills/`, and the unscoped rule spent a `skills` major nobody chose.
  assert.strictEqual(
    bumpFor(['refactor(nn-mcp)!: a', 'refactor(blueprint)!: b'], 'skills'),
    'patch',
  )
  assert.strictEqual(bumpFor(['refactor(nn-mcp)!: a'], 'nn-mcp'), 'major')
  assert.strictEqual(bumpFor(['refactor(blueprint)!: a'], 'blueprints'), 'major')
  assert.strictEqual(bumpFor(['refactor(skills)!: a'], 'skills'), 'major')
  // No scope means the author did not narrow it, so it still escalates everywhere it reached.
  assert.strictEqual(bumpFor(['refactor!: a'], 'skills'), 'major')
  // A feature that touches the key stays a minor even when it is marked breaking elsewhere.
  assert.strictEqual(bumpFor(['feat(core)!: a'], 'skills'), 'minor')
})

test('nothing changed: no tags', () => {
  const plan = planAutoTags({
    tags: ['skills-v1.2.0', 'blueprints-v0.5.0', 'nn-mcp-v0.9.0', 'nn-console-v0.3.0'],
    commitsSinceTag: noChanges,
  })
  assert.deepStrictEqual(plan, [])
})

test('every key bumps from its commits, blueprints first', () => {
  const plan = planAutoTags({
    tags: ['skills-v1.2.0', 'blueprints-v0.5.0', 'nn-mcp-v0.9.0', 'nn-console-v0.3.0'],
    commitsSinceTag: {
      ...noChanges,
      skills: [commit('a1', 'fix(skills): a')],
      blueprints: [commit('a2', 'feat(bp): b')],
      'nn-mcp': [commit('a3', 'feat(nn-mcp): c')],
      'nn-console': [commit('a4', 'fix(console): d')],
    },
  })
  assert.deepStrictEqual(
    plan.map((p) => p.tag),
    ['blueprints-v0.6.0', 'skills-v1.2.1', 'nn-mcp-v0.10.0', 'nn-console-v0.3.1'],
  )
})

test('no key carries an authored version: a silent package.json cannot skip a release', () => {
  // The hand bump used to be the only trigger for nn-mcp and nn-console, and a PR that forgot
  // it merged and released nothing (#650, #670, #683). Deriving from commits removes the choice.
  const plan = planAutoTags({
    tags: ['nn-mcp-v0.49.4'],
    commitsSinceTag: { ...noChanges, 'nn-mcp': [commit('a1', 'fix(nn-mcp): a fix')] },
  })
  assert.deepStrictEqual(
    plan.map((p) => p.tag),
    ['nn-mcp-v0.49.5'],
  )
})

test('blueprints always ships first so a new blueprint has a pin before the others', () => {
  const plan = planAutoTags({
    tags: ['skills-v1.0.0', 'blueprints-v1.0.0'],
    commitsSinceTag: {
      ...noChanges,
      skills: [commit('a1', 'fix: a')],
      blueprints: [commit('a2', 'fix: b')],
    },
  })
  assert.strictEqual(plan[0].key, 'blueprints')
})

test('the highest existing tag wins, not the most recent one in the list', () => {
  const plan = planAutoTags({
    tags: ['skills-v2.0.0', 'skills-v10.1.0', 'skills-v9.0.0'],
    commitsSinceTag: { ...noChanges, skills: [commit('a1', 'fix: a')] },
  })
  assert.deepStrictEqual(
    plan.map((p) => p.tag),
    ['skills-v10.1.1'],
  )
})

test('generatedUnder finds every generated file inside a content key', () => {
  const bp = generatedUnder('blueprints', repoRoot)
  assert.ok(bp.includes('iNNfo/specs/bluepriNNts/catalog.json'), 'the tag-derived catalog')
  assert.ok(
    bp.includes('iNNfo/specs/bluepriNNts/console/nn-console.bundle.js'),
    'the console bundle',
  )
  assert.ok(
    bp.includes('iNNfo/specs/bluepriNNts/console/package.json'),
    'the console version mirror',
  )
  assert.ok(
    bp.includes('iNNfo/specs/bluepriNNts/console/console-payload.generated.cjs'),
    'a generated module nested inside the blueprints tree',
  )

  const skills = generatedUnder('skills', repoRoot)
  assert.ok(
    skills.includes('skills/nn-sources/scripts/lib/nn-core.generated.cjs'),
    'a skill core mirror',
  )
  assert.equal(
    skills.some((p) => p.startsWith('iNNfo/')),
    false,
    'a key only excludes what lives inside its own distribution paths',
  )
})

/** A throwaway repository with one identity configured, for tests that read real history. */
function scratchRepo(prefix) {
  const repo = mkdtempSync(join(tmpdir(), prefix))
  const git = (...args) =>
    execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  git('init', '-q')
  git('config', 'user.email', 'plan-tags@example.com')
  git('config', 'user.name', 'plan-tags')
  /** Writes each `{ path: content }` entry, then commits everything under `message`. */
  const commitFiles = (message, files) => {
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(join(repo, file, '..'), { recursive: true })
      writeFileSync(join(repo, file), content)
    }
    git('add', '-A')
    git('commit', '-qm', message)
  }
  return { repo, git, commitFiles }
}

const SKILLS_MANAGER = 'skills/nn-skills-lifecycle/scripts/skills-manager.js'
const PREFLIGHT_MODULE = 'skills/nn-preflight/scripts/lib/blueprint-channels.generated.cjs'

/** A repository where every key already has a tag, so a plan names only the keys that moved. */
function taggedRepo(prefix) {
  const scratch = scratchRepo(prefix)
  scratch.commitFiles('chore: baseline', {
    [SKILLS_MANAGER]: 'engineVersion = "0.76.4"\n',
    [PREFLIGHT_MODULE]: 'module.exports = 1\n',
    'skills/nn-demo/SKILL.md': '# demo\n',
    'skills/nn-demo/package.json': '{"version":"1.0.0"}\n',
    'iNNfo/specs/bluepriNNts/catalog.json': '{}\n',
    'iNNfo/packages/nn-core/package.json': '{"version":"0.76.4"}\n',
  })
  for (const tag of ['skills-v5.4.4', 'blueprints-v0.122.1', 'nn-mcp-v0.80.0', 'nn-console-v0.9.0'])
    scratch.git('tag', tag)
  return scratch
}

const planTags = (repo) => planAutoTags(readRepoState(repo)).map((p) => p.tag)

test('the regen write-back plans nothing for any content key, even where it rewrites a built skill', () => {
  // The lane this guards: regen and sync:versions rewrite the mirrors and the bundles on `main`,
  // and if that commit counted as a change, the release it belongs to would be cut again on every
  // pass. It is not hypothetical for skills: 10 of the last 20 write-backs on `main` rewrote
  // skills-manager.js, because the bundle inlines nn-core's engineVersion.
  const { repo, commitFiles } = taggedRepo('plan-tags-writeback-')
  commitFiles(WRITE_BACK_SUBJECT, {
    [SKILLS_MANAGER]: 'engineVersion = "0.76.5"\n',
    'skills/nn-sources/scripts/lib/nn-core.generated.cjs': 'module.exports = 2\n',
    'skills/nn-demo/package.json': '{"version":"1.0.1"}\n',
    'iNNfo/specs/bluepriNNts/catalog.json': '{"release_tag":"blueprints-v0.122.1"}\n',
    'iNNfo/packages/nn-core/package.json': '{"version":"0.76.5"}\n',
  })

  assert.deepStrictEqual(readRepoState(repo).commitsSinceTag.skills, [])
  assert.deepStrictEqual(planTags(repo), [])
})

test('a commit that only moves version mirrors and the catalog plans nothing, whoever wrote it', () => {
  const { repo, commitFiles } = taggedRepo('plan-tags-mirrors-')
  commitFiles('chore(skills): sync the version mirrors', {
    'skills/nn-demo/package.json': '{"version":"1.0.1"}\n',
    'iNNfo/specs/bluepriNNts/catalog.json': '{"release_tag":"blueprints-v0.122.1"}\n',
  })

  assert.deepStrictEqual(planTags(repo), [])
})

test('an engine change that rebuilds the skills-manager bundle plans a skills release on its own (#1222)', () => {
  // The engine source lives in scripts/lib/, which belongs to no key. The bundle is the only
  // trace the change leaves under skills/, and it is what ships: skills-v5.4.4 kept the old
  // engine because this commit used to plan nothing.
  const { repo, commitFiles } = taggedRepo('plan-tags-bundle-')
  commitFiles('fix(skills-manager): read the channel from the manifest', {
    'scripts/lib/skills-commands.js': 'module.exports = 2\n',
    [SKILLS_MANAGER]: 'engineVersion = "0.76.4"; channel = 2\n',
  })

  assert.deepStrictEqual(planTags(repo), ['skills-v5.4.5'])
})

test('a rebuilt generated skill module plans a skills release too (#1222)', () => {
  const { repo, commitFiles } = taggedRepo('plan-tags-module-')
  commitFiles('feat(preflight): resolve blueprint channels', {
    [PREFLIGHT_MODULE]: 'module.exports = 2\n',
  })

  assert.deepStrictEqual(planTags(repo), ['skills-v5.5.0'])
})

test('a content key with no tag yet starts at 0.1.0', () => {
  const plan = planAutoTags({
    tags: [],
    commitsSinceTag: { ...noChanges, skills: [commit('a1', 'fix: a')] },
  })
  assert.deepStrictEqual(
    plan.map((p) => p.tag),
    ['skills-v0.1.0'],
  )
})

test('pathspecsFor excludes the tag-derived catalog from the blueprints change set', () => {
  assert.deepStrictEqual(pathspecsFor('blueprints'), [
    'iNNfo/specs',
    // The inventory is a distribution change: a new blueprint cannot be assembled for any
    // other key until a blueprints release pins it.
    'manifest/source.yaml',
    ':(exclude)iNNfo/specs/bluepriNNts/catalog.json',
  ])
  assert.deepStrictEqual(pathspecsFor('skills'), ['skills'])
})

test('nn-mcp changes include nn-core, because the published bundle embeds it', () => {
  // A core change that never released nn-mcp would ship the fix to main and leave every
  // consumer on the old bundle: the bundle is generated, so it cannot be the trigger itself.
  const paths = pathspecsFor('nn-mcp')
  assert.ok(paths.includes('iNNfo/packages/nn-mcp/src'))
  assert.ok(paths.includes('iNNfo/packages/nn-core/src'))
})

test('a commit that only restamps the generated catalog is not a blueprint change', () => {
  // The catalog's release_tag is read from the tags themselves, so counting a restamp as a
  // blueprint change makes the release a trigger for the next release: restamp, tag, a
  // different restamp, tag. This test is the guard that keeps that lane from existing.
  const repo = mkdtempSync(join(tmpdir(), 'plan-tags-'))
  const git = (...args) =>
    execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  git('init', '-q')
  git('config', 'user.email', 'plan-tags@example.com')
  git('config', 'user.name', 'plan-tags')

  const specDir = join(repo, 'iNNfo', 'specs', 'bluepriNNts')
  mkdirSync(specDir, { recursive: true })
  writeFileSync(join(specDir, 'catalog.json'), '{}\n')
  git('add', '-A')
  git('commit', '-qm', 'chore(blueprints): restamp the catalog')

  assert.deepStrictEqual(readRepoState(repo).commitsSinceTag.blueprints, [])

  writeFileSync(join(specDir, 'domaiNN_NN.md'), '# spec\n')
  git('add', '-A')
  git('commit', '-qm', 'feat(blueprints): real content change')

  assert.deepStrictEqual(
    readRepoState(repo).commitsSinceTag.blueprints.map((c) => c.message),
    ['feat(blueprints): real content change'],
  )
})

test('a normal feat/fix/chore plan is unchanged: minor for a feat, patch for anything else', () => {
  const patchOnly = planAutoTags({
    tags: ['skills-v1.2.0'],
    commitsSinceTag: {
      ...noChanges,
      skills: [commit('a1', 'fix(skills): a'), commit('a2', 'chore(skills): b')],
    },
  })
  assert.deepStrictEqual(
    patchOnly.map((p) => p.tag),
    ['skills-v1.2.1'],
  )

  const withFeat = planAutoTags({
    tags: ['skills-v1.2.0'],
    commitsSinceTag: {
      ...noChanges,
      skills: [commit('b1', 'fix(skills): a'), commit('b2', 'feat(skills): b')],
    },
  })
  assert.deepStrictEqual(
    withFeat.map((p) => p.tag),
    ['skills-v1.3.0'],
  )
})

test('the breaking marker and the BREAKING CHANGE footer still plan a major', () => {
  const bang = planAutoTags({
    tags: ['skills-v1.2.0'],
    commitsSinceTag: {
      ...noChanges,
      skills: [commit('a1', 'feat(skills)!: drop the entry point')],
    },
  })
  assert.deepStrictEqual(
    bang.map((p) => p.tag),
    ['skills-v2.0.0'],
  )

  const footer = planAutoTags({
    tags: ['skills-v1.2.0'],
    commitsSinceTag: {
      ...noChanges,
      skills: [commit('b1', 'fix(skills): a\n\nBREAKING CHANGE: the old shape is gone')],
    },
  })
  assert.deepStrictEqual(
    footer.map((p) => p.tag),
    ['skills-v2.0.0'],
  )
})

test('a breaking change on a 0.x key raises the minor, not the major', () => {
  // 1.0.0 is a promise the project makes, not one a `!` in a subject line spends for it. This is
  // the rule that keeps a breaking refactor on `nn-mcp 0.64.2` shipping 0.65.0 instead of 1.0.0.
  assert.strictEqual(bump('0.64.2', 'major'), '0.65.0')
  assert.strictEqual(bump('0.64.2', 'minor'), '0.65.0')
  assert.strictEqual(bump('0.64.2', 'patch'), '0.64.3')

  // Past 1.0.0 the ordinary semver rule applies again.
  assert.strictEqual(bump('1.4.2', 'major'), '2.0.0')

  const bang = planAutoTags({
    tags: ['nn-mcp-v0.64.2'],
    commitsSinceTag: {
      ...noChanges,
      'nn-mcp': [commit('a1', 'refactor(nn-mcp)!: make hydration read-only')],
    },
  })
  assert.deepStrictEqual(
    bang.map((p) => p.tag),
    ['nn-mcp-v0.65.0'],
  )

  const footer = planAutoTags({
    tags: ['nn-mcp-v0.64.2'],
    commitsSinceTag: {
      ...noChanges,
      'nn-mcp': [commit('b1', 'fix(nn-mcp): a\n\nBREAKING CHANGE: the frozen shims are gone')],
    },
  })
  assert.deepStrictEqual(
    footer.map((p) => p.tag),
    ['nn-mcp-v0.65.0'],
  )

  const atOne = planAutoTags({
    tags: ['nn-mcp-v1.4.2'],
    commitsSinceTag: { ...noChanges, 'nn-mcp': [commit('c1', 'feat(nn-mcp)!: break it')] },
  })
  assert.deepStrictEqual(
    atOne.map((p) => p.tag),
    ['nn-mcp-v2.0.0'],
  )
})

test('a non-conventional subject fails the plan instead of publishing a patch', () => {
  // The bug this closes: an unrecognized subject fell through to `patch`, so a wrong version
  // published and the only record of it was a tag nobody could explain. The plan now stops.
  assert.throws(
    () =>
      planAutoTags({
        tags: ['skills-v1.2.0'],
        commitsSinceTag: { ...noChanges, skills: [commit('3f2a1b9', 'updated the skill')] },
      }),
    (err) => {
      assert.strictEqual(err.name, 'NonConventionalCommitError')
      assert.match(err.message, /3f2a1b9/)
      assert.match(err.message, /updated the skill/)
      assert.match(err.message, /accepted types: feat, fix, chore/)
      assert.match(err.message, /expected subject: type\(scope\)\?!/)
      return true
    },
  )
})

test('the guard names every offending commit, not just the first', () => {
  assert.throws(
    () =>
      planAutoTags({
        tags: ['skills-v1.2.0'],
        commitsSinceTag: {
          ...noChanges,
          skills: [
            commit('aaaaaaa', 'one plain subject'),
            commit('bbbbbbb', 'fix(skills): a good one'),
            commit('ccccccc', 'another plain subject'),
          ],
        },
      }),
    (err) => {
      assert.strictEqual(err instanceof NonConventionalCommitError, true)
      assert.match(err.message, /aaaaaaa/)
      assert.match(err.message, /ccccccc/)
      assert.doesNotMatch(err.message, /bbbbbbb/)
      assert.match(err.message, /2 commit\(s\)/)
      return true
    },
  )
})

test('a real commit with an unreadable subject fails the plan naming its SHA and subject', () => {
  const repo = mkdtempSync(join(tmpdir(), 'plan-tags-guard-'))
  const git = (...args) =>
    execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  git('init', '-q')
  git('config', 'user.email', 'plan-tags@example.com')
  git('config', 'user.name', 'plan-tags')

  mkdirSync(join(repo, 'skills', 'nn-demo'), { recursive: true })
  writeFileSync(join(repo, 'skills', 'nn-demo', 'SKILL.md'), '# demo\n')
  git('add', '-A')
  git('commit', '-qm', 'Add the demo skill')
  const sha = git('rev-parse', '--short=7', 'HEAD').trim()

  assert.throws(
    () => planAutoTags(readRepoState(repo)),
    (err) => {
      assert.strictEqual(err instanceof NonConventionalCommitError, true)
      assert.match(err.message, new RegExp(sha))
      assert.match(err.message, /Add the demo skill/)
      return true
    },
  )
})

// ── Major holds ────────────────────────────────────────────────────────────────────────────
// A major is the one irreversible step in the lane. The two that shipped by accident
// (skills-v5.0.0, nn-mcp-v1.0.0) both arrived inside a diff of regenerated artifacts, where
// nobody was reading a version number.

test('a 5.x minor is approved: 5.1.4 -> 5.2.0 does not cross the major boundary (#1081)', () => {
  // The regression. The gate read the planned major digit, which is non-zero for every key already
  // past 1.0.0, so run 46299844190 held `skills-v5.2.0` as a "major" although the only `!` in the
  // range was scoped to a key that does not own it. A key above 1.0.0 could never ship again.
  const plan = planAutoTags({
    tags: ['skills-v5.1.4'],
    commitsSinceTag: { ...noChanges, skills: [commit('be35f3fb7', 'feat(procedures)!: a')] },
  })
  assert.deepStrictEqual(
    plan.map((p) => p.tag),
    ['skills-v5.2.0'],
  )
  assert.deepStrictEqual(partitionPlanByApproval(plan), {
    approved: plan,
    held: [],
    pending: false,
  })
})

test('a 5.x patch is approved', () => {
  const plan = planAutoTags({
    tags: ['skills-v5.1.4'],
    commitsSinceTag: { ...noChanges, skills: [commit('a1', 'fix(skills): a fix')] },
  })
  const { approved, held, pending } = partitionPlanByApproval(plan)
  assert.deepStrictEqual(
    approved.map((p) => p.tag),
    ['skills-v5.1.5'],
  )
  assert.deepStrictEqual(held, [])
  assert.strictEqual(pending, false)
})

test('a 5.x major is held: the digit really does cross', () => {
  const plan = planAutoTags({
    tags: ['skills-v5.1.4'],
    commitsSinceTag: {
      ...noChanges,
      skills: [commit('a1', 'feat(skills)!: drop the entry point')],
    },
  })
  const { approved, held, pending } = partitionPlanByApproval(plan)
  assert.deepStrictEqual(
    held.map((p) => p.tag),
    ['skills-v6.0.0'],
  )
  assert.deepStrictEqual(approved, [])
  assert.strictEqual(pending, true)
})

test('a 0.x breaking change still yields the minor and is approved', () => {
  // Unchanged behaviour, asserted through the plan rather than a hand-built entry: `bump` raises
  // the minor on 0.x, so the major boundary is never reached and the gate never sees it.
  const plan = planAutoTags({
    tags: ['nn-mcp-v0.64.2'],
    commitsSinceTag: {
      ...noChanges,
      'nn-mcp': [commit('a1', 'refactor(nn-mcp)!: make hydration read-only')],
    },
  })
  assert.deepStrictEqual(
    plan.map((p) => p.tag),
    ['nn-mcp-v0.65.0'],
  )
  const { approved, held, pending } = partitionPlanByApproval(plan)
  assert.deepStrictEqual(
    approved.map((p) => p.tag),
    ['nn-mcp-v0.65.0'],
  )
  assert.deepStrictEqual(held, [])
  assert.strictEqual(pending, false)
})

test('partitionPlanByApproval holds majors and releases the rest of the wave', () => {
  const plan = [
    { key: 'skills', version: '6.0.0', previousVersion: '5.1.4', tag: 'skills-v6.0.0' },
    { key: 'nn-mcp', version: '2.0.0', previousVersion: '1.4.2', tag: 'nn-mcp-v2.0.0' },
    {
      key: 'blueprints',
      version: '0.12.1',
      previousVersion: '0.12.0',
      tag: 'blueprints-v0.12.1',
    },
  ]
  const { approved, held, pending } = partitionPlanByApproval(plan)
  assert.deepStrictEqual(
    approved.map((p) => p.tag),
    ['blueprints-v0.12.1'],
  )
  assert.deepStrictEqual(
    held.map((p) => p.tag),
    ['skills-v6.0.0', 'nn-mcp-v2.0.0'],
  )
  assert.strictEqual(pending, true, 'a held major must be reported, not swallowed')
})

test('a 0.x key never trips the hold: bump() spends its minor digit, not the major', () => {
  // 0.64.2 --breaking--> 0.65.0, so every pre-1.0 key stays auto-releasable. Otherwise the
  // gate would hold almost every key in this repository, which is a manual backlog again.
  const plan = [
    { key: 'nn-core', version: '0.65.0', previousVersion: '0.64.2', tag: 'nn-core-v0.65.0' },
  ]
  const { approved, held, pending } = partitionPlanByApproval(plan)
  assert.strictEqual(pending, false)
  assert.deepStrictEqual(
    approved.map((p) => p.tag),
    ['nn-core-v0.65.0'],
  )
  assert.deepStrictEqual(held, [])
})

test('hold: false releases a major deliberately, leaving nothing pending', () => {
  const plan = [{ key: 'nn-mcp', version: '1.0.0', tag: 'nn-mcp-v1.0.0' }]
  const { approved, held, pending } = partitionPlanByApproval(plan, { hold: false })
  assert.strictEqual(pending, false)
  assert.deepStrictEqual(
    approved.map((p) => p.tag),
    ['nn-mcp-v1.0.0'],
  )
  assert.deepStrictEqual(held, [])
})

test('an empty plan neither approves nor holds anything', () => {
  const { approved, held, pending } = partitionPlanByApproval([])
  assert.deepStrictEqual(approved, [])
  assert.deepStrictEqual(held, [])
  assert.strictEqual(pending, false)
})

test('the CLI writes tags and pending_major to GITHUB_OUTPUT, and exits 0 on a hold', () => {
  // A hold must not redden the run: the rest of the wave still ships. Exit 1 here would stop
  // the workflow before push-release-tags, taking the approved tags down with the hold.
  const dir = mkdtempSync(join(tmpdir(), 'plan-hold-'))
  const outFile = join(dir, 'github-output')
  writeFileSync(outFile, '')
  // A throwaway repo whose latest skills tag is 5.1.1 and whose only commit is breaking, so
  // the plan is exactly one major.
  const repo = join(dir, 'repo')
  mkdirSync(repo, { recursive: true })
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' })
  git('init', '-q')
  git('config', 'user.email', 't@example.invalid')
  git('config', 'user.name', 'test')
  writeFileSync(join(repo, 'README.md'), 'x\n')
  git('add', '.')
  git('commit', '-q', '-m', 'chore: init')
  git('tag', '-a', 'skills-v5.1.1', '-m', 'release: skills-v5.1.1')
  const skillsPath = pathspecsFor('skills')[0]
  mkdirSync(join(repo, 'skills'), { recursive: true })
  writeFileSync(join(repo, 'skills', 'demo.md'), 'x\n')
  git('add', '.')
  git('commit', '-q', '-m', 'feat(skills)!: break it')

  const run = execFileSync(process.execPath, [join(__dirname, 'plan-auto-tags.js')], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GITHUB_OUTPUT: outFile, RELEASE_ALLOW_MAJOR: '' },
  })
  const written = require('node:fs').readFileSync(outFile, 'utf8')
  assert.match(run, /^\[\]\s*$/m, 'the held major must not appear in tags')
  assert.match(written, /^tags=\[\]$/m)
  assert.match(written, /^pending_major=true$/m)
})

test('RELEASE_ALLOW_MAJOR=1 releases that same plan, which is what makes the hold escapable', () => {
  // The pair matters more than either half. A hold nobody can lift is worse than no gate: the
  // tag silently never ships, the run stays green, and "it just didn't release" is a failure
  // nobody investigates. This asserts the flag is read on the same run that plans the tag, so
  // an approved major leaves here as a tag instead of waiting forever.
  const dir = mkdtempSync(join(tmpdir(), 'plan-allow-'))
  const outFile = join(dir, 'github-output')
  writeFileSync(outFile, '')
  const repo = join(dir, 'repo')
  mkdirSync(repo, { recursive: true })
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' })
  git('init', '-q')
  git('config', 'user.email', 't@example.invalid')
  git('config', 'user.name', 'test')
  writeFileSync(join(repo, 'README.md'), 'x\n')
  git('add', '.')
  git('commit', '-q', '-m', 'chore: init')
  git('tag', '-a', 'skills-v5.1.1', '-m', 'release: skills-v5.1.1')
  mkdirSync(join(repo, 'skills'), { recursive: true })
  writeFileSync(join(repo, 'skills', 'demo.md'), 'x\n')
  git('add', '.')
  git('commit', '-q', '-m', 'feat(skills)!: break it')

  execFileSync(process.execPath, [join(__dirname, 'plan-auto-tags.js')], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GITHUB_OUTPUT: outFile, RELEASE_ALLOW_MAJOR: '1' },
  })
  const written = require('node:fs').readFileSync(outFile, 'utf8')
  assert.match(written, /^tags=\["skills-v6\.0\.0"\]$/m, 'the approved major must be planned')
  assert.match(written, /^pending_major=false$/m)
})

/** A source.yaml inventory with the given skill and blueprint names, in the shipped shape. */
function sourceYaml({ skills, blueprints }) {
  const lines = ['skills:']
  for (const name of skills)
    lines.push(`  - name: ${name}`, `    path: skills/${name}`, '    ref_key: skills')
  lines.push('blueprints:')
  for (const name of blueprints) lines.push(`  - name: ${name}`, '    ref_key: blueprints')
  return `${lines.join('\n')}\n`
}

/** A tagged repository whose published inventory is one skill and one blueprint. */
function inventoryRepo(prefix) {
  const scratch = scratchRepo(prefix)
  scratch.commitFiles('chore: baseline', {
    'manifest/source.yaml': sourceYaml({ skills: ['nn-demo'], blueprints: ['domaiNN'] }),
    'skills/nn-demo/SKILL.md': '# demo\n',
    'iNNfo/specs/bluepriNNts/domaiNN/spec.md': '# domaiNN\n',
  })
  for (const tag of ['skills-v5.4.4', 'blueprints-v0.122.1', 'nn-mcp-v0.80.0', 'nn-console-v0.9.0'])
    scratch.git('tag', tag)
  return scratch
}

test('a new skill in the inventory ships skills before blueprints, so its pin exists (#1228)', () => {
  // Run 46860886125: the blueprints leg ran first and assemble-manifest refused the new skill,
  // which had no pin to retain. Only a skills release can give it one.
  const { repo, commitFiles } = inventoryRepo('plan-tags-new-skill-')
  commitFiles('feat(skills): add nn-new', {
    'manifest/source.yaml': sourceYaml({ skills: ['nn-demo', 'nn-new'], blueprints: ['domaiNN'] }),
    'skills/nn-new/SKILL.md': '# new\n',
  })

  assert.deepStrictEqual(planTags(repo), ['skills-v5.5.0', 'blueprints-v0.123.0'])
})

test('a skill declared only in the inventory still plans the skills release that pins it (#1228)', () => {
  const { repo, commitFiles } = inventoryRepo('plan-tags-new-skill-only-')
  commitFiles('feat(manifest): publish nn-demo2', {
    'manifest/source.yaml': sourceYaml({
      skills: ['nn-demo', 'nn-demo2'],
      blueprints: ['domaiNN'],
    }),
  })

  assert.deepStrictEqual(planTags(repo), ['skills-v5.5.0', 'blueprints-v0.123.0'])
})

test('a new blueprint in the inventory still ships blueprints first', () => {
  const { repo, commitFiles } = inventoryRepo('plan-tags-new-blueprint-')
  commitFiles('feat(blueprints): add sources', {
    'manifest/source.yaml': sourceYaml({ skills: ['nn-demo'], blueprints: ['domaiNN', 'sources'] }),
    'iNNfo/specs/bluepriNNts/sources/spec.md': '# sources\n',
    'skills/nn-demo/SKILL.md': '# demo, now with sources\n',
  })

  assert.deepStrictEqual(planTags(repo), ['blueprints-v0.123.0', 'skills-v5.5.0'])
})

test('exact historical SHA override unblocks already-merged 438af672c without exempting other wip commits', () => {
  const plan = planAutoTags({
    tags: ['blueprints-v0.139.1', 'nn-console-v0.85.0'],
    commitsSinceTag: {
      ...noChanges,
      blueprints: [
        commit(
          '438af672cc4d27a0570e17d821d90cbb8396d6f0',
          'wip: relation filter console work carried from the primary checkout',
        ),
        commit('80670e68c0000000000000000000000000000000', 'feat(console): filter relation'),
      ],
      'nn-console': [
        commit(
          '438af672cc4d27a0570e17d821d90cbb8396d6f0',
          'wip: relation filter console work carried from the primary checkout',
        ),
        commit('80670e68c0000000000000000000000000000000', 'feat(console): filter relation'),
      ],
    },
  })
  assert.deepStrictEqual(
    plan.map((p) => p.tag),
    ['blueprints-v0.140.0', 'nn-console-v0.86.0'],
  )

  assert.throws(
    () =>
      planAutoTags({
        tags: ['blueprints-v0.139.1'],
        commitsSinceTag: {
          ...noChanges,
          blueprints: [commit('deadbeefdeadbeefdeadbeefdeadbeefdeadbeef', 'wip: new offender')],
        },
      }),
    NonConventionalCommitError,
  )
})
