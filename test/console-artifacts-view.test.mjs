/* The console's Artifacts surface is derived (issue #1534): every produced file carries the
   run and step that produced it, the digest its record pinned, and whether the bytes on disk
   still match. No `artifacts_NN.md` catalog is read, required or generated. */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const require = createRequire(import.meta.url)
const core = require(
  join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console', 'console-payload.generated.cjs'),
)

const MODEL = `---
level: 3
parent_spec:
  name: "TestLab_V_0-1-0"
  url: "specs/TestLab_NN.md"
knowledge_version: "V_0-1-0"
title: "Goal Model"
---

# NN Concept 1

## NN Concept 1: Goal 1
slug:: goal-1
owner:: Bea
`

function runModel(options) {
  return `---
level: 3
parent_spec:
  name: "executions"
  url: "specs/bluepriNNts/executions/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "${options.id}"
---

# NN index

* [[Procedure Execution]]
  * [[Run Artifact]]

# NN Procedure Execution

## NN Procedure Execution: ${options.id}
procedure:: kNNowledge/goal_NN.md
def_rev:: V_0-1-0
params:: "{}"
seq:: 2
state:: open

# NN Run Artifact

## NN Run Artifact: ${options.slug}
slug:: ${options.slug}
kind:: file
value:: ${options.value}
rev:: ${options.rev}
step:: ${options.step}
status:: ${options.status}
`
}

function write(root, path, content) {
  const full = join(root, ...path.split('/'))
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, content, 'utf-8')
}

describe('the console Artifacts view is derived', () => {
  it('names the producer, the digests and the staleness of every produced file', () => {
    const root = mkdtempSync(join(repoRoot, 'temp-artifacts-view-'))
    try {
      const digest = createHash('sha256').update('# Draft\n').digest('hex')
      write(root, 'kNNowledge/goal_NN.md', MODEL)
      write(root, 'executions/run-1/outputs/draft-doc/draft.md', '# Draft\n')
      write(
        root,
        'executions/run-1/run-1_executions_NN.md',
        runModel({
          id: 'run-1',
          slug: 'draft-doc',
          value: 'executions/run-1/outputs/draft-doc/draft.md',
          rev: digest,
          step: 'draft',
          status: 'validated',
        }),
      )

      const view = core.buildArtifactView(root, [
        { path: 'executions/run-1/outputs/draft-doc/draft.md', size: 8 },
      ])
      const entry = view.find(
        (a) => a.artifact_ref === 'executions/run-1/outputs/draft-doc/draft.md',
      )
      assert.ok(entry, 'the run output is an artifact')
      assert.equal(entry.origin, 'run')
      assert.equal(entry.status, 'validated')
      assert.deepEqual(entry.produced_by, { run: 'run-1', step: 'draft' })
      assert.equal(entry.recorded_hash, digest)
      assert.equal(entry.current_hash, digest)
      assert.equal(entry.stale, false, 'the bytes still hash to the recorded digest')
      assert.equal(entry.size, 8, 'the size the console already measured travels with it')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('keeps the retired artifacts catalog model out of the view it used to curate', () => {
    const root = mkdtempSync(join(repoRoot, 'temp-artifacts-catalog-'))
    try {
      write(root, 'kNNowledge/goal_NN.md', MODEL)
      write(
        root,
        'artifacts/artifacts_NN.md',
        `---
level: 3
parent_spec:
  name: "artifacts"
  url: "specs/bluepriNNts/artifacts/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Artifacts Catalog"
---

# NN index

* [[Artifact]]

# NN Artifact

## NN Artifact: Weekly Report
format:: markdown
file_path:: artifacts/weekly_V_1-0-0.md
status:: published
`,
      )
      write(root, 'artifacts/weekly_V_1-0-0.md', '# Weekly\n')

      const view = core.buildArtifactView(root, [])
      assert.equal(
        view.some((a) => a.artifact_ref === 'artifacts/artifacts_NN.md'),
        false,
        'the catalog is a model, never an artifact',
      )
      const weekly = view.find((a) => a.artifact_ref === 'artifacts/weekly_V_1-0-0.md')
      assert.ok(weekly, 'the deliverable is inventoried on its own evidence')
      assert.equal(weekly.origin, 'unrecorded')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('reads a folder without writing one', () => {
    const root = mkdtempSync(join(repoRoot, 'temp-artifacts-readonly-'))
    try {
      write(root, 'kNNowledge/goal_NN.md', MODEL)
      write(root, 'artifacts/delivered_V_1-0-0.md', '# Delivered\n')
      const before = existsSync(join(root, 'artifacts', 'artifacts_NN.md'))
      core.buildArtifactView(root, [])
      assert.equal(
        existsSync(join(root, 'artifacts', 'artifacts_NN.md')),
        before,
        'no catalog is created',
      )
      assert.equal(before, false)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
