import { describe, it, expect } from 'vitest'
import { parseKnowledge } from './parser/index.js'
import { applyMutation } from './mutate.js'
import { validateElementFieldReferences } from './validator/references.js'
import type { BlueprintSchema } from './schema/index.js'
import type { Concept } from './types/index.js'

const TEMPLATE = `---
spec_version: "V_0-2-0"
spec_url: "https://example.test/iNNfo_V_0-2-0_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-2-0"
  url: "https://example.test/iNNfo_V_0-2-0_NN.md"
title: "Fixture"
---

# NN Concept Definition
## NN Concept Definition: Phase
type:: list

# NN Phase
## NN Phase: First
note:: keep
`

const LEVEL3_MODEL = `---
spec_version: "V_0-2-0"
spec_url: "https://example.test/iNNfo_V_0-2-0_NN.md"
level: 3
knowledge_version: "V_1-0-0"
parent_spec:
  name: "iNNfo_V_0-2-0"
  url: "https://example.test/iNNfo_V_0-2-0_NN.md"
title: "Fixture Model"
---

# NN Phase
## NN Phase: First
note:: keep
`

describe('applyMutation transactionality', () => {
  it('commits a successful op onto the caller model in place (same reference)', () => {
    const model = parseKnowledge(TEMPLATE)
    const ref = model
    const result = applyMutation(model, 'add_concept', { conceptName: 'Risk', type: 'list' })
    expect(result.success).toBe(true)
    expect(model).toBe(ref) // not replaced
    const names = (model.elements.get('Concept Definition') ?? []).map((c) => c.name)
    expect(names).toContain('Risk')
  })

  it('leaves the model untouched when the op fails', () => {
    const model = parseKnowledge(TEMPLATE)
    const before = JSON.stringify(model)
    const result = applyMutation(model, 'add_concept', { conceptName: 'Elements', type: 'list' })
    expect(result.success).toBe(false)
    expect(JSON.stringify(model)).toBe(before)
  })

  it('does not partially apply a rename that fails a sibling uniqueness check', () => {
    const model = parseKnowledge(TEMPLATE)
    applyMutation(model, 'add_element', { conceptName: 'Phase', elementName: 'Second' })
    const before = JSON.stringify(model)
    // "Second" already exists in concept "Phase" -> rename must be rejected whole
    const result = applyMutation(model, 'rename_element', {
      conceptName: 'Phase',
      elementName: 'First',
      newName: 'Second',
    })
    expect(result.success).toBe(false)
    expect(JSON.stringify(model)).toBe(before)
  })

  it('accumulates across sequential successful ops', () => {
    const model = parseKnowledge(TEMPLATE)
    expect(applyMutation(model, 'add_concept', { conceptName: 'A', type: 'list' }).success).toBe(
      true,
    )
    expect(applyMutation(model, 'add_concept', { conceptName: 'B', type: 'list' }).success).toBe(
      true,
    )
    const names = (model.elements.get('Concept Definition') ?? []).map((c) => c.name)
    expect(names).toEqual(expect.arrayContaining(['Phase', 'A', 'B']))
  })
})

describe('level gate for template-authoring mutations (H5)', () => {
  const gatedOps: Array<{ op: string; args: Record<string, unknown> }> = [
    { op: 'add_concept', args: { conceptName: 'Risk', type: 'list' } },
    { op: 'add_field', args: { conceptName: 'Phase', fieldName: 'owner' } },
  ]

  for (const { op, args } of gatedOps) {
    it(`rejects "${op}" on a level: 3 model with an explicit level-mismatch error, not a downstream schema error`, () => {
      const model = parseKnowledge(LEVEL3_MODEL)
      const before = JSON.stringify(model)
      const result = applyMutation(model, op, args)

      expect(result.success).toBe(false)
      expect(result.errors?.[0]?.message).toMatch(/level/i)
      expect(result.errors?.[0]?.message).toContain('level-2')
      expect(result.errors?.[0]?.message).toContain('level 3')
      expect(result.errors?.[0]?.message).not.toContain('not defined in template')

      // Rollback proof: the model on disk/in-memory is byte-identical.
      expect(JSON.stringify(model)).toBe(before)
    })

    it(`still allows "${op}" on the existing level: 2 TEMPLATE fixture`, () => {
      const model = parseKnowledge(TEMPLATE)
      const result = applyMutation(model, op, args)
      expect(result.success).toBe(true)
    })
  }

  it('does not gate other mutation handlers (add_element) on a level: 3 model', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(model, 'add_element', {
      conceptName: 'Phase',
      elementName: 'Second',
    })
    expect(result.success).toBe(true)
  })
})

