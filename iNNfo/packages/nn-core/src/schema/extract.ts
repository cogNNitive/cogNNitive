import type {
  Concept,
  ConceptExtensionDecl,
  ConceptField,
  GlobalField,
  MatrixDecl,
  ParsedKnowledge,
  TaxonomyEdge,
} from '../types/index.js'
import { normalizeConceptType, normalizeFieldType } from '../types/parser.js'
import { parseKnowledge } from '../parser/index.js'
import { readStorage } from './storage.js'
import { readWritePolicy } from './writePolicy.js'
import { lifecycleFieldOf, parseConditions, parseTransitions } from './transitions.js'

/**
 * Root primitives of the Metaplantilla Nivel 1 (V_0-5-0 .. V_0-11-0). A level-2 template
 * instantiates these primitives as ordinary elements in its body, using
 * the unified syntax:
 *
 *   # NN Concept Definition
 *   ## NN Concept Definition: <Concept Name>
 *   type:: text
 *
 *   # NN Field Definition
 *   ## NN Field Definition: <Field Name>
 *   concept:: <Concept Name>
 *   type:: string
 *
 *   # NN Matrix Definition
 *   ## NN Matrix Definition: <Matrix Name>
 *   source:: <Concept Name>
 *   target:: <Concept Name>
 *
 *   # NN Concept Extension
 *   ## NN Concept Extension: <Included Concept Name>
 *   slug:: <concept-slug>
 */

export const CONCEPT_DEFINITION = 'Concept Definition'
export const FIELD_DEFINITION = 'Field Definition'
export const MATRIX_DEFINITION = 'Matrix Definition'
export const CONCEPT_EXTENSION = 'Concept Extension'

export interface BlueprintSchema {
  concepts: Concept[]
  matrices: MatrixDecl[]
  taxonomy: TaxonomyEdge[]
  globalFields?: GlobalField[]
  conceptExtensions?: ConceptExtensionDecl[]
}

export function asString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() !== '' ? v : undefined
}

function asStringArray(v: unknown): string[] | undefined {
  if (Array.isArray(v)) return v.map(String)
  return undefined
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return v
  if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) return Number(v)
  return undefined
}

export function asObject(v: unknown): Record<string, unknown> | undefined {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined
}

function cleanWikilink(v: unknown): string | undefined {
  const str = asString(v)
  if (!str) return undefined
  const trimmed = str.trim()
  if (trimmed.startsWith('[[') && trimmed.endsWith(']]')) {
    const inner = trimmed.slice(2, -2).trim()
    return inner !== '' ? inner : undefined
  }
  return trimmed !== '' ? trimmed : undefined
}

/**
 * Extracts a template schema from a parsed document's body elements.
 * Returns empty arrays when the document does not instantiate the root
 * primitives (e.g. a plain level-3 model).
 */
