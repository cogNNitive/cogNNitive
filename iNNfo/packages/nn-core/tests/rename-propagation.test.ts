import { describe, it, expect } from 'vitest'
import {
  parseKnowledge,
  serializeKnowledge,
  applyMutation,
  validateElementFieldReferences,
} from '../src'
import { updateReferenceString } from '../src/mutate'
import type { BlueprintSchema } from '../src/schema'
import type { Concept } from '../src/types'

describe('updateReferenceString unit tests', () => {
  it('updates exact scalar reference match', () => {
    expect(updateReferenceString('Old Element', 'Old Element', 'New Element')).toBe('New Element')
    expect(updateReferenceString('  old element  ', 'Old Element', 'New Element')).toBe(
      '  New Element  ',
    )
  })

  it('updates qualified references', () => {
    expect(updateReferenceString('[Model] Old Element', 'Old Element', 'New Element')).toBe(
      '[Model] New Element',
    )
    expect(updateReferenceString('Model :: Old Element', 'Old Element', 'New Element')).toBe(
      'Model :: New Element',
    )
  })

  it('updates wikilinks in text and fields', () => {
    expect(updateReferenceString('[[Old Element]]', 'Old Element', 'New Element')).toBe(
      '[[New Element]]',
    )
    expect(updateReferenceString('[[Old Element|alias]]', 'Old Element', 'New Element')).toBe(
      '[[New Element|alias]]',
    )
    expect(
      updateReferenceString('Text with [[Old Element]] inside', 'Old Element', 'New Element'),
    ).toBe('Text with [[New Element]] inside')
  })

  it('leaves unrelated strings untouched', () => {
    expect(updateReferenceString('Other Element', 'Old Element', 'New Element')).toBe(
      'Other Element',
    )
    expect(updateReferenceString('[[Other Element]]', 'Old Element', 'New Element')).toBe(
      '[[Other Element]]',
    )
  })

  it('leaves an address untouched: the slug is permanent across renames', () => {
    // A typed reference field is address-only, so `@old-element` must survive a
    // rename as written. Reducing it to the bare name turns it into a value the
    // validator rejects with ADDRESS_MALFORMED (web#31).
    expect(updateReferenceString('@old-element', 'Old Element', 'New Element')).toBe('@old-element')
    // Same for a qualified address, with or without a field or body unit.
    expect(updateReferenceString('model@old-element', 'Old Element', 'New Element')).toBe(
      'model@old-element',
    )
    expect(updateReferenceString('series-a/episode-1@old-element', 'Old Element', 'New')).toBe(
      'series-a/episode-1@old-element',
    )
    expect(updateReferenceString('  @old-element  ', 'Old Element', 'New Element')).toBe(
      '  @old-element  ',
    )
  })

  it('leaves an address to a different element untouched', () => {
    expect(updateReferenceString('@other-element', 'Old Element', 'New Element')).toBe(
      '@other-element',
    )
    expect(updateReferenceString('model@other-element', 'Old Element', 'New Element')).toBe(
      'model@other-element',
    )
    // An address that is not the renamed element keeps its own display rewrite,
    // so the guard does not leak into unrelated legitimate currency.
    expect(updateReferenceString('@other-element and [[Old Element]]', 'Old Element', 'New')).toBe(
      '@other-element and [[New]]',
    )
  })

  it('updates references with flexible naming formats (slug matching for hyphens, spaces, diacritics)', () => {
    expect(updateReferenceString('[[Salón-Comedor]]', 'salón comedor', 'Salón')).toBe('[[Salón]]')
    expect(updateReferenceString('[[salón comedor]]', 'Salón-Comedor', 'Salón')).toBe('[[Salón]]')
    expect(updateReferenceString('[[Salón-Comedor|alias]]', 'salón comedor', 'Salón')).toBe(
      '[[Salón|alias]]',
    )
    expect(updateReferenceString('[[[Location] Salón-Comedor]]', 'salón comedor', 'Salón')).toBe(
      '[[[Location] Salón]]',
    )
    expect(updateReferenceString('Location :: Salón-Comedor', 'salón comedor', 'Salón')).toBe(
      'Location :: Salón',
    )
    expect(updateReferenceString('Salón-Comedor', 'salón comedor', 'Salón')).toBe('Salón')
  })
})

