import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseKnowledge, parseFrontmatter, validateKnowledge } from '../src/index'
import { extractBlueprintSchema, extractBlueprintSchemaFromContent } from '../src/index'
import type { SpecDocument } from '../src/types'

const specsRoot = join(import.meta.dirname!, '..', '..', '..', 'specs')

const proceduresModel = (): string =>
  readFileSync(
    join(
      import.meta.dirname!,
      '..',
      '..',
      '..',
      '..',
      'test',
      '_samples_nn',
      'kNNowledge',
      'Ghostbusters_procedures_NN.md',
    ),
    'utf-8',
  )

function readSpec(pathSegments: string): string {
  return readFileSync(join(specsRoot, pathSegments), 'utf-8')
}

describe('Metaplantilla Nivel 1 (specs/)', () => {
  it('level-1 spec declares V_0-1-0 with defiNNe parent and meta-template title', () => {
    const content = readSpec('iNNfo_V_0-1-0_NN.md')
    const fm = parseFrontmatter(content)!
    expect(fm.spec_version).toBe('V_0-1-0')
    expect(fm.level).toBe(1)
    expect(fm.parent_spec!.name).toBe('defiNNe_V_0-1-0')
    expect(fm.title).toContain('Meta-template')
    expect(content).toContain('# NN Concept Definition')
    expect(content).toContain('## NN Concept Definition:')
  })

  it('level-1 spec documents the four root primitives', () => {
    const content = readSpec('iNNfo_V_0-1-0_NN.md')
    for (const primitive of [
      'Concept Definition',
      'Field Definition',
      'Matrix Definition',
      'Marker Definition',
    ]) {
      expect(content).toContain(`## ${primitive}`)
    }
    expect(content).toContain('key:: value')
    expect(content).toContain('## NN <Concept>: <Element>')
  })

  it('procedures template schema extracts concepts, fields, markers, matrices', () => {
    const content = readSpec('bluepriNNts/procedures/spec_NN.md')
    const schema = extractBlueprintSchemaFromContent(content)
    expect(schema.concepts.map((c) => c.name)).toEqual([
      'Procedure',
      'Work',
      'Artifact',
      'Tools',
      'Roles',
    ])
    const work = schema.concepts.find((c) => c.name === 'Work')!
    expect(work.fields!.map((f) => f.name)).toEqual([
      'step_type',
      'next',
      'condition',
      'decision',
      'command',
      'call',
      'executor',
      'input',
      'output',
      'output_status',
      'tool',
    ])
    expect(work.fields!.find((f) => f.name === 'step_type')!.options).toEqual([
      'task',
      'decision',
      'event',
    ])
    expect(work.fields!.find((f) => f.name === 'input')!.target_concepts).toEqual(['Artifact'])
    expect(work.fields!.find((f) => f.name === 'executor')!.options).toEqual([
      'human',
      'agent',
      'engine',
    ])
    const artifact = schema.concepts.find((c) => c.name === 'Artifact')!
    expect(artifact.fields!.map((f) => f.name)).toEqual(['kind', 'at', 'verify', 'required'])
    expect(schema.matrices.map((m) => m.name)).toEqual([
      'work-roles matrix',
      'work-tools matrix',
      'work-artifacts matrix',
    ])
  })

  it('procedures template declares no header input or output field (issue #1532)', () => {
    const content = readSpec('bluepriNNts/procedures/spec_NN.md')
    const schema = extractBlueprintSchemaFromContent(content)
    const procedure = schema.concepts.find((c) => c.name === 'Procedure')!
    const work = schema.concepts.find((c) => c.name === 'Work')!
    expect(procedure.fields!.map((f) => f.name)).toEqual(['category', 'summary', 'short_name'])
    expect(work.fields!.map((f) => f.name)).not.toContain('produces')
    // The prose that explained the three fields goes with them.
    expect(content).not.toMatch(/inputs_required::|outputs_expected::|produces::/)
  })

  it('validates a unified-syntax model against the migrated procedures template', () => {
    const templateContent = readSpec('bluepriNNts/procedures/spec_NN.md')
    const templateDoc: SpecDocument = {
      name: 'procedures_V_0-3-0',
      level: 2,
      parentName: 'iNNfo_V_0-3-0',
      frontmatter: parseFrontmatter(templateContent)!,
      rawContent: templateContent,
    }

    const model = parseKnowledge(
      `---
spec_version: "V_0-3-0"
level: 3
knowledge_version: "V_1-0-0"
title: "Review Flow"
parent_spec:
  name: "procedures_V_0-3-0"
  url: "https://example.com/procedures_V_0-3-0_NN.md"
---

> [!NOTE]
> This is an **iNNfo document**.

# NN index

* [[Work]]
* [[Roles]]

# NN Work

## NN Work: Open PR
step_type:: task
Open a pull request for review.

# NN Roles

## NN Roles: Reviewer
Reviews the pull request.

# NN matrices: work-roles matrix
| Work \\ Roles | Reviewer |
| :--- | :---: |
| Open PR | Responsible |
`,
    )

    const result = validateKnowledge(model, templateDoc, null)
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('still parses the shipped core templates with the unified parser', () => {
    for (const p of ['bluepriNNts/procedures/spec_NN.md']) {
      const parsed = parseKnowledge(readSpec(p))
      expect(parsed.elements.has('Concept Definition')).toBe(true)
      expect(parsed.elements.has('Field Definition')).toBe(true)
      expect(parsed.elements.has('Matrix Definition')).toBe(true)
    }
  })

  it('parseKnowledge + extractBlueprintSchema agree with extractBlueprintSchemaFromContent', () => {
    const content = readSpec('bluepriNNts/procedures/spec_NN.md')
    const direct = extractBlueprintSchema(parseKnowledge(content))
    const fromContent = extractBlueprintSchemaFromContent(content)
    expect(direct.concepts.length).toBe(fromContent.concepts.length)
    expect(direct.matrices.length).toBe(fromContent.matrices.length)
  })

  it('the shipped procedures model uses the unified syntax with no legacy markers', () => {
    const content = proceduresModel()
    const body = content.replace(/^---[\s\S]*?---\n/, '')
    expect(body).not.toMatch(/# _NN/)
    expect(body).not.toMatch(/[*-]\s+_NN/)
    expect(body).not.toMatch(/```yaml/)
    const parsed = parseKnowledge(content)
    expect(parsed.elements.size).toBeGreaterThan(0)
  })

  it('parses the Ghostbusters procedures model with key:: value properties', () => {
    const content = proceduresModel()
    const parsed = parseKnowledge(content)
    const work = parsed.elements.get('Work')!
    const triage = work.find((e) => e.name === 'Emergency Call Triage')!
    expect(triage.fields['step_type']).toBe('event')
    expect(triage.fields['parent']).toBeUndefined()
    expect(triage.parentElement?.concept).toBe('Procedure')
    expect(triage.fields['output']).toBe('@dispatch-ticket')
    const [header] = parsed.elements.get('Procedure')!
    expect(header.name).toBe('Standard Ghost Containment Protocol')
    expect(parsed.matrices.some((m) => m.name.toLowerCase() === 'work-roles matrix')).toBe(true)
  })
})
