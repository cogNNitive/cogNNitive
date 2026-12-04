import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { join } from 'node:path'
import { rm, mkdir, writeFile } from 'node:fs/promises'
import { validateKnowledge, analyzeConceptDrift } from '../src/tools/validate.js'
import { parseKnowledge } from '@cognnitive/nn-core'

const rootDir = join(import.meta.dirname!, '..', 'temp-test-drift-and-gate')

// A tiny Level-2 bluepriNNt installed flat in the test workspace, so every model
// below resolves its parent by bare name (Tier 1) with no network and no
// machine-wide install. Its iNNfo ancestor comes from the canonical registry.
// The models repeat the bare name as `url`: the format gate rejects a parent_spec
// without one, and a bare name stays on the local tier.
const FIXTURE_BLUEPRINT = 'drift_fixture'
const FIXTURE_SPEC = `---
spec_version: "V_0-1-0"
level: 2
parent_spec:
  name: "iNNfo_V_0-6-0"
blueprint_version: "V_0-1-0"
title: "Drift Fixture"
---

# NN index

* [[Stakeholders]]
* [[Offerings]]

# NN Concept Definition

## NN Concept Definition: Stakeholders
icon:: users
type:: list

## NN Concept Definition: Offerings
icon:: package
type:: list

# NN Field Definition

## NN Field Definition: relationship_model
concept:: Stakeholders
type:: string

## NN Field Definition: importance
concept:: Stakeholders
type:: string

# NN Matrix Definition

## NN Matrix Definition: stakeholders-offerings matrix
source:: Stakeholders
target:: Offerings
values:: [X]
`

