import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  existsSync,
  symlinkSync,
  lstatSync,
  cpSync,
  readlinkSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { oldGitWarning, parseGitVersion } from './lib/git-version.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const SCRIPT = join(here, 'nn-session.mjs')

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
}

function mergeEnv(env) {
  return env ? { ...process.env, ...env } : process.env
}

function run(args, env) {
  try {
    const out = execFileSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: mergeEnv(env),
    }).trim()
    return { code: 0, out }
  } catch (e) {
    return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` }
  }
}

/** Like run(), but keeps stderr too - for the install progress and warnings. */
function runAll(args, env) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: mergeEnv(env) })
  return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

/**
 * Runs the script with a chosen working directory, the way a maintainer does when
 * the terminal sits inside a session worktree. Used to prove the DEFAULT_ROOT
 * resolution does not depend on where the script file lives.
 */
function runIn(cwd, args) {
  try {
    const out = execFileSync(process.execPath, [SCRIPT, ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
    return { code: 0, out }
  } catch (e) {
    return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` }
  }
}

/**
 * Baseline git repo built ONCE in `before()`; each test clones it via `fs.cpSync`
 * instead of repeating `git init`/`config`/`commit` (design D3).
 */
let TEMPLATE = null

before(() => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-tpl-'))
  const repo = join(base, 'repo')
  mkdirSync(repo, { recursive: true })
  git(['init', '-b', 'main'], repo)
  git(['config', 'user.email', 't@test'], repo)
  git(['config', 'user.name', 't'], repo)
  writeFileSync(join(repo, 'f.txt'), 'x')
  git(['add', '-A'], repo)
  git(['commit', '-m', 'init'], repo)
  TEMPLATE = base
})

after(() => {
  if (TEMPLATE) rmSync(TEMPLATE, { recursive: true, force: true })
})

/** Commits one file in a session worktree and fast-forwards main to it: a session that landed. */
function landCommit(repo, worktree, file) {
  git(['merge', '-q', '--ff-only', 'main'], worktree)
  writeFileSync(join(worktree, file), file)
  git(['add', '-A'], worktree)
  git(['commit', '-m', `land ${file}`], worktree)
  git(['merge', '-q', '--ff-only', git(['rev-parse', 'HEAD'], worktree)], repo)
}

function makeRepo(base) {
  cpSync(TEMPLATE, base, { recursive: true })
  return join(base, 'repo')
}

function addOrigin(repo, base) {
  const origin = join(base, 'origin.git')
  git(['init', '--bare', '-b', 'main', origin], base)
  git(['remote', 'add', 'origin', origin], repo)
  git(['push', 'origin', 'main'], repo)
  return origin
}

function pushOriginCommit(origin, base, file, content) {
  const clone = join(base, `origin-${file.replaceAll(/[^a-z0-9]/gi, '-')}`)
  git(['clone', origin, clone], base)
  git(['config', 'user.email', 't@test'], clone)
  git(['config', 'user.name', 't'], clone)
  writeFileSync(join(clone, file), content)
  git(['add', '-A'], clone)
  git(['commit', '-m', `add ${file}`], clone)
  git(['push', 'origin', 'main'], clone)
  return git(['rev-parse', 'HEAD'], clone)
}

test('start creates and reuses a session worktree; stop removes it', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-s1')
  try {
    const s1 = run(['start', '--id', 's1', '--root', repo])
    assert.equal(s1.code, 0)
    assert.equal(s1.out, target)
    assert.ok(existsSync(join(target, 'f.txt')), 'worktree has tracked files')

    const s2 = run(['start', '--id', 's1', '--root', repo])
    assert.equal(s2.code, 0)
    assert.equal(s2.out, target)

    const st = run(['stop', '--id', 's1', '--root', repo, '--force'])
    assert.equal(st.code, 0)
    assert.ok(!existsSync(target), 'worktree removed')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('start --branch uses the exact branch and derives a worktree name', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-feature-catalog-refresh')
  try {
    const result = runAll([
      'start',
      '--branch',
      'feature/catalog-refresh',
      '--root',
      repo,
      '--no-install',
    ])
    assert.equal(result.code, 0, result.stderr)
    assert.equal(result.out.trim(), target)
    assert.equal(git(['branch', '--show-current'], target), 'feature/catalog-refresh')
  } finally {
    run(['stop', '--branch', 'feature/catalog-refresh', '--root', repo, '--force'])
    rmSync(base, { recursive: true, force: true })
  }
})

test('start hydrates dependencies in the worktree (root and skills/nn-sources)', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-s3')
  try {
    const skill = join(repo, 'skills', 'nn-sources')
    mkdirSync(skill, { recursive: true })
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'r', version: '1.0.0' }))
    writeFileSync(join(skill, 'package.json'), JSON.stringify({ name: 's', version: '1.0.0' }))
    writeFileSync(join(repo, '.gitignore'), 'node_modules\n')
    git(['add', '-A'], repo)
    git(['commit', '-m', 'deps'], repo)

    // No package-lock.json (and no primary node_modules) -> real npm ci fallback, stubbed.
    const s = runAll(['start', '--id', 's3', '--root', repo], { NN_SESSION_TEST_NPM_STUB: '1' })
    assert.equal(s.code, 0)
    assert.ok(existsSync(join(target, 'node_modules')), 'root install ran in the worktree')
    assert.ok(
      existsSync(join(target, 'skills', 'nn-sources', 'node_modules')),
      'nn-sources install ran',
    )
    assert.ok(
      !lstatSync(join(target, 'node_modules')).isSymbolicLink(),
      'a real directory, not a junction',
    )
  } finally {
    run(['stop', '--id', 's3', '--root', repo])
    rmSync(base, { recursive: true, force: true })
  }
})

