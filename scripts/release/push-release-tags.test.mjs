import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * scripts/release/push-release-tags.mjs — the tag step of `auto-tag`.
 *
 * The regression this pins (#725): the job pushed the planned tags one at a time
 * in a `bash -e` loop, so a single rejected push aborted the loop, the job failed,
 * and the `release` job that `needs` it was skipped — four tags created, zero
 * releases published, and a green run after a `--failed` rerun.
 *
 * The contract is: one atomic push, so a rejection leaves either every tag or none;
 * an existing tag at the same commit is success (idempotent rerun); an existing tag
 * at another commit is a hard error (never move a published tag).
 */

const SCRIPT = join(import.meta.dirname, 'push-release-tags.mjs')

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] })
}

function commit(work, message) {
  writeFileSync(join(work, 'file.txt'), `${message}\n`)
  git(work, 'add', '.')
  git(work, 'commit', '-q', '-m', message)
  return git(work, 'rev-parse', 'HEAD').trim()
}

function makeFixture() {
  const root = mkdtempSync(join(tmpdir(), 'push-release-tags-'))
  const work = join(root, 'work')
  const origin = join(root, 'origin.git')
  mkdirSync(work)
  execFileSync('git', ['init', '-q', '--bare', origin], { stdio: 'ignore' })
  git(work, 'init', '-q')
  git(work, 'config', 'user.email', 'fixture@example.com')
  git(work, 'config', 'user.name', 'Fixture')
  git(work, 'config', 'commit.gpgsign', 'false')
  git(work, 'config', 'tag.gpgsign', 'false')
  git(work, 'remote', 'add', 'origin', origin)
  const sha = commit(work, 'first')
  git(work, 'push', '-q', 'origin', 'HEAD:refs/heads/main')
  return { root, work, origin, sha }
}

/** Rejects any push that carries `refs/tags/<name>`, like a remote refusing that ref. */
function rejectTag(origin, name) {
  const hooks = join(origin, 'hooks')
  mkdirSync(hooks, { recursive: true })
  const hook = join(hooks, 'pre-receive')
  writeFileSync(
    hook,
    [
      '#!/bin/sh',
      'status=0',
      'while read -r old new ref; do',
      `  if [ "$ref" = "refs/tags/${name}" ]; then`,
      `    echo "rejected: ${name}" >&2`,
      '    status=1',
      '  fi',
      'done',
      'exit $status',
      '',
    ].join('\n'),
    { mode: 0o755 },
  )
}

function remoteTags(origin) {
  const out = execFileSync('git', ['ls-remote', '--tags', '--refs', origin], { encoding: 'utf-8' })
  return out
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split('\t')[1].replace('refs/tags/', ''))
    .sort()
}

function runScript(fixture, tags, sha = fixture.sha, githubSha = sha) {
  // The runner exports GITHUB_STEP_SUMMARY to every step, so a child that inherits
  // process.env writes the summary there instead of stdout. Scrub it: the summary
  // path has its own case.
  const env = { ...process.env }
  delete env.GITHUB_STEP_SUMMARY
  env.TAGS = JSON.stringify(tags)
  env.RELEASE_TARGET_SHA = sha
  env.GITHUB_SHA = githubSha
  env.PUSH_RELEASE_TAGS_ATTEMPTS = '1'
  env.PUSH_RELEASE_TAGS_DELAY_MS = '0'
  return spawnSync(process.execPath, [SCRIPT], { cwd: fixture.work, encoding: 'utf-8', env })
}

