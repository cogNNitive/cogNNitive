import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseChangeset } from '@cognnitive/nn-core'
import { procedureState } from '../src/tools/procedure-state.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { procedurePending } from '../src/tools/procedure-pending.js'
import { importConsole, runRequestsOfChangeset } from '../src/tools/import-console.js'
import { dispatchTool, toolDefinitions } from '../src/server.js'
import { carryMetaSpecs } from './helpers/core-blueprints'

/**
 * `import_console`: the domain owner's agent turns a console HTML the recipient saved
 * ("Save Snapshot") into a changeset, applies it, consumes the Step Requests it carried and
 * starts the runs it asked for. The console here is a real export of the scratch domaiNN
 * (the shared `writeConsole`), with its `nn-drafts` slot filled the way Save Snapshot does.
 */

const SLOW = { timeout: 180_000 }

const REPO = join(import.meta.dirname!, '..', '..', '..', '..')
const FIXTURE = join(import.meta.dirname!, 'fixtures', 'procedure-runner')
const CONSOLE_DIR = join(REPO, 'iNNfo', 'specs', 'bluepriNNts', 'console')
const RUNS_SPEC = join(REPO, 'iNNfo', 'specs', 'bluepriNNts', 'runs', 'spec_NN.md')
const PROCEDURES_SPEC = join(REPO, 'iNNfo', 'specs', 'bluepriNNts', 'procedures', 'spec_NN.md')
const req = createRequire(import.meta.url)

const scratch: string[] = []
let root: string
/** A folder outside the domaiNN, where the recipient's saved file lands. */
let inbox: string

function makeDomain(prefix: string): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  scratch.push(dir)
  cpSync(FIXTURE, dir, { recursive: true })
  mkdirSync(join(dir, 'specs', 'bluepriNNts', 'runs'), { recursive: true })
  cpSync(RUNS_SPEC, join(dir, 'specs', 'bluepriNNts', 'runs', 'spec_NN.md'))
  carryMetaSpecs(dir, RUNS_SPEC)
  return dir
}

beforeEach(() => {
  root = makeDomain('nn-import-console-')
  inbox = realpathSync(mkdtempSync(join(tmpdir(), 'nn-import-inbox-')))
  scratch.push(inbox)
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

/** Every file of a folder with its content, for "writes nothing" checks. */
async function snapshot(dir: string, base = ''): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name === '.cache' || e.name === '.global' || e.name === '.skills') continue
    const rel = base ? `${base}/${e.name}` : e.name
    if (e.isDirectory()) Object.assign(out, await snapshot(join(dir, e.name), rel))
    else out[rel] = await readFile(join(dir, e.name), 'utf-8')
  }
  return out
}

/** Exports the domain console of `domain` with the shared writer and returns its HTML. */
async function exportConsole(domain: string): Promise<string> {
  const mod = (await import(pathToFileURL(join(REPO, 'scripts', 'export-console.mjs')).href)) as {
    writeConsole: (o: Record<string, unknown>) => Promise<{ path: string }>
  }
  const written = await mod.writeConsole({ rootDir: domain, scope: 'domain', open: false })
  return readFile(written.path, 'utf-8')
}

/** What Save Snapshot leaves in the file: the drafts and UI state as plain JSON. */
function saveSnapshot(html: string, drafts: unknown[], reviewer: string | null): string {
  const slot = JSON.stringify({
    drafts,
    uiState: {
      activeTab: 'procedures',
      searchQuery: '',
      ...(reviewer ? { reviewer } : {}),
      savedAt: '2026-11-23T10:00:00.000Z',
    },
  }).replace(/</g, '\\u003c')
  return html.replace(
    /<script type="application\/json" id="nn-drafts">[\s\S]*?<\/script>/,
    () => `<script type="application/json" id="nn-drafts">${slot}</script>`,
  )
}

/** A Step Request draft exactly as the procedure stepper proposes it (`runRequest`). */
function requestDraft(id: string, run: string, name: string, fields: Record<string, unknown>) {
  return {
    id,
    element_id: '',
    concept: 'Step Request',
    element: name,
    base_hash: '',
    kind: 'new',
    created_at: '2026-11-23T09:59:00.000Z',
    knowledge_id: run,
    element_slug: name,
    proposed: JSON.stringify({ status: 'pending', ...fields }),
  }
}

const runStartDraft = (extra: Record<string, unknown> = {}) => ({
  id: 'fb-002',
  kind: 'run_start',
  procedure: 'review',
  params: { doc: 'guide' },
  run: 'r2',
  ...extra,
})

/** A domaiNN with run r1 started at its draft step, and the saved console carrying `drafts`. */
async function savedConsole(drafts: unknown[], reviewer: string | null = 'ana'): Promise<string> {
  ok(await procedureStart(root, { procedure: 'review', params: { doc: 'spec' }, run: 'r1' }))
  ok(await procedureRecord(root, { run: 'r1', action: 'start' }))
  const html = saveSnapshot(await exportConsole(root), drafts, reviewer)
  const file = join(inbox, 'domaiNN_console (1).html')
  await writeFile(file, html, 'utf-8')
  return file
}

