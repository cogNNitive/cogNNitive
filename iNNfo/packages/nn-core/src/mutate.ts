import type { ParsedKnowledge, ElementNode, TaxonomyEdge, MatrixCell } from './types/index.js'
import type { ConceptField } from './types/parser.js'
import { ElementsMap } from './types/index.js'
import type { BlueprintSchema } from './schema/index.js'
import { MODEL_CLOSED_KEY, isModelClosed } from './schema/writePolicy.js'
import { CONCEPT_DEFINITION, FIELD_DEFINITION, MATRIX_DEFINITION } from './schema/index.js'
import { ICON_CATALOG_HINT, isKnownIcon } from './schema/icons.js'
import { slugify } from './parser/slug.js'
import { parsePropertyValue } from './parser/sections.js'
import { RESERVED_CONCEPT_NAMES, WIDGET_CONFIG_KEYS } from './validator/constants.js'
import {
  findUnexpressedMarkerCells,
  isItemMarkersMatrix,
  type UnexpressedMarkerCell,
} from './validator/removed-constructs.js'
import { levenshteinDistance, slugifyHeading } from './sourceRef.js'
import { addressElementSlug, updateReferenceString, updateWikiLinks } from './references.js'
import { validateFieldValue } from './schema/field-values.js'
import { addElementFieldsEntries, addElementFieldsProblems } from './changeset/types.js'
import { pruneMatrixAxes } from './matrix.js'
import { canonicalConceptRank, insertCanonically } from './layout/canonical-order.js'

// The reference-rewriting helpers live in `sourceRef.ts` (pure string helpers, so
// the browser-safe changelog can relink without importing the mutation engine).
// Re-exported here because `browser.ts` publishes `updateReferenceString`.
export { updateReferenceString, updateWikiLinks } from './references.js'

export interface MutationResult {
  success: boolean
  errors?: Array<{ path: string; message: string }>
  warnings?: Array<{ path: string; message: string }>
  cascadedMatrixCells?: number
  /**
   * `remove_matrix` only: the valued legacy marker-matrix cells discarded because the caller
   * stated the loss (`allowDataLoss`). Absent when nothing was lost.
   */
  droppedCells?: UnexpressedMarkerCell[]
  /** `extract_instance` only: the subtree the cut lifted out of the source. */
  extracted?: ExtractedSubtree
}

/**
 * An element subtree lifted out of a compact model (design A11): the selected
 * element (the instance root) plus every descendant element, found by
 * `parentSlug`, in document order. `slugs` is the root first, then each
 * descendant — the set the fold re-keys and the apply engine records.
 */
export interface ExtractedSubtree {
  /** Concept of the instance root element. */
  concept: string
  /** Root first, then descendants, each with the concept that held it. */
  elements: Array<{ concept: string; node: ElementNode }>
  slugs: string[]
}

type RequireArgsResult =
  { ok: true; values: Record<string, string> } | { ok: false; result: MutationResult }

/**
 * Validates that the given string args are present and non-empty.
 * On success returns the narrowed string values; on failure returns a ready
 * MutationResult error (`"<a>, <b> are required"`), collapsing the boilerplate
 * that every mutation used to repeat.
 */
function requireArgs(args: Record<string, unknown>, keys: string[]): RequireArgsResult {
  const values: Record<string, string> = {}
  const missing: string[] = []
  for (const key of keys) {
    const value = args[key]
    if (typeof value === 'string' && value.length > 0) {
      values[key] = value
    } else {
      missing.push(key)
    }
  }
  if (missing.length > 0) {
    return {
      ok: false,
      result: {
        success: false,
        errors: [
          {
            path: '',
            message: `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} required`,
          },
        ],
      },
    }
  }
  return { ok: true, values }
}

/** Builds the "unknown concept" rejection message for schema-aware element
 *  ops (`addElement`, and mirrored by `updateField`'s existing lookup
 *  failure): names the offending concept, suggests the nearest declared
 *  concept within Levenshtein distance <= 2, otherwise lists every declared
 *  concept (mutation-schema-conformance R2). */
function unknownConceptMessage(conceptName: string, declaredNames: string[]): string {
  let best: string | undefined
  let bestDistance = Infinity
  for (const name of declaredNames) {
    const dist = levenshteinDistance(conceptName.toLowerCase(), name.toLowerCase())
    if (dist < bestDistance) {
      bestDistance = dist
      best = name
    }
  }
  if (best !== undefined && bestDistance <= 2) {
    return `Concept "${conceptName}" is not declared in the template. Did you mean "${best}"?`
  }
  return `Concept "${conceptName}" is not declared in the template. Declared concepts: ${declaredNames.join(', ')}`
}

/**
 * Deep-copy a ParsedKnowledge. `elements` is an `ElementsMap` (a class), so it is
 * rebuilt by hand; every other field is a plain object/array/string and clones
 * with `structuredClone`.
 */
function cloneKnowledge(model: ParsedKnowledge): ParsedKnowledge {
  const { elements, ...rest } = model
  const clonedElements = new ElementsMap()
  for (const [key, nodes] of elements.entries()) {
    clonedElements.set(
      key,
      nodes.map((node) => structuredClone(node)),
    )
  }
  return { ...structuredClone(rest), elements: clonedElements }
}

/**
 * Apply an intent-level mutation to `model`.
 *
 * The op runs against a deep copy; the caller's `model` is only updated (in
 * place, so existing references stay valid) when the op reports `success`. A
 * failed or throwing op therefore leaves `model` byte-identical to its
 * pre-call state — no half-applied renames.
 */
export function applyMutation(
  model: ParsedKnowledge,
  op: string,
  args: Record<string, unknown>,
  schema?: BlueprintSchema,
): MutationResult {
  const draft = cloneKnowledge(model)
  const result = runMutation(draft, op, args, schema)
  if (result.success) {
    Object.assign(model, draft)
  }
  return result
}

type MutationHandler = (
  model: ParsedKnowledge,
  args: Record<string, unknown>,
  schema?: BlueprintSchema,
) => MutationResult

/** One operation of a strict replay: the op name plus its mutation arguments. */
export interface ReplayOperation {
  op: string
  args?: Record<string, unknown>
}

/** The result of replaying a sequence of operations onto one draft. */
export interface ReplayResult {
  /** True when every op succeeded. */
  success: boolean
  /** The replayed model; the input model is never mutated. */
  model: ParsedKnowledge
  /** One result per operation, in order. */
  results: MutationResult[]
}

/**
 * Replays a sequence of operations from a starting model (the `add_model`
 * skeleton, in strict drift) with ONE clone: every op runs against the same
 * draft, so the cost is linear in the number of ops instead of cloning the
 * whole model per op like `applyMutation` does. The input model is untouched.
 *
 * A failing op does not stop the replay (a recorded change that would have
 * failed cannot be in an applied log; strict mode compares the resulting body,
 * and the per-op results say which one diverged).
 */
export function replayMutations(
  model: ParsedKnowledge,
  ops: readonly ReplayOperation[],
  schema?: BlueprintSchema,
): ReplayResult {
  const draft = cloneKnowledge(model)
  const results: MutationResult[] = []
  for (const { op, args } of ops) {
    // A replayed add_element reproduces what the apply did: when the slug already
    // identifies an element of that concept in the draft, it filled it (the merge
    // contract); otherwise it appended. Passing `merge` makes both cases replay.
    const replayed =
      op === 'add_element' && args && typeof args.slug === 'string'
        ? { ...args, merge: true }
        : args
    results.push(runMutation(draft, op, replayed ?? {}, schema))
  }
  return { success: results.every((result) => result.success), model: draft, results }
}

export function freeze_slugs(model: ParsedKnowledge): MutationResult {
  const existingSlugs = new Set<string>()
  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (el.slugExplicit && el.slug) {
        existingSlugs.add(el.slug.toLowerCase())
      }
    }
  }
  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (!el.slugExplicit) {
        const baseSlug = el.slug || slugifyHeading(el.name)
        let candidate = baseSlug
        let counter = 1
        while (existingSlugs.has(candidate.toLowerCase())) {
          candidate = `${baseSlug}-${counter++}`
        }
        el.slug = candidate
        el.slugExplicit = true
        existingSlugs.add(candidate.toLowerCase())
      }
    }
  }
  return { success: true }
}

function modelHasUnfrozenElements(model: ParsedKnowledge): boolean {
  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (!el.slugExplicit) return true
    }
  }
  return false
}

const MUTATION_HANDLERS: Record<string, MutationHandler> = {
  add_concept: (model, args) => addConcept(model, args),
  add_field: (model, args) => addField(model, args),
  add_element: (model, args, schema) => addElement(model, args, schema),
  update_field: (model, args, schema) => updateField(model, args, schema),
  remove_element: (model, args) => removeElement(model, args),
  rename_concept: (model, args, schema) => renameConcept(model, args, schema),
  rename_element: (model, args, schema) => renameElement(model, args, schema),
  update_matrix_cell: (model, args, schema) => updateMatrixCell(model, args, schema),
  update_element_text: (model, args) => updateElementText(model, args),
  update_concept_text: (model, args, schema) => updateConceptText(model, args, schema),
  update_concept_field: (model, args, schema) => updateConceptField(model, args, schema),
  remove_matrix: (model, args) => removeMatrix(model, args),
  add_matrix: (model, args) => addMatrix(model, args),
  generate_index: (model, args) => generateIndex(model, args),
  freeze_slugs: (model) => freeze_slugs(model),
  extract_instance: (model, args) => extractInstance(model, args),
  repin_blueprint: (model, args) => repinBlueprint(model, args),
  rename_field: (model, args) => renameFieldKey(model, args),
  set_field_default: (model, args) => setFieldDefault(model, args),
  close_model: (model) => closeModel(model),
}

/** Names of every operation the mutation engine implements. */
export function listMutationOperations(): string[] {
  return Object.keys(MUTATION_HANDLERS)
}

/**
 * `repin_blueprint`: move a model's `parent_spec` (name and url) and its
 * `blueprint_version` pin to a target blueprint version. The lineage
 * reconciliation generates this instead of patching frontmatter text.
 *
 * Args: `to` (target `parent_spec.name`), `blueprintUrl` (target url) and an
 * optional `from` used as a precondition on the current name.
 */
