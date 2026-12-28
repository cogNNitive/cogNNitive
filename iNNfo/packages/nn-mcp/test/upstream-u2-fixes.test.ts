import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import { parseChangeset, loadChangeLog, CANONICAL_BLUEPRINTS } from '@cognnitive/nn-core'
import { proposeChangeset } from '@cognnitive/nn-core/engine/propose-changeset'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { withdrawChangeset, supersedeChangeset } from '../src/tools/changeset-lifecycle.js'
import { validateProcedure } from '../src/tools/validate-procedure.js'
import type { ConsoleWriter } from '@cognnitive/nn-core/engine/console-regeneration'
import { carryMetaSpecs } from './helpers/core-blueprints.js'

const root = join(import.meta.dirname!, '..', 'temp-test-u2-fixes')
const specsDir = join(root, 'specs')
const knowledgeDir = join(root, 'kNNowledge')
const changesDir = join(root, 'changes')
const artifactsDir = join(root, 'artifacts')
const proceduresDir = join(root, 'procedures')

const writer: ConsoleWriter = async () => ({
  path: join(root, 'domaiNN_console.html'),
  status: 'written',
  opened: false,
})

const BLUEPRINT = `---
spec_version: "V_0-4-0"
level: 2
blueprint_version: "V_0-2-0"
blueprint_name: "video"
title: "Video Blueprint"
parent_spec:
  name: "iNNfo_V_0-3-0"
  url: "specs/iNNfo_V_0-3-0_NN.md"
---

# NN Concept Definition
## NN Concept Definition: Video
type:: list

# NN Field Definition
## NN Field Definition: title
concept:: Video
type:: string

## NN Field Definition: status
concept:: Video
type:: select
options:: [idea, draft, approved]
transitions:: {"": ["idea"], "idea": ["draft"], "draft": ["approved"], "approved": []}

## NN Field Definition: duration
concept:: Video
type:: number
widget:: scale
widget_config:: {"min": 1, "max": 120}

## NN Field Definition: published
concept:: Video
type:: boolean
`

const MODEL = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: "video_V_0-2-0"
  url: "specs/video_V_0-2-0_NN.md"
knowledge_version: "V_0-1-0"
title: "Videos"
---

# NN index
* [[Video]]

# NN Video
## NN Video: Ep1
slug:: ep1
title:: First Episode
status:: draft
duration:: 30
published:: false
`

const VALID_PROC = `---
spec_version: "V_0-5-0"
level: 3
parent_spec:
  name: "procedures"
  url: "specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Render Procedure"
---

# NN index

* [[Procedure]]
  * [[Work]]

# NN Procedure

## NN Procedure: render-flow
slug:: render-flow

### NN Step: step-one
slug:: step-one
executor:: agent
next:: @step-two

