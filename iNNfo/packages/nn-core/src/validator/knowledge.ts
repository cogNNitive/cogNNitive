import {
  ParsedKnowledge,
  SpecDocument,
  ValidationCheck,
  ValidationError,
  ValidationResult,
  ValidationSummary,
} from '../types/index.js'
import { resolveBlueprintSchema } from '../schema/index.js'
import type { IncludeResolver } from '../schema/index.js'
import { Diagnostics } from '../diagnostics.js'
import { validateReferences, validateElementFieldReferences } from './references.js'
import type { SubmodelResolver } from './references.js'
import { validateTaxonomyHierarchy } from './hierarchy.js'
import {
  checkFrontmatterInvariants,
  checkBlueprintDocumentation,
  checkElementGroups,
  checkSchemaConformance,
  checkProvenanceBan,
  checkConceptFields,
  checkMatrixCells,
} from './knowledge-checks.js'
import { checkRemovedMarkerConstructs } from './removed-constructs.js'
import { checkTemplateDeclarations } from './template-declarations.js'

export interface ValidateKnowledgeOptions {
  resolveInclude?: IncludeResolver
  resolveSubmodel?: SubmodelResolver
  referringPath?: string
  /**
   * How to treat element properties no Field Definition declares. Defaults to
   * `'ignore'` (Concept Extension rule 7 / Q2: upstream validators ignore unknown
   * extension fields silently). Pass `'warning'` when checking whether a repin
   * would strand data (`nn-update`).
   */
  unknownProperty?: 'warning' | 'ignore'
}

/**
 * Map one warnings-bucket diagnostic to its report check. `info` severity is
 * preserved so informational notices stay distinguishable downstream; they
 * never affect validity because they live outside the errors bucket.
 */
export function reportCheckFromWarning(w: ValidationError): ValidationCheck {
  return {
    id: w.code || w.path || 'warning',
    label: w.path || 'Validation warning',
    description: w.message,
    category: 'convention',
    severity: w.severity === 'info' ? 'info' : 'warning',
    passed: false,
    message: w.message,
    code: w.code,
    promptHint: w.promptHint,
    meta: w.meta,
  }
}

function buildReportMetadata(res: { valid: boolean; errors: any[]; warnings: any[] }): {
  checks: ValidationCheck[]
  summary: ValidationSummary
} {
  const checks: ValidationCheck[] = [
    ...res.errors.map((e) => ({
      id: e.code || e.path || 'error',
      label: e.path || 'Validation error',
      description: e.message,
      category: 'convention' as const,
      severity: 'error' as const,
      passed: false,
      message: e.message,
      code: e.code,
      promptHint: e.promptHint,
      meta: e.meta,
    })),
    ...res.warnings.map(reportCheckFromWarning),
  ]
  return {
    checks,
    summary: {
      total: checks.length,
      passed: 0,
      errors: res.errors.length,
      warnings: res.warnings.length,
    },
  }
}

/**
 * Validates model contents against its template specification (level 2/3).
 *
 * Orchestrates the individual checks in `knowledge-checks.ts`, routing every
 * diagnostic through a single `Diagnostics` accumulator. `resolveInclude`
 * returns the raw content of a template named in the resolved template's
 * `includes` list (supplied by the host - nn-mcp / the editor - which owns
 * spec I/O); when omitted, `includes` composition is skipped.
 *
 * `_formatSpec` is retained for call-site compatibility and unused; the
 * `resolveIncludeOrOptions` position accepts either a bare `IncludeResolver`
 * (legacy) or a `ValidateKnowledgeOptions` object.
 */
export function validateKnowledge(
  model: ParsedKnowledge,
  template: SpecDocument | null,
  _formatSpec: SpecDocument | null,
  resolveIncludeOrOptions?: IncludeResolver | ValidateKnowledgeOptions,
  options?: ValidateKnowledgeOptions,
): ValidationResult {
  const opts: ValidateKnowledgeOptions =
    typeof resolveIncludeOrOptions === 'function'
      ? { resolveInclude: resolveIncludeOrOptions, ...options }
      : (resolveIncludeOrOptions ?? options ?? {})

  const d = new Diagnostics()

  checkFrontmatterInvariants(model, d)
  for (const diag of checkRemovedMarkerConstructs(model, opts.referringPath)) {
    d.add(diag)
  }

  if (!template) {
    d.error(
      'parent',
      '[PARENT_RESOLUTION_FAILED] Parent specification template could not be resolved or loaded',
    )
    const res = d.result()
    const { checks, summary } = buildReportMetadata(res)
    return { ...res, checks, summary }
  }

  // Level-2 templates declare their schema as `… Definition` body elements;
  // when the template declares `includes`, the effective schema is the
  // additive union of every composed template plus its own definitions.
  const composed = resolveBlueprintSchema(template.rawContent, opts.resolveInclude)
  for (const diag of composed.errors) {
    d.add({ ...diag, path: `parent.${diag.path}` })
  }
  const { concepts: templateConcepts, matrices: templateMatrices } = composed.schema

  checkBlueprintDocumentation(templateConcepts, template.rawContent || '', d, opts.resolveInclude)

  const knownConceptGroups = checkElementGroups(model, templateConcepts, d)
  checkSchemaConformance(knownConceptGroups, templateConcepts, d, {
    unknownProperty: opts.unknownProperty,
  })
  // The L1 the bluepriNNt pins decides whether the provenance ban applies: a
  // document pinned to an older L1 stays valid under that L1.
  const blueprintL1 = String(
    (template.frontmatter as { parent_spec?: { name?: string } } | undefined)?.parent_spec?.name ??
      '',
  )
  checkProvenanceBan(model, composed.schema, d, blueprintL1)
  checkConceptFields(model, templateConcepts, d)

  checkMatrixCells(model, templateMatrices, d)

  // A `Template` element declares a render root and collections; its declaration is read
  // here so a broken one is reported when the domaiNN is checked, before anything renders.
  checkTemplateDeclarations(model, templateConcepts, d)

  // R-IE-04: reference-typed element fields must resolve to element names
  // model-wide, respecting each field's `target_concepts` when declared.
  d.addAll(
    validateElementFieldReferences(model, templateConcepts, {
      resolveSubmodel: opts.resolveSubmodel,
      referringPath: opts.referringPath,
    }),
  )

  // R-IE-04: matrix cell row/col labels. WARNING only (never blocking) — real
  // published fixtures use numbered/abbreviated label variants; field-level
  // references above are the hard errors. See hierarchy.ts / references.ts.
  for (const diag of validateReferences(model)) d.addAsWarning(diag)
  for (const diag of validateTaxonomyHierarchy(model, templateConcepts, composed.schema.taxonomy)) {
    d.add(diag)
  }

  const res = d.result()
  const { checks, summary } = buildReportMetadata(res)
  return { ...res, checks, summary }
}
