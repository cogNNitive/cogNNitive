#!/usr/bin/env node
'use strict'

/**
 * scripts/lib/stale-must-commit.test.js
 *
 * Behaviour tests for the must-commit staleness gate (`npm run check:regen`, PR lane).
 *
 * The gap this covers: CI materializes the derived artifacts in the PR's own checkout
 * before `verify` runs, so `checkRegen`'s "diff the tree against HEAD" sees the bytes it
 * just wrote and can never report them as drift. For a LANE_OWNED path that is fine — the
 * write-back lane rewrites it on `main` after the merge. For a MUST_COMMIT path it is not:
 * `main` regenerates nothing it thinks is fresh, so a stale `canonical-registry.ts` landed
 * and `main` went red on the merge. The comparison has to be against what the branch
 * COMMITTED, never against what CI just materialized.
 *
 * Every case runs against a throwaway repository in the OS temp dir, never this one's
 * history, and asserts through the public interface (`findStaleMustCommitPaths`).
 */

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')

const {
  findStaleMustCommitPaths,
  formatWriteModeSummary,
  regenerateMustCommit,
} = require('./stale-must-commit.js')
const { makeGitTestRepo, git } = require('./git-test-repo.js')

const REGISTRY = 'iNNfo/packages/nn-core/src/schema/canonical-registry.ts'
const BUNDLE = 'iNNfo/packages/nn-mcp/bin/nn-mcp.bundle.js'
const NEW_BUNDLE = 'iNNfo/packages/nn-mcp/bin/new.bundle.js'

/** Writes `{ relativePath: content }` under `root`, creating parent directories. */
function writeFiles(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel.split('/').join(path.sep))
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content)
  }
}

