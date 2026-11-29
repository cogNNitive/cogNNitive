import { describe, expect, it } from 'vitest'
import { validateSampleCoverage, type SampleElement, type SampleSchema } from './sampleCoverage.js'

/**
 * Coverage (delta `blueprint-package-authoring`, S7).
 *
 * The rule the engine can judge is small on purpose: one element per concept, every declared
 * `select` option exercised, and conditional fields only when the package opted into them by
 * declaring them. A package that never declared them must not fail for missing them.
 */

const schema: SampleSchema = {
  concepts: [
    { name: 'Band', selects: { genre: ['rock', 'blues', 'jazz'] }, requiredFields: ['formed_in'] },
    { name: 'Album' },
    { name: 'Venue' },
  ],
}

const ok: SampleElement[] = [
  { concept: 'Band', fields: { genre: ['rock', 'blues'], formed_in: '1994' } },
  { concept: 'Band', fields: { genre: 'jazz' } },
  { concept: 'Album', fields: {} },
  { concept: 'Venue', fields: {} },
]

describe('validateSampleCoverage', () => {
  it('passes when every concept is present, every option is used and every required field is filled', () => {
    expect(validateSampleCoverage(schema, ok)).toEqual({ ok: true })
  })

  it('reports a concept with no element', () => {
    const result = validateSampleCoverage(
      schema,
      ok.filter((e) => e.concept !== 'Venue'),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems).toContainEqual({ kind: 'missing-concept', concept: 'Venue' })
  })

  it('reports the option that no element uses', () => {
    const withoutJazz = ok.filter((e) => e.concept !== 'Band' || e.fields['genre'] !== 'jazz')
    const result = validateSampleCoverage(schema, withoutJazz)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems).toContainEqual({
      kind: 'missing-option',
      concept: 'Band',
      field: 'genre',
      option: 'jazz',
    })
  })

  it('reports a declared conditional field that no element fills', () => {
    const noFormedIn = ok.map((e) => ({ ...e, fields: { ...e.fields } }) as SampleElement)
    for (const element of noFormedIn) delete element.fields['formed_in']
    const result = validateSampleCoverage(schema, noFormedIn)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems).toContainEqual({
      kind: 'missing-required-field',
      concept: 'Band',
      field: 'formed_in',
    })
  })

  it('does not fail a package that never declared conditional fields', () => {
    const plain: SampleSchema = { concepts: [{ name: 'Band', selects: { genre: ['rock'] } }] }
    expect(validateSampleCoverage(plain, [{ concept: 'Band', fields: { genre: 'rock' } }])).toEqual(
      { ok: true },
    )
  })

  it('reports an element whose concept the specification does not declare', () => {
    const result = validateSampleCoverage(schema, [...ok, { concept: 'Promoter', fields: {} }])
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems).toContainEqual({ kind: 'unknown-concept', concept: 'Promoter' })
  })

  it('treats a blank value as not exercising a required field', () => {
    const blank = ok.map((e) => ({ ...e, fields: { ...e.fields } }) as SampleElement)
    for (const element of blank) if (element.fields['formed_in']) element.fields['formed_in'] = '  '
    const result = validateSampleCoverage(schema, blank)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems).toContainEqual({
      kind: 'missing-required-field',
      concept: 'Band',
      field: 'formed_in',
    })
  })
})
