import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { parseKnowledge, validateKnowledge } from '../src/index.js'

describe('Polymorphic sources against the sources blueprint', () => {
  const specPath = path.resolve(__dirname, '../../../specs/bluepriNNts/sources/spec_NN.md')

  it('validates a Level 3 polymorphic sources catalog against the sources blueprint', () => {
    const sampleCatalog = `---
level: 3
parent_spec:
  name: "sources"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sources/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Test Polymorphic Sources"
---

# NN index

* [[Source]]

# NN Source

## NN Source: Entrevista Operaciones
type:: local_file
origin_uri:: sources/import/docs/interview.txt
raw_path:: sources/import/docs/interview.txt
format:: md
summary:: A recorded operations interview.
status:: ready
tags:: [operaciones, interno]
source_model:: sources/import/docs/interview.txt_sidecar_NN.md

## NN Source: Regulacion Oficial
type:: url_snapshot
origin_uri:: https://cnv.gob.ar/normativas/resolucion-2026-890.html
raw_path:: sources/import/web/regulation-2026.html
format:: html
summary:: The regulation as captured on its publication date.
status:: ready
tags:: [compliance, externo]
source_model:: sources/import/web/regulation-2026.html_sidecar_NN.md
`

    const parsed = parseKnowledge(sampleCatalog)
    expect(parsed.frontmatter?.title).toBe('Test Polymorphic Sources')
    expect(parsed.elements.get('Source')?.length).toBe(2)

    const sources = parsed.elements.get('Source')!
    const s1 = sources.find((s) => s.name === 'Entrevista Operaciones')
    expect(s1?.fields.type).toBe('local_file')
    expect(s1?.fields.source_model).toBe('sources/import/docs/interview.txt_sidecar_NN.md')

    const s2 = sources.find((s) => s.name === 'Regulacion Oficial')
    expect(s2?.fields.type).toBe('url_snapshot')
    expect(s2?.fields.origin_uri).toBe('https://cnv.gob.ar/normativas/resolucion-2026-890.html')

    const specContent = fs.readFileSync(specPath, 'utf8')
    const templateDoc = {
      name: 'sources',
      level: 2 as const,
      parentName: 'iNNfo_V_0-6-0',
      frontmatter: {
        spec_version: 'V_0-5-0',
        spec_url:
          'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sources/spec_NN.md',
        level: 2 as const,
        relationship_types: {},
      },
      rawContent: specContent,
    }

    const result = validateKnowledge(parsed, templateDoc, null)
    if (!result.valid) console.log('Validation errors:', JSON.stringify(result.errors, null, 2))
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })
})
