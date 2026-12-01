import type { ConceptStorage } from '../../src/schema/storage'
import type { DomainModelInput, StorageDeclarationsResolver } from '../../src/domain/types'
import { blueprintNameOf } from '../../src/naming/contract'

/** The `TestLab` shape of design A16: Shelf and Book distributed, Chapter and Passage compact. */
export const TESTLAB_STORAGE: ReadonlyMap<string, ConceptStorage> = new Map<string, ConceptStorage>(
  [
    ['Shelf', { mode: 'distributed', placement: 'shelves/{slug}/' }],
    ['Book', { mode: 'distributed', container: 'Shelf', placement: '{container}/books/{slug}/' }],
    ['Chapter', { mode: 'compact' }],
    ['Passage', { mode: 'compact' }],
  ],
)

/** Resolves `TestLab`; `unresolvable` yields null; every other bluepriNNt declares no storage. */
export const resolver: StorageDeclarationsResolver = ({ name }) => {
  const bp = blueprintNameOf(name).toLowerCase()
  if (bp === 'testlab') return TESTLAB_STORAGE
  if (bp === 'unresolvable') return null
  return new Map()
}

export function model(
  path: string,
  elements: ReadonlyArray<[concept: string, slug: string]> = [],
  parentSpec: Record<string, unknown> | string = { name: 'TestLab_V_0-15-0' },
): DomainModelInput {
  return {
    path,
    frontmatter: { level: 3, parent_spec: parentSpec },
    elements: elements.map(([concept, slug]) => ({ concept, slug })),
  }
}

export const shelfModel = (slug: string) =>
  model(`shelves/${slug}/${slug}_TestLab_NN.md`, [['Shelf', slug]])

export const bookModel = (
  shelf: string,
  slug: string,
  extra: ReadonlyArray<[string, string]> = [],
) => model(`shelves/${shelf}/books/${slug}/${slug}_TestLab_NN.md`, [['Book', slug], ...extra])
