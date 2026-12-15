import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FoldedRun } from '../src/tools/procedure-state.js'
import { OUTPUT_LIMIT_ENV, outputLimit, stageOutputs } from '../src/tools/run-outputs.js'

/**
 * A run's private outputs carry two kinds of deliverable: text a person wrote, and bytes a
 * render produced (a docx is a zip). JSON has no bytes, so a binary output travels as base64
 * and `binary: true` says so; without decoding it, every byte above 0x7f would be written
 * as its UTF-8 replacement and the file would open broken.
 *
 * The staged output is what the tool writes, so the bytes are asserted before they exist on
 * disk: staging is where the decision is made.
 */
const PNG_LIKE = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0xff, 0xfe, 0x80])

function folded(): FoldedRun {
  const steps = {
    render: {
      slug: 'render',
      name: 'Render',
      outputs: ['deliverable'],
      inputs: [],
      next: [],
    },
  }
  const artifacts = {
    deliverable: {
      slug: 'deliverable',
      name: 'Deliverable',
      kind: 'file' as const,
      at: 'runs/demo/outputs/deliverable/deliverable_V_1-0-0.md',
      verify: 'file:runs/demo/outputs/deliverable/deliverable_V_1-0-0.md',
      required: true,
      producers: ['render'],
    },
  }
  return {
    run: {
      id: 'demo',
      procedure: 'render-a-sheet',
      defRev: null,
      params: {},
      seq: 1,
      state: 'open',
      closed: false,
      steps: {},
      artifacts: {},
    } as never,
    graph: { steps, artifacts, diagnostics: [] } as never,
    state: {} as never,
    root: '.',
  }
}

describe('a binary output survives the private-output path', () => {
  it('decodes base64 into the exact bytes', () => {
    const staged = stageOutputs(process.cwd(), folded(), 'render', {
      deliverable: { name: 'sheet.docx', text: PNG_LIKE.toString('base64'), binary: true },
    })

    if (!('ok' in staged === false ? staged : { ok: true })) throw new Error(JSON.stringify(staged))
    const outputs = (staged as { outputs: Array<{ bytes: Buffer }> }).outputs
    expect(outputs).toHaveLength(1)
    expect([...outputs[0]!.bytes]).toEqual([...PNG_LIKE])
  })

  it('refuses a binary output whose text is not base64', () => {
    const staged = stageOutputs(process.cwd(), folded(), 'render', {
      deliverable: { text: 'PK\u0003\u0004 not base64', binary: true },
    })

    expect('ok' in staged && staged.ok === false).toBe(true)
    expect((staged as { code: string }).code).toBe('INVALID_OUTPUT')
  })

  it('reads a text output as UTF-8, byte for byte', () => {
    const staged = stageOutputs(process.cwd(), folded(), 'render', {
      deliverable: { text: 'line one\nline two — dash' },
    })

    const outputs = (staged as { outputs: Array<{ bytes: Buffer }> }).outputs
    expect(outputs[0]!.bytes.toString('utf8')).toBe('line one\nline two — dash')
  })

  it('takes a binary output up to 1 MiB and refuses one byte more', () => {
    // A docx with logos is a few hundred KiB even deflated: the 256 KiB a text may carry
    // would refuse it.
    const limit = 1024 * 1024
    const stage = (size: number) =>
      stageOutputs(process.cwd(), folded(), 'render', {
        deliverable: { text: Buffer.alloc(size, 0x61).toString('base64'), binary: true },
      })

    const atLimit = stage(limit) as { outputs?: Array<{ bytes: Buffer }> }
    expect(atLimit.outputs?.[0]?.bytes.length).toBe(limit)

    const over = stage(limit + 1) as { ok: false; code: string; limit?: number }
    expect(over).toMatchObject({ ok: false, code: 'INVALID_OUTPUT' })
  })

  it('keeps a text output at 256 KiB', () => {
    const staged = stageOutputs(process.cwd(), folded(), 'render', {
      deliverable: { text: 'a'.repeat(256 * 1024 + 1) },
    })
    expect(staged).toMatchObject({ ok: false, code: 'INVALID_OUTPUT' })
  })
})

describe('an output over its limit explains how to go on', () => {
  afterEach(() => vi.unstubAllEnvs())

  const stageBinary = (size: number) =>
    stageOutputs(process.cwd(), folded(), 'render', {
      deliverable: { text: Buffer.alloc(size, 0x61).toString('base64'), binary: true },
    })

  it('names the size, the limit and the variable that raises it, for the person to choose', () => {
    const refused = stageBinary(1024 * 1024 + 1) as { ok: false; code: string; detail: string }
    expect(refused.code).toBe('INVALID_OUTPUT')
    expect(refused.detail).toContain('1024 KiB')
    expect(refused.detail).toContain(OUTPUT_LIMIT_ENV.binary)
    expect(refused.detail).toMatch(/Tell the person/)
    expect(refused).toMatchObject({ limit: 1024 * 1024, limit_env: OUTPUT_LIMIT_ENV.binary })
  })

  it('takes a larger output once the limit is raised, and refuses past the new limit', () => {
    vi.stubEnv(OUTPUT_LIMIT_ENV.binary, String(2 * 1024 * 1024))
    const ok = stageBinary(2 * 1024 * 1024) as { outputs?: Array<{ bytes: Buffer }> }
    expect(ok.outputs?.[0]?.bytes.length).toBe(2 * 1024 * 1024)
    expect(stageBinary(2 * 1024 * 1024 + 1)).toMatchObject({ ok: false, code: 'INVALID_OUTPUT' })
  })

  it('raises the text limit on its own variable', () => {
    vi.stubEnv(OUTPUT_LIMIT_ENV.text, String(512 * 1024))
    const staged = stageOutputs(process.cwd(), folded(), 'render', {
      deliverable: { text: 'a'.repeat(300 * 1024) },
    }) as { outputs?: Array<{ bytes: Buffer }> }
    expect(staged.outputs?.[0]?.bytes.length).toBe(300 * 1024)
  })

  it('ignores a value that is not a positive integer', () => {
    for (const raw of ['', '0', '-5', 'big', '1.5', '1e6']) {
      expect(outputLimit('binary', { [OUTPUT_LIMIT_ENV.binary]: raw })).toBe(1024 * 1024)
      expect(outputLimit('text', { [OUTPUT_LIMIT_ENV.text]: raw })).toBe(256 * 1024)
    }
  })
})
