import { describe, it, expect } from 'vitest'
import { parseKnowledge } from '../src/parser/index.js'
import { validateKnowledge } from '../src/validator/index.js'
import { checkElementsAgainstSchema } from '../src/schema/metaschema.js'
import { resolveBlueprintSchema } from '../src/schema/compose.js'
import type { SpecDocument } from '../src/types/index.js'

/**
 * Forward compatibility: a document written against a NEWER bluepriNNt than the
 * one installed must never be reported INVALID. The data this release does not
 * understand is distortion, not absence, so it WARNs and the document stays valid.
 * That warning is how `nn-update` tells "repin, safe" from "re-derive, data at risk",
 * and it is the reason a domain cannot silently be upgraded into data loss.
 */

const blueprintWithoutTagsMd = `---
spec_version: V_0-5-0
blueprint_version: V_0-1-0
level: 2
parent_spec:
  name: iNNfo
  url: https://raw.githubusercontent.com/the-innfo/iNNfo/main/specs/iNNfo_V_0-5-0_NN.md
title: Test Blueprint Without Tags
---

# NN Concept Definition
## NN Concept Definition: Task

# NN Field Definition
## NN Field Definition: title
concept:: Task
type:: string
`

const modelWithUndeclaredField = `---
spec_version: V_0-5-0
level: 3
parent_spec:
  name: test-bp
  url: https://example.com/test-bp
title: Sample
knowledge_version: V_0-1-0
---

# NN Task

## NN Task: Do Work
slug:: do-work
title:: Work
an-field-only-a-newer-blueprint-declares:: kept

Some description.
`

function blueprint(): SpecDocument {
  const parsed = parseKnowledge(blueprintWithoutTagsMd)
  return {
    frontmatter: parsed.frontmatter,
    rawContent: blueprintWithoutTagsMd,
  } as unknown as SpecDocument
}

describe('forward compatibility: data a newer bluepriNNt declares is kept, never fatal', () => {
  it('an undeclared property is ignored silently on L3 validation by default, and warns when unknownProperty: warning is requested (nn-update)', () => {
    const model = parseKnowledge(modelWithUndeclaredField)
    const result = validateKnowledge(model, blueprint(), null)

    expect(result.valid).toBe(true)
    expect(result.errors.map((e) => e.message)).toEqual([])
    expect(result.warnings.filter((w) => w.message.includes('is not declared on Task'))).toEqual([])

    const strict = validateKnowledge(model, blueprint(), null, { unknownProperty: 'warning' })
    expect(strict.valid).toBe(true)
    const undeclared = strict.warnings.filter((w) => w.message.includes('is not declared on Task'))
    expect(undeclared.map((w) => w.path)).toEqual([
      'elements.Task.Do Work.an-field-only-a-newer-blueprint-declares',
    ])
  })

  it('the undeclared value survives parsing untouched, so an older release reads it back', () => {
    const model = parseKnowledge(modelWithUndeclaredField)
    const element = model.elements.get('Task')![0]
    expect(element.fields['an-field-only-a-newer-blueprint-declares']).toBe('kept')
  })

  it('`unknownProperty: error` degrades to a warning instead of invalidating the model', () => {
    const model = parseKnowledge(modelWithUndeclaredField)
    const composed = resolveBlueprintSchema(blueprintWithoutTagsMd)
    const diags = checkElementsAgainstSchema(
      [['Task', model.elements.get('Task')!]],
      composed.schema.concepts,
      {
        unknownProperty: 'error',
      },
    )
    expect(diags.every((d) => d.severity !== 'error')).toBe(true)
    expect(diags.some((d) => d.severity === 'warning')).toBe(true)
  })

  it('a concept a newer bluepriNNt declares is an ERROR (that data has nowhere to land)', () => {
    const model = parseKnowledge(`---
spec_version: V_0-5-0
level: 3
parent_spec:
  name: test-bp
  url: https://example.com/test-bp
title: Sample
---

# NN Review

## NN Review: First
title:: First review
`)
    const result = validateKnowledge(model, blueprint(), null)
    expect(result.valid).toBe(false)
    expect(
      result.errors.some((e) => e.message.includes('Concept "Review" is not defined in template')),
    ).toBe(true)
  })
})
