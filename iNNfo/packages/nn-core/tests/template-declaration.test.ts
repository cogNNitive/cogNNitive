import { describe, expect, it } from 'vitest'

import { parseKnowledge } from '../src/parser/index'
import {
  parseMatchPairs,
  parseTemplateDeclaration,
  templateCollectionsOf,
  templateDeclarationDiagnostics,
} from '../src/template/declaration'
import { validateKnowledge } from '../src/validator/index'
import type { ElementNode, SpecDocument } from '../src/types/index'

const HEADER = `---
level: 3
parent_spec:
  name: "artifacts_V_0-6-0"
  url: "https://example.invalid/artifacts/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Fixture catalog"
---

# NN index

* [[Template]]

# NN Template
`

/** Every `Template` element of a fixture document, as the real parser hands them back. */
function templateElements(markdown: string): { elements: ElementNode[]; all: ElementNode[] } {
  const parsed = parseKnowledge(markdown)
  const all = parsed.elements.entries().flatMap(([, nodes]) => nodes)
  return { elements: all.filter((el) => el.type.toLowerCase() === 'template'), all }
}

function ok(result: ReturnType<typeof parseTemplateDeclaration>) {
  if (Array.isArray(result)) {
    throw new Error('expected a declaration, got diagnostics: ' + JSON.stringify(result))
  }
  return result
}

function problems(markdown: string) {
  const { elements, all } = templateElements(markdown)
  expect(elements).toHaveLength(1)
  return parseTemplateDeclaration(elements[0]!, all) as Array<{ code: string; message: string }>
}

describe('parseTemplateDeclaration', () => {
  it('parses a template with two collections', () => {
    const { elements, all } = templateElements(`${HEADER}
## NN Template: Two Lists
file:: templates/two_lists_V_1-0-0.md
target_concept:: Report
required:: [summary, period]
template_version:: V_1-0-0

### NN Collection: first
concept:: Entry
match:: period = period, region = region_code
sort:: label

### NN Collection: second
concept:: Note
match:: report = ref
`)

    expect(parseTemplateDeclaration(elements[0]!, all)).toEqual({
      file: 'templates/two_lists_V_1-0-0.md',
      targetConcept: 'Report',
      required: ['summary', 'period'],
      templateVersion: 'V_1-0-0',
      collections: [
        {
          name: 'first',
          concept: 'Entry',
          match: [
            { member: 'period', instance: 'period' },
            { member: 'region', instance: 'region_code' },
          ],
          sort: 'label',
        },
        {
          name: 'second',
          concept: 'Note',
          match: [{ member: 'report', instance: 'ref' }],
        },
      ],
    })
  })

  it('collection children are found by heading, never by another template', () => {
    const { elements, all } = templateElements(`${HEADER}
## NN Template: Host
file:: templates/host_V_1-0-0.md
target_concept:: Report
template_version:: V_1-0-0

### NN Collection: own
concept:: Entry
match:: period = period

## NN Template: Neighbour
file:: templates/neighbour_V_1-0-0.md
target_concept:: Report
template_version:: V_1-0-0

### NN Collection: theirs
concept:: Note
match:: report = ref
`)

    const [host, neighbour] = elements
    expect(templateCollectionsOf(all, host!).map((el) => el.name)).toEqual(['own'])
    expect(templateCollectionsOf(all, neighbour!).map((el) => el.name)).toEqual(['theirs'])
    expect(ok(parseTemplateDeclaration(host!, all)).collections.map((c) => c.name)).toEqual(['own'])
    expect(ok(parseTemplateDeclaration(neighbour!, all)).collections.map((c) => c.name)).toEqual([
      'theirs',
    ])
  })

  it('match pairs are split structurally, values with & and = intact', () => {
    // A pair splits on the FIRST `=` only: punctuation on either side survives untouched.
    expect(parseMatchPairs('label = answer')).toEqual([{ member: 'label', instance: 'answer' }])
    expect(parseMatchPairs('label = range')).toEqual([{ member: 'label', instance: 'range' }])

    const { elements, all } = templateElements(`${HEADER}
## NN Template: Punctuation
file:: templates/punctuation_V_1-0-0.md
target_concept:: Report
template_version:: V_1-0-0

### NN Collection: rows
concept:: Entry
match:: label = answer
`)

    expect(ok(parseTemplateDeclaration(elements[0]!, all)).collections[0]!.match).toEqual([
      { member: 'label', instance: 'answer' },
    ])
  })

  it('missing target_concept is an error', () => {
    const found = problems(`${HEADER}
## NN Template: No Target
file:: templates/no_target_V_1-0-0.md
template_version:: V_1-0-0
`)

    expect(found).toHaveLength(1)
    expect(found[0]!.code).toBe('TEMPLATE_TARGET_CONCEPT_MISSING')
    expect(found[0]!.message).toContain('No Target')
  })

  it('a collection whose pair has no instance side is an error', () => {
    const found = problems(`${HEADER}
## NN Template: Loose Match
file:: templates/loose_V_1-0-0.md
target_concept:: Report
template_version:: V_1-0-0

### NN Collection: rows
concept:: Entry
match:: label
`)

    expect(found.map((p) => p.code)).toEqual(['TEMPLATE_COLLECTION_MATCH_INVALID'])
  })

  it('a complete declaration reports no diagnostics', () => {
    const { elements, all } = templateElements(`${HEADER}
## NN Template: Complete
file:: templates/complete_V_1-0-0.md
target_concept:: Report
required:: [summary]
template_version:: V_1-0-0
`)

    expect(templateDeclarationDiagnostics(elements[0]!, all)).toEqual([])
    expect(ok(parseTemplateDeclaration(elements[0]!, all)).required).toEqual(['summary'])
  })
})

