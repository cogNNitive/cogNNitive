import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CORE_BLUEPRINT_NATURE, parseNature, natureOfBlueprint } from '../../src/schema/nature.js'
import { parseFrontmatter } from '../../src/index.js'

describe('parseNature', () => {
  it('returns no nature and no diagnostics when the block is absent', () => {
    expect(parseNature({})).toEqual({ diagnostics: [] })
  })

  it('reads a valid nature', () => {
    const { nature, diagnostics } = parseNature({
      nature: { structure: 'members', ownership: 'derived' },
    })
    expect(nature).toEqual({ structure: 'members', ownership: 'derived' })
    expect(diagnostics).toEqual([])
  })

  it('flags an unknown structure and resolves no nature', () => {
    const { nature, diagnostics } = parseNature({
      nature: { structure: 'collection', ownership: 'derived' },
    })
    expect(nature).toBeUndefined()
    expect(diagnostics.map((d) => d.code)).toEqual(['NATURE_UNKNOWN_STRUCTURE'])
  })

  it('flags an unknown ownership', () => {
    const { diagnostics } = parseNature({
      nature: { structure: 'catalog', ownership: 'immutable' },
    })
    expect(diagnostics.map((d) => d.code)).toEqual(['NATURE_UNKNOWN_OWNERSHIP'])
  })

  it('flags a non-mapping nature', () => {
    const { diagnostics } = parseNature({ nature: 'members' })
    expect(diagnostics.map((d) => d.code)).toEqual(['NATURE_INVALID_SHAPE'])
  })
})

describe('natureOfBlueprint', () => {
  it('resolves the declared core collections', () => {
    expect(natureOfBlueprint('sources')).toEqual({ structure: 'catalog', ownership: 'derived' })
    expect(natureOfBlueprint('artifacts')).toEqual({ structure: 'catalog', ownership: 'derived' })
    expect(natureOfBlueprint('procedures')).toEqual({ structure: 'catalog', ownership: 'derived' })
  })

  it('declares the changes collection as members/derived', () => {
    expect(natureOfBlueprint('changes')).toEqual({ structure: 'members', ownership: 'derived' })
  })

  it('declares the executions and sidecar collections as members', () => {
    // `executions` is authored and still structure: the split is the declaration,
    // never the ownership.
    expect(natureOfBlueprint('executions')).toEqual({ structure: 'members', ownership: 'authored' })
    expect(natureOfBlueprint('sidecar')).toEqual({ structure: 'members', ownership: 'derived' })
  })

  it('returns undefined for undeclared or domain-local blueprints', () => {
    expect(natureOfBlueprint('workspace')).toBeUndefined()
    expect(natureOfBlueprint('business')).toBeUndefined()
    // The container and the starting point are not units: declaring them structure
    // would leave the Knowledge view of a scratch domain empty.
    expect(natureOfBlueprint('domaiNN')).toBeUndefined()
    expect(natureOfBlueprint('blank')).toBeUndefined()
  })

  it('mirrors every core blueprint that declares nature in its frontmatter', () => {
    // The frontmatter is the single source of truth; this map is its compiled
    // projection. A blueprint declaring a nature the map does not carry (or the
    // reverse) is drift, and it is exactly how the two lists would diverge.
    const root = join(dirname(fileURLToPath(import.meta.url)), '../../../../..')
    const blueprintsDir = join(root, 'iNNfo', 'specs', 'bluepriNNts')
    const declared: Record<string, { structure: string; ownership: string }> = {}
    for (const entry of readdirSync(blueprintsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const specPath = join(blueprintsDir, entry.name, 'spec_NN.md')
      if (!existsSync(specPath)) continue
      const parsed = parseNature(parseFrontmatter(readFileSync(specPath, 'utf8')))
      expect(parsed.diagnostics, `${entry.name} declares an invalid nature`).toEqual([])
      if (parsed.nature) declared[entry.name] = parsed.nature
    }
    expect(Object.keys(declared).sort()).toEqual(Object.keys(CORE_BLUEPRINT_NATURE).sort())
    for (const [name, nature] of Object.entries(declared)) {
      expect(natureOfBlueprint(name), `${name} drifted from its frontmatter`).toEqual(nature)
    }
  })
})
