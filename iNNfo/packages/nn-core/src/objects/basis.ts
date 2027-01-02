/**
 * The `basis` of an artifact version: each unit it was made from and the sha256 of the value
 * read (object-procedure-model D2). A unit is one of
 *
 *   model@element&field      a field value
 *   model@element&#body      the text of an element
 *   Concept?field=value&...  which members a collection holds (values URI-encoded)
 *   path/to/file             the bytes of a domaiNN file (a template)
 */
import { canonicalValue, type ChangeLog, type LoggedChange } from '../changelog/index.js'
import { matchesElement } from '../mutate.js'
import { sha256Hex } from '../sha256.js'
import type { ElementNode, ParsedKnowledge } from '../types/parser.js'

/** What the objects of a domaiNN are read from. */
export interface ObjectSource {
  model(id: string): ParsedKnowledge | undefined
  /** Every element of `concept` in the domaiNN. */
  members(concept: string): Iterable<ElementNode>
  /** sha256 of a domaiNN file, `undefined` when it does not exist. */
  fileSha(path: string): string | undefined
}

/** One text per value, whether it was read from a file or is still a typed value in memory. */
export function valueText(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (Array.isArray(value))
    return `[${value.map((item) => canonicalValue(String(item))).join(', ')}]`
  return canonicalValue(String(value).trim())
}

export const fieldUnit = (model: string, slug: string, field: string): string =>
  `${model}@${slug}&${field}`

export function collectionUnit(
  concept: string,
  match: ReadonlyArray<{ field: string; value: unknown }>,
): string {
  const pairs = match.map((m) => `${m.field}=${encodeURIComponent(valueText(m.value))}`)
  return `${concept}?${pairs.join('&')}`
}

const COLLECTION_RE = /^([^/?@]+)\?(.*)$/

export function findObjectElement(
  model: ParsedKnowledge | undefined,
  slug: string,
): { concept: string; element: ElementNode } | undefined {
  for (const [concept, elements] of model?.elements ?? []) {
    const element = elements.find((e) => matchesElement(e, slug))
    if (element) return { concept, element }
  }
  return undefined
}

function collectionText(source: ObjectSource, concept: string, query: string): string {
  const pairs = query
    .split('&')
    .filter((pair) => pair !== '')
    .map((pair) => {
      const eq = pair.indexOf('=')
      return { field: pair.slice(0, eq), value: decodeURIComponent(pair.slice(eq + 1)) }
    })
  const slugs: string[] = []
  for (const element of source.members(concept))
    if (pairs.every((p) => valueText(element.fields[p.field]) === p.value))
      slugs.push(element.slug ?? element.name)
  return slugs.sort().join('\n')
}

/** The sha256 a unit has now; `undefined` when what it names no longer exists. */
export function basisHash(source: ObjectSource, unit: string): string | undefined {
  const collection = COLLECTION_RE.exec(unit)
  if (collection) return sha256Hex(collectionText(source, collection[1]!, collection[2]!))
  const at = unit.indexOf('@')
  const amp = unit.indexOf('&', at)
  if (at <= 0 || amp === -1 || unit.slice(0, at).includes('.')) return source.fileSha(unit)
  const found = findObjectElement(source.model(unit.slice(0, at)), unit.slice(at + 1, amp))
  if (!found) return undefined
  const part = unit.slice(amp + 1)
  return sha256Hex(
    valueText(part === '#body' ? found.element.description : found.element.fields[part]),
  )
}

/**
 * The units of a version's basis whose value is not the recorded one any more. A unit moved
 * or renamed since is read at the address it has now.
 */
export function outdatedUnits(
  source: ObjectSource,
  log: ChangeLog,
  version: { basis?: Readonly<Record<string, string>>; change?: LoggedChange },
): string[] {
  return Object.entries(version.basis ?? {})
    .filter(([unit, sha]) => {
      const now = version.change ? log.currentUnit(unit, version.change) : unit
      return basisHash(source, log.resolveSourceMove(now) ?? now) !== sha
    })
    .map(([unit]) => unit)
}
