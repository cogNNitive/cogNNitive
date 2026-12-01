import type { Concept, ElementNode, ParsedKnowledge } from '../types/index.js'
import { IMPLICIT_REF_FIELDS } from './elementIndex.js'
import { matchesTargetBlueprint } from './blueprintMatching.js'
import { isAddressError, parseAddress } from '../address/index.js'
import { parseMirrorAddress } from '../sync/address.js'

export interface ReferenceDiagnostic {
  path: string
  message: string
  severity: 'error' | 'warning'
  /** Stable machine-readable code (e.g. `KU_UNKNOWN_ROW`). Tests assert codes, not prose. */
  code?: string
  /** Inline fix hint naming the canonical form or repair step. Survives the
   *  `Diagnostics` accumulator and the model/document report mapping. */
  promptHint?: string
  /** Structured context for reporters (paths, template names, urls). */
  meta?: Record<string, unknown>
}

/**
 * Synchronous callback supplied by host environments (Node MCP or Browser Editor)
 * to resolve submodel files and inspect their template identities.
 */
export type SubmodelResolver = (
  refPath: string,
  referringPath?: string,
) => { exists: boolean; templateName?: string; templateUrl?: string } | null

export interface ElementResolutionResult {
  found: boolean
  ambiguous?: boolean
  matchedName?: string
  elements?: ElementNode[]
  matchedBy?: 'slug' | 'name'
}

export interface ElementIndexes {
  bySlug: Map<string, ElementNode[]>
  byName: Map<string, ElementNode[]>
}

export function buildElementIndexes(model: ParsedKnowledge): ElementIndexes {
  const bySlug = new Map<string, ElementNode[]>()
  const byName = new Map<string, ElementNode[]>()

  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (el.slug) {
        const lowerSlug = el.slug.toLowerCase()
        const sList = bySlug.get(lowerSlug) ?? []
        sList.push(el)
        bySlug.set(lowerSlug, sList)
      }
      const lowerName = el.name.toLowerCase()
      const nList = byName.get(lowerName) ?? []
      nList.push(el)
      byName.set(lowerName, nList)
    }
  }

  return { bySlug, byName }
}

export function resolveReferenceTarget(
  value: string,
  indexes: ElementIndexes,
  context?: { concept?: string },
): ElementResolutionResult {
  const trimmed = value.trim()
  const lower = trimmed.toLowerCase()

  // 1. Exact slug match
  const slugMatches = indexes.bySlug.get(lower)
  if (slugMatches && slugMatches.length > 0) {
    return {
      found: true,
      elements: slugMatches,
      matchedName: slugMatches[0].name,
      matchedBy: 'slug',
    }
  }

  // 2. Exact display name match (iNNfo grammar; ambiguity is an error, never an
  //    arbitrary pick). No separator-normalized, case-folded-beyond-lowercase, or
  //    fuzzy fallback is applied.
  const nameMatches = indexes.byName.get(lower)
  if (nameMatches && nameMatches.length > 0) {
    if (nameMatches.length > 1) {
      // 2a. Matrix axis context: a row/column header is ambiguous only when the
      //     containing matrix's declared source/target concept cannot narrow the
      //     name-match to a single element.
      const concept = context?.concept?.trim().toLowerCase()
      if (concept) {
        const narrowed = nameMatches.filter((e) => e.type.toLowerCase() === concept)
        if (narrowed.length === 1) {
          return {
            found: true,
            elements: narrowed,
            matchedName: narrowed[0].name,
            matchedBy: 'name',
          }
        }
      }
      return {
        found: true,
        ambiguous: true,
        elements: nameMatches,
        matchedBy: 'name',
      }
    }
    return {
      found: true,
      elements: nameMatches,
      matchedName: nameMatches[0].name,
      matchedBy: 'name',
    }
  }

  return { found: false }
}

/**
 * Validate that all references in matrix cells point to existing element names.
 * Returns diagnostics for dangling references (R-IE-04).
 */
export function validateReferences(model: ParsedKnowledge): ReferenceDiagnostic[] {
  const diagnostics: ReferenceDiagnostic[] = []
  const indexes = buildElementIndexes(model)

  for (const matrix of model.matrices) {
    const axes = [
      { field: 'row', label: 'row', matrixAxis: 'source', context: matrix.source },
      { field: 'col', label: 'column', matrixAxis: 'target', context: matrix.target },
    ] as const
    for (const cell of matrix.cells) {
      for (const axis of axes) {
        const value = cell[axis.field]
        if (!value) continue
        const contextConcept = axis.context.trim()
        const resolved = resolveReferenceTarget(
          value,
          indexes,
          contextConcept ? { concept: contextConcept } : undefined,
        )
        if (!resolved.found) {
          diagnostics.push({
            path: `matrices.${matrix.name}.${axis.field}`,
            message: `Dangling reference: matrix "${matrix.name}" ${axis.label} "${value}" does not match any element name`,
            severity: 'error',
          })
        } else if (resolved.ambiguous) {
          const tried = contextConcept
            ? ` The matrix ${axis.matrixAxis} concept "${contextConcept}" did not disambiguate.`
            : ''
          diagnostics.push({
            path: `matrices.${matrix.name}.${axis.field}`,
            message: `Ambiguous element reference "${value}" in matrix "${matrix.name}": matches multiple elements across concepts (${resolved.elements!.map((e) => `${e.type}/${e.name}`).join(', ')}). Use element slug or qualify reference.${tried}`,
            severity: 'warning',
            code: 'AMBIGUOUS_ELEMENT_NAME',
          })
        }
      }
    }
  }

  return diagnostics
}

