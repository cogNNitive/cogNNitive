/** Tools that render a template and publish a render. */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { renderTemplate } from '../render-template.js'
import { publishRender } from '../publish-render.js'
import { runnerResult } from './context.js'
import type { ToolEntry } from './context.js'

function handleRenderTemplate(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-render-template', renderTemplate, args, true)
}

function handlePublishRender(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-publish-render', publishRender, args, true)
}

export const renderTemplateEntry: ToolEntry = {
  definition: {
    name: 'render_template',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description:
      "Render the template a run names against the instance it was started on, write the bytes to the run's private output, and record the result as the Run Artifact the step declares, all in ONE changeset applied through apply_change, so a failed commit leaves no file behind. This is a step tip, not a shell: it never spawns a command, because an engine step would refuse a template path and a DOCX is binary. The step names the file output the render lands in. " +
      'Returns the run, step and artifact, the private path, the artifact rev, the context revision the render consumed, the byte count and the changeset path. The run must be open (RUN_CLOSED refuses a closed one). Codes: INVALID_ARGUMENT, RUN_NOT_FOUND, RUN_CLOSED, UNKNOWN_STEP, TEMPLATE_NOT_FOUND, APPLY_FAILED.',
    inputSchema: {
      type: 'object',
      properties: {
        run: { type: 'string', description: 'Run id (the runs instance model id)' },
        step: {
          type: 'string',
          description: 'Slug of the step that declares the rendered output',
        },
        domain: { type: 'string', description: 'Optional domain root override' },
      },
      required: ['run', 'step'],
    },
  },
  handler: handleRenderTemplate,
}

export const publishRenderEntry: ToolEntry = {
  definition: {
    name: 'publish_render',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description:
      "Publish the render a CLOSED run had approved: copy the private file its review froze to the Artifact's `at` under the next `_V_x-y-z` name, and record it with a produce_artifact change whose evidence cites the run and the template. Approval alone copies nothing; publish is the explicit action. A closed run is the citable record: it freezes the instance address, the render sha256 and the approval, while the instance stays editable. " +
      'Returns the run, artifact, published path, version and changeset. The run must be closed first (RUN_OPEN refuses an open one). Codes: INVALID_ARGUMENT, RUN_NOT_FOUND, RUN_OPEN, ARTIFACT_NOT_FOUND, APPLY_FAILED.',
    inputSchema: {
      type: 'object',
      properties: {
        run: { type: 'string', description: 'Run id (the runs instance model id)' },
        path: {
          type: 'string',
          description: 'Optional private render to publish (default the one the review approved)',
        },
        bump: {
          type: 'string',
          enum: ['patch', 'minor', 'major'],
          description: 'Version bump for the published name (default patch)',
        },
        domain: { type: 'string', description: 'Optional domain root override' },
      },
      required: ['run'],
    },
  },
  handler: handlePublishRender,
}
