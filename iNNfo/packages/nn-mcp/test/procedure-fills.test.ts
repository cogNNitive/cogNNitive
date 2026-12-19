import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureState } from '../src/tools/procedure-state.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { procedurePending } from '../src/tools/procedure-pending.js'
import { applyChange } from '../src/tools/apply-change.js'
import { writeProposedChangeset } from '../src/tools/propose-changeset.js'
import { carryMetaSpecs } from './helpers/core-blueprints'
import { validateProcedure } from '../src/tools/validate-procedure.js'

/**
 * Two rules of the procedure contract that replace `condition::`:
 *
 * - a precondition is an `input::`: a step does not start until every artifact it reads that
 *   another step of the procedure produces is validated;
 * - `fills::` names the fields of an `element` output the step completes: the state lists them
 *   with the element address and the values they hold now, and completing the step records the
 *   element artifact once every field is filled. The values arrive as ordinary `update_field`
 *   changes, in the same changeset as the `complete` request when a console sends them.
 *
 * The `intake` fixture fills the `value` and `rev` fields of a Run Input row, the one element
 * kind every domaiNN's run model already carries.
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
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-procedure-fills-')))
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

const changesets = async (): Promise<string[]> =>
  (await readdir(join(root, 'changes'))).filter((f) => f.endsWith('_changes_NN.md'))

describe('a precondition is an input: the step does not start on an unvalidated artifact', () => {
  it(
    'refuses to start a step whose input artifact is not validated, writing nothing',
    async () => {
      ok(await procedureStart(root, { procedure: 'gated', params: { doc: 'spec' }, run: 'r1' }))
      ok(await procedureRecord(root, { run: 'r1', action: 'start' }))
      ok(
        await procedureRecord(root, {
          run: 'r1',
          action: 'artifact',
          fact: 'validated',
          field: 'draft-doc',
          value: 'spec.md',
        }),
      )
      ok(await procedureRecord(root, { run: 'r1', action: 'complete' }))
      // The producer finished, then its output went back to produced (not yet validated): `review` reads it as an input.
      ok(
        await procedureRecord(root, {
          run: 'r1',
          action: 'artifact',
          fact: 'produced',
          field: 'draft-doc',
          value: 'spec.md',
        }),
      )
      const before = await changesets()
      const refused = await procedureRecord(root, { run: 'r1', action: 'start' })
      expect(refused).toMatchObject({ ok: false, code: 'INPUT_NOT_VALIDATED', step: 'review' })
      expect(refused.inputs).toEqual([{ artifact: 'draft-doc', status: 'produced' }])
      expect(await changesets()).toEqual(before)
    },
    SLOW.timeout,
  )

  it(
    'starts the step once the input is validated again',
    async () => {
      ok(await procedureStart(root, { procedure: 'gated', params: { doc: 'spec' }, run: 'r2' }))
      ok(await procedureRecord(root, { run: 'r2', action: 'start' }))
      ok(
        await procedureRecord(root, {
          run: 'r2',
          action: 'artifact',
          fact: 'validated',
          field: 'draft-doc',
          value: 'spec.md',
        }),
      )
      ok(await procedureRecord(root, { run: 'r2', action: 'complete' }))
      const started = ok(await procedureRecord(root, { run: 'r2', action: 'start' }))
      expect(started.state.steps['review']).toMatchObject({ status: 'active' })
    },
    SLOW.timeout,
  )
})

describe('fills: the fields of an element artifact the step completes', () => {
  /** Run i1 of `intake`, its row `channel-profile` written with a value and no rev. */
  async function startIntake(): Promise<void> {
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
  }

  /** What the console sends: field drafts and the `complete` request, one changeset. */
  async function send(changes: Array<Record<string, string>>): Promise<void> {
    const written = await writeProposedChangeset(root, {
      changes: changes.map((c) => ({ ...c, evidence: 'decision' })) as never,
      title: 'send',
      author: 'ana',
      authorKind: 'agent',
      atomic: true,
    })
    const applied = await applyChange(root, written.path)
    if (!applied.success) throw new Error(JSON.stringify(applied.errors))
  }

  it(
    'lists the fields of the current step with the element address and what they hold now',
    async () => {
      await startIntake()
      const state = ok(await procedureState(root, { run: 'i1' }))
      expect(state.step).toMatchObject({
        slug: 'ask',
        fills: [
          {
            artifact: 'profile',
            field: 'value',
            element: 'i1@channel-profile',
            target: 'i1@channel-profile&value',
            value: 'gog',
            filled: true,
          },
          {
            artifact: 'profile',
            field: 'rev',
            element: 'i1@channel-profile',
            target: 'i1@channel-profile&rev',
            filled: false,
          },
        ],
      })
      expect((state.step as { fills: Array<{ value?: string }> }).fills[1]!.value).toBeUndefined()
    },
    SLOW.timeout,
  )

  it(
    'offers no fills on a step that declares none',
    async () => {
      ok(await procedureStart(root, { procedure: 'review', params: { doc: 'spec' }, run: 'r3' }))
      const state = ok(await procedureState(root, { run: 'r3' }))
      expect((state.step as { fills?: unknown }).fills).toBeUndefined()
    },
    SLOW.timeout,
  )

  it(
    'refuses to complete while a field is empty, naming it and writing nothing',
    async () => {
      await startIntake()
      const before = await changesets()
      const refused = await procedureRecord(root, { run: 'i1', action: 'complete' })
      expect(refused).toMatchObject({ ok: false, code: 'FILLS_INCOMPLETE', step: 'ask' })
      expect(refused.missing).toEqual([
        { artifact: 'profile', field: 'rev', target: 'i1@channel-profile&rev' },
      ])
      expect(await changesets()).toEqual(before)
      // The refusal is readable by the person it reaches: what is missing and what to do.
      const message = String(refused.detail)
      expect(message).toContain('"profile.rev" still holds no value')
      expect(message).toContain('attach or import the saved console file')
    },
    SLOW.timeout,
  )

  it(
    'completes a step once the fields are set, recording the element as its output',
    async () => {
      await startIntake()
      await send([{ op: 'update_field', target: 'i1@channel-profile&rev', to: 'r9' }])
      const done = ok(await procedureRecord(root, { run: 'i1', action: 'complete' }))
      expect(done.state.steps['ask']).toMatchObject({ status: 'done' })
      expect(done.state.artifacts['profile']).toMatchObject({
        status: 'validated',
        value: 'i1@channel-profile',
        step: 'ask',
      })
      expect(done.state.currentStep).toBe('use')
      expect(done.state.artifacts['profile']!.rev).toMatch(/\S/)
    },
    SLOW.timeout,
  )

  it(
    'applies field drafts and the complete request in ONE changeset, then the runner consumes the request',
    async () => {
      await startIntake()
      const seq = ok(await procedureState(root, { run: 'i1' })).seq
      const before = await changesets()
      await send([
        { op: 'update_field', target: 'i1@channel-profile&rev', to: 'r9' },
        {
          op: 'add_element',
          target: 'i1',
          concept: 'Step Request',
          name: 'q1',
          slug: 'q1',
          to: JSON.stringify({ status: 'pending', action: 'complete', step: 'ask', base_seq: seq }),
        },
      ])
      expect(await changesets()).toHaveLength(before.length + 1)
      const pending = ok(await procedurePending(root, { run: 'i1' }))
      expect(pending.requests.find((r) => r.id === 'q1')).toMatchObject({ status: 'pending' })

      const done = ok(await procedureRecord(root, { run: 'i1', request: 'q1' }))
      expect(done.state.steps['ask']).toMatchObject({ status: 'done' })
      expect(done.state.artifacts['profile']).toMatchObject({ status: 'validated', step: 'ask' })
    },
    SLOW.timeout,
  )

  it(
    'refuses a request whose fields the same changeset did not fill',
    async () => {
      await startIntake()
      const seq = ok(await procedureState(root, { run: 'i1' })).seq
      await send([
        {
          op: 'add_element',
          target: 'i1',
          concept: 'Step Request',
          name: 'q2',
          slug: 'q2',
          to: JSON.stringify({ status: 'pending', action: 'complete', step: 'ask', base_seq: seq }),
        },
      ])
      const refused = await procedureRecord(root, { run: 'i1', request: 'q2' })
      expect(refused).toMatchObject({ ok: false, code: 'FILLS_INCOMPLETE' })
    },
    SLOW.timeout,
  )
})