test('start --no-install skips the install', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-s4')
  try {
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'r', version: '1.0.0' }))
    git(['add', '-A'], repo)
    git(['commit', '-m', 'pkg'], repo)

    const s = runAll(['start', '--id', 's4', '--root', repo, '--no-install'])
    assert.equal(s.code, 0)
    assert.ok(!s.out.includes('npm ci'), 'no install attempted')
    assert.ok(!existsSync(join(target, 'node_modules')), 'no node_modules created')
  } finally {
    run(['stop', '--id', 's4', '--root', repo])
    rmSync(base, { recursive: true, force: true })
  }
})

test('start reuses matching node_modules by sharing each dependency without npm ci', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-j1')
  try {
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'r', version: '1.0.0' }))
    writeFileSync(
      join(repo, 'package-lock.json'),
      JSON.stringify({ name: 'r', version: '1.0.0', lockfileVersion: 3 }),
    )
    writeFileSync(join(repo, '.gitignore'), 'node_modules\n')
    mkdirSync(join(repo, 'node_modules'), { recursive: true })
    writeFileSync(join(repo, 'node_modules', 'marker.txt'), 'primary')
    writeFileSync(join(repo, 'node_modules', '.package-lock.json'), '{}')
    git(['add', '-A'], repo)
    git(['commit', '-m', 'deps'], repo)

    const s = runAll(['start', '--id', 'j1', '--root', repo], { NN_SESSION_TEST_NPM_STUB: '1' })
    assert.equal(s.code, 0)
    assert.ok(s.out.includes('linked node_modules'), 'reports the shared install reuse')
    assert.ok(!s.out.includes('npm ci'), 'no npm ci ran')

    const modules = join(target, 'node_modules')
    // Sharing the whole directory made `@cognnitive` one reparse point for every
    // checkout, so a worktree could not own its workspaces. Sharing per entry keeps
    // the ~400MB install shared while each checkout owns `@cognnitive`.
    assert.ok(!lstatSync(modules).isSymbolicLink(), 'node_modules is a real directory')
    assert.equal(
      readlinkSync(join(modules, 'marker.txt')),
      join(repo, 'node_modules', 'marker.txt'),
      'an ordinary entry is a junction to the primary install, not a copy',
    )
  } finally {
    run(['stop', '--id', 'j1', '--root', repo])
    rmSync(base, { recursive: true, force: true })
  }
})

test('start falls back to npm ci when the lockfiles differ', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-j2')
  try {
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'r', version: '1.0.0' }))
    writeFileSync(
      join(repo, 'package-lock.json'),
      JSON.stringify({ name: 'r', version: '1.0.0', lockfileVersion: 3 }),
    )
    writeFileSync(join(repo, '.gitignore'), 'node_modules\n')
    git(['add', '-A'], repo)
    git(['commit', '-m', 'deps'], repo)
    // Primary checkout diverges from the committed lockfile (as after a dependency edit).
    writeFileSync(
      join(repo, 'package-lock.json'),
      JSON.stringify({ name: 'r', version: '2.0.0', lockfileVersion: 3 }),
    )
    mkdirSync(join(repo, 'node_modules'), { recursive: true })

    const s = runAll(['start', '--id', 'j2', '--root', repo], { NN_SESSION_TEST_NPM_STUB: '1' })
    assert.equal(s.code, 0)
    assert.ok(
      !lstatSync(join(target, 'node_modules')).isSymbolicLink(),
      'lockfile mismatch -> real install',
    )
    assert.ok(s.out.includes('npm ci'), 'npm ci fallback ran')
  } finally {
    run(['stop', '--id', 'j2', '--root', repo])
    rmSync(base, { recursive: true, force: true })
  }
})

test('start --full-install forces a real npm ci even on a lockfile match', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-j3')
  try {
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'r', version: '1.0.0' }))
    writeFileSync(
      join(repo, 'package-lock.json'),
      JSON.stringify({ name: 'r', version: '1.0.0', lockfileVersion: 3 }),
    )
    writeFileSync(join(repo, '.gitignore'), 'node_modules\n')
    mkdirSync(join(repo, 'node_modules'), { recursive: true })
    git(['add', '-A'], repo)
    git(['commit', '-m', 'deps'], repo)

    const s = runAll(['start', '--id', 'j3', '--root', repo, '--full-install'], {
      NN_SESSION_TEST_NPM_STUB: '1',
    })
    assert.equal(s.code, 0)
    assert.ok(
      !lstatSync(join(target, 'node_modules')).isSymbolicLink(),
      '--full-install -> real install',
    )
    assert.ok(s.out.includes('npm ci'), 'npm ci ran despite matching lockfiles')
    assert.ok(!s.out.includes('linked node_modules'), 'junction was not used')
  } finally {
    run(['stop', '--id', 'j3', '--root', repo])
    rmSync(base, { recursive: true, force: true })
  }
})

