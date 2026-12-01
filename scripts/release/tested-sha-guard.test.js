'use strict'

/**
 * scripts/release/tested-sha-guard.test.js
 *
 * `auto-tag` and `publish-web` used to fetch `origin/main` at run time and act on whatever tip
 * they found. Runs of `main` overlap (one concurrency group per run), so a slow run could tag or
 * publish a commit its own gate never tested. The guard binds both jobs to `github.sha`: act on
 * it when it is still the tip, skip when `main` has moved past it (the newer run acts instead).
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const { decideTarget } = require('./tested-sha-guard.js')

const GUARD = path.join(__dirname, 'tested-sha-guard.js')
const A = 'a'.repeat(40)
const B = 'b'.repeat(40)

test('decideTarget acts on the tested commit while it is still the tip of main', () => {
  assert.deepEqual(decideTarget({ testedSha: A, mainTip: A }).act, true)
})

test('decideTarget skips when main moved past the tested commit', () => {
  const decision = decideTarget({ testedSha: A, mainTip: B })
  assert.equal(decision.act, false)
  assert.match(decision.reason, /moved/)
  assert.match(decision.reason, new RegExp(A.slice(0, 12)))
  assert.match(decision.reason, new RegExp(B.slice(0, 12)))
})

test('decideTarget refuses to act when either SHA is unknown', () => {
  assert.throws(() => decideTarget({ testedSha: '', mainTip: A }), /tested SHA/)
  assert.throws(() => decideTarget({ testedSha: A, mainTip: '' }), /tip of main/)
})

/** @param {string} cwd @param {string[]} args */
const git = (cwd, args) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@t',
    },
  }).trim()

/**
 * Runs the guard CLI in a clone whose `origin` is a local bare repository.
 * @param {(ctx: { bare: string, work: string, tested: string }) => void} [moveMain]
 */
function runGuard(moveMain) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tested-sha-guard-'))
  try {
    const bare = path.join(root, 'origin.git')
    const work = path.join(root, 'work')
    git(root, ['init', '--bare', '-b', 'main', bare])
    git(root, ['clone', '-q', bare, work])
    git(work, ['commit', '-q', '--allow-empty', '-m', 'feat: tested'])
    git(work, ['push', '-q', 'origin', 'HEAD:main'])
    const tested = git(work, ['rev-parse', 'HEAD'])
    if (moveMain) moveMain({ bare, work, tested })
    const output = path.join(root, 'github-output')
    fs.writeFileSync(output, '')
    const stdout = execFileSync(process.execPath, [GUARD], {
      cwd: work,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_SHA: tested, GITHUB_OUTPUT: output },
    })
    return { stdout, outputs: fs.readFileSync(output, 'utf8') }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

test('the CLI reports act=true when the tested commit is still the tip of origin/main', () => {
  const { outputs } = runGuard()
  assert.match(outputs, /^act=true$/m)
})

test('the CLI reports act=false when another merge landed on origin/main meanwhile', () => {
  const { outputs, stdout } = runGuard(({ work, tested }) => {
    git(work, ['commit', '-q', '--allow-empty', '-m', 'fix: newer merge'])
    git(work, ['push', '-q', 'origin', 'HEAD:main'])
    git(work, ['checkout', '-q', '--detach', tested])
  })
  assert.match(outputs, /^act=false$/m)
  assert.match(stdout, /moved/)
})
