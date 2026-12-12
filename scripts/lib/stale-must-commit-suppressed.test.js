'use strict'

/**
 * The must-commit staleness gate must not report an artifact it never ran.
 *
 * A generator whose build crashed leaves the committed copy in place: the file "differs from
 * its source" only because nothing regenerated it. `regenerateMustCommit` has always
 * refused a failed pass (`runPass.status !== 0`); `findStaleMustCommitPaths` — the gate
 * `--stale-must-commit`, write mode and CI all run — compared bytes without it, so a broken
 * build was reported as someone's stale artifact.
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const { findStaleMustCommitPaths, regenerativePaths } = require('./stale-must-commit.js')

function scratchRepo(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'stale-must-commit-suppressed-'))
  const git = (args) =>
    require('node:child_process').execFileSync('git', args, { cwd: root, stdio: 'pipe' })
  git(['init', '-q'])
  git(['config', 'user.email', 'test@example.com'])
  git(['config', 'user.name', 'Test'])
  for (const [relative, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true })
    fs.writeFileSync(path.join(root, relative), content)
  }
  git(['add', '-A'])
  git(['commit', '-q', '-m', 'fixture'])
  return { root, git }
}

const GENERATED = 'artifacts/generated.txt'
const lanes = (p) => (p.endsWith('generated.txt') ? ['must-commit'] : [])

test('a pass that fails reports no stale must-commit path', (t) => {
  const files = { [GENERATED]: 'committed\n' }
  const { root } = scratchRepo(files)
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))

  // The build crashed, so the file on disk is the committed copy; it is not "stale".
  const result = findStaleMustCommitPaths({
    root,
    lanes,
    runPass: () => ({ status: 1, output: 'the generator crashed' }),
    regenerativePaths: () => [GENERATED],
  })

  assert.equal(result.ok, false)
  assert.deepEqual(result.paths, [])
  assert.match(result.message, /the generator crashed/)
})

test('an empty regenerative set is refused instead of passing', (t) => {
  const { root } = scratchRepo({ [GENERATED]: 'committed\n' })
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))

  assert.throws(
    () =>
      findStaleMustCommitPaths({
        root,
        lanes: () => [],
        runPass: null,
        regenerativePaths: () => [GENERATED],
      }),
    /regenerative set is empty/,
  )
})

test('the regenerative set is what the generator declared', () => {
  const declared = regenerativePaths()
  assert.ok(declared.length > 0)
  assert.ok(declared.includes('iNNfo/packages/nn-core/src/schema/canonical-registry.ts'))
})
