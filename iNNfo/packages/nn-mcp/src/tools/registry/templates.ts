/** Tools that render a template, publish a render and record the versions of a file. */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { renderTemplate } from '../render-template.js'
import { publishRender } from '../publish-render.js'
import { recordArtifact } from '../record-artifact.js'
import { runnerResult } from './context.js'
import type { ToolEntry } from './context.js'

function handleRenderTemplate(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-render-template', renderTemplate, args, true)
}

function handlePublishRender(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-publish-render', publishRender, args, true)
}

function handleRecordArtifact(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-record-artifact', recordArtifact, args, true)
}

export const recordArtifactEntry: ToolEntry = {
  definition: {
    name: 'record_artifact',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description:
      'Record the next version of a file an object holds in one of its type:: file fields. The bytes are written to artifacts/<model>/<element>/<field>_V_x-y-z.<ext> (first V_1-0-0), and ONE changeset records the version and moves the field to it; if it does not apply, no file is left. Four origins: template renders the Template you name, or the one the field declares (template::), against the object and notes by itself which values it read; authored takes a file you wrote, with basis naming the values it was written from; edited takes a file changed by hand (omit file when the current one was edited in place); received takes a file that came from outside, such as a signed PDF. check_domain then reports the version as outdated when one of those values changes. ' +
      'When the current version is received or edited, the new one is recorded but the field does not move: current is false and a person sets it in the console. Codes: INVALID_ARGUMENT, MODEL_NOT_FOUND, ELEMENT_NOT_FOUND, NOT_A_FILE_FIELD, NO_CURRENT_VERSION, NOTHING_CHANGED, FILE_NOT_FOUND, FILE_OUTSIDE_DOMAIN, BASIS_REQUIRED, BASIS_NOT_FOUND, TEMPLATE_REQUIRED, TEMPLATE_NOT_FOUND, APPLY_FAILED.',
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'The file field: model@element&field' },
        origin: {
          type: 'string',
          enum: ['template', 'authored', 'edited', 'received'],
          description: 'How this version came to be (template is implied by template)',
        },
        template: {
          type: 'string',
          description:
            'Template element to render, catalog@element (origin template only; default: the template the field declares)',
        },
        params: { type: 'object', description: 'Values for the {slots} in the template file path' },
        file: {
          type: 'string',
          description: 'Path of the file inside the domaiNN (other origins)',
        },
        basis: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Units an authored version was written from: model@element&field, model@element&#body or a file path; [] when none',
        },
        bump: {
          type: 'string',
          enum: ['patch', 'minor', 'major'],
          description: 'Version bump (default minor)',
        },
        evidence: {
          type: 'string',
          description: 'Citation of the change (default: the template file, or decision)',
        },
        notes: { type: 'string', description: 'Why this version exists' },
        run: {
          type: 'string',
          description:
            'The step that records it, <run-id>@<step-slug>, so its history shows the run',
        },
        domain: { type: 'string', description: 'Optional domain root override' },
      },
      required: ['target'],
    },
  },
  handler: handleRecordArtifact,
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