function repinBlueprint(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  const to = typeof args.to === 'string' ? args.to.trim() : ''
  const url = typeof args.blueprintUrl === 'string' ? args.blueprintUrl.trim() : ''
  const from = typeof args.from === 'string' ? args.from.trim() : ''

  if (!to) {
    return { success: false, errors: [{ path: 'to', message: 'repin_blueprint requires "to"' }] }
  }
  if (!url) {
    return {
      success: false,
      errors: [{ path: 'blueprintUrl', message: 'repin_blueprint requires "blueprintUrl"' }],
    }
  }

  const fm = model.frontmatter as Record<string, any>
  const current = fm.parent_spec?.name
  if (from && typeof current === 'string' && current.toLowerCase() !== from.toLowerCase()) {
    return {
      success: false,
      errors: [
        {
          path: 'from',
          message: `repin_blueprint precondition failed: the model is pinned to "${current}", not "${from}"`,
        },
      ],
    }
  }

  const version = to.match(/V_\d+-\d+-\d+/)?.[0]
  fm.parent_spec = { ...(fm.parent_spec ?? {}), name: to, url }
  if (version) fm.blueprint_version = version
  return { success: true }
}

/**
 * `close_model`: the closing event of a model. It sets `closed: true` in the
 * frontmatter; the changeset that carries it is the record of who closed it and
 * when. A closed model accepts no further instance write.
 */
function closeModel(model: ParsedKnowledge): MutationResult {
  const fm = model.frontmatter as Record<string, any>
  if (isModelClosed(fm)) {
    return {
      success: false,
      errors: [{ path: MODEL_CLOSED_KEY, message: 'MODEL_CLOSED: the model is already closed' }],
    }
  }
  fm[MODEL_CLOSED_KEY] = true
  return { success: true }
}

/**
 * `rename_field`: rename a field key on every element that carries it, so a
 * blueprint field rename lands as data, not as text replacement.
 *
 * Args: `from`, `to` and an optional `conceptName` scope.
 */
function renameFieldKey(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  const from = typeof args.from === 'string' ? args.from.trim() : ''
  const to = typeof args.to === 'string' ? args.to.trim() : ''
  const scope = typeof args.conceptName === 'string' ? args.conceptName.trim() : ''

  if (!from || !to) {
    return {
      success: false,
      errors: [{ path: '', message: 'rename_field requires "from" and "to"' }],
    }
  }
  if (from.toLowerCase() === to.toLowerCase()) {
    return {
      success: false,
      errors: [{ path: 'to', message: 'rename_field "from" and "to" are the same field' }],
    }
  }

  let renamed = 0
  for (const [concept, elements] of model.elements.entries()) {
    if (scope && concept.toLowerCase() !== scope.toLowerCase()) continue
    for (const el of elements) {
      const key = Object.keys(el.fields).find((k) => k.toLowerCase() === from.toLowerCase())
      if (!key) continue
      const value = el.fields[key]
      delete el.fields[key]
      el.fields[to] = value
      const rawFields = (el as Record<string, any>).rawFields as Record<string, string> | undefined
      if (rawFields && rawFields[key] !== undefined) {
        const raw = rawFields[key]
        delete rawFields[key]
        rawFields[to] = raw
      }
      renamed += 1
    }
  }

  if (renamed === 0) {
    return {
      success: true,
      warnings: [{ path: '', message: `rename_field: no element carries "${from}"` }],
    }
  }
  return { success: true }
}

/**
 * `set_field_default`: populate a field that the newer blueprint introduced, on
 * every element that lacks it. Existing values are never overwritten.
 *
 * Args: `fieldName`, `value` (or `to`) and an optional `conceptName` scope.
 */
function setFieldDefault(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  const fieldName =
    typeof args.fieldName === 'string'
      ? args.fieldName.trim()
      : typeof args.name === 'string'
        ? args.name.trim()
        : ''
  const value = args.value !== undefined ? args.value : args.to
  const scope = typeof args.conceptName === 'string' ? args.conceptName.trim() : ''

  if (!fieldName) {
    return {
      success: false,
      errors: [{ path: 'name', message: 'set_field_default requires "name"' }],
    }
  }
  if (value === undefined) {
    return { success: false, errors: [{ path: 'to', message: 'set_field_default requires "to"' }] }
  }

  let filled = 0
  for (const [concept, elements] of model.elements.entries()) {
    if (scope && concept.toLowerCase() !== scope.toLowerCase()) continue
    for (const el of elements) {
      const existing = Object.keys(el.fields).find(
        (k) => k.toLowerCase() === fieldName.toLowerCase(),
      )
      if (existing) continue
      el.fields[fieldName] = value
      filled += 1
    }
  }

  if (filled === 0) {
    return {
      success: true,
      warnings: [
        { path: '', message: `set_field_default: every element already has "${fieldName}"` },
      ],
    }
  }
  return { success: true }
}

/**
 * Template-authoring primitives (`# NN Concept Definition`, `# NN Field
 * Definition`) are only meaningful against a level-2
 * template. Running them against any other level structurally "works" but
 * produces an incoherent document that a later validation pass rejects with
 * an unrelated schema error (`checkElementGroups()`). Gate here, in core —
 * the enforcement engine — so every consumer (MCP, editor via
 * `src/browser.ts`) shares one contract instead of two.
 */
const LEVEL2_ONLY_OPS = new Set(['add_concept', 'add_field'])

/**
 * `add_matrix` authors a Level-3 `# NN matrices: <name>` section. A Level-2
 * bluepriNNt declares its matrices as `Matrix Definition` elements instead, so
 * the op is gated to Level-3 models: on a blueprint it would emit a section the
 * blueprint grammar does not use.
 */
const LEVEL3_ONLY_OPS = new Set(['add_matrix'])

function runMutation(
  model: ParsedKnowledge,
  op: string,
  args: Record<string, unknown>,
  schema?: BlueprintSchema,
): MutationResult {
  try {
    const handler = MUTATION_HANDLERS[op]
    if (!handler) {
      return { success: false, errors: [{ path: '', message: `Unknown operation: ${op}` }] }
    }
    if (model.frontmatter.read_only === true) {
      return {
        success: false,
        errors: [
          {
            path: 'frontmatter.read_only',
            message: `Document is a read-only imported snapshot from "${model.frontmatter.imported_from ?? 'origin'}". Direct mutations are prohibited; edit at the origin domain.`,
          },
        ],
      }
    }
    if (LEVEL2_ONLY_OPS.has(op) && model.frontmatter.level !== 2) {
      return {
        success: false,
        errors: [
          {
            path: 'frontmatter.level',
            message: `Operation "${op}" authors template primitives and is only valid on a level-2 template; this document is level ${model.frontmatter.level ?? 'unset'}. Use add_element/update_field on a level-3 model, or target the parent template.`,
          },
        ],
      }
    }
    if (LEVEL3_ONLY_OPS.has(op) && model.frontmatter.level !== 3) {
      return {
        success: false,
        errors: [
          {
            path: 'frontmatter.level',
            message: `Operation "${op}" authors a Level-3 matrix table and is only valid on a level-3 kNNowledge model; this document is level ${model.frontmatter.level ?? 'unset'}. On a bluepriNNt, declare a matrix with add_element on the "Matrix Definition" concept instead.`,
          },
        ],
      }
    }
    if (op !== 'freeze_slugs' && modelHasUnfrozenElements(model)) {
      freeze_slugs(model)
    }
    return finalizeLayout(handler(model, args, schema), model, schema)
  } catch (err) {
    return {
      success: false,
      errors: [{ path: '', message: err instanceof Error ? err.message : String(err) }],
    }
  }
}

/**
 * UP-07: a section a mutation creates is slotted into the document at the blueprint's
 * canonical place (`Series` above `Preset`/`Scene`/`Layer`), not appended after whatever
 * the document already held. Sections the document already lays out never move, so a
 * source order is preserved byte-for-byte. A concept whose rows all nest under a parent
 * (`### NN Layer:` inside a Preset) gets no section of its own.
 */
function finalizeLayout(
  result: MutationResult,
  model: ParsedKnowledge,
  schema?: BlueprintSchema,
): MutationResult {
  if (!result.success || !schema || model.sectionOrder === undefined) return result
  const planned = new Set(model.sectionOrder.map((entry) => entry.toLowerCase()))
  const added: string[] = []
  for (const [conceptName, elements] of model.elements.entries()) {
    if (planned.has(conceptName.toLowerCase())) continue
    if (!elements.some((node) => !node.parentSlug && !node.parentElement)) continue
    added.push(conceptName)
  }
  if (added.length > 0) insertCanonically(model.sectionOrder, added, canonicalConceptRank(schema))
  return result
}

/** A template declares concepts as `# NN Concept Definition` body elements. */
function addConcept(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  const req = requireArgs(args, ['conceptName'])
  if (!req.ok) return req.result
  const { conceptName } = req.values

  if (RESERVED_CONCEPT_NAMES.has(conceptName)) {
    return {
      success: false,
      errors: [
        {
          path: 'Concept Definition',
          message: `"${conceptName}" is a reserved pseudo-concept name and MUST NOT be declared`,
        },
      ],
    }
  }

  const defs = model.elements.get(CONCEPT_DEFINITION) ?? []
  if (defs.some((c) => c.name.toLowerCase() === conceptName.toLowerCase())) {
    return {
      success: false,
      errors: [{ path: '', message: `Concept "${conceptName}" already exists` }],
    }
  }

  const fields: Record<string, unknown> = { type: (args.type as string) ?? 'text' }
  if (args.icon !== undefined) {
    // An unknown icon is refused here rather than written and reported later.
    if (typeof args.icon === 'string' && !isKnownIcon(args.icon)) {
      return {
        success: false,
        errors: [
          {
            path: 'Concept Definition',
            message: `INVALID_ICON: icon "${args.icon}" is not a known icon; ${ICON_CATALOG_HINT}`,
          },
        ],
      }
    }
    fields['icon'] = args.icon
  }
  if (args.color !== undefined) fields['color'] = args.color
  if (args.weight !== undefined) fields['weight'] = args.weight
  defs.push({ type: CONCEPT_DEFINITION, name: conceptName, description: '', fields, markers: {} })
  model.elements.set(CONCEPT_DEFINITION, defs)
  return { success: true }
}

/** A template declares fields as `# NN Field Definition` elements whose
 *  `concept` property references the owning `Concept Definition`. */
