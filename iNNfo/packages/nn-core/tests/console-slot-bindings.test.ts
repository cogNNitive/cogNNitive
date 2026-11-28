import { describe, it, expect } from 'vitest'
import { buildConsoleSchemaSlot, bindSlotEntries } from '../src/index.js'
import type { ConsoleSlotBinding } from '../src/index.js'

/**
 * `procedure-slot-navigation` — console-payload-builder.
 *
 * The payload must carry, for each procedure entry, the resolved `binding` of every
 * slot that has one, and every binding whose value is a procedure reference must name
 * a target that is addressable as an entry.
 */
describe('procedure entries carry their slot bindings', () => {
  const declaration = { name: 'post_step', kind: 'value', required: false }

  const bindings: Record<string, ConsoleSlotBinding> = {
    post_step: {
      value: { procedure: 'audit' },
      from: { scope: 'root', doc: 'values_NN.md' },
      shadowed: [],
    },
  }

  it('an entry carries a bound slot beside its declaration', () => {
    const [entry] = bindSlotEntries(
      [{ id: 'draft-visuals', name: 'Draft visuals', path: 'procedures/draft_NN.md' }],
      [{ path: 'procedures/draft_NN.md', slots: [declaration], bindings }],
    )

    expect(entry.slots).toEqual([
      { name: 'post_step', kind: 'value', required: false, binding: { procedure: 'audit' } },
    ])
  })

  it('an uncoupled slot stays a declaration with no binding', () => {
    const [entry] = bindSlotEntries(
      [{ id: 'draft-visuals', name: 'Draft visuals', path: 'procedures/draft_NN.md' }],
      [{ path: 'procedures/draft_NN.md', slots: [declaration], bindings: {} }],
    )

    expect(entry.slots).toEqual([declaration])
    expect(entry.slots[0]).not.toHaveProperty('binding')
  })

  it('names the target entry when a binding points at a procedure', () => {
    const [entry] = bindSlotEntries(
      [
        { id: 'draft-visuals', name: 'Draft visuals', path: 'procedures/draft_NN.md' },
        // The target is a linked stepper no run names: it must still become an entry.
        { id: 'audit', name: 'Audit', path: 'procedures/audit_procedures_NN.md' },
      ],
      [
        { path: 'procedures/draft_NN.md', slots: [declaration], bindings },
        { path: 'procedures/audit_procedures_NN.md', slots: [], bindings: {} },
      ],
    )

    expect(entry.slots[0].binding).toEqual({ procedure: 'audit' })
    expect(entry.slots[0].binding_document).toBe('procedures/audit_procedures_NN.md')
  })

  it('keeps the binding and invents no entry when the target cannot be read', () => {
    const [entry] = bindSlotEntries(
      [{ id: 'draft-visuals', name: 'Draft visuals', path: 'procedures/draft_NN.md' }],
      [{ path: 'procedures/draft_NN.md', slots: [declaration], bindings }],
    )

    expect(entry.slots[0].binding).toEqual({ procedure: 'audit' })
    expect(entry.slots[0]).not.toHaveProperty('binding_document')
  })

  it('a non-procedure binding value passes through without a target document', () => {
    const [entry] = bindSlotEntries(
      [{ id: 'p', name: 'P', path: 'procedures/p_NN.md' }],
      [
        {
          path: 'procedures/p_NN.md',
          slots: [declaration],
          bindings: { post_step: { value: 'just text', from: { scope: 'root' }, shadowed: [] } },
        },
      ],
    )

    expect(entry.slots[0].binding).toBe('just text')
    expect(entry.slots[0]).not.toHaveProperty('binding_document')
  })
})

describe('buildConsoleSchemaSlot carries bound procedure entries', () => {
  it('keeps the binding on a procedure entry handed to the slot', () => {
    const slot = buildConsoleSchemaSlot(undefined, undefined, [
      {
        id: 'draft-visuals',
        name: 'Draft visuals',
        path: 'procedures/draft_NN.md',
        slots: [
          { name: 'post_step', kind: 'value', required: false, binding: { procedure: 'audit' } },
        ],
      },
    ])

    expect(slot.procedures[0].slots).toEqual([
      { name: 'post_step', kind: 'value', required: false, binding: { procedure: 'audit' } },
    ])
  })
})
