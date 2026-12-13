/**
 * The Artifacts view the console and `read_lineage` render is derived, never curated.
 *
 * One artifact, one entry, whatever produced it: an applied `produce_artifact` change (with
 * its changeset's `run:: <run-id>@<step-slug>` and `evidence::`) or the `Run Artifact` row a
 * procedure run writes. The entry names its producer, the digest the record pinned, and
 * whether the bytes on disk still hash to it. A manual `artifacts_NN.md` catalog is no part
 * of this: it is a model, and models are not artifacts.
 */
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readLineageSnapshot } from '../src/lineage/fs-snapshot.js'
import { projectLineage } from '../src/lineage/project.js'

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

function changeset(options: {
  run?: string
  status: string
  evidence?: string
  artifact_sha256?: string
  target: string
}): string {
  const run = options.run ? `run: "${options.run}"\n` : ''
  const evidence = options.evidence ? `evidence:: ${options.evidence}\n` : ''
  const sha = options.artifact_sha256 ? `artifact_sha256:: ${options.artifact_sha256}\n` : ''
  return `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://example.test/changes/spec_NN.md"
blueprint_version: "V_0-6-0"
status: ${options.status}
${run}title: "Produced"
${'applied_at: "2026-10-10T12:00:00.000Z"'}
---

# NN Change

## NN Change: c-01
op:: produce_artifact
target:: ${options.target}
${evidence}${sha}`
}