function addField(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  const req = requireArgs(args, ['conceptName', 'fieldName'])
  if (!req.ok) return req.result
  const { conceptName, fieldName } = req.values

  let conceptVal: unknown = conceptName
  if (typeof conceptName === 'string') {
    const trimmed = conceptName.trim()
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      conceptVal = parsePropertyValue(trimmed)
    } else {
      conceptVal = trimmed
    }
  }

  const defs = model.elements.get(CONCEPT_DEFINITION) ?? []
  const declaredConceptNames = new Set(defs.map((c) => c.name.toLowerCase()))

  if (conceptVal === '*') {
    // Valid target: '*' reaches all concepts
  } else if (Array.isArray(conceptVal)) {
    for (const c of conceptVal) {
      if (!declaredConceptNames.has(String(c).toLowerCase())) {
        return {
          success: false,
          errors: [{ path: 'concept', message: `Concept "${c}" not found` }],
        }
      }
    }
  } else if (typeof conceptVal === 'string') {
    if (!declaredConceptNames.has(conceptVal.toLowerCase())) {
      return {
        success: false,
        errors: [{ path: '', message: `Concept "${conceptVal}" not found` }],
      }
    }
  }

  const fds = model.elements.get(FIELD_DEFINITION) ?? []
  const existingField = fds.find(
    (f) =>
      f.name.toLowerCase() === fieldName.toLowerCase() &&
      JSON.stringify(f.fields['concept']) === JSON.stringify(conceptVal),
  )
  if (existingField) {
    return {
      success: false,
      errors: [
        {
          path: '',
          message: `Field "${fieldName}" already exists on concept "${String(conceptVal)}"`,
        },
      ],
    }
  }

  const fieldType = (args.fieldType as string) ?? (args.type as string) ?? 'string'
  const fields: Record<string, unknown> = {
    concept: conceptVal,
    type: fieldType,
  }

  if (args.multiple !== undefined) {
    const mult = args.multiple === true || args.multiple === 'true'
    if (mult && fieldType !== 'select') {
      return {
        success: false,
        errors: [
          {
            path: 'multiple',
            message: `Field "${fieldName}" has multiple:: true, which requires type:: select (got "${fieldType}")`,
          },
        ],
      }
    }
    fields['multiple'] = mult
  }

  if (args.widget !== undefined) {
    const widget = String(args.widget).toLowerCase()
    if (widget === 'scale' && fieldType !== 'number') {
      return {
        success: false,
        errors: [
          { path: 'widget', message: `widget "scale" requires type:: number (got "${fieldType}")` },
        ],
      }
    }
    if (widget === 'boolean' && fieldType !== 'boolean') {
      return {
        success: false,
        errors: [
          {
            path: 'widget',
            message: `widget "boolean" requires type:: boolean (got "${fieldType}")`,
          },
        ],
      }
    }
    if (widget === 'cycle') {
      const opts = args.options
      const hasOptions = Array.isArray(opts) ? opts.length > 0 : Boolean(opts)
      if (fieldType !== 'select' || fields['multiple'] === true || !hasOptions) {
        return {
          success: false,
          errors: [
            {
              path: 'widget',
              message: `widget "cycle" requires a single-valued select with options`,
            },
          ],
        }
      }
    }
    if (widget === 'set') {
      if (fieldType !== 'select' || fields['multiple'] !== true) {
        return {
          success: false,
          errors: [
            { path: 'widget', message: `widget "set" requires type:: select with multiple:: true` },
          ],
        }
      }
    }
    if (widget === 'text' && fieldType !== 'string') {
      return {
        success: false,
        errors: [
          { path: 'widget', message: `widget "text" requires type:: string (got "${fieldType}")` },
        ],
      }
    }
    fields['widget'] = widget
  }

  if (args.widget_config !== undefined || args.widgetConfig !== undefined) {
    const cfg = args.widget_config ?? args.widgetConfig
    const widget = fields['widget'] as string | undefined
    if (!widget) {
      return {
        success: false,
        errors: [
          { path: 'widget_config', message: `"${fieldName}" declares widget_config but no widget` },
        ],
      }
    }
    const allowed = WIDGET_CONFIG_KEYS[widget] || []
    if (typeof cfg === 'object' && cfg !== null) {
      for (const k of Object.keys(cfg)) {
        if (!allowed.includes(k)) {
          return {
            success: false,
            errors: [
              {
                path: `widget_config.${k}`,
                message: `"${k}" is not a widget_config key for widget "${widget}". Allowed: ${allowed.join(', ') || '(none)'}`,
              },
            ],
          }
        }
      }
      if (widget === 'scale') {
        const scaleCfg = cfg as Record<string, unknown>
        if (scaleCfg['min'] === undefined || scaleCfg['max'] === undefined) {
          return {
            success: false,
            errors: [
              {
                path: 'widget_config',
                message: `widget "scale" requires widget_config.min and max`,
              },
            ],
          }
        }
        if (Number(scaleCfg['min']) >= Number(scaleCfg['max'])) {
          return {
            success: false,
            errors: [
              {
                path: 'widget_config',
                message: `widget "scale" min (${scaleCfg['min']}) must be less than max (${scaleCfg['max']})`,
              },
            ],
          }
        }
      }
    }
    fields['widget_config'] = cfg
  }

  if (args.options !== undefined) {
    if (typeof args.options === 'string' && args.options.trim().startsWith('[')) {
      fields['options'] = parsePropertyValue(args.options)
    } else {
      fields['options'] = args.options
    }
  }
  if (args.target_concepts !== undefined) fields['target_concepts'] = args.target_concepts
  if (args.description !== undefined) fields['description'] = args.description

  // A Field Definition's human-readable description lives in its
  // `description::` FIELD; the element-level prose must stay empty. Copying the
  // field text into the element body as well emitted the description twice.
  //
  // The element is appended at the end of the `# NN Field Definition` section.
  // The previous last element may have been parsed with `trailingBlankLine:
  // false` (it used to be the last block before the next section heading), so
  // clear that flag here — otherwise the serializer glues the new block
  // straight onto it with no blank line between them.
  const previous = fds[fds.length - 1]
  if (previous && previous.trailingBlankLine === false) previous.trailingBlankLine = true

  fds.push({ type: FIELD_DEFINITION, name: fieldName, description: '', fields, markers: {} })
  model.elements.set(FIELD_DEFINITION, fds)
  return { success: true }
}

function addElement(
  model: ParsedKnowledge,
  args: Record<string, unknown>,
  schema?: BlueprintSchema,
): MutationResult {
  const req = requireArgs(args, ['conceptName', 'elementName'])
  if (!req.ok) return req.result
  const { conceptName, elementName } = req.values

  // Schema conformance (mutation-schema-conformance R1/R2/R3): when a schema
  // is supplied, `conceptName` must resolve (case-insensitively) against a
  // declared concept. This is the back door LEVEL2_ONLY_OPS was meant to
  // close — `addElement` used to write straight into `model.elements`
  // without ever consulting `schema`. Absent a schema, behaviour is
  // unchanged (offline scaffolding / existing tests).
  if (schema) {
    const declared = schema.concepts.find((c) => c.name.toLowerCase() === conceptName.toLowerCase())
    if (!declared) {
      const declaredNames = schema.concepts.map((c) => c.name)
      return {
        success: false,
        errors: [
          { path: 'conceptName', message: unknownConceptMessage(conceptName, declaredNames) },
        ],
      }
    }
  }

  // Concept-scoped sibling uniqueness check (D3)
  const existingElements = model.elements.get(conceptName) ?? []

  // An add_element whose slug already identifies an element OF THE SAME CONCEPT in
  // this model fills that element instead of appending a `-1` duplicate: the slug
  // IS the element identity, and the documented "add_model then add_element" path
  // addresses the seeded root by its own slug. A slug held by another concept stays
  // a hard conflict, because slugs are unique model-wide.
  const requestedSlug =
    typeof args.slug === 'string' && args.slug.trim() ? args.slug.trim() : undefined
  let mergeTarget: ElementNode | undefined
  if (requestedSlug) {
    for (const [heldConcept, elements] of model.elements.entries()) {
      const found = elements.find((el) => el.slug?.toLowerCase() === requestedSlug.toLowerCase())
      if (!found) continue
      if (heldConcept.toLowerCase() !== conceptName.toLowerCase() || args.merge !== true) {
        return {
          success: false,
          errors: [
            {
              path: 'slug',
              message: `Slug "${requestedSlug}" already exists in this model — element slugs must be unique model-wide`,
            },
          ],
        }
      }
      mergeTarget = found
      break
    }
  }

  if (
    !mergeTarget &&
    existingElements.some((e) => e.name.toLowerCase() === elementName.toLowerCase())
  ) {
    return {
      success: false,
      errors: [
        {
          path: '',
          message: `Element "${elementName}" already exists in concept "${conceptName}"`,
        },
      ],
    }
  }

  // The initial fields travel in `to` (`changeset-document-model`), the JSON object
  // `set_fields` uses, never in a `fields` key: reject it loudly instead of dropping it.
  if (args.fields !== undefined && args.fields !== null) {
    return {
      success: false,
      errors: [
        {
          path: 'fields',
          message:
            'INVALID_OPERATION: add_element carries its initial fields in "to" (a JSON object of field -> value, the shape set_fields uses), never in "fields"',
        },
      ],
    }
  }
  // `to` arrives as the changeset's one-line JSON text, or as an object on the direct API.
  const initialTo =
    args.to === undefined || args.to === null
      ? undefined
      : typeof args.to === 'string'
        ? args.to
        : JSON.stringify(args.to)
  const toProblem = addElementFieldsProblems({ op: 'add_element', to: initialTo })[0]
  if (toProblem) {
    return {
      success: false,
      errors: [{ path: 'to', message: `${toProblem.code}: ${toProblem.message}` }],
    }
  }

  // Support root-level field args on the direct mutation API
  const reservedArgsKeys = new Set([
    'conceptName',
    'elementName',
    'slug',
    'description',
    'fields',
    'to',
    // UP-06: the parent a child element nests under. An instruction to the mutation,
    // never a field of the element.
    'parent',
    'parentSlug',
    // Not a field: a change derives from `evidence`. Accepted here only so the
    // generic copy below does not smuggle it into the element's fields.
    'sources',
    'rationale',
    'approved_by',
    'author',
    'recovered_after',
    'timestamp',
    'scope',
    'change',
    // The batch slug resolver's instruction to fill an existing element addressed
    // by the change's explicit slug, never a field of that element.
    'merge',
  ])
  const fields: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(args)) {
    if (!reservedArgsKeys.has(k) && v !== undefined) {
      fields[k] = v
    }
  }

  // A merge into the element this slug already identifies: the initial fields are
  // written onto it (same validation as a new element), the name and description
  // follow the change, and no sibling row is appended.
  if (mergeTarget) {
    for (const entry of addElementFieldsEntries({ op: 'add_element', to: initialTo })) {
      const written = writeFieldValue(mergeTarget, conceptName, entry.field, entry.to, schema)
      if (!written.success) return written
    }
    for (const [name, value] of Object.entries(fields)) {
      const written = writeFieldValue(mergeTarget, conceptName, name, value, schema)
      if (!written.success) return written
    }
    mergeTarget.name = elementName
    if (typeof args.description === 'string') mergeTarget.description = args.description
    return { success: true }
  }

  // UP-06: a child element is written NESTED under its parent (`### NN Layer:` inside
  // the Preset or Scene), the hierarchical heading form the spec describes. The parent
  // must exist, and the blueprint must declare the nesting as a taxonomy edge, so a
  // typo or a wrong parent is refused here instead of producing an orphan.
  const parentIdent =
    typeof args.parent === 'string' && args.parent.trim()
      ? args.parent.trim()
      : typeof args.parentSlug === 'string' && args.parentSlug.trim()
        ? args.parentSlug.trim()
        : undefined
  let parentNode: ElementNode | undefined
  if (parentIdent) {
    const found = findParentElement(model, parentIdent)
    if (!found) {
      return {
        success: false,
        errors: [
          {
            path: 'parent',
            message: `Parent element "${parentIdent}" does not exist in this model; add it before nesting "${elementName}" under it`,
          },
        ],
      }
    }
    parentNode = found.node
    if (schema) {
      const parentConcept = schema.concepts.find(
        (c) => c.name.toLowerCase() === found.concept.toLowerCase(),
      )
      if (parentConcept) {
        const nestingProblem = nestingNotDeclared(
          schema,
          parentConcept.name,
          elementName,
          conceptName,
        )
        if (nestingProblem) {
          return { success: false, errors: [{ path: 'parent', message: nestingProblem }] }
        }
      }
    }
  }

  let elementSlug: string
  if (requestedSlug) {
    elementSlug = requestedSlug
  } else {
    const existingSlugs = new Set<string>()
    for (const [, elements] of model.elements.entries()) {
      for (const el of elements) {
        if (el.slug) existingSlugs.add(el.slug.toLowerCase())
      }
    }
    const baseSlug = slugifyHeading(elementName)
    let candidate = baseSlug
    let counter = 1
    while (existingSlugs.has(candidate.toLowerCase())) {
      candidate = `${baseSlug}-${counter++}`
    }
    elementSlug = candidate
  }

  const newElement: ElementNode = {
    type: conceptName,
    name: elementName,
    description: (args.description as string) ?? '',
    fields,
    markers: {},
    slug: elementSlug,
    slugExplicit: true,
    trailingBlankLine: true,
    ...(parentNode?.slug
      ? {
          // A nested heading is depth 3 (`### NN Layer:`); the parent's own depth decides
          // where the serializer draws it, this is the level it parses back as.
          headingDepth: 3,
          parentSlug: parentNode.slug,
          parentElement: { concept: parentNode.type, name: parentNode.name, slug: parentNode.slug },
        }
      : {}),
  }
  // The initial fields are written before the element joins the model, so a value
  // that fails validation leaves the model untouched.
  for (const entry of addElementFieldsEntries({ op: 'add_element', to: initialTo })) {
    const written = writeFieldValue(newElement, conceptName, entry.field, entry.to, schema)
    if (!written.success) return written
  }

  // A model built from a scaffold lists no sections: `sectionOrder` stays absent so a
  // programmatic order (the blueprint's canonical one, UP-07) can lay the file out.
  const targetList = parentNode ? (model.elements.get(conceptName) ?? []) : existingElements
  const insertAt = parentNode ? parentSubtreeEnd(targetList, parentNode, model) : targetList.length
  if (insertAt > 0) targetList[insertAt - 1]!.trailingBlankLine = true
  targetList.splice(insertAt, 0, newElement)
  model.elements.set(conceptName, targetList)
  return { success: true }
}

