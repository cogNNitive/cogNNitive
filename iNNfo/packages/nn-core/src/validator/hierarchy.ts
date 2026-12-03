import type { Concept, ParsedKnowledge, TaxonomyEdge } from '../types/index.js'
import type { ReferenceDiagnostic } from './references.js'
import { conceptsByElementName, IMPLICIT_REF_FIELDS } from './elementIndex.js'

/**
 * Cross-checks the `# NN index` taxonomy (concept-to-concept nesting) against
 * `reference`-typed element fields (often `parent_component`). When the
 * taxonomy declares concept A as a child of concept B, an element of A whose
 * reference field resolves to an element of some concept C that is neither B
 * nor an ancestor of B is flagged — the element-level relationship
 * contradicts the declared concept-level hierarchy.
 *
 * WARNING only, never ERROR: only fires when BOTH a taxonomy edge exists
 * between the two concepts AND the reference resolves to a real (non-
 * dangling) element, to keep false positives at zero (dangling references
 * are already reported elsewhere).
 */
export function validateTaxonomyHierarchy(
  model: ParsedKnowledge,
  templateConcepts: Concept[],
  templateTaxonomy?: TaxonomyEdge[],
): ReferenceDiagnostic[] {
  const diagnostics: ReferenceDiagnostic[] = []
  const effectiveTaxonomy =
    templateTaxonomy && templateTaxonomy.length > 0 ? templateTaxonomy : model.taxonomy

  // 1. Validate nested element parentage against blueprint taxonomy
  const directEdges = new Set(
    effectiveTaxonomy.map((e) => `${e.parent.toLowerCase()}->${e.child.toLowerCase()}`),
  )

  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (el.parentElement) {
        const edgeKey = `${el.parentElement.concept.toLowerCase()}->${el.type.toLowerCase()}`
        if (!directEdges.has(edgeKey)) {
          diagnostics.push({
            code: 'INVALID_NESTED_CONCEPT',
            severity: 'error',
            path: `elements.${el.type}.${el.name}`,
            message: `Element "${el.name}" of concept "${el.type}" cannot be nested under "${el.parentElement.name}" of concept "${el.parentElement.concept}" per blueprint taxonomy.`,
          })
        }
      }

      // 2. Enforce depth-2 section conformance (## NN matches # NN <SectionConcept>)
      if ((el.headingDepth === 2 || el.headingDepth === undefined) && el.sectionConcept) {
        if (el.type.toLowerCase() !== el.sectionConcept.toLowerCase()) {
          diagnostics.push({
            code: 'SECTION_CONCEPT_MISMATCH',
            severity: 'error',
            path: `elements.${el.type}.${el.name}`,
            message: `Element "${el.name}" of concept "${el.type}" cannot be declared as a top-level heading in section "# NN ${el.sectionConcept}" (expected concept "${el.sectionConcept}").`,
          })
        }
      }
    }
  }

  // child concept (lowercased) -> parent concept name, from index nesting.
  const parentOfConcept = new Map<string, string>()
  for (const edge of effectiveTaxonomy) {
    if (edge.parent) parentOfConcept.set(edge.child.toLowerCase(), edge.parent)
  }

  // UP-06: a child-only concept loose at the TOP LEVEL of a model that holds several
  // elements it could belong to is an orphan: a `Layer` beside the Preset it belongs to is never
  // inherited by it, and the compile reports it far from its cause. A model holding only
  // a subtree (no parent element present) is a partial document, not an orphan; a concept
  // that is also a root of the index carries top-level rows of its own.
  const rootConcepts = new Set(
    effectiveTaxonomy.filter((edge) => !edge.parent).map((edge) => edge.child.toLowerCase()),
  )
  for (const [conceptName, elements] of model.elements.entries()) {
    const conceptLower = conceptName.toLowerCase()
    if (!parentOfConcept.has(conceptLower) || rootConcepts.has(conceptLower)) continue
    const parentNames = effectiveTaxonomy
      .filter((edge) => edge.parent && edge.child.toLowerCase() === conceptLower)
      .map((edge) => edge.parent)
    const heldParents = parentNames.filter((p) => (model.elements.get(p)?.length ?? 0) > 0)
    // One candidate parent element (a run's single Procedure Execution beside its flat
    // Step Runs) is an unambiguous, established layout. Two or more (a Layer beside two
    // Presets, or a Preset and a Scene) leave the child with no knowable parent.
    const candidates = heldParents.reduce((n, p) => n + (model.elements.get(p)?.length ?? 0), 0)
    if (candidates < 2) continue
    // A top-level child may also attach through a field that names its parent
    // (`parent_component:: [[CloudApp]]`): that is a declared link, not an orphan.
    const parentIds = new Set<string>()
    for (const p of heldParents) {
      for (const node of model.elements.get(p) ?? []) {
        parentIds.add(node.name.toLowerCase())
        if (node.slug) parentIds.add(node.slug.toLowerCase())
      }
    }
    const linksParent = (value: unknown): boolean => {
      if (Array.isArray(value)) return value.some(linksParent)
      if (typeof value !== 'string') return false
      const bare = value
        .trim()
        .replace(/^\[\[(.*)\]\]$/, '$1')
        .trim()
        .toLowerCase()
      return parentIds.has(bare)
    }
    for (const el of elements) {
      if (el.parentSlug || el.parentElement) continue
      // An explicit parent link, even a wrong one, is the cross-check below's to judge (a
      // warning), never an orphan.
      if (Object.keys(el.fields).some((k) => IMPLICIT_REF_FIELDS.has(k.toLowerCase()))) continue
      if (Object.values(el.fields).some(linksParent)) continue
      diagnostics.push({
        code: 'ORPHAN_CHILD_CONCEPT',
        severity: 'error',
        path: `elements.${el.type}.${el.name}`,
        message: `Element "${el.name}" of concept "${el.type}" is declared at top level, but ${el.type} is a child concept of ${parentNames.join(' or ')} per the blueprint taxonomy and this model holds ${candidates} elements it could belong to; nest it with add_element parent (written ### NN ${el.type}: inside its parent) or it is never inherited.`,
      })
    }
  }

  if (parentOfConcept.size === 0) return diagnostics

  function isConceptAncestor(ancestorLower: string, conceptLower: string): boolean {
    let current = conceptLower
    const seen = new Set<string>()
    while (!seen.has(current)) {
      seen.add(current)
      const parent = parentOfConcept.get(current)
      if (!parent) return false
      const parentLower = parent.toLowerCase()
      if (parentLower === ancestorLower) return true
      current = parentLower
    }
    return false
  }

  const conceptsByElement = conceptsByElementName(model)

  for (const [conceptName, elements] of model.elements.entries()) {
    const taxonomyParent = parentOfConcept.get(conceptName.toLowerCase())
    if (!taxonomyParent) continue

    const conceptDef = templateConcepts.find(
      (c) => c.name.toLowerCase() === conceptName.toLowerCase(),
    )
    const fieldDefs = conceptDef?.fields ?? []

    for (const el of elements) {
      for (const fieldName of Object.keys(el.fields)) {
        const fieldDef = fieldDefs.find((f) => f.name.toLowerCase() === fieldName.toLowerCase())
        const isRef =
          (fieldDef && fieldDef.type === 'reference') ||
          IMPLICIT_REF_FIELDS.has(fieldName.toLowerCase())
        if (!isRef) continue

        const raw = el.fields[fieldName]
        if (raw === undefined || raw === null || raw === '') continue
        const refs = Array.isArray(raw) ? raw.map(String) : [String(raw)]

        for (const ref of refs) {
          let value = ref.trim()
          if (!value) continue
          if (value.startsWith('[[') && value.endsWith(']]')) {
            value = value.slice(2, -2).trim()
          }
          // Skip cross-model references — outside the current model's taxonomy.
          if (value.startsWith('[') && value.includes(']')) continue
          if (value.includes('::')) continue

          const owningConcepts = conceptsByElement.get(value.toLowerCase())
          if (!owningConcepts || owningConcepts.size === 0) continue // dangling — reported elsewhere

          const consistent = [...owningConcepts].some((oc) => {
            const ocLower = oc.toLowerCase()
            return (
              ocLower === taxonomyParent.toLowerCase() ||
              isConceptAncestor(ocLower, taxonomyParent.toLowerCase())
            )
          })

          if (!consistent) {
            diagnostics.push({
              path: `elements.${conceptName}.${el.name}.fields.${fieldDef?.name ?? fieldName}`,
              message: `Hierarchy inconsistency: element "${el.name}" of concept "${conceptName}" (a child of "${taxonomyParent}" per the index taxonomy) references element "${value}" via field "${fieldDef?.name ?? fieldName}", but "${value}" belongs to concept(s) "${[...owningConcepts].join(', ')}" — neither "${taxonomyParent}" nor an ancestor of it.`,
              severity: 'warning',
            })
          }
        }
      }
    }
  }

  return diagnostics
}