describe('push-release-tags: one atomic push, idempotent, never moves a tag', () => {
  let fixture

  beforeEach(() => {
    fixture = makeFixture()
  })

  afterEach(() => {
    rmSync(fixture.root, { recursive: true, force: true })
  })

  it('pushes every planned tag and reports them', () => {
    const res = runScript(fixture, ['a-v1.0.0', 'b-v0.2.0'])

    assert.equal(res.status, 0, res.stderr)
    assert.deepEqual(remoteTags(fixture.origin), ['a-v1.0.0', 'b-v0.2.0'])
    assert.match(res.stdout, /a-v1\.0\.0/)
    assert.match(res.stdout, /b-v0\.2\.0/)
  })

  it('leaves NO tag behind when the remote rejects one of them (#725)', () => {
    rejectTag(fixture.origin, 'bad-v1')

    const res = runScript(fixture, ['a-v1.0.0', 'bad-v1', 'b-v0.2.0'])

    assert.notEqual(res.status, 0, 'a rejected tag must fail the step')
    // The whole point: the good tags did not land either, so the retry is a clean retry
    // instead of a half-tagged commit with no release run.
    assert.deepEqual(remoteTags(fixture.origin), [])
    assert.match(res.stderr, /bad-v1/)
  })

  it('succeeds on a rerun once the rejection is gone, with the same tag set', () => {
    rejectTag(fixture.origin, 'bad-v1')
    assert.notEqual(runScript(fixture, ['a-v1.0.0', 'bad-v1']).status, 0)

    rmSync(join(fixture.origin, 'hooks', 'pre-receive'))
    const res = runScript(fixture, ['a-v1.0.0', 'bad-v1'])

    assert.equal(res.status, 0, res.stderr)
    assert.deepEqual(remoteTags(fixture.origin), ['a-v1.0.0', 'bad-v1'])
  })

  it('treats a tag already at this commit as success (idempotent rerun)', () => {
    assert.equal(runScript(fixture, ['a-v1.0.0']).status, 0)

    const again = runScript(fixture, ['a-v1.0.0', 'b-v0.2.0'])

    assert.equal(again.status, 0, again.stderr)
    assert.deepEqual(remoteTags(fixture.origin), ['a-v1.0.0', 'b-v0.2.0'])
  })

  it('refuses to move a published tag and pushes nothing of that batch', () => {
    // A tag that already exists elsewhere: the release key was tagged at an older
    // commit, so re-tagging it here would rewrite published history.
    const other = commit(fixture.work, 'second')
    git(fixture.work, 'push', '-q', 'origin', 'HEAD:refs/heads/main')
    git(fixture.work, 'tag', '-a', 'moved-v1', '-m', 'release: moved-v1', other)
    git(fixture.work, 'push', '-q', 'origin', 'refs/tags/moved-v1')
    const before = git(fixture.origin, 'rev-parse', 'refs/tags/moved-v1^{commit}').trim()

    const res = runScript(fixture, ['moved-v1', 'new-v1'], fixture.sha)

    assert.notEqual(res.status, 0)
    assert.equal(git(fixture.origin, 'rev-parse', 'refs/tags/moved-v1^{commit}').trim(), before)
    // Atomic: the other tag in the batch did not land either.
    assert.ok(!remoteTags(fixture.origin).includes('new-v1'))
    assert.match(res.stderr, /moved-v1/)
  })

  it('does nothing on an empty plan', () => {
    const res = runScript(fixture, [])

    assert.equal(res.status, 0, res.stderr)
    assert.deepEqual(remoteTags(fixture.origin), [])
  })

  it('names the manual recovery when the push ultimately fails', () => {
    rejectTag(fixture.origin, 'bad-v1')

    const res = runScript(fixture, ['bad-v1'])

    assert.notEqual(res.status, 0)
    assert.match(res.stderr, /release\.yml/)
    assert.match(res.stderr, /publish=true/)
  })

  it('tags RELEASE_TARGET_SHA, not the GITHUB_SHA a step cannot override', () => {
    // The regression this pins: a step's `env: GITHUB_SHA:` is silently ignored because
    // GITHUB_SHA is a default variable, so `nn-mcp-v0.49.5` pointed at the merge commit
    // while the regenerated commit sat one ahead with the bundle that ships.
    const regenerated = commit(fixture.work, 'chore(regen): regenerate')
    git(fixture.work, 'push', '-q', 'origin', 'HEAD:refs/heads/main')

    const res = runScript(fixture, ['a-v1.0.0'], regenerated, fixture.sha)
    assert.equal(res.status, 0, res.stderr)

    const out = execFileSync(
      'git',
      ['ls-remote', '--tags', fixture.origin, 'refs/tags/a-v1.0.0', 'refs/tags/a-v1.0.0^{}'],
      { encoding: 'utf-8' },
    )
    // An annotated tag lists a peeled `^{}` line with the commit; the plain line is the tag object.
    const peeled = out
      .split('\n')
      .map((line) => line.trim().split('\t'))
      .find(([sha, ref]) => sha && ref && ref.endsWith('^{}'))
    assert.ok(peeled, 'the tag is annotated and peels to a commit')
    assert.equal(peeled[0], regenerated, 'the tag must follow the release target, not the run SHA')
  })

  it('writes the step summary when the runner provides one', () => {
    const summary = join(fixture.root, 'summary.md')
    writeFileSync(summary, '')
    const res = spawnSync(process.execPath, [SCRIPT], {
      cwd: fixture.work,
      encoding: 'utf-8',
      env: {
        ...process.env,
        TAGS: JSON.stringify(['a-v1.0.0']),
        RELEASE_TARGET_SHA: fixture.sha,
        GITHUB_STEP_SUMMARY: summary,
        PUSH_RELEASE_TAGS_ATTEMPTS: '1',
        PUSH_RELEASE_TAGS_DELAY_MS: '0',
      },
    })

    assert.equal(res.status, 0, res.stderr)
    assert.match(readFileSync(summary, 'utf-8'), /- `a-v1\.0\.0`/)
  })
})