/** Finds the element a `parent` argument names: by slug, then by name, then display name. */
function findParentElement(
  model: ParsedKnowledge,
  ident: string,
): { concept: string; node: ElementNode } | undefined {
  for (const [conceptName, list] of model.elements.entries()) {
    for (const node of list) if (matchesElement(node, ident)) return { concept: conceptName, node }
  }
  return undefined
}

/**
 * Whether `schema` declares `child` nested directly under `parent`. A blueprint that
 * declares no taxonomy at all constrains nothing (offline scaffolding), so it is
 * accepted; one that declares an index refuses an edge it does not hold.
 */
function nestingNotDeclared(
  schema: BlueprintSchema,
  parentConcept: string,
  childName: string,
  childConcept: string,
): string | undefined {
  if (schema.taxonomy.length === 0) return undefined
  const declared = schema.taxonomy.some(
    (edge) =>
      edge.parent.toLowerCase() === parentConcept.toLowerCase() &&
      edge.child.toLowerCase() === childConcept.toLowerCase(),
  )
  if (declared) return undefined
  const allowed = schema.taxonomy
    .filter((edge) => edge.parent.toLowerCase() === parentConcept.toLowerCase())
    .map((edge) => edge.child)
  return allowed.length > 0
    ? `Element "${childName}" of concept "${childConcept}" cannot be nested under a ${parentConcept}: the blueprint nests only ${allowed.join(', ')} there`
    : `Element "${childName}" of concept "${childConcept}" cannot be nested under a ${parentConcept}: the blueprint declares no child under it`
}

/**
 * Where a new child goes in its concept's list: right after its parent's subtree (the
 * parent, then every descendant found through `parentSlug`/`parentElement`, in document
 * order), so the sibling rows of a preserved source order are not split apart.
 */
function parentSubtreeEnd(
  list: readonly ElementNode[],
  parent: ElementNode,
  model: ParsedKnowledge,
): number {
  const inSubtree = new Set<ElementNode>([parent])
  const bySlug = new Map<string, ElementNode>()
  for (const [, nodes] of model.elements.entries()) {
    for (const node of nodes) if (node.slug) bySlug.set(node.slug.toLowerCase(), node)
  }
  let grew = true
  while (grew) {
    grew = false
    for (const [, nodes] of model.elements.entries()) {
      for (const node of nodes) {
        if (inSubtree.has(node)) continue
        const parentSlug = node.parentSlug?.toLowerCase()
        const byParentSlug = parentSlug ? bySlug.get(parentSlug) : undefined
        const byParentElement = node.parentElement?.slug
          ? bySlug.get(node.parentElement.slug.toLowerCase())
          : undefined
        if (
          (byParentSlug && inSubtree.has(byParentSlug)) ||
          (byParentElement && inSubtree.has(byParentElement))
        ) {
          inSubtree.add(node)
          grew = true
        }
      }
    }
  }
  let end = list.indexOf(parent) + 1
  for (let i = end; i < list.length; i++) if (inSubtree.has(list[i]!)) end = i + 1
  return end
}

export function matchesElement(e: ElementNode, target: string): boolean {
  const tLower = target.toLowerCase()
  if (e.name.toLowerCase() === tLower) return true
  if (e.slug && e.slug.toLowerCase() === tLower) return true
  if (slugify(e.name).toLowerCase() === tLower) return true
  if (slugifyHeading(e.name).toLowerCase() === tLower) return true
  return false
}

/**
 * S3b P0-3 (`changeset-apply-engine`: Field updates preserve the value type).
 *
 * `updateField` receives the incoming value as a string — a changeset `to::`
 * (`changeset/parser.ts`) and the MCP `apply_change` caller both stringify it —
 * while the field already holds a typed value. Re-apply that type so `to:: 7`
 * on `price:: 5` stays the number 7 and serializes `price:: 7`, never
 * `price:: "7"`. A field with no existing value, or an incoming string the
 * existing shape cannot express, keeps the string received.
 *
 * A fresh field has no existing value to infer from, so the declared field type
 * decides: `update_field to:: 5` on an unset `type:: number` must arrive as the
 * number 5, or validation rejects a changeset that is valid by contract.
 */
function coerceFieldValue(existing: unknown, incoming: unknown, def?: ConceptField): unknown {
  if (typeof incoming !== 'string') return incoming
  const declared = def?.type
  if (declared === 'number' || (declared === undefined && typeof existing === 'number')) {
    const trimmed = incoming.trim()
    if (trimmed !== '') {
      const asNumber = Number(trimmed)
      if (Number.isFinite(asNumber)) return asNumber
    }
    return incoming
  }
  if (declared === 'boolean' || (declared === undefined && typeof existing === 'boolean')) {
    const lower = incoming.trim().toLowerCase()
    if (lower === 'true') return true
    if (lower === 'false') return false
    return incoming
  }
  if (Array.isArray(existing)) {
    const parsed = parsePropertyValue(incoming)
    if (Array.isArray(parsed)) return parsed
    return incoming
  }
  return incoming
}

/** Edits a single field on an already-existing element (overwrite semantics). */
function updateField(
  model: ParsedKnowledge,
  args: Record<string, unknown>,
  schema?: BlueprintSchema,
): MutationResult {
  let elementName =
    (args.elementName as string) || (args.elementSlug as string) || (args.slug as string) || ''
  let fieldName = (args.fieldName as string) || ''
  const conceptName = (args.conceptName as string) || ''
  const val = args.value !== undefined ? args.value : args.to

  if (args.target && typeof args.target === 'string') {
    let clean = args.target.trim()
    if (clean.includes('@')) {
      clean = clean.slice(clean.indexOf('@') + 1)
    }
    const parts = clean.split('&')
    if (parts.length >= 2) {
      fieldName = parts[parts.length - 1]
      elementName = parts.slice(0, -1).join('&')
    } else if (parts.length === 1 && !elementName) {
      elementName = parts[0]
    }
  }

  if (!elementName || !fieldName) {
    const missing: string[] = []
    if (!elementName) missing.push('elementName')
    if (!fieldName) missing.push('fieldName')
    return {
      success: false,
      errors: [
        {
          path: '',
          message: `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} required`,
        },
      ],
    }
  }

  // The prose body is a knowledge unit, not a field (`changeset-document-model`):
  // writing `description` through update_field would duplicate or shadow it.
  if (fieldName.trim().toLowerCase() === 'description') {
    return {
      success: false,
      errors: [
        {
          path: 'fieldName',
          message:
            'USE_UPDATE_ELEMENT_TEXT: the element prose is not a field; use update_element_text on the bare element target (model@element)',
        },
      ],
    }
  }

  if (val === undefined) {
    return { success: false, errors: [{ path: '', message: 'value is required' }] }
  }

  let foundElement: ElementNode | undefined
  let foundConcept: string | undefined

  if (conceptName) {
    const existingElements = model.elements.get(conceptName)
    if (!existingElements) {
      return {
        success: false,
        errors: [{ path: '', message: `Concept "${conceptName}" not found` }],
      }
    }
    foundElement = existingElements.find((e) => matchesElement(e, elementName))
    foundConcept = conceptName
  } else {
    for (const [cName, elements] of model.elements.entries()) {
      const el = elements.find((e) => matchesElement(e, elementName))
      if (el) {
        foundElement = el
        foundConcept = cName
        break
      }
    }
  }

  if (!foundElement || !foundConcept) {
    return {
      success: false,
      errors: [
        {
          path: '',
          message: `Element "${elementName}" not found${conceptName ? ` in concept "${conceptName}"` : ''}`,
        },
      ],
    }
  }

  return writeFieldValue(foundElement, foundConcept, fieldName, val, schema)
}

