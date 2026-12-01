import { describe, it, expect } from 'vitest'
import type { ConceptStorage } from '../../src/schema/storage'
import { placementFor } from '../../src/domain/placement'
import { TESTLAB_STORAGE } from './fixtures'

const decl = TESTLAB_STORAGE

describe('placementFor (placement-validation: instance naming; design A2, A4)', () => {
  it('expands a container-nested Book to its instance folder and file', () => {
    expect(placementFor(decl, 'Book', 'fiction/intro', 'TestLab')).toEqual({
      folder: 'shelves/fiction/books/intro/',
      file: 'intro_TestLab_NN.md',
    })
  })

  it('places a container-less Shelf directly under its literal', () => {
    expect(placementFor(decl, 'Shelf', 'fiction', 'TestLab')).toEqual({
      folder: 'shelves/fiction/',
      file: 'fiction_TestLab_NN.md',
    })
  })

  it('expands {container} to the container instance root, not its whole folder', () => {
    const custom = new Map<string, ConceptStorage>([
      ['Shelf', { mode: 'distributed', placement: 'shelves/{slug}/models/' }],
      [
        'Book',
        { mode: 'distributed', container: 'Shelf', placement: '{container}/books/{slug}/' },
      ],
    ])
    expect(placementFor(custom, 'Book', 'a/b', 'TestLab')).toEqual({
      folder: 'shelves/a/books/b/',
      file: 'b_TestLab_NN.md',
    })
    expect(placementFor(custom, 'Shelf', 'a', 'TestLab')).toEqual({
      folder: 'shelves/a/models/',
      file: 'a_TestLab_NN.md',
    })
  })

  it('puts a compact concept under kNNowledge and rejects an id with a slash', () => {
    expect(placementFor(decl, 'Passage', 'warm', 'TestLab')).toEqual({
      folder: 'kNNowledge/',
      file: 'warm_TestLab_NN.md',
    })
    const bad = placementFor(decl, 'Passage', 'a/warm', 'TestLab')
    expect(bad).toMatchObject({ code: 'MODEL_ID_INVALID', severity: 'error' })
    expect((bad as { message: string }).message).toContain('a/warm')
  })

  it('treats an undeclared concept as compact', () => {
    expect(placementFor(decl, 'Unknown', 'x', 'TestLab')).toEqual({
      folder: 'kNNowledge/',
      file: 'x_TestLab_NN.md',
    })
  })

  it('rejects an id whose depth does not match the container chain', () => {
    expect(placementFor(decl, 'Book', 'intro', 'TestLab')).toMatchObject({
      code: 'MODEL_ID_INVALID',
    })
    expect(placementFor(decl, 'Shelf', 'a/b', 'TestLab')).toMatchObject({
      code: 'MODEL_ID_INVALID',
    })
  })

  it('yields equal stems and distinct ids for two distributed concepts sharing a slug', () => {
    const shelf = placementFor(decl, 'Shelf', 'intro', 'TestLab')
    const book = placementFor(decl, 'Book', 'fiction/intro', 'TestLab')
    expect(shelf).toMatchObject({ file: 'intro_TestLab_NN.md' })
    expect(book).toMatchObject({ file: 'intro_TestLab_NN.md' })
    expect((shelf as { folder: string }).folder).not.toBe((book as { folder: string }).folder)
  })
})
