/**
 * Which delivered files the lineage projection reads at all.
 *
 * An artifact is inventoried (and therefore checked for a `produce_artifact` record) only
 * when its extension is one the snapshot keeps. The render can deliver `txt` and `docx`, so
 * a format missing from that list is a file nobody records and nobody reports: the published
 * deliverables cover the same set as `project.ts` `ARTIFACT_EXTENSIONS`.
 */
import { describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readLineageSnapshot } from '../src/lineage/fs-snapshot.js'
import { projectLineage } from '../src/lineage/project.js'

/** A knowledge model, so its sibling write-once files are a deliverable family. */
const MODEL = `---
level: 3
parent_spec:
  name: "Fixture_V_1-0-0"
  url: "specs/bluepriNNts/fixture/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Concentrate"
---

# NN index

* [[Concentrate]]

# NN Concentrate

## NN Concentrate: batch-01
note:: first run
`

async function unrecorded(): Promise<string[]> {
  const root = await mkdtemp(join(tmpdir(), 'nn-lineage-formats-'))
  try {
    await writeFile(join(root, 'concentrate_NN.md'), MODEL, 'utf-8')
    // The same deliverable in each format the render produces: one family, no record.
    for (const ext of ['md', 'txt', 'docx']) {
      await writeFile(join(root, `concentrate_V_1-0-0.${ext}`), 'delivered\n', 'utf-8')
    }
    const view = projectLineage(readLineageSnapshot(root))
    return view.diagnostics.filter((d) => d.code === 'ARTIFACT_WITHOUT_RECORD').map((d) => d.path)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

describe('every format the render can deliver is an artifact the lineage reads', () => {
  it('an unrecorded family of md, txt and docx files raises ARTIFACT_WITHOUT_RECORD for each', async () => {
    expect(await unrecorded()).toEqual([
      'concentrate_V_1-0-0.docx',
      'concentrate_V_1-0-0.md',
      'concentrate_V_1-0-0.txt',
    ])
  })
})
