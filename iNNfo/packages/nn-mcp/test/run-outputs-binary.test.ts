import { describe, expect, it } from 'vitest'
import type { FoldedRun } from '../src/tools/procedure-state.js'
import { stageOutputs } from '../src/tools/run-outputs.js'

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
      at: 'executions/demo/outputs/deliverable/deliverable_V_1-0-0.md',
      verify: 'file:executions/demo/outputs/deliverable/deliverable_V_1-0-0.md',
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
    const staged = stageOutputs(
      process.cwd(),
      folded(),
      'render',
      { deliverable: { name: 'sheet.docx', text: PNG_LIKE.toString('base64'), binary: true } },
    )

    if (!('ok' in staged === false ? staged : { ok: true })) throw new Error(JSON.stringify(staged))
    const outputs = (staged as { outputs: Array<{ bytes: Buffer }> }).outputs
    expect(outputs).toHaveLength(1)
    expect([...outputs[0]!.bytes]).toEqual([...PNG_LIKE])
  })

  it('refuses a binary output whose text is not base64', () => {
    const staged = stageOutputs(
      process.cwd(),
      folded(),
      'render',
      { deliverable: { text: 'PK\u0003\u0004 not base64', binary: true } },
    )

    expect('ok' in staged && staged.ok === false).toBe(true)
    expect((staged as { code: string }).code).toBe('INVALID_OUTPUT')
  })

  it('reads a text output as UTF-8, byte for byte', () => {
    const staged = stageOutputs(
      process.cwd(),
      folded(),
      'render',
      { deliverable: { text: 'line one\nline two — dash' } },
    )

    const outputs = (staged as { outputs: Array<{ bytes: Buffer }> }).outputs
    expect(outputs[0]!.bytes.toString('utf8')).toBe('line one\nline two — dash')
  })
})
