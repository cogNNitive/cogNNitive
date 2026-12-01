import { describe, it, expect } from 'vitest'
import {
  parseKnowledge,
  serializeKnowledge,
  deriveElementSlugs,
  ElementsMap,
  validateTaxonomyHierarchy,
  validateFormatContent,
} from '../src/index.js'
import { normalizeSingleKnowledge } from '../src/recursiveParser/index.js'

describe('Nested Level-3 Elements (Phase 1)', () => {
  const nestedDoc = `---
spec_version: "V_0-4-0"
level: 3
blueprint_version: V_0-1-0
parent_spec:
  name: "TestLab"
  url: "test/fixtures/testlab/specs/TestLab_V_0-1-0_spec_NN.md"
title: "Sample Nested Script"
---

> [!NOTE]
> This is an **iNNfo document** — a plain-text Markdown file.

# NN Book

## NN Book: Volume 1
slug:: volume-1
title:: "Volume 1: The Beginning"

# NN Chapter

## NN Chapter: Intro Chapter
slug:: intro-chapter
template:: [[talking-head]]
transition:: fade

Welcome to the show everyone.
This is the intro chapter narration.

### NN Passage: Main Presenter
slug:: intro-presenter
type:: presenter
asset:: https://example.com/avatar.png
prompt:: Talking head presenter

### NN Passage: Title Overlay
slug:: intro-title
type:: title
text:: Welcome to CogNNitive

## NN Chapter: Outro Chapter
slug:: outro-chapter
transition:: wipe

Thanks for watching, see you next time!

### NN Passage: Outro Brand
type:: brand
asset:: https://example.com/logo.png
`

  it('parses multi-depth headings and tracks headingDepth and parentElement', () => {
    const parsed = parseKnowledge(nestedDoc)
    const books = parsed.elements.get('Book')
    const chapters = parsed.elements.get('Chapter')
    const passages = parsed.elements.get('Passage')

    expect(books).toBeDefined()
    expect(books!.length).toBe(1)
    expect(books![0].headingDepth).toBe(2)
    expect(books![0].parentElement).toBeUndefined()
    expect(books![0].parentSlug).toBeUndefined()

    expect(chapters).toBeDefined()
    expect(chapters!.length).toBe(2)

    const intro = chapters![0]
    expect(intro.name).toBe('Intro Chapter')
    expect(intro.headingDepth).toBe(2)
    expect(intro.parentElement).toBeUndefined()
    expect(intro.parentSlug).toBeUndefined()
    expect(intro.description).toBe(
      'Welcome to the show everyone.\nThis is the intro chapter narration.',
    )

    expect(passages).toBeDefined()
    expect(passages!.length).toBe(3)

    const passage1 = passages![0]
    expect(passage1.name).toBe('Main Presenter')
    expect(passage1.type).toBe('Passage')
    expect(passage1.headingDepth).toBe(3)
    expect(passage1.parentElement).toEqual({
      concept: 'Chapter',
      name: 'Intro Chapter',
      slug: 'intro-chapter',
    })
    expect(passage1.parentSlug).toBe('intro-chapter')

    const passage2 = passages![1]
    expect(passage2.name).toBe('Title Overlay')
    expect(passage2.type).toBe('Passage')
    expect(passage2.headingDepth).toBe(3)
    expect(passage2.parentElement).toEqual({
      concept: 'Chapter',
      name: 'Intro Chapter',
      slug: 'intro-chapter',
    })
    expect(passage2.parentSlug).toBe('intro-chapter')

    const passage3 = passages![2]
    expect(passage3.name).toBe('Outro Brand')
    expect(passage3.type).toBe('Passage')
    expect(passage3.headingDepth).toBe(3)
    expect(passage3.parentElement).toEqual({
      concept: 'Chapter',
      name: 'Outro Chapter',
      slug: 'outro-chapter',
    })
    expect(passage3.parentSlug).toBe('outro-chapter')
  })

  it('separates parent prose body before the first child heading', () => {
    const parsed = parseKnowledge(nestedDoc)
    const intro = parsed.elements.get('Chapter')![0]
    // The narration should stop cleanly before ### NN Passage: Main Presenter
    expect(intro.description).not.toContain('Main Presenter')
    expect(intro.description).not.toContain('###')
    expect(intro.description).toBe(
      'Welcome to the show everyone.\nThis is the intro chapter narration.',
    )
  })

  it('derives parentSlug from parentElement when parent slug is auto-derived', () => {
    const docWithoutSlugs = `---
spec_version: "V_0-4-0"
level: 3
blueprint_version: V_0-1-0
title: "Script Without Explicit Slugs"
---

# NN Chapter

## NN Chapter: Act One

Narration here.

### NN Passage: Background Passage
type:: background
asset:: bg.jpg
prompt:: Beautiful sunset
`
    const parsed = parseKnowledge(docWithoutSlugs)
    const chapter = parsed.elements.get('Chapter')![0]
    const passage = parsed.elements.get('Passage')![0]

    expect(chapter.slug).toBe('act-one')
    expect(passage.parentElement?.name).toBe('Act One')
    expect(passage.parentElement?.slug).toBe('act-one')
    expect(passage.parentSlug).toBe('act-one')
  })

  it('supports deeper nesting (e.g. depth 4 #### NN)', () => {
    const deepDoc = `---
title: "Deep Nesting"
---

# NN Root

## NN Root: Level 2
### NN Child: Level 3
#### NN Grandchild: Level 4
prop:: value
`
    const parsed = parseKnowledge(deepDoc)
    const grandchild = parsed.elements.get('Grandchild')![0]
    expect(grandchild.headingDepth).toBe(4)
    expect(grandchild.parentElement).toEqual({
      concept: 'Child',
      name: 'Level 3',
      slug: 'level-3',
    })
    expect(grandchild.parentSlug).toBe('level-3')
  })

  it('serializes nested child elements inline under their parent and omits empty top-level child concept section', () => {
    const parsed = parseKnowledge(nestedDoc)
    const serialized = serializeKnowledge(parsed)

    // Child elements should be emitted as ### NN Passage: under ## NN Chapter:
    expect(serialized).toContain('## NN Chapter: Intro Chapter')
    expect(serialized).toContain('### NN Passage: Main Presenter')
    expect(serialized).toContain('### NN Passage: Title Overlay')
    expect(serialized).toContain('## NN Chapter: Outro Chapter')
    expect(serialized).toContain('### NN Passage: Outro Brand')

    // Top-level # NN Passage section should NOT be emitted
    expect(serialized).not.toMatch(/^# NN Passage\b/m)

    // Re-parsing serialized text produces the exact same structure
    const roundTripped = parseKnowledge(serialized)
    expect(roundTripped.elements.get('Passage')?.length).toBe(3)
    expect(roundTripped.elements.get('Passage')![0].parentSlug).toBe('intro-chapter')
    expect(roundTripped.elements.get('Passage')![2].parentSlug).toBe('outro-chapter')
  })

  it('maintains full backward compatibility for flat legacy documents', () => {
    const flatDoc = `---
spec_version: "V_0-4-0"
level: 3
blueprint_version: V_0-1-0
title: "Flat Script"
---

> [!NOTE]
> This is an **iNNfo document** — a plain-text Markdown file. Open it with any text editor; [cogNNitive](https://cognnitive.com/innfo/) shows it in the domain console.

# NN Chapter

## NN Chapter: S1
slug:: s1

Chapter 1 narration.

## NN Chapter: S2
slug:: s2

Chapter 2 narration.

# NN Passage

## NN Passage: L1
slug:: s1-passage1
type:: presenter

## NN Passage: L2
slug:: s2-passage2
type:: title
`
    const parsed = parseKnowledge(flatDoc)
    expect(parsed.elements.get('Chapter')?.length).toBe(2)
    expect(parsed.elements.get('Passage')?.length).toBe(2)

    // Flat passages have undefined parentSlug and parentElement
    for (const l of parsed.elements.get('Passage')!) {
      expect(l.parentSlug).toBeUndefined()
      expect(l.parentElement).toBeUndefined()
      expect(l.headingDepth).toBe(2)
    }

    // Serializing flat document emits separate # NN Passage section
    const serialized = serializeKnowledge(parsed)
    expect(serialized).toContain('# NN Chapter')
    expect(serialized).toContain('## NN Chapter: S1')
    expect(serialized).toContain('# NN Passage')
    expect(serialized).toContain('## NN Passage: L1')
    expect(serialized).toContain('## NN Passage: L2')
  })
})

describe('Nested Level-3 Elements Validator & Graph (Phase 2)', () => {
  const blueprintTaxonomy = [
    { parent: 'Book', child: 'Chapter' },
    { parent: 'Chapter', child: 'Passage' },
  ]

  const templateConcepts = [
    { name: 'Book', type: 'list' as const },
    { name: 'Chapter', type: 'list' as const },
    { name: 'Passage', type: 'list' as const },
  ]

  it('passes validation when nested child element conforms to blueprint taxonomy', () => {
    const validNested = `---
spec_version: "V_0-4-0"
level: 3
blueprint_version: V_0-1-0
title: "Valid Nested"
---

# NN Chapter

## NN Chapter: S1
slug:: s1

### NN Passage: L1
slug:: l1
`
    const parsed = parseKnowledge(validNested)
    const diags = validateTaxonomyHierarchy(parsed, templateConcepts, blueprintTaxonomy)
    const errors = diags.filter((d) => d.severity === 'error')
    expect(errors).toHaveLength(0)
  })

  it('rejects invalid nested child element with INVALID_NESTED_CONCEPT', () => {
    // Attempting to nest Chapter under Passage (Passage -> Chapter is not in blueprint taxonomy)
    const invalidNested = `---
spec_version: "V_0-4-0"
level: 3
blueprint_version: V_0-1-0
title: "Invalid Nested"
---

# NN Passage

## NN Passage: L1
slug:: l1

### NN Chapter: S1
slug:: s1
`
    const parsed = parseKnowledge(invalidNested)
    const diags = validateTaxonomyHierarchy(parsed, templateConcepts, blueprintTaxonomy)
    const invalidConceptErrors = diags.filter((d) => d.code === 'INVALID_NESTED_CONCEPT')

    expect(invalidConceptErrors.length).toBeGreaterThan(0)
    expect(invalidConceptErrors[0].message).toContain(
      'Element "S1" of concept "Chapter" cannot be nested under "L1" of concept "Passage" per blueprint taxonomy.',
    )
    expect(invalidConceptErrors[0].path).toBe('elements.Chapter.S1')
  })

  it('enforces depth-2 section conformance with SECTION_CONCEPT_MISMATCH', () => {
    // In section # NN Chapter, a depth-2 heading ## NN Passage: RogueLayer violates section conformance
    const mismatchDoc = `---
spec_version: "V_0-4-0"
level: 3
blueprint_version: V_0-1-0
title: "Section Mismatch"
---

# NN Chapter

## NN Passage: RogueLayer
slug:: rogue-passage
`
    const parsed = parseKnowledge(mismatchDoc)
    const diags = validateTaxonomyHierarchy(parsed, templateConcepts, blueprintTaxonomy)
    const mismatchErrors = diags.filter((d) => d.code === 'SECTION_CONCEPT_MISMATCH')

    expect(mismatchErrors.length).toBeGreaterThan(0)
    expect(mismatchErrors[0].message).toContain(
      'Element "RogueLayer" of concept "Passage" cannot be declared as a top-level heading in section "# NN Chapter"',
    )
  })

  it('validates content syntax accepting #{2,6} NN in body-element-markers', () => {
    const docWithH3 = `---
spec_version: "V_0-4-0"
level: 3
blueprint_version: V_0-1-0
knowledge_version: "0.1.0"
title: "Nested Markers Document"
---

> [!NOTE]
> This is an **iNNfo document**.

# NN Chapter

## NN Chapter: S1
Narration.

### NN Passage: L1
type:: presenter
`
    const report = validateFormatContent(docWithH3, 'nested_doc_NN.md')
    const markerCheck = report.checks.find((c) => c.id === 'body-element-markers')
    expect(markerCheck).toBeDefined()
    expect(markerCheck!.passed).toBe(true)
  })

  it('normalizes parent-child graph edges prioritizing parentSlug / parentElement', () => {
    const doc = `---
spec_version: "V_0-4-0"
level: 3
blueprint_version: V_0-1-0
knowledge_version: "0.1.0"
title: "Graph Script"
---

# NN Chapter

## NN Chapter: Intro Chapter
slug:: intro-chapter

### NN Passage: Main Avatar
slug:: main-avatar
`
    const result = normalizeSingleKnowledge(doc, 'script_NN.md', 'script')
    expect(result.issues).toHaveLength(0)

    const chapterNode = Object.values(result.nodes).find(
      (n) => n.kind === 'element' && n.name === 'Intro Chapter',
    )
    const layerNode = Object.values(result.nodes).find(
      (n) => n.kind === 'element' && n.name === 'Main Avatar',
    )

    expect(chapterNode).toBeDefined()
    expect(layerNode).toBeDefined()

    // Passage's parentId should be the Chapter node's id
    expect(layerNode!.parentId).toBe(chapterNode!.id)
    // Chapter's childIds should contain the Passage node's id
    expect(chapterNode!.childIds).toContain(layerNode!.id)
  })
})
