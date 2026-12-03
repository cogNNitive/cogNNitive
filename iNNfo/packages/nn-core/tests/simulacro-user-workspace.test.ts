import { describe, it, expect } from 'vitest'
import {
  parseKnowledge,
  validateKnowledge,
  resolveBlueprintSchema,
  checkRemovedMarkerConstructs,
} from '../src/index.js'

const DOMAIN_DOC = [
  '---',
  'level: 3',
  'blueprint_version: "V_0-1-0"',
  'parent_spec:',
  "  name: \"domaiNN\"",
  "  url: \"https://example.com/domaiNN/spec_NN.md\"",
  'knowledge_version: "V_0-1-0"',
  'title: "TestLab Local Workspace"',
  '---',
  '',
  '# NN Templates',
  '## NN Templates: Local Shelf',
  'path:: specs/bluepriNNts/shelf/spec_NN.md',
  '',
  '# NN Models',
  '## NN Models: Local Catalog',
  'path:: kNNowledge/catalog_NN.md',
  '',
  '# NN Skills',
  '## NN Skills: nn-innfo',
  'path:: skills/nn-innfo/SKILL.md',
  '',
].join('\n')

const PART_SPEC = [
  '---',
  'spec_version: "V_0-6-0"',
  'level: 2',
  'blueprint_version: "V_0-1-0"',
  'title: "Catalog Items"',
  '---',
  '',
  '# NN Concept Definition',
  '## NN Concept Definition: Item',
  'type:: list',
  '',
  '# NN Field Definition',
  '## NN Field Definition: summary',
  'concept:: Item',
  'type:: string',
  '',
].join('\n')

const SHELL_SPEC = [
  '---',
  'spec_version: "V_0-6-0"',
  'level: 2',
  'blueprint_version: "V_0-1-0"',
  'title: "Composed Catalog"',
  'includes:',
  '  - name: "catalog-items"',
  '    url: "https://example.com/catalog-items/spec_NN.md"',
  '---',
  '',
].join('\n')

const MODEL_DOC = [
  '---',
  'spec_version: "V_0-6-0"',
  'level: 3',
  'blueprint_version: "V_0-1-0"',
  'knowledge_version: "V_0-1-0"',
  'title: "Local Catalog Model"',
  'parent_spec:',
  '  name: "composed-catalog_V_0-1-0"',
  '  url: "https://example.com/composed-catalog/spec_NN.md"',
  '---',
  '',
  '# NN Item',
  '## NN Item: First Entry',
  'summary:: Validated through composed include.',
  '',
].join('\n')

const LEGACY_MARKER_SPEC = [
  '---',
  'spec_version: "V_0-2-0"',
  'level: 2',
  'blueprint_version: "V_0-1-0"',
  'title: "Legacy Marker Spec"',
  '---',
  '',
  '# NN Concept Definition',
  '## NN Concept Definition: Entry',
  'type:: list',
  '',
  '# NN Marker Definition',
  '## NN Marker Definition: complexity',
  'type:: scale',
  '',
].join('\n')

const LEGACY_MARKER_MODEL = [
  '---',
  'spec_version: "V_0-2-0"',
  'level: 3',
  'blueprint_version: "V_0-1-0"',
  'knowledge_version: "V_0-1-0"',
  'title: "Legacy Marker Model"',
  '---',
  '',
  '# NN Entry',
  '## NN Entry: Alpha',
  '',
  '# NN matrices: item-markers matrix',
  '| Entry \\ Marker | complexity |',
  '| :--- | :---: |',
  '| Alpha | 50 |',
  '',
].join('\n')

describe('User Workspace Refactorization (composed blueprint & removed markers)', () => {
  it('1. parses a Level 3 workspace entrypoint with Templates, Models, and Skills sections', () => {
    const parsed = parseKnowledge(DOMAIN_DOC)
    expect(parsed.frontmatter?.level).toBe(3)
    expect(parsed.frontmatter?.title).toBe('TestLab Local Workspace')
    expect(parsed.elements.has('Templates')).toBe(true)
    expect(parsed.elements.has('Models')).toBe(true)
    expect(parsed.elements.has('Skills')).toBe(true)
  })

  it('2. validates a user domain model against a local composed blueprint', () => {
    const parsed = parseKnowledge(MODEL_DOC)
    expect(parsed.frontmatter?.level).toBe(3)
    expect(parsed.elements.has('Item')).toBe(true)

    const template = parseKnowledge(SHELL_SPEC)
    const resolveInclude = (inc: { name: string }) =>
      inc.name === 'catalog-items' ? PART_SPEC : null

    const { schema } = resolveBlueprintSchema(SHELL_SPEC, resolveInclude)
    expect(schema.concepts.map((c) => c.name)).toContain('Item')

    const result = validateKnowledge(parsed, template, null, { resolveInclude })
    expect(result.valid).toBe(true)
    expect(result.errors).toEqual([])
  })

  it('3. reports MARKERS_REMOVED with marker names on legacy marker-bearing models and specs', () => {
    const parsedModel = parseKnowledge(LEGACY_MARKER_MODEL)
    const modelDiags = checkRemovedMarkerConstructs(parsedModel, 'legacy_model_NN.md')
    expect(modelDiags).toHaveLength(1)
    expect(modelDiags[0].code).toBe('MARKERS_REMOVED')
    expect(modelDiags[0].meta?.matrixColumns).toContain('complexity')

    const parsedSpec = parseKnowledge(LEGACY_MARKER_SPEC)
    const specDiags = checkRemovedMarkerConstructs(parsedSpec, 'legacy_spec_NN.md')
    expect(specDiags).toHaveLength(1)
    expect(specDiags[0].code).toBe('MARKERS_REMOVED')
    expect(specDiags[0].meta?.markers).toContain('complexity')
  })
})
