import { slugify } from '../parser/slug.js'
import type { ChangeItem } from './types.js'
import type { ParsedKnowledge } from '../types/index.js'
import { escapeRegex, extractModelSlug } from './utils.js'
import { SLUG_RE } from '../address/grammar.js'
import { slugifyHeading } from '../sourceRef.js'

export const INVALID_ELEMENT_SLUG = 'INVALID_ELEMENT_SLUG'

export interface ElementSlugProblem {
  code: typeof INVALID_ELEMENT_SLUG
  message: string
}

/**
 * An explicit element `slug` the address grammar cannot carry (`pipelinepartners.co`).
 * Such a slug applies but is then not addressable, so it is refused before any write.
 * The slug is compared lowercased and trimmed, the form batch slug resolution assigns.
 * `add_model` is skipped: it refuses any `slug` on its own (`addModelProblems`).
 */
export function elementSlugProblems(
  change: Pick<ChangeItem, 'id' | 'op' | 'slug'>,
): ElementSlugProblem[] {
  if (change.op === 'add_model' || typeof change.slug !== 'string') return []
  const slug = change.slug.trim().toLowerCase()
  if (slug === '' || SLUG_RE.test(slug)) return []
  const suggestion = slugifyHeading(change.slug)
  const hint = SLUG_RE.test(suggestion) ? ` Use "${suggestion}" instead.` : ''
  return [
    {
      code: INVALID_ELEMENT_SLUG,
      message:
        `change "${change.id}" slug "${change.slug}" is not an addressable slug ` +
        `(lowercase letters and digits joined by hyphens; no dots, spaces or other punctuation).${hint}`,
    },
  ]
}

export interface SlugResolutionResult {
  changes: ChangeItem[]
  assignedSlugs: Map<string, string> // proposed -> resolved
  conflictedChanges: Map<string, string> // change.id -> reason
  /** changes that fill an element that already carries their explicit slug (change.id -> slug). */
  mergedSlugs: Map<string, string>
}

/**
 * Element slugs already claimed in a model, each mapped to the concept that holds
 * it. The concept matters: a collision with the SAME concept addresses an existing
 * element (its slug is its identity), while a collision with another concept is a
 * genuine model-wide slug clash.
 */
function getClaimedSlugsForModel(
  modelSlug: string,
  loadedModels: Map<string, ParsedKnowledge>,
): Map<string, string> {
  const claimed = new Map<string, string>()
  const model =
    loadedModels.get(modelSlug) ||
    Array.from(loadedModels.values()).find(
      (m) => m.frontmatter.knowledge_slug?.toLowerCase() === modelSlug.toLowerCase(),
    )

  if (model?.elements) {
    for (const [concept, elements] of model.elements.entries()) {
      for (const el of elements) {
        const slug = el.slug?.toLowerCase() ?? (el.name ? slugify(el.name).toLowerCase() : '')
        if (slug) claimed.set(slug, concept.toLowerCase())
      }
    }
  }
  return claimed
}

function rewriteReferencesInString(
  text: string,
  candidate: string,
  resolved: string,
  modelSlug: string,
): string {
  if (!text) return text

  // 1. Wikilinks: [[candidate]] or [[candidate|alias]]
  const escapedCand = escapeRegex(candidate)
  const wikilinkRe = new RegExp(`\\[\\[${escapedCand}(\\|[^\\]]+)?\\]\\]`, 'g')
  let rewritten = text.replace(wikilinkRe, (_match, alias) => `[[${resolved}${alias || ''}]]`)

  // 2. Cross-model addresses: model@candidate
  if (modelSlug) {
    const crossModelRe = new RegExp(`\\b${escapeRegex(modelSlug)}@${escapedCand}\\b`, 'g')
    rewritten = rewritten.replace(crossModelRe, `${modelSlug}@${resolved}`)
  }

  // 3. Exact standalone reference match
  if (rewritten === candidate) {
    return resolved
  }

  return rewritten
}

/**
 * Resolves proposed slugs for add_element operations in strict document order.
 * - Detects collisions against live model slugs and earlier additions in this batch.
 * - Auto-suffixes colliding slugs with -1, -2, ..., -N.
 * - Flags non-Latin names producing empty slug without explicit slug:: as EMPTY_SLUG conflict.
 * - Rewrites subsequent change targets and [[wikilink]] / reference values within the batch.
 */
