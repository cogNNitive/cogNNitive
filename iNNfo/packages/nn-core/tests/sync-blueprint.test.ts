import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { extractBlueprintSchemaFromContent } from '../src/schema/extract.js'

const BP = join(import.meta.dirname, '../../../specs/bluepriNNts')
const load = (name: string) => readFileSync(join(BP, name, 'spec_NN.md'), 'utf-8')

const fieldsOf = (content: string, concept: string) => {
  const schema = extractBlueprintSchemaFromContent(content)
  const found = schema.concepts.find((c) => c.name === concept)
  return { found, fields: new Map((found?.fields ?? []).map((f) => [f.name, f])) }
}

describe('sources blueprint: Synchronization & Source concepts', () => {
  const sourcesSpec = load('sources')
  const { found, fields } = fieldsOf(sourcesSpec, 'Synchronization')
  const sourceFields = fieldsOf(sourcesSpec, 'Source').fields

  it('declares the Synchronization concept', () => {
    expect(found).toBeDefined()
  })

  it('declares alias, origin_uri, kind and status on Synchronization (no state)', () => {
    expect([...fields.keys()]).toEqual(
      expect.arrayContaining(['alias', 'origin_uri', 'kind', 'status']),
    )
    expect(fields.has('state')).toBe(false)
    expect(fields.get('kind')?.options).toEqual(['file', 'folder'])
    expect(fields.get('status')?.options).toEqual(['active', 'paused'])
  })

  it('declares source_knowledge on Source and drops retired duplicate fields', () => {
    expect([...sourceFields.keys()]).toEqual(
      expect.arrayContaining(['summary', 'source_knowledge']),
    )
    expect(sourceFields.get('source_knowledge')?.type).toBe('knowledge')
    for (const retired of ['type', 'format', 'raw_path', 'origin_uri', 'status', 'source_model']) {
      expect(sourceFields.has(retired)).toBe(false)
    }
  })
})

describe('artifacts blueprint: Artifact concept', () => {
  const { fields } = fieldsOf(load('artifacts'), 'Artifact')

  it('declares artifact_knowledge and drops artifact_model', () => {
    expect(fields.get('artifact_knowledge')?.type).toBe('knowledge')
    expect(fields.has('artifact_model')).toBe(false)
  })
})

describe('sidecar blueprint: origin keys', () => {
  const content = load('sidecar')
  const { fields } = fieldsOf(content, 'Sidecar')

  it('declares the four origin keys', () => {
    expect([...fields.keys()]).toEqual(
      expect.arrayContaining(['synchronization', 'origin_path', 'origin_uri', 'retrieved_at']),
    )
  })

  it('does not declare the legacy download keys', () => {
    expect(content).not.toMatch(/source_url/)
    expect(content).not.toMatch(/downloaded_at/)
  })
})
