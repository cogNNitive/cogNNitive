/**
 * What a render hands an engine: plain nested objects only (design D3).
 *
 * Two engines disagree about everything else — docxtemplater prints `undefined` for an absent
 * tag, and a `null` one member down means something different in each. Normalizing once,
 * before either engine runs, is what lets one conformance suite hold for both: `null` and an
 * absent member become `''`, while `0` and `false` stay values a template can test.
 */

/** The context a render reads. Keys are field names; values are plain data. */
export type NormalizedContext = Record<string, unknown>

/** A context before normalization: the fields of an instance, as built. */
export type RawTemplateContext = Record<string, unknown>

export const EMPTY_CONTEXT: NormalizedContext = Object.freeze({}) as NormalizedContext

/** A value a template may read as it is: a primitive, a list, or a plain record. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function normalizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.map(normalizeValue)
  if (isPlainObject(value)) return normalizeContext(value)
  return value
}

/**
 * The same context as plain nested objects, with `null` and absent values as the empty
 * string. The input is never modified: a caller keeps the instance it built.
 */
export function normalizeContext(context: RawTemplateContext): NormalizedContext {
  const out: NormalizedContext = {}
  for (const [key, value] of Object.entries(context)) out[key] = normalizeValue(value)
  return out
}

/** True when the context already holds only what an engine can read. */
export function isNormalizedContext(value: unknown): value is NormalizedContext {
  if (!isPlainObject(value)) return false
  for (const member of Object.values(value)) {
    if (member === null || member === undefined) return false
    if (Array.isArray(member)) {
      if (member.some((item) => item === null || item === undefined)) return false
      if (member.some((item) => isPlainObject(item) && !isNormalizedContext(item))) return false
      if (member.some((item) => typeof item === 'object' && item !== null && !isPlainObject(item)))
        return false
      continue
    }
    if (isPlainObject(member)) {
      if (!isNormalizedContext(member)) return false
      continue
    }
    if (typeof member === 'object') return false
  }
  return true
}
