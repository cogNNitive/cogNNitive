/**
 * Console slot serialization and schema slot construction.
 */
import type { BlueprintSchema } from '../index.js'
import type { JsonValue } from '../scope/types.js'
import type { ConsolePayloadElement } from './payload-builder.js'

export interface ConsoleSchemaConcept {
  name: string
  label?: string
  description?: string
  fields?: any[]
  conceptFields?: Record<string, unknown>
  markers?: any[]
  [key: string]: any
}

export interface ConsoleFieldDef {
  concept: string
  name: string
  type?: string
  options?: string[]
  target_concepts?: string[]
  target_blueprint?: string
  [key: string]: any
}

export interface ConsoleSchemaSlot {
  concepts: ConsoleSchemaConcept[]
  fields: ConsoleFieldDef[]
  markers: any[]
  matrices: any[]
  /** Blueprint procedure catalog (parent + includes); `usage` reads first. */
  procedures: ConsoleProcedureSlot[]
}

/**
 * A slot's resolved binding, flattened to the value the console renders. `from` and
 * `shadowed` stay on the core `Binding`; the payload carries only what a view shows.
 */
export type ConsoleSlotBinding = JsonValue

/** A slot declaration as the console renders it, with its `binding` when one resolved. */
export interface ConsoleProcedureSlotDecl {
  name: string
  kind?: string
  required?: boolean
  default?: JsonValue
  description?: string
  type?: string
  label?: string
  options?: string[]
  source?: string
  output?: { directory: string; suffix: string }
  /** The value a nearer scope supplied for this slot; absent when the slot is unfilled. */
  binding?: ConsoleSlotBinding
  /** Set when `binding` is a procedure reference that resolves to a present entry. */
  binding_document?: string
  [key: string]: unknown
}

export interface ConsoleProcedureSlot {
  id: string
  name: string
  path: string
  /**
   * Set by the domain export: a same-id procedure from another blueprint is carried
   * as `shadowed` (naming the winner in `shadowed_by`) instead of being dropped.
   */
  status?: 'selected' | 'shadowed'
  shadowed_by?: string
  /** The slots this procedure declares, each carrying its resolved binding when one exists. */
  slots?: ConsoleProcedureSlotDecl[]
}

/**
 * The core `Binding` this console carries, structurally: one entry per bound slot.
 */
export interface ConsoleBindingSource {
  value: JsonValue
  from?: unknown
  shadowed?: unknown
}

/** What the export knows about one procedure document: its declarations and bindings. */
export interface ProcedureBindingInput {
  /** The procedure's domain-relative document, matching `ConsoleProcedureSlot.path`. */
  path: string
  slots: ConsoleProcedureSlotDecl[]
  /** `resolveProcedures` bindings, by slot name. */
  bindings: Record<string, ConsoleBindingSource>
}

const isProcedureRefValue = (v: JsonValue): v is { procedure: string } =>
  v !== null &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  typeof (v as Record<string, unknown>)['procedure'] === 'string' &&
  Object.keys(v as Record<string, unknown>).length === 1

/**
 * Attaches each procedure entry's resolved slot bindings to its declarations
 * (`procedure-slot-navigation`, console-payload-builder).
 *
 * A slot with a binding carries that binding's value beside its declaration; a slot
 * with none stays a bare declaration, so the console can tell a declared slot from a
 * filled one. When the value is a procedure reference, the entry also names the
 * target document — but only when that document is present as an entry, because a
 * binding must never point at something the console cannot navigate to. An unreadable
 * target keeps its binding and invents no entry or document.
 */
export function bindSlotEntries(
  entries: ConsoleProcedureSlot[],
  inputs: ProcedureBindingInput[],
): ConsoleProcedureSlot[] {
  const byPath = new Map(inputs.map((input) => [input.path, input]))
  return entries.map((entry) => {
    const input = byPath.get(entry.path)
    if (!input) return entry
    const slots = input.slots.map((decl) => {
      const binding = input.bindings[decl.name]
      if (!binding) return decl
      const bound: ConsoleProcedureSlotDecl = { ...decl, binding: binding.value }
      if (isProcedureRefValue(binding.value)) {
        const target = entries.find(
          (candidate) => candidate.id === (binding.value as { procedure: string }).procedure,
        )
        // `target` comes from `entries`, so its document is always one the console carries.
        if (target) bound.binding_document = target.path
      }
      return bound
    })
    return { ...entry, slots }
  })
}

/**
 * Serializes a console slot object to JSON with `<` escaped as `\u003c` to prevent
 * breaking `<script>` tags when embedded in HTML. Compact on purpose: the payload is
 * the largest part of a console and indentation alone costs ~17% of it (issue #488).
 */
export function serializeConsoleSlot(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

/** Flattens `concept.fields` into `{concept, name, type, options?, target_concepts?, ...}` entries. */
function flattenConceptFields(concepts: ConsoleSchemaConcept[]): ConsoleFieldDef[] {
  const out: ConsoleFieldDef[] = []
  for (const concept of concepts) {
    if (!concept || !concept.name || !Array.isArray(concept.fields)) continue
    for (const field of concept.fields) {
      if (field && field.name) out.push({ concept: concept.name, ...field })
    }
  }
  return out
}

/**
 * Builds the canonical array-based schema slot for console payloads.
 */
export function buildConsoleSchemaSlot(
  schema?: BlueprintSchema | any,
  elements?: ConsolePayloadElement[],
  procedures?: ConsoleProcedureSlot[],
  modelConceptFields?: Record<string, Record<string, unknown>>,
): ConsoleSchemaSlot {
  const procList = Array.isArray(procedures) ? procedures : []
  if (schema) {
    const rawConcepts = Array.isArray(schema.concepts)
      ? schema.concepts
      : typeof schema.concepts === 'object' && schema.concepts !== null
        ? Object.values(schema.concepts)
        : []

    const concepts = rawConcepts.map((c: any) => {
      if (!c || !c.name) return c
      const cf = modelConceptFields?.[c.name]
      return cf ? { ...c, conceptFields: cf } : c
    })

    // Field definitions live on `concept.fields` (extractBlueprintSchema has no
    // top-level `fields`); flatten them into one entry per (concept, field).
    const fields = flattenConceptFields(concepts as ConsoleSchemaConcept[])

    const markers = Array.isArray(schema.markers)
      ? schema.markers
      : typeof schema.markers === 'object' && schema.markers !== null
        ? Object.values(schema.markers)
        : []

    const matrices = Array.isArray(schema.matrices)
      ? schema.matrices
      : typeof schema.matrices === 'object' && schema.matrices !== null
        ? Object.values(schema.matrices)
        : []

    return {
      concepts: concepts as ConsoleSchemaConcept[],
      fields,
      markers,
      matrices,
      procedures: procList,
    }
  }

  // Derive concepts from elements if no schema provided
  const conceptNames = new Set<string>()
  if (Array.isArray(elements)) {
    for (const el of elements) {
      if (el && el.concept) {
        conceptNames.add(el.concept)
      }
    }
  }

  return {
    concepts: Array.from(conceptNames).map((name) => {
      const cf = modelConceptFields?.[name]
      return cf ? { name, conceptFields: cf } : { name }
    }),
    fields: [],
    markers: [],
    matrices: [],
    procedures: procList,
  }
}
