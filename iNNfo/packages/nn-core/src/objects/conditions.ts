/**
 * The one small grammar that conditions on a transition and decision rules share
 * (object-procedure-model D3).
 *
 *   amount > 10000
 *   document not outdated and document.origin = received
 *   all Clause.text not empty
 *
 * Tests are joined by `and` only. There are no functions, no arithmetic and no `or`: a
 * second edge expresses an alternative.
 */

export type Comparison = '=' | '!=' | '<' | '<=' | '>' | '>='

export type ExpressionTest = {
  /** The test as written, for a message a person can act on. */
  text: string
  /** Set for `all <Concept>.<test>`: the test holds for every part of that concept. */
  parts?: string
  /** Field path inside the object (`amount`, `document`), never empty. */
  path: string
} & (
  | { kind: 'compare'; operator: Comparison; value: string }
  | { kind: 'empty'; negated: boolean }
  | { kind: 'outdated'; negated: boolean }
  | { kind: 'origin'; operator: '=' | '!='; value: string }
)

export interface Expression {
  text: string
  tests: ExpressionTest[]
}

/** What an expression reads. A field it does not know answers `undefined`, which is empty. */
export interface ExpressionReader {
  field(path: string): unknown
  /** The current version of a file field. */
  artifact(path: string): { outdated: boolean; origin?: string } | undefined
  /** One reader per part of `concept` the object holds. */
  parts(concept: string): ExpressionReader[]
}

const NAME = String.raw`[\p{L}_][\p{L}\p{N}_-]*`
const PATH = String.raw`${NAME}(?:\.${NAME})*`
const ALL_RE = new RegExp(String.raw`^all\s+([\p{L}_][\p{L}\p{N} _-]*?)\.(.+)$`, 'iu')
const WORD_RE = new RegExp(String.raw`^(${PATH})\s+(not\s+)?(empty|outdated)$`, 'iu')
const COMPARE_RE = new RegExp(String.raw`^(${PATH})\s*(!=|<=|>=|=|<|>)\s*(.+)$`, 'u')

/** Splits on the word `and` outside double quotes. */
function splitAnd(text: string): string[] {
  const out: string[] = []
  let quoted = false
  let start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') quoted = !quoted
    const joint = quoted ? null : /^\s+and(?:\s+|$)/i.exec(text.slice(i))
    if (joint) {
      out.push(text.slice(start, i))
      i += joint[0].length - 1
      start = i + 1
    }
  }
  out.push(text.slice(start))
  return out.map((part) => part.trim())
}

function parseTest(text: string): ExpressionTest | null {
  const all = ALL_RE.exec(text)
  if (all) {
    const inner = parseTest(all[2]!.trim())
    return inner && inner.parts === undefined ? { ...inner, parts: all[1]!.trim(), text } : null
  }
  const word = WORD_RE.exec(text)
  if (word)
    return {
      text,
      path: word[1]!,
      kind: word[3]!.toLowerCase() as 'empty' | 'outdated',
      negated: word[2] !== undefined,
    }
  const compare = COMPARE_RE.exec(text)
  if (!compare) return null
  const raw = compare[3]!.trim()
  const quoted = /^"([^"]*)"$/.exec(raw)
  // `or` is not a joint: unquoted it would silently become part of the value.
  if (!quoted && (/["=<>]/.test(raw) || /\sor\s/i.test(raw))) return null
  const value = quoted ? quoted[1]! : raw
  const operator = compare[2] as Comparison
  const origin = /^(.+)\.origin$/i.exec(compare[1]!)
  if (origin) {
    if (operator !== '=' && operator !== '!=') return null
    return { text, path: origin[1]!, kind: 'origin', operator, value }
  }
  return { text, path: compare[1]!, kind: 'compare', operator, value }
}

/** Parses an expression, or says which part of it is not one of the known forms. */
export function parseExpression(text: string): Expression | { error: string } {
  const source = text.trim()
  if (source === '') return { error: 'the expression is empty' }
  const tests: ExpressionTest[] = []
  for (const part of splitAnd(source)) {
    const test = parseTest(part)
    if (!test)
      return {
        error: `"${part}" is not a test; write <field> <operator> <value>, <field> [not] empty, <file> [not] outdated or <file>.origin = <origin>`,
      }
    tests.push(test)
  }
  return { text: source, tests }
}

function isEmpty(value: unknown): boolean {
  if (value === undefined || value === null) return true
  if (Array.isArray(value)) return value.length === 0
  return String(value).trim() === ''
}

const asText = (value: unknown): string =>
  value === undefined || value === null
    ? ''
    : Array.isArray(value)
      ? value.map(String).join(', ')
      : String(value).trim()

/** A number when the whole text is one; a date or a version stays text. */
function asNumber(text: string): number | null {
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null
}

function compare(left: string, operator: Comparison, right: string): boolean {
  if (operator === '=' || operator === '!=') {
    const a = asNumber(left)
    const b = asNumber(right)
    const same = a !== null && b !== null ? a === b : left === right
    return operator === '=' ? same : !same
  }
  // An ordering needs something to order: an absent value is neither more nor less.
  if (left === '') return false
  const a = asNumber(left)
  const b = asNumber(right)
  if ((a === null) !== (b === null)) return false
  const sign = a !== null && b !== null ? a - b : left < right ? -1 : left > right ? 1 : 0
  if (operator === '<') return sign < 0
  if (operator === '<=') return sign <= 0
  if (operator === '>') return sign > 0
  return sign >= 0
}

function holds(test: ExpressionTest, reader: ExpressionReader): boolean {
  if (test.kind === 'empty') return isEmpty(reader.field(test.path)) !== test.negated
  if (test.kind === 'outdated')
    return (reader.artifact(test.path)?.outdated ?? false) !== test.negated
  if (test.kind === 'origin')
    return ((reader.artifact(test.path)?.origin ?? '') === test.value) === (test.operator === '=')
  return compare(asText(reader.field(test.path)), test.operator, test.value)
}

/** Every test that does not hold, as written. An empty list means the expression holds. */
export function unmetTests(expression: Expression, reader: ExpressionReader): string[] {
  return expression.tests
    .filter((test) =>
      test.parts === undefined
        ? !holds(test, reader)
        : !reader.parts(test.parts).every((part) => holds(test, part)),
    )
    .map((test) => test.text)
}
