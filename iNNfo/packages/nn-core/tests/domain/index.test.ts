import { describe, it, expect } from 'vitest'
import { buildDomainIndex } from '../../src/domain/index'
import { model, resolver, shelfModel, bookModel } from './fixtures'

const idsByPath = (models: ReturnType<typeof buildDomainIndex>['models']) =>
  Object.fromEntries(models.map((m) => [m.path, m.id]))

const tutorias = model('kNNowledge/LC_programas_Tutorias_NN.md', [['Programa', 'programa-alfa']], {
  name: 'tutorias_V_0-1-0',
})

const domain = () => [
  shelfModel('fiction'),
  shelfModel('poetry'),
  bookModel('fiction', 'intro', [['Chapter', '00-opening']]),
  bookModel('poetry', 'intro', [['Chapter', '00-opening']]),
  tutorias,
]

describe('buildDomainIndex ids (hierarchical-identity; design A5)', () => {
  it('derives the worked table of A5', () => {
    const index = buildDomainIndex(domain(), resolver)
    expect(idsByPath(index.models)).toEqual({
      'shelves/fiction/fiction_TestLab_NN.md': 'fiction',
      'shelves/poetry/poetry_TestLab_NN.md': 'poetry',
      'shelves/fiction/books/intro/intro_TestLab_NN.md': 'fiction/intro',
      'shelves/poetry/books/intro/intro_TestLab_NN.md': 'poetry/intro',
      'kNNowledge/LC_programas_Tutorias_NN.md': 'LC_programas_Tutorias',
    })
    expect(index.diagnostics).toEqual([])
  })

  it('classifies instance models with their concept, container and slug', () => {
    const index = buildDomainIndex(domain(), resolver)
    expect(index.byId('fiction/intro')?.storage).toEqual({
      kind: 'instance',
      concept: 'Book',
      container: 'fiction',
      slug: 'intro',
    })
    expect(index.byId('poetry')?.storage).toEqual({
      kind: 'instance',
      concept: 'Shelf',
      container: null,
      slug: 'poetry',
    })
    expect(index.byId('LC_programas_Tutorias')?.storage).toEqual({ kind: 'compact' })
    expect(index.byId('LC_programas_Tutorias')?.blueprint).toEqual({
      name: 'tutorias',
      version: 'V_0-1-0',
    })
  })

  it('does not depend on discovery order', () => {
    const forward = idsByPath(buildDomainIndex(domain(), resolver).models)
    const reversed = idsByPath(buildDomainIndex(domain().reverse(), resolver).models)
    const rotated = idsByPath(
      buildDomainIndex([...domain().slice(2), ...domain().slice(0, 2)], resolver).models,
    )
    expect(reversed).toEqual(forward)
    expect(rotated).toEqual(forward)
  })

  it('keeps every other id when a file with the same stem is added elsewhere', () => {
    const before = buildDomainIndex(domain(), resolver)
    const added = bookModel('poetry', 'dune')
    const sameStem = model('shelves/other/books/intro/intro_TestLab_NN.md', [['Book', 'intro']])
    const after = buildDomainIndex([...domain(), added, sameStem], resolver)
    for (const m of before.models) expect(after.byPath(m.path)?.id).toBe(m.id)
    expect(after.byPath(sameStem.path)?.id).toBe('other/intro')
    expect(after.byId('poetry/intro')?.path).toBe(
      'shelves/poetry/books/intro/intro_TestLab_NN.md',
    )
  })

  it('does not resolve a bare stem or a bare slug', () => {
    const index = buildDomainIndex(domain(), resolver)
    expect(index.byId('intro_TestLab')).toBeUndefined()
    expect(index.byId('intro')).toBeUndefined()
    expect(index.byPath('shelves/poetry/books/intro/intro_TestLab_NN.md')?.id).toBe(
      'poetry/intro',
    )
  })

  it('keeps a compact id when a same-stem file appears, and reports the duplicate', () => {
    const twin = model('archive-old/LC_programas_Tutorias_NN.md', [], { name: 'tutorias_V_0-1-0' })
    const index = buildDomainIndex([tutorias, twin], resolver)
    expect(index.byPath(tutorias.path)?.id).toBe('LC_programas_Tutorias')
    expect(index.byId('LC_programas_Tutorias')).toBeUndefined()
  })
})

