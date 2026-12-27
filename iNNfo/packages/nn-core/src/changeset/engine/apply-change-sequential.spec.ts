/**
 * UP-08 (post-mortem 2026-12-02, DUP#3): a `from` precondition is evaluated against
 * the running state of the changeset, not the state before it. Two `update_field`
 * changes on the same field, the second guarded by the value the first writes, both
 * apply in ONE changeset; an impossible state machine edge is refused at proposal
 * time, so no orphan `proposed` file is ever written.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { proposeChangeset } from './propose-changeset.js'
import { applyChange } from './apply-change.js'
import type { ConsoleWriter } from './console-regeneration.js'

const root = join(import.meta.dirname!, '..', '..', '..', 'temp-test-sequential')
const knowledgeDir = join(root, 'kNNowledge')
const changesDir = join(root, 'changes')
const specsDir = join(root, 'specs')

const BLUEPRINT = `---
spec_version: "V_0-4-0"
level: 2
blueprint_version: "V_0-3-0"
blueprint_name: "workflow"
title: "Workflow Template"
parent_spec:
  name: "iNNfo_V_0-3-0"
  url: "specs/iNNfo_V_0-3-0_NN.md"
---

# NN Concept Definition
## NN Concept Definition: Task
type:: list

# NN Field Definition
## NN Field Definition: status
concept:: Task
type:: select
options:: [idea, draft, review]
transitions:: {"": ["idea"], "idea": ["draft"], "draft": ["review"], "review": []}

## NN Field Definition: title
concept:: Task
type:: string
`

const MODEL = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: "workflow_V_0-3-0"
  url: "specs/workflow_V_0-3-0_NN.md"
knowledge_version: "V_0-1-0"
title: "Plan"
---

# NN Task

## NN Task: Opening
slug:: opening
title:: Opening
`

const writer: ConsoleWriter = async () => ({ path: '', status: 'written', opened: false })
const propose = (operations: unknown[]) =>
  proposeChangeset(root, { operations, open: false }, { writer })

beforeEach(async () => {
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  await rm(root, { recursive: true, force: true })
  for (const dir of [knowledgeDir, specsDir, changesDir]) await mkdir(dir, { recursive: true })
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
  await writeFile(join(specsDir, 'workflow_V_0-3-0_NN.md'), BLUEPRINT, 'utf-8')
  await writeFile(join(knowledgeDir, 'plan_NN.md'), MODEL, 'utf-8')
})

afterEach(async () => {
  delete process.env.INNFO_CACHE_DIR
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

describe('UP-08: from preconditions are evaluated against the running state', () => {
  it('applies two chained changes on one field in a single changeset', async () => {
    const proposed = await propose([
      { op: 'update_field', target: 'plan@opening&status', to: 'idea', evidence: 'decision' },
      {
        op: 'update_field',
        target: 'plan@opening&status',
        from: 'idea',
        to: 'draft',
        evidence: 'decision',
      },
    ])
    expect(proposed.errors, JSON.stringify(proposed.errors)).toBeUndefined()
    const applied = await applyChange(root, proposed.changeset!)
    expect(applied.errors, JSON.stringify(applied.errors)).toBeUndefined()
    expect(applied.status).toBe('applied')

    const text = await readFile(join(changesDir, proposed.changeset!.split('/').pop()!), 'utf-8')
    expect(text).toMatch(/^status: applied$/m)
    expect(text).not.toMatch(/partially_applied/)
    const model = await readFile(join(knowledgeDir, 'plan_NN.md'), 'utf-8')
    expect(model).toMatch(/^status:: draft$/m)
  })

  it('refuses a transition the blueprint does not declare, and writes no proposal', async () => {
    // `"" -> draft` skips `idea`: refused before a sealed proposal exists.
    const proposed = await propose([
      { op: 'update_field', target: 'plan@opening&status', to: 'draft', evidence: 'decision' },
    ])
    expect(proposed.errors).toBeDefined()
    expect(proposed.errors!.map((e) => e.code)).toContain('TRANSITION_NOT_ALLOWED')
    expect(proposed.changeset).toBeUndefined()
    const { readdir } = await import('node:fs/promises')
    expect(await readdir(changesDir)).toEqual([])
  })

  it('dry-runs a changeset: reports what an apply would refuse and writes nothing', async () => {
    const proposed = await propose([
      { op: 'update_field', target: 'plan@opening&status', to: 'idea', evidence: 'decision' },
    ])
    expect(proposed.errors, JSON.stringify(proposed.errors)).toBeUndefined()
    const csFile = join(changesDir, proposed.changeset!.split('/').pop()!)
    const before = await readFile(csFile, 'utf-8')
    const modelBefore = await readFile(join(knowledgeDir, 'plan_NN.md'), 'utf-8')

    const checked = await applyChange(root, proposed.changeset!, undefined, undefined, {
      dryRun: true,
    })
    expect(checked.success, JSON.stringify(checked.errors)).toBe(true)
    expect(checked.status).toBe('dry_run')
    expect(await readFile(csFile, 'utf-8')).toBe(before)
    expect(await readFile(join(knowledgeDir, 'plan_NN.md'), 'utf-8')).toBe(modelBefore)

    // The model moves on: the same changeset now conflicts, and a dry run records nothing.
    await writeFile(
      join(knowledgeDir, 'plan_NN.md'),
      modelBefore.replace('title:: Opening', 'title:: Opening\nstatus:: draft'),
      'utf-8',
    )
    const stale = await applyChange(root, proposed.changeset!, undefined, undefined, {
      dryRun: true,
    })
    expect(stale.success).toBe(false)
    expect(await readFile(csFile, 'utf-8')).toBe(before)
  })
})