### NN Step: step-two
slug:: step-two
executor:: engine
command:: echo ok
`

describe('Upstream U2-3, U2-4, U2-5 integration', () => {
  beforeEach(async () => {
    vi.stubEnv('NN_AUTHOR', 'tester')
    process.env.INNFO_CACHE_DIR = join(root, '.cache')
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
    await rm(root, { recursive: true, force: true })
    for (const dir of [specsDir, knowledgeDir, changesDir, artifactsDir, proceduresDir]) {
      await mkdir(dir, { recursive: true })
    }
    await writeFile(
      join(specsDir, 'iNNfo_V_0-3-0_NN.md'),
      '---\nspec_version: "V_0-3-0"\nlevel: 1\ntitle: "iNNfo"\nparent_spec:\n  name: "defiNNition_V_0-1-0"\n  url: "specs/defiNNition_V_0-1-0_NN.md"\n---\n',
      'utf-8',
    )
    await writeFile(
      join(specsDir, 'defiNNition_V_0-1-0_NN.md'),
      '---\nspec_version: "V_0-1-0"\nlevel: 0\ntitle: "defiNNition"\n---\n',
      'utf-8',
    )
    await writeFile(join(specsDir, 'video_V_0-2-0_NN.md'), BLUEPRINT, 'utf-8')
    await writeFile(join(knowledgeDir, 'videos_NN.md'), MODEL, 'utf-8')
    const procBp = CANONICAL_BLUEPRINTS.procedures!
    await mkdir(join(specsDir, 'bluepriNNts', 'procedures'), { recursive: true })
    await writeFile(
      join(specsDir, 'bluepriNNts', 'procedures', 'spec_NN.md'),
      procBp.specContent,
      'utf-8',
    )
    // The domaiNN carries the meta-spec chain the procedures bluepriNNt pins.
    carryMetaSpecs(root, join(specsDir, 'bluepriNNts', 'procedures', 'spec_NN.md'))
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    delete process.env.INNFO_CACHE_DIR
    vi.restoreAllMocks()
    await rm(root, { recursive: true, force: true })
  })

  it('U2-3: propose_changeset rejects invalid blueprint field values even alongside other conflicts', async () => {
    const res = await proposeChangeset(
      root,
      {
        operations: [
          {
            op: 'update_field',
            target: 'videos@ep1&title',
            from: 'stale-from',
            to: 'Renamed',
            evidence: 'decision',
          },
          { op: 'update_field', target: 'videos@ep1&duration', to: '999', evidence: 'decision' },
          { op: 'update_field', target: 'videos@ep1&published', to: 'maybe', evidence: 'decision' },
        ],
        open: false,
      },
      { writer },
    )
    expect(res.success).toBe(false)
    expect(res.errors?.some((e) => e.code === 'VALIDATION_FAILED')).toBe(true)
    expect(await readdir(changesDir)).toEqual([])
  })

  it('U2-3: propose_changeset rejects TRANSITION_NOT_ALLOWED in multi-op atomic and non-atomic batches', async () => {
    for (const atomic of [true, false]) {
      const res = await proposeChangeset(
        root,
        {
          operations: [
            {
              op: 'update_field',
              target: 'videos@ep1&title',
              from: 'First Episode',
              to: 'Second',
              evidence: 'decision',
            },
            { op: 'update_field', target: 'videos@ep1&status', to: 'idea', evidence: 'decision' },
          ],
          atomic,
          open: false,
        },
        { writer },
      )
      expect(res.success).toBe(false)
      expect(res.errors?.some((e) => e.code === 'TRANSITION_NOT_ALLOWED')).toBe(true)
      expect(await readdir(changesDir)).toEqual([])
    }
  })

  it('U2-4: withdraw_changeset and supersede_changeset transition proposals cleanly and block apply', async () => {
    const p1 = await proposeChangeset(
      root,
      {
        operations: [
          { op: 'update_field', target: 'videos@ep1&title', to: 'Draft 1', evidence: 'decision' },
        ],
        open: false,
      },
      { writer },
    )
    expect(p1.success).toBe(true)

    const w = await withdrawChangeset(
      root,
      { changeset: p1.changeset!, reason: 'Stale draft' },
      { writer },
    )
    expect(w.success).toBe(true)
    expect(w.status).toBe('withdrawn')

    const applyWithdrawn = await applyChange(root, p1.changeset!)
    expect(applyWithdrawn.success).toBe(false)
    expect(applyWithdrawn.errors?.[0]?.code).toBe('CHANGESET_WITHDRAWN')

    const p2 = await proposeChangeset(
      root,
      {
        operations: [
          { op: 'update_field', target: 'videos@ep1&title', to: 'Draft 2', evidence: 'decision' },
        ],
        open: false,
      },
      { writer },
    )
    expect(p2.success).toBe(true)

    const s = await supersedeChangeset(
      root,
      {
        changeset: p2.changeset!,
        operations: [
          {
            op: 'update_field',
            target: 'videos@ep1&title',
            to: 'Final Title',
            evidence: 'decision',
          },
        ],
        reason: 'Replaced with final title',
      },
      { writer },
    )
    expect(s.success).toBe(true)
    expect(s.status).toBe('superseded')
    expect(s.superseded_by).toMatch(/^changes\/.*_changes_NN\.md$/)

    const applySuperseded = await applyChange(root, p2.changeset!)
    expect(applySuperseded.success).toBe(false)
    expect(applySuperseded.errors?.[0]?.code).toBe('CHANGESET_SUPERSEDED')

    const appliedReplacement = await applyChange(root, s.superseded_by!)
    expect(appliedReplacement.success).toBe(true)

    const cannotWithdrawApplied = await withdrawChangeset(root, { changeset: s.superseded_by! })
    expect(cannotWithdrawApplied.success).toBe(false)
    expect(cannotWithdrawApplied.errors?.[0]?.code).toBe('CHANGESET_NOT_RETRACTABLE')
  })

  it('U2-4: produce_artifact computes and stores artifact_sha256 on the applied change', async () => {
    const artifactBody = 'video manifest v1\n'
    await writeFile(join(artifactsDir, 'render.txt'), artifactBody, 'utf-8')
    const expectedSha = createHash('sha256').update(artifactBody, 'utf-8').digest('hex')

    const p = await proposeChangeset(
      root,
      {
        operations: [
          { op: 'produce_artifact', target: 'artifacts/render.txt', evidence: 'decision' },
        ],
        open: false,
      },
      { writer },
    )
    expect(p.success).toBe(true)
    const applied = await applyChange(root, p.changeset!)
    expect(applied.success).toBe(true)
    expect(applied.producedArtifacts).toEqual([
      { path: 'artifacts/render.txt', sha256: expectedSha },
    ])

    const csDoc = parseChangeset(await readFile(join(root, p.changeset!), 'utf-8'))
    expect(csDoc.changes[0]!.artifact_sha256).toBe(expectedSha)

    const log = loadChangeLog(root)
    const entry = log.origin('artifacts/render.txt')
    expect(entry?.artifactSha256).toBe(expectedSha)
  })

  it('U2-5: validate_procedure validates procedure documents and catches unnested steps or cycles', async () => {
    const validPath = join(proceduresDir, 'render_flow_procedures_NN.md')
    await writeFile(validPath, VALID_PROC, 'utf-8')
    const ok = await validateProcedure(root, { path: 'procedures/render_flow_procedures_NN.md' })
    expect(ok.ok).toBe(true)
    expect(ok.valid).toBe(true)
    expect(ok.stepCount).toBe(2)
    expect(ok.start).toBe('step-one')

    const badCycle = VALID_PROC.replace('command:: echo ok', 'next:: @step-one\ncommand:: echo ok')
    const bad = await validateProcedure(root, { content: badCycle })
    expect(bad.ok).toBe(false)
    expect(bad.errors.some((e) => e.code === 'CYCLE')).toBe(true)
  })
})
