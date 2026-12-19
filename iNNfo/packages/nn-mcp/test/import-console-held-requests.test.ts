import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { procedureState } from '../src/tools/procedure-state.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { procedurePending } from '../src/tools/procedure-pending.js'
import { applyChange } from '../src/tools/apply-change.js'
import { writeProposedChangeset } from '../src/tools/propose-changeset.js'
import { importConsole } from '../src/tools/import-console.js'
import { carryMetaSpecs } from './helpers/core-blueprints'

/**
 * A pasted changeset skips the model changes it carries, so a `complete` request whose step
 * `fills::` fields travel in those changes would be rejected FILLS_INCOMPLETE and, imported again
 * from the saved console file, come back as a duplicate of the rejected row. import_console holds
 * such a request instead: not written, not consumed, not rejected.
 *
 * The `intake` fixture's step `ask` fills `value` and `rev` of the Run Input row `channel-profile`.
 */

const SLOW = { timeout: 180_000 }
const REPO = join(import.meta.dirname!, '..', '..', '..', '..')
const FIXTURE = join(import.meta.dirname!, 'fixtures', 'procedure-runner')
const RUNS_SPEC = join(REPO, 'iNNfo', 'specs', 'bluepriNNts', 'runs', 'spec_NN.md')

const scratch: string[] = []
let root: string
let inbox: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-import-held-')))
  inbox = realpathSync(mkdtempSync(join(tmpdir(), 'nn-import-held-inbox-')))
  scratch.push(root, inbox)
  cpSync(FIXTURE, root, { recursive: true })
  mkdirSync(join(root, 'specs', 'bluepriNNts', 'runs'), { recursive: true })
  cpSync(RUNS_SPEC, join(root, 'specs', 'bluepriNNts', 'runs', 'spec_NN.md'))
  carryMetaSpecs(root, RUNS_SPEC)
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  process.env.INNFO_GLOBAL_DIR = join(root, '.global')
  process.env.INNFO_SKILLS_DIR = join(root, '.skills')
  process.env.INNFO_CONSOLE_NO_OPEN = '1'
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
})

afterEach(() => {
  delete process.env.INNFO_CACHE_DIR
  delete process.env.INNFO_GLOBAL_DIR
  delete process.env.INNFO_SKILLS_DIR
  delete process.env.INNFO_CONSOLE_NO_OPEN
  vi.restoreAllMocks()
  for (const d of scratch.splice(0)) rmSync(d, { recursive: true, force: true })
})

type Result = { ok: boolean; code?: string; [key: string]: unknown }

function ok<T extends Result>(r: T): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}: ${JSON.stringify(r)}`)
  return r
}

async function exportConsole(domain: string): Promise<string> {
  const mod = (await import(pathToFileURL(join(REPO, 'scripts', 'export-console.mjs')).href)) as {
    writeConsole: (o: Record<string, unknown>) => Promise<{ path: string }>
  }
  const written = await mod.writeConsole({ rootDir: domain, scope: 'domain', open: false })
  return (await import('node:fs/promises')).readFile(written.path, 'utf-8')
}

/** Run i1 of `intake`, its `ask` step started, its row `channel-profile` holding a value only. */
async function startIntake(): Promise<number> {
  ok(await procedureStart(root, { procedure: 'intake', run: 'i1' }))
  ok(
    await procedureRecord(root, {
      run: 'i1',
      action: 'input',
      field: 'channel-profile',
      value: 'gog',
    }),
  )
  ok(await procedureRecord(root, { run: 'i1', action: 'start' }))
  return ok(await procedureState(root, { run: 'i1' })).seq
}

function pastedChangeset(blocks: string[]): string {
  return [
    '---',
    'spec_version: "V_0-4-0"',
    'level: 3',
    'parent_spec: { name: changes, url: "https://example.test/changes" }',
    'blueprint_version: "V_0-19-1"',
    'status: proposed',
    'title: "Intake Changes: testlab Domain"',
    'author: "ana"',
    '---',
    '# NN index',
    '* [[Change]]',
    '# NN Change',
    ...blocks,
  ].join('\n')
}

const pastedStepRequest = (id: string, name: string, to: Record<string, unknown>) =>
  [
    `## NN Change: ${id}`,
    'op:: add_element',
    'target:: i1@Step Request',
    'evidence:: decision',
    'concept:: Step Request',
    `name:: ${name}`,
    'author:: ana',
    `to:: ${JSON.stringify({ status: 'pending', ...to })}`,
    '',
  ].join('\n')

