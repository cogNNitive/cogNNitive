/**
 * Sample coverage: the part of "a package ships samples that exercise the schema" that a
 * machine can judge.
 *
 * The engine knows concepts, fields and `select` options, so it can require them. It does not
 * know conditional fields: `validation.conditional_fields` is a package-local convention, not
 * schema, so a package opts in by declaring them and only then are they required. Anything
 * beyond that is the author's judgement, and pretending otherwise would fail packages for a
 * rule they never agreed to.
 *
 * Pure functions over already-extracted shapes: the caller parses the specification and the
 * sample documents, which keeps this testable without a filesystem or a parser.
 */

export interface SampleConcept {
  /** Concept name as declared in the specification. */
  name: string
  /** `select` fields declared on this concept, each with its declared options. */
  selects?: Record<string, readonly string[]>
  /** Fields the package declares as conditional; empty or absent means the package opted out. */
  requiredFields?: readonly string[]
}

export interface SampleSchema {
  concepts: readonly SampleConcept[]
}

export interface SampleElement {
  concept: string
  /** Field values of one sample element; a multi-value `select` carries an array. */
  fields: Record<string, string | readonly string[]>
}

export type CoverageProblem =
  | { kind: 'missing-concept'; concept: string }
  | { kind: 'unknown-concept'; concept: string }
  | { kind: 'missing-option'; concept: string; field: string; option: string }
  | { kind: 'missing-required-field'; concept: string; field: string }

export type CoverageResult = { ok: true } | { ok: false; problems: CoverageProblem[] }

const valuesOf = (value: string | readonly string[] | undefined): string[] => {
  if (value === undefined) return []
  return Array.isArray(value) ? [...value] : [value as string]
}

/**
 * Checks that the samples cover the schema.
 *
 * One element per concept, every declared `select` option present, and every field the package
 * declared conditional present somewhere — each reported by name so the author can fix it
 * without guessing which rule was broken.
 */
export function validateSampleCoverage(
  schema: SampleSchema,
  samples: readonly SampleElement[],
): CoverageResult {
  const problems: CoverageProblem[] = []
  const declared = new Map(schema.concepts.map((c) => [c.name, c]))

  const byConcept = new Map<string, SampleElement[]>()
  for (const element of samples) {
    if (!declared.has(element.concept)) {
      problems.push({ kind: 'unknown-concept', concept: element.concept })
      continue
    }
    const list = byConcept.get(element.concept) ?? []
    list.push(element)
    byConcept.set(element.concept, list)
  }

  for (const concept of schema.concepts) {
    const elements = byConcept.get(concept.name) ?? []
    if (elements.length === 0) {
      problems.push({ kind: 'missing-concept', concept: concept.name })
      continue
    }
    for (const [field, options] of Object.entries(concept.selects ?? {})) {
      const seen = new Set(elements.flatMap((e) => valuesOf(e.fields[field])))
      for (const option of options) {
        if (!seen.has(option)) {
          problems.push({ kind: 'missing-option', concept: concept.name, field, option })
        }
      }
    }
    for (const field of concept.requiredFields ?? []) {
      const exercised = elements.some((e) => valuesOf(e.fields[field]).some((v) => v.trim() !== ''))
      if (!exercised) {
        problems.push({ kind: 'missing-required-field', concept: concept.name, field })
      }
    }
  }

  return problems.length > 0 ? { ok: false, problems } : { ok: true }
}