export function resolveBatchSlugs(
  changes: ChangeItem[],
  loadedModels: Map<string, ParsedKnowledge>,
): SlugResolutionResult {
  // Shallow copy changes so we don't unexpectedly mutate caller's raw array
  const updatedChanges: ChangeItem[] = changes.map((c) => ({ ...c }))
  const assignedSlugs = new Map<string, string>()
  const conflictedChanges = new Map<string, string>()
  const mergedSlugs = new Map<string, string>()

  const claimedByModel = new Map<string, Map<string, string>>()

  const getModelSet = (modelSlug: string): Map<string, string> => {
    let set = claimedByModel.get(modelSlug.toLowerCase())
    if (!set) {
      set = getClaimedSlugsForModel(modelSlug, loadedModels)
      claimedByModel.set(modelSlug.toLowerCase(), set)
    }
    return set
  }

  for (let i = 0; i < updatedChanges.length; i++) {
    const change = updatedChanges[i]
    if (change.op !== 'add_element') {
      continue
    }

    const modelSlug = extractModelSlug(change.target)
    const modelClaimed = getModelSet(modelSlug)

    const explicitSlug =
      typeof change.slug === 'string' && change.slug.trim() ? change.slug.trim() : undefined
    const rawCandidate = explicitSlug ?? (change.name ? slugify(change.name) : '')

    if (!rawCandidate || !rawCandidate.trim()) {
      const reason = 'EMPTY_SLUG: Element name produces an empty slug; explicit slug:: required'
      conflictedChanges.set(change.id, reason)
      change.status = 'conflict'
      change.resolution = reason
      continue
    }

    const candidate = rawCandidate.trim().toLowerCase()
    const changeConcept = change.concept?.trim().toLowerCase()
    // An EXPLICIT slug that already identifies an element of the same concept is an
    // address, not a new name: the change fills that element and the mutation merges
    // into it. Every other collision keeps the old rule (a `-N` suffix for another
    // concept) or reaches the mutation's own duplicate-name/slug guard, so a real
    // duplicate is refused instead of silently renamed.
    const collidesWithSameConcept =
      changeConcept !== undefined && modelClaimed.get(candidate) === changeConcept
    const mergesIntoElement = explicitSlug !== undefined && collidesWithSameConcept
    let resolved = candidate
    if (modelClaimed.has(resolved) && !collidesWithSameConcept) {
      let counter = 1
      while (modelClaimed.has(`${candidate}-${counter}`)) {
        counter++
      }
      resolved = `${candidate}-${counter}`
    }

    if (mergesIntoElement) mergedSlugs.set(change.id, resolved)
    modelClaimed.set(resolved, changeConcept ?? modelClaimed.get(resolved) ?? '')
    change.resolved_slug = resolved
    assignedSlugs.set(candidate, resolved)

    // Intra-batch target and value rewriting for subsequent changes
    if (resolved !== candidate) {
      for (let j = i + 1; j < updatedChanges.length; j++) {
        const next = updatedChanges[j]
        const nextModelSlug = extractModelSlug(next.target)

        // Only rewrite target if it matches the same model
        if (nextModelSlug.toLowerCase() === modelSlug.toLowerCase()) {
          const targetPrefixWithAmp = `${modelSlug}@${candidate}&`
          const targetExact = `${modelSlug}@${candidate}`

          if (next.target.startsWith(targetPrefixWithAmp)) {
            next.target =
              `${modelSlug}@${resolved}&` + next.target.slice(targetPrefixWithAmp.length)
          } else if (next.target === targetExact) {
            next.target = `${modelSlug}@${resolved}`
          } else if (next.target.startsWith(`${candidate}&`)) {
            next.target = `${resolved}&` + next.target.slice(`${candidate}&`.length)
          } else if (next.target === candidate) {
            next.target = resolved
          }
        }

        // Rewrite values in `to`
        if (typeof next.to === 'string') {
          next.to = rewriteReferencesInString(next.to, candidate, resolved, modelSlug)
        }

        // Rewrite values in `fields`
        if (next.fields && typeof next.fields === 'object') {
          const updatedFields: Record<string, string> = {}
          for (const [k, v] of Object.entries(next.fields)) {
            if (typeof v === 'string') {
              updatedFields[k] = rewriteReferencesInString(v, candidate, resolved, modelSlug)
            } else {
              updatedFields[k] = v
            }
          }
          next.fields = updatedFields
        }
      }
    }
  }

  return {
    changes: updatedChanges,
    assignedSlugs,
    conflictedChanges,
    mergedSlugs,
  }
}
