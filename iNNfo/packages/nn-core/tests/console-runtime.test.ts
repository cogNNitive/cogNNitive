import { describe, it, expect } from 'vitest'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const here = dirname(fileURLToPath(import.meta.url))
const runtimePath = join(here, '..', '..', '..', 'specs', 'bluepriNNts', 'console', 'nn-runtime.js')

// nodeRequire aliases Node's require so the browser-first UMD bundle loads in tests.
const nodeRequire = createRequire(import.meta.url)

interface ElementLike {
  id: string
  concept: string
  name: string
  description?: string
  fields?: Record<string, string>
}

interface RuntimeCore {
  parseConfig: (raw: string) => { needs: string[]; runtime: Record<string, string> }
  hasNeed: (config: { needs: string[] }, need: string) => boolean
  parseSlots: (
    schemaRaw: string,
    modelRaw: string,
  ) => { schema: Record<string, unknown>; model: Record<string, unknown> }
  resolveElementId: (concept: string, name: string) => string
  filterElements: (elements: ElementLike[], query: string) => ElementLike[]
}

function loadCore(): RuntimeCore {
  return nodeRequire(runtimePath) as RuntimeCore
}

const sampleElements: ElementLike[] = [
  {
    id: 'problems-paranormal-infestation',
    concept: 'Problems',
    name: 'Paranormal Infestation',
    description: 'Sites overrun by hostile spectral entities.',
    fields: { severity: 'high' },
  },
  {
    id: 'value-propositions-removal-service',
    concept: 'Value propositions',
    name: 'Removal Service',
    description: 'Rapid response spectral removal.',
    fields: { price: 'premium' },
  },
]

describe('parseConfig / hasNeed (needs[] capability gating)', () => {
  it('parses needs[] and runtime pins from nn-config JSON', () => {
    const config = loadCore().parseConfig(
      JSON.stringify({ needs: ['feedback-export'], runtime: { cdn: 'https://cdn/x.js' } }),
    )
    expect(config.needs).toEqual(['feedback-export'])
    expect(config.runtime['cdn']).toBe('https://cdn/x.js')
  })

  it('defaults to dormant needs[] on empty or corrupt config', () => {
    expect(loadCore().parseConfig('').needs).toEqual([])
    expect(loadCore().parseConfig('not-json').needs).toEqual([])
  })

  it('gates export UI on the feedback-export need', () => {
    const core = loadCore()
    expect(core.hasNeed({ needs: ['feedback-export'], runtime: {} }, 'feedback-export')).toBe(true)
    expect(core.hasNeed({ needs: [], runtime: {} }, 'feedback-export')).toBe(false)
  })
})

describe('parseSlots (nn-schema / nn-model hydration input)', () => {
  it('parses populated schema and model slots', () => {
    const { schema, model } = loadCore().parseSlots(
      JSON.stringify({ concepts: [{ name: 'Problems' }] }),
      JSON.stringify({ meta: { title: 'Ghostbusters' }, elements: [] }),
    )
    expect((schema['concepts'] as unknown[]).length).toBe(1)
    expect((model['meta'] as Record<string, unknown>)['title']).toBe('Ghostbusters')
  })

  it('throws a named error on corrupt slot JSON', () => {
    expect(() => loadCore().parseSlots('{{{', '{}')).toThrow(/schema/i)
    expect(() => loadCore().parseSlots('{}', '{{{')).toThrow(/model/i)
  })
})

describe('resolveElementId (concept + name slug contract)', () => {
  it('matches the procedure id contract', () => {
    expect(loadCore().resolveElementId('Problems', 'Paranormal Infestation')).toBe(
      'problems-paranormal-infestation',
    )
  })

  it('handles multi-word concepts', () => {
    expect(loadCore().resolveElementId('Value propositions', 'Removal Service')).toBe(
      'value-propositions-removal-service',
    )
  })
})

describe('filterElements (console search)', () => {
  it('matches across name, concept, description, and field values', () => {
    const core = loadCore()
    expect(core.filterElements(sampleElements, 'spectral').length).toBe(2)
    expect(core.filterElements(sampleElements, 'premium').map((e) => e.id)).toEqual([
      'value-propositions-removal-service',
    ])
  })

  it('is case-insensitive and returns everything on empty query', () => {
    const core = loadCore()
    expect(core.filterElements(sampleElements, 'PARANORMAL').length).toBe(1)
    expect(core.filterElements(sampleElements, '').length).toBe(2)
  })
})
