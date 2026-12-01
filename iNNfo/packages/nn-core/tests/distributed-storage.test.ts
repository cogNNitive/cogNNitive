import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildDomainIndex } from '../src/domain/index'
import type { DomainModelInput } from '../src/domain/types'
import type { ConceptStorage } from '../src/schema/storage'
import { extractBlueprintSchemaFromContent } from '../src/schema/extract'
import { blueprintNameOf, roleOf } from '../src/naming/contract'
import { parseChangeset } from '../src/changeset/parser'

const specsRoot = join(import.meta.dirname!, '..', '..', '..', 'specs')
const read = (relative: string) => readFileSync(join(specsRoot, relative), 'utf-8')

const TESTLAB = readFileSync(
  join(import.meta.dirname!, '..', '..', '..', '..', 'test', 'fixtures', 'testlab', 'specs', 'TestLab_V_0-1-0_spec_NN.md'),
  'utf-8',
)

/** The declarations the TestLab fixture bluepriNNt carries, not a test double. */
const declared = ((): ReadonlyMap<string, ConceptStorage> => {
  const schema = extractBlueprintSchemaFromContent(TESTLAB)
  return new Map<string, ConceptStorage>(
    schema.concepts.map((c) => [c.name, c.storage ?? { mode: 'compact' }]),
  )
})()

const storageOf = (concept: string): ConceptStorage | undefined => declared.get(concept)

/** Resolves TestLab to its real declarations; every other bluepriNNt declares nothing. */
const resolver = ({ name }: { name: string }) =>
  blueprintNameOf(name).toLowerCase() === 'testlab' ? declared : new Map<string, ConceptStorage>()

function model(
  path: string,
  elements: ReadonlyArray<[concept: string, slug: string]>,
  pin = 'TestLab_V_0-2-0',
): DomainModelInput {
  return {
    path,
    frontmatter: {
      level: 3,
      parent_spec: { name: pin, url: 'specs/bluepriNNts/testlab/spec_NN.md' },
    },
    elements: elements.map(([concept, slug]) => ({ concept, slug })),
  }
}

const shelfModel = (slug: string, pin?: string) =>
  model(`shelves/${slug}/${slug}_TestLab_NN.md`, [['Shelf', slug]], pin)
const bookModel = (
  shelf: string,
  slug: string,
  extra: ReadonlyArray<[string, string]> = [],
  pin?: string,
) =>
  model(
    `shelves/${shelf}/books/${slug}/${slug}_TestLab_NN.md`,
    [['Book', slug], ...extra],
    pin,
  )

const codesOf = (...inputs: DomainModelInput[]) =>
  buildDomainIndex(inputs, resolver).diagnostics.map((d) => d.code)

describe('TestLab declares its storage (design A16, section 5)', () => {
  it('declares Shelf and Book distributed, with the Book nested in its Shelf', () => {
    expect(storageOf('Shelf')).toEqual({ mode: 'distributed', placement: 'shelves/{slug}/' })
    expect(storageOf('Book')).toEqual({
      mode: 'distributed',
      container: 'Shelf',
      placement: '{container}/books/{slug}/',
    })
  })

  it('keeps Chapter, Passage and Concept 1 compact', () => {
    for (const concept of ['Chapter', 'Passage', 'Concept 1']) {
      expect(storageOf(concept), concept).toEqual({ mode: 'compact' })
    }
  })
})

describe('books follow the declared placement (placement-validation)', () => {
  it('accepts a book at shelves/<s>/books/<slug>/ with no layout finding', () => {
    const index = buildDomainIndex(
      [
        shelfModel('fiction'),
        bookModel('fiction', 'dune', [
          ['Chapter', '00-opening'],
          ['Passage', '00-opening-epigraph'],
        ]),
      ],
      resolver,
    )
    expect(index.diagnostics).toEqual([])
    expect(index.byId('fiction/dune')?.storage).toEqual({
      kind: 'instance',
      concept: 'Book',
      container: 'fiction',
      slug: 'dune',
    })
  })

  it('reports PLACEMENT_MISMATCH for a book under kNNowledge/', () => {
    const misplaced = model('kNNowledge/dune_TestLab_NN.md', [
      ['Book', 'dune'],
    ])
    const [finding] = buildDomainIndex([misplaced], resolver).diagnostics
    expect(finding.code).toBe('PLACEMENT_MISMATCH')
    expect(finding.severity).toBe('error')
    expect(finding.message).toContain(
      'Book instances live at shelves/{slug}/books/dune/',
    )
  })

  it('reports double storage when the same Book is also a registry element', () => {
    const instance = bookModel('fiction', 'dune')
    const registry = model('kNNowledge/Fiction_TestLab_NN.md', [
      ['Book', 'dune'],
    ])
    const [finding] = buildDomainIndex(
      [shelfModel('fiction'), instance, registry],
      resolver,
    ).diagnostics
    expect(finding.code).toBe('DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL')
    expect(finding.paths).toEqual([registry.path, instance.path])
    expect(finding.message).toContain(`also stored as instance model ${instance.path}`)
  })
})