describe('push-release-tags: the dry run', () => {
  let dir, remote, work, summary

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'push-tags-dry-'))
    remote = join(dir, 'remote.git')
    work = join(dir, 'work')
    summary = join(dir, 'summary.md')
    writeFileSync(summary, '')
    git(dir, 'init', '--bare', '-q', remote)
    git(dir, 'clone', '-q', remote, work)
    git(work, 'config', 'user.email', 't@example.invalid')
    git(work, 'config', 'user.name', 'test')
    writeFileSync(join(work, 'file.txt'), 'x\n')
    git(work, 'add', '.')
    git(work, 'commit', '-q', '-m', 'chore: init')
    git(work, 'push', '-q', 'origin', 'HEAD:main')
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  function runDry(tags) {
    return spawnSync(process.execPath, [SCRIPT], {
      cwd: work,
      encoding: 'utf-8',
      env: {
        ...process.env,
        TAGS: JSON.stringify(tags),
        RELEASE_TARGET_SHA: git(work, 'rev-parse', 'HEAD').trim(),
        PUSH_RELEASE_TAGS_DRY_RUN: '1',
        GITHUB_STEP_SUMMARY: summary,
        PUSH_RELEASE_TAGS_DELAY_MS: '0',
      },
    })
  }

  it('creates no local tag and pushes no remote tag', () => {
    // The failure mode worth pinning is a tag that actually landed. Asserting against a real
    // bare remote, not a mock, is what makes this meaningful.
    runDry(['nn-mcp-v0.39.0'])

    assert.equal(git(work, 'tag', '--list').trim(), '', 'a dry run must not create a local tag')
    assert.equal(
      git(dir, 'ls-remote', '--tags', remote).trim(),
      '',
      'a dry run must not push a tag',
    )
  })

  it('reports what the real run would do, in a summary a human can tell apart', () => {
    runDry(['nn-mcp-v0.39.0'])
    const reported = readFileSync(summary, 'utf-8')
    assert.match(reported, /DRY RUN/, 'the summary must announce itself as a rehearsal')
    assert.match(reported, /no tag was created or pushed/)
    assert.match(reported, /nn-mcp-v0\.39\.0/)
    assert.match(reported, /would be created/)
    assert.match(reported, /did not tag/)
    // The real summary is a bare bullet list of tag names; a rehearsal must never look like it.
    assert.doesNotMatch(reported, /^- `nn-mcp-v0\.39\.0`$/m)
  })

  it('reports a refusal the real run would hit, and still exits 0', () => {
    writeFileSync(join(work, 'other.txt'), 'y\n')
    git(work, 'add', '.')
    git(work, 'commit', '-q', '-m', 'chore: move on')
    git(work, 'push', '-q', 'origin', 'HEAD:main')

    // A tag already published at a different commit: the real run would refuse the whole batch.
    git(work, 'tag', '-a', 'taken-v1.0.0', '-m', 'release: taken-v1.0.0', 'HEAD~1')
    git(work, 'push', '-q', 'origin', 'refs/tags/taken-v1.0.0')
    git(work, 'tag', '-d', 'taken-v1.0.0')

    const head = git(work, 'rev-parse', 'HEAD').trim()

    const res = spawnSync(process.execPath, [SCRIPT], {
      cwd: work,
      encoding: 'utf-8',
      env: {
        ...process.env,
        TAGS: '["taken-v1.0.0"]',
        RELEASE_TARGET_SHA: head,
        PUSH_RELEASE_TAGS_DRY_RUN: '1',
        GITHUB_STEP_SUMMARY: summary,
        PUSH_RELEASE_TAGS_DELAY_MS: '0',
      },
    })

    // The rehearsal succeeded at its job: it told you the real run would fail. Reddening here
    // would hide the report behind a red X and call it a broken dry run.
    assert.equal(res.status, 0, res.stderr)
    assert.match(readFileSync(summary, 'utf-8'), /real run would FAIL/)
  })
})