describe('validate_procedure against the procedures blueprint', () => {
  const PROCEDURES_SPEC = join(
    import.meta.dirname!,
    '..',
    '..',
    '..',
    'specs',
    'bluepriNNts',
    'procedures',
    'spec_NN.md',
  )
  const doc = (steps: string): string =>
    [
      '---',
      'level: 3',
      'parent_spec:',
      '  name: "procedures"',
      '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"',
      'knowledge_version: "V_0-1-0"',
      'title: "Branching"',
      '---',
      '',
      '# NN Procedure',
      '',
      '## NN Procedure: Branching',
      'slug:: branching',
      'short_name:: Branching',
      'category:: custom',
      'summary:: Checks that a labelled branch validates.',
      '',
      steps,
    ].join('\n')

  beforeEach(() => {
    mkdirSync(join(root, 'specs', 'bluepriNNts', 'procedures'), { recursive: true })
    cpSync(PROCEDURES_SPEC, join(root, 'specs', 'bluepriNNts', 'procedures', 'spec_NN.md'))
    carryMetaSpecs(root, PROCEDURES_SPEC)
  })

  const TAIL = [
    '### NN Step: Publish',
    'slug:: publish',
    '',
    '### NN Step: Rework',
    'slug:: rework',
  ].join('\n')

  it('accepts labelled edges: the next field holds labels, not only addresses', SLOW, async () => {
    const r = await validateProcedure(root, {
      content: doc(
        [
          '### NN Step: Review',
          'slug:: review',
          'step_type:: decision',
          'decision:: Approve?',
          'next:: [approve → @publish, decline -> @rework]',
          '',
          TAIL,
        ].join('\n'),
      ),
    })
    expect(r.errors.map((e) => e.code)).toEqual([])
    expect(r.valid).toBe(true)
  })

  it(
    'refuses a leftover condition and an unlabelled branch, and warns on a repeated field',
    SLOW,
    async () => {
      const r = await validateProcedure(root, {
        content: doc(
          [
            '### NN Step: Review',
            'slug:: review',
            'step_type:: decision',
            'decision:: Approve?',
            'decision:: Publish it?',
            'next:: [@publish, @rework]',
            '',
            '### NN Step: Publish',
            'slug:: publish',
            'condition:: outcome == approve',
            '',
            '### NN Step: Rework',
            'slug:: rework',
          ].join('\n'),
        ),
      })
      const codes = [...r.errors, ...r.warnings].map((d) => d.code)
      expect(codes).toContain('CONDITION_REMOVED')
      expect(codes).toContain('UNLABELLED_BRANCH')
      expect(codes).toContain('DUPLICATE_FIELD')
      expect(r.valid).toBe(false)
    },
  )
})