test('stop refuses an unmerged session branch', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-s2')
  try {
    run(['start', '--id', 's2', '--root', repo])
    writeFileSync(join(target, 'g.txt'), 'y')
    git(['add', '-A'], target)
    git(['commit', '-m', 'wip'], target)

    const st = run(['stop', '--id', 's2', '--root', repo])
    assert.notEqual(st.code, 0)
    assert.ok(st.out.includes('refusing'), 'names the refusal')
    assert.ok(existsSync(target), 'worktree NOT removed')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('list shows the branch of each session worktree, not (detached)', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  try {
    run(['start', '--id', 's6', '--root', repo])
    const l = run(['list', '--root', repo])
    assert.equal(l.code, 0)
    assert.ok(l.out.includes('[session/s6]'), 'session branch listed')
    assert.ok(!l.out.includes('(detached)'), 'nothing reported as detached')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('stop refuses a dirty worktree with an explanation instead of crashing', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-s7')
  try {
    run(['start', '--id', 's7', '--root', repo])
    writeFileSync(join(target, 'f.txt'), 'changed')

    const st = run(['stop', '--id', 's7', '--root', repo])
    assert.notEqual(st.code, 0)
    assert.ok(st.out.includes('uncommitted changes'), 'names the dirty-tree refusal')
    assert.ok(!st.out.includes('at genericNodeError'), 'no raw stack trace')
    assert.ok(existsSync(target), 'worktree NOT removed')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('sweep skips a dirty merged worktree and still removes the clean ones', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const dirtyTarget = join(dirname(repo), 'cogNNitive-w1')
  const cleanTarget = join(dirname(repo), 'cogNNitive-w2')
  try {
    run(['start', '--id', 'w1', '--root', repo, '--no-install'])
    run(['start', '--id', 'w2', '--root', repo, '--no-install'])
    landCommit(repo, cleanTarget, 'w1-sibling.txt')
    landCommit(repo, dirtyTarget, 'w1.txt')
    writeFileSync(join(dirtyTarget, 'f.txt'), 'changed')

    const sw = runAll(['sweep', '--root', repo])
    assert.equal(sw.code, 0, sw.out)
    assert.ok(sw.out.includes('skipped session/w1'), 'names the skipped worktree')
    assert.ok(existsSync(dirtyTarget), 'dirty worktree kept')
    assert.ok(!existsSync(cleanTarget), 'clean merged worktree removed after the dirty one')
    assert.equal(git(['branch', '--list', 'session/w2'], repo), '', 'clean branch deleted')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('sweep refuses a session that only rebased and never committed', () => {
  // A rebase moves the ref without creating work, so the branch is still an ancestor of
  // main and reads as merged. Counting those entries as commits made the "no commits yet"
  // guard answer "may have work", and sweep removed a worktree whose agent was still
  // writing. main has to move first: rebasing onto the commit a branch already sits on is
  // a no-op that writes no reflog entry at all.
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-r1')
  try {
    run(['start', '--id', 'r1', '--root', repo, '--no-install'])
    writeFileSync(join(repo, 'main-moves.txt'), 'z')
    git(['add', '-A'], repo)
    git(['commit', '-q', '-m', 'main moves'], repo)
    git(['rebase', '-q', 'main'], target)

    // Precondition: the reflog proves a move and no commit, or this test proves nothing.
    const subjects = git(['reflog', 'show', '--format=%gs', 'refs/heads/session/r1'], repo)
    assert.match(subjects, /^rebase/m, `expected a rebase entry, got: ${subjects}`)
    assert.doesNotMatch(subjects, /^commit/m, `expected no commit entry, got: ${subjects}`)

    const sw = runAll(['sweep', '--root', repo])

    assert.equal(sw.code, 0, sw.out)
    assert.ok(sw.out.includes('skipped session/r1'), `refused: ${sw.out}`)
    assert.ok(existsSync(target), 'worktree kept')
    assert.notEqual(git(['branch', '--list', 'session/r1'], repo), '', 'branch kept')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('sweep removes a merged worktree by the path git reports, not a guessed one', () => {
  // #721: sweep rebuilt the path as `<parent>/cogNNitive-<id>`. A worktree created
  // anywhere else left the directory behind and the branch undeletable, because git
  // refuses to delete a branch that a live worktree has checked out.
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const odd = join(base, 'a-name-nothing-derives')
  try {
    git(['worktree', 'add', '-q', '--no-track', '-b', 'session/x1', odd, 'main'], repo)
    landCommit(repo, odd, 'x1.txt')

    const sw = runAll(['sweep', '--root', repo])

    assert.equal(sw.code, 0, sw.out)
    assert.ok(!existsSync(odd), `removed the reported path: ${sw.out}`)
    assert.equal(git(['branch', '--list', 'session/x1'], repo), '', 'branch deleted')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('sweep deletes a branch merged into main even when the primary is on another branch', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  try {
    git(['branch', 'dev'], repo)
    git(['checkout', '-q', '-b', 'session/m1'], repo)
    writeFileSync(join(repo, 'g.txt'), 'y')
    git(['add', '-A'], repo)
    git(['commit', '-m', 'feature'], repo)
    git(['checkout', '-q', 'main'], repo)
    git(['merge', '-q', '--ff-only', 'session/m1'], repo)
    git(['checkout', '-q', 'dev'], repo) // primary HEAD does not contain session/m1

    const sw = run(['sweep', '--root', repo])
    assert.equal(sw.code, 0, sw.out)
    assert.equal(git(['branch', '--list', 'session/m1'], repo), '', 'merged branch deleted')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('stop removes a legacy node_modules junction without deleting primary sources', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  // Mimic npm workspaces: a primary source dir, and a symlink to it inside
  // node_modules. A recursive worktree delete that followed the junction into
  // the primary's node_modules would then follow this symlink and delete the
  // source dir (the data-loss bug this test guards).
  const srcDir = join(repo, 'iNNfo', 'packages', 'nn-core')
  mkdirSync(srcDir, { recursive: true })
  writeFileSync(join(srcDir, 'keep.txt'), 'keep')
  mkdirSync(join(repo, 'node_modules', '@cognnitive'), { recursive: true })
  symlinkSync(srcDir, join(repo, 'node_modules', '@cognnitive', 'nn-core'), 'junction')
  writeFileSync(join(repo, '.gitignore'), 'node_modules\n')
  git(['add', '.gitignore'], repo)
  git(['commit', '-m', 'ignore node_modules'], repo)

  const target = join(dirname(repo), 'cogNNitive-s5')
  try {
    const s = run(['start', '--id', 's5', '--root', repo, '--no-install'])
    assert.equal(s.code, 0)
    // Legacy worktree: node_modules is a junction into the primary (pre-real-install era).
    symlinkSync(join(repo, 'node_modules'), join(target, 'node_modules'), 'junction')
    assert.ok(existsSync(join(target, 'node_modules')), 'junction in place')

    const st = run(['stop', '--id', 's5', '--root', repo, '--force'])
    assert.equal(st.code, 0)
    assert.ok(!existsSync(target), 'worktree removed')
    assert.ok(existsSync(join(srcDir, 'keep.txt')), 'primary source survived the worktree removal')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('status prints a one-block health report and exits 0', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  try {
    const s = run(['status', '--root', repo])
    assert.equal(s.code, 0)
    assert.ok(s.out.includes('nn-session status'), 'header')
    assert.ok(s.out.includes('primary:'), 'primary line')
    assert.ok(s.out.includes('worktrees:'), 'worktree block')
    assert.ok(s.out.includes('origin/main...main'), 'compares the primary against origin/main')
    assert.ok(!s.out.includes('origin/dev'), 'no dev integration branch')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

/**
 * A session worktree that was never hydrated reads as "the repo is broken" the moment a
 * test asks for a dependency (`Cannot find package 'jsdom'`). The report has to say which
 * checkouts are actually installed so that failure is one glance away from its cause.
 */
test('status says whether each worktree has its dependencies installed', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const bare = join(dirname(repo), 'cogNNitive-deps-bare')
  const full = join(dirname(repo), 'cogNNitive-deps-full')
  try {
    assert.equal(run(['start', '--id', 'deps-bare', '--root', repo]).code, 0)
    assert.equal(run(['start', '--id', 'deps-full', '--root', repo]).code, 0)
    // What a finished npm install leaves behind; `hydrate` copies the same marker.
    mkdirSync(join(full, 'node_modules'), { recursive: true })
    writeFileSync(join(full, 'node_modules', '.package-lock.json'), '{}')

    const s = run(['status', '--root', repo])
    assert.equal(s.code, 0)
    const lineFor = (branch) => s.out.split(/\r?\n/).find((l) => l.includes(`[${branch}]`))
    const bareLine = lineFor('session/deps-bare')
    const fullLine = lineFor('session/deps-full')
    assert.ok(bareLine, s.out)
    assert.ok(fullLine, s.out)
    assert.match(bareLine, /deps missing/, 'a worktree with no install says so')
    assert.match(fullLine, /deps installed/, 'a worktree with an install says so')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

/**
 * A session worktree ships its own copy of this script, so running it from inside
 * one used to label that worktree "primary". The primary is the repo's main
 * worktree, which git lists first — not wherever the script happens to live.
 */
test('status names the primary checkout when run from inside a session worktree', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-label')
  try {
    assert.equal(run(['start', '--id', 'label', '--root', repo]).code, 0)
    const s = runIn(target, ['status'])
    assert.equal(s.code, 0)
    const line = s.out.split(/\r?\n/).find((l) => l.startsWith('- primary:'))
    assert.ok(line, 'primary line present')
    assert.ok(line.includes('main'), `primary line names the primary branch: ${line}`)
    assert.ok(!line.includes('session/label'), `primary line is not the worktree itself: ${line}`)
    assert.equal(
      git(['rev-parse', '--short', 'HEAD'], target).length > 0,
      true,
      'worktree is a real checkout',
    )
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('stop tolerates a deregistered, empty leftover dir without crashing', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-s9')
  try {
    run(['start', '--id', 's9', '--root', repo])
    // Simulate #1982: the worktree is deregistered and removed, but a Windows
    // process lock leaves an empty directory behind.
    git(['worktree', 'remove', target], repo)
    mkdirSync(target, { recursive: true })

    const st = runAll(['stop', '--id', 's9', '--root', repo, '--force'])
    assert.equal(st.code, 0)
    assert.ok(!st.out.includes('at Object.'), 'no raw stack trace')
    assert.ok(!existsSync(target), 'empty leftover dir cleaned up')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('start cuts the session branch from origin/main, not a stale local main', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const origin = join(base, 'origin.git')
  const other = join(base, 'other')
  const target = join(dirname(repo), 'cogNNitive-b1')
  try {
    git(['init', '--bare', '-b', 'main', origin], base)
    git(['remote', 'add', 'origin', origin], repo)
    git(['push', 'origin', 'main'], repo)
    // Another clone advances origin/main; the primary's local main stays behind.
    git(['clone', origin, other], base)
    git(['config', 'user.email', 't@test'], other)
    git(['config', 'user.name', 't'], other)
    writeFileSync(join(other, 'newer.txt'), 'n')
    git(['add', '-A'], other)
    git(['commit', '-m', 'newer'], other)
    git(['push', 'origin', 'main'], other)
    const tip = git(['rev-parse', 'HEAD'], other)
    assert.notEqual(git(['rev-parse', 'main'], repo), tip, 'precondition: local main is behind')

    const s = run(['start', '--id', 'b1', '--root', repo, '--no-install'])
    assert.equal(s.code, 0)
    assert.equal(
      git(['rev-parse', 'HEAD'], target),
      tip,
      'session HEAD is the fetched origin/main tip',
    )
    assert.ok(existsSync(join(target, 'newer.txt')), 'worktree has the commit local main lacks')
  } finally {
    run(['stop', '--id', 'b1', '--root', repo])
    rmSync(base, { recursive: true, force: true })
  }
})

test('sync-primary fast-forwards a clean primary main from a session worktree', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-sync-primary-'))
  const repo = makeRepo(join(base, 'repo-copy'))
  const origin = addOrigin(repo, base)
  const target = join(dirname(repo), 'cogNNitive-sync-primary')
  try {
    const start = run(['start', '--id', 'sync-primary', '--root', repo, '--no-install'])
    assert.equal(start.code, 0, start.out)

    const remoteTip = pushOriginCommit(origin, base, 'remote.txt', 'remote')
    const sync = runIn(target, ['sync-primary'])
    assert.equal(sync.code, 0, sync.out)
    assert.match(sync.out, /fast-forwarded primary main/i)
    assert.equal(git(['branch', '--show-current'], repo), 'main')
    assert.equal(git(['rev-parse', 'HEAD'], repo), remoteTip)
    assert.equal(git(['status', '--porcelain'], repo), '')
    assert.equal(readFileSync(join(repo, 'remote.txt'), 'utf8'), 'remote')

    const current = runIn(target, ['sync-primary'])
    assert.equal(current.code, 0, current.out)
    assert.match(current.out, /already up to date/i)
    assert.equal(git(['rev-parse', 'HEAD'], repo), remoteTip)
  } finally {
    run(['stop', '--id', 'sync-primary', '--root', repo, '--force'])
    rmSync(base, { recursive: true, force: true })
  }
})

test('sync-primary refuses a dirty primary without changing it', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-sync-dirty-'))
  const repo = makeRepo(join(base, 'repo-copy'))
  const origin = addOrigin(repo, base)
  const target = join(dirname(repo), 'cogNNitive-sync-dirty')
  try {
    assert.equal(run(['start', '--id', 'sync-dirty', '--root', repo, '--no-install']).code, 0)
    pushOriginCommit(origin, base, 'remote.txt', 'remote')
    writeFileSync(join(repo, 'f.txt'), 'local edit')
    const before = git(['rev-parse', 'HEAD'], repo)

    const sync = runIn(target, ['sync-primary'])
    assert.notEqual(sync.code, 0, sync.out)
    assert.match(sync.out, /requires a clean primary checkout/i)
    assert.equal(git(['rev-parse', 'HEAD'], repo), before)
    assert.equal(readFileSync(join(repo, 'f.txt'), 'utf8'), 'local edit')
  } finally {
    run(['stop', '--id', 'sync-dirty', '--root', repo, '--force'])
    rmSync(base, { recursive: true, force: true })
  }
})

test('sync-primary refuses a divergent local main without changing it', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-sync-diverged-'))
  const repo = makeRepo(join(base, 'repo-copy'))
  const origin = addOrigin(repo, base)
  const target = join(dirname(repo), 'cogNNitive-sync-diverged')
  try {
    writeFileSync(join(repo, 'local.txt'), 'local')
    git(['add', '-A'], repo)
    git(['commit', '-m', 'local-only'], repo)
    const before = git(['rev-parse', 'HEAD'], repo)
    pushOriginCommit(origin, base, 'remote.txt', 'remote')
    assert.equal(run(['start', '--id', 'sync-diverged', '--root', repo, '--no-install']).code, 0)

    const sync = runIn(target, ['sync-primary'])
    assert.notEqual(sync.code, 0, sync.out)
    assert.match(sync.out, /local main and origin\/main have diverged/i)
    assert.equal(git(['rev-parse', 'HEAD'], repo), before)
    assert.equal(existsSync(join(repo, 'remote.txt')), false)
  } finally {
    run(['stop', '--id', 'sync-diverged', '--root', repo, '--force'])
    rmSync(base, { recursive: true, force: true })
  }
})

test('sync-primary refuses to update a non-main primary branch', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-sync-branch-'))
  const repo = makeRepo(join(base, 'repo-copy'))
  const target = join(dirname(repo), 'cogNNitive-sync-branch')
  try {
    git(['switch', '-c', 'session/not-main'], repo)
    const before = git(['rev-parse', 'HEAD'], repo)
    assert.equal(run(['start', '--id', 'sync-branch', '--root', repo, '--no-install']).code, 0)

    const sync = runIn(target, ['sync-primary'])
    assert.notEqual(sync.code, 0, sync.out)
    assert.match(sync.out, /requires the primary checkout to be on branch main/i)
    assert.equal(git(['rev-parse', 'HEAD'], repo), before)
  } finally {
    run(['stop', '--id', 'sync-branch', '--root', repo, '--force'])
    rmSync(base, { recursive: true, force: true })
  }
})

test('sync-primary fast-forwards when run from a clean primary checkout', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-sync-from-primary-'))
  const repo = makeRepo(join(base, 'repo-copy'))
  const origin = addOrigin(repo, base)
  try {
    const remoteTip = pushOriginCommit(origin, base, 'remote.txt', 'remote')
    const sync = runIn(repo, ['sync-primary'])
    assert.equal(sync.code, 0, sync.out)
    assert.match(sync.out, /fast-forwarded primary main/i)
    assert.equal(git(['rev-parse', 'HEAD'], repo), remoteTip)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('sync-primary refuses --root pointing at a session worktree', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-sync-target-'))
  const repo = makeRepo(join(base, 'repo-copy'))
  const origin = addOrigin(repo, base)
  const target = join(dirname(repo), 'cogNNitive-sync-target')
  try {
    assert.equal(run(['start', '--id', 'sync-target', '--root', repo, '--no-install']).code, 0)
    pushOriginCommit(origin, base, 'remote.txt', 'remote')
    const beforePrimary = git(['rev-parse', 'HEAD'], repo)
    const beforeTarget = git(['rev-parse', 'HEAD'], target)

    const sync = run(['sync-primary', '--root', target])
    assert.notEqual(sync.code, 0, sync.out)
    assert.match(sync.out, /must target the primary checkout/i)
    assert.equal(git(['rev-parse', 'HEAD'], repo), beforePrimary)
    assert.equal(git(['rev-parse', 'HEAD'], target), beforeTarget)
  } finally {
    run(['stop', '--id', 'sync-target', '--root', repo, '--force'])
    rmSync(base, { recursive: true, force: true })
  }
})

test('sync-primary refuses when local main is ahead of origin/main', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-sync-ahead-'))
  const repo = makeRepo(join(base, 'repo-copy'))
  addOrigin(repo, base)
  try {
    writeFileSync(join(repo, 'ahead.txt'), 'ahead')
    git(['add', '-A'], repo)
    git(['commit', '-m', 'local-ahead'], repo)
    const before = git(['rev-parse', 'HEAD'], repo)

    const sync = runIn(repo, ['sync-primary'])
    assert.notEqual(sync.code, 0, sync.out)
    assert.match(sync.out, /local main is ahead of origin\/main/i)
    assert.equal(git(['rev-parse', 'HEAD'], repo), before)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('sync-primary refuses while a Git operation is in progress in the primary checkout', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-sync-in-progress-'))
  const repo = makeRepo(join(base, 'repo-copy'))
  const origin = addOrigin(repo, base)
  try {
    pushOriginCommit(origin, base, 'remote.txt', 'remote')
    const before = git(['rev-parse', 'HEAD'], repo)
    writeFileSync(join(repo, '.git', 'MERGE_HEAD'), `${before}\n`)

    const sync = runIn(repo, ['sync-primary'])
    assert.notEqual(sync.code, 0, sync.out)
    assert.match(sync.out, /Git operation is in progress/i)
    assert.equal(git(['rev-parse', 'HEAD'], repo), before)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('start leaves an existing worktree alone (no reinstall)', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-s10')
  try {
    run(['start', '--id', 's10', '--root', repo, '--no-install'])
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'r', version: '1.0.0' }))
    const s = runAll(['start', '--id', 's10', '--root', repo])
    assert.equal(s.code, 0)
    assert.equal(s.out.trim(), target)
    assert.ok(!s.out.includes('npm ci'), 'second start does not install')
  } finally {
    run(['stop', '--id', 's10', '--root', repo])
    rmSync(base, { recursive: true, force: true })
  }
})

test('sweep keeps a clean session that never committed: git reads it as merged, but it is live', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-e1')
  try {
    run(['start', '--id', 'e1', '--root', repo, '--no-install'])

    const sw = runAll(['sweep', '--root', repo])
    assert.equal(sw.code, 0, sw.out)
    assert.ok(sw.out.includes('skipped session/e1'), 'names the skipped session')
    assert.ok(sw.out.includes('no commits yet'), 'says why')
    assert.ok(existsSync(target), 'worktree kept')
    assert.notEqual(git(['branch', '--list', 'session/e1'], repo), '', 'branch kept')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('stop refuses a session that never committed unless --force', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-e2')
  try {
    run(['start', '--id', 'e2', '--root', repo, '--no-install'])

    const st = run(['stop', '--id', 'e2', '--root', repo])
    assert.notEqual(st.code, 0)
    assert.ok(st.out.includes('refusing: session/e2 has no commits yet'), st.out)
    assert.ok(st.out.includes('--force'), 'names the way out')
    assert.ok(existsSync(target), 'worktree NOT removed')

    const forced = run(['stop', '--id', 'e2', '--root', repo, '--force'])
    assert.equal(forced.code, 0, forced.out)
    assert.ok(!existsSync(target), 'worktree removed with --force')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('stop removes a session whose commits landed on main, without --force', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const target = join(dirname(repo), 'cogNNitive-e3')
  try {
    run(['start', '--id', 'e3', '--root', repo, '--no-install'])
    landCommit(repo, target, 'e3.txt')

    const st = run(['stop', '--id', 'e3', '--root', repo])
    assert.equal(st.code, 0, st.out)
    assert.ok(!existsSync(target), 'landed worktree removed')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('--help prints usage and mutates nothing', () => {
  // #770: `--help` was ignored as an unknown flag, so `start --help` cut a session
  // branch from origin/main and created a worktree named after the host and pid.
  // Asking for help must never run anything.
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  try {
    const worktreesBefore = git(['worktree', 'list', '--porcelain'], repo)
    const invocations = [
      ['--help', '--root', repo],
      ['-h', '--root', repo],
      ['help', '--root', repo],
      ['start', '--help', '--root', repo],
      ['sync-primary', '--help', '--root', repo],
      ['sweep', '--help', '--root', repo],
    ]
    for (const args of invocations) {
      const r = run(args)
      assert.equal(r.code, 0, `${args.join(' ')} must exit 0: ${r.out}`)
      assert.match(
        r.out,
        /usage: nn-session\.mjs start\|list\|status\|relink\|hydrate\|sync-primary\|stop\|sweep/,
      )
    }
    assert.equal(
      git(['worktree', 'list', '--porcelain'], repo),
      worktreesBefore,
      'no worktree created',
    )
    assert.equal(git(['branch', '--list', 'session/*'], repo), '', 'no session branch created')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('stop --id removes the worktree git reports, not a guessed path', () => {
  // #721: `stop --id` rebuilt `<parent>/cogNNitive-<id>`, found nothing, and still
  // printed `removed` while the real directory survived and kept its branch alive.
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const odd = join(base, 'a-name-nothing-derives')
  try {
    git(['worktree', 'add', '-q', '--no-track', '-b', 'session/x2', odd, 'main'], repo)
    landCommit(repo, odd, 'x2.txt')

    const st = runAll(['stop', '--id', 'x2', '--root', repo])

    assert.equal(st.code, 0, st.out)
    assert.ok(!existsSync(odd), `removed the reported path: ${st.out}`)
    assert.match(st.out, /removed /)
    assert.equal(git(['branch', '--list', 'session/x2'], repo), '', 'branch deleted')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('sweep cleans merged t3/* worktrees and skips dirty siblings without aborting', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeRepo(base)
  const t3Dir = join(base, 't3-clean-wt')
  const dirtyDir = join(base, 'session-dirty-wt')
  try {
    git(['worktree', 'add', '-q', '--no-track', '-b', 't3/clean-task', t3Dir, 'main'], repo)
    landCommit(repo, t3Dir, 't3-landed.txt')

    git(['worktree', 'add', '-q', '--no-track', '-b', 'session/dirty-task', dirtyDir, 'main'], repo)
    landCommit(repo, dirtyDir, 'dirty-landed.txt')
    writeFileSync(join(dirtyDir, 'uncommitted.txt'), 'wip')

    const sw = runAll(['sweep', '--root', repo])
    assert.equal(sw.code, 0, sw.out)
    assert.ok(!existsSync(t3Dir), `merged t3/* worktree should be swept: ${sw.out}`)
    assert.equal(git(['branch', '--list', 't3/clean-task'], repo), '', 't3/* branch deleted')
    assert.ok(existsSync(dirtyDir), 'dirty worktree must be kept')
    assert.notEqual(
      git(['branch', '--list', 'session/dirty-task'], repo),
      '',
      'dirty worktree branch must be kept',
    )
    assert.match(sw.out, /skipped session\/dirty-task/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('sweep fetches origin and fast-forwards a clean primary main before checking merged sessions', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-sweep-sync-'))
  const repo = makeRepo(join(base, 'repo-copy'))
  const origin = addOrigin(repo, base)
  const target = join(dirname(repo), 'cogNNitive-remote-merged')
  try {
    const start = run(['start', '--id', 'remote-merged', '--root', repo, '--no-install'])
    assert.equal(start.code, 0, start.out)
    writeFileSync(join(target, 'feature.txt'), 'shipped remotely')
    git(['add', '-A'], target)
    git(['commit', '-q', '-m', 'feat: remote change'], target)

    // Land the session branch directly into origin/main without updating local primary main.
    const pusher = join(base, 'pusher')
    git(['clone', '-q', origin, pusher], base)
    git(['config', 'user.email', 'test@example.com'], pusher)
    git(['config', 'user.name', 'Test'], pusher)
    git(['fetch', '-q', repo, 'session/remote-merged'], pusher)
    git(['merge', '-q', '--no-ff', 'FETCH_HEAD', '-m', 'Merge session/remote-merged'], pusher)
    git(['push', '-q', 'origin', 'main'], pusher)
    const remoteTip = git(['rev-parse', 'HEAD'], pusher)
    assert.notEqual(
      git(['rev-parse', 'HEAD'], repo),
      remoteTip,
      'primary main starts behind origin',
    )

    const sw = runAll(['sweep', '--root', repo])
    assert.equal(sw.code, 0, sw.out)
    assert.equal(
      git(['rev-parse', 'HEAD'], repo),
      remoteTip,
      'primary main fast-forwarded to origin/main',
    )
    assert.ok(!existsSync(target), `remotely merged worktree should be swept: ${sw.out}`)
    assert.equal(git(['branch', '--list', 'session/remote-merged'], repo), '', 'branch deleted')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('sweep skips primary fast-forward when primary is dirty and still sweeps merged sessions', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-sweep-dirty-primary-'))
  const repo = makeRepo(join(base, 'repo-copy'))
  const origin = addOrigin(repo, base)
  const target = join(dirname(repo), 'cogNNitive-local-merged')
  try {
    const start = run(['start', '--id', 'local-merged', '--root', repo, '--no-install'])
    assert.equal(start.code, 0, start.out)
    landCommit(repo, target, 'local.txt')
    const primaryHeadBefore = git(['rev-parse', 'HEAD'], repo)
    pushOriginCommit(origin, base, 'ahead.txt', 'ahead')
    writeFileSync(join(repo, 'dirty.txt'), 'untracked in primary')

    const sw = runAll(['sweep', '--root', repo])
    assert.equal(sw.code, 0, sw.out)
    assert.equal(
      git(['rev-parse', 'HEAD'], repo),
      primaryHeadBefore,
      'dirty primary stays untouched',
    )
    assert.equal(readFileSync(join(repo, 'dirty.txt'), 'utf8'), 'untracked in primary')
    assert.ok(!existsSync(target), 'merged worktree still swept')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

// ── hydrate: prepare ONLY the current checkout (dev-process-friction D4). A T3 "New worktree"
//    has no node_modules at all, and `relink` skips such a checkout, so it did nothing there.

/** A primary with a complete install (npm writes `.package-lock.json` last) and one workspace. */
function makeHydratableRepo(base, { installed = true } = {}) {
  const repo = makeRepo(base)
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ name: 'r', version: '1.0.0' }))
  writeFileSync(
    join(repo, 'package-lock.json'),
    JSON.stringify({ name: 'r', version: '1.0.0', lockfileVersion: 3 }),
  )
  writeFileSync(join(repo, '.gitignore'), 'node_modules\n')
  mkdirSync(join(repo, 'iNNfo', 'packages', 'nn-core'), { recursive: true })
  writeFileSync(join(repo, 'iNNfo', 'packages', 'nn-core', 'package.json'), '{"name":"c"}')
  git(['add', '-A'], repo)
  git(['commit', '-m', 'deps'], repo)
  mkdirSync(join(repo, 'node_modules', '@cognnitive'), { recursive: true })
  if (installed) {
    writeFileSync(join(repo, 'node_modules', 'marker.txt'), 'primary')
    writeFileSync(join(repo, 'node_modules', '.package-lock.json'), '{}')
  }
  return repo
}

/** A fresh worktree the way T3 creates one: `git worktree add`, nothing installed. */
function freshWorktree(repo, name) {
  const wt = join(dirname(repo), name)
  git(['worktree', 'add', '-q', '-b', `t3/${name}`, wt, 'main'], repo)
  return wt
}

function hydrateIn(cwd, args = [], env) {
  const r = spawnSync(process.execPath, [SCRIPT, 'hydrate', ...args], {
    cwd,
    encoding: 'utf8',
    env: mergeEnv({ NN_SESSION_TEST_NPM_STUB: '1', ...env }),
  })
  return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

test('hydrate prepares the current worktree only: shared deps, its own @cognnitive scope', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeHydratableRepo(base)
  const wt = freshWorktree(repo, 'h1')
  const neighbour = freshWorktree(repo, 'h1-neighbour')
  try {
    const r = hydrateIn(wt)
    assert.equal(r.code, 0, r.out)
    assert.ok(!r.out.includes('npm ci'), 'a complete primary install is adopted, not reinstalled')
    const modules = join(wt, 'node_modules')
    assert.ok(!lstatSync(modules).isSymbolicLink(), 'node_modules is a real directory')
    assert.equal(
      readlinkSync(join(modules, 'marker.txt')),
      join(repo, 'node_modules', 'marker.txt'),
    )
    assert.equal(
      readlinkSync(join(modules, '@cognnitive', 'nn-core')),
      join(wt, 'iNNfo', 'packages', 'nn-core'),
      '@cognnitive/nn-core resolves to THIS worktree',
    )
    assert.ok(!existsSync(join(neighbour, 'node_modules')), 'no other checkout is touched')
    assert.ok(
      !existsSync(join(repo, 'node_modules', '@cognnitive', 'nn-core')),
      'the primary is not touched',
    )
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('hydrate is idempotent: a second run changes nothing and installs nothing', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeHydratableRepo(base)
  const wt = freshWorktree(repo, 'h2')
  try {
    assert.equal(hydrateIn(wt).code, 0)
    const again = hydrateIn(wt)
    assert.equal(again.code, 0, again.out)
    assert.ok(!again.out.includes('npm ci'), again.out)
    assert.match(again.out, /already hydrated/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('hydrate installs for real when the primary install is incomplete', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  // A primary whose node_modules holds only the scope (measured 2026-12-01): adopting it
  // would give the worktree no dependencies at all.
  const repo = makeHydratableRepo(base, { installed: false })
  const wt = freshWorktree(repo, 'h3')
  try {
    const r = hydrateIn(wt)
    assert.equal(r.code, 0, r.out)
    assert.match(r.out, /npm ci/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('hydrate refuses to run in the primary checkout', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeHydratableRepo(base)
  try {
    const r = hydrateIn(repo)
    assert.equal(r.code, 1)
    assert.match(r.out, /primary checkout/)
    assert.ok(!existsSync(join(repo, 'node_modules', '@cognnitive', 'nn-core')))
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('two fresh worktrees hydrate concurrently without touching each other', async () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeHydratableRepo(base)
  const a = freshWorktree(repo, 'h4a')
  const b = freshWorktree(repo, 'h4b')
  try {
    const launch = (cwd) =>
      new Promise((done) => {
        const child = spawn(process.execPath, [SCRIPT, 'hydrate'], {
          cwd,
          env: mergeEnv({ NN_SESSION_TEST_NPM_STUB: '1' }),
        })
        child.on('close', (code) => done(code))
      })
    const codes = await Promise.all([launch(a), launch(b)])
    assert.deepEqual(codes, [0, 0])
    for (const wt of [a, b]) {
      assert.equal(
        readlinkSync(join(wt, 'node_modules', '@cognnitive', 'nn-core')),
        join(wt, 'iNNfo', 'packages', 'nn-core'),
      )
    }
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('start adopts only a complete primary install', () => {
  const base = mkdtempSync(join(tmpdir(), 'nn-session-'))
  const repo = makeHydratableRepo(base, { installed: false })
  try {
    const s = runAll(['start', '--id', 'h5', '--root', repo], { NN_SESSION_TEST_NPM_STUB: '1' })
    assert.equal(s.code, 0, s.out)
    assert.match(s.out, /npm ci/, 'an incomplete primary install falls back to npm ci')
  } finally {
    run(['stop', '--id', 'h5', '--root', repo, '--force'])
    rmSync(base, { recursive: true, force: true })
  }
})

test('oldGitWarning warns below Git 2.44 only', () => {
  assert.deepEqual(parseGitVersion('git version 2.43.0.windows.1'), { major: 2, minor: 43 })
  assert.equal(parseGitVersion('nonsense'), null)
  assert.match(oldGitWarning('git version 2.43.0.windows.1'), /2\.43.*upgrade Git/)
  assert.match(oldGitWarning('git version 1.9.5'), /1\.9/)
  assert.equal(oldGitWarning('git version 2.44.0'), null)
  assert.equal(oldGitWarning('git version 2.50.1.windows.1'), null)
  assert.equal(oldGitWarning('git version 3.0.0'), null)
  assert.equal(oldGitWarning(''), null, 'an unreadable version is not a warning')
})
