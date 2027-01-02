/**
 * The objects a procedure works on (object-procedure-model D4, D9): what its header and its
 * steps declare about them, read as plain data. Pure: nothing here knows a live object.
 */
import { parseExpression, unmetTests } from '../objects/conditions.js'
import type { Expression, ExpressionReader } from '../objects/conditions.js'
import type { ObjectUse, ProcedureObject, StepRule, StepRuleTest } from './types.js'

const NAME = String.raw`[\p{L}_][\p{L}\p{N}_-]*`
const DECLARATION = new RegExp(String.raw`^(${NAME})\s*:\s*(.+)$`, 'u')
const ARROW = /^(.*?)\s*(?:→|->)\s*(@.+)$/u
const REFERENCE = new RegExp(String.raw`^@(${NAME})(?:\.(${NAME})|\s+(.+))?$`, 'u')
const RULE_TEST = new RegExp(String.raw`^(all\s+)?(${NAME})\.(.+)$`, 'iu')

/** The field of a step reference that reads its result: `@audit.result`. */
export const RESULT_FIELD = 'result'
/** The label that takes a rule decision when no other holds. */
export const ELSE_LABEL = 'else'

/** The items of a list value: split on commas outside double quotes, without its brackets. */
export function listItems(value: unknown): string[] {
  if (value === undefined || value === null || value === '') return []
  if (Array.isArray(value)) return value.flatMap(listItems)
  const source = String(value).trim()
  const text = /^\[(?!\[).*\]$/s.test(source) ? source.slice(1, -1) : source
  const items: string[] = []
  let quoted = false
  let start = 0
  for (let i = 0; i <= text.length; i++) {
    if (text[i] === '"') quoted = !quoted
    if (i < text.length && (quoted || text[i] !== ',')) continue
    const item = text.slice(start, i).trim()
    if (item !== '') items.push(item)
    start = i + 1
  }
  return items
}

/** `receives:: [client: Client]`: the declarations, and the items that are not one. */
export function objectDeclarations(
  value: unknown,
  mode: ProcedureObject['mode'],
): { objects: ProcedureObject[]; malformed: string[] } {
  const objects: ProcedureObject[] = []
  const malformed: string[] = []
  // A lone `client: Client` may reach us as an object, as YAML reads it.
  const items =
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? Object.entries(value).map(([name, concept]) => `${name}: ${String(concept)}`)
      : listItems(value)
  for (const item of items) {
    const found = DECLARATION.exec(item)
    if (found) objects.push({ name: found[1]!, concept: found[2]!.trim(), mode })
    else malformed.push(item)
  }
  return { objects, malformed }
}

export interface StepReferences {
  objects: ObjectUse[]
  /** Steps whose result is read. */
  results: string[]
  /** Everything else, as written: artifacts, slots, paths and addresses. */
  rest: string[]
}

/** Splits an `input` or `output` value into object references, results and the rest. */
export function stepReferences(
  value: unknown,
  known: { objects: ReadonlySet<string>; steps: ReadonlySet<string> },
): StepReferences {
  const out: StepReferences = { objects: [], results: [], rest: [] }
  for (const item of listItems(value)) {
    const labelled = ARROW.exec(item)
    const label = labelled?.[1]?.trim()
    const reference = REFERENCE.exec((labelled?.[2] ?? item).trim())
    const name = reference?.[1]
    if (name !== undefined && known.objects.has(name))
      out.objects.push({
        object: name,
        ...(reference![2] !== undefined ? { field: reference![2] } : {}),
        ...(reference![3] !== undefined ? { state: reference![3].trim() } : {}),
        ...(label ? { outcome: label } : {}),
      })
    else if (name !== undefined && known.steps.has(name) && reference![2] === RESULT_FIELD)
      out.results.push(name)
    else out.rest.push(item)
  }
  return out
}

/** The edges of a rule decision: a label may hold a quoted comma, so it is read on its own. */
export function ruleEdges(value: unknown): Array<{ label?: string; target: string }> {
  return listItems(value).map((item) => {
    const found = ARROW.exec(item)
    const target = (found?.[2] ?? item).trim().replace(/^@/, '')
    return { ...(found ? { label: found[1]!.trim() } : {}), target }
  })
}

const DURATION = /^(\d+)\s*(h|d|w)$/i
const UNIT_MS: Record<string, number> = { h: 3_600_000, d: 86_400_000, w: 604_800_000 }

/** `14d`, `36h` or `2w` in milliseconds; undefined for anything else. */
export function durationMs(value: unknown): number | undefined {
  const found = DURATION.exec(String(value ?? '').trim())
  const amount = Number(found?.[1])
  return found && amount > 0 ? amount * UNIT_MS[found[2]!.toLowerCase()]! : undefined
}

/** Reads one label of a rule decision, or says what is wrong with it. */
export function parseRule(
  label: string,
  objects: ReadonlySet<string>,
): { tests: StepRuleTest[] } | { error: string } {
  if (label.toLowerCase() === ELSE_LABEL) return { tests: [] }
  const parsed = parseExpression(label)
  if ('error' in parsed) return parsed
  const tests: StepRuleTest[] = []
  for (const { text } of parsed.tests) {
    const found = RULE_TEST.exec(text)
    if (!found || !objects.has(found[2]!))
      return { error: `"${text}" does not start with an object of this procedure` }
    const own = parseExpression(`${found[1] ?? ''}${found[3]!}`)
    if ('error' in own) return own
    tests.push({ text, object: found[2]!, expression: own })
  }
  return { tests }
}

/** The first rule that holds; the tests that failed before it explain the others. */
export function chooseRule(
  rules: readonly StepRule[],
  readerOf: (object: string) => ExpressionReader | undefined,
): StepRule | undefined {
  return rules.find((rule) =>
    rule.tests.every((test) => {
      const reader = readerOf(test.object)
      return reader !== undefined && unmetTests(test.expression as Expression, reader).length === 0
    }),
  )
}