async function runSeq(run: string): Promise<number> {
  return ok(await procedureState(root, { run })).seq
}

/** A pasted `_changes_NN.md` as the console agent prompt carries it. */
function pastedChangeset(blocks: string[], author = 'ana'): string {
  return [
    '---',
    'spec_version: "V_0-4-0"',
    'level: 3',
    'parent_spec: { name: changes, url: "https://example.test/changes" }',
    'blueprint_version: "V_0-19-1"',
    'status: proposed',
    'title: "Review Changes: testlab Domain"',
    `author: "${author}"`,
    '---',
    '# NN index',
    '* [[Change]]',
    '# NN Change',
    ...blocks,
  ].join('\n')
}

const pastedRunRequest = (run: string) =>
  [
    '## NN Run Request: fb-001',
    'kind:: run_start',
    'procedure:: review',
    'params:: {"doc":"guide"}',
    `run:: ${run}`,
    'created_at:: 2026-11-23T09:58:00.000Z',
    '',
  ].join('\n')

const pastedStepRequest = (id: string, run: string, name: string, to: Record<string, unknown>) =>
  [
    `## NN Change: ${id}`,
    'op:: add_element',
    `target:: ${run}@Step Request`,
    'evidence:: decision',
    'concept:: Step Request',
    `name:: ${name}`,
    'author:: ana',
    `to:: ${JSON.stringify({ status: 'pending', ...to })}`,
    '',
  ].join('\n')

