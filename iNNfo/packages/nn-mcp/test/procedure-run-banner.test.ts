import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { procedureState } from '../src/tools/procedure-state.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { createRequire } from 'node:module'
import { spineOrder } from '../src/tools/procedure-banner.js'
import { carryMetaSpecs } from './helpers/core-blueprints'

/**
 * While an agent runs a procedure, every reply must say which procedure, run and step it is
 * on, with a console deep link that opens that step: `procedure_start`, `procedure_record` and
 * `procedure_state` return a ready `banner` and `console_url`, and `procedure_state` says in
 * `console_fresh` whether the console on disk already covers the run's current state (the
 * writers refresh it in the background, see console-refresh.test.ts).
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
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
})

afterEach(() => {
  delete process.env.INNFO_CACHE_DIR
  delete process.env.INNFO_GLOBAL_DIR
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

describe('spine order', () => {
  it('matches the console spine order on a branching graph', () => {
    const graph = {
      start: 'a',
      steps: {
        a: { next: ['b', 'c'] },
        b: { next: ['d'] },
        c: { next: ['d', 'e'] },
        d: { next: [] },
        e: { next: [] },
      },
    }
    const repo = join(import.meta.dirname!, '..', '..', '..', '..')
    const req = createRequire(import.meta.url)
    const stepper = req(
      join(repo, 'iNNfo', 'specs', 'bluepriNNts', 'console', 'render-procedure-stepper.js'),
    )
    expect(spineOrder(graph as never)).toEqual(stepper.spineOrderOf(graph))
    expect(spineOrder(graph as never)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
})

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

describe('console_fresh', () => {
  it('is false until a regeneration covers the seq the run is at', SLOW, async () => {
    const started = ok(await startReview())
    const before = ok(await procedureState(root, { run: 'r1' }))
    expect(before['console_fresh']).toBe(false)
    const dir = join(root, '.cognnitive', 'console-refresh')
    mkdirSync(dir, { recursive: true })
    const seq = before['seq'] as number
    expect(seq).toBe(started['seq'])
    const done = { token: 1, runs: { r1: seq }, status: 'written', at: new Date().toISOString() }
    writeFileSync(join(dir, 'done.json'), JSON.stringify(done), 'utf-8')
    expect(ok(await procedureState(root, { run: 'r1' }))['console_fresh']).toBe(true)
    ok(await procedureRecord(root, { run: 'r1', action: 'complete' }))
    expect(ok(await procedureState(root, { run: 'r1' }))['console_fresh']).toBe(false)
  })

  it(
    'carries console_warning when the regeneration that covered the seq failed',
    SLOW,
    async () => {
      ok(await startReview())
      const { seq } = ok(await procedureState(root, { run: 'r1' })) as { seq: number }
      const dir = join(root, '.cognnitive', 'console-refresh')
      mkdirSync(dir, { recursive: true })
      const done = { token: 1, runs: { r1: seq }, status: 'failed', error: 'kaput', at: 'now' }
      writeFileSync(join(dir, 'done.json'), JSON.stringify(done), 'utf-8')
      const state = ok(await procedureState(root, { run: 'r1' }))
      expect(state['console_fresh']).toBe(false)
      expect(state['console_warning']).toContain('kaput')
    },
  )
})

describe('a failure recorded by a run-less request', () => {
  it('rides on procedure_state until a regeneration rewrites the console', SLOW, async () => {
    ok(await startReview())
    const dir = join(root, '.cognnitive', 'console-refresh')
    mkdirSync(dir, { recursive: true })
    const done = {
      token: 1,
      runs: {},
      status: 'failed',
      error: 'apply export exploded',
      at: new Date().toISOString(),
    }
    writeFileSync(join(dir, 'done.json'), JSON.stringify(done), 'utf-8')
    const state = ok(await procedureState(root, { run: 'r1' }))
    expect(state['console_warning']).toContain('apply export exploded')
    // The same failure is never reported twice when the run itself is covered by it.
    writeFileSync(
      join(dir, 'done.json'),
      JSON.stringify({ ...done, runs: { r1: state['seq'] } }),
      'utf-8',
    )
    const covered = ok(await procedureState(root, { run: 'r1' }))
    expect((covered['console_warning'] as string).match(/apply export exploded/g)).toHaveLength(1)
    writeFileSync(join(dir, 'done.json'), JSON.stringify(done), 'utf-8')
    writeFileSync(join(root, 'domaiNN_console.html'), '<html></html>', 'utf-8')
    const later = new Date(Date.now() + 5000)
    utimesSync(join(root, 'domaiNN_console.html'), later, later)
    expect(ok(await procedureState(root, { run: 'r1' }))['console_warning']).toBeUndefined()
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

describe('person turn handoff_message', () => {
  const startDeliver = () => procedureStart(root, { procedure: 'deliver', run: 'd1' })

  it('a human step returns one ready Markdown block', SLOW, async () => {
    const started = ok(await startDeliver())
    expect(started['person_turn']).toBe(true)
    const state = ok(await procedureState(root, { run: 'd1' }))
    expect(state['person_turn']).toBe(true)
    const msg = state['handoff_message'] as string
    expect(msg).toBe(
      [
        state['banner'],
        '',
        'It is your turn: **Write SOP**. Open it in the domain console:',
        '',
        '```',
        state['console_url'],
        '```',
        '',
        'The console is still refreshing: if it shows the previous step, reload it in a few seconds.',
      ].join('\n'),
    )
    expect(started['handoff_message']).toBe(msg)
  })

  it('omits the refresh sentence once the console is fresh', SLOW, async () => {
    ok(await startDeliver())
    const before = ok(await procedureState(root, { run: 'd1' }))
    const dir = join(root, '.cognnitive', 'console-refresh')
    mkdirSync(dir, { recursive: true })
    const done = { token: 1, runs: { d1: before['seq'] }, status: 'written', at: 'now' }
    writeFileSync(join(dir, 'done.json'), JSON.stringify(done), 'utf-8')
    const msg = ok(await procedureState(root, { run: 'd1' }))['handoff_message'] as string
    expect(msg).not.toContain('refreshing')
  })

  it('lists the produced file artifacts of the run as file:// bullets', SLOW, async () => {
    ok(await startDeliver())
    ok(await procedureRecord(root, { run: 'd1', action: 'start' }))
    ok(
      await procedureRecord(root, {
        run: 'd1',
        action: 'artifact',
        fact: 'produced',
        field: 'sop',
        value: 'spec.md',
      }),
    )
    const msg = ok(await procedureState(root, { run: 'd1' }))['handoff_message'] as string
    expect(msg).toContain(
      `Documents of this run:\n- SOP: ${pathToFileURL(join(root, 'spec.md')).href}`,
    )
  })

  it('an agent step carries no handoff_message', SLOW, async () => {
    const started = ok(await startReview())
    expect(started['person_turn']).toBeUndefined()
    expect(started['handoff_message']).toBeUndefined()
    const state = ok(await procedureState(root, { run: 'r1' }))
    expect(state['person_turn']).toBeUndefined()
    expect(state['handoff_message']).toBeUndefined()
  })
})