/**
 * A catalog bluepriNNt that declares the `Template` and `Collection` Concepts and nests
 * `Collection` in `Template`, as the shipped Artifacts bluepriNNt does. It is a fixture,
 * not the shipped spec: the rules under test are the parser's.
 */
const BLUEPRINT = `---
spec_version: "V_0-1-0"
level: 2
parent_spec:
  name: "iNNfo_V_0-6-0"
  url: "https://example.invalid/iNNfo_V_0-6-0_NN.md"
blueprint_version: "V_0-1-0"
title: "Fixture Catalog"
nature:
  structure: catalog
  ownership: authored
  role: catalog
---

# NN index

* [[Template]]
  * [[Collection]]

# NN Concept Definition

## NN Concept Definition: Template
type:: list

## NN Concept Definition: Collection
type:: list

# NN Field Definition

## NN Field Definition: file
concept:: Template
type:: string

## NN Field Definition: target_concept
concept:: Template
type:: string

## NN Field Definition: required
concept:: Template
type:: string

## NN Field Definition: template_version
concept:: Template
type:: string

## NN Field Definition: concept
concept:: Collection
type:: string

## NN Field Definition: match
concept:: Collection
type:: string

## NN Field Definition: sort
concept:: Collection
type:: string
`

function spec(content: string): SpecDocument {
  return {
    name: 'fixture_V_0-1-0',
    rawContent: content,
    frontmatter: parseKnowledge(content).frontmatter,
  } as unknown as SpecDocument
}

function validate(markdown: string) {
  return validateKnowledge(parseKnowledge(markdown), spec(BLUEPRINT), spec(BLUEPRINT))
}

describe('check_domain reports a broken template declaration', () => {
  it('missing target_concept is an error naming the template', () => {
    const result = validate(`${HEADER}
## NN Template: No Target
file:: templates/no_target_V_1-0-0.md
template_version:: V_1-0-0
`)

    const errors = result.errors.filter((e) => String(e.code ?? '').startsWith('TEMPLATE_'))
    expect(errors).toHaveLength(1)
    expect(errors[0]!.code).toBe('TEMPLATE_TARGET_CONCEPT_MISSING')
    expect(errors[0]!.path).toBe('No Target')
    expect(errors[0]!.message).toContain('No Target')
  })

  it('a declared template without diagnostics is silent', () => {
    const result = validate(`${HEADER}
## NN Template: Complete
file:: templates/complete_V_1-0-0.md
target_concept:: Report
required:: [summary]
template_version:: V_1-0-0

### NN Collection: rows
concept:: Entry
match:: label = answer
`)

    expect(result.errors).toEqual([])
    expect(result.warnings.filter((w) => String(w.code ?? '').startsWith('TEMPLATE_'))).toEqual([])
  })
})
