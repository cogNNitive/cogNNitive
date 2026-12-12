import { describe, expect, it } from 'vitest'
import * as renderTemplateTool from '../src/tools/render-template.js'
import * as publishRenderTool from '../src/tools/publish-render.js'

/**
 * The argument shape both tools share, and the first refusal each makes.
 *
 * `render_template({ run, step })` and `publish_render({ run, artifact?, bump? })` keep the
 * flat `run` every other runner tool takes (`procedure_record`, `procedure_state`), so a
 * caller never nests one tool's input inside another's container.
 */

const ARGS = {
  path: 'executions/demo-run/outputs/sheet/sheet_V_1-0-0.md',
  run: 'no-such-run',
  step: 'render',
}

describe('render_template', () => {
  it('is exported as a tool handler', () => {
    expect(typeof (renderTemplateTool as Record<string, unknown>)['renderTemplate']).toBe(
      'function',
    )
  })

  it('refuses a run that does not exist', async () => {
    const result = await (
      renderTemplateTool as unknown as {
        renderTemplate(
          root: string,
          input: Record<string, unknown>,
        ): Promise<{
          ok: boolean
          code?: string
        }>
      }
    ).renderTemplate(process.cwd(), ARGS)

    expect(result.ok).toBe(false)
    expect(result.code).toBe('RUN_NOT_FOUND')
  })
})

describe('publish_render', () => {
  it('is exported as a tool handler', () => {
    expect(typeof (publishRenderTool as Record<string, unknown>)['publishRender']).toBe('function')
  })

  it('refuses a run that does not exist', async () => {
    const result = await (
      publishRenderTool as unknown as {
        publishRender(
          root: string,
          input: Record<string, unknown>,
        ): Promise<{
          ok: boolean
          code?: string
        }>
      }
    ).publishRender(process.cwd(), { run: ARGS.run, path: ARGS.path })

    expect(result.ok).toBe(false)
    expect(result.code).toBe('RUN_NOT_FOUND')
  })
})