/** A run model with one `Run Artifact` row, shaped like `executions/{id}/{id}_executions_NN.md`. */
function runModel(options: {
  id: string
  slug: string
  kind: string
  value: string
  rev?: string
  status: string
  step?: string
}): string {
  const rev = options.rev ? `rev:: ${options.rev}\n` : ''
  const step = options.step ? `step:: ${options.step}\n` : ''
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
slug:: ${options.id}
procedure:: kNNowledge/goal_NN.md
def_rev:: V_0-1-0
params:: "{}"
seq:: 3
state:: open

# NN Run Artifact

## NN Run Artifact: ${options.slug}
slug:: ${options.slug}
kind:: ${options.kind}
value:: ${options.value}
${rev}${step}status:: ${options.status}
`
}

const SHA_OF_DELIVERED = 'f'.repeat(64)

async function workspace(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'nn-lineage-artifacts-view-'))
  for (const [path, content] of Object.entries(files)) {
    const full = join(root, ...path.split('/'))
    await mkdir(join(full, '..'), { recursive: true })
    await writeFile(full, content, 'utf-8')
  }
  return root
}

describe('the derived Artifacts view', () => {
  it('names the producing run and step of an applied produce_artifact, with its evidence', async () => {
    const root = await workspace({
      'kNNowledge/goal_NN.md': MODEL,
      'sources/import/a.md': '# A\n',
      'artifacts/delivered_V_1-0-0.md': '# Delivered\n',
      'changes/run_20261010T120000Z_changes_NN.md': changeset({
        run: 'run-1@render',
        status: 'applied',
        evidence: 'sources/import/a.md',
        target: 'artifacts/delivered_V_1-0-0.md',
      }),
    })
    try {
      const view = projectLineage(readLineageSnapshot(root))
      const entry = view.artifacts.find((a) => a.artifact_ref === 'artifacts/delivered_V_1-0-0.md')
      expect(entry).toBeDefined()
      expect(entry!.produced_by).toEqual({ run: 'run-1', step: 'render' })
      expect(entry!.origin).toBe('change')
      expect(entry!.evidence).toEqual(['sources/import/a.md'])
      expect(entry!.recorded_hash).toBeUndefined()
      expect(entry!.current_hash).toMatch(/^[0-9a-f]{64}$/)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('reports a recorded digest that no longer matches the file on disk as stale', async () => {
    const root = await workspace({
      'kNNowledge/goal_NN.md': MODEL,
      'artifacts/delivered_V_1-0-0.md': '# Delivered\n',
      'changes/run_20261010T120000Z_changes_NN.md': changeset({
        status: 'applied',
        artifact_sha256: SHA_OF_DELIVERED,
        target: 'artifacts/delivered_V_1-0-0.md',
      }),
    })
    try {
      const view = projectLineage(readLineageSnapshot(root))
      const entry = view.artifacts.find((a) => a.artifact_ref === 'artifacts/delivered_V_1-0-0.md')
      expect(entry!.recorded_hash).toBe(SHA_OF_DELIVERED)
      expect(entry!.stale).toBe(true)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('is not stale while the bytes still hash to the recorded digest', async () => {
    const delivered = '# Delivered\n'
    const digest = createHash('sha256').update(delivered).digest('hex')
    const root = await workspace({
      'kNNowledge/goal_NN.md': MODEL,
      'artifacts/delivered_V_1-0-0.md': delivered,
      'changes/run_20261010T120000Z_changes_NN.md': changeset({
        status: 'applied',
        artifact_sha256: digest,
        target: 'artifacts/delivered_V_1-0-0.md',
      }),
    })
    try {
      const view = projectLineage(readLineageSnapshot(root))
      const entry = view.artifacts.find((a) => a.artifact_ref === 'artifacts/delivered_V_1-0-0.md')
      expect(entry!.recorded_hash).toBe(digest)
      expect(entry!.current_hash).toBe(digest)
      expect(entry!.stale).toBe(false)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('carries a validated Run Artifact row as its producer, with the run path it lives in', async () => {
    const root = await workspace({
      'kNNowledge/goal_NN.md': MODEL,
      'executions/run-2/run-2_executions_NN.md': runModel({
        id: 'run-2',
        slug: 'draft-doc',
        kind: 'file',
        value: 'executions/run-2/outputs/draft-doc/draft.md',
        rev: SHA_OF_DELIVERED,
        status: 'validated',
        step: 'draft',
      }),
      'executions/run-2/outputs/draft-doc/draft.md': '# Draft\n',
    })
    try {
      const view = projectLineage(readLineageSnapshot(root))
      const entry = view.artifacts.find(
        (a) => a.artifact_ref === 'executions/run-2/outputs/draft-doc/draft.md',
      )
      expect(entry).toBeDefined()
      expect(entry!.origin).toBe('run')
      expect(entry!.produced_by).toEqual({ run: 'run-2', step: 'draft' })
      expect(entry!.status).toBe('validated')
      expect(entry!.recorded_hash).toBe(SHA_OF_DELIVERED)
      expect(entry!.stale).toBe(true)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('lists an expected Run Artifact row before its file exists, so the view is not empty', async () => {
    const root = await workspace({
      'kNNowledge/goal_NN.md': MODEL,
      'executions/run-3/run-3_executions_NN.md': runModel({
        id: 'run-3',
        slug: 'published-file',
        kind: 'file',
        value: 'entregables/acme/published_V_1-0-0.md',
        status: 'expected',
        step: 'publish',
      }),
    })
    try {
      const view = projectLineage(readLineageSnapshot(root))
      const entry = view.artifacts.find(
        (a) => a.artifact_ref === 'entregables/acme/published_V_1-0-0.md',
      )
      expect(entry).toBeDefined()
      expect(entry!.origin).toBe('run')
      expect(entry!.status).toBe('expected')
      expect(entry!.current_hash).toBeUndefined()
      expect(entry!.stale).toBe(false)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('rejects a Run Artifact row the run never recorded a file for', async () => {
    const root = await workspace({
      'kNNowledge/goal_NN.md': MODEL,
      'executions/run-4/run-4_executions_NN.md': runModel({
        id: 'run-4',
        slug: 'draft-doc',
        kind: 'file',
        value: 'executions/run-4/outputs/draft-doc/draft.md',
        status: 'rejected',
        step: 'draft',
      }),
      'executions/run-4/outputs/draft-doc/draft.md': '# Draft\n',
    })
    try {
      const view = projectLineage(readLineageSnapshot(root))
      const entry = view.artifacts.find(
        (a) => a.artifact_ref === 'executions/run-4/outputs/draft-doc/draft.md',
      )
      expect(entry!.status).toBe('rejected')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('merges the produce_artifact record and the Run Artifact row of one file into one entry', async () => {
    const root = await workspace({
      'kNNowledge/goal_NN.md': MODEL,
      'artifacts/delivered_V_1-0-0.md': '# Delivered\n',
      'executions/run-5/run-5_executions_NN.md': runModel({
        id: 'run-5',
        slug: 'delivered',
        kind: 'file',
        value: 'artifacts/delivered_V_1-0-0.md',
        status: 'validated',
        step: 'publish',
      }),
      'changes/run_20261010T120000Z_changes_NN.md': changeset({
        run: 'run-5@publish',
        status: 'applied',
        target: 'artifacts/delivered_V_1-0-0.md',
      }),
    })
    try {
      const view = projectLineage(readLineageSnapshot(root))
      const entries = view.artifacts.filter(
        (a) => a.artifact_ref === 'artifacts/delivered_V_1-0-0.md',
      )
      expect(entries).toHaveLength(1)
      // The run row owns the lifecycle; the media type comes from the file.
      expect(entries[0].origin).toBe('run')
      expect(entries[0].status).toBe('validated')
      expect(entries[0].produced_by).toEqual({ run: 'run-5', step: 'publish' })
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('never lists the artifacts catalog model as an artifact of its own view', async () => {
    const catalog = `---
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
`
    const root = await workspace({
      'kNNowledge/goal_NN.md': MODEL,
      'artifacts/artifacts_NN.md': catalog,
      'artifacts/weekly_V_1-0-0.md': '# Weekly\n',
    })
    try {
      const view = projectLineage(readLineageSnapshot(root))
      // The retired catalog is a model, never an entry of the view it used to curate.
      expect(view.artifacts.some((a) => a.artifact_ref === 'artifacts/artifacts_NN.md')).toBe(false)
      // The deliverable it used to point at is inventoried on the file's own evidence.
      const weekly = view.artifacts.find((a) => a.artifact_ref === 'artifacts/weekly_V_1-0-0.md')
      expect(weekly).toBeDefined()
      expect(weekly!.origin).toBe('unrecorded')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('leaves a delivered file a run neither recorded with no producer', async () => {
    const root = await workspace({
      'kNNowledge/goal_NN.md': MODEL,
      'artifacts/delivered_V_1-0-0.md': '# Delivered\n',
    })
    try {
      const view = projectLineage(readLineageSnapshot(root))
      const entry = view.artifacts.find((a) => a.artifact_ref === 'artifacts/delivered_V_1-0-0.md')
      expect(entry!.origin).toBe('unrecorded')
      expect(entry!.produced_by).toBeUndefined()
      expect(entry!.current_hash).toMatch(/^[0-9a-f]{64}$/)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