describe('import_console', SLOW, () => {
  describe('pasted changeset', () => {
    const pasted = () =>
      pastedChangeset([
        pastedRunRequest('local-abc'),
        pastedStepRequest('fb-003', 'local-abc', 'q-001', {
          action: 'start',
          step: 'draft',
          base_seq: 1,
        }),
        pastedStepRequest('fb-004', 'local-abc', 'q-002', {
          action: 'complete',
          step: 'draft',
          base_seq: 1,
          requested_outputs: JSON.stringify({ 'draft-doc': { text: 'Brief from the person' } }),
        }),
      ])
    const withConsole = async () =>
      writeFile(join(root, 'domaiNN_console.html'), await exportConsole(root), 'utf-8')

    it('starts the provisional run and consumes its requests like the HTML import', async () => {
      await withConsole()
      const res = ok(await importConsole(root, { changeset: pasted(), apply: true, consume: true }))
      expect(res).toMatchObject({
        source: 'pasted changeset',
        author: 'ana',
        provenance: 'unverified',
      })
      expect(res.runs_started).toEqual([expect.objectContaining({ run: 'local-abc', ok: true })])
      expect(res.requests).toEqual([
        expect.objectContaining({ run: 'local-abc', status: 'done' }),
        expect.objectContaining({ run: 'local-abc', status: 'done' }),
      ])
      expect(ok(await procedureState(root, { run: 'local-abc' })).state.currentStep).toBe('review')
      expect(
        await readFile(
          join(root, 'runs', 'local-abc', 'outputs', 'draft-doc', 'draft-doc.md'),
          'utf-8',
        ),
      ).toBe('Brief from the person')
    })

    it('carries a failure the background worker recorded earlier', async () => {
      await withConsole()
      const consolePath = join(root, 'domaiNN_console.html')
      const old = new Date(Date.now() - 60_000)
      utimesSync(consolePath, old, old)
      const dir = join(root, '.cognnitive', 'console-refresh')
      mkdirSync(dir, { recursive: true })
      writeFileSync(
        join(dir, 'done.json'),
        JSON.stringify({
          token: 1,
          runs: {},
          status: 'failed',
          error: 'writer exploded',
          at: new Date(Date.now() - 30_000).toISOString(),
        }),
      )
      const res = ok(await importConsole(root, { changeset: pasted(), apply: true, consume: true }))
      expect(res.console_warning).toContain('writer exploded')
      expect(res.next_steps.notice).toContain('writer exploded')
    })

    it('importing the same text twice starts no second run', async () => {
      await withConsole()
      ok(await importConsole(root, { changeset: pasted(), apply: true, consume: true }))
      const again = ok(
        await importConsole(root, { changeset: pasted(), apply: true, consume: true }),
      )
      expect(again.runs_started).toEqual([
        expect.objectContaining({ run: 'local-abc', already_started: true }),
      ])
      expect(again.duplicates).toBe(2)
      expect(again.requests).toEqual([
        expect.objectContaining({ status: 'duplicate' }),
        expect.objectContaining({ status: 'duplicate' }),
      ])
    })

    const modelChange =
      '## NN Change: fb-005\nop:: update_field\ntarget:: m@Concept@el@field\nfrom:: a\nto:: b\n'

    it('applies its run part and reports the model changes it did not apply', async () => {
      await withConsole()
      const text = pastedChangeset([
        pastedRunRequest('local-abc'),
        pastedStepRequest('fb-003', 'local-abc', 'q-001', {
          action: 'start',
          step: 'draft',
          base_seq: 1,
        }),
        modelChange,
      ])
      const res = ok(await importConsole(root, { changeset: text, apply: true, consume: true }))
      expect(res.runs_started).toEqual([expect.objectContaining({ run: 'local-abc', ok: true })])
      expect(res.requests).toEqual([expect.objectContaining({ run: 'local-abc', status: 'done' })])
      expect(await readFile(join(root, String(res.changeset)), 'utf-8')).not.toContain('m@Concept')
      expect(res['skipped_model_changes']).toEqual([
        { id: 'fb-005', op: 'update_field', target: 'm@Concept@el@field' },
      ])
      const notice = res.next_steps.notice
      expect(notice).toContain('1 model change')
      expect(notice).toContain('not applied')
      expect(notice).toContain('apply_change')
      expect(notice).toContain('saved console')
    })

    it('reports the skipped model changes without apply too, and imports nothing', async () => {
      await withConsole()
      const text = pastedChangeset([pastedRunRequest('local-abc'), modelChange])
      const before = await snapshot(root)
      const res = ok(await importConsole(root, { changeset: text }))
      expect(res['skipped_model_changes']).toHaveLength(1)
      expect(res.next_steps.notice).toContain('apply_change')
      expect(await snapshot(root)).toEqual(before)
    })

    it('has no skipped_model_changes key when the paste holds none', async () => {
      await withConsole()
      const res = ok(await importConsole(root, { changeset: pasted(), apply: true, consume: true }))
      expect(Object.hasOwn(res, 'skipped_model_changes')).toBe(false)
    })

    it('still refuses a changeset whose op is not a changeset op, writing nothing', async () => {
      await withConsole()
      const before = await snapshot(root)
      const text = pastedChangeset([
        pastedRunRequest('local-abc'),
        '## NN Change: fb-006\nop:: frobnicate\ntarget:: m@x\n',
      ])
      const res = await importConsole(root, { changeset: text, apply: true, consume: true })
      expect(res).toMatchObject({ ok: false, code: 'INVALID_DRAFT' })
      expect(await snapshot(root)).toEqual(before)
    })

    it('refuses path and changeset together', async () => {
      const res = await importConsole(root, { path: 'x.html', changeset: pasted() })
      expect(res).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' })
    })
  })

  it('says whose turn a started run is on, with the link to the step', async () => {
    // Started alone: the first step is the agent's.
    const alone = await savedConsole([runStartDraft()])
    const first = ok(await importConsole(root, { path: alone, apply: true, consume: true }))
    expect(first.runs_started).toEqual([
      expect.objectContaining({ run: 'r2', turn: 'agent', step: 'Draft' }),
    ])
    const agentLine = first.next_steps.notice.split('\n').find((l) => l.includes('Run r2'))!
    expect(agentLine).toContain("agent's turn")
    expect(agentLine).toContain('focus=r2&')
    expect(agentLine).toContain('step=draft')
    expect(agentLine).not.toContain("person's turn")

    // Started with the person's answers: the turn is now the person's, on the decision step.
    const withAnswers = join(inbox, 'domaiNN_console (2).html')
    await writeFile(
      withAnswers,
      saveSnapshot(
        await exportConsole(root),
        [
          runStartDraft({ run: 'r3' }),
          requestDraft('fb-003', 'r3', 'q-001', { action: 'start', step: 'draft', base_seq: 1 }),
          requestDraft('fb-004', 'r3', 'q-002', {
            action: 'complete',
            step: 'draft',
            base_seq: 1,
            requested_outputs: JSON.stringify({ 'draft-doc': { text: 'Brief from the person' } }),
          }),
        ],
        'ana',
      ),
    )
    const second = ok(await importConsole(root, { path: withAnswers, apply: true, consume: true }))
    expect(second.runs_started).toEqual([
      expect.objectContaining({ run: 'r3', turn: 'person', step: 'Review' }),
    ])
    const personLine = second.next_steps.notice.split('\n').find((l) => l.includes('Run r3'))!
    expect(personLine).toContain("person's turn")
    expect(personLine).toContain('step=review')
    expect(personLine).toContain('focus=r3&')
  })

  it('starts a provisional run before importing its first human request and replays safely', async () => {
    const file = await savedConsole([
      runStartDraft(),
      requestDraft('fb-003', 'r2', 'q-001', { action: 'start', step: 'draft', base_seq: 1 }),
      requestDraft('fb-004', 'r2', 'q-002', {
        action: 'complete',
        step: 'draft',
        base_seq: 1,
        requested_outputs: JSON.stringify({ 'draft-doc': { text: 'Brief from the person' } }),
      }),
    ])
    const first = ok(await importConsole(root, { path: file, apply: true, consume: true }))
    expect(first.runs_started).toEqual([expect.objectContaining({ run: 'r2', ok: true })])
    expect(first.requests).toEqual([
      expect.objectContaining({ run: 'r2', status: 'done' }),
      expect.objectContaining({ run: 'r2', status: 'done' }),
    ])
    expect(ok(await procedureState(root, { run: 'r2' })).state.currentStep).toBe('review')
    expect(
      await readFile(join(root, 'runs', 'r2', 'outputs', 'draft-doc', 'draft-doc.md'), 'utf-8'),
    ).toBe('Brief from the person')
    const again = ok(await importConsole(root, { path: file, apply: true, consume: true }))
    expect(again.runs_started).toEqual([
      expect.objectContaining({ run: 'r2', already_started: true }),
    ])
    expect(again.requests).toEqual([
      expect.objectContaining({ run: 'r2', status: 'duplicate' }),
      expect.objectContaining({ run: 'r2', status: 'duplicate' }),
    ])
  })
  it('reads the domaiNN console itself when path is omitted', async () => {
    // A save writes the console file the person opened, in place, so the domain's own
    // console is the source: "the document is updated, import the changes" needs no path.
    const file = join(root, 'domaiNN_console.html')
    await writeFile(
      file,
      saveSnapshot(await exportConsole(root), [runStartDraft()], 'ana'),
      'utf-8',
    )

    const res = ok(await importConsole(root, {}))
    expect(res).toMatchObject({ applied: false, author: 'ana', drafts: 1, source: file })
    expect(res.would_start).toEqual([{ procedure: 'review', params: { doc: 'guide' }, run: 'r2' }])
  })

  it('names the console to pass when the domaiNN console is missing and no path was given', async () => {
    const res = await importConsole(root, {})
    expect(res.ok).toBe(false)
    expect(res.code).toBe('CONSOLE_NOT_FOUND')
    expect(res.detail).toContain('pass path')
  })

  it('without apply writes the console changeset to changes/ and reports the runs it would start', async () => {
    const file = await savedConsole([])
    const seq = await runSeq('r1')
    // Rewrite the saved file now that the seq is known.
    await writeFile(
      file,
      saveSnapshot(
        await readFile(file, 'utf-8'),
        [
          requestDraft('fb-001', 'r1', 'q-001', {
            action: 'complete',
            step: 'draft',
            base_seq: seq,
          }),
          runStartDraft(),
        ],
        'ana',
      ),
    )
    const before = await snapshot(join(root, 'runs'))

    const res = ok(await importConsole(root, { path: file }))
    expect(res).toMatchObject({ applied: false, author: 'ana', drafts: 2 })
    const changeset = res.changeset as string
    expect(changeset).toMatch(/^changes\/.+_ana_.+_changes_NN\.md$/)
    const text = await readFile(join(root, changeset), 'utf-8')
    const doc = parseChangeset(text)
    // The run request is not a change: only the Step Request row is.
    expect(doc.changes.map((c) => c.op)).toEqual(['add_element'])
    expect(doc.changes[0]!.target).toBe('r1@Step Request')

    // The same bytes the console's "Download changes" composes from the same slots.
    const html = await readFile(file, 'utf-8')
    const runtime = req(join(CONSOLE_DIR, 'nn-runtime.js')) as {
      composeSavedExport: (i: unknown) => {
        ok: boolean
        changesetText: string
        changesetFilename: string
      }
    }
    const { readConsoleModel } = (await import(
      pathToFileURL(join(REPO, 'scripts', 'export-console.mjs')).href
    )) as { readConsoleModel: (h: string) => { meta: unknown } }
    const slot = JSON.parse(
      /<script type="application\/json" id="nn-drafts">([\s\S]*?)<\/script>/.exec(html)![1]!,
    )
    const composed = runtime.composeSavedExport({
      meta: readConsoleModel(html).meta,
      drafts: slot.drafts,
      reviewer: 'ana',
      exportedAt: slot.uiState.savedAt,
    })
    expect(composed.ok).toBe(true)
    expect(text).toBe(composed.changesetText)
    expect(changeset).toBe(`changes/${composed.changesetFilename}`)

    // Nothing was applied or started.
    expect(res.would_start).toEqual([{ procedure: 'review', params: { doc: 'guide' }, run: 'r2' }])
    expect(res.requests).toEqual([])
    expect(res.runs_started).toEqual([])
    expect(await snapshot(join(root, 'runs'))).toEqual(before)
    expect(ok(await procedurePending(root, { run: 'r1' })).requests).toEqual([])
    expect(res.next_steps).toMatchObject({ approve: { tool: 'import_console' } })
  })

  it('with apply and consume applies the changeset, consumes the request and starts the run', async () => {
    const file = await savedConsole([])
    const seq = await runSeq('r1')
    await writeFile(
      file,
      saveSnapshot(
        await readFile(file, 'utf-8'),
        [
          requestDraft('fb-001', 'r1', 'q-001', {
            action: 'complete',
            step: 'draft',
            base_seq: seq,
          }),
          runStartDraft(),
        ],
        'ana',
      ),
    )

    const res = ok(await importConsole(root, { path: file, apply: true, consume: true }))
    expect(res).toMatchObject({ applied: true, applied_count: 1 })
    expect(res.requests).toEqual([
      expect.objectContaining({ run: 'r1', request: 'q-001', status: 'done' }),
    ])
    expect(res.runs_started).toEqual([
      expect.objectContaining({ procedure: 'review', run: 'r2', ok: true }),
    ])
    // The request was consumed: the step moved and the queue is empty.
    const r1 = ok(await procedureState(root, { run: 'r1' }))
    expect(r1.state.steps['draft']).toMatchObject({ status: 'done' })
    expect(ok(await procedurePending(root, { run: 'r1' }))).toMatchObject({ pending: 0 })
    // The run the person asked for exists, with the reviewer as its actor.
    const r2 = ok(await procedureState(root, { run: 'r2' }))
    expect(r2.params).toMatchObject({ doc: 'guide' })
    expect(existsSync(join(root, 'runs', 'r2'))).toBe(true)
    const csText = await readFile(join(root, res.changeset as string), 'utf-8')
    expect(csText).toMatch(/^status: applied$/m)
  })

  it('imports an element-scoped field edit: the saved console holds the element it targets', async () => {
    const edit = {
      id: 'fb-010',
      kind: 'edit',
      concept: 'Step',
      element_id: 'review_procedures@publish',
      element_slug: 'publish',
      element: 'Publish',
      field: 'executor',
      proposed: 'human',
      base_hash: '',
      created_at: '2026-11-23T09:59:00.000Z',
    }
    // Applying a field edit needs the bluepriNNt that owns the model's write policy.
    mkdirSync(join(root, 'specs', 'bluepriNNts', 'procedures'), { recursive: true })
    cpSync(PROCEDURES_SPEC, join(root, 'specs', 'bluepriNNts', 'procedures', 'spec_NN.md'))
    carryMetaSpecs(root, PROCEDURES_SPEC)
    const file = await savedConsole([edit])
    const res = ok(await importConsole(root, { path: file, apply: true, consume: true }))
    expect(res).toMatchObject({ applied: true, applied_count: 1 })
    const doc = await readFile(join(root, 'procedures', 'review_procedures_NN.md'), 'utf-8')
    expect(doc).toMatch(
      /### NN Step: Publish\r?\nslug:: publish\r?\nstep_type:: task\r?\nexecutor:: human/,
    )
  })

  it('starts a requested run under the run and step that called it', async () => {
    const file = await savedConsole([runStartDraft({ caller: 'r1@draft' })])
    const res = ok(await importConsole(root, { path: file, apply: true, consume: true }))
    expect(res.runs_started).toEqual([expect.objectContaining({ run: 'r2', ok: true })])
    expect(ok(await procedureState(root, { run: 'r2' })).caller).toBe('r1@draft')
  })

  it('refuses a run request whose caller is not a run@step address, writing nothing', async () => {
    const file = await savedConsole([runStartDraft({ caller: 'r1' })])
    const before = await snapshot(root)
    const res = await importConsole(root, { path: file, apply: true, consume: true })
    expect(res).toMatchObject({ ok: false, code: 'INVALID_DRAFT' })
    expect(await snapshot(root)).toEqual(before)
  })

  it('reports a request whose step moved since it was made as stale', async () => {
    const file = await savedConsole([])
    const seq = await runSeq('r1')
    await writeFile(
      file,
      saveSnapshot(
        await readFile(file, 'utf-8'),
        [
          requestDraft('fb-001', 'r1', 'q-001', {
            action: 'complete',
            step: 'draft',
            base_seq: seq,
          }),
        ],
        'ana',
      ),
    )
    // Someone completed the step by hand after the console was sent.
    ok(await procedureRecord(root, { run: 'r1', action: 'complete' }))

    const res = ok(await importConsole(root, { path: file, apply: true, consume: true }))
    expect(res.requests).toEqual([
      expect.objectContaining({ run: 'r1', request: 'q-001', status: 'stale' }),
    ])
    expect((await procedurePending(root, { run: 'r1' })) as Result).toMatchObject({ pending: 0 })
  })

  it('puts the runner reason of a stale request in the import notice', async () => {
    const file = await savedConsole([])
    const seq = await runSeq('r1')
    await writeFile(
      file,
      saveSnapshot(
        await readFile(file, 'utf-8'),
        [
          requestDraft('fb-001', 'r1', 'q-001', {
            action: 'complete',
            step: 'draft',
            base_seq: seq,
          }),
        ],
        'ana',
      ),
    )
    ok(await procedureRecord(root, { run: 'r1', action: 'complete' }))
    const res = ok(await importConsole(root, { path: file, apply: true, consume: true }))
    expect(res.next_steps.notice).toContain('q-001')
    expect(res.next_steps.notice).toContain('stale')
    expect(res.next_steps.notice).toContain(
      'is done now, so this complete request no longer applies',
    )
    expect(res.next_steps.notice).not.toContain('moved to status')
  })

  it('says the run is paused, and who paused it, when that rejected a request', async () => {
    const file = await savedConsole([])
    const seq = await runSeq('r1')
    await writeFile(
      file,
      saveSnapshot(
        await readFile(file, 'utf-8'),
        [
          requestDraft('fb-001', 'r1', 'q-001', {
            action: 'complete',
            step: 'draft',
            base_seq: seq,
          }),
        ],
        'ana',
      ),
    )
    ok(await procedureRecord(root, { run: 'r1', action: 'pause', actor: 'bruno' }))
    const res = ok(await importConsole(root, { path: file, apply: true, consume: true }))
    expect(res.requests).toEqual([
      expect.objectContaining({
        run: 'r1',
        request: 'q-001',
        status: 'rejected',
        code: 'RUN_PAUSED',
      }),
    ])
    const notice = res.next_steps.notice
    expect(notice).toContain('q-001')
    expect(notice).toContain('rejected')
    expect(notice).toContain('paused')
    expect(notice).toContain('bruno')
    expect(notice).toContain('resume')
  })

  it('applies without consuming when consume is false: the request stays pending', async () => {
    const file = await savedConsole([])
    const seq = await runSeq('r1')
    await writeFile(
      file,
      saveSnapshot(
        await readFile(file, 'utf-8'),
        [
          requestDraft('fb-001', 'r1', 'q-001', {
            action: 'complete',
            step: 'draft',
            base_seq: seq,
          }),
        ],
        'ana',
      ),
    )
    const res = ok(await importConsole(root, { path: file, apply: true }))
    expect(res.requests).toEqual([])
    expect((await procedurePending(root, { run: 'r1' })) as Result).toMatchObject({ pending: 1 })
  })

  it("vouches for a console only under this domaiNN's own secret (UP-19)", async () => {
    // A human verdict is what the seal covers: the changeset says origin: console.
    const verdict = {
      id: 'fb-001',
      kind: 'verdict',
      gate: 'script',
      target: 'r1',
      verdict: 'approved',
      reviewed_hash: 'a'.repeat(64),
    }
    const file = await savedConsole([verdict])
    const secretFile = join(root, '.cognnitive', 'console-secret')
    // The first export minted the domaiNN's secret; the changeset never carries it.
    const secret = (await readFile(secretFile, 'utf-8')).trim()
    expect(secret).toMatch(/^[0-9a-f]{64}$/)
    const res = ok(await importConsole(root, { path: file }))
    expect(res.provenance).toBe('verified')
    const text = await readFile(join(root, res.changeset as string), 'utf-8')
    expect(text).toMatch(/^origin: console$/m)
    expect(text).toMatch(/^console_seal: "[0-9a-f]{64}"$/m)
    expect(text).not.toContain(secret)

    // Rotating the secret revokes every console exported before: still a decision, not vouched.
    await writeFile(secretFile, 'f'.repeat(64) + '\n', 'utf-8')
    await rm(join(root, res.changeset as string))
    const after = ok(await importConsole(root, { path: file }))
    expect(after.provenance).toBe('unverified')
  })

  it('refuses a console of another domaiNN, writing nothing', async () => {
    const file = await savedConsole([runStartDraft()])
    const other = makeDomain('nn-import-other-')
    const before = await snapshot(other)
    expect(await importConsole(other, { path: file, apply: true })).toMatchObject({
      ok: false,
      code: 'DOMAIN_MISMATCH',
    })
    expect(await snapshot(other)).toEqual(before)
  })

  it('refuses a missing file, a page that is not a console, a missing reviewer, consume without apply and a malformed run request', async () => {
    const file = await savedConsole([runStartDraft()], null)
    const before = await snapshot(root)
    expect(await importConsole(root, { path: join(inbox, 'ghost.html') })).toMatchObject({
      ok: false,
      code: 'CONSOLE_NOT_FOUND',
    })
    const page = join(inbox, 'page.html')
    await writeFile(page, '<html><body>hello</body></html>')
    expect(await importConsole(root, { path: page })).toMatchObject({
      ok: false,
      code: 'NOT_A_CONSOLE',
    })
    expect(await importConsole(root, { path: file })).toMatchObject({
      ok: false,
      code: 'REVIEWER_REQUIRED',
    })
    expect(await importConsole(root, { path: file, consume: true, author: 'ana' })).toMatchObject({
      ok: false,
      code: 'INVALID_ARGUMENT',
    })
    await writeFile(
      file,
      saveSnapshot(await readFile(file, 'utf-8'), [runStartDraft({ procedure: '' })], 'ana'),
    )
    expect(await importConsole(root, { path: file, apply: true })).toMatchObject({
      ok: false,
      code: 'INVALID_DRAFT',
    })
    expect(await snapshot(root)).toEqual(before)
  })

  it('the author argument overrides the saved reviewer', async () => {
    const file = await savedConsole([runStartDraft()], 'ana')
    const res = ok(await importConsole(root, { path: file, author: 'luis', apply: true }))
    expect(res).toMatchObject({ author: 'luis' })
    // Only a run request: no changeset is written, the run is started.
    expect(res.changeset).toBeNull()
    expect(res.runs_started).toEqual([expect.objectContaining({ run: 'r2', ok: true })])
  })
})

