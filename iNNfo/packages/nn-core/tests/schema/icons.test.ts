import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  CONSOLE_ICONS,
  LEGACY_ICONS,
  VALID_ICONS,
  isKnownIcon,
  validateIcons,
} from '../../src/schema/icons.js'
import { resolveBlueprintSchema } from '../../src/schema/index.js'
import { applyMutation, parseKnowledge } from '../../src/index.js'

/**
 * `icon::` names a glyph the console can draw. Before this check an unknown
 * name was silently replaced by a placeholder, so a bluepriNNt looked fine
 * until someone opened the console.
 *
 * The accepted set is the console's map plus the names the shipped
 * bluepriNNts already publish, so the check refuses a NEW invented name
 * without invalidating a published document.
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

describe('the icon registry', () => {
  it('mirrors the console map: adding an icon there means adding it here', () => {
    expect([...CONSOLE_ICONS].sort()).toEqual(consoleIconsFromRenderer())
  })

  it('accepts everything the console renders', () => {
    for (const icon of CONSOLE_ICONS) expect(isKnownIcon(icon), icon).toBe(true)
  })

  it('carries no duplicates and no name in both halves', () => {
    expect(new Set(CONSOLE_ICONS).size).toBe(CONSOLE_ICONS.length)
    expect(new Set(LEGACY_ICONS).size).toBe(LEGACY_ICONS.length)
    const shared = LEGACY_ICONS.filter((icon) => CONSOLE_ICONS.includes(icon))
    expect(shared).toEqual([])
  })

  it('keeps the accepted set equal to both halves', () => {
    expect(VALID_ICONS.size).toBe(CONSOLE_ICONS.length + LEGACY_ICONS.length)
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

  it('lists the valid icons in the error', () => {
    const [diagnostic] = validateIcons([{ name: 'Work', icon: 'made-up-glyph' }])
    for (const icon of CONSOLE_ICONS) expect(diagnostic.message).toContain(icon)
  })

  it('accepts an icon the console renders', () => {
    expect(validateIcons([{ name: 'Work', icon: 'users' }])).toEqual([])
  })

  it('accepts an already-published name so the shipped corpus keeps compiling', () => {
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
    for (const entry of readdirSync(TEMPLATES, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const spec = join(TEMPLATES, entry.name, 'spec_NN.md')
      if (!existsSync(spec)) continue
      const { errors } = resolveBlueprintSchema(readFileSync(spec, 'utf-8'), (ref) => {
        const included = join(TEMPLATES, ref.name, 'spec_NN.md')
        return existsSync(included) ? readFileSync(included, 'utf-8') : null
      })
      for (const error of errors) {
        if ((error as { code?: string }).code === 'INVALID_ICON') {
          offenders.push(`${entry.name}: ${error.message}`)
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