const fillChange =
  '## NN Change: fb-001\nop:: update_field\ntarget:: i1@channel-profile&rev\nfrom::\nto:: r9\nevidence:: decision\n'

const requestDraft = (seq: number) => ({
  id: 'fb-002',
  element_id: '',
  concept: 'Step Request',
  element: 'q-001',
  base_hash: '',
  kind: 'new',
  created_at: '2026-11-23T09:59:00.000Z',
  knowledge_id: 'i1',
  element_slug: 'q-001',
  proposed: JSON.stringify({ status: 'pending', action: 'complete', step: 'ask', base_seq: seq }),
})

const fillDraft = {
  id: 'fb-001',
  kind: 'edit',
  concept: 'Run Input',
  element_id: 'i1@channel-profile',
  element_slug: 'channel-profile',
  element: 'channel-profile',
  field: 'rev',
  proposed: 'r9',
  base_hash: '',
  created_at: '2026-11-23T09:58:00.000Z',
}

/** The console saved by the person, carrying `drafts`, written to the inbox. */
async function savedConsole(drafts: unknown[]): Promise<string> {
  const html = (await exportConsole(root)).replace(
    /<script type="application\/json" id="nn-drafts">[\s\S]*?<\/script>/,
    () =>
      `<script type="application/json" id="nn-drafts">${JSON.stringify({
        drafts,
        uiState: { activeTab: 'procedures', reviewer: 'ana', savedAt: '2026-11-23T10:00:00.000Z' },
      }).replace(/</g, '\\u003c')}</script>`,
  )
  const file = join(inbox, 'domaiNN_console.html')
  await writeFile(file, html, 'utf-8')
  return file
}