/**
 * Writes one field value on an element, the way `update_field` does: an empty value
 * clears the field, a `[...]` string is parsed as a list, the declared field type
 * coerces the value and validates it. `add_element` reuses it for the initial fields
 * it carries in `to`, so both writes are checked by the same rules.
 */
function writeFieldValue(
  foundElement: ElementNode,
  foundConcept: string,
  fieldName: string,
  val: unknown,
  schema?: BlueprintSchema,
): MutationResult {
  // An empty value clears the field: the line is removed and the type check is
  // skipped, since "no value" cannot be expressed by any declared field type.
  // An absent field is a no-op success.
  if (val === '') {
    delete foundElement.fields[fieldName]
    if (foundElement.rawFields) {
      delete foundElement.rawFields[fieldName]
    }
    return { success: true }
  }

  let parsedVal: unknown = val
  if (typeof val === 'string') {
    const trimmed = val.trim()
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      parsedVal = parsePropertyValue(trimmed)
    }
  }

  // Schema-aware field value validation. Coerce first: the declared type decides
  // what a field with no existing value holds, so validation sees the real value.
  let fieldDef: ConceptField | undefined
  if (schema && foundConcept) {
    const conceptObj = schema.concepts?.find(
      (c) => c.name.toLowerCase() === foundConcept!.toLowerCase(),
    )
    fieldDef = conceptObj?.fields?.find((f) => f.name.toLowerCase() === fieldName.toLowerCase())
    if (!fieldDef && Array.isArray((schema as any).fields)) {
      fieldDef = (schema as any).fields.find(
        (f: any) =>
          f.name.toLowerCase() === fieldName.toLowerCase() &&
          (!f.concept ||
            f.concept === '*' ||
            (Array.isArray(f.concept)
              ? f.concept.some((c: string) => c.toLowerCase() === foundConcept!.toLowerCase())
              : String(f.concept).toLowerCase() === foundConcept!.toLowerCase())),
      )
    }
  }

  const coercedVal = coerceFieldValue(foundElement.fields[fieldName], parsedVal, fieldDef)

  if (fieldDef) {
    const diags = validateFieldValue(fieldDef, coercedVal, `${foundConcept}.${fieldName}`)
    const errors = diags.filter((d) => d.severity === 'error')
    if (errors.length > 0) {
      return {
        success: false,
        errors: errors.map((e) => ({ path: e.path, message: e.message })),
      }
    }
  }

  foundElement.fields[fieldName] = coercedVal
  if (foundElement.rawFields && fieldName in foundElement.rawFields) {
    delete foundElement.rawFields[fieldName]
  }
  return { success: true }
}

function updateMatrixCell(
  model: ParsedKnowledge,
  args: Record<string, unknown>,
  schema?: BlueprintSchema,
): MutationResult {
  const matrixName = (args.matrixName as string) || ''
  let matrixSlug = (args.matrixSlug as string) || ''
  let row = (args.row as string) || ''
  let col = (args.col as string) || ''
  const val =
    args.value !== undefined
      ? String(args.value)
      : args.to !== undefined
        ? String(args.to)
        : undefined

  if (args.target && typeof args.target === 'string') {
    let clean = args.target.trim()
    if (clean.includes('@')) {
      clean = clean.slice(clean.indexOf('@') + 1)
    }
    const parts = clean.split('&')
    if (parts.length >= 3) {
      matrixSlug = parts[0]
      row = parts[1]
      col = parts[2]
    }
  }

  if (!row || !col) {
    return { success: false, errors: [{ path: '', message: 'row and col are required' }] }
  }
  if (val === undefined) {
    return { success: false, errors: [{ path: '', message: 'value is required' }] }
  }

  const normalizeKey = (k: string): string =>
    k
      .replace(/[×xX]/g, 'x')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[\s_]+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')

  const matchesMatrix = (name: string, candidateSlug?: string): boolean => {
    if (matrixName && name.toLowerCase() === matrixName.toLowerCase()) return true
    if (matrixSlug) {
      if (candidateSlug && candidateSlug.toLowerCase() === matrixSlug.toLowerCase()) return true
      if (slugify(name).toLowerCase() === matrixSlug.toLowerCase()) return true
      if (slugifyHeading(name).toLowerCase() === matrixSlug.toLowerCase()) return true
      if (normalizeKey(name) === normalizeKey(matrixSlug)) return true
    }
    if (matrixName) {
      if (slugify(name).toLowerCase() === slugify(matrixName).toLowerCase()) return true
      if (slugifyHeading(name).toLowerCase() === slugifyHeading(matrixName).toLowerCase())
        return true
      if (normalizeKey(name) === normalizeKey(matrixName)) return true
    }
    return false
  }

  let matrix = model.matrices.find((m) => matchesMatrix(m.name, (m as any).slug))

  if (!matrix && model.frontmatter?.matrices) {
    const decl = model.frontmatter.matrices.find((d) => matchesMatrix(d.name, d.slug))
    if (decl) {
      matrix = model.matrices.find((m) => m.name.toLowerCase() === decl.name.toLowerCase())
    }
  }

  if (!matrix) {
    return {
      success: false,
      errors: [{ path: '', message: `Matrix "${matrixName || matrixSlug}" not found` }],
    }
  }

  const matchesCoord = (actual: string, requested: string): boolean => {
    const a = actual.toLowerCase()
    const r = requested.toLowerCase()
    return (
      a === r ||
      slugify(a) === slugify(r) ||
      slugifyHeading(a) === slugifyHeading(r) ||
      normalizeKey(a) === normalizeKey(r)
    )
  }

  // The blueprint is the only authority on which values a matrix cell may hold.
  // A console select already limits the choice; this closes the hand-written
  // changeset path, where an undeclared value would land as a silent schema
  // break no reviewer can see. Matrices that declare no values stay free-form.
  const declared = declaredMatrixValues(schema, matrixName || matrixSlug, matrix.name)
  if (declared && declared.length > 0 && val !== undefined && !cellValueAllowed(val, declared)) {
    return {
      success: false,
      errors: [
        {
          path: '',
          message: `Value "${val}" is not declared by matrix "${matrix.name}": allowed ${declared
            .map((v) => `"${v}"`)
            .join(', ')} (or "-" for an empty cell).`,
        },
      ],
    }
  }

  if (!val || val === '' || val === '-') {
    matrix.cells = matrix.cells.filter(
      (c) => !(matchesCoord(c.row, row) && matchesCoord(c.col, col)) && c.value && c.value !== '-',
    )
  } else {
    matrix.cells = matrix.cells.filter(
      (c) => (matchesCoord(c.row, row) && matchesCoord(c.col, col)) || (c.value && c.value !== '-'),
    )
    const cell = matrix.cells.find((c) => matchesCoord(c.row, row) && matchesCoord(c.col, col))
    if (cell) {
      cell.value = val
    } else {
      matrix.cells.push({ row, col, value: val })
    }
  }
  pruneMatrixAxes(matrix)

  return { success: true }
}

/**
 * The blueprint declaration governing a matrix, by name or slug. `requested` is
 * whatever the caller addressed the matrix with (a name or a slug); `resolvedName`
 * is the name of the matrix the model actually owns.
 */
function matrixDeclOf(
  schema: BlueprintSchema | undefined,
  requested: string,
  resolvedName: string,
): BlueprintSchema['matrices'][number] | undefined {
  if (!schema || !Array.isArray(schema.matrices)) return undefined
  const wantName = resolvedName.toLowerCase()
  const wantRequested = (requested || '').toLowerCase()
  const wantRequestedSlug = wantRequested ? slugify(wantRequested).toLowerCase() : ''
  const match = (d: BlueprintSchema['matrices'][number], key: string): boolean =>
    d.name.toLowerCase() === key ||
    slugify(d.name).toLowerCase() === key ||
    slugifyHeading(d.name).toLowerCase() === key
  return (
    schema.matrices.find((d) => d.name.toLowerCase() === wantName) ||
    schema.matrices.find((d) => wantRequested && match(d, wantRequested)) ||
    schema.matrices.find((d) => wantRequestedSlug && match(d, wantRequestedSlug))
  )
}

/** The values a matrix declares, or null when the declaration leaves them open. */
function declaredMatrixValues(
  schema: BlueprintSchema | undefined,
  requested: string,
  resolvedName: string,
): string[] | null {
  const decl = matrixDeclOf(schema, requested, resolvedName)
  return decl && Array.isArray(decl.values) && decl.values.length > 0 ? decl.values : null
}

/**
 * Whether a cell value satisfies the declaration. `''` and `-` are the two
 * documented ways to leave a cell empty, so they never need a declaration.
 */
function cellValueAllowed(value: string, declared: string[]): boolean {
  const v = String(value).trim().toLowerCase()
  if (v === '' || v === '-') return true
  return declared.some((d) => String(d).trim().toLowerCase() === v)
}

