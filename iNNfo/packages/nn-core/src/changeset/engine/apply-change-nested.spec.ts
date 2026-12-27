/**
 * UP-06 (post-mortem 2026-12-02, DUP#1): `add_element` with the target
 * `model@<parent>/<Concept>` writes the child NESTED under its parent element
 * (`### NN Layer:` inside the Preset), never flat under a root `# NN Layer`.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { proposeChangeset } from './propose-changeset.js'
import { applyChange } from './apply-change.js'
import type { ConsoleWriter } from './console-regeneration.js'

const root = join(import.meta.dirname!, '..', '..', '..', 'temp-test-nested-add')
const knowledgeDir = join(root, 'kNNowledge')
const specsDir = join(root, 'specs')

const BLUEPRINT = `---
spec_version: "V_0-4-0"
level: 2
blueprint_version: "V_0-1-0"
blueprint_name: "video"
title: "Video"
parent_spec:
  name: "iNNfo_V_0-3-0"
  url: "specs/iNNfo_V_0-3-0_NN.md"
---

# NN index
* [[Preset]]
  * [[Layer]]

# NN Concept Definition
## NN Concept Definition: Preset
type:: list

## NN Concept Definition: Layer
type:: list

# NN Field Definition
## NN Field Definition: kind
concept:: Layer
type:: string
`

const MODEL = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: "video_V_0-1-0"
  url: "specs/video_V_0-1-0_NN.md"
knowledge_version: "V_0-1-0"
title: "Presets"
---

# NN Preset

## NN Preset: Hook
slug:: hook

## NN Preset: Outro
slug:: outro
`

const writer: ConsoleWriter = async () => ({ path: '', status: 'written', opened: false })
const propose = (operations: unknown[]) =>
  proposeChangeset(root, { operations, open: false }, { writer })

beforeEach(async () => {
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  await rm(root, { recursive: true, force: true })
  for (const dir of [knowledgeDir, specsDir, join(root, 'changes')]) {
    await mkdir(dir, { recursive: true })
  }
  await writeFile(
    join(specsDir, 'iNNfo_V_0-3-0_NN.md'),
    '---\nspec_version: "V_0-3-0"\nlevel: 1\ntitle: "iNNfo"\nparent_spec:\n  name: "defiNNition_V_0-1-0"\n  url: "specs/defiNNition_V_0-1-0_NN.md"\n---\n',
    'utf-8',
  )
  await writeFile(
    join(specsDir, 'defiNNition_V_0-1-0_NN.md'),
    '---\nspec_version: "V_0-1-0"\nlevel: 0\ntitle: "defiNNition"\n---\n',
    'utf-8',
  )
  await writeFile(join(specsDir, 'video_V_0-1-0_NN.md'), BLUEPRINT, 'utf-8')
  await writeFile(join(knowledgeDir, 'presets_NN.md'), MODEL, 'utf-8')
})

afterEach(async () => {
  delete process.env.INNFO_CACHE_DIR
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

describe('UP-06: add_element nests a child under the parent its target names', () => {
  it('writes model@hook/Layer as ### NN Layer inside the Hook preset', async () => {
    const proposed = await propose([
      {
        op: 'add_element',
        target: 'presets@hook/Layer',
        name: 'Avatar',
        to: { kind: 'media' },
        evidence: 'decision',
      },
    ])
    expect(proposed.errors, JSON.stringify(proposed.errors)).toBeUndefined()
    const applied = await applyChange(root, proposed.changeset!)
    expect(applied.errors, JSON.stringify(applied.errors)).toBeUndefined()

    const text = await readFile(join(knowledgeDir, 'presets_NN.md'), 'utf-8')
    expect(text).not.toMatch(/^# NN Layer$/m)
    const hook = text.indexOf('## NN Preset: Hook')
    const layer = text.indexOf('### NN Layer: Avatar')
    const outro = text.indexOf('## NN Preset: Outro')
    expect(layer).toBeGreaterThan(hook)
    expect(layer).toBeLessThan(outro)
  })

  it('nests through a bare apply_change add_element with args.parent', async () => {
    const applied = await applyChange(root, 'presets', 'add_element', {
      conceptName: 'Layer',
      elementName: 'Logo',
      parent: 'outro',
    })
    expect(applied.errors, JSON.stringify(applied.errors)).toBeUndefined()
    const text = await readFile(join(knowledgeDir, 'presets_NN.md'), 'utf-8')
    expect(text.indexOf('### NN Layer: Logo')).toBeGreaterThan(text.indexOf('## NN Preset: Outro'))
    expect(text).not.toMatch(/^# NN Layer$/m)
  })

  it('adds a container element with an empty field map (to: {}), UP-04', async () => {
    // A Preset holds only nested Layers: it has no field of its own to seed.
    const proposed = await propose([
      {
        op: 'add_element',
        target: 'presets',
        concept: 'Preset',
        name: 'Intro',
        to: {},
        evidence: 'decision',
      },
    ])
    expect(proposed.errors, JSON.stringify(proposed.errors)).toBeUndefined()
    const applied = await applyChange(root, proposed.changeset!)
    expect(applied.errors, JSON.stringify(applied.errors)).toBeUndefined()
    const text = await readFile(join(knowledgeDir, 'presets_NN.md'), 'utf-8')
    expect(text).toMatch(/^## NN Preset: Intro$/m)
  })

  it('refuses add_element on a file with no frontmatter with a clear code (UP-10)', async () => {
    // A plain overlay (`model-catalog_NN.md`) names no bluepriNNt: the refusal says so and
    // how to fix it, instead of reporting a bluepriNNt that "could not be resolved".
    await writeFile(
      join(knowledgeDir, 'overlay_NN.md'),
      '# NN Preset\n\n## NN Preset: Base\nslug:: base\n',
      'utf-8',
    )
    const proposed = await propose([
      { op: 'add_element', target: 'overlay@Preset', name: 'Extra', evidence: 'decision' },
    ])
    const outcome = proposed.changeset
      ? await applyChange(root, proposed.changeset)
      : { errors: proposed.errors }
    const codes = (outcome.errors ?? []).map((e) => e.code)
    expect(codes, JSON.stringify(outcome.errors)).toContain('MODEL_WITHOUT_BLUEPRINT')
    expect(JSON.stringify(outcome.errors)).toMatch(/parent_spec/)
  })

  it('refuses a parent that does not exist, at proposal time', async () => {
    const proposed = await propose([
      { op: 'add_element', target: 'presets@nope/Layer', name: 'Avatar', evidence: 'decision' },
    ])
    expect(proposed.changeset).toBeUndefined()
    expect(JSON.stringify(proposed.errors)).toMatch(/nope/)
  })
})