describe('push-release-tags: the workflow wires the dry run', () => {
  /** The YAML text that follows `marker`, up to the next sibling step or job. */
  function blockAfter(source, marker) {
    const at = source.indexOf(marker)
    if (at < 0) return ''
    const rest = source.slice(at + marker.length)
    const stop = rest.search(/\n {2,6}- name: |\n {2}[a-z-]+:\n/)
    return stop < 0 ? rest : rest.slice(0, stop)
  }
  const workflow = readFileSync(
    join(import.meta.dirname, '..', '..', '.github', 'workflows', 'ci.yml'),
    'utf-8',
  )

  it('the rehearsal runs before the real push', () => {
    // Ordering is the whole value: a rehearsal after the push reports on tags that already
    // exist. This is the reachability property in workflow form — a dry run that is wired in
    // the wrong order is a dry run that cannot prevent anything.
    const rehearse = workflow.indexOf('Rehearse the tags (dry run)')
    const create = workflow.indexOf('- name: Create and push tags')
    assert.ok(rehearse > 0, 'the rehearsal step must exist')
    assert.ok(create > 0, 'the push step must exist')
    assert.ok(rehearse < create, 'the rehearsal must run before the push')
  })

  it('a dry_run dispatch skips the real push and the release matrix', () => {
    // `spec()` shapes: the YAML has comment lines between `name:` and `if:`, so a tight
    // whitespace pattern is brittle. The property is positional, not textual: the push step
    // must carry a dry_run guard, and so must the release matrix.
    const pushStep = blockAfter(workflow, '- name: Create and push tags')
    assert.match(pushStep, /dry_run != 'true'/, 'the push must be skipped on a dry run')

    const releaseJob = blockAfter(workflow, '  release:')
    assert.match(releaseJob, /dry_run != 'true'/, 'the release matrix must be skipped on a dry run')
  })

  it('the rehearsal cannot block the real run', () => {
    const step = blockAfter(workflow, '- name: Rehearse the tags (dry run)')
    assert.match(step, /continue-on-error: true/, 'a rehearsal must not take the release down')
  })
  it('dry_run is a declared boolean input', () => {
    assert.match(workflow, /dry_run:[\s\S]{0,300}?type: boolean/)
  })
})

describe('ci.yml: main runs cannot be evicted', () => {
  const workflow = readFileSync(
    join(import.meta.dirname, '..', '..', '.github', 'workflows', 'ci.yml'),
    'utf-8',
  )

  it('main and tags get a run-unique group, so nothing can share their entry', () => {
    // A concurrency group holds one running and one PENDING entry, and a newer arrival
    // evicts the pending one regardless of `cancel-in-progress`. That is how five main
    // runs died 8 s after creation with zero jobs while this file already said "never
    // cancelled". The group has to stop being shared, not just stop being cancellable.
    const block = workflow.slice(workflow.indexOf('concurrency:'), workflow.indexOf('jobs:'))
    assert.match(block, /refs\/heads\/main/, 'the main branch must be handled explicitly')
    assert.match(
      block,
      /github\.run_id/,
      'main must not share a group with its predecessor: without run_id a newer push evicts it',
    )
  })

  it('branches keep the supersede they want', () => {
    const blockIndex = workflow.indexOf('concurrency:')
    const block = workflow.slice(blockIndex, workflow.indexOf('jobs:', blockIndex))
    // The fallback branch of the group expression is the per-ref one.
    assert.match(block, /\|\|\s*format\(/, 'a non-main ref must fall back to a per-ref group')
    assert.match(
      block,
      /cancel-in-progress:.*refs\/heads\/main/,
      'cancel-in-progress must stay true for branches and false for main',
    )
  })

  it('publish-web keeps its own serializing group', () => {
    // The docs publish and the release legs both write cogNNitive-web; that lock is what
    // stops them racing, and it must not be folded into the per-run group.
    const publishIdx = workflow.indexOf('  publish-web:')
    const nextJob = workflow.indexOf('\n  regen:', publishIdx)
    const publish = workflow.slice(publishIdx, nextJob > publishIdx ? nextJob : undefined)
    assert.match(publish, /group: publish-cognnitive-web/)
    assert.match(publish, /cancel-in-progress: false/)
  })
})