function removeElement(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  const req = requireArgs(args, ['conceptName', 'elementName'])
  if (!req.ok) return req.result
  const { conceptName, elementName } = req.values

  const existingElements = model.elements.get(conceptName) ?? []
  const targetEl = existingElements.find(
    (e) =>
      e.name.toLowerCase() === elementName.toLowerCase() ||
      (e.slug && e.slug.toLowerCase() === elementName.toLowerCase()) ||
      slugifyHeading(e.name).toLowerCase() === elementName.toLowerCase(),
  )

  const filtered = existingElements.filter(
    (e) =>
      e.name.toLowerCase() !== elementName.toLowerCase() &&
      (!e.slug || e.slug.toLowerCase() !== elementName.toLowerCase()) &&
      slugifyHeading(e.name).toLowerCase() !== elementName.toLowerCase(),
  )
  if (filtered.length === existingElements.length) {
    return {
      success: false,
      errors: [
        { path: '', message: `Element "${elementName}" not found in concept "${conceptName}"` },
      ],
    }
  }
  model.elements.set(conceptName, filtered)

  // Cascade matrix cell deletion
  let cascadedCells = 0
  if (model.matrices) {
    const targetIdent = elementName.toLowerCase()
    const targetSlug = targetEl?.slug?.toLowerCase()
    const targetHeading = targetEl ? slugifyHeading(targetEl.name).toLowerCase() : undefined

    const unbracket = (s: string) => {
      const m = s.match(/^\[\[(.*)\]\]$/)
      return m ? m[1].toLowerCase() : s
    }
    const namesTarget = (label: string): boolean => {
      const lower = label.toLowerCase()
      const clean = unbracket(lower)
      return (
        lower === targetIdent ||
        clean === targetIdent ||
        (targetSlug !== undefined && (lower === targetSlug || clean === targetSlug)) ||
        (targetHeading !== undefined && (lower === targetHeading || clean === targetHeading))
      )
    }
    for (const matrix of model.matrices) {
      if (!matrix.cells) continue
      const initialCount = matrix.cells.length
      matrix.cells = matrix.cells.filter((c) => !namesTarget(c.row) && !namesTarget(c.col))
      cascadedCells += initialCount - matrix.cells.length
      // A row or column that only held `-` names the element too: touching the matrix prunes it.
      const axisNamesTarget = [...(matrix.rows ?? []), ...(matrix.cols ?? [])].some(namesTarget)
      if (matrix.cells.length !== initialCount || axisNamesTarget) pruneMatrixAxes(matrix)
    }
  }

  return { success: true, cascadedMatrixCells: cascadedCells }
}

/**
 * Reads the subtree rooted at `elementIdent` (a slug) without changing the model:
 * the element itself plus every descendant found by `parentSlug`, transitively,
 * in document order. `conceptName` scopes the lookup when the same slug lives in
 * several concepts. Returns `null` when nothing matches.
 *
 * This is the read half of `extract_instance` (design A11); the strict replay
 * seeds the new model's skeleton with exactly this subtree.
 */
export function subtreeOf(
  model: ParsedKnowledge,
  elementIdent: string,
  conceptName?: string,
): ExtractedSubtree | null {
  const ident = elementIdent.trim().toLowerCase()
  if (!ident) return null
  const matches = (el: ElementNode): boolean => Boolean(el.slug && el.slug.toLowerCase() === ident)

  let rootConcept: string | undefined
  let root: ElementNode | undefined
  const scoped = conceptName
    ? [[conceptName, model.elements.get(conceptName) ?? []] as const]
    : [...model.elements.entries()]
  for (const [concept, list] of scoped) {
    root = list.find(matches)
    if (root) {
      rootConcept = concept
      break
    }
  }
  if (!root || !rootConcept) return null

  const picked = new Set<ElementNode>([root])
  const elements: Array<{ concept: string; node: ElementNode }> = [
    { concept: rootConcept, node: root },
  ]
  // Breadth-first over `parentSlug`: a descendant's own slug becomes a parent
  // for the next level, across concepts (a Layer hangs from a Scene).
  const pending = [root.slug!.toLowerCase()]
  while (pending.length > 0) {
    const parent = pending.shift()!
    for (const [concept, list] of model.elements.entries()) {
      for (const el of list) {
        if (picked.has(el)) continue
        if (!el.parentSlug || el.parentSlug.toLowerCase() !== parent) continue
        if (!el.slug) continue
        picked.add(el)
        elements.push({ concept, node: el })
        pending.push(el.slug.toLowerCase())
      }
    }
  }

  return {
    concept: rootConcept,
    elements,
    slugs: elements.map(({ node }) => node.slug!),
  }
}

/**
 * Cuts the subtree rooted at `elementIdent` out of the model and hands it back
 * (design A11). Field values, prose and citation fields travel untouched: the
 * elements are removed from the source exactly as they were parsed, so nothing
 * is re-recorded and no value is altered.
 */
function extractInstance(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  const elementIdent = String(args.elementName ?? args.elementIdent ?? args.slug ?? '').trim()
  if (!elementIdent) {
    return { success: false, errors: [{ path: '', message: 'elementName is required' }] }
  }
  const conceptName = typeof args.conceptName === 'string' ? args.conceptName : undefined
  const subtree = subtreeOf(model, elementIdent, conceptName)
  if (!subtree) {
    return {
      success: false,
      errors: [
        {
          path: '',
          message: `Element "${elementIdent}" not found in this model`,
        },
      ],
    }
  }
  const moved = new Set(subtree.elements.map(({ node }) => node))
  for (const [concept, list] of model.elements.entries()) {
    const kept = list.filter((el) => !moved.has(el))
    if (kept.length !== list.length) model.elements.set(concept, kept)
  }
  return { success: true, extracted: subtree }
}

/**
 * Replaces an element's prose body (`ElementNode.description`). The prose is a
 * knowledge unit, not a field: `update_field …&description` is refused with
 * `USE_UPDATE_ELEMENT_TEXT` and this op never emits a `description::` line.
 */
function updateElementText(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  let elementName =
    (args.elementName as string) || (args.elementSlug as string) || (args.slug as string) || ''
  const conceptName = (args.conceptName as string) || ''
  const text =
    typeof args.text === 'string'
      ? args.text
      : typeof args.content === 'string'
        ? args.content
        : typeof args.value === 'string'
          ? args.value
          : typeof args.to === 'string'
            ? args.to
            : undefined

  if (args.target && typeof args.target === 'string') {
    let clean = args.target.trim()
    if (clean.includes('@')) clean = clean.slice(clean.indexOf('@') + 1)
    // The prose address may carry the canonical `&#body` suffix.
    const bodyIdx = clean.indexOf('&')
    if (bodyIdx !== -1) clean = clean.slice(0, bodyIdx)
    if (!elementName) elementName = clean.trim()
  }

  if (!elementName) {
    return { success: false, errors: [{ path: '', message: 'elementName is required' }] }
  }
  if (text === undefined) {
    return { success: false, errors: [{ path: '', message: 'to (or text) is required' }] }
  }

  let foundElement: ElementNode | undefined
  if (conceptName) {
    const existingElements = model.elements.get(conceptName)
    if (!existingElements) {
      return {
        success: false,
        errors: [{ path: '', message: `Concept "${conceptName}" not found` }],
      }
    }
    foundElement = existingElements.find((e) => matchesElement(e, elementName))
  } else {
    for (const [, elements] of model.elements.entries()) {
      const el = elements.find((e) => matchesElement(e, elementName))
      if (el) {
        foundElement = el
        break
      }
    }
  }

  if (!foundElement) {
    return {
      success: false,
      errors: [
        {
          path: '',
          message: `Element "${elementName}" not found${conceptName ? ` in concept "${conceptName}"` : ''}`,
        },
      ],
    }
  }

  foundElement.description = text
  return { success: true }
}

function updateConceptText(
  model: ParsedKnowledge,
  args: Record<string, unknown>,
  schema?: BlueprintSchema,
): MutationResult {
  const req = requireArgs(args, ['conceptName'])
  if (!req.ok) return req.result
  const { conceptName } = req.values
  const text =
    typeof args.text === 'string'
      ? args.text
      : typeof args.content === 'string'
        ? args.content
        : typeof args.value === 'string'
          ? args.value
          : typeof args.to === 'string'
            ? args.to
            : ''

  if (!model.rawSections) {
    model.rawSections = {}
  }

  let targetKey = conceptName
  if (schema) {
    const declared = schema.concepts.find((c) => c.name.toLowerCase() === conceptName.toLowerCase())
    if (declared) targetKey = declared.name
  }
  for (const k of Object.keys(model.rawSections)) {
    if (k.toLowerCase() === conceptName.toLowerCase()) {
      targetKey = k
      break
    }
  }

  model.rawSections[targetKey] = text
  if (
    model.sectionOrder &&
    !model.sectionOrder.map((s) => s.toLowerCase()).includes(targetKey.toLowerCase())
  ) {
    model.sectionOrder.push(targetKey)
  }
  return { success: true }
}

