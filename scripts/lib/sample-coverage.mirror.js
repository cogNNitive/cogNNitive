'use strict'

/**
 * Standalone zero-dependency mirror of the engine's sample-coverage rule.
 *
 * `validateSampleCoverage` in `iNNfo/packages/nn-core/src/validator/sampleCoverage.ts` is the
 * authority, and the repository build path requires the engine itself (`blueprint-package.js`).
 * This mirror keeps a self-contained copy available for any standalone bundle that cannot import
 * `@cognnitive/nn-core`.
 *
 * `scripts/lib/blueprint-package.parity.test.js` feeds the same fixtures to this copy and to
 * the engine and fails on any divergence, keeping the mirror pinned to the authority.
 */
const validateSampleCoverage = (schema, samples) => {
  const valuesOf = (value) =>
    value === undefined ? [] : Array.isArray(value) ? [...value] : [value]

  const problems = []
  const declared = new Map(schema.concepts.map((concept) => [concept.name, concept]))

  const byConcept = new Map()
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
      const seen = new Set(elements.flatMap((element) => valuesOf(element.fields[field])))
      for (const option of options) {
        if (!seen.has(option)) {
          problems.push({ kind: 'missing-option', concept: concept.name, field, option })
        }
      }
    }
    for (const field of concept.requiredFields ?? []) {
      const exercised = elements.some((element) =>
        valuesOf(element.fields[field]).some((value) => String(value).trim() !== ''),
      )
      if (!exercised) {
        problems.push({ kind: 'missing-required-field', concept: concept.name, field })
      }
    }
  }

  return problems.length > 0 ? { ok: false, problems } : { ok: true }
}

module.exports = { validateSampleCoverage }
