/**
 * UP-06 (post-mortem 2026-12-02, DUP#1): `add_element` can write a child element
 * NESTED under its parent, the way the spec's "Hierarchical Element Headings"
 * describes: a `Layer` under a `Preset` is `### NN Layer:` inside the Preset, with
 * `parentSlug` pointing at it. `validate_knowledge` refuses a child-only concept
 * declared at top level with the parent it needs (an orphan Layer).
 */
import { describe, it, expect } from 'vitest'
import {
  applyMutation,
  parseKnowledge,
  serializeKnowledge,
  resolveBlueprintSchema,
  validateKnowledge,
} from '../src/index.js'

/** The coNNtent shape: Preset is a root concept; Layer is child-only under Preset and Scene. */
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
* [[Series]]
  * [[Scene]]
    * [[Layer]]
* [[Preset]]
  * [[Layer]]
* [[Scenario]]
  * [[Series]]

# NN Concept Definition

## NN Concept Definition: Series
slug:: series
type:: list
storage:: distributed
placement:: "series/{slug}/"

## NN Concept Definition: Preset
slug:: preset
type:: list

## NN Concept Definition: Scenario
slug:: scenario
type:: list

## NN Concept Definition: Scene
slug:: scene
type:: list

## NN Concept Definition: Video Defaults
slug:: video-defaults
type:: list

## NN Concept Definition: Layer
slug:: layer
type:: list

# NN Field Definition

## NN Field Definition: type
concept:: Layer
type:: select
options:: [media, text]
`

const MODEL = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: "video_V_0-1-0"
  url: "specs/video_V_0-1-0_NN.md"
knowledge_version: "V_0-1-0"
title: "Show"
---

# NN Series

## NN Series: Show
slug:: show

# NN Preset

## NN Preset: Hook
slug:: hook

# NN Video Defaults

## NN Video Defaults: Baseline
slug:: baseline
`

const schema = resolveBlueprintSchema(BLUEPRINT).schema

function videoTemplate() {
  return {
    name: 'video',
    frontmatter: {},
    rawContent: BLUEPRINT,
  } as never
}

describe('UP-06: add_element nests a child under its parent', () => {
  it('writes the child as a nested heading under its parent section and element', () => {
    const model = parseKnowledge(MODEL)
    const res = applyMutation(
      model,
      'add_element',
      { conceptName: 'Layer', elementName: 'Avatar', parent: 'Hook', to: { type: 'media' } },
      schema,
    )
    expect(res.success, JSON.stringify(res.errors)).toBe(true)

    const layer = model.elements.get('Layer')![0]!
    expect(layer.parentSlug).toBe('hook')

    const text = serializeKnowledge(model)
    // The child is emitted under the Preset, never in a top-level `# NN Layer` section.
    expect(text).not.toMatch(/^# NN Layer$/m)
    expect(text).toMatch(/^## NN Preset: Hook$/m)
    expect(text).toMatch(/^### NN Layer: Avatar$/m)
    const hookAt = text.indexOf('## NN Preset: Hook')
    const childAt = text.indexOf('### NN Layer: Avatar')
    expect(childAt).toBeGreaterThan(hookAt)

    // Round-trip: the nested heading parses back to the same parent.
    const reparsed = parseKnowledge(text)
    expect(reparsed.elements.get('Layer')![0]!.parentSlug).toBe('hook')
  })

  it('takes the model@parent/child target too, and refuses an undeclared parent', () => {
    const model = parseKnowledge(MODEL)
    const nested = applyMutation(
      model,
      'add_element',
      { conceptName: 'Layer', elementName: 'Title', parentSlug: 'hook' },
      schema,
    )
    expect(nested.success, JSON.stringify(nested.errors)).toBe(true)

    const missing = applyMutation(
      model,
      'add_element',
      { conceptName: 'Layer', elementName: 'A', parent: 'Nope' },
      schema,
    )
    expect(missing.success).toBe(false)
    expect(missing.errors![0]!.message).toMatch(/parent/i)

    // `show` is a Series, and the blueprint nests only Scene under it.
    const wrongEdge = applyMutation(
      model,
      'add_element',
      { conceptName: 'Layer', elementName: 'B', parent: 'show' },
      schema,
    )
    expect(wrongEdge.success).toBe(false)
    expect(wrongEdge.errors![0]!.message).toMatch(/Series/)
  })
})

describe('UP-06: validate_knowledge refuses an orphan child element', () => {
  it('keeps a flat child valid when the model holds a single parent it can belong to', () => {
    // The procedures layout: one Procedure Execution, its Step Runs flat beside it.
    const model = parseKnowledge(`${MODEL}
# NN Layer

## NN Layer: Avatar
slug:: avatar
type:: media
`)
    const result = validateKnowledge(model, videoTemplate())
    expect(result.errors.map((e) => e.code)).not.toContain('ORPHAN_CHILD_CONCEPT')
  })

  it('reports an error for a top-level child whose parent is ambiguous', () => {
    const model = parseKnowledge(`${MODEL.replace(
      '## NN Preset: Hook\nslug:: hook\n',
      '## NN Preset: Hook\nslug:: hook\n\n## NN Preset: Outro\nslug:: outro\n',
    )}
# NN Layer

## NN Layer: Avatar
slug:: avatar
type:: media
`)
    const result = validateKnowledge(model, videoTemplate())
    expect(result.errors.map((e) => e.code)).toContain('ORPHAN_CHILD_CONCEPT')
    expect(result.valid).toBe(false)
  })

  it('accepts the child when it is nested under its parent', () => {
    const model = parseKnowledge(MODEL)
    const res = applyMutation(
      model,
      'add_element',
      { conceptName: 'Layer', elementName: 'Avatar', parent: 'Hook', to: { type: 'media' } },
      schema,
    )
    expect(res.success, JSON.stringify(res.errors)).toBe(true)
    const result = validateKnowledge(model, videoTemplate())
    expect(result.errors.map((e) => e.code)).not.toContain('ORPHAN_CHILD_CONCEPT')
  })
})