function updateConceptField(
  model: ParsedKnowledge,
  args: Record<string, unknown>,
  schema?: BlueprintSchema,
): MutationResult {
  let conceptName = (args.conceptName as string) || ''
  let fieldName = (args.fieldName as string) || ''
  const val = args.value !== undefined ? args.value : args.to

  if (args.target && typeof args.target === 'string') {
    let clean = args.target.trim()
    if (clean.includes('@')) {
      clean = clean.slice(clean.indexOf('@') + 1)
    }
    const ampIdx = clean.indexOf('&')
    if (ampIdx !== -1) {
      conceptName = clean.slice(0, ampIdx).trim()
      fieldName = clean.slice(ampIdx + 1).trim()
    } else if (!conceptName) {
      conceptName = clean
    }
  }

  if (conceptName.toLowerCase().startsWith('concept:')) {
    conceptName = conceptName.slice('concept:'.length).trim()
  }

  if (!conceptName || !fieldName) {
    const missing: string[] = []
    if (!conceptName) missing.push('conceptName')
    if (!fieldName) missing.push('fieldName')
    return {
      success: false,
      errors: [
        {
          path: '',
          message: `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} required`,
        },
      ],
    }
  }

  if (val === undefined) {
    return { success: false, errors: [{ path: '', message: 'value is required' }] }
  }

  let targetConceptKey = conceptName
  if (schema) {
    const declared = schema.concepts.find((c) => c.name.toLowerCase() === conceptName.toLowerCase())
    if (declared) targetConceptKey = declared.name
  } else if (model.conceptFields) {
    for (const k of Object.keys(model.conceptFields)) {
      if (k.toLowerCase() === conceptName.toLowerCase()) {
        targetConceptKey = k
        break
      }
    }
  }

  let parsedVal: unknown = val
  let rawValString: string | undefined
  if (typeof val === 'string') {
    rawValString = val
    const trimmed = val.trim()
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      parsedVal = parsePropertyValue(trimmed)
    }
  } else if (Array.isArray(val)) {
    rawValString = `[${val.join(', ')}]`
  } else if (val !== null && val !== undefined) {
    rawValString = String(val)
  }

  // Schema-aware field validation
  if (schema) {
    const conceptObj = schema.concepts?.find(
      (c) => c.name.toLowerCase() === targetConceptKey.toLowerCase(),
    )
    let fieldDef = conceptObj?.fields?.find((f) => f.name.toLowerCase() === fieldName.toLowerCase())
    if (!fieldDef && Array.isArray((schema as any).fields)) {
      fieldDef = (schema as any).fields.find(
        (f: any) =>
          f.name.toLowerCase() === fieldName.toLowerCase() &&
          (!f.concept ||
            f.concept === '*' ||
            (Array.isArray(f.concept)
              ? f.concept.some((c: string) => c.toLowerCase() === targetConceptKey.toLowerCase())
              : String(f.concept).toLowerCase() === targetConceptKey.toLowerCase())),
      )
    }
    if (fieldDef) {
      const diags = validateFieldValue(fieldDef, parsedVal, `${targetConceptKey}.${fieldName}`)
      const errors = diags.filter((d) => d.severity === 'error')
      if (errors.length > 0) {
        return {
          success: false,
          errors: errors.map((e) => ({ path: e.path, message: e.message })),
        }
      }
    }
  }

  if (!model.conceptFields) model.conceptFields = {}
  if (!model.rawConceptFields) model.rawConceptFields = {}

  if (!model.conceptFields[targetConceptKey]) {
    model.conceptFields[targetConceptKey] = {}
  }
  if (!model.rawConceptFields[targetConceptKey]) {
    model.rawConceptFields[targetConceptKey] = {}
  }

  model.conceptFields[targetConceptKey][fieldName] = parsedVal
  if (rawValString !== undefined) {
    model.rawConceptFields[targetConceptKey][fieldName] = rawValString
  }

  if (
    model.sectionOrder &&
    !model.sectionOrder.map((s) => s.toLowerCase()).includes(targetConceptKey.toLowerCase())
  ) {
    model.sectionOrder.push(targetConceptKey)
  }

  return { success: true }
}

/** Case-insensitive match of a matrix identity (name, slug or heading-slug). */
function matrixIdentMatches(name: string, ident: string): boolean {
  const lower = ident.toLowerCase()
  return (
    name.toLowerCase() === lower ||
    slugify(name).toLowerCase() === lower ||
    slugifyHeading(name).toLowerCase() === lower
  )
}

/**
 * Adds a new `# NN matrices: <name>` table to a Level-3 model. `matrixName` is
 * required; `source`/`targetConcept` name the row/column axis concepts, and
 * `columns`/`rows` (arrays or comma-separated strings) seed the grid — when a
 * seed list is omitted it is derived from the model's elements of the matching
 * concept. Every seeded cell starts empty. Fails when the matrix already exists.
 */
function addMatrix(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  let matrixName =
    (args.matrixName as string) || (args.name as string) || (args.matrixSlug as string) || ''
  if (args.target && typeof args.target === 'string') {
    let clean = args.target.trim()
    if (clean.includes('@')) clean = clean.slice(clean.indexOf('@') + 1)
    if (clean.toLowerCase().startsWith('matrix:')) clean = clean.slice('matrix:'.length).trim()
    if (!matrixName) matrixName = clean
  }
  if (matrixName.toLowerCase().startsWith('matrix:')) {
    matrixName = matrixName.slice('matrix:'.length).trim()
  }
  if (!matrixName) {
    return { success: false, errors: [{ path: '', message: 'matrixName is required' }] }
  }

  const exists =
    (model.matrices && model.matrices.some((m) => matrixIdentMatches(m.name, matrixName))) ||
    (model.sectionOrder &&
      model.sectionOrder.some((s) => {
        const ident = s.toLowerCase().startsWith('matrices: ') ? s.slice('matrices: '.length) : s
        return matrixIdentMatches(ident, matrixName)
      }))
  if (exists) {
    return {
      success: false,
      errors: [{ path: '', message: `Matrix "${matrixName}" already exists` }],
    }
  }

  const source = (args.source as string) || (args.conceptName as string) || ''
  const targetConcept =
    (args.targetConcept as string) || (args.axisTarget as string) || (args.to as string) || ''

  const listArg = (value: unknown): string[] => {
    if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean)
    if (typeof value === 'string')
      return value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    return []
  }
  const elementNamesOf = (concept: string): string[] => {
    if (!concept) return []
    const nodes = model.elements.get(concept)
    return nodes ? nodes.map((n) => n.name) : []
  }

  if (args.columns !== undefined || args.rows !== undefined) {
    return {
      success: false,
      errors: [
        {
          path: '',
          message:
            'columns and rows are retired arguments; the axis universe is derived from the concepts',
        },
      ],
    }
  }

  const cells: MatrixCell[] = []

  if (!model.matrices) model.matrices = []
  model.matrices.push({ name: matrixName, source, target: targetConcept, cells })

  if (
    model.sectionOrder &&
    !model.sectionOrder.some((s) => {
      const ident = s.toLowerCase().startsWith('matrices: ') ? s.slice('matrices: '.length) : s
      return matrixIdentMatches(ident, matrixName)
    })
  ) {
    model.sectionOrder.push(`matrices: ${matrixName}`)
  }

  return { success: true }
}

function removeMatrix(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  let matrixName = (args.matrixName as string) || (args.matrixSlug as string) || ''
  if (args.target && typeof args.target === 'string') {
    let clean = args.target.trim()
    if (clean.includes('@')) {
      clean = clean.slice(clean.indexOf('@') + 1)
    }
    if (clean.toLowerCase().startsWith('matrix:')) {
      clean = clean.slice('matrix:'.length).trim()
    }
    matrixName = clean
  }

  if (matrixName.toLowerCase().startsWith('matrix:')) {
    matrixName = matrixName.slice('matrix:'.length).trim()
  }

  if (!matrixName) {
    return { success: false, errors: [{ path: '', message: 'matrixName is required' }] }
  }

  const mLower = matrixName.toLowerCase()

  const matchesMatrix = (name: string): boolean => {
    return (
      name.toLowerCase() === mLower ||
      slugify(name).toLowerCase() === mLower ||
      slugifyHeading(name).toLowerCase() === mLower
    )
  }

  // A valued marker cell with no field carrying it is data: refuse to discard it
  // unless the caller states the loss (`allowDataLoss` = the reason).
  let droppedCells: UnexpressedMarkerCell[] | undefined
  const doomed = (model.matrices ?? []).filter(
    (m) => matchesMatrix(m.name) && isItemMarkersMatrix(m),
  )
  if (doomed.length > 0) {
    const unexpressed = findUnexpressedMarkerCells({ ...model, matrices: doomed })
    if (unexpressed.length > 0) {
      const reason = typeof args.allowDataLoss === 'string' ? args.allowDataLoss.trim() : ''
      if (!reason) {
        const cells = unexpressed.map(
          (c) => `${c.concept || '?'}.${c.element}.${c.column} = ${c.value}`,
        )
        return {
          success: false,
          errors: [
            {
              path: '',
              message:
                `DATA_LOSS_REFUSED: removing "${matrixName}" would discard ${cells.length} valued cell(s) ` +
                `no field carries: ${cells.join('; ')}. Re-express each as a declared Field value first, ` +
                'or state the loss with a reason (a remove_matrix change carrying `to:` = the reason; a direct call, allowDataLoss: "<reason>").',
            },
          ],
        }
      }
      droppedCells = unexpressed
    }
  }

  let found = false

  if (model.matrices && model.matrices.length > 0) {
    const beforeLen = model.matrices.length
    model.matrices = model.matrices.filter((m) => !matchesMatrix(m.name))
    if (model.matrices.length < beforeLen) {
      found = true
    }
  }

  if (model.sectionOrder) {
    const beforeSecLen = model.sectionOrder.length
    model.sectionOrder = model.sectionOrder.filter((s) => {
      if (s.toLowerCase().startsWith('matrices: ')) {
        const namePart = s.slice('matrices: '.length)
        return !matchesMatrix(namePart)
      }
      return !matchesMatrix(s)
    })
    if (model.sectionOrder.length < beforeSecLen) {
      found = true
    }
  }

  if (!found) {
    return {
      success: false,
      errors: [{ path: '', message: `Matrix "${matrixName}" not found` }],
    }
  }

  return droppedCells ? { success: true, droppedCells } : { success: true }
}

/**
 * Renames a concept a Level-3 model instantiates when the definition lives in its bluepriNNt.
 * Only the model changes: its element bucket and every derived reference (element types,
 * taxonomy edges, raw sections) move to the new name. The bluepriNNt itself is left alone,
 * so a model rename never edits a shared, versioned artifact.
 */
function renameModelConceptBucket(
  model: ParsedKnowledge,
  conceptName: string,
  declaredName: string,
  newName: string,
): MutationResult {
  const lowerOld = declaredName.toLowerCase()
  if (RESERVED_CONCEPT_NAMES.has(newName))
    return {
      success: false,
      errors: [{ path: '', message: `"${newName}" is a reserved pseudo-concept name` }],
    }
  if (model.elements.has(newName) || model.elements.has(declaredName)) {
    if (model.elements.has(newName))
      return {
        success: false,
        errors: [{ path: '', message: `Concept "${newName}" already exists in this model` }],
      }
    const nodes = model.elements.get(declaredName)!
    for (const node of nodes) node.type = newName
    model.elements.set(newName, nodes)
    model.elements.delete(declaredName)
    for (const edge of model.taxonomy) {
      if (edge.parent.toLowerCase() === lowerOld) edge.parent = newName
      if (edge.child.toLowerCase() === lowerOld) edge.child = newName
    }
    if (model.rawSections && model.rawSections[declaredName] !== undefined) {
      const raw = model.rawSections[declaredName]
      delete model.rawSections[declaredName]
      model.rawSections[newName] = raw
    }
  }
  return { success: true }
}

/** Renames a `Concept Definition` element, re-pointing its `Field Definition`
 *  and `Matrix Definition` elements, taxonomy edges, and rawSections. */
