#!/usr/bin/env node

/**
 * scripts/check/guard-primary-checkout.test.mjs
 *
 * The guard decides "primary vs worktree" from one fact: `.git` is a directory in
 * the primary checkout and a file in a linked worktree. Fixtures live in the OS
 * temp dir, so the suite never touches this repository's own git state.
 */

import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { findGitDir, guard, isPrimaryCheckout } from './guard-primary-checkout.mjs'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const GUARD = path.join(SCRIPT_DIR, 'guard-primary-checkout.mjs')

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'guard-primary-test-'))
}

/** A directory shaped like a primary checkout: `.git` is a directory. */
function primaryCheckout() {
  const root = tempRoot()
  fs.mkdirSync(path.join(root, '.git'), { recursive: true })
  return root
}

/** A directory shaped like a linked worktree: `.git` is a file. */
function linkedWorktree() {
  const root = tempRoot()
  fs.writeFileSync(path.join(root, '.git'), 'gitdir: /elsewhere/.git/worktrees/x\n')
  return root
}

/** A stderr double: records what the guard wrote, and reports success like a stream. */
function captureStderr(writes) {
  return {
    write: (chunk) => {
      writes.push(chunk)
      return true
    },
  }
}

test('findGitDir walks up from a nested path', () => {
  const root = primaryCheckout()
  const nested = path.join(root, 'scripts', 'lib')
  fs.mkdirSync(nested, { recursive: true })
  assert.strictEqual(findGitDir(nested), path.join(root, '.git'))
})

test('findGitDir returns null outside a repository', () => {
  assert.strictEqual(findGitDir(tempRoot()), null)
})

test('a .git directory is the primary checkout', () => {
  assert.strictEqual(isPrimaryCheckout(primaryCheckout()), true)
})

test('a .git file is a linked worktree', () => {
  assert.strictEqual(isPrimaryCheckout(linkedWorktree()), false)
})

test('a path outside any repository is not the primary checkout', () => {
  assert.strictEqual(isPrimaryCheckout(tempRoot()), false)
})

test('guard blocks the primary checkout and names the refused action', () => {
  const writes = []
  // Explicit env: the suite must not depend on whether the runner exports GITHUB_ACTIONS.
  const code = guard('commit', { cwd: primaryCheckout(), stderr: captureStderr(writes), env: {} })

  assert.strictEqual(code, 1)
  assert.match(writes.join(''), /BLOCKED: commit in the primary checkout/)
  assert.match(writes.join(''), /nn-session\.mjs start/)
})

test('guard allows a linked worktree silently', () => {
  const writes = []
  const code = guard('commit', { cwd: linkedWorktree(), stderr: captureStderr(writes), env: {} })

  assert.strictEqual(code, 0)
  assert.deepStrictEqual(writes, [])
})

test('guard steps aside in GitHub Actions, where the only checkout is the primary', () => {
  // The write-back lane commits regenerated artifacts on `main`; before this, its first real
  // merge ran, regenerated, and then had the commit refused by this very guard.
  const writes = []
  const code = guard('commit', {
    cwd: primaryCheckout(),
    stderr: captureStderr(writes),
    env: { GITHUB_ACTIONS: 'true' },
  })

  assert.strictEqual(code, 0)
  assert.deepStrictEqual(writes, [])
})

test('the escape hatch is GitHub-specific: a bare CI variable keeps the guard', () => {
  const code = guard('commit', {
    cwd: primaryCheckout(),
    stderr: captureStderr([]),
    env: { CI: 'true' },
  })

  assert.strictEqual(code, 1)
})

test('the CLI exits 1 in a primary checkout and 0 in a worktree', () => {
  // A local run, so the CI escape hatch is explicitly cleared: the runner exports
  // GITHUB_ACTIONS, and inheriting it here is what made this suite fail in CI while it
  // passed on a developer machine.
  const local = { ...process.env }
  delete local.GITHUB_ACTIONS

  const blocked = spawnSync(process.execPath, [GUARD, 'rebase'], {
    cwd: primaryCheckout(),
    encoding: 'utf8',
    env: local,
  })
  assert.strictEqual(blocked.status, 1)
  assert.match(blocked.stderr, /BLOCKED: rebase/)

  const allowed = spawnSync(process.execPath, [GUARD, 'rebase'], {
    cwd: linkedWorktree(),
    encoding: 'utf8',
    env: local,
  })
  assert.strictEqual(allowed.status, 0)
})

test('the CLI steps aside with GITHUB_ACTIONS, through the real process', () => {
  const ci = spawnSync(process.execPath, [GUARD, 'commit'], {
    cwd: primaryCheckout(),
    encoding: 'utf8',
    env: { ...process.env, GITHUB_ACTIONS: 'true' },
  })
  assert.strictEqual(ci.status, 0)
  assert.doesNotMatch(ci.stderr, /BLOCKED/)
})

// A git hook only covers git operations. Running a dev command that mutates the tree in
// the primary had no enforcement under OpenCode at all, and on 2026-11-29 that emptied
// `iNNfo/packages/nn-core` and `iNNfo/packages/nn-mcp` while three sessions were live.
// These two runners now ask the same guard before doing any work.
function localEnv() {
  const env = { ...process.env }
  delete env.GITHUB_ACTIONS
  return env
}

test('verify.js refuses to run in the primary checkout', () => {
  const result = spawnSync(process.execPath, [path.join(SCRIPT_DIR, '..', 'verify.js')], {
    cwd: primaryCheckout(),
    encoding: 'utf8',
    env: localEnv(),
  })

  assert.strictEqual(result.status, 1)
  assert.match(result.stderr, /BLOCKED: verify in the primary checkout/)
})

test('regen.js refuses to run in the primary checkout', () => {
  const result = spawnSync(process.execPath, [path.join(SCRIPT_DIR, '..', 'regen.js')], {
    cwd: primaryCheckout(),
    encoding: 'utf8',
    env: localEnv(),
  })

  assert.strictEqual(result.status, 1)
  assert.match(result.stderr, /BLOCKED: regen in the primary checkout/)
})