describe('addElement carries its initial fields in "to", never in "fields" (changeset-document-model)', () => {
  it('rejects a fields key, pointing at "to"', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(model, 'add_element', {
      conceptName: 'Phase',
      elementName: 'Second',
      fields: { note: 'keep' },
    })
    expect(result.success).toBe(false)
    expect(result.errors?.[0].message).toContain('"to"')
    expect((model.elements.get('Phase') ?? []).some((e) => e.name === 'Second')).toBe(false)
  })

  it('never persists a sources field', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(model, 'add_element', {
      conceptName: 'Phase',
      elementName: 'Second',
      sources: ['a.md#x', 'b.md#y'],
    })
    expect(result.success).toBe(true)
    const el = (model.elements.get('Phase') ?? []).find((e) => e.name === 'Second')
    expect(el?.fields).toEqual({})
    expect(el?.fields.sources).toBeUndefined()
  })

  it('still accepts root-level field args on the direct mutation API', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(model, 'add_element', {
      conceptName: 'Phase',
      elementName: 'Second',
      note: 'keep',
    })
    expect(result.success).toBe(true)
    const el = (model.elements.get('Phase') ?? []).find((e) => e.name === 'Second')
    expect(el?.fields).toEqual({ note: 'keep' })
    expect(el?.fields.sources).toBeUndefined()
  })
})

describe('add_element sets its initial fields from "to" in the same mutation (S3)', () => {
  const SCHEMA: BlueprintSchema = {
    concepts: [
      {
        name: 'Phase',
        type: 'list',
        fields: [
          { name: 'peso', type: 'number' },
          { name: 'estado', type: 'select', options: ['open', 'done'] },
        ],
      },
    ],
    markers: [],
    matrices: [],
    taxonomy: [],
  }
  const second = (model: ReturnType<typeof parseKnowledge>) =>
    (model.elements.get('Phase') ?? []).find((e) => e.name === 'Second')

  it('creates the element with every field of "to", typed by the declared field', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(
      model,
      'add_element',
      { conceptName: 'Phase', elementName: 'Second', to: '{"peso":"5","estado":"open"}' },
      SCHEMA,
    )
    expect(result.success).toBe(true)
    expect(second(model)?.fields).toEqual({ peso: 5, estado: 'open' })
    expect(second(model)?.slug).toBe('second')
  })

  it('accepts "to" as an object on the direct mutation API', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(
      model,
      'add_element',
      { conceptName: 'Phase', elementName: 'Second', to: { estado: 'done' } },
      SCHEMA,
    )
    expect(result.success).toBe(true)
    expect(second(model)?.fields).toEqual({ estado: 'done' })
  })

  it('rejects an invalid field value with the update_field message and adds no element', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const before = JSON.stringify(model)
    const result = applyMutation(
      model,
      'add_element',
      { conceptName: 'Phase', elementName: 'Second', to: '{"peso":"cinco"}' },
      SCHEMA,
    )
    expect(result.success).toBe(false)
    expect(result.errors?.[0]?.message).toContain('Invalid numeric value')
    expect(JSON.stringify(model)).toBe(before)
  })

  it('rejects a malformed "to" with the set_fields shape rules', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(
      model,
      'add_element',
      { conceptName: 'Phase', elementName: 'Second', to: '[1]' },
      SCHEMA,
    )
    expect(result.success).toBe(false)
    expect(result.errors?.[0]?.message).toContain('must be a JSON object of field -> value')
    expect(second(model)).toBeUndefined()
  })

  it('without "to" adds the element exactly as before', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(
      model,
      'add_element',
      { conceptName: 'Phase', elementName: 'Second' },
      SCHEMA,
    )
    expect(result.success).toBe(true)
    expect(second(model)?.fields).toEqual({})
    expect(second(model)?.slug).toBe('second')
  })
})

describe('add_element schema conformance (mutation-schema-conformance R1-R5)', () => {
  const SCHEMA: BlueprintSchema = {
    concepts: [
      { name: 'Assumptions', type: 'text' },
      { name: 'Risks', type: 'text' },
      { name: 'Keys', type: 'text' },
    ],
    markers: [],
    matrices: [],
    taxonomy: [],
  }

  it('rejects an undeclared conceptName when a schema is supplied, leaving the model untouched (R1)', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const before = JSON.stringify(model)
    const result = applyMutation(
      model,
      'add_element',
      { conceptName: 'Rsiks', elementName: 'X', description: 'd' },
      SCHEMA,
    )
    expect(result.success).toBe(false)
    expect(JSON.stringify(model)).toBe(before)
    expect(model.elements.get('Rsiks')).toBeUndefined()
  })

  it('names the offending concept and suggests the nearest declared concept within edit distance 2 (R2)', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(
      model,
      'add_element',
      { conceptName: 'Rsiks', elementName: 'X', description: 'd' },
      SCHEMA,
    )
    expect(result.success).toBe(false)
    const message = result.errors?.[0]?.message ?? ''
    expect(message).toContain('Rsiks')
    expect(message).toContain('Risks')
  })

  it('lists the declared concepts when no close match exists (R2)', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(
      model,
      'add_element',
      { conceptName: 'CompletelyUnrelatedName', elementName: 'X' },
      SCHEMA,
    )
    expect(result.success).toBe(false)
    const message = result.errors?.[0]?.message ?? ''
    expect(message).toContain('Assumptions')
    expect(message).toContain('Risks')
    expect(message).toContain('Keys')
  })

  it('accepts a declared conceptName matched case-insensitively when a schema is supplied', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(
      model,
      'add_element',
      { conceptName: 'risks', elementName: 'X' },
      SCHEMA,
    )
    expect(result.success).toBe(true)
    expect(model.elements.get('risks')?.some((e) => e.name === 'X')).toBe(true)
  })

  it('keeps the current permissive behaviour when no schema is supplied (R3)', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(model, 'add_element', {
      conceptName: 'Rsiks',
      elementName: 'X',
    })
    expect(result.success).toBe(true)
    expect(model.elements.get('Rsiks')?.some((e) => e.name === 'X')).toBe(true)
  })
})