/**
 * Strips the `[[...]]` wrapper from a value that is a `knowledge` path or an
 * implicit wikilink-style reference.
 *
 * A field declared `type:: reference` never calls this helper: its value reaches
 * `parseAddress` exactly as written, so the removed `[[Name]]` form is reported
 * as removed instead of being silently normalised to a name.
 */
function unwrapWikiWrapper(value: string): string {
  return value.startsWith('[[') && value.endsWith(']]') ? value.slice(2, -2).trim() : value
}

/**
 * Validate that element fields declared as `reference` in the template point
 * to existing element names (model-wide, case-insensitive). When the field
 * declares `target_concepts`, the resolved element's owning concept(s) must
 * be among them (R-IE-04).
 */
export function validateElementFieldReferences(
  model: ParsedKnowledge,
  templateConcepts: Concept[],
  options?: {
    resolveSubmodel?: SubmodelResolver
    referringPath?: string
  },
): ReferenceDiagnostic[] {
  const diagnostics: ReferenceDiagnostic[] = []
  const indexes = buildElementIndexes(model)

  for (const [conceptName, elements] of model.elements.entries()) {
    const conceptDef = templateConcepts.find(
      (c) => c.name.toLowerCase() === conceptName.toLowerCase(),
    )
    const fieldDefs = conceptDef?.fields ?? []

    for (const el of elements) {
      for (const fieldName of Object.keys(el.fields)) {
        const fieldDef = fieldDefs.find((f) => f.name.toLowerCase() === fieldName.toLowerCase())

        // Change D: an `address` field value MUST be one `<target>@<unit>` address.
        // A value that is not an address at all is an error; the change `target` (its
        // core user) is additionally resolved against the workspace at apply time.
        if (fieldDef?.type === 'address') {
          const rawAddress = el.fields[fieldName]
          if (rawAddress !== undefined && rawAddress !== null && rawAddress !== '') {
            const address = String(rawAddress).trim()
            // A bare target (a whole-document address, e.g. an `add_model` target) is
            // valid; only an empty target or a dangling `@` (missing target/unit) is
            // malformed. A unit MAY contain spaces (e.g. a matrix name).
            if (address === '' || address.startsWith('@') || address.endsWith('@')) {
              diagnostics.push({
                path: `elements.${conceptName}.${el.name}.fields.${fieldName}`,
                message: `Invalid address: field "${fieldName}" value "${address}" is not a <target>@<unit> address`,
                severity: 'error',
                code: 'ADDRESS_MALFORMED',
                promptHint: 'Use "<target>@<unit>" (for example model@element&field).',
                meta: { field: fieldName },
              })
            }
          }
          continue
        }

        const isRef =
          (fieldDef && (fieldDef.type === 'reference' || fieldDef.type === 'knowledge')) ||
          IMPLICIT_REF_FIELDS.has(fieldName.toLowerCase())
        if (!isRef) continue

        const raw = el.fields[fieldName]
        if (raw === undefined || raw === null || raw === '') continue

        const refs = Array.isArray(raw) ? raw.map(String) : [String(raw)]
        for (const ref of refs) {
          const rawValue = ref.trim()
          if (!rawValue) continue

          if (fieldDef?.type === 'knowledge') {
            // A `knowledge` field holds a path, and its documented wrapper form
            // `[[<path>]]` is accepted here and only here.
            const cleanPath = unwrapWikiWrapper(rawValue).trim()
            if (options?.resolveSubmodel) {
              const res = options.resolveSubmodel(cleanPath, options.referringPath)
              if (res) {
                if (!res.exists) {
                  diagnostics.push({
                    path: `elements.${conceptName}.${el.name}.fields.${fieldDef?.name ?? fieldName}`,
                    message: `Dangling submodel reference: field "${fieldDef?.name ?? fieldName}" references file "${cleanPath}" which does not exist`,
                    severity: 'warning',
                    code: 'SUBMODEL_NOT_FOUND',
                    promptHint: `Create the file "${cleanPath}" or fix the path in field "${fieldDef?.name ?? fieldName}".`,
                    meta: { refPath: cleanPath, field: fieldDef?.name ?? fieldName },
                  })
                } else if (fieldDef.target_blueprint) {
                  const matches = matchesTargetBlueprint(fieldDef.target_blueprint, {
                    name: res.templateName,
                    url: res.templateUrl,
                  })

                  if (!matches) {
                    const actualLabel = res.templateName || res.templateUrl || 'unknown'
                    diagnostics.push({
                      path: `elements.${conceptName}.${el.name}.fields.${fieldDef?.name ?? fieldName}`,
                      message: `Submodel template mismatch: field "${fieldDef?.name ?? fieldName}" expects template "${fieldDef.target_blueprint}", but referenced file "${cleanPath}" uses template "${actualLabel}"`,
                      severity: 'warning',
                      code: 'SUBMODEL_TEMPLATE_MISMATCH',
                      promptHint: `Field "${fieldDef?.name ?? fieldName}" expects template "${fieldDef.target_blueprint}" but "${cleanPath}" uses "${actualLabel}": update target_blueprint or fix parent_spec in the referenced file.`,
                      meta: {
                        expectedBlueprint: fieldDef.target_blueprint,
                        actualBlueprint: actualLabel,
                        refPath: cleanPath,
                      },
                    })
                  }
                }
              }
            }
            continue
          }

          // Implicit reference fields (`location`, `room`, ...) are not typed by the
          // template: they keep the by-name resolution of a wikilink target.
          if (!fieldDef || fieldDef.type !== 'reference') {
            const value = unwrapWikiWrapper(rawValue)
            const implicitPath = `elements.${conceptName}.${el.name}.fields.${fieldName}`
            const resolvedByName = resolveReferenceTarget(value, indexes)
            if (!resolvedByName.found) {
              diagnostics.push({
                path: implicitPath,
                message: `Dangling reference: field "${fieldName}" value "${rawValue}" does not match any element name`,
                severity: 'error',
              })
            } else if (resolvedByName.ambiguous) {
              diagnostics.push({
                path: implicitPath,
                message: `Ambiguous element reference "${rawValue}": matches multiple elements across concepts (${resolvedByName.elements!.map((e) => `${e.type}/${e.name}`).join(', ')}). Use element slug or qualify reference.`,
                severity: 'error',
                code: 'AMBIGUOUS_ELEMENT_NAME',
              })
            }
            continue
          }

          // A typed value is address-only: no name fallback and no wikilink form.
          // Titles are display data; `[[Name]]` and `[[Title :: Name]]` are removed.
          const parsed = parseAddress(rawValue)
          const fieldPath = `elements.${conceptName}.${el.name}.fields.${fieldDef?.name ?? fieldName}`
          if (isAddressError(parsed)) {
            diagnostics.push({
              path: fieldPath,
              message: `${parsed.code}: field "${fieldDef?.name ?? fieldName}" value "${rawValue}" - ${parsed.message}`,
              severity: 'error',
              code: parsed.code,
              promptHint:
                'Write the target as an address: `@<slug>` inside this model, `<hierarchical-id>@<slug>` for another.',
              meta: { field: fieldDef?.name ?? fieldName },
            })
            continue
          }
          // A mirror address is resolved by the workspace pass, which sees the mirror folders.
          if (
            parsed.kind === 'source' &&
            fieldDef?.type === 'reference' &&
            parseMirrorAddress(rawValue)
          )
            continue
          if (parsed.kind === 'blueprint' || parsed.kind === 'source') {
            diagnostics.push({
              path: fieldPath,
              message: `ADDRESS_MALFORMED: field "${fieldDef?.name ?? fieldName}" value "${rawValue}" - not a model address; use \`@<slug>\` or \`<hierarchical-id>@<slug>\``,
              severity: 'error',
              code: 'ADDRESS_MALFORMED',
              meta: { field: fieldDef?.name ?? fieldName },
            })
            continue
          }
          // An address naming another model is resolved workspace-wide
          // (validator/workspaceReferences.ts, the only pass that sees sibling models).
          if (parsed.kind === 'model' || parsed.model !== null) continue

          const slug = 'slug' in parsed.unit ? parsed.unit.slug : ''
          const matches = slug ? (indexes.bySlug.get(slug.toLowerCase()) ?? []) : []
          if (matches.length === 0) {
            diagnostics.push({
              path: fieldPath,
              message: `REF_ELEMENT_NOT_FOUND: field "${fieldDef?.name ?? fieldName}" value "${rawValue}" - this model has no element with that slug; use one of its slugs`,
              severity: 'error',
              code: 'REF_ELEMENT_NOT_FOUND',
            })
            continue
          }
          const resolved = { found: true as const, elements: matches, matchedName: matches[0].name }

          if (fieldDef?.target_concepts && fieldDef.target_concepts.length > 0) {
            const owningConcepts = new Set(resolved.elements!.map((e) => e.type.toLowerCase()))
            const allowed = fieldDef.target_concepts.map((c) => c.toLowerCase())
            const allowedMatch = [...owningConcepts].some((c) => allowed.includes(c))
            if (!allowedMatch) {
              diagnostics.push({
                path: `elements.${conceptName}.${el.name}.fields.${fieldDef.name}`,
                message: `Reference "${rawValue}" in field "${fieldDef.name}" resolves to element "${resolved.matchedName}" but that element belongs to concept(s) "${[...resolved.elements!.map((e) => e.type)].join(', ')}" which is not in target_concepts of the field`,
                severity: 'error',
              })
            }
          }
        }
      }
    }
  }

  return diagnostics
}
