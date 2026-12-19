/**
 * UP-04 + UP-07 (post-mortem 2026-12-02):
 *
 * - UP-04: a COMPACT `add_model` that names its concept (`Video Defaults`) seeds that
 *   concept and nothing else. The blueprint's distributed concepts (`Video`, `Series`)
 *   must not be seeded into a compact document — `check_domain` refuses that file as
 *   MIXED_INSTANCE_MODEL, which is the failure the post-mortem measured.
 * - UP-07: the section order of a model built by `add_model` + `add_element` follows the
 *   blueprint's canonical concept order (`Series` before `Preset`/`Scene`/`Layer`), not
 *   the order in which the changes happened to create the sections.
 */
import { describe, it, expect } from 'vitest'
import {
  applyMutation,
  parseKnowledge,
  scaffoldKnowledgeDocument,
  serializeKnowledge,
  resolveBlueprintSchema,
} from '../src/index.js'

/** The shape of the coNNtent blueprint: two distributed concepts and compact ones. */
const BLUEPRINT = `---
spec_version: "V_0-4-0"
level: 2
blueprint_version: "V_0-1-0"
blueprint_name: "video"
title: "Video"
parent_spec:
  name: "iNNfo_V_0-10-0"
  url: "https://example.test/iNNfo_V_0-10-0_NN.md"
---

# NN index
* [[Video]]
  * [[Scene]]
    * [[Layer]]
* [[Series]]
  * [[Scene Kind]]
    * [[Layer]]
* [[Video Defaults]]
* [[Preset]]
  * [[Layer]]
* [[Scenario]]
  * [[Series]]

# NN Concept Definition

## NN Concept Definition: Video
slug:: video
type:: list
storage:: distributed
container:: Series
placement:: "{container}/episodes/{slug}/"

## NN Concept Definition: Scene
slug:: scene
type:: list

## NN Concept Definition: Layer
slug:: layer
type:: list

## NN Concept Definition: Preset
slug:: preset
type:: list

## NN Concept Definition: Series
slug:: series
type:: list
storage:: distributed
placement:: "series/{slug}/"

## NN Concept Definition: Scene Kind
slug:: scene-kind
type:: list

## NN Concept Definition: Video Defaults
slug:: video-defaults
type:: list

## NN Concept Definition: Scenario
slug:: scenario
type:: list

# NN Field Definition

## NN Field Definition: budget
concept:: [Video, Series, Video Defaults]
type:: number

## NN Field Definition: type
concept:: Layer
type:: select
options:: [media, text]
`

const schema = resolveBlueprintSchema(BLUEPRINT).schema

const FRONTMATTER = {
  parent_spec: { name: 'iNNfo_V_0-10-0', url: 'https://example.test/iNNfo_V_0-10-0_NN.md' },
  blueprint_version: 'V_0-1-0',
}

function scaffold(concept?: string, id = 'video-defaults'): string {
  return scaffoldKnowledgeDocument({
    id,
    blueprintName: 'video_V_0-1-0',
    blueprintUrl: 'specs/video_V_0-1-0_NN.md',
    blueprintFrontmatter: FRONTMATTER,
    schema,
    ...(concept ? { concept } : {}),
  })
}