describe('buildDomainIndex identity diagnostics', () => {
  it('reports DUPLICATE_MODEL_ID with every path and resolves neither file', () => {
    const second = model('shelves/poetry/books/intro/intro2_TestLab_NN.md', [
      ['Book', 'intro'],
    ])
    const index = buildDomainIndex(
      [shelfModel('poetry'), bookModel('poetry', 'intro'), second],
      resolver,
    )
    const dup = index.diagnostics.filter((d) => d.code === 'DUPLICATE_MODEL_ID')
    expect(dup).toHaveLength(1)
    expect(dup[0].severity).toBe('error')
    expect(dup[0].paths).toEqual([
      'shelves/poetry/books/intro/intro2_TestLab_NN.md',
      'shelves/poetry/books/intro/intro_TestLab_NN.md',
    ])
    expect(dup[0].message).toBe(
      'DUPLICATE_MODEL_ID: id "poetry/intro" is carried by shelves/poetry/books/intro/intro2_TestLab_NN.md, shelves/poetry/books/intro/intro_TestLab_NN.md - ids must be unique in a domaiNN; rename or move one',
    )
    expect(index.byId('poetry/intro')).toBeUndefined()
  })

  it('reports RESERVED_MODEL_ID for the blueprint head and gives the model no id', () => {
    const reserved = model('shelves/specs/specs_TestLab_NN.md', [['Shelf', 'specs']])
    const index = buildDomainIndex([reserved], resolver)
    expect(index.models).toEqual([])
    expect(index.diagnostics).toMatchObject([
      { code: 'RESERVED_MODEL_ID', severity: 'error', paths: [reserved.path] },
    ])
  })

  it('reports MODEL_UNADDRESSABLE naming the bluepriNNt and assigns no fallback id', () => {
    const lost = model('kNNowledge/lost_unresolvable_NN.md', [], { name: 'unresolvable_V_0-1-0' })
    const index = buildDomainIndex([lost, tutorias], resolver)
    expect(index.byPath(lost.path)).toBeUndefined()
    expect(index.byId('lost_unresolvable')).toBeUndefined()
    expect(index.models.map((m) => m.id)).toEqual(['LC_programas_Tutorias'])
    const [d] = index.diagnostics
    expect(d.code).toBe('MODEL_UNADDRESSABLE')
    expect(d.message).toContain('unresolvable')
    expect(d.paths).toEqual([lost.path])
  })

  it('treats a missing parent_spec as unaddressable', () => {
    const bare = { path: 'kNNowledge/x_NN.md', frontmatter: { level: 3 }, elements: [] }
    expect(buildDomainIndex([bare], resolver).diagnostics[0]).toMatchObject({
      code: 'MODEL_UNADDRESSABLE',
    })
  })

  it('never treats a changeset as an instance model', () => {
    const changes = model('changes/20260101T000000Z_changes_NN.md', [['Book', 'intro']], {
      name: 'changes_V_0-6-0',
    })
    const index = buildDomainIndex(
      [changes],
      () => new Map([['Book', { mode: 'distributed', placement: 'shelves/{slug}/' }]]),
    )
    expect(index.models).toEqual([])
    expect(index.diagnostics).toEqual([])
  })

  it('computes placement through the index with the pinned bluepriNNt declarations', () => {
    const index = buildDomainIndex([], resolver)
    expect(index.placementFor('Book', 'fiction/intro', 'TestLab')).toEqual({
      folder: 'shelves/fiction/books/intro/',
      file: 'intro_TestLab_NN.md',
    })
    expect(index.placementFor('Book', 'a/b', 'unresolvable')).toMatchObject({
      code: 'MODEL_UNADDRESSABLE',
    })
  })
})