function renameConcept(
  model: ParsedKnowledge,
  args: Record<string, unknown>,
  schema?: BlueprintSchema,
): MutationResult {
  const req = requireArgs(args, ['conceptName', 'newName'])
  if (!req.ok) return req.result
  const { conceptName, newName } = req.values

  if (RESERVED_CONCEPT_NAMES.has(newName)) {
    return {
      success: false,
      errors: [
        { path: 'Concept Definition', message: `"${newName}" is a reserved pseudo-concept name` },
      ],
    }
  }

  const lowerOld = conceptName.toLowerCase()
  const lowerNew = newName.toLowerCase()
  if (lowerOld === lowerNew)
    return {
      success: false,
      errors: [{ path: '', message: 'newName must differ from conceptName' }],
    }

  const defs = model.elements.get(CONCEPT_DEFINITION) ?? []
  const def = defs.find((c) => c.name.toLowerCase() === lowerOld)
  // On a Level-3 model the concept is declared by its bluepriNNt (Level 2), not by the model
  // body: the document index holds no Concept Definition key. Resolve it from the schema and
  // re-key the model elements only; a model does not rewrite the shared, versioned bluepriNNt.
  const declared = (schema?.concepts ?? []).find((c) => c.name.toLowerCase() === lowerOld)
  if (!def && declared) return renameModelConceptBucket(model, conceptName, declared.name, newName)
  if (!def) {
    return {
      success: false,
      errors: [
        { path: '', message: `Concept "${conceptName}" not found in Concept Definition elements` },
      ],
    }
  }
  if (defs.some((c) => c.name.toLowerCase() === lowerNew && c !== def)) {
    return {
      success: false,
      errors: [
        { path: '', message: `Concept "${newName}" already exists in Concept Definition elements` },
      ],
    }
  }
  def.name = newName

  // Re-point Field Definition owners.
  const fds = model.elements.get(FIELD_DEFINITION) ?? []
  for (const f of fds) {
    if (typeof f.fields['concept'] === 'string' && f.fields['concept'].toLowerCase() === lowerOld) {
      f.fields['concept'] = newName
    }
  }
  if (fds.length > 0) model.elements.set(FIELD_DEFINITION, fds)

  // Re-point Matrix Definition source/target.
  const mds = model.elements.get(MATRIX_DEFINITION) ?? []
  for (const m of mds) {
    if (typeof m.fields['source'] === 'string' && m.fields['source'].toLowerCase() === lowerOld) {
      m.fields['source'] = newName
    }
    if (typeof m.fields['target'] === 'string' && m.fields['target'].toLowerCase() === lowerOld) {
      m.fields['target'] = newName
    }
  }
  if (mds.length > 0) model.elements.set(MATRIX_DEFINITION, mds)

  model.elements.set(CONCEPT_DEFINITION, defs)

  // Rename the element group keyed by the concept name (if present).
  const nodes = model.elements.get(conceptName)
  if (nodes) {
    for (const node of nodes) node.type = newName
    model.elements.set(newName, nodes)
    model.elements.delete(conceptName)
  }

  // Update taxonomy edges.
  for (const edge of model.taxonomy) {
    if (edge.parent.toLowerCase() === lowerOld) edge.parent = newName
    if (edge.child.toLowerCase() === lowerOld) edge.child = newName
  }

  // Update rawSections key.
  if (model.rawSections) {
    const raw = model.rawSections[conceptName]
    if (raw !== undefined) {
      delete model.rawSections[conceptName]
      model.rawSections[newName] = raw
    }
  }

  return { success: true }
}

/** Which field names does the schema declare as `type:: reference` (or
 *  `type:: knowledge`) for each concept? Used to gate the rename rewrite. */
function referenceFieldsByConcept(schema: BlueprintSchema | undefined): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>()
  if (!schema) return map
  for (const concept of schema.concepts) {
    const refs = new Set<string>()
    for (const f of concept.fields ?? []) {
      if (f.type === 'reference' || f.type === 'knowledge') refs.add(f.name.toLowerCase())
    }
    map.set(concept.name.toLowerCase(), refs)
  }
  return map
}

function renameElement(
  model: ParsedKnowledge,
  args: Record<string, unknown>,
  schema?: BlueprintSchema,
): MutationResult {
  const req = requireArgs(args, ['conceptName', 'elementName', 'newName'])
  if (!req.ok) return req.result
  const { conceptName, elementName, newName } = req.values

  let lowerOld = elementName.toLowerCase()
  const lowerNew = newName.toLowerCase()
  if (lowerOld === lowerNew)
    return {
      success: false,
      errors: [{ path: '', message: 'newName must differ from elementName' }],
    }

  // Concept-scoped sibling uniqueness check (D3)
  const existingElements = model.elements.get(conceptName)
  if (!existingElements)
    return { success: false, errors: [{ path: '', message: `Concept "${conceptName}" not found` }] }

  const element = existingElements.find((e) => matchesElement(e, elementName))
  if (!element)
    return {
      success: false,
      errors: [
        { path: '', message: `Element "${elementName}" not found in concept "${conceptName}"` },
      ],
    }

  const oldDisplayName = element.name
  // A reference may address this element by its slug (`@<slug>` or
  // `<hierarchical-id>@<slug>`). The slug is permanent across renames (D1), so
  // such a value is already correct and must not become the display name.
  const oldSlug = element.slug ?? slugify(oldDisplayName)
  lowerOld = oldDisplayName.toLowerCase()
  const duplicateSibling = existingElements.find(
    (e) => e !== element && e.name.toLowerCase() === lowerNew,
  )
  if (duplicateSibling) {
    return {
      success: false,
      errors: [
        { path: '', message: `Element "${newName}" already exists in concept "${conceptName}"` },
      ],
    }
  }

  element.name = newName
  // element.slug remains untouched and immutable (D1)

  // Update taxonomy entries (R-IE-03)
  for (const edge of model.taxonomy) {
    if (edge.parent.toLowerCase() === lowerOld) edge.parent = newName
    if (edge.child.toLowerCase() === lowerOld) edge.child = newName
  }

  // Update matrix cell row/col labels (R-IE-03)
  for (const matrix of model.matrices) {
    for (const cell of matrix.cells) {
      if (cell.row.toLowerCase() === lowerOld) cell.row = newName
      if (cell.col.toLowerCase() === lowerOld) cell.col = newName
    }
    const rename = (label: string) => (label.toLowerCase() === lowerOld ? newName : label)
    if (matrix.rows) matrix.rows = matrix.rows.map(rename)
    if (matrix.cols) matrix.cols = matrix.cols.map(rename)
  }

  // Rewrite references in element fields, description, and relationships.
  // Schema-aware: a string field is only rewritten as a scalar reference when
  // the parent template declares it `type:: reference` (or `type:: knowledge`);
  // otherwise only embedded `[[...]]` wikilinks are rewritten, never a bare
  // slug-matching string (which would clobber plain data like `category:: cost`).
  const refsByConcept = referenceFieldsByConcept(schema)

  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      // 1. Fields
      if (el.fields) {
        const conceptRefs = refsByConcept.get(el.type.toLowerCase())
        for (const [fKey, fVal] of Object.entries(el.fields)) {
          const isRefField = conceptRefs?.has(fKey.toLowerCase()) ?? false
          const rewrite = (s: string): string =>
            isRefField
              ? updateReferenceString(s, oldDisplayName, newName)
              : updateWikiLinks(s, oldDisplayName, newName)
          if (typeof fVal === 'string') {
            el.fields[fKey] = rewrite(fVal)
          } else if (Array.isArray(fVal)) {
            el.fields[fKey] = fVal.map((item) => (typeof item === 'string' ? rewrite(item) : item))
          }
        }
      }

      // 2. Description
      if (el.description && typeof el.description === 'string') {
        el.description = updateWikiLinks(el.description, oldDisplayName, newName)
      }

      // 3. Relationships array (if present). A target that addresses the element
      // by slug is left as written, for the same reason as a reference field.
      if (Array.isArray((el as any).relationships)) {
        for (const rel of (el as any).relationships) {
          if (!rel || typeof rel.target !== 'string') continue
          if (rel.target.toLowerCase() === lowerOld) {
            rel.target = newName
          } else if (addressElementSlug(rel.target) === oldSlug) {
            rel.target = updateReferenceString(rel.target, oldDisplayName, newName)
          }
        }
      }
    }
  }

  // 4. Model rawSections (if present)
  if (model.rawSections) {
    for (const [sKey, sVal] of Object.entries(model.rawSections)) {
      if (typeof sVal === 'string') {
        model.rawSections[sKey] = updateWikiLinks(sVal, oldDisplayName, newName)
      }
    }
  }

  model.elements.set(conceptName, existingElements)
  return { success: true }
}

function generateIndex(model: ParsedKnowledge, args: Record<string, unknown>): MutationResult {
  const templateTaxonomy = args.taxonomy as Array<{ parent: string; child: string }> | undefined

  // Collect all concepts present in the model
  const presentConcepts = new Set<string>()
  for (const c of model.elements.keys()) {
    if (
      c.toLowerCase() !== 'concept definition' &&
      c.toLowerCase() !== 'field definition' &&
      c.toLowerCase() !== 'marker definition' &&
      c.toLowerCase() !== 'matrix definition'
    ) {
      presentConcepts.add(c)
    }
  }
  if (model.rawSections) {
    for (const c of Object.keys(model.rawSections)) {
      if (c.toLowerCase() !== 'index') {
        presentConcepts.add(c)
      }
    }
  }

  // Also include template concepts if declared as Concept Definition elements
  const conceptDefs = model.elements.get(CONCEPT_DEFINITION)
  if (conceptDefs) {
    for (const cd of conceptDefs) {
      presentConcepts.add(cd.name)
    }
  }

  let finalEdges: TaxonomyEdge[] = []

  if (templateTaxonomy && Array.isArray(templateTaxonomy) && templateTaxonomy.length > 0) {
    // Keep edges where both parent and child are present
    const edgesToKeep = templateTaxonomy.filter(
      (edge) => presentConcepts.has(edge.parent) && presentConcepts.has(edge.child),
    )

    // For any present concept, check if it has a parent in the kept edges
    const childNodesInKept = new Set(edgesToKeep.map((e) => e.child))

    for (const concept of presentConcepts) {
      if (!childNodesInKept.has(concept)) {
        edgesToKeep.push({ parent: '', child: concept })
      }
    }
    finalEdges = edgesToKeep
  } else {
    // Fallback: list all present concepts flatly as root-level nodes
    for (const concept of presentConcepts) {
      finalEdges.push({ parent: '', child: concept })
    }
  }

  model.taxonomy = finalEdges
  return { success: true }
}
