import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureState } from '../src/tools/procedure-state.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { carryMetaSpecs } from './helpers/core-blueprints'

/**
 * The `caller` header field of a run (runs V_0-11-0): `<run-id>@<step-slug>`, the Step Run row of
 * the run that called it, written once by procedure_start and never changed afterwards.
 */

const SLOW = { timeout: 120_000 }
const SPEC_REV = createHash('sha256').update('# Spec\n').digest('hex')
const CALLER = 'parent-1@draft'

const FIXTURE = join(import.meta.dirname!, 'fixtures', 'procedure-runner')
const RUNS_SPEC = join(
  import.meta.dirname!,
  '..',
  '..',
  '..',
  'specs',
  'bluepriNNts',
  'runs',
  'spec_NN.md',
)

let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-run-caller-')))
  cpSync(FIXTURE, root, { recursive: true })
  mkdirSync(join(root, 'specs', 'bluepriNNts', 'runs'), { recursive: true })
  cpSync(RUNS_SPEC, join(root, 'specs', 'bluepriNNts', 'runs', 'spec_NN.md'))
  carryMetaSpecs(root, RUNS_SPEC)
  writeFileSync(join(root, 'spec.md'), '# Spec\n', 'utf-8')
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  process.env.INNFO_GLOBAL_DIR = join(root, '.global')
  process.env.INNFO_SKILLS_DIR = join(root, '.skills')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
})

afterEach(() => {
  delete process.env.INNFO_CACHE_DIR
  delete process.env.INNFO_GLOBAL_DIR
  delete process.env.INNFO_SKILLS_DIR
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

type Result = { ok: boolean; code?: string; [key: string]: unknown }

function ok<T extends Result>(r: T): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}: ${JSON.stringify(r)}`)
  return r
}

const runPath = async (run: string): Promise<string> => {
  const dir = join(root, 'runs', run)
  const [file] = (await readdir(dir)).filter((f) => f.endsWith('_NN.md'))
  return join(dir, file!)
}

const startParent = async () =>
  ok(await procedureStart(root, { procedure: 'review', params: { doc: 'spec' }, run: 'parent-1' }))

const startRun = async (withCaller: boolean) => {
  if (withCaller) await startParent()
  ok(
    await procedureStart(root, {
      procedure: 'review',
      params: { doc: 'spec' },
      run: 'r1',
      ...(withCaller ? { caller: CALLER } : {}),
    }),
  )
}

const callerLines = async (): Promise<string[]> =>
  (await readFile(await runPath('r1'), 'utf-8')).split('\n').filter((l) => l.startsWith('caller::'))

describe('procedure_state reports the caller', () => {
  it('returns the caller as a string when the header holds one', SLOW, async () => {
    await startRun(true)
    const s = ok(await procedureState(root, { run: 'r1' }))
    expect(s['caller']).toBe(CALLER)
  })

  it('omits the caller key when the header holds none', SLOW, async () => {
    await startRun(false)
    const s = ok(await procedureState(root, { run: 'r1' }))
    expect(Object.hasOwn(s, 'caller')).toBe(false)
  })
})

describe('the caller never changes after the start', () => {
  it('a rebase keeps the caller', SLOW, async () => {
    await startRun(true)
    const doc = join(root, 'procedures', 'review_procedures_NN.md')
    const grown = (await readFile(doc, 'utf-8')).replace(
      'knowledge_version: "V_1-0-0"',
      'knowledge_version: "V_1-1-0"',
    )
    await writeFile(
      doc,
      `${grown}\n## NN Step: Archive\nslug:: archive\nstep_type:: task\nexecutor:: agent\n`,
    )
    ok(await procedureRecord(root, { run: 'r1', action: 'rebase' }))
    expect(await callerLines()).toEqual([`caller:: ${CALLER}`])
  })

  it('cancel keeps the caller', SLOW, async () => {
    await startRun(true)
    ok(await procedureRecord(root, { run: 'r1', action: 'cancel' }))
    expect(await callerLines()).toEqual([`caller:: ${CALLER}`])
  })

  it('finish keeps the caller', SLOW, async () => {
    await startRun(true)
    const rec = async (args: Record<string, unknown>) =>
      ok(await procedureRecord(root, { run: 'r1', ...args }))
    await rec({ action: 'start' })
    await rec({
      action: 'artifact',
      fact: 'validated',
      field: 'draft-doc',
      value: 'spec.md',
      rev: SPEC_REV,
    })
    await rec({ action: 'complete' })
    await rec({ action: 'start' })
    await rec({ action: 'wait', value: 'human' })
    await rec({ action: 'complete', outcome: 'approve' })
    await rec({ action: 'start' })
    await rec({ action: 'complete' })
    await rec({ action: 'finish' })
    expect(await callerLines()).toEqual([`caller:: ${CALLER}`])
  })

  it('finishing a called run points back at the step that called it', SLOW, async () => {
    await startRun(true)
    const rec = async (args: Record<string, unknown>) =>
      ok(await procedureRecord(root, { run: 'r1', ...args }))
    await rec({ action: 'start' })
    await rec({
      action: 'artifact',
      fact: 'validated',
      field: 'draft-doc',
      value: 'spec.md',
      rev: SPEC_REV,
    })
    await rec({ action: 'complete' })
    await rec({ action: 'start' })
    await rec({ action: 'wait', value: 'human' })
    await rec({ action: 'complete', outcome: 'approve' })
    await rec({ action: 'start' })
    await rec({ action: 'complete' })
    const finished = await rec({ action: 'finish' })
    for (const result of [finished, ok(await procedureState(root, { run: 'r1' }))]) {
      const message = String(result['handoff_message'])
      expect(message).toContain('parent-1@draft')
      // `draft` is an agent's step: the message tells the agent to complete it, with no link
      // for a person to follow.
      expect(message).toContain('procedure_record')
      expect(message).not.toContain('focus=parent-1')
      // It is a pointer, not a person's turn: no step of this run is waiting for anyone.
      expect(Object.hasOwn(result, 'person_turn')).toBe(false)
    }
  })

  it('a completed run nobody called carries no return pointer', SLOW, async () => {
    await startRun(false)
    const rec = async (args: Record<string, unknown>) =>
      ok(await procedureRecord(root, { run: 'r1', ...args }))
    await rec({ action: 'cancel' })
    expect(Object.hasOwn(ok(await procedureState(root, { run: 'r1' })), 'handoff_message')).toBe(
      false,
    )
  })

  it('a run that had no caller still has none after cancel', SLOW, async () => {
    await startRun(false)
    ok(await procedureRecord(root, { run: 'r1', action: 'cancel' }))
    expect(await callerLines()).toEqual([])
  })
})

