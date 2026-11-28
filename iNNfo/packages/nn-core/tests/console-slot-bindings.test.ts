import { describe, it, expect } from 'vitest'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { buildConsoleSchemaSlot, bindSlotEntries, resolveConsoleSchema } from '../src/index.js'
import type { ConsoleSlotBinding } from '../src/index.js'

/**
 * The folder the bluepriNNt packages live in (`<root>/specs/bluepriNNts`), so a blueprint
 * resolves from the checkout and never from the machine's install: a CI runner has no
 * `~/.agents/bluepriNNts`, and the canonical registry does not carry `coNNtent`, so relying on
 * either would pass on a developer machine and fail there.
 */
const blueprintsRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..', 'iNNfo')

/** A `globalDir` with no packages, so the install tier cannot stand in for the checkout. */
const emptyInstall = resolve(blueprintsRoot, '..', 'no-installed-bluepriNNts')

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

/**
 * The floor: a blueprint's own `procedures/` folder is where a run resolves a definition the
 * domaiNN does not override. The console must bind against those definitions, or a procedure
 * shipped by a package would report no binding at all.
 */
describe('a blueprint procedure binds against its package floor', () => {
  it('resolves the slot bindings of a procedure shipped by a package', async () => {
    const res = await resolveConsoleSchema({
      rootDir: blueprintsRoot,
      parentName: 'coNNtent',
      parentUrl: undefined,
      globalDir: emptyInstall,
    })

    // The package's own folder supplies the definition a run would resolve.
    const usage = res.procedures.find((p) => p.id === 'usage')
    expect(usage?.def).toBeDefined()
    expect(usage?.def?.doc).toBe('procedures/usage_procedures_NN.md')
  })

  it('carries the definition of a procedure that declares slots', async () => {
    const res = await resolveConsoleSchema({
      rootDir: blueprintsRoot,
      parentName: 'coNNtent',
      parentUrl: undefined,
      globalDir: emptyInstall,
    })

    const visuals = res.procedures.find((p) => p.id === 'draft-scene-visuals')
    expect(visuals?.def?.slots.map((s) => s.name)).toEqual(
      expect.arrayContaining(['series_profile', 'presenter_recipe']),
    )
  })

  it('answers a package it cannot read with no definitions rather than a guess', async () => {
    // A blueprint name that resolves nowhere: the listing answers, and no definition is
    // invented for an entry no package ships.
    const res = await resolveConsoleSchema({
      rootDir: blueprintsRoot,
      parentName: 'no-such-blueprint-anywhere',
      parentUrl: undefined,
      globalDir: emptyInstall,
    })

    expect(res.procedures).toEqual([])
  })
})
