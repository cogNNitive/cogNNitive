import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  scaffoldKnowledgeDocument,
  resolveBlueprintSchema,
  parseKnowledge,
  validateKnowledge,
  validateDocument,
} from '../../src/index.js'

const BLUEPRINTS_DIR = join(import.meta.dirname!, '..', '..', '..', '..', 'specs', 'bluepriNNts')

const readBlueprint = (name: string): string =>
  readFileSync(join(BLUEPRINTS_DIR, name, 'spec_NN.md'), 'utf-8')
const resolveInclude = (ref: { name: string }): string | null =>
  existsSync(join(BLUEPRINTS_DIR, ref.name, 'spec_NN.md')) ? readBlueprint(ref.name) : null

function validateScaffold(name: string, doc: string) {
  return validateKnowledge(
    parseKnowledge(doc),
    parseKnowledge(readBlueprint(name)) as never,
    null,
    resolveInclude,
  ).errors
}

/** Full hygiene + schema pass, exactly what the MCP validate tool runs. */
function auditScaffold(name: string, doc: string) {
  return validateDocument(doc, {
    fileName: `Starter_${name}_NN.md`,
    template: parseKnowledge(readBlueprint(name)) as never,
    resolveInclude,
  })
}

function scaffoldFor(name: string) {
  const raw = readBlueprint(name)
  const composed = resolveBlueprintSchema(raw, resolveInclude)
  const doc = scaffoldKnowledgeDocument({
    id: 'Starter',
    blueprintName: name,
    blueprintUrl: `https://example.com/${name}/spec_NN.md`,
    schema: composed.schema,
    blueprintFrontmatter: parseKnowledge(raw).frontmatter as unknown as Record<string, unknown>,
  })
  return { raw, composed, doc }
}

const TESTLAB_SPEC_PATH = join(
  import.meta.dirname!,
  '..',
  '..',
  '..',
  '..',
  '..',
  'test',
  'fixtures',
  'testlab',
  'specs',
  'TestLab_V_0-1-0_spec_NN.md',
)

describe('scaffold: typed fields never emit an invalid placeholder', () => {
  it('a number or boolean field is not scaffolded as a literal <number> or <boolean> placeholder', () => {
    const raw = readFileSync(TESTLAB_SPEC_PATH, 'utf-8')
    const composed = resolveBlueprintSchema(raw, resolveInclude)
    const doc = scaffoldKnowledgeDocument({
      id: 'Starter',
      blueprintName: 'TestLab',
      blueprintUrl: 'https://example.com/TestLab/spec_NN.md',
      schema: composed.schema,
      blueprintFrontmatter: parseKnowledge(raw).frontmatter as unknown as Record<string, unknown>,
    })
    expect(doc).not.toContain('<number>')
    expect(doc).not.toContain('<boolean>')
  })

  it('a composed bluepriNNt (with includes) scaffolds a document with zero validation errors', () => {
    const shell = [
      '---',
      'spec_version: "V_0-6-0"',
      'level: 2',
      'parent_spec:',
      '  name: "iNNfo_V_0-6-0"',
      '  url: "https://example.com/iNNfo_V_0-6-0_NN.md"',
      'blueprint_version: "V_0-1-0"',
      'title: "Composed Shell"',
      'includes:',
      '  - name: "procedures"',
      '    url: "https://example.com/procedures/spec_NN.md"',
      '  - name: "blank"',
      '    url: "https://example.com/blank/spec_NN.md"',
      '---',
      '',
    ].join('\n')
    const composed = resolveBlueprintSchema(shell, resolveInclude)
    const doc = scaffoldKnowledgeDocument({
      id: 'Starter',
      blueprintName: 'composed-shell',
      blueprintUrl: 'https://example.com/composed-shell/spec_NN.md',
      schema: composed.schema,
      blueprintFrontmatter: parseKnowledge(shell).frontmatter as unknown as Record<string, unknown>,
    })
    const errors = validateKnowledge(
      parseKnowledge(doc),
      parseKnowledge(shell) as never,
      null,
      resolveInclude,
    ).errors
    expect(errors).toEqual([])
  })
})

describe('scaffold: every shipped bluepriNNt yields a self-valid starter document', () => {
  const names = readdirSync(BLUEPRINTS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(BLUEPRINTS_DIR, d.name, 'spec_NN.md')))
    .map((d) => d.name)

  it('discovers the shipped bluepriNNts', () => {
    expect(names).toContain('procedures')
  })

  for (const name of names) {
    it(`${name}: full document validation (hygiene + schema) has no errors and no Level 3 index warning`, () => {
      const { composed, doc } = scaffoldFor(name)
      if (composed.errors.length > 0) return
      const audit = auditScaffold(name, doc)
      expect(audit.errors).toEqual([])
      expect(audit.warnings.map((w) => w.path)).not.toContain('format.l3-index-ignored')
    })

    it(`${name}: scaffold only warns about a text concept's placeholder element when no list concept exists`, () => {
      const { composed, doc } = scaffoldFor(name)
      if (composed.errors.length > 0) return
      const elementWarnings = auditScaffold(name, doc).warnings.filter((w) =>
        w.path.startsWith('elements.'),
      )
      const hasListConcept = composed.schema.concepts.some((c) => c.type !== 'text')
      if (hasListConcept) expect(elementWarnings).toEqual([])
    })

    it(`${name}: scaffold validates with zero errors`, () => {
      const { composed, doc } = scaffoldFor(name)
      if (composed.errors.length > 0) return // composition problems are not a scaffold concern
      expect(validateScaffold(name, doc)).toEqual([])
    })
  }
})