describe('DomainIndex.resolve (design section 6; A-11)', () => {
  const index = buildDomainIndex(domain(), resolver)

  it('resolves an element field address', () => {
    const r = index.resolve('fiction/intro@00-opening&voice')
    expect(r).toMatchObject({
      ok: true,
      element: { concept: 'Chapter', slug: '00-opening' },
      unit: { kind: 'element', slug: '00-opening', field: 'voice' },
    })
    expect(r.ok && r.model.id).toBe('fiction/intro')
  })

  it('resolves an instance model id alone to its instance root', () => {
    expect(index.resolve('fiction/intro')).toMatchObject({
      ok: true,
      element: { concept: 'Book', slug: 'intro' },
      unit: null,
    })
    expect(index.resolve('LC_programas_Tutorias')).toMatchObject({ ok: true, element: null })
  })

  it('lists candidates sharing the last segment for a bare slug, and none for a bare stem', () => {
    const bare = index.resolve('intro')
    expect(bare).toMatchObject({
      ok: false,
      problem: { code: 'REF_MODEL_NOT_FOUND', severity: 'error' },
    })
    const message = !bare.ok ? bare.problem.message : ''
    expect(message).toContain('poetry/intro')
    expect(message).toContain('fiction/intro')
    const stem = index.resolve('intro_TestLab')
    expect(stem).toMatchObject({ ok: false, problem: { code: 'REF_MODEL_NOT_FOUND' } })
    expect(!stem.ok && stem.problem.message).not.toContain('poetry/intro')
  })

  it('reports an unknown element', () => {
    expect(index.resolve('fiction/intro@nope')).toMatchObject({
      ok: false,
      problem: { code: 'REF_ELEMENT_NOT_FOUND' },
    })
  })

  it('resolves a relative address against the containing model', () => {
    expect(index.resolve('@00-opening', 'fiction/intro')).toMatchObject({
      ok: true,
      element: { concept: 'Chapter', slug: '00-opening' },
    })
    expect(index.resolve('@00-opening')).toMatchObject({
      ok: false,
      problem: { code: 'ADDRESS_MALFORMED' },
    })
  })

  it('rejects an absolute self-reference as not canonical', () => {
    expect(
      index.resolve('fiction/intro@00-opening', 'fiction/intro'),
    ).toMatchObject({
      ok: false,
      problem: { code: 'ADDRESS_NOT_CANONICAL' },
    })
    expect(index.resolve('poetry/intro@00-opening', 'fiction/intro')).toMatchObject(
      { ok: true },
    )
  })

  it('warns when the target concept or bluepriNNt differs from the expectation', () => {
    const r = index.resolve('fiction/intro@00-opening', undefined, {
      concepts: ['Book'],
      blueprint: 'tutorias',
    })
    expect(r.ok && r.warnings.map((w) => w.code)).toEqual([
      'REF_CONCEPT_MISMATCH',
      'REF_BLUEPRINT_MISMATCH',
    ])
    const fine = index.resolve('fiction/intro@00-opening', undefined, {
      concepts: ['chapter'],
      blueprint: 'TESTlab',
    })
    expect(fine.ok && fine.warnings).toEqual([])
  })

  it('does not resolve an id carried by two files', () => {
    const second = model('shelves/poetry/books/intro/intro2_TestLab_NN.md', [
      ['Book', 'intro'],
    ])
    const dup = buildDomainIndex(
      [shelfModel('poetry'), bookModel('poetry', 'intro'), second],
      resolver,
    )
    expect(dup.resolve('poetry/intro')).toMatchObject({
      ok: false,
      problem: { code: 'REF_MODEL_NOT_FOUND' },
    })
  })

  it('passes address errors through (a model path is not an address)', () => {
    expect(index.resolve('kNNowledge/x_NN.md@s')).toMatchObject({
      ok: false,
      problem: { code: 'MODEL_CITED_BY_PATH' },
    })
  })
})
