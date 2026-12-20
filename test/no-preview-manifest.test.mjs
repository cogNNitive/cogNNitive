import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// The preview manifest (`manifest-next.md`) is not published any more (#1705): the only
// manifest an agent is pointed at is the stable one, assembled by the release workflow.
// Neither the file, its staged copy under docs/update/, a link to it, nor a script that
// renders or copies it may come back. The permanent record (openspec/, odd/) keeps its bytes.

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const SELF = 'test/no-preview-manifest.test.mjs'
const NAME = 'manifest-next'
const HISTORY = ['openspec/', 'odd/']

const git = (args) =>
  execFileSync('git', args, { cwd: repoRoot, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 })

const isHistory = (rel) => rel === SELF || HISTORY.some((prefix) => rel.startsWith(prefix))

describe('no preview manifest is published', () => {
  it('tracks no file named manifest-next', () => {
    const tracked = git(['ls-files', '-z']).split('\0').filter(Boolean)
    const found = tracked.filter((rel) => rel.includes(NAME) && !isHistory(rel))
    assert.deepEqual(found, [], 'a preview manifest file is tracked again')
  })

  it('names manifest-next in no tracked text file outside the permanent record', () => {
    let hits = []
    try {
      hits = git(['grep', '-I', '-l', '-F', NAME, '--', '.']).split('\n').filter(Boolean)
    } catch (error) {
      // `git grep` exits 1 when nothing matches, which is the passing case.
      if (error.status !== 1) throw error
    }
    assert.deepEqual(
      hits.filter((rel) => !isHistory(rel)),
      [],
      'a link, a copy pass or a generator still names the preview manifest',
    )
  })

  it('still points the use page at the stable manifest', () => {
    const page = readFileSync(resolve(repoRoot, 'docs/use/index.html'), 'utf-8')
    assert.match(page, /docs\/use\/manifest\.md/)
  })
})
