import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CONSOLE_ICONS, VALID_ICONS, isKnownIcon, validateIcons } from '../../src/schema/icons.js'
import { resolveBlueprintSchema } from '../../src/schema/index.js'
import { applyMutation, parseKnowledge } from '../../src/index.js'

/**
 * `icon::` names a glyph the console can draw. The accepted set is the generated
 * Lucide catalog: `nn-icons.js` carries it and `icon-names.generated.ts` lists the
 * same names, both written by `scripts/generate/generate-nn-icons.mjs`. There is no second
 * list and no placeholder, so an unknown name is refused rather than drawn.
 */

const here = import.meta.dirname!
const REPO_ROOT = join(here, '..', '..', '..', '..', '..')
const CONSOLE_DIR = join(REPO_ROOT, 'iNNfo', 'specs', 'bluepriNNts', 'console')
const TEMPLATES = join(REPO_ROOT, 'iNNfo', 'specs', 'bluepriNNts')

/** The keys of the console's `ICONS` map, read from the renderer itself. */
function consoleIconsFromRenderer(): string[] {
  const source = readFileSync(join(CONSOLE_DIR, 'nn-icons.js'), 'utf-8')
  return [...source.matchAll(/^\s+"([a-z0-9-]+)":/gm)].map((match) => match[1]).sort()
}

/** Every canonical template spec, including the composition roots at the top level. */
function templateSpecs(): string[] {
  const specs: string[] = []
  for (const entry of readdirSync(TEMPLATES, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const spec = join(TEMPLATES, entry.name, 'spec_NN.md')
      if (existsSync(spec)) specs.push(spec)
    } else if (/_spec_NN\.md$/i.test(entry.name)) {
      specs.push(join(TEMPLATES, entry.name))
    }
  }
  return specs
}

describe('the icon registry', () => {
  it('mirrors the console map: both halves are rendered from the same catalog', () => {
    expect([...CONSOLE_ICONS].sort()).toEqual(consoleIconsFromRenderer())
  })

  it('accepts everything the console renders', () => {
    for (const icon of CONSOLE_ICONS) expect(isKnownIcon(icon), icon).toBe(true)
  })

  it('carries no duplicates', () => {
    expect(new Set(CONSOLE_ICONS).size).toBe(CONSOLE_ICONS.length)
  })

  it('accepts exactly the names the map carries, with no second list', () => {
    expect(VALID_ICONS.size).toBe(CONSOLE_ICONS.length)
  })
})

describe('validateIcons', () => {
  it('refuses a name no renderer knows, and names it', () => {
    const diagnostics = validateIcons([{ name: 'Work', icon: 'made-up-glyph' }])
    expect(diagnostics).toHaveLength(1)
    expect(diagnostics[0].code).toBe('INVALID_ICON')
    expect(diagnostics[0].severity).toBe('error')
    expect(diagnostics[0].path).toBe('Concept Definition.Work.icon')
    expect(diagnostics[0].message).toContain('"made-up-glyph"')
  })

  it('points at the catalog instead of printing its thousands of names', () => {
    const [diagnostic] = validateIcons([{ name: 'Work', icon: 'made-up-glyph' }])
    expect(diagnostic.message).toContain('nn-icons.js')
    expect(diagnostic.message).toContain('node scripts/generate/generate-nn-icons.mjs')
    expect(diagnostic.message).not.toContain('a-arrow-down')
  })

  it('accepts an icon the console renders', () => {
    expect(validateIcons([{ name: 'Work', icon: 'users' }])).toEqual([])
  })

  it('accepts a Lucide alias the catalog carries', () => {
    expect(validateIcons([{ name: 'Work', icon: 'book-open' }])).toEqual([])
  })

  it('matches the console, which lowercases before looking the name up', () => {
    expect(validateIcons([{ name: 'Work', icon: 'Users' }])).toEqual([])
  })

  it('says nothing about a concept that declares no icon', () => {
    expect(validateIcons([{ name: 'Work' }])).toEqual([])
    expect(validateIcons([{ name: 'Work', icon: '  ' }])).toEqual([])
  })
})

describe('a composed bluepriNNt', () => {
  const invented = `---
title: Probe
blueprint_name: probe
---

# NN Concept Definition

## NN Concept Definition: Work
slug:: work
icon:: made-up-glyph
type:: list
`

  it('reports INVALID_ICON through resolveBlueprintSchema', () => {
    const { errors } = resolveBlueprintSchema(invented)
    expect(errors.map((error) => (error as { code?: string }).code)).toContain('INVALID_ICON')
  })

  it('accepts a rendered icon', () => {
    const { errors } = resolveBlueprintSchema(invented.replace('made-up-glyph', 'layers'))
    expect(errors).toEqual([])
  })

  it('accepts every icon the shipped bluepriNNts publish', () => {
    const offenders: string[] = []
    for (const spec of templateSpecs()) {
      const { errors } = resolveBlueprintSchema(readFileSync(spec, 'utf-8'), (ref) => {
        const included = join(TEMPLATES, ref.name, 'spec_NN.md')
        return existsSync(included) ? readFileSync(included, 'utf-8') : null
      })
      for (const error of errors) {
        if ((error as { code?: string }).code === 'INVALID_ICON') {
          offenders.push(`${spec}: ${error.message}`)
        }
      }
    }
    expect(offenders).toEqual([])
  })
})

describe('add_concept (the write path)', () => {
  const BLUEPRINT = `---
title: Probe
blueprint_name: probe
level: 2
---

# NN Concept Definition

## NN Concept Definition: Work
slug:: work
icon:: layers
type:: list
`

  it('refuses an icon no renderer knows, before it is written', () => {
    const model = parseKnowledge(BLUEPRINT)
    const result = applyMutation(model, 'add_concept', {
      conceptName: 'Steps',
      type: 'list',
      icon: 'made-up-glyph',
    })
    expect(result.success).toBe(false)
    expect(result.errors![0].message).toContain('INVALID_ICON')
    expect(result.errors![0].message).toContain('made-up-glyph')
    expect(model.elements.get('Concept Definition')!.some((d) => d.name === 'Steps')).toBe(false)
  })

  it('writes an icon the console renders', () => {
    const model = parseKnowledge(BLUEPRINT)
    const result = applyMutation(model, 'add_concept', {
      conceptName: 'Steps',
      type: 'list',
      icon: 'list-ordered',
    })
    expect(result.success).toBe(true)
    expect(model.elements.get('Concept Definition')!.some((d) => d.name === 'Steps')).toBe(true)
  })
})
