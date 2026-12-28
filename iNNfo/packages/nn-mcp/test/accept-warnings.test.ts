import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { createContext, runInContext } from 'node:vm'
import {
  computeProposalSha,
  parseChangeset,
  serializeChangeset,
  resolveConsoleBundlePath,
  resolveConsoleModulePath,
} from '@cognnitive/nn-core'
import type { ChangeItem } from '@cognnitive/nn-core'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { proposeChangeset } from '@cognnitive/nn-core/engine/propose-changeset'
import { checkDomain } from '../src/tools/check-workspace.js'
import { importConsole } from '../src/tools/import-console.js'
import { pathToFileURL } from 'node:url'

const root = join(import.meta.dirname!, '..', 'temp-test-accept-warnings')
const knowledgeDir = join(root, 'kNNowledge')
const specsDir = join(root, 'specs')
const changesDir = join(root, 'changes')
const repoRoot = join(import.meta.dirname!, '..', '..', '..', '..')

const BLUEPRINT = `---
spec_version: "V_0-4-0"
level: 2
blueprint_version: "V_0-2-0"
blueprint_name: "strategy"
title: "Strategy Template"
parent_spec:
  name: "iNNfo_V_0-3-0"
  url: "specs/iNNfo_V_0-3-0_NN.md"
---

# NN Concept Definition
## NN Concept Definition: Work
type:: list

# NN Field Definition
## NN Field Definition: statement
concept:: Work
type:: string

## NN Field Definition: status
concept:: Work
type:: select
options:: [draft, active, archived]
transitions:: {"": ["draft", "active"], "draft": ["active", "archived"], "active": ["archived"], "archived": []}
`

const MODEL = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: "strategy_V_0-2-0"
  url: "specs/strategy_V_0-2-0_NN.md"
knowledge_version: "V_0-1-0"
title: "Strategy"
---

# NN index

* [[Work]]

# NN Work