describe('import_console over MCP', SLOW, () => {
  it('is registered with its schema and dispatches to the tool', async () => {
    const tool = toolDefinitions.find((t) => t.name === 'import_console')!
    expect(tool).toBeDefined()
    expect(tool.annotations?.readOnlyHint).toBe(false)
    expect(Object.keys(tool.inputSchema.properties as object).sort()).toEqual(
      ['apply', 'author', 'changeset', 'consume', 'domain', 'path'].sort(),
    )
    // `path` is optional: omitting it reads the domaiNN's own console (save in place).
    expect(tool.inputSchema.required).toBeUndefined()
    const res = await dispatchTool('import_console', {
      path: join(inbox, 'ghost.html'),
      domain: root,
    })
    expect(res.isError).toBe(true)
    expect(JSON.parse((res.content[0] as { text: string }).text)).toMatchObject({
      version: 'innfo-import-console@1',
      ok: false,
      code: 'CONSOLE_NOT_FOUND',
    })
  })
})

describe('console draft contract: run_start', () => {
  const review = req(join(CONSOLE_DIR, 'review.js')) as {
    createDraftStore: (
      s: unknown,
      id: string,
    ) => { addDraft: (d: unknown) => Record<string, unknown>; drafts: () => unknown[] }
  }
  const memory = () => {
    const map: Record<string, string> = {}
    return {
      getItem: (k: string) => map[k] ?? null,
      setItem: (k: string, v: string) => {
        map[k] = String(v)
      },
      removeItem: (k: string) => {
        delete map[k]
      },
    }
  }

  it('the draft store keeps a run_start draft with its procedure, params, run and path', () => {
    const store = review.createDraftStore(memory(), 'contract')
    const saved = store.addDraft({
      kind: 'run_start',
      procedure: 'procedures/review_procedures_NN.md',
      params: { doc: 'guide' },
      run: 'r2',
      path: 'clients/acme',
    })
    expect(saved).toMatchObject({
      kind: 'run_start',
      procedure: 'procedures/review_procedures_NN.md',
      params: { doc: 'guide' },
      run: 'r2',
      path: 'clients/acme',
    })
    expect(store.drafts()).toHaveLength(1)
  })

  it('the draft store refuses a run_start without procedure, with non-object params or a bad run slug', () => {
    const store = review.createDraftStore(memory(), 'contract')
    expect(() => store.addDraft({ kind: 'run_start', procedure: '' })).toThrow(/requires procedure/)
    expect(() => store.addDraft({ kind: 'run_start', procedure: 'review', params: 'x' })).toThrow(
      /params must be an object/,
    )
    expect(() =>
      store.addDraft({ kind: 'run_start', procedure: 'review', run: 'Bad Run' }),
    ).toThrow(/lowercase slug/)
    expect(store.drafts()).toHaveLength(0)
  })

  it('the console export emits no change for a run_start draft', () => {
    const runtime = req(join(CONSOLE_DIR, 'nn-runtime.js')) as {
      ITEM_KINDS: string[]
      composeSavedExport: (i: unknown) => { ok: boolean; changesetText: string }
    }
    expect(runtime.ITEM_KINDS).toContain('run_start')
    const composed = runtime.composeSavedExport({
      meta: { title: 't', modelId: 't', changesBlueprintVersion: 'V_0-15-0' },
      drafts: [runStartDraft()],
      reviewer: 'ana',
    })
    expect(composed.ok).toBe(true)
    expect(parseChangeset(composed.changesetText).changes).toEqual([])
  })
})

