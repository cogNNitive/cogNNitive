// @vitest-environment jsdom
/**
 * Console reference surface (distributed-storage S5b.3): a field stores an address
 * and shows the target's title, and authoring a reference is a title autocomplete
 * over the concept's collection that writes the address.
 *
 * (unified-reference-grammar: Titles are display-only; Authoring surfaces
 * autocomplete by title and write the id; distributed-collection-resolution: The
 * console builds collections from declarations.)
 */
import { describe, it, expect } from 'vitest'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const req = createRequire(import.meta.url)
const consoleDir = join(import.meta.dirname!, '..', '..', '..', 'specs', 'bluepriNNts', 'console')
const UI = req(join(consoleDir, 'ui-kit.js')) as any

const MODELS = [
  { id: 'fiction/dune', title: 'The Desert Planet' },
  { id: 'fiction/intro', title: 'Intro' },
  { id: 'poetry/intro', title: 'Intro' },
]

const COLLECTIONS = {
  Book: ['poetry/intro', 'fiction/intro', 'fiction/dune'],
}

const index = (collections: Record<string, string[]> = COLLECTIONS) =>
  UI.buildReferenceIndex({ models: MODELS, collections })

describe('a reference field shows the target title and keeps the address', () => {
  it('renders the title of the addressed model and links to it', () => {
    const node = UI.FieldValue(
      { name: 'book', type: 'reference', value: 'fiction/dune' },
      { doc: document, referenceIndex: index() },
    ) as HTMLElement

    expect(node.textContent).toContain('The Desert Planet')
    const link = node.querySelector('a[data-address]') as HTMLAnchorElement
    expect(link).toBeTruthy()
    expect(link.getAttribute('data-address')).toBe('fiction/dune')
    expect(link.getAttribute('title')).toBe('fiction/dune')
    expect(String(link.getAttribute('href'))).toContain('dune')
  })

  it('keeps the stored value the address, not the title', () => {
    const field = { name: 'book', type: 'reference', value: 'fiction/dune' }
    const node = UI.FieldValue(field, { doc: document, referenceIndex: index() }) as HTMLElement
    expect(field.value).toBe('fiction/dune')
    expect(node.getAttribute('data-value')).toBe('fiction/dune')
  })

  it('falls back to the plain text when the address is not in the index', () => {
    // No index entry means no title to show: the value renders as plain text, never
    // as a made-up label.
    const node = UI.FieldValue(
      { name: 'book', type: 'reference', value: 'unknown/model' },
      { doc: document, referenceIndex: index() },
    )
    expect(node).toBeNull()
  })
})

describe('autocomplete over a concept collection', () => {
  it('filters by title substring and shows title - address', () => {
    const candidates = UI.referenceCandidates(index(), ['Book'], 'Desert')
    expect(candidates.map((c: any) => c.address)).toEqual(['fiction/dune'])
    expect(candidates[0].title).toBe('The Desert Planet')
  })

  it('lists both Books titled Intro, with their addresses, and filters by concept', () => {
    const candidates = UI.referenceCandidates(index(), ['Book'], 'Intro')
    expect(candidates.map((c: any) => c.address).sort()).toEqual([
      'fiction/intro',
      'poetry/intro',
    ])
    expect(UI.referenceCandidates(index(), ['Shelf'], 'Intro')).toEqual([])
  })

  it('writes nothing until a candidate is selected, then inserts the address', () => {
    const candidates = UI.referenceCandidates(index(), ['Book'], '')
    const widget = UI.FieldReferenceWidget('', candidates, {
      doc: document,
      modelId: 'fiction/dune',
    }) as HTMLElement
    const input = widget.querySelector('input') as HTMLInputElement

    input.value = 'Intro'
    input.dispatchEvent(new Event('input', { bubbles: true }))

    const options = [...widget.querySelectorAll('[data-nn-reference-option]')]
    expect(options.map((o) => o.textContent)).toEqual([
      'Intro - fiction/intro',
      'Intro - poetry/intro',
    ])
    // Nothing is written until one is picked.
    expect(input.value).toBe('Intro')
    expect(input.getAttribute('data-address')).toBeNull()

    ;(options[1] as HTMLElement).dispatchEvent(new Event('click', { bubbles: true }))
    expect(input.value).toBe('poetry/intro')
    expect(input.getAttribute('data-address')).toBe('poetry/intro')
  })

  it('inserts the relative form when the target belongs to the same model', () => {
    const local = UI.buildReferenceIndex({
      models: MODELS,
      collections: { Chapter: ['fiction/dune@00-opening'] },
    })
    const candidates = UI.referenceCandidates(local, ['Chapter'], '')
    const widget = UI.FieldReferenceWidget('', candidates, {
      doc: document,
      modelId: 'fiction/dune',
    }) as HTMLElement
    const option = widget.querySelector('[data-nn-reference-option]') as HTMLElement
    option.dispatchEvent(new Event('click', { bubbles: true }))
    expect((widget.querySelector('input') as HTMLInputElement).value).toBe('@00-opening')
  })
})

describe('the editor message names the title and the address', () => {
  it('lists candidates by title and address when the typed value is not an address', () => {
    const message = UI.referenceError('nobody', UI.referenceCandidates(index(), ['Book'], ''))
    expect(message).toContain('"Intro"')
    expect(message).toContain('(poetry/intro)')
    expect(message).toContain('(fiction/intro)')
  })

  it('accepts an exact address', () => {
    expect(
      UI.referenceError('poetry/intro', UI.referenceCandidates(index(), ['Book'], '')),
    ).toBe('')
  })
})
