'use strict'

/**
 * The gate's second half (regenerateMustCommit) must name what a failed pass left behind.
 *
 * A must-commit artifact is named from the set the generator could have moved, not from the
 * bytes a crashed pass never touched. When the pass fails, the gate reports the failure and
 * no path; when it succeeds, the paths it rewrote are exactly the stale ones.
 */

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const { regenerateMustCommit } = require('./stale-must-commit.js')

const GENERATED = 'artifacts/generated.txt'
const lanes = (p) => (p === GENERATED ? ['must-commit'] : [])

function scratch() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'regenerate-must-commit-'))
  fs.mkdirSync(path.dirname(path.join(root, GENERATED)), { recursive: true })
  fs.writeFileSync(path.join(root, GENERATED), 'committed\n')
  return root
}

test('a failed pass returns the failure and names no artifact', (t) => {
  const root = scratch()
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))

  const result = regenerateMustCommit({
    root,
    runPass: () => ({ status: 1, output: 'the generator crashed' }),
    outputPaths: [GENERATED],
    lanes,
  })

  assert.equal(result.ok, false)
  assert.deepEqual(result.paths, [])
  assert.match(result.message, /the generator crashed/)
  // The transactional restore keeps the tree as it was.
  assert.equal(fs.readFileSync(path.join(root, GENERATED), 'utf8'), 'committed\n')
})