test('a must-commit path the pass materialized, still stale once committed, is reported', () => {
  const root = makeGitTestRepo({
    prefix: 'stale-must-commit-',
    files: { 'spec_NN.md': 'v1\n', [REGISTRY]: 'registry from v1\n' },
  })
  try {
    // The pass reproduces the registry from the source in the working tree, exactly as CI's
    // `Materialize derived artifacts in workspace` step does, and exactly as `npm run regen`
    // does for an author. Then nothing commits it.
    const res = findStaleMustCommitPaths({
      root,
      runPass: () => {
        writeFiles(root, { [REGISTRY]: 'registry from v2\n' })
        return { status: 0, output: '' }
      },
    })

    assert.equal(res.ok, false, 'a must-commit artifact that moved is drift the branch owns')
    assert.deepEqual(res.paths, [REGISTRY], 'the stale registry is the one named')
    // The pass's own output is still in the tree — that is how `npm run regen` behaves for an
    // author — but nothing may be staged: the comparison happens in a throwaway index.
    assert.equal(
      git(root, 'diff', '--cached', '--name-only'),
      '',
      "the author's staging area is never touched by the gate",
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a must-commit path the branch committed stays green when regeneration reproduces it', () => {
  const root = makeGitTestRepo({
    prefix: 'stale-must-commit-',
    files: { 'spec_NN.md': 'v2\n', [REGISTRY]: 'registry from v2\n' },
  })
  try {
    // A branch that did the right thing: it edited the spec and committed the regenerated
    // registry alongside it. The pass rewrites the same bytes, so nothing is stale.
    writeFiles(root, { 'spec_NN.md': 'v3\n', [REGISTRY]: 'registry from v3\n' })
    git(root, 'add', '-A')
    git(root, 'commit', '-m', 'feat: move a spec and its registry')

    const res = findStaleMustCommitPaths({
      root,
      runPass: () => {
        writeFiles(root, { [REGISTRY]: 'registry from v3\n' })
        return { status: 0, output: '' }
      },
    })

    assert.equal(res.ok, true, 'a committed copy that regenerates byte for byte is fresh')
    assert.deepEqual(res.paths, [], 'nothing is reported')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a skill mirror of nn-core is must-commit, so a branch that leaves it stale is told (#1227)', () => {
  // The mirrors ship inside the skills distribution. Left to the write-back lane, the rebuild
  // lands in a commit the release planner ignores by design, and no skills release carries it.
  const mirrors = [
    'skills/nn-sources/scripts/lib/nn-core.generated.cjs',
    'skills/nn-update/scripts/lib/nn-core.generated.cjs',
    'skills/nn-preflight/scripts/lib/naming-contract.generated.cjs',
  ]
  const root = makeGitTestRepo({
    prefix: 'stale-must-commit-',
    files: Object.fromEntries([['core.ts', 'v1\n'], ...mirrors.map((m) => [m, 'mirror of v1\n'])]),
  })
  try {
    const res = findStaleMustCommitPaths({
      root,
      runPass: () => {
        writeFiles(root, Object.fromEntries(mirrors.map((m) => [m, 'mirror of v2\n'])))
        return { status: 0, output: '' }
      },
    })

    assert.equal(res.ok, false, 'a stale skill mirror is drift the branch owns')
    assert.deepEqual(res.paths, [...mirrors].sort(), 'every stale mirror is named')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a lane-owned artifact is not this gate's business", () => {
  const root = makeGitTestRepo({
    prefix: 'stale-must-commit-',
    files: { 'src.ts': 'v1\n', [BUNDLE]: 'bundle from v1\n' },
  })
  try {
    // The write-back lane rewrites the bundle on `main` after the merge; a PR must NOT commit
    // it. Reporting it here would red every branch that touches an MCP source.
    const res = findStaleMustCommitPaths({
      root,
      runPass: () => {
        writeFiles(root, { [BUNDLE]: 'bundle from v2\n' })
        return { status: 0, output: '' }
      },
    })

    assert.equal(res.ok, true, 'a lane-owned artifact belongs to `main`, not the branch')
    assert.deepEqual(res.paths, [], 'it is never named by this gate')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a must-commit path the branch deleted is not reported as stale', () => {
  const root = makeGitTestRepo({
    prefix: 'stale-must-commit-',
    files: { 'src.ts': 'v1\n', [REGISTRY]: 'registry from v1\n' },
  })
  try {
    fs.rmSync(path.join(root, REGISTRY.split('/').join(path.sep)))
    git(root, 'rm', '--quiet', REGISTRY)

    const res = findStaleMustCommitPaths({
      root,
      runPass: () => ({ status: 0, output: '' }),
    })

    assert.equal(res.ok, true, 'an intentional deletion is its own decision, not drift')
    assert.deepEqual(res.paths, [], 'the removed path is not a stale committed copy')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the gate is green when the pass moves nothing at all', () => {
  const root = makeGitTestRepo({
    prefix: 'stale-must-commit-',
    files: { 'src.ts': 'v1\n', [REGISTRY]: 'registry from v1\n' },
  })
  try {
    let ran = 0
    const res = findStaleMustCommitPaths({
      root,
      runPass: () => {
        ran += 1
        return { status: 0, output: '' }
      },
    })

    assert.equal(ran, 1, 'the pass runs, because the comparison needs its output')
    assert.equal(res.ok, true, 'nothing moved: green')
    assert.deepEqual(res.paths, [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the failure names the path and says the committed copy is stale', () => {
  const root = makeGitTestRepo({
    prefix: 'stale-must-commit-',
    files: { [REGISTRY]: 'registry from v1\n' },
  })
  try {
    const res = findStaleMustCommitPaths({
      root,
      runPass: () => {
        writeFiles(root, { [REGISTRY]: 'registry from v2\n' })
        return { status: 0, output: '' }
      },
    })

    assert.equal(res.ok, false)
    assert.match(res.message, new RegExp(REGISTRY.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.match(
      res.message,
      /committed copy is stale; run --must-commit/,
      'the reader is told exactly what is wrong and what to do',
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a failing pass is reported, never treated as "nothing stale"', () => {
  const root = makeGitTestRepo({ prefix: 'stale-must-commit-', files: { 'src.ts': 'v1\n' } })
  try {
    const res = findStaleMustCommitPaths({
      root,
      runPass: () => ({ status: 1, output: 'boom: generator failed' }),
    })

    assert.equal(res.ok, false, 'no pass means no evidence, which is never green')
    assert.match(res.message, /boom: generator failed/, 'the pass output survives')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('--must-commit keeps only regenerated must-commit outputs in the worktree', () => {
  const root = makeGitTestRepo({
    prefix: 'stale-must-commit-only-',
    files: { [REGISTRY]: 'registry from v1\n', [BUNDLE]: 'bundle from v1\n' },
  })
  try {
    writeFiles(root, { [BUNDLE]: 'bundle with a local edit\n' })
    const res = regenerateMustCommit({
      root,
      outputPaths: [REGISTRY, BUNDLE, NEW_BUNDLE],
      runPass: () => {
        writeFiles(root, {
          [REGISTRY]: 'registry from v2\n',
          [BUNDLE]: 'bundle from v2\n',
          [NEW_BUNDLE]: 'new bundle\n',
        })
        return { status: 0, output: '' }
      },
    })

    assert.equal(res.ok, true, 'generating stale artifacts is a successful command')
    assert.deepEqual(res.paths, [REGISTRY], 'only stale must-commit outputs are retained')
    assert.equal(fs.readFileSync(path.join(root, BUNDLE), 'utf8'), 'bundle with a local edit\n')
    assert.equal(fs.readFileSync(path.join(root, REGISTRY), 'utf8'), 'registry from v2\n')
    assert.equal(
      fs.existsSync(path.join(root, NEW_BUNDLE)),
      false,
      'new lane-owned outputs are removed',
    )
    assert.match(res.message, new RegExp(REGISTRY.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('--must-commit restores generated outputs when its regeneration pass fails', () => {
  const root = makeGitTestRepo({
    prefix: 'stale-must-commit-failure-',
    files: { [REGISTRY]: 'registry from v1\n', [BUNDLE]: 'bundle from v1\n' },
  })
  try {
    const res = regenerateMustCommit({
      root,
      outputPaths: [REGISTRY, BUNDLE, NEW_BUNDLE],
      runPass: () => {
        writeFiles(root, {
          [REGISTRY]: 'partial registry\n',
          [BUNDLE]: 'partial bundle\n',
          [NEW_BUNDLE]: 'partial new bundle\n',
        })
        return { status: 1, output: 'generator failed' }
      },
    })

    assert.equal(res.ok, false)
    assert.match(res.message, /generator failed/)
    assert.equal(fs.readFileSync(path.join(root, BUNDLE), 'utf8'), 'bundle from v1\n')
    assert.equal(fs.readFileSync(path.join(root, REGISTRY), 'utf8'), 'registry from v1\n')
    assert.equal(fs.existsSync(path.join(root, NEW_BUNDLE)), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a missing git work tree fails closed', () => {
  const fsTmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'stale-must-commit-nogit-'))
  try {
    const res = findStaleMustCommitPaths({ root: fsTmp, runPass: null })
    assert.equal(res.ok, false, 'no git means no comparison')
    assert.match(String(res.message), /git/i, 'the error names the failing tool')
  } finally {
    fs.rmSync(fsTmp, { recursive: true, force: true })
  }
})

test('formatWriteModeSummary surfaces stale must-commit paths instead of a bare fresh verdict', () => {
  const stale = {
    ok: false,
    paths: [REGISTRY],
    message: `regen: 1 must-commit artifact(s) would change\n  - ${REGISTRY}: committed copy is stale; run --must-commit`,
  }
  const out = formatWriteModeSummary({
    passOutput: 'regen: all derived artifacts fresh (pass 1).',
    stale,
  })
  assert.match(out, /all derived artifacts fresh \(pass 1\)/)
  assert.match(out, /committed copy is stale; run --must-commit/)
  assert.match(out, new RegExp(REGISTRY.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
})

test('formatWriteModeSummary keeps the short review prompt when no must-commit artifact is stale', () => {
  const out = formatWriteModeSummary({
    passOutput: 'regen: all derived artifacts fresh (pass 1).',
    stale: {
      ok: true,
      paths: [],
      message: 'regen: every committed must-commit artifact reproduces',
    },
  })
  assert.equal(out, 'regen: all derived artifacts fresh (pass 1). Review with: git status --short')
})