describe('Phase 2 Hard-Gate & Concept Drift Diagnostics (innfo-validation-resilience)', () => {
  let oldCache: string | undefined
  beforeEach(async () => {
    vi.restoreAllMocks()
    oldCache = process.env.INNFO_CACHE_DIR
    process.env.INNFO_CACHE_DIR = join(rootDir, '.cache')
    await rm(rootDir, { recursive: true, force: true })
    await mkdir(join(rootDir, 'models'), { recursive: true })
    await mkdir(join(rootDir, 'specs', 'bluepriNNts', FIXTURE_BLUEPRINT), { recursive: true })
    await writeFile(
      join(rootDir, 'specs', 'bluepriNNts', FIXTURE_BLUEPRINT, 'spec_NN.md'),
      FIXTURE_SPEC,
      'utf-8',
    )
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    if (oldCache !== undefined) {
      process.env.INNFO_CACHE_DIR = oldCache
    } else {
      delete process.env.INNFO_CACHE_DIR
    }
    await rm(rootDir, { recursive: true, force: true })
  })

  describe('Phase 2 Hard-Gate & Error Suppression', () => {
    it('emits PARENT_RESOLUTION_FAILED and suppresses downstream errors when parent_spec cannot be resolved', async () => {
      vi.spyOn(global, 'fetch').mockRejectedValue(new Error('offline network'))

      const unresolvableModel = `---
specification_version: "V_0-1-0"
level: 3
parent_spec:
  name: "unknown_custom_spec_xyz"
  url: "https://unknown.invalid/specs/nonexistent_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Unresolvable Parent Model"
---

# NN UnknownConcept

## NN UnknownConcept: BrokenElement
nonexistent_field:: value
dangling_ref:: [[DoesNotExist]]
`
      const modelPath = join(rootDir, 'models', 'Broken_V_0-1-0_NN.md')
      await writeFile(modelPath, unresolvableModel, 'utf-8')

      const result = await validateKnowledge(
        rootDir,
        'Broken_V_0-1-0_NN',
        undefined,
        undefined,
        false,
      )

      expect(result.valid).toBe(false)
      expect(result.errors.length).toBeGreaterThanOrEqual(1)
      const parentError = result.errors.find(
        (e) => e.code === 'PARENT_RESOLUTION_FAILED' || e.code === 'PARENT_SPEC_UNRESOLVABLE',
      )
      expect(parentError).toBeDefined()
      expect(parentError?.message).toContain('https://unknown.invalid/specs/nonexistent_spec_NN.md')
      expect(parentError?.message).toContain('searched')

      // Ensure downstream cascading errors (like field type errors, matrix errors) were suppressed
      const secondaryErrors = result.errors.filter(
        (e) => e.code !== 'PARENT_RESOLUTION_FAILED' && e.code !== 'PARENT_SPEC_UNRESOLVABLE',
      )
      expect(secondaryErrors).toHaveLength(0)
    })
  })

  describe('Phase 3 Concept Drift Diagnostics', () => {
    it('detects typos with Levenshtein distance and suggests the canonical concept name', async () => {
      const businessModelWithTypo = `---
spec_version: "V_0-2-0"
level: 3
parent_spec:
  name: "${FIXTURE_BLUEPRINT}"
  url: "${FIXTURE_BLUEPRINT}"
knowledge_version: "V_0-1-0"
title: "Typo Model"
---

# NN Stakeholder

## NN Stakeholder: Acme Corp
importance:: high
`
      const modelPath = join(rootDir, 'models', 'Typo_V_0-1-0_NN.md')
      await writeFile(modelPath, businessModelWithTypo, 'utf-8')

      const result = await validateKnowledge(
        rootDir,
        'Typo_V_0-1-0_NN',
        undefined,
        undefined,
        false,
      )

      const driftWarning = result.warnings.find(
        (w) =>
          w.code === 'CONCEPT_DRIFT_WARNING' ||
          w.message.toLowerCase().includes('did you mean "stakeholders"'),
      )
      expect(driftWarning).toBeDefined()
      expect(driftWarning?.message).toMatch(/stakeholders/i)
      expect(result.valid).toBe(true)
    })

    it('detects cross-template concepts and suggests composition via includes', async () => {
      const businessModelWithProcedures = `---
spec_version: "V_0-2-0"
level: 3
parent_spec:
  name: "${FIXTURE_BLUEPRINT}"
  url: "${FIXTURE_BLUEPRINT}"
knowledge_version: "V_0-1-0"
title: "Cross Template Model"
---

# NN Work

## NN Work: Customer Onboarding
output_status:: pending
`
      const modelPath = join(rootDir, 'models', 'Cross_V_0-1-0_NN.md')
      await writeFile(modelPath, businessModelWithProcedures, 'utf-8')

      const result = await validateKnowledge(
        rootDir,
        'Cross_V_0-1-0_NN',
        undefined,
        undefined,
        false,
      )

      const crossWarning = result.warnings.find(
        (w) =>
          w.code === 'CONCEPT_DRIFT_WARNING' &&
          (w.message.includes('procedures') || w.message.includes('Work')),
      )
      expect(crossWarning).toBeDefined()
      expect(crossWarning?.message).toMatch(/procedures/i)
      expect(crossWarning?.message).toMatch(/includes/i)
      expect(result.valid).toBe(true)
    })

    it('suggests creating a specialization for novel unknown concepts', async () => {
      const businessModelWithNovelConcept = `---
spec_version: "V_0-2-0"
level: 3
parent_spec:
  name: "${FIXTURE_BLUEPRINT}"
  url: "${FIXTURE_BLUEPRINT}"
knowledge_version: "V_0-1-0"
title: "Novel Concept Model"
---

# NN QuantumTeleportationMatrix

## NN QuantumTeleportationMatrix: Qubit1
`
      const modelPath = join(rootDir, 'models', 'Novel_V_0-1-0_NN.md')
      await writeFile(modelPath, businessModelWithNovelConcept, 'utf-8')

      const result = await validateKnowledge(
        rootDir,
        'Novel_V_0-1-0_NN',
        undefined,
        undefined,
        false,
      )

      const novelWarning = result.warnings.find(
        (w) =>
          w.code === 'CONCEPT_DRIFT_WARNING' && w.message.includes('QuantumTeleportationMatrix'),
      )
      expect(novelWarning).toBeDefined()
      expect(novelWarning?.message).toMatch(/specialization/i)
      expect(result.valid).toBe(true)
    })

    it('exempts a reserved structural heading that reaches the drift loop', () => {
      // The previous version went through validateKnowledge, which runs the drift pass only when a
      // template resolves. It never did here, so the exemption was never exercised and deleting it
      // left the suite green. This drives analyzeConceptDrift, where the exemption lives.
      const source = [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "drift_fixture"',
        '  url: "drift_fixture"',
        'knowledge_version: "V_0-1-0"',
        'title: "T"',
        '---',
        '',
        '# NN Stakeholders',
        '## NN Stakeholders: A',
        'relationship_model:: B2B',
        '# NN Markers',
        'Reserved section.',
      ].join(String.fromCharCode(10))
      const model = parseKnowledge(source)
      const concepts = [{ name: 'Stakeholders' }, { name: 'Offerings' }]

      // CONTROL: the same document with that heading renamed to an unknown concept must report,
      // so the assertion below cannot pass on a document that never reaches the loop.
      const unknown = parseKnowledge(source.replace('# NN Markers', '# NN Widgets'))
      expect(analyzeConceptDrift(unknown, concepts, 'm.md').length).toBeGreaterThan(0)

      expect(analyzeConceptDrift(model, concepts, 'm.md')).toHaveLength(0)
    })
  })

  describe('Removed External Watch Roots block', () => {
    it('is no longer exempt: a leftover block gets the generic concept-drift diagnostic', async () => {
      const leftover = `---
spec_version: "V_0-2-0"
level: 3
parent_spec:
  name: "${FIXTURE_BLUEPRINT}"
  url: "${FIXTURE_BLUEPRINT}"
knowledge_version: "V_0-1-0"
title: "Leftover Watch Roots Model"
---

# NN Stakeholders
## NN Stakeholders: Enterprise Customer
relationship_model:: B2B

# NN External Watch Roots
## NN External Watch Roots: docs
sources:: [sources/import/watch.md]
`
      const modelPath = join(rootDir, 'models', 'Leftover_V_0-1-0_NN.md')
      await writeFile(modelPath, leftover, 'utf-8')

      const result = await validateKnowledge(
        rootDir,
        'Leftover_V_0-1-0_NN',
        undefined,
        undefined,
        false,
      )

      const drift = result.warnings.filter((w) => w.code === 'CONCEPT_DRIFT_WARNING')
      expect(drift.some((w) => /external watch roots/i.test(w.message))).toBe(true)
    })
  })

  describe('UTF-8 BOM Ingestion Resilience', () => {
    it('transparently parses and validates a model payload with leading UTF-8 BOM', async () => {
      const bomContent = `\uFEFF---
spec_version: "V_0-2-0"
level: 3
parent_spec:
  name: "${FIXTURE_BLUEPRINT}"
  url: "${FIXTURE_BLUEPRINT}"
knowledge_version: "V_0-1-0"
title: "BOM Model"
---

# NN Stakeholders

## NN Stakeholders: Partner
relationship_model:: B2B
`
      const modelPath = join(rootDir, 'models', 'BOM_V_0-1-0_NN.md')
      await writeFile(modelPath, bomContent, 'utf-8')

      const result = await validateKnowledge(rootDir, 'BOM_V_0-1-0_NN', undefined, undefined, false)
      expect(result.valid).toBe(true)
      expect(result.errors).toHaveLength(0)
    })
  })
})