describe('UP-04: a compact model named after its concept seeds only that concept', () => {
  it('seeds no distributed concept (the file check_domain would refuse)', () => {
    const text = scaffold('Video Defaults')
    expect(text).not.toMatch(/^# NN Video$/m)
    expect(text).not.toMatch(/^# NN Series$/m)
    expect(text).toMatch(/^# NN Video Defaults$/m)
  })

  it('seeds the section of each root concept, no example row, and none for a child-only concept', () => {
    const text = scaffold()
    expect(text).toMatch(/^# NN Preset$/m)
    expect(text).not.toMatch(/Example /)
    // Scene and Layer only ever nest under a parent: a top-level example would be an orphan.
    expect(text).not.toMatch(/^# NN Scene$/m)
    expect(text).not.toMatch(/^# NN Layer$/m)
  })

  it('accepts a budget written as a number through add_element', () => {
    const model = parseKnowledge(scaffold('Video Defaults'))
    const added = applyMutation(
      model,
      'add_element',
      { conceptName: 'Video Defaults', elementName: 'Domain', slug: 'domain', to: { budget: 2 } },
      schema,
    )
    expect(added.success, JSON.stringify(added.errors)).toBe(true)
    expect(model.elements.get('Video Defaults')![0]!.fields['budget']).toBe(2)
  })
})

describe('UP-07: add_model + add_element keeps the blueprint concept order', () => {
  it('writes Series before Preset, Scene and Layer whatever order the changes arrive in', () => {
    const model = parseKnowledge(scaffold(undefined, 'demo'))
    // The changeset creates the LAST concepts first, as the post-mortem's does.
    for (const [conceptName, name] of [
      ['Scene', 'Opening'],
      ['Preset', 'Hook'],
      ['Series', 'Demo'],
    ] as const) {
      const res = applyMutation(model, 'add_element', { conceptName, elementName: name }, schema)
      expect(res.success, `${conceptName}: ${JSON.stringify(res.errors)}`).toBe(true)
    }
    // A child `Layer` nests under its Series-level parent (UP-06), never as a section.
    const layer = applyMutation(
      model,
      'add_element',
      { conceptName: 'Layer', elementName: 'Title', parent: 'Opening', to: { type: 'media' } },
      schema,
    )
    expect(layer.success, JSON.stringify(layer.errors)).toBe(true)

    const text = serializeKnowledge(model)
    const at = (concept: string) => text.indexOf(`# NN ${concept}`)
    expect(at('Series')).toBeGreaterThan(-1)
    expect(at('Series')).toBeLessThan(at('Scene'))
    expect(at('Series')).toBeLessThan(at('Preset'))
    expect(text).toMatch(/^### NN Layer: Title$/m)
    expect(text).not.toMatch(/^# NN Layer$/m)
  })

  it('keeps the order canonical even when the sections are created out of order', () => {
    // A blueprint whose canonical order is Section, Note, Sketch; the changeset creates
    // them last-first, the post-mortem's symptom.
    const orderSchema = resolveBlueprintSchema(`---
spec_version: "V_0-4-0"
level: 2
blueprint_version: "V_0-1-0"
blueprint_name: "doc"
title: "Doc"
parent_spec:
  name: "iNNfo_V_0-10-0"
  url: "https://example.test/iNNfo_V_0-10-0_NN.md"
---

# NN index
* [[Section]]
  * [[Note]]
* [[Sketch]]

# NN Concept Definition

## NN Concept Definition: Section
type:: list

## NN Concept Definition: Note
type:: list

## NN Concept Definition: Sketch
type:: list
`).schema
    const model = parseKnowledge(
      scaffoldKnowledgeDocument({
        id: 'doc',
        blueprintName: 'doc_V_0-1-0',
        blueprintUrl: 'specs/doc_V_0-1-0_NN.md',
        blueprintFrontmatter: FRONTMATTER,
        schema: orderSchema,
        concept: 'Sketch',
      }),
    )
    for (const [conceptName, name, parent] of [
      ['Sketch', 'Sketches', undefined],
      ['Section', 'Main', undefined],
      ['Note', 'Opening', 'Main'],
    ] as const) {
      const res = applyMutation(
        model,
        'add_element',
        { conceptName, elementName: name, ...(parent ? { parent } : {}) },
        orderSchema,
      )
      expect(res.success, `${conceptName}: ${JSON.stringify(res.errors)}`).toBe(true)
    }
    const text = serializeKnowledge(model)
    const at = (heading: string) => text.indexOf(heading)
    // Section is created after Sketch, yet is written above it: both are roots, in index order.
    const SECTION = '# NN Section\n'
    const SKETCH = '# NN Sketch\n'
    expect(at(SECTION)).toBeGreaterThan(-1)
    expect(at(SECTION)).toBeLessThan(at(SKETCH))
    // The child nests inside its parent, before the next root section.
    expect(at('### NN Note: Opening')).toBeGreaterThan(at('## NN Section: Main'))
    expect(at('### NN Note: Opening')).toBeLessThan(at(SKETCH))
    expect(text).not.toMatch(/^# NN Note$/m)
  })
})
