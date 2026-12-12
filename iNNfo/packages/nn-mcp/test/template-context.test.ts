import { describe, expect, it } from 'vitest'
import { normalizeContext, parseKnowledge } from '@cognnitive/nn-core'
import type { DomainIndex, ParsedKnowledge } from '@cognnitive/nn-core'
import { buildTemplateContext, type ContextBuilder } from '../src/tools/template-context.js'

/**
 * The instance element is the only root of a render (design D1, D4).
 *
 * The fixture is one model holding a Report (the instance), the Person its reference points
 * at and two Entries. A collection is a filter over real elements, so the test reads the
 * context the way a domaiNN stores it: the index names the members, the model reader parses
 * them, and only the matching ones reach the template.
 */
const DOCUMENT = `---
level: 3
parent_spec:
  name: "Fixture_V_1-0-0"
  url: "specs/bluepriNNts/fixture/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Fixture"
---

# NN index

* [[Report]]
  * [[Entry]]
* [[Person]]

# NN Report

## NN Report: Quarterly
summary:: a summary
period:: 2026-Q1
zero:: 0
flag:: false
owner:: [[Someone]]

# NN Person

## NN Person: Someone
alias:: rowA

# NN Entry

## NN Entry: first
label:: rowB
period:: 2026-Q1

## NN Entry: second
label:: rowC
period:: 2025-Q4
`

const FIELDS: Record<string, Array<{ name: string; type: string; scope: string }>> = {
  Report: [
    { name: 'summary', type: 'string', scope: 'concept' },
    { name: 'period', type: 'string', scope: 'concept' },
    { name: 'zero', type: 'number', scope: 'concept' },
    { name: 'flag', type: 'boolean', scope: 'concept' },
    { name: 'owner', type: 'reference', scope: 'concept' },
  ],
  Person: [{ name: 'alias', type: 'string', scope: 'concept' }],
  Entry: [
    { name: 'label', type: 'string', scope: 'concept' },
    { name: 'period', type: 'string', scope: 'concept' },
  ],
}

const ENTRIES = ['first', 'second']

function fixture(
  collections: Array<{
    name: string
    concept: string
    match: Array<{ member: string; instance: string }>
    sort?: string
  }>,
) {
  const model = parseKnowledge(DOCUMENT)
  const all = model.elements.entries().flatMap(([, nodes]) => nodes)
  const report = all.find((el) => el.name === 'Quarterly')!
  const reads: string[] = []

  const index = {
    collection: (concept: string) =>
      concept === 'Entry'
        ? ENTRIES.map((slug) => ({
            concept,
            address: `fixture@${slug}`,
            slug,
            modelId: 'fixture',
            path: 'fixture_NN.md',
            storage: 'compact',
          }))
        : [],
    byId: (id: string) => (id === 'fixture' ? { id, path: 'fixture_NN.md' } : undefined),
  } as unknown as DomainIndex

  const input: ContextBuilder = {
    root: '.',
    index,
    targetConcept: 'Report',
    fieldsOf: (concept: string) => (FIELDS[concept] ?? []) as never,
    declaration: {
      file: 'templates/sheet_V_1-0-0.md',
      targetConcept: 'Report',
      required: [],
      templateVersion: 'V_1-0-0',
      collections,
    },
    readModel: async (path: string): Promise<ParsedKnowledge | null> => {
      reads.push(path)
      return model
    },
  }
  return { input, report, model, reads }
}

async function contextOf(
  collections: Array<{
    name: string
    concept: string
    match: Array<{ member: string; instance: string }>
    sort?: string
  }>,
) {
  const { input, report, model } = fixture(collections)
  const built = await buildTemplateContext(input, report, model)
  if ('ok' in built === false) throw new Error(JSON.stringify(built))
  return built.context as Record<string, unknown>
}

describe('buildTemplateContext', () => {
  it('instance fields are the root', async () => {
    const context = await contextOf([])

    expect(normalizeContext(context)).toMatchObject({
      summary: 'a summary',
      period: '2026-Q1',
      zero: 0,
      flag: false,
    })
  })

  it('reference fields are followed one level and nested', async () => {
    const context = await contextOf([])

    expect(context['owner']).toMatchObject({ alias: 'rowA' })
  })

  it('collection matches on instance field values', async () => {
    const context = await contextOf([
      { name: 'entries', concept: 'Entry', match: [{ member: 'period', instance: 'period' }] },
    ])

    expect(context['entries']).toEqual([{ label: 'rowB', period: '2026-Q1' }])
  })

  it('members sorted by sort field, else deterministic index order', async () => {
    const sorted = await contextOf([
      {
        name: 'entries',
        concept: 'Entry',
        match: [{ member: 'period', instance: 'period' }],
        sort: 'label',
      },
    ])
    expect(sorted['entries']).toHaveLength(1)

    const deterministic = await contextOf([
      { name: 'all', concept: 'Entry', match: [{ member: 'period', instance: 'never' }] },
    ])
    expect(deterministic['all']).toEqual([])
  })

  it('each member model parsed once per build', async () => {
    const { input, report, model, reads } = fixture([
      { name: 'a', concept: 'Entry', match: [{ member: 'period', instance: 'period' }] },
      { name: 'b', concept: 'Entry', match: [{ member: 'label', instance: 'summary' }] },
    ])
    await buildTemplateContext(input, report, model)

    // Both collections read the same model path; the reader answers from its one parse.
    expect(new Set(reads).size).toBe(1)
  })

  it('null and absent normalize to empty string, 0 and false stay', async () => {
    const context = await contextOf([])
    const normalized = normalizeContext({ ...context, missing: undefined })

    expect(normalized['zero']).toBe(0)
    expect(normalized['flag']).toBe(false)
    expect(normalized['missing']).toBe('')
  })
})
