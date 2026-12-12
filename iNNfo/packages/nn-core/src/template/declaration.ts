/**
 * The declaration a `Template` element carries (design D2, D4): the file it points at,
 * the Concept whose element is the render root, the fields this template needs and the
 * collections it reads.
 *
 * `match` is parsed as structured equality pairs, never interpolated into a query, so a
 * value containing `&` or `=` cannot widen or narrow a filter. Pure and browser-safe.
 */

import type { ElementNode } from '../types/index.js'

/** One `Collection` child of a `Template` element. */
export interface TemplateCollection {
  /** The child element's name; it is also the section name the template refers to. */
  name: string
  /** The Concept whose instances the collection reads. */
  concept: string
  /** Equality pairs: a member's field equals an instance field's value. */
  match: Array<{ member: string; instance: string }>
  /** Optional field of the collection's Concept the members are ordered by. */
  sort?: string
}

/** What one `Template` element declares. */
export interface TemplateDeclaration {
  /** Domain-relative path of the template file. */
  file: string
  /** The Concept whose element is the only root of the render context. */
  targetConcept: string
  /** Fields this template requires a value for. */
  required: string[]
  /** The declared template version (`V_x-y-z`). */
  templateVersion: string
  /** Collections declared as child elements, in declaration order. */
  collections: TemplateCollection[]
}

export type TemplateDiagnosticCode =
  | 'TEMPLATE_FILE_MISSING'
  | 'TEMPLATE_TARGET_CONCEPT_MISSING'
  | 'TEMPLATE_VERSION_MISSING'
  | 'TEMPLATE_COLLECTION_CONCEPT_MISSING'
  | 'TEMPLATE_COLLECTION_MATCH_INVALID'

/** A problem in a `Template` declaration. The render or the check refuses on `error`. */
export interface TemplateDiagnostic {
  code: TemplateDiagnosticCode
  severity: 'error' | 'warning'
  message: string
  /** The template element's name, so a report can name which template is wrong. */
  template: string
}

const VERSION_RE = /^V_\d+-\d+-\d+$/

function text(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (Array.isArray(value)) return value.map(String).join(' ')
  return String(value).trim()
}

/**
 * A list field, however the author wrote it: an inline `[a, b]` array, a comma- or
 * semicolon-separated line, or a single value.
 */
function listField(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter((v) => v !== '')
  }
  const raw = text(value)
  if (raw === '') return []
  const unwrapped = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1) : raw
  return unwrapped
    .split(/[,;]/)
    .map((v) => v.trim())
    .filter((v) => v !== '')
}

/**
 * The field's value as text, preserving punctuation. `&` and `=` are ordinary characters:
 * a pair is split on the first `=`, never re-encoded, so a value the instance holds is
 * compared as written.
 */
function rawValue(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (Array.isArray(value)) return value.map(String).join(',')
  return String(value)
}

/**
 * `a = x, b = y` → pairs. A pair with no `=` keeps its left side and no right side, which
 * the caller reports: an empty instance field would be a filter nobody can satisfy.
 */
export function parseMatchPairs(value: unknown): Array<{ member: string; instance: string }> {
  const raw = rawValue(value)
  if (raw.trim() === '') return []
  return raw
    .split(',')
    .map((pair) => pair.trim())
    .filter((pair) => pair !== '')
    .map((pair) => {
      const at = pair.indexOf('=')
      if (at === -1) return { member: pair.trim(), instance: '' }
      return { member: pair.slice(0, at).trim(), instance: pair.slice(at + 1).trim() }
    })
}

/** The `Collection` elements that are children of `parent`, in document order. */
export function templateCollectionsOf(
  allElements: ReadonlyArray<ElementNode>,
  parent: ElementNode,
): ElementNode[] {
  const owner = (parent.slug ?? parent.name).toLowerCase()
  return allElements.filter(
    (el) =>
      el.type.toLowerCase() === 'collection' &&
      el.parentElement !== undefined &&
      (el.parentElement.slug ?? el.parentElement.name).toLowerCase() === owner,
  )
}

