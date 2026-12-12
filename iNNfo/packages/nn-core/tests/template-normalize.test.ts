import { describe, expect, it } from 'vitest'
import {
  isNormalizedContext,
  normalizeContext,
  type RawTemplateContext,
} from '../src/template/normalize.js'

/**
 * One context, in the shape both engines can read (design D3).
 *
 * The engines disagree about everything a context could carry that is not plain data:
 * docxtemplater prints `undefined` for a tag it cannot resolve, Mustache skips a missing
 * section silently, and a `null` nested one member down means something different in each.
 * Normalizing once is what makes one conformance suite hold for both, so the rules are
 * pinned here, on the function itself.
 */

const raw = (value: Record<string, unknown>): RawTemplateContext => value

describe('normalizeContext', () => {
  it('null and absent values normalize to empty string, 0 and false stay', () => {
    const normalized = normalizeContext(
      raw({ empty: '', missing: undefined, nil: null, zero: 0, no: false, text: 'x' }),
    )

    expect(normalized).toEqual({ empty: '', missing: '', nil: '', zero: 0, no: false, text: 'x' })
  })

  it('nested objects are walked too', () => {
    const normalized = normalizeContext(raw({ owner: { alias: 'rowA', note: null } }))

    expect(normalized).toEqual({ owner: { alias: 'rowA', note: '' } })
  })

  it('a list keeps its members, each one normalized', () => {
    const normalized = normalizeContext(
      raw({ rows: [{ label: 'rowA', note: null }, { label: 'rowB' }] }),
    )

    expect(normalized).toEqual({
      rows: [{ label: 'rowA', note: '' }, { label: 'rowB' }],
    })
  })

  it('a list member that is null becomes the empty string, never a hole', () => {
    const normalized = normalizeContext(raw({ rows: [null, 'x'] }))

    expect(normalized).toEqual({ rows: ['', 'x'] })
  })

  it('leaves the input untouched', () => {
    const input = { owner: { note: null as string | null } }
    const before = JSON.stringify(input)

    normalizeContext(raw(input))

    expect(JSON.stringify(input)).toBe(before)
  })

  it('reports a value as normalized only when it holds no null, undefined or class instance', () => {
    expect(isNormalizedContext({ a: 'x', b: [1, 2], c: { d: false } })).toBe(true)
    expect(isNormalizedContext({ a: undefined })).toBe(false)
    expect(isNormalizedContext({ a: { b: null } })).toBe(false)
    expect(isNormalizedContext({ a: new Date() })).toBe(false)
  })
})