describe('run requests carried by a changeset', () => {
  it('reads a run start and a handoff from their own blocks', () => {
    const md = [
      '---',
      'status: proposed',
      '---',
      '',
      '## NN Run Request: r-01',
      'kind:: run_start',
      'procedure:: ingest-resources',
      'params:: {"folder":"sources"}',
      'run:: intake-1',
      '',
      '## NN Run Request: r-02',
      'kind:: run_handoff',
      'run:: intake-0',
      'choice:: agent',
    ].join(String.fromCharCode(10))
    const out = runRequestsOfChangeset(md)
    expect(out).toHaveLength(2)
    expect(out[0]).toMatchObject({
      kind: 'run_start',
      procedure: 'ingest-resources',
      run: 'intake-1',
    })
    expect(out[0]!['params']).toEqual({ folder: 'sources' })
    expect(out[1]).toMatchObject({ kind: 'run_handoff', run: 'intake-0', choice: 'agent' })
  })

  it('reads the caller of a run start from its block', () => {
    const md = [
      '## NN Run Request: fb-001',
      'kind:: run_start',
      'procedure:: review',
      'run:: child-1',
      'caller:: parent-1@call-step',
    ].join(String.fromCharCode(10))
    expect(runRequestsOfChangeset(md)[0]).toMatchObject({ caller: 'parent-1@call-step' })
  })

  it('ignores a changeset with no run request block', () => {
    const md = [
      '---',
      'status: proposed',
      '---',
      '',
      '## NN Change: c-01',
      'op:: update_field',
    ].join(String.fromCharCode(10))
    expect(runRequestsOfChangeset(md)).toEqual([])
  })

  it('skips a block whose kind is neither a start nor a handoff', () => {
    const md = ['## NN Run Request: r-01', 'kind:: something_else', 'procedure:: x'].join(
      String.fromCharCode(10),
    )
    expect(runRequestsOfChangeset(md)).toEqual([])
  })

  it('preserves block id and created_at so derived run ids match the console slot', () => {
    const md = [
      '## NN Run Request: fb-001',
      'kind:: run_start',
      'procedure:: review',
      'params:: {"doc":"guide"}',
      'created_at:: 2026-11-23T09:51:00.000Z',
    ].join(String.fromCharCode(10))
    expect(runRequestsOfChangeset(md)).toEqual([
      {
        id: 'fb-001',
        kind: 'run_start',
        procedure: 'review',
        params: { doc: 'guide' },
        created_at: '2026-11-23T09:51:00.000Z',
      },
    ])
  })

  it('starts a run from a direct-save changeset in changes/ and stays idempotent on replay', async () => {
    const file = await savedConsole([], 'ana')
    await mkdir(join(root, 'changes'), { recursive: true })
    await writeFile(
      join(root, 'changes', 'ws_ana_20261209T120000Z_changes_NN.md'),
      [
        '---',
        'spec_version: "V_0-4-0"',
        'level: 3',
        'parent_spec:',
        '  name: changes',
        '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"',
        'blueprint_version: "V_0-15-0"',
        'status: proposed',
        'title: "Demo"',
        'author: "ana"',
        '---',
        '',
        '# NN index',
        '',
        '* [[Change]]',
        '',
        '# NN Change',
        '',
        '## NN Run Request: run-1',
        'kind:: run_start',
        'procedure:: review',
        'params:: {"doc":"guide"}',
        'created_at:: 2026-12-09T12:00:00.000Z',
        '',
        '## NN Run Request: run-2',
        'kind:: run_start',
        'procedure:: review',
        'params:: {"doc":"explicit"}',
        'run:: direct-r2',
        '',
      ].join('\n'),
      'utf-8',
    )

    const first = ok(await importConsole(root, { path: file, apply: true }))
    expect(first.changeset).toBeNull()
    expect(first.runs_started).toHaveLength(2)
    expect(first.runs_started[0]).toMatchObject({ procedure: 'review', ok: true })
    expect(first.runs_started[0]!['already_started']).toBeUndefined()
    expect(first.runs_started[1]).toMatchObject({ procedure: 'review', run: 'direct-r2', ok: true })
    const derivedId = first.runs_started[0]!['run'] as string
    expect(existsSync(join(root, 'runs', derivedId))).toBe(true)
    expect(existsSync(join(root, 'runs', 'direct-r2'))).toBe(true)

    const again = ok(await importConsole(root, { path: file, apply: true }))
    expect(again.changeset).toBeNull()
    expect(again.runs_started).toEqual([
      { procedure: 'review', run: derivedId, ok: true, already_started: true },
      { procedure: 'review', run: 'direct-r2', ok: true, already_started: true },
    ])
  })

  it('deduplicates a run request present in both the console slot and a direct-save changeset', async () => {
    const draft = runStartDraft({
      id: 'fb-dup',
      run: undefined,
      created_at: '2026-12-09T12:05:00.000Z',
    })
    const file = await savedConsole([draft], 'ana')
    await mkdir(join(root, 'changes'), { recursive: true })
    await writeFile(
      join(root, 'changes', 'ws_ana_20261209T120500Z_changes_NN.md'),
      [
        '---',
        'spec_version: "V_0-4-0"',
        'level: 3',
        'parent_spec:',
        '  name: changes',
        '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"',
        'blueprint_version: "V_0-15-0"',
        'status: proposed',
        'title: "Demo"',
        'author: "ana"',
        '---',
        '',
        '# NN index',
        '',
        '* [[Change]]',
        '',
        '# NN Change',
        '',
        '## NN Run Request: fb-dup',
        'kind:: run_start',
        'procedure:: review',
        'params:: {"doc":"guide"}',
        'created_at:: 2026-12-09T12:05:00.000Z',
        '',
      ].join('\n'),
      'utf-8',
    )

    const res = ok(await importConsole(root, { path: file, apply: true }))
    expect(res.changeset).toBeNull()
    const runId = res.runs_started[0]!['run'] as string
    expect(res.runs_started).toEqual([
      expect.objectContaining({ procedure: 'review', run: runId, ok: true }),
      { procedure: 'review', run: runId, ok: true, already_started: true },
    ])
    const runs = (await readdir(join(root, 'runs'))).sort()
    expect(runs).toEqual(['r1', runId].sort())
  })

  it('skips run requests inside withdrawn, superseded, or rejected changesets', async () => {
    const file = await savedConsole([], 'ana')
    await mkdir(join(root, 'changes'), { recursive: true })
    await writeFile(
      join(root, 'changes', 'ws_ana_20261209T121000Z_changes_NN.md'),
      [
        '---',
        'status: withdrawn',
        '---',
        '',
        '## NN Run Request: fb-old',
        'kind:: run_start',
        'procedure:: review',
        'run:: ghost-run',
        '',
      ].join('\n'),
      'utf-8',
    )
    const res = ok(await importConsole(root, { path: file, apply: true }))
    expect(res.runs_started).toEqual([])
    expect(existsSync(join(root, 'runs', 'ghost-run'))).toBe(false)
  })
})
