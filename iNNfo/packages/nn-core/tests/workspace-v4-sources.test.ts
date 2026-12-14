import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { parseKnowledge, validateKnowledge } from '../src/index.js'
import { extractSubmodelRefs } from '../src/recursiveParser/workspace.js'

describe('Sources catalog against the sources blueprint', () => {
  const specPath = path.resolve(__dirname, '../../../specs/bluepriNNts/sources/spec_NN.md')

  it('validates a Level 3 sources catalog against the sources blueprint', () => {
    const sampleCatalog = `---
level: 3
parent_spec:
  name: "sources"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sources/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Test Sources"
---

# NN index

* [[Source]]

# NN Source

## NN Source: Entrevista Operaciones
summary:: A recorded operations interview.
tags:: [operaciones, interno]
source_knowledge:: sources/import/docs/interview.txt_sidecar_NN.md

## NN Source: Regulacion Oficial
summary:: The regulation as captured on its publication date.
tags:: [compliance, externo]
source_knowledge:: sources/import/web/regulation-2026.html_sidecar_NN.md
`

    const parsed = parseKnowledge(sampleCatalog)
    expect(parsed.frontmatter?.title).toBe('Test Sources')
    expect(parsed.elements.get('Source')?.length).toBe(2)

    const sources = parsed.elements.get('Source')!
    const s1 = sources.find((s) => s.name === 'Entrevista Operaciones')
    expect(s1?.fields.source_knowledge).toBe('sources/import/docs/interview.txt_sidecar_NN.md')

    const s2 = sources.find((s) => s.name === 'Regulacion Oficial')
    expect(s2?.fields.source_knowledge).toBe(
      'sources/import/web/regulation-2026.html_sidecar_NN.md',
    )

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

  it('extractSubmodelRefs reads source_knowledge and artifact_knowledge without dual-reading retired fields', () => {
    const freshRefs = extractSubmodelRefs(
      `# NN Source\n## NN Source: S1\nsource_knowledge:: sources/import/s1_NN.md\n# NN Artifact\n## NN Artifact: A1\nartifact_knowledge:: artifacts/a1_NN.md\n`,
      'domaiNN_NN.md',
    )
    expect(freshRefs.map((r) => r.path)).toEqual(['sources/import/s1_NN.md', 'artifacts/a1_NN.md'])

    const legacyRefs = extractSubmodelRefs(
      `# NN Source\n## NN Source: S1\nsource_model:: sources/import/s1_NN.md\n# NN Artifact\n## NN Artifact: A1\nartifact_model:: artifacts/a1_NN.md\n`,
      'domaiNN_NN.md',
    )
    expect(legacyRefs).toEqual([])
  })
})