describe('procedure_start writes the caller', () => {
  const child = (caller: unknown) =>
    procedureStart(root, {
      procedure: 'review',
      params: { doc: 'spec' },
      run: 'r1',
      caller,
    })

  it('the new run header holds the caller', SLOW, async () => {
    await startParent()
    ok(await child(CALLER))
    expect(await callerLines()).toEqual([`caller:: ${CALLER}`])
  })

  it('refuses a malformed caller with INVALID_ARGUMENT and writes nothing', SLOW, async () => {
    await startParent()
    for (const bad of ['parent-1', 'parent-1@', '@draft', 'Parent-1@draft', 'a@b@c', 7])
      expect(await child(bad)).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' })
    await expect(stat(join(root, 'runs', 'r1'))).rejects.toThrow()
  })

  it('refuses a caller whose run does not exist with CALLER_NOT_FOUND', SLOW, async () => {
    expect(await child('ghost-1@draft')).toMatchObject({ ok: false, code: 'CALLER_NOT_FOUND' })
    await expect(stat(join(root, 'runs', 'r1'))).rejects.toThrow()
  })

  it('refuses a caller step the run has no row for with CALLER_NOT_FOUND', SLOW, async () => {
    await startParent()
    expect(await child('parent-1@ghost')).toMatchObject({ ok: false, code: 'CALLER_NOT_FOUND' })
    await expect(stat(join(root, 'runs', 'r1'))).rejects.toThrow()
  })

  it('leaves the calling run byte-identical, open or closed', SLOW, async () => {
    await startParent()
    const file = await runPath('parent-1')
    const open = await readFile(file, 'utf-8')
    ok(await child(CALLER))
    expect(await readFile(file, 'utf-8')).toBe(open)

    ok(await procedureRecord(root, { run: 'parent-1', action: 'cancel' }))
    const closed = await readFile(file, 'utf-8')
    ok(
      await procedureStart(root, {
        procedure: 'review',
        params: { doc: 'spec' },
        run: 'r2',
        caller: CALLER,
        // r1 is still open for the same step: the second call is deliberate here.
        allow_duplicate_caller: true,
      }),
    )
    expect(await readFile(file, 'utf-8')).toBe(closed)
  })
})