## NN Work: Vision
slug:: vision
statement:: Accelerate green energy
`

async function writeCs(changes: ChangeItem[], name = 'c_changes_NN.md'): Promise<string> {
  const doc = {
    frontmatter: {
      spec_version: 'V_0-4-0',
      level: 3 as const,
      parent_spec: { name: 'changes' as const, url: 'https://example.test/changes/spec_NN.md' },
      blueprint_version: 'V_0-17-0',
      status: 'proposed' as const,
      proposal_sha: computeProposalSha(changes),
      author: 'lucas',
    },
    changes,
  }
  await writeFile(join(changesDir, name), serializeChangeset(doc), 'utf-8')
  return `changes/${name}`
}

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
  await writeFile(join(specsDir, 'strategy_V_0-2-0_NN.md'), BLUEPRINT, 'utf-8')
  await writeFile(join(knowledgeDir, 'strategy_NN.md'), MODEL, 'utf-8')
  await writeFile(
    join(root, 'domaiNN_NN.md'),
    '---\nspec_version: "V_0-4-0"\nlevel: 3\ntitle: "Test Domain"\nworkspace_id: "test"\n---\n\n# NN domaiNN\n\n# NN kNNowledge\n',
    'utf-8',
  )
})

afterEach(async () => {
  delete process.env.INNFO_CACHE_DIR
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

describe('accept_warnings MCP lifecycle', () => {
  it('accepts warnings on a closed model without MODEL_CLOSED and clears them until count grows', async () => {
    // 1. Apply a change with unknown evidence, plus add an unrecorded field, then close_model.
    const cs1 = await writeCs(
      [
        {
          id: 'c-01',
          op: 'update_field',
          target: 'strategy@vision&statement',
          to: 'Clean grid',
          evidence: 'unknown',
        },
        {
          id: 'c-02',
          op: 'close_model',
          target: 'strategy',
          evidence: 'decision',
        },
      ],
      'seed_changes_NN.md',
    )
    const appliedSeed = await applyChange(root, cs1)
    expect(appliedSeed.success).toBe(true)

    // Hand-add an unrecorded unit to the closed model file so UNIT_WITHOUT_RECORD fires too.
    const strategyPath = join(knowledgeDir, 'strategy_NN.md')
    const closedText = await readFile(strategyPath, 'utf-8')
    await writeFile(strategyPath, `${closedText.trimEnd()}\nextra_note:: imported\n`, 'utf-8')

    // With include_archived: true we see both live warnings on the closed model.
    const before = await checkDomain(root, { offline: true, includeArchived: true })
    expect(before.provenance.diagnostics.map((d) => d.code).sort()).toEqual([
      'EVIDENCE_UNKNOWN',
      'UNIT_WITHOUT_RECORD',
    ])

    // 2. Propose and apply accept_warnings on the closed model.
    const proposed = await proposeChangeset(root, {
      operations: [
        {
          op: 'accept_warnings',
          target: 'strategy',
          codes: ['EVIDENCE_UNKNOWN', 'UNIT_WITHOUT_RECORD'],
          notes: 'Legacy import accepted after close.',
          evidence: 'decision',
        } as unknown as ChangeItem,
      ],
      author: 'lucas',
      open: false,
    })
    expect(proposed.errors).toBeUndefined()
    expect(proposed.changeset).toBeDefined()

    const acceptRes = await applyChange(root, proposed.changeset!)
    expect(acceptRes.success).toBe(true)
    expect(acceptRes.status).toBe('applied')
    expect(acceptRes.acceptedWarnings).toBe(1)

    // Verify stamped execution fact in the changeset file.
    const acceptedDoc = parseChangeset(await readFile(join(root, proposed.changeset!), 'utf-8'))
    expect(acceptedDoc.changes[0]?.provenance_accepted).toMatchObject({
      model: 'strategy',
      codes: { EVIDENCE_UNKNOWN: 1, UNIT_WITHOUT_RECORD: 1 },
      reviewer: 'lucas',
    })

    // Verify check_domain moves them to acknowledged (even with includeArchived: true and strict: true!).
    const afterFold = await checkDomain(root, { offline: true, includeArchived: true })
    expect(afterFold.provenance.diagnostics).toEqual([])
    expect(afterFold.provenance.acknowledged.map((d) => d.code).sort()).toEqual([
      'EVIDENCE_UNKNOWN',
      'UNIT_WITHOUT_RECORD',
    ])
    // Strict mode evidence pass respects the same acceptance.
    const afterStrict = await checkDomain(root, { offline: true, strict: true })
    expect(afterStrict.provenance.diagnostics.filter((d) => d.code === 'EVIDENCE_UNKNOWN')).toEqual(
      [],
    )
    expect(afterStrict.provenance.acknowledged.map((d) => d.code)).toContain('EVIDENCE_UNKNOWN')

    // 3. Growth invalidates the acceptance: adding another unrecorded unit re-surfaces UNIT_WITHOUT_RECORD.
    const afterText = await readFile(strategyPath, 'utf-8')
    await writeFile(strategyPath, `${afterText.trimEnd()}\nsecond_note:: surprise\n`, 'utf-8')

    const afterGrowth = await checkDomain(root, { offline: true, includeArchived: true })
    expect(
      afterGrowth.provenance.diagnostics.filter((d) => d.code === 'UNIT_WITHOUT_RECORD'),
    ).toHaveLength(2)
    expect(afterGrowth.provenance.acknowledged.map((d) => d.code)).toEqual(['EVIDENCE_UNKNOWN'])
  })

  it('records the changeset reviewer, not the change author, on provenance_accepted', async () => {
    const changes: ChangeItem[] = [
      {
        id: 'c-01',
        op: 'accept_warnings',
        target: 'strategy',
        codes: ['EVIDENCE_UNKNOWN'],
        notes: 'Reviewed',
        evidence: 'decision',
      } as unknown as ChangeItem,
    ]
    const doc = {
      frontmatter: {
        spec_version: 'V_0-4-0',
        level: 3 as const,
        parent_spec: { name: 'changes' as const, url: 'https://example.test/changes/spec_NN.md' },
        blueprint_version: 'V_0-17-0',
        status: 'proposed' as const,
        proposal_sha: computeProposalSha(changes, { reviewer: 'lucas' }),
        author: 'agent',
        reviewer: 'lucas',
      },
      changes,
    }
    const path = 'changes/reviewer_changes_NN.md'
    await writeFile(join(root, path), serializeChangeset(doc), 'utf-8')
    const res = await applyChange(root, path)
    expect(res.success).toBe(true)
    const applied = parseChangeset(await readFile(join(root, path), 'utf-8'))
    expect(applied.changes[0]?.provenance_accepted?.reviewer).toBe('lucas')
  })

  it('supports accept_warnings on a deleted model (MODEL_WITHOUT_FILE)', async () => {
    const cs1 = await writeCs(
      [
        {
          id: 'c-01',
          op: 'update_field',
          target: 'strategy@vision&statement',
          to: 'Clean grid',
          evidence: 'decision',
        },
      ],
      'touch_changes_NN.md',
    )
    await applyChange(root, cs1)
    await rm(join(knowledgeDir, 'strategy_NN.md'))

    const before = await checkDomain(root, { offline: true })
    expect(before.provenance.diagnostics.map((d) => d.code)).toContain('MODEL_WITHOUT_FILE')

    const proposed = await proposeChangeset(root, {
      operations: [
        {
          op: 'accept_warnings',
          target: 'strategy',
          codes: ['MODEL_WITHOUT_FILE'],
          notes: 'Model intentionally retired from disk.',
          evidence: 'decision',
        } as unknown as ChangeItem,
      ],
      author: 'lucas',
      open: false,
    })
    expect(proposed.errors).toBeUndefined()
    const applied = await applyChange(root, proposed.changeset!)
    expect(applied.success).toBe(true)

    const after = await checkDomain(root, { offline: true })
    expect(after.provenance.diagnostics).toEqual([])
    expect(after.provenance.acknowledged.map((d) => d.code)).toEqual(['MODEL_WITHOUT_FILE'])
  })

  it('summarizes archived/closed models in check_domain by default and expands with include_archived', async () => {
    const cs1 = await writeCs(
      [
        {
          id: 'c-01',
          op: 'update_field',
          target: 'strategy@vision&statement',
          to: 'Archived value',
          evidence: 'unknown',
        },
        {
          id: 'c-02',
          op: 'close_model',
          target: 'strategy',
          evidence: 'decision',
        },
      ],
      'close_changes_NN.md',
    )
    await applyChange(root, cs1)

    const summary = await checkDomain(root, { offline: true })
    expect(summary.provenance.diagnostics).toEqual([])
    expect(summary.provenance.archived).toEqual({
      models: 1,
      diagnostics: 1,
      codes: { EVIDENCE_UNKNOWN: 1 },
      detail: 'Pass include_archived: true to list them.',
    })

    const exhaustive = await checkDomain(root, { offline: true, includeArchived: true })
    expect(exhaustive.provenance.archived).toBeUndefined()
    expect(exhaustive.provenance.diagnostics.map((d) => d.code)).toEqual(['EVIDENCE_UNKNOWN'])
  })
})

describe('console review action -> import_console roundtrip for accept_warnings', () => {
  it('exports lineageSummary, composes an accept_warnings changeset from a saved console, and applies it', async () => {
    const cs1 = await writeCs(
      [
        {
          id: 'c-01',
          op: 'update_field',
          target: 'strategy@vision&statement',
          to: 'Clean grid',
          evidence: 'unknown',
        },
      ],
      'seed_unknown_changes_NN.md',
    )
    await applyChange(root, cs1)

    const exportModPath = resolveConsoleModulePath({ devRoot: repoRoot })!
    const bundlePath = resolveConsoleBundlePath({ devRoot: repoRoot })!
    const exportMod = await import(pathToFileURL(exportModPath).href)
    const written = await exportMod.writeConsole({
      rootDir: root,
      scope: 'domain',
      open: false,
    })
    const outPath = written.path

    const html = await readFile(outPath, 'utf-8')
    const consoleModel = exportMod.readConsoleModel(html)
    expect(consoleModel.meta.lineageSummary?.models).toEqual([
      expect.objectContaining({
        id: 'strategy',
        total: 1,
        codes: { EVIDENCE_UNKNOWN: 1 },
      }),
    ])

    // Simulate the person queuing an accept_warnings draft in the console and saving snapshot.
    const draftsPayload = JSON.stringify({
      drafts: [
        {
          id: 'fb-001',
          kind: 'accept_warnings',
          target: 'strategy',
          knowledge_id: 'strategy',
          codes: ['EVIDENCE_UNKNOWN'],
          notes: 'Accepted via console review UI',
        },
      ],
      uiState: { reviewer: 'lucas' },
    })
    const savedHtml = html.replace(
      /<script type="application\/json" id="nn-drafts">[\s\S]*?<\/script>/,
      `<script type="application/json" id="nn-drafts">${draftsPayload}</script>`,
    )
    await writeFile(outPath, savedHtml, 'utf-8')

    // Verify composeSavedExport produces a valid accept_warnings changeset directly too.
    const bundleSrc = await readFile(bundlePath, 'utf-8')
    const sandbox: Record<string, unknown> = { console }
    sandbox.self = sandbox
    createContext(sandbox)
    runInContext(bundleSrc, sandbox)
    const composed = JSON.parse(
      runInContext(
        `JSON.stringify(nnConsole.composeSavedExport(${JSON.stringify({
          meta: consoleModel.meta,
          drafts: [
            {
              id: 'fb-001',
              kind: 'accept_warnings',
              target: 'strategy',
              knowledge_id: 'strategy',
              codes: ['EVIDENCE_UNKNOWN'],
              notes: 'Accepted via console review UI',
            },
          ],
          reviewer: 'lucas',
        })}))`,
        sandbox,
      ) as string,
    )
    expect(composed.ok).toBe(true)
    expect(composed.changesetText).toContain('op:: accept_warnings')
    expect(composed.changesetText).toContain('codes:: [EVIDENCE_UNKNOWN]')

    const imported = await importConsole(
      root,
      { apply: true, author: 'lucas' },
      { devRoot: repoRoot },
    )
    expect('error' in imported).toBe(false)
    if (!('error' in imported)) {
      expect(imported.applied).toBe(true)
      expect(imported.changeset).toBeTruthy()
    }

    const after = await checkDomain(root, { offline: true })
    expect(after.provenance.diagnostics).toEqual([])
    expect(after.provenance.acknowledged.map((d) => d.code)).toEqual(['EVIDENCE_UNKNOWN'])
  })

  it('records a Domain diagnostic acknowledgement in an applied changeset and re-exports its history', async () => {
    const exportModPath = resolveConsoleModulePath({ devRoot: repoRoot })!
    const bundlePath = resolveConsoleBundlePath({ devRoot: repoRoot })!
    const exportMod = await import(pathToFileURL(exportModPath).href)
    const written = await exportMod.writeConsole({ rootDir: root, scope: 'domain', open: false })
    const initialHtml = await readFile(written.path, 'utf-8')
    const initialModel = exportMod.readConsoleModel(initialHtml)
    const target = initialModel.meta.modelId || initialModel.meta.domainId
    const diagnostic = { status: 'warning', name: 'required-field', detail: 'Missing owner' }
    initialModel.meta.preflight = { scope: 'local-snapshot', items: [diagnostic] }
    const { bootConsole } = await import('../../../../test/helpers/console-boot.mjs')
    const pendingUi = bootConsole({ model: initialModel, schema: { concepts: [{ name: 'Work' }] } })
    pendingUi.document.querySelector('#nn-domain-subtabs [data-tab="alerts"]').click()
    expect(pendingUi.document.querySelector('#nn-tab-alerts').textContent).toContain(
      'Missing owner',
    )
    pendingUi.document.querySelector('#nn-tab-alerts button').click()
    const storeKey = pendingUi.dom.window.localStorage.key(0)!
    const pending = JSON.parse(pendingUi.dom.window.localStorage.getItem(storeKey) || '{}')
    const draft = pending.drafts[0]
    expect(draft.kind).toBe('domain_alert_ack')
    expect(draft.target).toBe(target)
    pendingUi.dom.window.close()
    const fingerprint = draft.fingerprint

    const sandbox: Record<string, unknown> = { console }
    sandbox.self = sandbox
    createContext(sandbox)
    runInContext(await readFile(bundlePath, 'utf-8'), sandbox)
    const composed = JSON.parse(
      runInContext(
        `JSON.stringify(nnConsole.composeSavedExport(${JSON.stringify({
          meta: initialModel.meta,
          drafts: [draft],
          reviewer: 'lucas',
        })}))`,
        sandbox,
      ) as string,
    )
    expect(composed.ok).toBe(true)
    expect(composed.changesetText).toContain('op:: comment')
    expect(composed.changesetText).toContain(
      'Domain diagnostic acknowledgement: ' + encodeURIComponent(fingerprint),
    )

    const changesetPath = join(changesDir, 'domain_alert_ack_changes_NN.md')
    await writeFile(changesetPath, composed.changesetText, 'utf-8')
    const applied = await applyChange(root, 'changes/domain_alert_ack_changes_NN.md')
    expect(applied.success).toBe(true)

    const reexported = await exportMod.writeConsole({ rootDir: root, scope: 'domain', open: false })
    const exportedModel = exportMod.readConsoleModel(await readFile(reexported.path, 'utf-8'))
    const recorded = exportedModel.changes.flatMap((cs: any) => cs.changes || [])
    expect(recorded).toContainEqual(
      expect.objectContaining({
        id: draft.id,
        op: 'comment',
        target,
        status: 'applied',
        notes: 'Domain diagnostic acknowledgement: ' + encodeURIComponent(fingerprint),
      }),
    )

    exportedModel.meta.preflight = { scope: 'local-snapshot', items: [diagnostic] }
    const acknowledgedUi = bootConsole({
      model: exportedModel,
      schema: { concepts: [{ name: 'Work' }] },
    })
    acknowledgedUi.document.querySelector('#nn-domain-subtabs [data-tab="alerts"]').click()
    expect(acknowledgedUi.document.querySelector('#nn-tab-alerts').textContent).toContain(
      'Acknowledged in changeset ' + draft.id,
    )
    acknowledgedUi.dom.window.close()

    const changedModel = {
      ...exportedModel,
      meta: {
        ...exportedModel.meta,
        preflight: {
          scope: 'local-snapshot',
          items: [{ ...diagnostic, detail: 'Missing two owners' }],
        },
      },
    }
    const changedUi = bootConsole({ model: changedModel, schema: { concepts: [{ name: 'Work' }] } })
    changedUi.document.querySelector('#nn-domain-subtabs [data-tab="alerts"]').click()
    expect(changedUi.document.querySelector('#nn-tab-alerts').textContent).toContain(
      'Missing two owners',
    )
    expect(changedUi.document.querySelector('#nn-tab-alerts').textContent).toContain(
      'Queue acknowledgement',
    )
    changedUi.dom.window.close()
  })
})
