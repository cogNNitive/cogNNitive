/**
 * An element is never dropped by serialize. A concept section skips an element
 * whose parent is in the model, trusting the parent to emit it; when the parent
 * graph is cyclic, or the parent is itself never emitted, nobody emitted it and
 * the next apply_change lost it silently.
 */
import { describe, it, expect } from 'vitest'
import { parseKnowledge, serializeKnowledge } from '../src/index.js'

const DOC = `---
spec_version: "V_0-4-0"
level: 3
title: "S"
---

# NN Preset

## NN Preset: Alpha
slug:: alpha

## NN Preset: Beta
slug:: beta

# NN Layer

## NN Layer: Gamma
slug:: gamma
`

const find = (model: ReturnType<typeof parseKnowledge>, concept: string, slug: string) => {
  const el = model.elements.get(concept)?.find((e) => e.slug === slug)
  if (!el) throw new Error(`missing ${concept}/${slug}`)
  return el
}

const slugsAfterRoundTrip = (model: ReturnType<typeof parseKnowledge>): string[] => {
  const out = serializeKnowledge(model)
  const reparsed = parseKnowledge(out)
  return [...reparsed.elements.entries()].flatMap(([, list]) => list.map((e) => e.slug))
}

describe('serialize never drops an element', () => {
  it('keeps both elements of a two-element parent cycle', () => {
    const model = parseKnowledge(DOC)
    find(model, 'Preset', 'alpha').parentSlug = 'beta'
    find(model, 'Preset', 'beta').parentSlug = 'alpha'
    const slugs = slugsAfterRoundTrip(model)
    expect(slugs).toContain('alpha')
    expect(slugs).toContain('beta')
    expect(slugs).toContain('gamma')
  })

  it('keeps an element whose parent is never emitted (cross-concept cycle)', () => {
    const model = parseKnowledge(DOC)
    // gamma -> alpha -> gamma: alpha's own section skips it, gamma's skips it too.
    find(model, 'Preset', 'alpha').parentSlug = 'gamma'
    find(model, 'Layer', 'gamma').parentSlug = 'alpha'
    const slugs = slugsAfterRoundTrip(model)
    expect(slugs).toContain('alpha')
    expect(slugs).toContain('gamma')
    expect(slugs).toContain('beta')
  })

  it('is deterministic for a cyclic model', () => {
    const build = () => {
      const m = parseKnowledge(DOC)
      find(m, 'Preset', 'alpha').parentSlug = 'beta'
      find(m, 'Preset', 'beta').parentSlug = 'alpha'
      return serializeKnowledge(m)
    }
    expect(build()).toBe(build())
  })
})