describe('a paste that skips the fields a step completes', SLOW, () => {
  it('holds the complete request: not written, not rejected, named in the notice', async () => {
    const seq = await startIntake()
    await writeFile(join(root, 'domaiNN_console.html'), await exportConsole(root), 'utf-8')
    const text = pastedChangeset([
      fillChange,
      pastedStepRequest('fb-002', 'q-001', { action: 'complete', step: 'ask', base_seq: seq }),
    ])
    const res = ok(await importConsole(root, { changeset: text, apply: true, consume: true }))
    expect(res['skipped_model_changes']).toHaveLength(1)
    expect(res['held_requests']).toEqual([
      expect.objectContaining({ run: 'i1', request: 'q-001', step: 'ask' }),
    ])
    expect(res.requests).toEqual([])
    const notice = (res['next_steps'] as { notice: string }).notice
    expect(notice).toContain('q-001')
    expect(notice).toContain('held')
    expect(notice).not.toContain('FILLS_INCOMPLETE')
    // No row was written, so the queue is empty and the step is still where it was.
    expect(ok(await procedurePending(root, { run: 'i1' }))).toMatchObject({ pending: 0 })
    expect(ok(await procedurePending(root, { run: 'i1' })).requests).toEqual([])
    expect(ok(await procedureState(root, { run: 'i1' })).state.currentStep).toBe('ask')
  })

  it('completes the step in one go when the saved console file is imported next', async () => {
    const seq = await startIntake()
    await writeFile(join(root, 'domaiNN_console.html'), await exportConsole(root), 'utf-8')
    const text = pastedChangeset([
      fillChange,
      pastedStepRequest('fb-002', 'q-001', { action: 'complete', step: 'ask', base_seq: seq }),
    ])
    ok(await importConsole(root, { changeset: text, apply: true, consume: true }))

    const file = await savedConsole([fillDraft, requestDraft(seq)])
    const res = ok(await importConsole(root, { path: file, apply: true, consume: true }))
    expect(res.duplicates).toBe(0)
    expect(res.requests).toEqual([
      expect.objectContaining({ run: 'i1', request: 'q-001', status: 'done' }),
    ])
    const state = ok(await procedureState(root, { run: 'i1' }))
    expect(state.state.steps['ask']).toMatchObject({ status: 'done' })
    expect(state.state.artifacts['profile']).toMatchObject({ status: 'validated', step: 'ask' })
  })

  it('says the step stays open when the saved file carries the fields but not the request', async () => {
    const seq = await startIntake()
    await writeFile(join(root, 'domaiNN_console.html'), await exportConsole(root), 'utf-8')
    const text = pastedChangeset([
      fillChange,
      pastedStepRequest('fb-002', 'q-001', { action: 'complete', step: 'ask', base_seq: seq }),
    ])
    const held = ok(await importConsole(root, { changeset: text, apply: true, consume: true }))
    expect(held['held_requests']).toHaveLength(1)

    // The runner kept nothing of the held request: a saved console without it applies the fields only.
    const file = await savedConsole([fillDraft])
    const res = ok(await importConsole(root, { path: file, apply: true, consume: true }))
    expect(res.requests).toEqual([])
    const state = ok(await procedureState(root, { run: 'i1' }))
    expect(state.state.currentStep).toBe('ask')
    expect(state.state.steps['ask']).not.toMatchObject({ status: 'done' })
    const notice = (res['next_steps'] as { notice: string }).notice
    expect(notice).toContain('all its fields')
    expect(notice).toContain('not completed')
    expect(notice).toContain('Mark as done')
    ok(await procedurePending(root, { run: 'i1' }))
  })

  it('applies a paste whose requests need no fills exactly as before', async () => {
    ok(await procedureStart(root, { procedure: 'review', params: { doc: 'spec' }, run: 'r1' }))
    ok(await procedureRecord(root, { run: 'r1', action: 'start' }))
    const seq = ok(await procedureState(root, { run: 'r1' })).seq
    await writeFile(join(root, 'domaiNN_console.html'), await exportConsole(root), 'utf-8')
    const text = pastedChangeset([
      fillChange,
      pastedStepRequest('fb-002', 'q-001', {
        action: 'complete',
        step: 'draft',
        base_seq: seq,
        requested_outputs: JSON.stringify({ 'draft-doc': { text: 'Brief from the person' } }),
      }).replace('i1@Step Request', 'r1@Step Request'),
    ])
    const res = ok(await importConsole(root, { changeset: text, apply: true, consume: true }))
    expect(Object.hasOwn(res, 'held_requests')).toBe(false)
    expect(res['skipped_model_changes']).toHaveLength(1)
    expect(res.requests).toEqual([
      expect.objectContaining({ run: 'r1', request: 'q-001', status: 'done' }),
    ])
  })

  it('applies the request when the fields already hold a value', async () => {
    const seq = await startIntake()
    const written = await writeProposedChangeset(root, {
      changes: [
        { op: 'update_field', target: 'i1@channel-profile&rev', to: 'r9', evidence: 'decision' },
      ] as never,
      title: 'fill',
      author: 'ana',
      authorKind: 'agent',
      atomic: true,
    })
    expect((await applyChange(root, written.path)).success).toBe(true)
    await writeFile(join(root, 'domaiNN_console.html'), await exportConsole(root), 'utf-8')
    const text = pastedChangeset([
      fillChange,
      pastedStepRequest('fb-002', 'q-001', { action: 'complete', step: 'ask', base_seq: seq }),
    ])
    const res = ok(await importConsole(root, { changeset: text, apply: true, consume: true }))
    expect(Object.hasOwn(res, 'held_requests')).toBe(false)
    expect(res.requests).toEqual([
      expect.objectContaining({ run: 'i1', request: 'q-001', status: 'done' }),
    ])
  })
})
