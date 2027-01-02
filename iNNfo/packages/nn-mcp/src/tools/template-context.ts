/**
 * The context a template reads, built from one instance element (design D1, D4).
 *
 * The instance is the only root: its fields are the root scope, a reference field is
 * followed to the element it names, and a collection is every instance of its Concept whose
 * fields equal the instance's on each `match` pair. Members come from the domaiNN index, so a
 * distributed concept is as complete as a compact one, and each member's model is parsed at
 * most once per render however many collections read it.
 */
import { readFile } from 'node:fs/promises'
import { collectionUnit, fieldUnit, parseKnowledge } from '@cognnitive/nn-core'
import type {
  ConceptField,
  DomainIndex,
  ElementNode,
  ParsedKnowledge,
  TemplateDeclaration,
} from '@cognnitive/nn-core'
import { fail } from './procedure-state.js'
import type { ToolError } from './procedure-state.js'

/** A context before normalization: plain data, with `undefined` for a member it lacks. */
export type RawContext = Record<string, unknown>

export interface BuildContextInput {
  /** The domaiNN root, for reading member models. */
  root: string
  /** The index built for `root` in this call. */
  index: DomainIndex
  /** The concept whose element is the root. */
  targetConcept: string
  /** Field Definitions by concept, for the reference fields the instance carries. */
  fieldsOf: (concept: string) => readonly ConceptField[]
  declaration: TemplateDeclaration
  /**
   * The model the instance was read from. A member of a compact collection lives in a
   * model the index already names, and reading it through the index keeps one parse per
   * path for the whole build.
   */
  readModel: (path: string) => Promise<ParsedKnowledge | null>
  /** `model@element` of the instance; with it, the result says where each value came from. */
  address?: string
}

/** Where the values of a built context came from, for the `basis` of a version. */
export interface ContextOrigins {
  /** The address of the element each plain object of the context holds the fields of. */
  elements: ReadonlyMap<RawContext, string>
  /** The units a collection depends on: its members, the matched fields and its order. */
  collections: ReadonlyMap<string, readonly string[]>
}

/** A context builder with the parse cache its render keeps for the whole run. */
export interface ContextBuilder extends BuildContextInput {}

const slugOf = (concept: string, name: string): string =>
  `${concept.toLowerCase()}.${name.trim().toLowerCase()}`.replace(/\s+/g, '-')

/** The element of `concept` named by `slug` or by its name. */
function findElement(
  model: ParsedKnowledge,
  concept: string,
  slug: string,
): ElementNode | undefined {
  const nodes = model.elements.get(concept) ?? []
  const wanted = slug.toLowerCase()
  return nodes.find(
    (el) =>
      (el.slug ?? slugOf(concept, el.name)).toLowerCase() === wanted ||
      el.name.trim().toLowerCase() === wanted,
  )
}

function refTarget(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string') return null
  const bare = raw
    .trim()
    .replace(/^\[\[(.*)\]\]$/, '$1')
    .trim()
  return bare === '' ? null : bare
}

/** A field value as a template compares it: a list joins, everything else is its text. */
function comparable(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (Array.isArray(value)) return value.map(String).join(',')
  return String(value)
}

/** An element's fields as a plain object, every declared field it carries. */
function asContext(element: ElementNode): RawContext {
  return { ...element.fields }
}

/**
 * The element an address names. `model@element` is read from that model; a bare slug is
 * looked up in the model the reference was written in.
 */
async function resolveAddress(
  input: ContextBuilder,
  from: ParsedKnowledge,
  address: string,
): Promise<{ element: ElementNode; address: string } | undefined> {
  const at = address.indexOf('@')
  if (at > 0) {
    const model = input.index.byId(address.slice(0, at))
    if (!model) return undefined
    const parsed = await input.readModel(model.path)
    if (!parsed) return undefined
    const slug = address.slice(at + 1)
    const element = parsed.elements
      .entries()
      .flatMap(([concept, els]) => els.map((el) => ({ concept, el })))
      .find(
        ({ concept, el }) =>
          (el.slug ?? slugOf(concept, el.name)).toLowerCase() === slug.toLowerCase() ||
          el.name.trim().toLowerCase() === slug.toLowerCase(),
      )?.el
    return element && { element, address: `${model.id}@${element.slug ?? slug}` }
  }
  const element = from.elements
    .entries()
    .flatMap(([concept, els]) => els.map((el) => ({ concept, el })))
    .find(
      ({ concept, el }) =>
        (el.slug ?? slugOf(concept, el.name)).toLowerCase() === address.toLowerCase() ||
        el.name.trim().toLowerCase() === address.toLowerCase(),
    )?.el
  const model = input.address?.split('@')[0] ?? ''
  return element && { element, address: `${model}@${element.slug ?? address}` }
}

/**
 * The instance's own fields, then its reference fields followed one level (and one more
 * level when the target is itself a reference), then its collections.
 */
