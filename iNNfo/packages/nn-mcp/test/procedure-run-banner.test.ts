import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { procedureState } from '../src/tools/procedure-state.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { withRunConsole } from '../src/tools/procedure-console.js'
import type { ConsoleWriter } from '../src/tools/console-regeneration.js'
import { carryMetaSpecs } from './helpers/core-blueprints'

/**
 * While an agent runs a procedure, every reply must say which procedure, run and step it is
 * on, with a console deep link that opens that step: `procedure_start`, `procedure_record` and
 * `procedure_state` return a ready `banner` and `console_url`, and the writers regenerate the
 * console so the link never opens a stale state.
 */

const SLOW = { timeout: 120_000 }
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
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-run-banner-')))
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

const consoleUrlOf = (run: string, step?: string): string =>
  `${pathToFileURL(join(root, 'domaiNN_console.html')).href}#navigator&focus=${run}` +
  `&concept=Procedure%20Run&element=${run}%40${run}` +
  (step ? `&step=${step}` : '')

const startReview = () =>
  procedureStart(root, { procedure: 'review', params: { doc: 'spec' }, run: 'r1' })

describe('banner and console_url', () => {
  it(
    'procedure_start names the procedure, the run and the first step of the spine',
    SLOW,
    async () => {
      const started = ok(await startReview())
      expect(started['banner']).toBe('▶ Review · run r1 · step 1/4 Draft · open')
      expect(started['console_url']).toBe(consoleUrlOf('r1', 'draft'))
    },
  )

  it('procedure_record moves the banner to the step the walk reached', SLOW, async () => {
    ok(await startReview())
    const done = ok(await procedureRecord(root, { run: 'r1', action: 'complete' }))
    expect(done['banner']).toBe('▶ Review · run r1 · step 2/4 Review · open')
    expect(done['console_url']).toBe(consoleUrlOf('r1', 'review'))
  })

  it(
    'procedure_state reports the same banner as the writer that left the run there',
    SLOW,
    async () => {
      ok(await startReview())
      const recorded = ok(await procedureRecord(root, { run: 'r1', action: 'complete' }))
      const state = ok(await procedureState(root, { run: 'r1' }))
      expect(state['banner']).toBe(recorded['banner'])
      expect(state['console_url']).toBe(recorded['console_url'])
    },
  )

  it('shows the paused status and keeps the step', SLOW, async () => {
    ok(await startReview())
    const paused = ok(await procedureRecord(root, { run: 'r1', action: 'pause' }))
    expect(paused['banner']).toBe('▶ Review · run r1 · step 1/4 Draft · paused')
  })

  it('counts steps in spine order (walk from the start), not document order', SLOW, async () => {
    // Document order is Later, First; the spine walks First -> Later.
    await writeFile(
      join(root, 'procedures', 'spine_procedures_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "procedures_V_0-6-0"',
        '  url: "https://example.invalid/procedures/spec_NN.md"',
        'knowledge_version: "V_1-0-0"',
        'title: "Spine"',
        '---',
        '',
        '# NN Procedure',
        '',
        '## NN Procedure: Spine Walk',
        'slug:: spine-walk',
        '',
        '### NN Step: Later',
        'slug:: later',
        'step_type:: task',
        'executor:: agent',
        '',
        '### NN Step: First',
        'slug:: first',
        'step_type:: task',
        'executor:: agent',
        'next:: @later',
        '',
      ].join('\n'),
    )
    const started = ok(await procedureStart(root, { procedure: 'spine', run: 's1' }))
    expect(started['banner']).toBe('▶ Spine Walk · run s1 · step 1/2 First · open')
    const next = ok(await procedureRecord(root, { run: 's1', action: 'complete' }))
    expect(next['banner']).toBe('▶ Spine Walk · run s1 · step 2/2 Later · open')
  })

  it(
    'a closed run drops the step and shows the final status, without a step in the link',
    SLOW,
    async () => {
      ok(await startReview())
      ok(await procedureRecord(root, { run: 'r1', action: 'complete' }))
      ok(await procedureRecord(root, { run: 'r1', action: 'complete', outcome: 'approve' }))
      const closed = ok(
        await procedureRecord(root, { run: 'r1', action: 'complete', finish: 'completed' }),
      )
      expect(closed['banner']).toBe('▶ Review · run r1 · completed')
      expect(closed['console_url']).toBe(consoleUrlOf('r1'))
    },
  )
})

describe('withRunConsole', () => {
  const written: ConsoleWriter = vi.fn(async () => ({
    path: join(root ?? '', 'domaiNN_console.html'),
    status: 'written' as const,
    opened: false,
  }))

  it('regenerates the domain console once after a successful write', SLOW, async () => {
    const writer = vi.fn(written)
    const result = await withRunConsole(root, { ok: true, run: 'r1' }, { writer })
    expect(writer).toHaveBeenCalledTimes(1)
    expect(writer.mock.calls[0]![0]).toMatchObject({ rootDir: root, scope: 'domain', open: false })
    expect(result).toMatchObject({ ok: true, run: 'r1' })
    expect(result).not.toHaveProperty('console_warning')
  })

  it(
    'keeps the write and adds console_warning when the console cannot be regenerated',
    SLOW,
    async () => {
      const writer: ConsoleWriter = vi.fn(async () => {
        throw new Error('boom')
      })
      const result = await withRunConsole(root, { ok: true, run: 'r1' }, { writer })
      expect(result.ok).toBe(true)
      expect(result.console_warning).toContain('boom')
      expect(result.console_warning).toContain('regenerate_console')
    },
  )

  it('never regenerates after a refusal', SLOW, async () => {
    const writer = vi.fn(written)
    await withRunConsole(root, { ok: false, code: 'RUN_BUSY' }, { writer })
    expect(writer).not.toHaveBeenCalled()
  })
})

describe('LEGACY_EXECUTIONS_DOMAIN detail', () => {
  it(
    'proposes the two-step fix when only specs/bluepriNNts/executions/ is left',
    SLOW,
    async () => {
      mkdirSync(join(root, 'specs', 'bluepriNNts', 'executions'), { recursive: true })
      const r = await procedureState(root, { run: 'nope' })
      expect(r).toMatchObject({ ok: false, code: 'LEGACY_EXECUTIONS_DOMAIN' })
      const detail = (r as { detail: string }).detail
      expect(detail).toContain('delete specs/bluepriNNts/executions/')
      expect(detail).toContain('hydrate_blueprint blueprint_name=runs')
      expect(detail).not.toContain('migrate-domain.js')
    },
  )

  it('keeps the migration hint when executions/ holds recorded executions', SLOW, async () => {
    mkdirSync(join(root, 'executions', 'r-old'), { recursive: true })
    writeFileSync(join(root, 'executions', 'r-old', 'r-old_executions_NN.md'), '# old\n', 'utf-8')
    mkdirSync(join(root, 'specs', 'bluepriNNts', 'executions'), { recursive: true })
    const r = await procedureState(root, { run: 'r-old' })
    const detail = (r as { detail: string }).detail
    expect(detail).toContain('migrate-domain.js')
    expect(detail).not.toContain('delete specs/bluepriNNts/executions/')
  })
})
