import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readSpecOf } from '../src/tools/render-template.js'

/**
 * `render_template` types an instance's fields from the bluepriNNt its model pins. The domain
 * index reports a model's path as an absolute one, and a `parent_spec.url` is domaiNN-relative:
 * reading the spec with either wrong leaves every field a plain string, so no reference field
 * ever resolves and the render still succeeds, silently.
 */
const SPEC = '---\nblueprint_version: "0.1.0"\n---\n\n# NN Concept: Marker\n'

const model = (url: string) => `---
level: 3
parent_spec:
  name: "shelf_V_0-1-0"
  url: "${url}"
knowledge_version: "V_1-0-0"
title: "Row"
---

# NN Row
`

describe('readSpecOf', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-spec-of-'))
    await mkdir(join(root, 'specs', 'bluepriNNts', 'shelf'), { recursive: true })
    await mkdir(join(root, 'kNNowledge'), { recursive: true })
    await writeFile(join(root, 'specs', 'bluepriNNts', 'shelf', 'spec_NN.md'), SPEC)
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('reads the spec of a model named by its absolute path', async () => {
    const url = 'specs/bluepriNNts/shelf/spec_NN.md'
    await writeFile(join(root, 'row_NN.md'), model(url))
    expect(await readSpecOf(root, join(root, 'row_NN.md'))).toBe(SPEC)
  })

  it('reads the spec of a model named by a domaiNN-relative path', async () => {
    await writeFile(
      join(root, 'kNNowledge', 'row_NN.md'),
      model('./specs/bluepriNNts/shelf/spec_NN.md'),
    )
    expect(await readSpecOf(root, 'kNNowledge/row_NN.md')).toBe(SPEC)
  })

  it('resolves a relative url against the domaiNN, not the folder of the model', async () => {
    const url = 'specs/bluepriNNts/shelf/spec_NN.md'
    await writeFile(join(root, 'kNNowledge', 'row_NN.md'), model(url))
    expect(await readSpecOf(root, join(root, 'kNNowledge', 'row_NN.md'))).toBe(SPEC)
  })
})