export async function buildTemplateContext(
  input: ContextBuilder,
  instance: ElementNode,
  from: ParsedKnowledge,
): Promise<{ ok: true; context: RawContext; origins: ContextOrigins } | ToolError> {
  const context: RawContext = {}
  const elements = new Map<RawContext, string>()
  const collections = new Map<string, string[]>()
  if (input.address) elements.set(context, input.address)
  const fields = input.fieldsOf(instance.type)

  for (const field of fields) {
    const value = instance.fields[field.name]
    if (field.type !== 'reference') {
      if (value !== undefined) context[field.name] = value
      continue
    }
    const target = refTarget(value)
    if (target === null) {
      if (value !== undefined) context[field.name] = value
      continue
    }
    const found = await resolveAddress(input, from, target)
    if (!found) {
      // A reference naming nothing still renders: the address is the only data there is.
      context[field.name] = { address: target }
      continue
    }
    const { element } = found
    const raw = asContext(element)
    elements.set(raw, found.address)
    for (const nested of input.fieldsOf(element.type)) {
      if (nested.type !== 'reference') continue
      const next = refTarget(element.fields[nested.name])
      if (next === null) continue
      const resolved = await resolveAddress(input, from, next)
      if (!resolved) continue
      const member = asContext(resolved.element)
      elements.set(member, resolved.address)
      raw[nested.name] = member
    }
    context[field.name] = raw
  }

  for (const collection of input.declaration.collections) {
    const rows: RawContext[] = []
    const seen = new Set<string>()
    for (const member of input.index.collection(collection.concept)) {
      const parsed = await input.readModel(member.path)
      if (!parsed) continue
      const element = findElement(parsed, collection.concept, member.slug)
      if (!element) continue
      const matches = collection.match.every(
        (pair) =>
          comparable(element.fields[pair.member]) === comparable(instance.fields[pair.instance]),
      )
      if (!matches) continue
      const address = `${member.modelId}@${member.slug}`
      if (seen.has(address))
        return fail(
          'TEMPLATE_AMBIGUOUS_MEMBER',
          `Collection "${collection.name}" matches "${address}" twice; two instance models carry the same member address.`,
          { collection: collection.name, address },
        )
      seen.add(address)
      const row = asContext(element)
      elements.set(row, address)
      rows.push(row)
    }
    if (collection.sort !== undefined) {
      const field = collection.sort
      rows.sort((a, b) => comparable(a[field]).localeCompare(comparable(b[field])))
    }
    context[collection.name] = rows
    const match = collection.match.map((pair) => ({
      field: pair.member,
      value: instance.fields[pair.instance],
    }))
    collections.set(collection.name, [
      collectionUnit(collection.concept, match),
      ...(input.address
        ? collection.match.map((pair) => unitAt(input.address!, pair.instance))
        : []),
      ...(collection.sort === undefined
        ? []
        : rows.map((row) => unitAt(elements.get(row)!, collection.sort!))),
    ])
  }

  return { ok: true, context, origins: { elements, collections } }
}

function unitAt(address: string, field: string): string {
  const at = address.indexOf('@')
  return fieldUnit(address.slice(0, at), address.slice(at + 1), field)
}

const FIELD_RE = /^[\p{L}_][\p{L}\p{N}_-]*$/u

/**
 * `normalized` behind an observer: `units` collects the address of every value an engine
 * reads from it. A field the template asks for and the element lacks counts too, because
 * filling it changes the render.
 */
export function observeContext(
  normalized: RawContext,
  raw: RawContext,
  origins: ContextOrigins,
  units: Set<string>,
): RawContext {
  const address = origins.elements.get(raw)
  return new Proxy(normalized, {
    get(target, key, receiver) {
      const value: unknown = Reflect.get(target, key, receiver)
      if (typeof key !== 'string' || key in Object.prototype || !FIELD_RE.test(key)) return value
      const source = raw[key]
      if (address !== undefined && !origins.collections.has(key)) units.add(unitAt(address, key))
      if (Array.isArray(value) && Array.isArray(source)) {
        for (const unit of origins.collections.get(key) ?? []) units.add(unit)
        return value.map((item, i) => observeMember(item, source[i], origins, units))
      }
      return observeMember(value, source, origins, units)
    },
  })
}

function observeMember(
  value: unknown,
  raw: unknown,
  origins: ContextOrigins,
  units: Set<string>,
): unknown {
  const plain = (v: unknown): v is RawContext =>
    v !== null && typeof v === 'object' && !Array.isArray(v)
  return plain(value) && plain(raw) ? observeContext(value, raw, origins, units) : value
}

/** A model read once per path for the whole build, whatever reads it. */
export function modelReader(root: string): (path: string) => Promise<ParsedKnowledge | null> {
  const cache = new Map<string, Promise<ParsedKnowledge | null>>()
  return (path: string) => {
    let read = cache.get(path)
    if (!read) {
      const absolute = `${root.replace(/[\\/]+$/, '')}/${path}`
      read = readFile(absolute, 'utf-8').then(
        (content) => parseKnowledge(content),
        () => null,
      )
      cache.set(path, read)
    }
    return read
  }
}
