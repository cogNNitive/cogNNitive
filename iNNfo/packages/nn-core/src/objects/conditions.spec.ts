import { describe, expect, it } from 'vitest'
import { parseExpression, unmetTests, type ExpressionReader } from './conditions.js'

const reader = (
  fields: Record<string, unknown>,
  files: Record<string, { outdated: boolean; origin?: string }> = {},
  parts: Record<string, Record<string, unknown>[]> = {},
): ExpressionReader => ({
  field: (path) => fields[path],
  artifact: (path) => files[path],
  parts: (concept) => (parts[concept] ?? []).map((part) => reader(part)),
})

function check(text: string, on: ExpressionReader): boolean {
  const parsed = parseExpression(text)
  if ('error' in parsed) throw new Error(parsed.error)
  return unmetTests(parsed, on).length === 0
}

describe('expressions', () => {
  it.each([
    ['amount = 10', true],
    ['amount = 10.0', true],
    ['amount != 10', false],
    ['amount > 9', true],
    ['amount >= 10', true],
    ['amount < 10', false],
    ['amount <= 10', true],
    ['name = Ana', true],
    ['name empty', false],
    ['name not empty', true],
    ['missing empty', true],
    ['list empty', true],
  ])('%s', (text, expected) => {
    expect(check(text, reader({ amount: '10', name: 'Ana', list: [] }))).toBe(expected)
  })

  it('compares numbers as numbers and dates as text', () => {
    expect(check('amount > 9', reader({ amount: 10 }))).toBe(true)
    expect(check('due < 2027-02-01', reader({ due: '2027-01-15' }))).toBe(true)
  })

  it('never orders an absent value, nor a number against a text', () => {
    expect(check('amount < 10', reader({}))).toBe(false)
    expect(check('amount > 10', reader({ amount: 'many' }))).toBe(false)
  })

  it('joins tests with and, and names only the ones that fail', () => {
    const parsed = parseExpression('amount > 5 and client not empty')
    if ('error' in parsed) throw new Error(parsed.error)
    expect(unmetTests(parsed, reader({ amount: 10 }))).toEqual(['client not empty'])
  })

  it('keeps the word and inside a quoted value', () => {
    expect(
      check('name = "Ana and Eva" and amount = 1', reader({ name: 'Ana and Eva', amount: 1 })),
    ).toBe(true)
  })

  it('reads the current version of a file', () => {
    const on = reader({}, { document: { outdated: false, origin: 'received' } })
    expect(check('document not outdated and document.origin = received', on)).toBe(true)
    expect(check('document outdated', on)).toBe(false)
    expect(check('document.origin != received', on)).toBe(false)
  })

  it('tests every part, and holds when there are none', () => {
    const on = reader({}, {}, { Clause: [{ text: 'a' }, { text: '' }] })
    expect(check('all Clause.text not empty', on)).toBe(false)
    expect(check('all Annex.text not empty', on)).toBe(true)
  })

  it.each([
    '',
    'amount',
    'amount >',
    'amount > 1 or client empty = 2',
    'sum(amount) > 1',
    'name = Ana or Eva',
    'document.origin > x',
    'all Clause',
    'a = 1 and',
  ])('refuses %j', (text) => {
    expect(parseExpression(text)).toHaveProperty('error')
  })
})