/**
 * Parse one `Template` element and its `Collection` children. `allElements` is every
 * element of the model: the collections are children found by heading, not fields of the
 * template element. Returns the declaration, or every diagnostic that prevents one.
 */
export function parseTemplateDeclaration(
  element: ElementNode,
  allElements: ReadonlyArray<ElementNode> = [],
): TemplateDeclaration | TemplateDiagnostic[] {
  const findings = readDeclaration(element, allElements)
  return findings.problems.length > 0 ? findings.problems : findings.declaration!
}

/**
 * The error-only diagnostics of a declaration, for the validator: a declaration is either
 * complete or refused, so a warning never accompanies a usable one.
 */
export function templateDeclarationDiagnostics(
  element: ElementNode,
  allElements: ReadonlyArray<ElementNode> = [],
): TemplateDiagnostic[] {
  return readDeclaration(element, allElements).problems
}

function readDeclaration(
  element: ElementNode,
  allElements: ReadonlyArray<ElementNode>,
): { problems: TemplateDiagnostic[]; declaration?: TemplateDeclaration } {
  const problems: TemplateDiagnostic[] = []
  const template = element.name

  const file = text(element.fields['file'])
  if (file === '') {
    problems.push({
      code: 'TEMPLATE_FILE_MISSING',
      severity: 'error',
      message: `TEMPLATE_FILE_MISSING: ${template} - the template element declares no file; add file:: <domain-relative path>`,
      template,
    })
  }

  const targetConcept = text(element.fields['target_concept'])
  if (targetConcept === '') {
    problems.push({
      code: 'TEMPLATE_TARGET_CONCEPT_MISSING',
      severity: 'error',
      message: `TEMPLATE_TARGET_CONCEPT_MISSING: ${template} - the template element declares no target_concept; add target_concept:: <Concept>`,
      template,
    })
  }

  const templateVersion = text(element.fields['template_version'])
  if (templateVersion === '') {
    problems.push({
      code: 'TEMPLATE_VERSION_MISSING',
      severity: 'error',
      message: `TEMPLATE_VERSION_MISSING: ${template} - the template element declares no template_version; add template_version:: V_x-y-z`,
      template,
    })
  } else if (!VERSION_RE.test(templateVersion)) {
    problems.push({
      code: 'TEMPLATE_VERSION_MISSING',
      severity: 'error',
      message: `TEMPLATE_VERSION_MISSING: ${template} - template_version "${templateVersion}" is not V_x-y-z`,
      template,
    })
  }

  const collections: TemplateCollection[] = []
  for (const child of templateCollectionsOf(allElements, element)) {
    const concept = text(child.fields['concept'])
    const match = parseMatchPairs(child.fields['match'])
    if (concept === '' || match.length === 0 || match.some((pair) => pair.instance === '')) {
      const noConcept = concept === ''
      problems.push({
        code: noConcept
          ? 'TEMPLATE_COLLECTION_CONCEPT_MISSING'
          : 'TEMPLATE_COLLECTION_MATCH_INVALID',
        severity: 'error',
        message: noConcept
          ? `TEMPLATE_COLLECTION_CONCEPT_MISSING: ${template} - collection "${child.name}" declares no concept; add concept:: <Concept>`
          : `TEMPLATE_COLLECTION_MATCH_INVALID: ${template} - collection "${child.name}" needs match:: <member field> = <instance field> pairs`,
        template,
      })
      continue
    }
    const sort = text(child.fields['sort'])
    collections.push({
      name: child.name,
      concept,
      match,
      ...(sort !== '' ? { sort } : {}),
    })
  }

  if (problems.length > 0) return { problems }

  return {
    problems,
    declaration: {
      file,
      targetConcept,
      required: listField(element.fields['required']),
      templateVersion,
      collections,
    },
  }
}
