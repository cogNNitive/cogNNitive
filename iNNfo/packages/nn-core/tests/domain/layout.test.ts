import { describe, it, expect } from 'vitest'
import { buildDomainIndex } from '../../src/domain/index'
import { fileLocalDiagnostics } from '../../src/domain/placement'
import type { DomainModelInput } from '../../src/domain/types'
import { TESTLAB_STORAGE, model, resolver, shelfModel, bookModel } from './fixtures'

const diagnose = (...inputs: DomainModelInput[]) => buildDomainIndex(inputs, resolver).diagnostics
const codesOf = (...inputs: DomainModelInput[]) => diagnose(...inputs).map((d) => d.code)

describe('layout diagnostics (placement-validation; design A12)', () => {
  it('PLACEMENT_MISMATCH shows the expected folder and keeps the model listed', () => {
    const misplaced = model('shelves/x/volumes/intro/intro_TestLab_NN.md', [['Book', 'intro']])
    const index = buildDomainIndex([shelfModel('x'), misplaced], resolver)
    expect(index.diagnostics).toEqual([
      expect.objectContaining({
        code: 'PLACEMENT_MISMATCH',
        severity: 'error',
        paths: [misplaced.path],
        id: 'x/intro',
        message:
          'PLACEMENT_MISMATCH: shelves/x/volumes/intro/intro_TestLab_NN.md holds Book "intro" - Book instances live at shelves/x/books/intro/; move the file there',
      }),
    ])
    expect(index.byPath(misplaced.path)?.id).toBe('x/intro')
  })

  it('PLACEMENT_MISMATCH without a derivable container shows the container folder template', () => {
    const lost = model('kNNowledge/dune_TestLab_NN.md', [['Book', 'dune']])
    const [d] = diagnose(lost)
    expect(d.code).toBe('PLACEMENT_MISMATCH')
    expect(d.message).toContain('shelves/{slug}/books/dune/')
  })

  it('INSTANCE_NAME_MISMATCH shows the expected file name', () => {
    const wrong = model('shelves/x/books/dune/intro_TestLab_NN.md', [
      ['Book', 'dune'],
    ])
    expect(diagnose(shelfModel('x'), wrong)).toEqual([
      expect.objectContaining({
        code: 'INSTANCE_NAME_MISMATCH',
        paths: [wrong.path],
        message:
          'INSTANCE_NAME_MISMATCH: shelves/x/books/dune/intro_TestLab_NN.md - the instance in folder dune/ must be named dune_TestLab_NN.md; rename the file',
      }),
    ])
  })

  it('INSTANCE_SLUG_MISMATCH names the folder slug as the expected one', () => {
    const wrong = model('shelves/x/books/intro/intro_TestLab_NN.md', [['Book', 'other']])
    const index = buildDomainIndex([shelfModel('x'), wrong], resolver)
    expect(index.diagnostics).toEqual([
      expect.objectContaining({
        code: 'INSTANCE_SLUG_MISMATCH',
        message:
          'INSTANCE_SLUG_MISMATCH: shelves/x/books/intro/intro_TestLab_NN.md - root Book has slug "other" but its folder is "intro"; set slug:: intro or move the folder',
      }),
    ])
    expect(index.byPath(wrong.path)?.id).toBe('x/intro')
  })

  it('CONTAINER_MISSING names the container concept and folder', () => {
    const orphan = bookModel('no-such-shelf', 'intro')
    expect(diagnose(orphan)).toEqual([
      expect.objectContaining({
        code: 'CONTAINER_MISSING',
        paths: [orphan.path],
        message:
          'CONTAINER_MISSING: shelves/no-such-shelf/books/intro/intro_TestLab_NN.md - container Shelf "no-such-shelf" is not an instance of Shelf (expected a model in shelves/no-such-shelf/); add it or move the file',
      }),
    ])
    expect(codesOf(shelfModel('no-such-shelf'), orphan)).toEqual([])
  })

  it('DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL covers a registry of Books', () => {
    const registry = model('kNNowledge/Fiction_book_NN.md', [
      ['Book', 'dune'],
      ['Book', 'intro'],
    ])
    expect(diagnose(registry)).toEqual([
      expect.objectContaining({
        code: 'DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL',
        severity: 'error',
        paths: [registry.path],
        message:
          'DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL: kNNowledge/Fiction_book_NN.md - Book is distributed but this model holds 2 Book elements (dune, intro), which would be instances <shelf>/dune, <shelf>/intro; run extract_instance for each or remove_element',
      }),
    ])
  })

  it('DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL covers a Book only in a registry', () => {
    const registry = model('kNNowledge/Fiction_book_NN.md', [['Book', 'intro']])
    const index = buildDomainIndex([registry], resolver)
    expect(index.diagnostics.map((d) => d.code)).toEqual(['DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL'])
    expect(index.byPath(registry.path)?.storage).toEqual({ kind: 'compact' })
  })

  it('names both locations when a Book is stored as an instance model and in a registry', () => {
    const instance = bookModel('fiction', 'dune')
    const registry = model('kNNowledge/Fiction_book_NN.md', [
      ['Book', 'dune'],
    ])
    const [d] = diagnose(shelfModel('fiction'), instance, registry)
    expect(d.code).toBe('DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL')
    expect(d.paths).toEqual([registry.path, instance.path])
    expect(d.message).toContain(`also stored as instance model ${instance.path}`)
  })

  it('MIXED_INSTANCE_MODEL names both concepts', () => {
    const mixed = model('shelves/x/x_TestLab_NN.md', [
      ['Shelf', 'x'],
      ['Book', 'intro'],
    ])
    expect(diagnose(mixed)).toEqual([
      expect.objectContaining({
        code: 'MIXED_INSTANCE_MODEL',
        paths: [mixed.path],
        message:
          'MIXED_INSTANCE_MODEL: shelves/x/x_TestLab_NN.md - holds elements of two distributed concepts (Shelf, Book); each distributed concept is its own model',
      }),
    ])
  })

  it('INSTANCE_SHADOWS_ELEMENT_ASSETS warns when an element slug of the container equals an instance slug', () => {
    const shelf = model('shelves/x/x_TestLab_NN.md', [
      ['Shelf', 'x'],
      ['Chapter', 'intro'],
    ])
    const [d] = diagnose(shelf, bookModel('x', 'intro'))
    expect(d).toMatchObject({
      code: 'INSTANCE_SHADOWS_ELEMENT_ASSETS',
      severity: 'warning',
      paths: [shelf.path, 'shelves/x/books/intro/intro_TestLab_NN.md'],
    })
    expect(d.message).toContain('shelves/x/books/intro/')
    expect(codesOf(shelfModel('x'), bookModel('x', 'intro'))).toEqual([])
  })

  it('emits nothing for a per-instance folder whose concept declares no storage', () => {
    const alpha = model('proyectos/alpha/models/alpha_business_NN.md', [['Project', 'alpha']], {
      name: 'business_V_0-3-0',
    })
    const index = buildDomainIndex([alpha], resolver)
    expect(index.diagnostics).toEqual([])
    expect(index.byPath(alpha.path)).toMatchObject({
      id: 'alpha_business',
      storage: { kind: 'compact' },
    })
  })

  it('does not check models that pin a non-declaring bluepriNNt', () => {
    const local = model('shelves/x/books/intro/intro_local_NN.md', [['Book', 'intro']], {
      name: 'local-spec_V_0-1-0',
    })
    expect(diagnose(local)).toEqual([])
  })
})

