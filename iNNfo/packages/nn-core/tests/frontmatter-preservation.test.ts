import { describe, it, expect } from 'vitest'
import { parseKnowledge, serializeKnowledge } from '../src/parser/index.js'

/**
 * A Level-2 blueprint whose frontmatter carries keys the constructed emit path
 * does not model (`procedures`, `relationship_types`). Regression: mutating a
 * *known* key switched `serializeKnowledge` off the raw-frontmatter path and
 * silently dropped these keys.
 */
const BLUEPRINT = `---
spec_version: "V_0-5-0"
spec_url: "specs/bluepriNNts/accounting/V_0-2-0/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-5-0"
  url: "https://example.com/iNNfo_V_0-5-0_NN.md"
title: "Accounting App"
blueprint_name: "accounting"
blueprint_version: "V_0-2-0"
procedures:
  - id: "quarter-close"
    name: "Cierre Contable Trimestral"
    path: "procedures/quarter_close_procedures_NN.md"
relationship_types:
  hierarchy:
    enabled: true
    via: "index block"
  evaluable_matrix:
    enabled: true
  graph_edge:
    enabled: false
  sequence:
    enabled: false
---

# NN index

* [[Entity]]
`

describe('serializeKnowledge preserves unmanaged frontmatter keys', () => {
  it('keeps the author text when nothing changed (raw-frontmatter path)', () => {
    const out = serializeKnowledge(parseKnowledge(BLUEPRINT))
    expect(out).toContain('procedures:')
    expect(out).toContain('relationship_types:')
  })

  it('keeps unrecognised keys after a managed key is mutated (bump_version)', () => {
    const model = parseKnowledge(BLUEPRINT)
    // What `bumpBlueprintVersion` does: change one known key in place, then save.
    model.frontmatter.blueprint_version = 'V_0-2-1'

    const out = serializeKnowledge(model)

    expect(out).toContain('blueprint_version: "V_0-2-1"')
    // The unmanaged keys must survive the reconstructed emit path.
    expect(out).toContain('procedures:')
    expect(out).toContain('quarter_close_procedures_NN.md')
    expect(out).toContain('relationship_types:')
    expect(out).toContain('sequence:')
  })

  it('round-trips that mutated document: the unknown keys survive a re-parse', () => {
    const model = parseKnowledge(BLUEPRINT)
    model.frontmatter.blueprint_version = 'V_0-2-1'

    const reparsed = parseKnowledge(serializeKnowledge(model))

    expect(reparsed.frontmatter.blueprint_version).toBe('V_0-2-1')
    expect(reparsed.frontmatter.procedures).toBeDefined()
    expect(reparsed.frontmatter.relationship_types).toBeDefined()
  })
})

describe('constructed frontmatter emit escapes its values (S3)', () => {
  it('keeps a title holding quotes and backslashes through a mutation round trip', () => {
    const model = parseKnowledge(BLUEPRINT)
    const title = 'The "Big" \ Plan: part #1'
    model.frontmatter.title = title
    model.frontmatter.parent_spec = { name: 'iNNfo "next"', url: 'https://example.com/a"b.md' }
    // A repin changes a known key, so the raw frontmatter no longer matches.
    model.frontmatter.blueprint_version = 'V_0-2-1'

    const reparsed = parseKnowledge(serializeKnowledge(model))

    expect(reparsed.parseWarnings ?? []).not.toContainEqual(expect.stringContaining('YAML'))
    expect(reparsed.frontmatter.title).toBe(title)
    expect(reparsed.frontmatter.parent_spec).toEqual({
      name: 'iNNfo "next"',
      url: 'https://example.com/a"b.md',
    })
    expect(reparsed.frontmatter.blueprint_version).toBe('V_0-2-1')
  })
})

describe('constructed frontmatter emit keeps keys it does not model', () => {
  it('round-trips knowledge_dir, last_saved, mode and template after a mutation', () => {
    const model = parseKnowledge(
      BLUEPRINT.replace(
        'blueprint_name: "accounting"\n',
        'blueprint_name: "accounting"\nknowledge_dir: "kNNowledge/"\nlast_saved: "2026-11-28"\nmode: "FILE"\ntemplate:\n  name: "t"\n',
      ),
    )
    model.frontmatter.blueprint_version = 'V_0-2-1'

    const reparsed = parseKnowledge(serializeKnowledge(model))

    expect(reparsed.frontmatter.knowledge_dir).toBe('kNNowledge/')
    expect(reparsed.frontmatter.last_saved).toBe('2026-11-28')
    expect(reparsed.frontmatter.mode).toBe('FILE')
    expect(reparsed.frontmatter.template).toEqual({ name: 't' })
  })
})
