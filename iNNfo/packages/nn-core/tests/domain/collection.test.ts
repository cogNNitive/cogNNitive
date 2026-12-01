import { describe, it, expect } from 'vitest'
import { buildDomainIndex } from '../../src/domain/index'
import { model, resolver, shelfModel, bookModel } from './fixtures'

const plain = { name: 'plain_V_0-1-0' }

describe('DomainIndex.collection (distributed-collection-resolution; design A8)', () => {
  it('returns the same Books whether they are instance models or compact elements', () => {
    const distributed = buildDomainIndex(
      [shelfModel('x'), bookModel('x', 'a'), bookModel('x', 'b'), bookModel('x', 'c')],
      resolver,
    )
    const compact = buildDomainIndex(
      [
        model(
          'kNNowledge/x_plain_NN.md',
          [
            ['Book', 'a'],
            ['Book', 'b'],
            ['Book', 'c'],
          ],
          plain,
        ),
      ],
      resolver,
    )
    const first = distributed.collection('Book')
    const second = compact.collection('Book')
    expect(first.map((m) => m.slug)).toEqual(['a', 'b', 'c'])
    expect(second.map((m) => m.slug)).toEqual(['a', 'b', 'c'])
    expect(first.map((m) => m.storage)).toEqual(['distributed', 'distributed', 'distributed'])
    expect(second.map((m) => m.storage)).toEqual(['compact', 'compact', 'compact'])
    expect(first.map((m) => m.address)).toEqual(['x/a', 'x/b', 'x/c'])
    expect(second.map((m) => m.address)).toEqual(['x_plain@a', 'x_plain@b', 'x_plain@c'])
  })

  it('returns every instance of each concept under mixed storage', () => {
    const index = buildDomainIndex(
      [
        shelfModel('x'),
        bookModel('x', 'a', [
          ['Passage', 'warm'],
          ['Chapter', '00-opening'],
        ]),
        bookModel('x', 'b', [['Passage', 'cool']]),
      ],
      resolver,
    )
    expect(index.collection('Shelf').map((m) => m.address)).toEqual(['x'])
    expect(index.collection('Book').map((m) => m.address)).toEqual(['x/a', 'x/b'])
    expect(index.collection('Passage')).toEqual([
      expect.objectContaining({ address: 'x/a@warm', modelId: 'x/a', storage: 'compact' }),
      expect.objectContaining({ address: 'x/b@cool', modelId: 'x/b', storage: 'compact' }),
    ])
    expect(index.collection('Chapter').map((m) => m.address)).toEqual(['x/a@00-opening'])
  })

  it('addresses compact element members by model id and slug, scoped to the owning instance', () => {
    const index = buildDomainIndex(
      [
        shelfModel('x'),
        shelfModel('y'),
        bookModel('x', 'intro', [['Chapter', '00-opening']]),
        bookModel('y', 'intro', [['Chapter', '00-opening']]),
      ],
      resolver,
    )
    expect(index.collection('Chapter').map((m) => m.address)).toEqual([
      'x/intro@00-opening',
      'y/intro@00-opening',
    ])
  })

  it('keeps a misplaced instance in the collection and flags it', () => {
    const misplaced = model('shelves/x/volumes/intro/intro_TestLab_NN.md', [['Book', 'intro']])
    const index = buildDomainIndex([shelfModel('x'), bookModel('x', 'ok'), misplaced], resolver)
    const members = index.collection('Book')
    expect(members.map((m) => m.address)).toEqual(['x/intro', 'x/ok'])
    expect(members[0].flags).toEqual(['PLACEMENT_MISMATCH'])
    expect(members[1].flags).toBeUndefined()
  })

  it('lists each stored copy of a double-stored Book once, with its own location', () => {
    const instance = bookModel('x', 'dune')
    const registry = model('kNNowledge/X_book_NN.md', [['Book', 'dune']])
    const index = buildDomainIndex([shelfModel('x'), instance, registry], resolver)
    const members = index.collection('Book')
    expect(members.map((m) => [m.address, m.storage, m.path])).toEqual([
      ['X_book@dune', 'compact', registry.path],
      ['x/dune', 'distributed', instance.path],
    ])
    expect(members.every((m) => m.flags?.includes('DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL'))).toBe(
      true,
    )
  })

  it('matches the concept name case-insensitively and returns nothing for an unknown concept', () => {
    const index = buildDomainIndex([shelfModel('x'), bookModel('x', 'a')], resolver)
    expect(index.collection('book').map((m) => m.address)).toEqual(['x/a'])
    expect(index.collection('Nope')).toEqual([])
  })
})
