/** Tools that regenerate and import the domain console. */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { regenerateConsole, buildNextSteps } from '@cognnitive/nn-core/engine/console-regeneration'
import {
  noteSynchronousRegeneration,
  workerIsLive,
  settleRecordedFailure,
  refreshFailureWarning,
} from '../console-refresh.js'
import { importConsole } from '../import-console.js'
import { envelope } from '@cognnitive/nn-core'
import { ROOT_DIR, assertDomainRootForWrite, textResult, runnerResult } from './context.js'
import type { ToolEntry } from './context.js'

async function handleRegenerateConsole(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  assertDomainRootForWrite('regenerate_console', root)
  const model = typeof args.model === 'string' && args.model !== '' ? args.model : undefined
  const open = args.open === undefined ? false : Boolean(args.open)
  const lockWasLive = workerIsLive(root)
  const outcome = await regenerateConsole(root, { scope: model ? { model } : 'domain', open })
  // Only a whole-domain regeneration says anything about domaiNN_console.html and the worker's
  // export of it; a model-scoped console is a different file.
  if (!model) {
    settleRecordedFailure(root, outcome.status)
    noteSynchronousRegeneration(root, {}, lockWasLive)
  }
  const warning = refreshFailureWarning(root)
  const payload = {
    success: outcome.status !== 'failed',
    console: outcome,
    ...(warning ? { console_warning: warning } : {}),
    next_steps: buildNextSteps('regenerate', { console: outcome }),
  }
  return textResult(JSON.stringify(envelope('innfo-regenerate-console', payload), null, 2))
}

function handleImportConsole(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-import-console', (root, a) => importConsole(root, a), args, true)
}

export const regenerateConsoleEntry: ToolEntry = {
  definition: {
    name: 'regenerate_console',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    description:
      'Regenerate the domain console (or one model-scoped console); pass open: true to also open it in a browser tab. Idempotent: an up-to-date console is reported as unchanged. ' +
      'Also the retry path after an apply whose console regeneration failed. The result carries console and next_steps: you MUST relay next_steps.notice to the user. ' +
      'console.origin names the copy of the domaiNN the console on disk was exported from (root, worktree primary or linked, branch, head, dirty); an unchanged console reports the stamp it already holds.',
    inputSchema: {
      type: 'object',
      properties: {
        domain: {
          type: 'string',
          description: 'Optional domain root override (defaults to the server root).',
        },
        model: {
          type: 'string',
          description:
            'Optional model id: regenerate the console scoped to this model instead of the whole domain.',
        },
        open: {
          type: 'boolean',
          description: 'Open the regenerated console in a browser tab (default false).',
        },
      },
    },
  },
  handler: handleRegenerateConsole,
}

export const importConsoleEntry: ToolEntry = {
  definition: {
    name: 'import_console',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description:
      'Import a console HTML a person sent with the console "Send" action into this domaiNN. Sending writes the console file the person opened, in place, so the path the conversation already knows stays valid; without a path this reads the domaiNN\'s own domaiNN_console.html, and a console saved anywhere else (for example an e-mail attachment) still passes its path. ' +
      'Importing is repeatable: a Step Request the run already holds with the same content is reported as duplicate and not written again (a pending one that nobody consumed yet is consumed now), a name that exists with other content refuses the whole import with REQUEST_CONFLICT, and a run_start draft without a run id derives one from the draft, so the same saved file starts its run once (reported as already_started). Drafts of kind run_handoff ({ kind: "run_handoff", run, choice: "administrator" | "agent" }) are the final choice of the person for a COMPLETED run: with apply the choice is recorded once beside the run (runs/<run>/handoff.json, read back by procedure_state as handoff) and nothing is added to the models of the domaiNN; a run that is not completed or does not exist is refused alone (RUN_NOT_COMPLETED, RUN_NOT_FOUND), and a run already handed off differently refuses the whole import with HANDOFF_CONFLICT. ' +
      "Reads its nn-drafts slot and turns the drafts into the changeset the console runtime composes for one file (the bytes match the review dialog's change document) and writes it to changes/. " +
      'Without apply it writes only that changeset and reports the runs the person asked for (drafts of kind run_start: { kind: "run_start", procedure, params, run?, path? }). With apply it starts runs needed by their Step Requests first, applies the changeset through apply_change, and starts any other requested runs through procedure_start with the reviewer as actor. With consume it also consumes every Step Request the changeset added through procedure_record request=, reporting each as done, stale, rejected or failed. A complete request carrying requested_outputs (the deliverable a person wrote for a file output of the step) writes it privately to runs/<run>/outputs/<slug>/ and records it with the completion; a deliverable for a slug the step does not produce, a non-file output or a text over 256 KiB marks the request rejected with INVALID_OUTPUT. Duplicate detection compares requested_outputs too. The domain console is regenerated in the background once at the end, never awaited: the result carries console_regenerating: true while the worker is on it, and console_warning when an earlier background regeneration failed or none could be started. ' +
      "Instead of a file, changeset takes the pasted _changes_NN.md text of an agent prompt (NN Run Requests and Step Request additions are imported; any model change it carries is not applied and comes back as skipped_model_changes, to apply with the saved console file or apply_change; an op that is not a changeset op is INVALID_DRAFT; provenance unverified); it is read against the domaiNN's own console and is mutually exclusive with path. " +
      'The file must be a console of THIS domaiNN (its meta.domainId). Refusals write nothing: INVALID_ARGUMENT, CONSOLE_NOT_FOUND, NOT_A_CONSOLE, DOMAIN_MISMATCH, REVIEWER_REQUIRED (the file names no reviewer and no author was given), INVALID_DRAFT, REQUEST_CONFLICT, HANDOFF_CONFLICT, EXPORT_REFUSED, CHANGESET_EXISTS, CONSOLE_ASSETS_NOT_FOUND; APPLY_FAILED reports an apply refusal of the written changeset. Closing a run is never a request: ready_to_finish names each run the consumed requests brought to its end, for the agent to record procedure_record action=finish before its person can choose the handoff. Returns the changeset path, applied count, duplicates, requests consumed, runs started, handoffs, ready_to_finish and next_steps.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            "The saved console HTML, absolute (anywhere on disk) or relative to the domain root. Omitted reads the domaiNN's own domaiNN_console.html, where a console saved in place writes.",
        },
        changeset: {
          type: 'string',
          description:
            'The pasted _changes_NN.md Markdown of a console agent prompt, instead of path (not both).',
        },
        author: {
          type: 'string',
          description:
            'Who signs the changes (default the reviewer the saved console names, or the pasted changeset author)',
        },
        apply: {
          type: 'boolean',
          description: 'Apply the changeset and start the requested runs (default false)',
        },
        consume: {
          type: 'boolean',
          description: 'With apply: consume the Step Requests it added (default false)',
        },
        domain: { type: 'string', description: 'Optional domain root override' },
      },
    },
  },
  handler: handleImportConsole,
}
