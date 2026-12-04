import { describe, it, expect } from 'vitest'
import {
  buildDeclaredTransitions,
  getCanonicalSpecContent,
  resolveBlueprintSchema,
} from '../../src/index.js'
import { partitionChangeset } from '../../src/changeset/conflicts.js'
import type { ChangeItem } from '../../src/changeset/types.js'
import type { ParsedKnowledge } from '../../src/types/index.js'

/**
 * Decision D7 (2026-11-27 core-blueprint review): the executions blueprint declares ONE
 * `status` field, read by both `Step Run` and `Run Artifact`. This suite proves the real
 * apply engine refuses a write that takes an edge belonging to the other concept's
 * lifecycle, rather than only asserting the declaration in isolation.
 *
 * No mocks: the of-concept lookup comes from the real shipped blueprint content through
 * `getCanonicalSpecContent`, and the decision comes from `partitionChangeset`.
 */

const RUN_SLUG = 'executions-d7-run'

type ElementMap = Record<string, Record<string, Record<string, unknown>>>

/** A run model with one row per concept, shaped as `parseKnowledge` returns it. */
function createRunModel(rows: ElementMap): ParsedKnowledge {
  const elements = new Map<
    string,
    Array<{
      type: string
      name: string
      slug?: string
      fields: Record<string, unknown>
      markers: Record<string, unknown>
      description?: string
    }>
  >()
  for (const [conceptName, elMap] of Object.entries(rows)) {
    elements.set(
      conceptName,
      Object.entries(elMap).map(([name, fields]) => ({
        type: conceptName,
        name,
        slug: name.toLowerCase(),
        fields,
        markers: {},
        description: '',
      })),
    )
  }
  return {
    frontmatter: {
      knowledge_slug: RUN_SLUG,
      knowledge_version: 'V_0-1-0',
      parent_blueprint: 'executions',
      blueprint_version: 'V_0-7-4',
    },
    rawFrontmatter: {},
    elements,
    taxonomy: [],
    matrices: [],
    rawSections: [],
    footnotes: [],
  }
}

function runModel(): ParsedKnowledge {
  return createRunModel({
    'Step Run': {
      'Build step': { status: 'active', attempt: '1' },
      'Loop step': { status: 'done', attempt: '1' },
    },
    'Run Artifact': {
      Report: { status: 'produced', kind: 'file' },
      Draft: { status: 'validated', kind: 'file' },
    },
  })
}

/** One `update_field` writing `status` on a row of `concept`. */
function statusWrite(
  id: string,
  concept: string,
  rowSlug: string,
  to: string,
  from?: string,
): ChangeItem {
  return {
    id,
    op: 'update_field',
    target: `${RUN_SLUG}@${rowSlug}&status`,
    concept,
    to,
    ...(from !== undefined ? { from } : {}),
  } as ChangeItem
}

/** One `add_element` creating a row of `concept` with an initial `status`. */
function statusOnCreate(id: string, concept: string, rowSlug: string, status: string): ChangeItem {
  return {
    id,
    op: 'add_element',
    target: `${RUN_SLUG}@${rowSlug}`,
    concept,
    to: JSON.stringify({ status }),
  } as ChangeItem
}

async function decide(changes: ChangeItem[]) {
  const content = getCanonicalSpecContent('executions')!
  const { schema } = resolveBlueprintSchema(content, () => null)
  const declaredTransitions = buildDeclaredTransitions(schema.concepts)
  const models = new Map([[RUN_SLUG, runModel()]])
  return partitionChangeset(
    changes,
    models,
    undefined,
    undefined,
    undefined,
    undefined,
    declaredTransitions,
  )
}

describe('Executions D7: the real apply engine keeps the two status lifecycles apart', () => {
  it('refuses a Run Artifact taking a Step Run-only edge', async () => {
    // `active` exists only in Step Run's lifecycle: a Run Artifact has no such state.
    const result = await decide([statusWrite('c1', 'Run Artifact', 'report', 'active')])
    expect(result.conflictedSubset.map((c) => c.id)).toEqual(['c1'])
    expect(result.conflictDiagnostics.get('c1')?.code).toBe('TRANSITION_NOT_ALLOWED')
    expect(result.cleanSubset.map((c) => c.id)).toEqual([])
  })

  it('refuses a Step Run taking a Run Artifact-only edge', async () => {
    // `produced` exists only in Run Artifact's lifecycle.
    const result = await decide([statusWrite('c1', 'Build step', 'build step', 'produced')])
    expect(result.conflictedSubset.map((c) => c.id)).toEqual(['c1'])
    expect(result.conflictDiagnostics.get('c1')?.code).toBe('TRANSITION_NOT_ALLOWED')
  })

  it('refuses the shared initial-state mix-up in both directions', async () => {
    // The pre-D7 declaration read `"": ["pending", "expected"]`, so either concept could
    // legally START on the other's initial state, and from there walk the whole foreign
    // lifecycle. Both directions are checked on create (the unset -> value edge) and on
    // an ordinary update.
    const stepStartsExpected = await decide([
      statusOnCreate('c1', 'Step Run', 'new step', 'expected'),
    ])
    expect(stepStartsExpected.conflictDiagnostics.get('c1')?.code).toBe('TRANSITION_NOT_ALLOWED')
    expect(stepStartsExpected.cleanSubset).toEqual([])

    const artifactStartsPending = await decide([
      statusOnCreate('c1', 'Run Artifact', 'new artifact', 'pending'),
    ])
    expect(artifactStartsPending.conflictDiagnostics.get('c1')?.code).toBe('TRANSITION_NOT_ALLOWED')
    expect(artifactStartsPending.cleanSubset).toEqual([])

    const artifactToStepState = await decide([
      statusWrite('c1', 'Run Artifact', 'report', 'pending'),
    ])
    expect(artifactToStepState.conflictDiagnostics.get('c1')?.code).toBe('TRANSITION_NOT_ALLOWED')

    const stepToArtifactState = await decide([
      statusWrite('c1', 'Build step', 'build step', 'expected'),
    ])
    expect(stepToArtifactState.conflictDiagnostics.get('c1')?.code).toBe('TRANSITION_NOT_ALLOWED')
  })

  it('admits each concept initial state only from unset', async () => {
    const stepPending = await decide([statusOnCreate('c1', 'Step Run', 'new step', 'pending')])
    expect(stepPending.conflictedSubset).toEqual([])

    const artifactExpected = await decide([
      statusOnCreate('c1', 'Run Artifact', 'new artifact', 'expected'),
    ])
    expect(artifactExpected.conflictedSubset).toEqual([])
  })

  it('keeps the loop reset and the artifact revalidation edges', async () => {
    const loopReset = await decide([statusWrite('c1', 'Loop step', 'loop step', 'pending', 'done')])
    expect(loopReset.conflictedSubset).toEqual([])
    expect(loopReset.cleanSubset.map((c) => c.id)).toEqual(['c1'])

    const revalidated = await decide([
      statusWrite('c1', 'Run Artifact', 'draft', 'produced', 'validated'),
    ])
    expect(revalidated.conflictedSubset).toEqual([])
    expect(revalidated.cleanSubset.map((c) => c.id)).toEqual(['c1'])
  })

  it('still admits each concept own declared edges', async () => {
    const stepDone = await decide([statusWrite('c1', 'Build step', 'build step', 'done', 'active')])
    expect(stepDone.conflictedSubset).toEqual([])

    const artifactValidated = await decide([
      statusWrite('c1', 'Run Artifact', 'report', 'validated', 'produced'),
    ])
    expect(artifactValidated.conflictedSubset).toEqual([])
  })
})