describe('update_field rejects an unknown concept (R4, consistency with add_element)', () => {
  it('fails with a "not found" error and does not mutate the model', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const before = JSON.stringify(model)
    const result = applyMutation(model, 'update_field', {
      conceptName: 'Rsiks',
      elementName: 'First',
      fieldName: 'note',
      value: 'x',
    })
    expect(result.success).toBe(false)
    expect(result.errors?.[0]?.message).toContain('Rsiks')
    expect(JSON.stringify(model)).toBe(before)
  })
})

describe('update_field coerces by the declared field type (#558)', () => {
  const SCHEMA: BlueprintSchema = {
    concepts: [{ name: 'Phase', type: 'list', fields: [{ name: 'peso', type: 'number' }] }],
    markers: [],
    matrices: [],
    taxonomy: [],
  }

  // A changeset `to::` always arrives as a string; a fresh field has no existing
  // value to infer from, so the declared type has to decide.
  it('creates an unset number field from the changeset string', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(
      model,
      'update_field',
      { conceptName: 'Phase', elementName: 'First', fieldName: 'peso', value: '5' },
      SCHEMA,
    )
    expect(result.success).toBe(true)
    const element = model.elements.get('Phase')?.find((e) => e.name === 'First')
    expect(element?.fields.peso).toBe(5)
    expect(typeof element?.fields.peso).toBe('number')
  })

  it('keeps a value that already arrives typed', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(
      model,
      'update_field',
      { conceptName: 'Phase', elementName: 'First', fieldName: 'peso', value: 7 },
      SCHEMA,
    )
    expect(result.success).toBe(true)
    expect(model.elements.get('Phase')?.find((e) => e.name === 'First')?.fields.peso).toBe(7)
  })

  it('still rejects a string that is not a number', () => {
    const model = parseKnowledge(LEVEL3_MODEL)
    const result = applyMutation(
      model,
      'update_field',
      { conceptName: 'Phase', elementName: 'First', fieldName: 'peso', value: 'cinco' },
      SCHEMA,
    )
    expect(result.success).toBe(false)
    expect(result.errors?.[0]?.message).toContain('Invalid numeric value')
  })
})

describe('rename_element preserves reference addresses (web#31)', () => {
  const ADDRESS_MODEL = `---
spec_version: "V_0-2-0"
spec_url: "https://example.test/iNNfo_V_0-2-0_NN.md"
level: 3
knowledge_version: "V_1-0-0"
parent_spec:
  name: "iNNfo_V_0-2-0"
  url: "https://example.test/iNNfo_V_0-2-0_NN.md"
title: "Address Model"
---

# NN Task

## NN Task: Task One
assignee:: @task-two

## NN Task: Task Two
note:: Second
`

  const ADDRESS_SCHEMA: BlueprintSchema = {
    concepts: [
      {
        name: 'Task',
        type: 'text',
        fields: [{ name: 'assignee', type: 'reference' }],
      },
    ],
    markers: [],
    matrices: [],
    taxonomy: [],
  }

  const addressTemplateConcepts: Concept[] = [
    { name: 'Task', type: 'list', fields: [{ name: 'assignee', type: 'reference' }] },
  ]

  it('leaves `@<slug>` in a `type: reference` field as written, so the model still validates', () => {
    const model = parseKnowledge(ADDRESS_MODEL)
    const result = applyMutation(
      model,
      'rename_element',
      { conceptName: 'Task', elementName: 'Task Two', newName: 'Renamed Task Two' },
      ADDRESS_SCHEMA,
    )

    expect(result.success).toBe(true)
    const taskOne = model.elements.get('Task')?.find((e) => e.name === 'Task One')
    expect(taskOne?.fields['assignee']).toBe('@task-two')
    // Post-apply validation is what rejected the changeset with appliedCount 0:
    // the display name this used to write is the ADDRESS_MALFORMED this test pins.
    expect(validateElementFieldReferences(model, addressTemplateConcepts)).toEqual([])

    const regressed = parseKnowledge(ADDRESS_MODEL)
    const regressedTaskOne = (regressed.elements.get('Task') as any)?.find(
      (e: any) => e.name === 'Task One',
    )
    regressedTaskOne.fields['assignee'] = 'Renamed Task Two'
    expect(
      validateElementFieldReferences(regressed, addressTemplateConcepts).map((d) => d.code),
    ).toEqual(['ADDRESS_MALFORMED'])
  })
})