export function extractBlueprintSchema(parsed: ParsedKnowledge): BlueprintSchema {
  const concepts: Concept[] = []
  const fieldsByConcept = new Map<string, ConceptField[]>()
  const globalFields: GlobalField[] = []
  const conceptExtensions: ConceptExtensionDecl[] = []
  const extensionByLower = new Map<string, ConceptExtensionDecl>()
  const localConceptNames = new Set<string>()

  for (const el of parsed.elements.get(CONCEPT_DEFINITION) ?? []) {
    const parent = cleanWikilink(el.fields['parent'])
    const concept: Concept = {
      name: el.name,
      parent,
      type: normalizeConceptType(asString(el.fields['type']) ?? 'text') as Concept['type'],
      icon: asString(el.fields['icon']),
      color: asString(el.fields['color']),
      weight: asNumber(el.fields['weight']),
    }
    const conceptDescription = asString(el.fields['description'])
    if (conceptDescription) concept.description = conceptDescription
    const storage = readStorage(el.fields)
    if (storage) concept.storage = storage
    const writePolicy = readWritePolicy(el.fields)
    if (writePolicy) concept.writePolicy = writePolicy
    concepts.push(concept)
    fieldsByConcept.set(concept.name, [])
    localConceptNames.add(concept.name.toLowerCase())
  }

  for (const el of parsed.elements.get(CONCEPT_EXTENSION) ?? []) {
    const forbidden = Object.keys(el.fields).filter((k) => k.toLowerCase() !== 'slug')
    const key = el.name.toLowerCase()
    const existing = extensionByLower.get(key)
    if (existing) {
      if (forbidden.length > 0) {
        existing.forbiddenProperties = Array.from(
          new Set([...(existing.forbiddenProperties ?? []), ...forbidden]),
        )
      }
      continue
    }
    const decl: ConceptExtensionDecl = {
      concept: el.name,
      ...(el.slug ? { slug: el.slug } : {}),
      fields: [],
      ...(forbidden.length > 0 ? { forbiddenProperties: forbidden } : {}),
    }
    conceptExtensions.push(decl)
    extensionByLower.set(key, decl)
  }

  for (const el of parsed.elements.get(FIELD_DEFINITION) ?? []) {
    const rawConcept = el.fields['concept']
    let scope: 'concept' | 'list' | '*' = 'concept'
    let targets: string[] | undefined
    let owner: string | undefined

    if (
      rawConcept === '*' ||
      (Array.isArray(rawConcept) && rawConcept.length === 1 && String(rawConcept[0]).trim() === '*')
    ) {
      scope = '*'
    } else if (Array.isArray(rawConcept)) {
      scope = 'list'
      targets = rawConcept
        .map(String)
        .map((s) => s.trim())
        .filter(Boolean)
    } else if (typeof rawConcept === 'string') {
      const trimmed = rawConcept.trim()
      if (trimmed === '*') {
        scope = '*'
      } else if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        scope = 'list'
        targets = trimmed
          .slice(1, -1)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      } else if (trimmed !== '') {
        scope = 'concept'
        owner = trimmed
      }
    }

    if (!owner && !targets && scope !== '*') continue

    const targetBlueprint = asString(el.fields['target_blueprint'])
    const multiple = el.fields['multiple'] === true || el.fields['multiple'] === 'true'
    const widget = asString(el.fields['widget'])
    const widgetConfig = asObject(el.fields['widget_config'])
    const field: ConceptField = {
      name: el.name,
      type: normalizeFieldType(asString(el.fields['type']) ?? 'string') as ConceptField['type'],
      options: asStringArray(el.fields['options']),
      target_concepts: asStringArray(el.fields['target_concepts']),
      target_blueprint: targetBlueprint,
      scope,
    }
    if (multiple) field.multiple = true
    if (widget) field.widget = widget
    if (widgetConfig) field.widgetConfig = widgetConfig
    const fieldDescription = asString(el.fields['description'])
    if (fieldDescription) field.description = fieldDescription
    const optionsFrom = asString(el.fields['options_from'])
    if (optionsFrom) field.options_from = optionsFrom
    const transitions = parseTransitions(el.fields['transitions'])
    if (transitions) field.transitions = transitions
    const conditions = parseConditions(el.fields['conditions'])
    if (conditions) field.conditions = conditions
    const template = el.fields['template']
    if (typeof template === 'string' && template.trim() !== '') field.template = template.trim()

    if (scope === 'concept' && owner) {
      if (localConceptNames.has(owner.toLowerCase())) {
        const list = fieldsByConcept.get(owner)
        if (list) {
          list.push(field)
        } else {
          fieldsByConcept.set(owner, [field])
        }
      } else if (extensionByLower.has(owner.toLowerCase())) {
        extensionByLower.get(owner.toLowerCase())!.fields.push(field)
      } else {
        const list = fieldsByConcept.get(owner)
        if (list) {
          list.push(field)
        } else {
          fieldsByConcept.set(owner, [field])
        }
      }
    } else if (scope === 'list' && targets) {
      const matchedExt = targets.map((t) => extensionByLower.get(t.toLowerCase())).find(Boolean)
      if (matchedExt) {
        matchedExt.ambiguousFields = matchedExt.ambiguousFields ?? []
        matchedExt.ambiguousFields.push({ name: el.name, target: `[${targets.join(', ')}]` })
      } else {
        globalFields.push({
          field,
          scope: 'list',
          targets,
        })
      }
    } else {
      if (conceptExtensions.length > 0) {
        const firstExt = conceptExtensions[0]
        firstExt.ambiguousFields = firstExt.ambiguousFields ?? []
        firstExt.ambiguousFields.push({ name: el.name, target: '*' })
      } else {
        globalFields.push({
          field,
          scope: '*',
          targets,
        })
      }
    }
  }

  for (const concept of concepts) {
    const fields = fieldsByConcept.get(concept.name)
    if (fields && fields.length > 0) concept.fields = fields
    // The lifecycle of a concept, lifted onto its storage so a resolver that already returns
    // storage declarations also returns the field that carries it and its terminal
    // vocabulary. The field is resolved from the declarations, never from the name `status`:
    // a Procedure Run declares it as `state`.
    if (concept.storage) {
      const lifecycle = lifecycleFieldOf(fields)
      concept.storage.lifecycleField = lifecycle?.name
      concept.storage.lifecycleTransitions = lifecycle?.transitions
    }
  }

  const matrices: MatrixDecl[] = (parsed.elements.get(MATRIX_DEFINITION) ?? []).map((el) => {
    const decl: MatrixDecl = {
      name: el.name,
      source: asString(el.fields['source']) ?? '',
      target: asString(el.fields['target']) ?? '',
      params: asString(el.fields['params']) ?? '',
    }
    const values = asStringArray(el.fields['values'])
    if (values) decl.values = values
    const widget = asString(el.fields['widget'])
    if (widget) decl.widgetType = widget as MatrixDecl['widgetType']
    const widgetConfig = asObject(el.fields['widget_config'])
    if (widgetConfig) decl.widgetConfig = widgetConfig
    const description = asString(el.fields['description'])
    if (description) decl.description = description
    return decl
  })

  let taxonomy: TaxonomyEdge[] = []
  const hasParentField = concepts.some((c) => c.parent !== undefined)
  if (hasParentField) {
    for (const concept of concepts) {
      taxonomy.push({
        parent: concept.parent ?? '',
        child: concept.name,
      })
    }
  } else {
    taxonomy = parsed.taxonomy
  }

  const result: BlueprintSchema = {
    concepts,
    matrices,
    taxonomy,
  }
  if (globalFields.length > 0) {
    result.globalFields = globalFields
  }
  if (conceptExtensions.length > 0) {
    result.conceptExtensions = conceptExtensions
  }

  return result
}

/**
 * Extracts a template schema from raw document content.
 * Templates instantiate the root primitives in their body; there is no
 * legacy frontmatter fallback.
 */
export function extractBlueprintSchemaFromContent(content: string): BlueprintSchema {
  return extractBlueprintSchema(parseKnowledge(content))
}
