import { describe, it, expect } from 'vitest'
import { parseKnowledge, serializeKnowledge } from '../../src/parser/index.js'
import { applyMutation } from '../../src/mutate.js'
import { checkRemovedMarkerConstructs } from '../../src/validator/removed-constructs.js'
import { mutationArgsForChange } from '../../src/changeset/engine/change-args.js'

// Spec: markers-removed-diagnostic — "A full remediation is expressible as one
// changeset". The nn-innfo recipe re-expresses a legacy document as ordinary
// `tags`/Field values plus `remove_matrix`; after applying it, the document
// carries no marker construct and validates clean.
function legacyModel() {
  return parseKnowledge(`---
spec_version: "V_0-4-0"
level: 3
knowledge_version: "V_0-1-0"
title: "Legacy Model"
---

# NN Initiative

## NN Initiative: Alpha
  slug:: alpha
  priority:: high

# NN matrices: item-markers matrix
| marker \\\\ element | Alpha |
| :--- | :---: |
| priority | X |
`)
}

describe('Recipe: MARKERS_REMOVED is expressible as one changeset', () => {
  it('reports the legacy construct before remediation', () => {
    expect(checkRemovedMarkerConstructs(legacyModel()).length).toBeGreaterThan(0)
  })

  it('update_concept_field + remove_matrix clears the diagnostic and validates clean', () => {
    const model = legacyModel()

    const conceptField = applyMutation(model, 'update_concept_field', {
      conceptName: 'Initiative',
      fieldName: 'tags',
      value: '[core]',
    })
    expect(conceptField.success).toBe(true)

    const dropMatrix = applyMutation(model, 'remove_matrix', { matrixName: 'item-markers matrix' })
    expect(dropMatrix.success).toBe(true)

    // The serialized document now carries no marker construct: it re-parses and
    // validates clean.
    const serialized = serializeKnowledge(model)
    expect(serialized).toContain('tags:: [core]')
    expect(serialized).not.toContain('item-markers matrix')
    expect(checkRemovedMarkerConstructs(parseKnowledge(serialized))).toHaveLength(0)
  })
})

// #1350 — a valued marker cell with no field carrying it is user data. The diagnostic
// names it before a changeset is proposed; `remove_matrix` refuses to discard it
// unless the change states the loss.
function valuedModel(elementLines: string[] = []) {
  return parseKnowledge(`---
spec_version: "V_0-4-0"
level: 3
knowledge_version: "V_0-1-0"
title: "Valued Model"
---

# NN Initiative

## NN Initiative: Alpha
  slug:: alpha
${elementLines.join('\n')}

# NN matrices: item-markers matrix
| marker \\ element | Alpha |
| :--- | :---: |
| priority | 7 |
| core | X |
`)
}

describe('#1350: remove_matrix never drops a valued marker cell silently', () => {
  it('MARKERS_REMOVED meta lists the valued cells no field carries', () => {
    const [diag] = checkRemovedMarkerConstructs(valuedModel())
    expect(diag.meta?.unexpressibleCells).toEqual([
      { concept: 'Initiative', element: 'Alpha', column: 'priority', value: '7' },
    ])
  })

  it('meta.unexpressibleCells is empty for flag cells and for a value already carried as a field', () => {
    expect(checkRemovedMarkerConstructs(legacyModel())[0].meta?.unexpressibleCells).toEqual([])
    expect(
      checkRemovedMarkerConstructs(valuedModel(['  priority:: 7']))[0].meta?.unexpressibleCells,
    ).toEqual([])
  })

  it('reads the canonical Item \ Marker orientation (rows are items, columns are markers)', () => {
    const model = parseKnowledge(`---
spec_version: "V_0-4-0"
level: 3
knowledge_version: "V_0-1-0"
title: "Canonical"
---

# NN Initiative

## NN Initiative: Alpha
  slug:: alpha

# NN matrices: item-markers matrix
| Item \\ Marker | priority | weight |
| :--- | :---: | :---: |
| Alpha | ! | 80 |
`)
    expect(checkRemovedMarkerConstructs(model)[0].meta?.unexpressibleCells).toEqual([
      { concept: 'Initiative', element: 'Alpha', column: 'weight', value: '80' },
    ])
  })

  it('refuses without an override and names every cell', () => {
    const model = valuedModel()
    const res = applyMutation(model, 'remove_matrix', { matrixName: 'item-markers matrix' })
    expect(res.success).toBe(false)
    expect(res.errors?.[0].message).toContain('DATA_LOSS_REFUSED')
    expect(res.errors?.[0].message).toContain('Initiative.Alpha.priority = 7')
    // Refused: the matrix is still there.
    expect(model.matrices.some((m) => m.name === 'item-markers matrix')).toBe(true)
  })

  it('refuses a bare `allowDataLoss: true` that gives no reason', () => {
    const res = applyMutation(valuedModel(), 'remove_matrix', {
      matrixName: 'item-markers matrix',
      allowDataLoss: true,
    })
    expect(res.success).toBe(false)
    expect(res.errors?.[0].message).toContain('DATA_LOSS_REFUSED')
  })

  it('succeeds with a stated reason and reports the discarded cells', () => {
    const model = valuedModel()
    const res = applyMutation(model, 'remove_matrix', {
      matrixName: 'item-markers matrix',
      allowDataLoss: 'priority scores were never used',
    })
    expect(res.success).toBe(true)
    expect(res.droppedCells).toEqual([
      { concept: 'Initiative', element: 'Alpha', column: 'priority', value: '7' },
    ])
    expect(model.matrices.some((m) => m.name === 'item-markers matrix')).toBe(false)
  })

  it('still removes cleanly once the value is carried as a field', () => {
    const model = valuedModel(['  priority:: 7'])
    const res = applyMutation(model, 'remove_matrix', { matrixName: 'item-markers matrix' })
    expect(res.success).toBe(true)
    expect(res.droppedCells).toBeUndefined()
  })

  it('does not inspect a matrix that is not an item-markers matrix', () => {
    const model = parseKnowledge(`---
spec_version: "V_0-4-0"
level: 3
knowledge_version: "V_0-1-0"
title: "Other"
---

# NN Initiative

## NN Initiative: Alpha
  slug:: alpha

# NN matrices: scores
| Initiative \\ Initiative | Alpha |
| :--- | :---: |
| Alpha | 7 |
`)
    expect(applyMutation(model, 'remove_matrix', { matrixName: 'scores' }).success).toBe(true)
  })

  it('a remove_matrix change carries its stated reason (to) as allowDataLoss', () => {
    const base = {
      id: 'c-01',
      op: 'remove_matrix' as const,
      target: 'valued@matrix:item-markers matrix',
    }
    const model = valuedModel()
    const refused = mutationArgsForChange(base, model)
    expect(refused.allowDataLoss).toBeUndefined()
    expect(applyMutation(valuedModel(), 'remove_matrix', refused).success).toBe(false)

    const args = mutationArgsForChange({ ...base, to: 'scores were never used' }, model)
    expect(args.allowDataLoss).toBe('scores were never used')
    expect(applyMutation(model, 'remove_matrix', args).success).toBe(true)
  })
})
