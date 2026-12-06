import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { rm, mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { validateKnowledge, collectWorkspaceDiagnostics } from '../src/tools/validate.js'
import { carryMetaSpecs, installCoreBlueprints } from './helpers/core-blueprints.js'

let rootDir = ''

const INDEX = `---
spec_version: "V_0-3-0"
level: 3
blueprint_version: "V_0-1-0"
title: "Workspace Index"
---

# NN index

* [Plan](./kNNowledge/Plan_V_1-0-0_NN.md)
`

// Fixtures target `blank`, a core bluepriNNt. The domaiNN carries it (and the meta-spec chain
// it pins) under its own `specs/`, because a domaiNN resolves nothing outside itself.
const MODEL = `---
level: 3
blueprint_version: "V_0-4-2"
parent_spec:
  name: blank
  url: "blank"
knowledge_version: "V_0-1-0"
title: "Plan"
---

# NN index

* [[Stakeholders]]

# NN Stakeholders

## NN Stakeholders: Enterprise Clients
sources:: [sources/import/present.md#overview, sources/import/missing.md#intro]
relationship_model:: B2B
`

const PRESENT_SOURCE = `---
source_file: "sources/import/present.md"
sha256: "0"
---

# Overview

Some normalised text.
`

describe('validate_model workspace mode — sources:: Citations', () => {
  const origCache = process.env.INNFO_CACHE_DIR
  const origGlobal = process.env.INNFO_GLOBAL_DIR
  const origSkills = process.env.INNFO_SKILLS_DIR

  beforeEach(async () => {
    rootDir = await mkdtemp(join(tmpdir(), 'nn-workspace-sources-'))
    process.env.INNFO_CACHE_DIR = join(rootDir, '.isolated-cache')
    process.env.INNFO_GLOBAL_DIR = join(rootDir, '.isolated-global')
    process.env.INNFO_SKILLS_DIR = join(rootDir, '.isolated-skills')
    await mkdir(join(rootDir, 'kNNowledge'), { recursive: true })
    await mkdir(join(rootDir, 'sources', 'import'), { recursive: true })
    await installCoreBlueprints(join(rootDir, 'specs', 'bluepriNNts'), ['blank'])
    carryMetaSpecs(rootDir, join(rootDir, 'specs', 'bluepriNNts', 'blank', 'spec_NN.md'))
    await writeFile(join(rootDir, 'domaiNN_NN.md'), INDEX, 'utf-8')
    await writeFile(join(rootDir, 'kNNowledge', 'Plan_V_1-0-0_NN.md'), MODEL, 'utf-8')
    await writeFile(join(rootDir, 'sources', 'import', 'present.md'), PRESENT_SOURCE, 'utf-8')
  })

  afterEach(async () => {
    if (origCache !== undefined) process.env.INNFO_CACHE_DIR = origCache
    else delete process.env.INNFO_CACHE_DIR
    if (origGlobal !== undefined) process.env.INNFO_GLOBAL_DIR = origGlobal
    else delete process.env.INNFO_GLOBAL_DIR
    if (origSkills !== undefined) process.env.INNFO_SKILLS_DIR = origSkills
    else delete process.env.INNFO_SKILLS_DIR
    if (rootDir) await rm(rootDir, { recursive: true, force: true })
  })

  it('reports a dangling sources:: file as an error; a resolvable legacy ref warns deprecation only', async () => {
    const result = await validateKnowledge(rootDir, 'Plan_V_1-0-0_NN', undefined, undefined, true)

    // The intermittent failure this suite is known for is an EMPTY diagnostic list, not a
    // wrong message: the validator never checked the citations because the schema did not
    // resolve. Name that cause here instead of failing later on `expect(undefined)`, which
    // reads as a citation bug and sent the first investigation after the wrong thing (#816).
    if (result.errors.length + result.warnings.length === 0) {
      throw new Error(
        'the validator returned no diagnostics at all: the model schema did not resolve, so no citation was checked (#816)',
      )
    }

    const dangling = [...result.errors, ...result.warnings].find(
      (d) => d.message.includes('missing.md') && /dangling/i.test(d.message),
    )
    expect(dangling).toBeDefined()
    expect(dangling!.severity).toBe('error')

    const legacy = [...result.errors, ...result.warnings].filter((d) =>
      d.message.includes('present.md'),
    )
    expect(legacy).toHaveLength(1)
    expect(legacy[0].severity).toBe('warning')
  })

  it('does not run source validation in single-file (non-workspace) mode', async () => {
    const result = await validateKnowledge(rootDir, 'Plan_V_1-0-0_NN', undefined, undefined, false)
    const anySource = [...result.errors, ...result.warnings].find((d) =>
      d.message.includes('missing.md'),
    )
    expect(anySource).toBeUndefined()
  })

  it('resolves local sub-workspace sources from nested models', async () => {
    const subprojectDir = join(rootDir, 'subproject')
    await mkdir(join(subprojectDir, 'kNNowledge'), { recursive: true })
    await mkdir(join(subprojectDir, 'sources', 'nn'), { recursive: true })

    const nestedModel = `---
level: 3
blueprint_version: "V_0-4-2"
parent_spec:
  name: blank
  url: "blank"
knowledge_version: "V_0-1-0"
title: "Finance Plan"
---

# NN index

* [[Stakeholders]]

# NN Stakeholders

## NN Stakeholders: Budget Reviewers
sources:: [budget.md@## Budget Summary]
`
    const budgetSource = `---
source_file: "sources/import/budget.txt"
sha256: "0"
---

# Budget Summary
Budget details.
`
    await writeFile(join(subprojectDir, 'kNNowledge', 'finance_NN.md'), nestedModel, 'utf-8')
    await writeFile(join(subprojectDir, 'sources', 'nn', 'budget.md'), budgetSource, 'utf-8')
    await writeFile(
      join(rootDir, 'domaiNN_NN.md'),
      INDEX + '\n* [Finance](./subproject/kNNowledge/finance_NN.md)\n',
      'utf-8',
    )

    const result = await validateKnowledge(rootDir, 'finance_NN', undefined, undefined, true)
    const dangling = result.errors.filter((e) => e.code === 'KU_DANGLING_FILE')
    expect(dangling).toHaveLength(0)
  })

  it('falls back to root workspace sources when subproject has no local sources', async () => {
    const subprojectDir = join(rootDir, 'subproject_fallback')
    await mkdir(join(subprojectDir, 'kNNowledge'), { recursive: true })

    const nestedModel = `---
level: 3
blueprint_version: "V_0-4-2"
parent_spec:
  name: blank
  url: "blank"
knowledge_version: "V_0-1-0"
title: "Fallback Plan"
---

# NN index

* [[Stakeholders]]

# NN Stakeholders

## NN Stakeholders: Policy Reviewers
sources:: [shared_policy.md@## Policy Overview]
`
    const rootPolicySource = `---
source_file: "sources/import/shared_policy.txt"
sha256: "0"
---

# Policy Overview
Root policy details.
`
    await writeFile(join(subprojectDir, 'kNNowledge', 'fallback_NN.md'), nestedModel, 'utf-8')
    await writeFile(
      join(rootDir, 'sources', 'import', 'shared_policy.md'),
      rootPolicySource,
      'utf-8',
    )
    await writeFile(
      join(rootDir, 'domaiNN_NN.md'),
      INDEX + '\n* [Fallback](./subproject_fallback/kNNowledge/fallback_NN.md)\n',
      'utf-8',
    )

    const result = await validateKnowledge(rootDir, 'fallback_NN', undefined, undefined, true)
    const dangling = result.errors.filter((e) => e.code === 'KU_DANGLING_FILE')
    expect(dangling).toHaveLength(0)
  })

  it('emits missing parent directory and fuzzy suggestions in diagnostics', async () => {
    const modelWithErrors = `---
level: 3
blueprint_version: "V_0-4-2"
parent_spec:
  name: blank
  url: "blank"
knowledge_version: "V_0-1-0"
title: "Error Plan"
---

# NN index

* [[Stakeholders]]

# NN Stakeholders

## NN Stakeholders: Error Reviewers
sources:: [missing_folder/report.md#summary, sources/import/annual_repots.md#intro]
`
    await writeFile(join(rootDir, 'kNNowledge', 'Error_V_1-0-0_NN.md'), modelWithErrors, 'utf-8')
    await writeFile(
      join(rootDir, 'sources', 'import', 'annual_reports.md'),
      '# Annual Reports\nData\n',
      'utf-8',
    )
    await writeFile(
      join(rootDir, 'domaiNN_NN.md'),
      INDEX + '\n* [Error](./kNNowledge/Error_V_1-0-0_NN.md)\n',
      'utf-8',
    )

    const result = await validateKnowledge(rootDir, 'Error_V_1-0-0_NN', undefined, undefined, true)
    if (result.errors.length + result.warnings.length === 0) {
      throw new Error(
        'the validator returned no diagnostics at all: the model schema did not resolve, so no citation was checked (#816)',
      )
    }
    const danglingErrors = result.errors.filter((e) => /dangling/i.test(e.message))
    expect(danglingErrors.length).toBeGreaterThanOrEqual(2)

    const parentMissing = danglingErrors.find((e) => e.message.includes('missing_folder/report.md'))
    expect(parentMissing).toBeDefined()
    expect(parentMissing!.message).toContain('parent directory does not exist')

    const fuzzyMatch = danglingErrors.find((e) => e.message.includes('annual_repots.md'))
    expect(fuzzyMatch).toBeDefined()
    expect(fuzzyMatch!.message).toContain("did you mean 'annual_reports.md'?")
  })

  it('reports dangling citations in artifact frontmatter under artifacts/', async () => {
    await mkdir(join(rootDir, 'artifacts'), { recursive: true })
    await writeFile(
      join(rootDir, 'artifacts', 'Report.md'),
      '---\ntitle: "Deliverable"\nsources: ["sources/import/dangling.md@## Section"]\n---\n# Content',
      'utf-8',
    )
    const diags = await collectWorkspaceDiagnostics(rootDir, null)
    const dangling = diags.find(
      (d) => d.path.startsWith('artifacts/Report.md') && d.code === 'KU_DANGLING_FILE',
    )
    expect(dangling).toBeDefined()
    expect(dangling?.message).toContain('sources/import/dangling.md')
  })
})