describe('rename_element propagation in applyMutation', () => {
  const sampleModelMarkdown = `---
specification_version: "V_0-3-0"
level: 3
knowledge_version: "V_1-0-0"
title: "Test Model"
---

# NN Task

## NN Task: Task One
description:: Task description referencing [[Task Two]]
assignee:: Task Two
related:: ["Task Two", "[[Task Two|second]]"]

## NN Task: Task Two
description:: Second task
`

  const taskSchema: BlueprintSchema = {
    concepts: [
      {
        name: 'Task',
        type: 'text',
        fields: [
          { name: 'description', type: 'markdown_inline' },
          { name: 'assignee', type: 'reference' },
          { name: 'related', type: 'reference' },
        ],
      },
    ],
    markers: [],
    matrices: [],
    taxonomy: [],
  }

  it('without a schema, rewrites only wikilinks / index / matrix refs, never bare strings', () => {
    const model = parseKnowledge(sampleModelMarkdown)
    const taskTwoBefore = model.elements.get('Task')?.find((e) => e.name === 'Task Two')
    if (taskTwoBefore) {
      taskTwoBefore.fields['refField'] = '[[Task Two]]'
    }

    const result = applyMutation(model, 'rename_element', {
      conceptName: 'Task',
      elementName: 'Task Two',
      newName: 'Renamed Task Two',
    })

    expect(result.success).toBe(true)

    const taskOne = model.elements.get('Task')?.find((e) => e.name === 'Task One')
    expect(taskOne).toBeDefined()
    // Bare string field left untouched without schema evidence
    expect(taskOne?.fields['assignee']).toBe('Task Two')
    // Wikilink array entry rewritten, bare array entry untouched
    expect(taskOne?.fields['related']).toEqual(['Task Two', '[[Renamed Task Two|second]]'])

    const serialized = serializeKnowledge(model)
    expect(serialized).toContain('[[Renamed Task Two]]')
    expect(serialized).toContain('assignee:: Task Two')
  })

  it('with a schema, rewrites only `type: reference` fields plus wikilinks; plain fields untouched', () => {
    // `assignee` holds the bare display name, which is NOT an address: a typed
    // reference field only accepts `@<slug>` / `<hierarchical-id>@<slug>`. The
    // display rewrite of the bare and qualified forms is unchanged and out of
    // scope (web#31 is about addresses), so this case pins today's behaviour.
    const model = parseKnowledge(sampleModelMarkdown)

    const result = applyMutation(
      model,
      'rename_element',
      {
        conceptName: 'Task',
        elementName: 'Task Two',
        newName: 'Renamed Task Two',
      },
      taskSchema,
    )

    expect(result.success).toBe(true)

    const taskOne = model.elements.get('Task')?.find((e) => e.name === 'Task One')
    expect(taskOne).toBeDefined()
    expect(taskOne?.fields['assignee']).toBe('Renamed Task Two')
    expect(taskOne?.fields['related']).toEqual(['Renamed Task Two', '[[Renamed Task Two|second]]'])
    expect(taskOne?.fields['description']).toBe('Task description referencing [[Renamed Task Two]]')

    const serialized = serializeKnowledge(model)
    expect(serialized).toContain('[[Renamed Task Two]]')
    expect(serialized).toContain('assignee:: Renamed Task Two')
  })

  it('a `type: reference` field holding an address survives the rename unchanged and still validates', () => {
    // The pre-address contract asserted `assignee:: Renamed Task Two`, a bare
    // display name. By the time the value is an address, that rewrite is the
    // defect: post-apply validation rejects it with ADDRESS_MALFORMED.
    const modelMarkdown = `---
specification_version: "V_0-3-0"
level: 3
knowledge_version: "V_1-0-0"
title: "Address Model"
---

# NN Task

## NN Task: Task One
description:: Task description referencing [[Task Two]]
assignee:: @task-two
backup:: @other-task
qualified:: model@task-two
related:: ["[[Task Two|second]]", "@task-two"]

## NN Task: Task Two
description:: Second task

## NN Task: Other Task
description:: Unrelated task
`

    const addressSchema: BlueprintSchema = {
      concepts: [
        {
          name: 'Task',
          type: 'text',
          fields: [
            { name: 'description', type: 'markdown_inline' },
            { name: 'assignee', type: 'reference' },
            { name: 'backup', type: 'reference' },
            { name: 'qualified', type: 'reference' },
            // `markdown_inline` declares an untyped field: it is rewritten as prose,
            // so the incompatibility of `[[Name]]` with a typed reference field
            // (also out of scope here) does not mask the address assertion.
            { name: 'related', type: 'markdown_inline' },
          ],
        },
      ],
      markers: [],
      matrices: [],
      taxonomy: [],
    }

    const model = parseKnowledge(modelMarkdown)
    const result = applyMutation(
      model,
      'rename_element',
      {
        conceptName: 'Task',
        elementName: 'Task Two',
        newName: 'Renamed Task Two',
      },
      addressSchema,
    )

    expect(result.success).toBe(true)

    const taskOne = model.elements.get('Task')?.find((e) => e.name === 'Task One')
    expect(taskOne).toBeDefined()
    // Addresses are already correct: the slug is permanent across renames.
    expect(taskOne?.fields['assignee']).toBe('@task-two')
    expect(taskOne?.fields['qualified']).toBe('model@task-two')
    // A different slug is not this element's concern.
    expect(taskOne?.fields['backup']).toBe('@other-task')
    // An array field: the address element survives, the wikilink keeps its
    // display rewrite (a wikilink is no longer valid in a typed reference field,
    // but rewiring it is out of scope here and its value is unrelated data).
    expect(taskOne?.fields['related']).toEqual(['[[Renamed Task Two|second]]', '@task-two'])
    // Prose wikilinks are still relinked.
    expect(taskOne?.fields['description']).toBe('Task description referencing [[Renamed Task Two]]')

    const serialized = serializeKnowledge(model)
    expect(serialized).toContain('assignee:: @task-two')

    // The whole changeset applies: post-apply validation of the field finds no
    // ADDRESS_MALFORMED diagnostic (the pre-fix rewrite produced one).
    const templateConcepts: Concept[] = [
      {
        name: 'Task',
        type: 'list',
        fields: [
          { name: 'description', type: 'markdown_inline' },
          { name: 'assignee', type: 'reference' },
          { name: 'backup', type: 'reference' },
          { name: 'qualified', type: 'reference' },
          { name: 'related', type: 'markdown_inline' },
        ],
      },
    ]
    expect(validateElementFieldReferences(model, templateConcepts)).toEqual([])

    // The failure this pins, positively: the pre-fix rewrite turned `@task-two`
    // into the bare display name, so the same validation reported the field and
    // the changeset was rejected with appliedCount 0. The value the old code
    // produced must still be the one the validator rejects, or this test would
    // be green against a different reason than the bug.
    const regressed = parseKnowledge(modelMarkdown)
    const regressedField = (regressed.elements.get('Task') as any)?.find(
      (e: any) => e.name === 'Task One',
    )
    expect(regressedField).toBeDefined()
    regressedField.fields['assignee'] = 'Renamed Task Two'
    expect(validateElementFieldReferences(regressed, templateConcepts).map((d) => d.code)).toEqual([
      'ADDRESS_MALFORMED',
    ])
  })

  it('a relationship target that is an address survives the rename unchanged', () => {
    const modelMarkdown = `---
specification_version: "V_0-3-0"
level: 3
knowledge_version: "V_1-0-0"
title: "Relationship Model"
---

# NN Task

## NN Task: Task One
description:: First task

## NN Task: Task Two
description:: Second task
`

    const model = parseKnowledge(modelMarkdown)
    const taskOne = model.elements.get('Task')?.find((e) => e.name === 'Task One') as any
    expect(taskOne).toBeDefined()
    expect(model.elements.get('Task')?.find((e) => e.name === 'Task Two')).toBeDefined()

    // Attach relationships before the rename; `applyMutation` works on a deep
    // clone, so the result is read back from the model after the call.
    taskOne.relationships = [{ target: '@task-two', kind: 'blocks' }]

    const result = applyMutation(model, 'rename_element', {
      conceptName: 'Task',
      elementName: 'Task Two',
      newName: 'Renamed Task Two',
    })

    expect(result.success).toBe(true)
    expect(taskOne.relationships[0].target).toBe('@task-two')

    // A relationship that lives on the RENAMED element and targets the renamed
    // element by bare name: the only path that exercises the display rewrite.
    const renamed = model.elements.get('Task')?.find((e) => e.name === 'Renamed Task Two') as any
    renamed.relationships = [
      { target: '@other-task', kind: 'blocks' },
      { target: 'Renamed Task Two', kind: 'blocks' },
    ]
    const secondRun = applyMutation(model, 'rename_element', {
      conceptName: 'Task',
      elementName: 'Renamed Task Two',
      newName: 'Renamed Again',
    })
    expect(secondRun.success).toBe(true)
    const twice = model.elements.get('Task')?.find((e) => e.name === 'Renamed Again') as any
    expect(twice.relationships).toEqual([
      { target: '@other-task', kind: 'blocks' },
      { target: 'Renamed Again', kind: 'blocks' },
    ])
    expect(taskOne.relationships).toEqual([{ target: '@task-two', kind: 'blocks' }])
  })

  it('schema-aware rename: a plain slug-matching string field is NOT rewritten', () => {
    const modelMarkdown = `---
specification_version: "V_0-3-0"
level: 3
knowledge_version: "V_1-0-0"
title: "Cost Model"
---

# NN Finance

## NN Finance: Cost
category:: cost
parent_cost:: [[Cost]]
`

    const financeSchema: BlueprintSchema = {
      concepts: [
        {
          name: 'Finance',
          type: 'text',
          fields: [
            { name: 'category', type: 'string' },
            { name: 'parent_cost', type: 'reference' },
          ],
        },
      ],
      markers: [],
      matrices: [],
      taxonomy: [],
    }

    const model = parseKnowledge(modelMarkdown)
    const result = applyMutation(
      model,
      'rename_element',
      {
        conceptName: 'Finance',
        elementName: 'Cost',
        newName: 'Expense',
      },
      financeSchema,
    )

    expect(result.success).toBe(true)
    const cost = model.elements.get('Finance')?.find((e) => e.name === 'Expense')
    expect(cost).toBeDefined()
    expect(cost?.fields['category']).toBe('cost')
    expect(cost?.fields['parent_cost']).toBe('[[Expense]]')
  })

  it('rename targeted by SLUG rewrites references via the display name (D1 slug-targeting)', () => {
    const modelMarkdown = `---
specification_version: "V_0-3-0"
level: 3
knowledge_version: "V_1-0-0"
title: "Slug Rename Model"
---

# NN Task

## NN Task: Task Two
slug:: task-two-slug
description:: Second task

## NN Task: Task One
description:: References [[Task Two]] here
`

    const taskSchema: BlueprintSchema = {
      concepts: [
        {
          name: 'Task',
          type: 'text',
          fields: [{ name: 'description', type: 'markdown_inline' }],
        },
      ],
      markers: [],
      matrices: [],
      taxonomy: [],
    }

    const model = parseKnowledge(modelMarkdown)
    const result = applyMutation(
      model,
      'rename_element',
      {
        conceptName: 'Task',
        elementName: 'task-two-slug',
        newName: 'Renamed Task Two',
      },
      taskSchema,
    )

    expect(result.success).toBe(true)
    const renamed = model.elements.get('Task')?.find((e) => e.name === 'Renamed Task Two')
    expect(renamed).toBeDefined()
    expect(renamed?.slug).toBe('task-two-slug')
    const taskOne = model.elements.get('Task')?.find((e) => e.name === 'Task One')
    expect(taskOne?.fields['description']).toBe('References [[Renamed Task Two]] here')
  })
})