describe('Chapters and Passages are elements, not models', () => {
  const domain = () =>
    buildDomainIndex(
      [
        shelfModel('fiction'),
        shelfModel('poetry'),
        bookModel('fiction', 'intro', [
          ['Chapter', '00-opening'],
          ['Passage', '00-opening-epigraph'],
        ]),
        bookModel('poetry', 'intro', [['Chapter', '00-opening']]),
      ],
      resolver,
    )

  it('addresses a Chapter and a Passage through their Book instance model', () => {
    const index = domain()
    const chapter = index.resolve('fiction/intro@00-opening')
    expect(chapter.ok).toBe(true)
    if (chapter.ok) expect(chapter.element).toEqual({ concept: 'Chapter', slug: '00-opening' })
    const passage = index.resolve('fiction/intro@00-opening-epigraph')
    expect(passage.ok).toBe(true)
    if (passage.ok) expect(passage.element).toEqual({ concept: 'Passage', slug: '00-opening-epigraph' })
  })

  it('gives each book its own Chapters instead of one shared Chapter model', () => {
    const chapters = domain().collection('Chapter')
    expect(chapters.map((s) => s.address)).toEqual([
      'fiction/intro@00-opening',
      'poetry/intro@00-opening',
    ])
    expect(chapters.every((s) => s.storage === 'compact')).toBe(true)
    expect(chapters.map((s) => s.modelId)).toEqual(['fiction/intro', 'poetry/intro'])
  })

  it('rejects a second Book in one instance model (one Book per model)', () => {
    const two = model('shelves/fiction/books/intro/intro_TestLab_NN.md', [
      ['Book', 'intro'],
      ['Book', 'outro'],
    ])
    const [finding] = buildDomainIndex(
      [shelfModel('fiction'), two],
      resolver,
    ).diagnostics
    expect(finding.code).toBe('DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL')
    expect(finding.message).toContain('holds 2 Book elements (intro, outro)')
    expect(finding.meta).toMatchObject({ concept: 'Book', slugs: ['intro', 'outro'] })
  })
})

describe('existing books pinning other versions (placement-validation)', () => {
  it('reports a V_0-1-1 book among V_0-2-0 as skew and leaves its pin untouched', () => {
    const old = bookModel('fiction', 'intro', [], 'TestLab_V_0-1-1')
    const current = bookModel('fiction', 'nuevo')
    const index = buildDomainIndex([shelfModel('fiction'), old, current], resolver)
    const finding = index.diagnostics.find((d) => d.code === 'BLUEPRINT_VERSION_SKEW')
    expect(finding).toBeDefined()
    expect(finding!.message).toContain('bluepriNNt "TestLab"')
    expect(finding!.paths).toContain(old.path)
    expect(finding!.paths).toContain(current.path)
    expect(index.byPath(old.path)?.blueprint).toEqual({ name: 'TestLab', version: 'V_0-1-1' })
  })

  it('reports no placement finding for a model pinning a non-declaring bluepriNNt', () => {
    const legacy = bookModel('fiction', 'intro', [], 'fiction_V_0-1-0')
    const index = buildDomainIndex([legacy], resolver)
    expect(index.diagnostics.filter((d) => d.code.startsWith('PLACEMENT'))).toEqual([])
    expect(index.byPath(legacy.path)?.storage).toEqual({ kind: 'compact' })
    expect(index.byPath(legacy.path)?.blueprint.version).toBe('V_0-1-0')
  })
})

describe('changes regression (changes-collection)', () => {
  const CHANGES = read('bluepriNNts/changes/spec_NN.md')

  it('keeps nature: members/derived and declares no storage', () => {
    expect(CHANGES).toMatch(/^nature:\n {2}structure: members\n {2}ownership: derived$/m)
    expect(CHANGES).not.toContain('storage:: ')
    expect(CHANGES).toMatch(/^blueprint_version: "V_0-17-0"$/m)
  })

  it('keeps a Change unit id as <batch>#<change-id> and never an instance model', () => {
    const batch = 'testlab_lucas_20261012T173127Z'
    const changeset = [
      '---',
      'spec_version: "V_0-4-0"',
      'level: 3',
      'parent_spec:',
      '  name: changes',
      '  url: "specs/bluepriNNts/changes/spec_NN.md"',
      'blueprint_version: "V_0-7-0"',
      'status: proposed',
      'title: "Batch"',
      '---',
      '',
      '# NN index',
      '',
      '* [[Change]]',
      '',
      '# NN Change',
      '',
      '## NN Change: c-01',
      'op:: update_field',
      'target:: strategy@vision&statement',
      'to:: "x"',
      'evidence:: decision',
      '',
    ].join('\n')
    const parsed = parseChangeset(changeset)
    expect(`${batch}#${parsed.changes[0].id}`).toBe('testlab_lucas_20261012T173127Z#c-01')
    const path = `changes/${batch}_changes_NN.md`
    expect(roleOf({ path: 'batch_changes_NN.md', parentSpecName: 'changes_V_0-7-0' })).toBe(
      'changeset',
    )
    expect(
      buildDomainIndex([model(path, [['Change', 'c-01']], 'changes_V_0-7-0')], resolver).models,
    ).toEqual([])
  })
})