describe('fileLocalDiagnostics (single-file validation; A-10)', () => {
  it('reports placement for one file without the domaiNN', () => {
    const misplaced = model('kNNowledge/dune_TestLab_NN.md', [
      ['Book', 'dune'],
    ])
    expect(fileLocalDiagnostics(misplaced, TESTLAB_STORAGE).map((d) => d.code)).toEqual([
      'PLACEMENT_MISMATCH',
    ])
  })

  it('reports naming, slug and cardinality findings', () => {
    const name = model('shelves/x/books/a/b_TestLab_NN.md', [['Book', 'a']])
    const slug = model('shelves/x/books/a/a_TestLab_NN.md', [['Book', 'z']])
    const two = model('shelves/x/books/a/a_TestLab_NN.md', [
      ['Book', 'a'],
      ['Book', 'b'],
    ])
    expect(fileLocalDiagnostics(name, TESTLAB_STORAGE).map((d) => d.code)).toEqual([
      'INSTANCE_NAME_MISMATCH',
    ])
    expect(fileLocalDiagnostics(slug, TESTLAB_STORAGE).map((d) => d.code)).toEqual([
      'INSTANCE_SLUG_MISMATCH',
    ])
    expect(fileLocalDiagnostics(two, TESTLAB_STORAGE).map((d) => d.code)).toEqual([
      'DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL',
    ])
  })

  it('stays silent on a conforming file and leaves cross-file findings to the index', () => {
    expect(fileLocalDiagnostics(bookModel('no-such-shelf', 'intro'), TESTLAB_STORAGE)).toEqual([])
    expect(
      fileLocalDiagnostics(model('kNNowledge/x_TestLab_NN.md', [['Chapter', 'a']]), TESTLAB_STORAGE),
    ).toEqual([])
  })
})
