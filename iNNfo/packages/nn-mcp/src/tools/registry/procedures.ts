/** Tools of the procedure runner and procedure validation. */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { validateProcedure } from '../validate-procedure.js'
import { procedureState } from '../procedure-state.js'
import { procedurePending } from '../procedure-pending.js'
import { procedureRecord, procedureStart } from '../procedure-record.js'
import { withRunConsole } from '../procedure-console.js'
import { envelope } from '@cognnitive/nn-core'
import { ROOT_DIR, textResult, errorResult, runnerResult } from './context.js'
import type { ToolEntry } from './context.js'

/**
 * The rule every runner tool repeats: while a run is active, its replies carry the procedure,
 * run and step and a console link that opens that step.
 */
const RUN_BANNER_RULE =
  "The result carries banner (one line: ▶ <Procedure title> · run <run-id> · step <n>/<total> <Step name> · <status>, with the step part dropped once the run is closed) and console_url (a file:// link that opens the run at its current step in the domain console). While a run is active, show banner and console_url at the top of EVERY reply to the person, verbatim. When a result carries handoff_message, the turn is a person's: end your reply with handoff_message verbatim and do not paraphrase or trim it. procedure_start and procedure_record do not wait for the domain console: they ask a background worker to regenerate it after the write (bursts of calls coalesce into one regeneration) and return at once with console_regenerating: true, so console_url may open the previous state for a few seconds, or minutes on a domaiNN with large sources. procedure_state reports console_fresh (true once the console on disk covers the run's current seq); until then, tell the person the console is refreshing and to reload it. When the regeneration cannot start or fails, the result or the next procedure_state carries console_warning and the write still stands (call regenerate_console to retry)."

function handleProcedureStart(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult(
    'innfo-procedure-start',
    async (root, a) => withRunConsole(root, await procedureStart(root, a)),
    args,
    true,
  )
}

function handleProcedureState(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-procedure-state', procedureState, args)
}

function handleProcedureRecord(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult(
    'innfo-procedure-record',
    async (root, a) => withRunConsole(root, await procedureRecord(root, a)),
    args,
    true,
  )
}

function handleProcedurePending(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-procedure-pending', procedurePending, args)
}

async function handleValidateProcedure(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  const result = await validateProcedure(root, {
    id: typeof args.id === 'string' ? args.id : undefined,
    path: typeof args.path === 'string' ? args.path : undefined,
    content: typeof args.content === 'string' ? args.content : undefined,
    blueprint_url: typeof args.blueprint_url === 'string' ? args.blueprint_url : undefined,
  })
  const text = JSON.stringify(envelope('innfo-validate-procedure', { ...result }), null, 2)
  return result.ok ? textResult(text) : errorResult(text)
}

export const procedureStartEntry: ToolEntry = {
  definition: {
    name: 'procedure_start',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description:
      'Start a run of a procedure. Resolves the procedure with the list_blueprint_procedures precedence (an id visible from path, a domain-relative *_procedures_NN.md path, or, when no id matches, the slug a call:: step names, read in the folder of the calling run document when caller is given and refused when several procedures carry it), applies slot defaults to params and refuses a missing required slot (MISSING_REQUIRED_SLOT) or an unknown procedure (PROCEDURE_NOT_FOUND), and refuses a procedure that declares no steps (PROCEDURE_NOT_IMPLEMENTED). A run always walks a whole procedure document. ' +
      'Creates the run as a runs instance model (runs/<run>/) with its header (procedure, def_rev pinned to the procedure knowledge_version, params) and its started event, in ONE changeset applied through apply_change. ' +
      'Other codes: INVALID_ARGUMENT for a malformed caller, CALLER_NOT_FOUND (the calling run or its Step Run row does not exist; nothing is written), DUPLICATE_CALLER (the caller step already has an open called run of this procedure; pass allow_duplicate_caller to override), OBJECT_REQUIRED (a receives:: object is missing; pass objects), UNKNOWN_OBJECT, OBJECT_NOT_FOUND, OBJECT_CONCEPT_MISMATCH, RUNS_OUTDATED (the runs bluepriNNt of the domaiNN does not know Run Object yet), RUN_EXISTS, RUNS_NOT_INSTALLED (the domaiNN does not carry specs/bluepriNNts/runs/spec_NN.md; install it with hydrate_blueprint blueprint_name=runs), LEGACY_EXECUTIONS_DOMAIN, LEGACY_WORK_STEP, INVALID_ARGUMENT, APPLY_FAILED. Returns the run id and its folded state. ' +
      RUN_BANNER_RULE,
    inputSchema: {
      type: 'object',
      properties: {
        procedure: {
          type: 'string',
          description: 'Procedure id (e.g. review) or domain-relative procedure document path',
        },
        params: { type: 'object', description: 'Run parameters: slot name -> value' },
        objects: {
          type: 'object',
          description:
            'The objects the run works on: name -> model@element. Required for every name the procedure lists under receives::; one it creates is given when its step completes.',
        },
        run: {
          type: 'string',
          description: 'Optional run id, a lowercase slug (default <procedure>-<UTC stamp>)',
        },
        actor: { type: 'string', description: 'Who starts the run (default agent)' },
        caller: {
          type: 'string',
          description:
            'Optional <run-id>@<step-slug>: the Step Run row of the run whose step called this procedure. Written to the new run header only; the calling run is never written. Refused with DUPLICATE_CALLER while that step already has an open called run of the same procedure.',
        },
        allow_duplicate_caller: {
          type: 'boolean',
          description:
            'Start the run even though the caller step already has an open called run of this procedure (default false: DUPLICATE_CALLER).',
        },
        path: {
          type: 'string',
          description: 'Optional scope the procedure id is resolved from (default the domain root)',
        },
        domain: { type: 'string', description: 'Optional domain root override' },
      },
      required: ['procedure'],
    },
  },
  handler: handleProcedureStart,
}

export const procedureStateEntry: ToolEntry = {
  definition: {
    name: 'procedure_state',
    annotations: { readOnlyHint: true },
    description:
      'Read-only: the state of a procedure run, folded from its recorded events (nothing is stored). Returns the run header, the RunState (status, current step, path, steps, artifacts, stale, drift, crashed, canComplete), the graph diagnostics, what the current step needs (executor, decision question and command with slots substituted, input and output artifacts), the allowed next transitions with their guards, and the procedure_record actions allowed now. A step that declares call:: carries step.call ({ slug, procedure }: the called slug and the id procedure_start takes) and step.called_runs ([{ run, status }]: the runs started with this step as their caller, so a finished call is visible here). Completing a call step that has no completed called run succeeds and carries warnings [{ code: CALL_NOT_RUN, message }] in the procedure_record result. A call step that decided (it has outcome edges) and was completed with an outcome different from the one its completed called run decided for itself also succeeds and carries a warning DECISION_MISMATCH; the same fact stays readable as state.steps.<step>.decisionMismatch ({ stepOutcome, calledOutcome, calledRun }). A paused run carries state.pause ({ by, at, reason? }: who paused it, when and why; null otherwise). When every run a call step started was cancelled, step.call_hint says what to do next: start a new called run for the step (procedure_start with the same caller) and wait for it, or cancel the calling run. step.previous, when the step was entered from a completed step of the same run (absent on the first step and after a plain call step; a call step that also decided passes its outcome on), names what that step chose: { step, outcome (the outcome it reported, or the target taken on a branching step), fills ({ field: value } of its fills:: fields that hold a value), completed_by (human, agent or engine), completed_at (from the change log; procedure_state only), summary (one line: Previous step <slug>: <outcome>; filled <fields>) }. state.attempts lists every attempt of every step, oldest first, rebuilt from the change log of the run model: its number, the input revisions it consumed, its failure and its actor (procedure_record responses leave it empty). When a person chose what to do with a completed run (import_console records it), "handoff" carries the choice, who recorded it and when. ' +
      'The actions are exactly the ones procedure_record accepts: a drifted run advertises only rebase, input, pause or resume, cancel and finish, because drift refuses step and artifact facts until rebase. ' +
      'An active engine step is reported as crashed when its holder pid on this host is gone or outlived the longest step timeout, or, for another host, when claimed_at + timeout_ms + grace has passed. Never writes files. Codes: RUN_NOT_FOUND, PROCEDURE_NOT_FOUND, INVALID_ARGUMENT. ' +
      RUN_BANNER_RULE,
    inputSchema: {
      type: 'object',
      properties: {
        run: { type: 'string', description: 'Run id (the runs instance model id)' },
        domain: { type: 'string', description: 'Optional domain root override' },
      },
      required: ['run'],
    },
  },
  handler: handleProcedureState,
}

export const procedureRecordEntry: ToolEntry = {
  definition: {
    name: 'procedure_record',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description:
      'Record one fact of a procedure run as ONE changeset applied through apply_change (author_kind agent; engine for action run). Actions: start (step_started, attempt and frozen input revs computed), wait (value; only from a started step), complete (outcome; next is taken when one transition holds, else AMBIGUOUS_TRANSITION with the allowed transitions; a current step that is pending, failed or reopened is claimed first, with the same checks and claim facts as start, in the same changeset), fail (value), artifact (fact produced|validated|rejected, field = artifact slug, value, rev; only from a step that already started), input (field, value, rev), pause, resume, rebase (accept the current definition revision), cancel, finish (outcome completed, only when the walk can complete, or failed), and run (execute the engine step command with slots substituted, verify its file: artifacts by sha256, record the exit code). ' +
      'Every changeset guards the run header seq, so two callers that fold the same state cannot both apply: the second is refused with RUN_BUSY (also returned while another apply holds the domain write lock) and writes nothing. action=run claims the step before it spawns the command, so concurrent runs spawn it once; the claim names this server until the child exists, then the child pid. ' +
      'A Step Request a person recorded in the console (see procedure_pending) is consumed by giving its id as request instead of an action: the request names the action, step, outcome or value, and the same changeset that records the action marks it done. A complete request may carry requested_outputs, the same map as the outputs argument; outputs given together with a request are refused (INVALID_ARGUMENT), since the deliverable of a request is the one the person attached. A request made at an older base_seq whose step moved since is marked stale, and one the planner refuses is marked rejected with the reason; both marks are their own changeset and record nothing else. ' +
      'A complete may carry outputs, the private deliverables of the step: { "<artifact slug>": { "name"?: string, "text": string } }, as an object or its JSON text. Every slug must be a file output of the step being completed and every text a string of at most 256 KiB of UTF-8 (a binary output, base64 with binary: true, 1 MiB; INNFO_MAX_OUTPUT_BYTES and INNFO_MAX_BINARY_OUTPUT_BYTES in the server environment raise them), else INVALID_OUTPUT, whose detail tells the person how to go on, checked before anything is written. Each text is written to runs/<run>/outputs/<slug>/<name> (name reduced to a basename of A-Z a-z 0-9 . _ -, default <slug>.md) right before the commit and removed if it does not apply, and the same atomic changeset records the artifact validated with that path as value, its sha256 as rev and the step, so the MISSING_OUTPUT gate counts it. Nothing is written outside runs/<run>/ and changes/. ' +
      'Compact form (recommended): a run needs no separate start, artifact or finish call. complete claims a step that was not started; complete may carry artifacts, an array of { fact, field, value?, rev?, step? } planned exactly as action artifact (UNKNOWN_ARTIFACT, INVALID_ARGUMENT, STEP_NOT_STARTED and the rest refuse the whole call) and recorded before the completion so MISSING_OUTPUT sees them; and the last complete may carry finish (true or completed, or failed), which closes the run in the same changeset and refuses the whole call with CANNOT_COMPLETE or MISSING_OUTPUT when that completion does not leave the run closable. artifacts and finish travel only with a direct complete (INVALID_ARGUMENT with any other action or a request). A review run is then procedure_start, complete(draft, artifacts), complete(review, outcome), complete(publish, finish): four changesets. The separate start, artifact and finish calls keep working unchanged. ' +
      'Objects: in a procedure with receives:: or creates::, a step starts only while its objects are in the states and hold the fields it reads (OBJECT_STATE_MISMATCH, OBJECT_FIELD_EMPTY, OBJECT_NOT_BOUND), and complete moves each object to the state the step leaves in the same changeset. Pass objects with the complete of the step that creates one. Write the fields and record the files before completing (OUTPUT_EMPTY, OUTPUT_OUTDATED). OBJECT_STATE_CHANGED: somebody else moved the object, so stop and tell the person. OBJECT_STATE_REFUSED: the transition needs a person; ask them to make it in the console and complete again. An agent decision needs reason (REASON_REQUIRED). action run also takes a decision by rule (RULE_DECISION when completed by hand) and renders a file field from its template. A step with result:: completes only when the file at step.result exists (MISSING_RESULT), and one that reads it needs it there (RESULT_NOT_READY). ' +
      'A terminal event and close_model go in the same changeset. Refusals write nothing: INVALID_ACTION, INVALID_ARGUMENT, RUN_NOT_FOUND, REQUEST_NOT_FOUND, REQUEST_NOT_PENDING, REQUEST_STALE, RUN_BUSY, RUN_CLOSED, RUN_DRIFTED, RUN_PAUSED, NOT_PAUSED, NOT_DRIFTED, UNKNOWN_STEP, STEP_NOT_CURRENT, STEP_NOT_STARTED, STEP_ALREADY_STARTED, UNKNOWN_ARTIFACT, INVALID_TRANSITION, AMBIGUOUS_TRANSITION, CANNOT_COMPLETE, MISSING_OUTPUT, INVALID_OUTPUT, NOT_ENGINE_STEP; APPLY_FAILED reports an apply refusal. Returns what was recorded and the new state. ' +
      RUN_BANNER_RULE,
    inputSchema: {
      type: 'object',
      properties: {
        run: { type: 'string', description: 'Run id' },
        request: {
          type: 'string',
          description:
            'Id of a pending Step Request to consume (from procedure_pending); give it instead of action, never both',
        },
        action: {
          type: 'string',
          description: 'The fact to record; required unless request is given',
          enum: [
            'start',
            'run',
            'wait',
            'complete',
            'fail',
            'artifact',
            'input',
            'pause',
            'resume',
            'rebase',
            'cancel',
            'finish',
          ],
        },
        step: { type: 'string', description: 'Optional step slug; must be the current step' },
        outcome: {
          type: 'string',
          description: 'complete: the answer (a decision token); finish: completed or failed',
        },
        next: { type: 'string', description: 'complete: slug of the step taken' },
        objects: {
          type: 'object',
          description: 'complete: the objects the step created, name -> model@element',
        },
        fact: {
          type: 'string',
          enum: ['produced', 'validated', 'rejected'],
          description: 'artifact: which fact',
        },
        field: {
          type: 'string',
          description: 'artifact: artifact slug; input: field name or address',
        },
        value: {
          type: 'string',
          description:
            'wait: what it waits on; fail: reason; artifact/input: value; rebase: new revision',
        },
        rev: { type: 'string', description: 'artifact/input: revision of the value' },
        reason: {
          type: 'string',
          description:
            "complete: why the decision was taken, recorded on the step. pause: why the run is paused, stored with the pause (who and when are the change log's) and shown by procedure_state in state.pause and in the RUN_PAUSED refusal",
        },
        outputs: {
          type: 'object',
          description:
            'complete: the step file outputs a person wrote, { "<artifact slug>": { "name"?: string, "text": string } } (its JSON text is accepted too); each text at most 256 KiB, kept private under runs/<run>/outputs/',
        },
        artifacts: {
          type: 'array',
          items: { type: 'object' },
          description:
            'complete: artifact facts recorded in the same changeset before the completion, each { fact: produced|validated|rejected, field: artifact slug, value?, rev?, step? } with the same checks as action artifact (its JSON text is accepted too)',
        },
        finish: {
          description:
            'complete: close the run in the same changeset; true or "completed" (only when this completion lets the walk complete, else CANNOT_COMPLETE and nothing is written) or "failed"',
          oneOf: [{ type: 'boolean' }, { type: 'string', enum: ['completed', 'failed'] }],
        },
        actor: {
          type: 'string',
          description: 'Who records the fact (default agent, or engine for run)',
        },
        timeout_ms: {
          type: 'number',
          description: 'run: command timeout (default 60000, clamped to 1000..300000)',
        },
        domain: { type: 'string', description: 'Optional domain root override' },
      },
      required: ['run'],
    },
  },
  handler: handleProcedureRecord,
}

export const procedurePendingEntry: ToolEntry = {
  definition: {
    name: 'procedure_pending',
    annotations: { readOnlyHint: true },
    description:
      'Read-only: the queue of Step Request rows a person recorded in the console (runs spec, "Requests, not writes"). A request is intent, never state: it names an action (start, wait, complete or fail), the step, the run seq it was asked at (base_seq) and an optional outcome or value. Only procedure_record consumes one, and it marks it done, stale or rejected. Without a run id it lists every run of the domaiNN. Returns each request with its id, run, step, action, base_seq, status and reason, plus how many are still pending, and waiting: the open steps that wait on somebody or have a deadline, with since, due and overdue. Never writes files. Codes: INVALID_ARGUMENT, RUN_NOT_FOUND, LEGACY_EXECUTIONS_DOMAIN.',
    inputSchema: {
      type: 'object',
      properties: {
        run: {
          type: 'string',
          description: 'Optional run id; omitted lists every run in the domaiNN',
        },
        domain: { type: 'string', description: 'Optional domain root override' },
      },
    },
  },
  handler: handleProcedurePending,
}

export const validateProcedureEntry: ToolEntry = {
  definition: {
    name: 'validate_procedure',
    annotations: { readOnlyHint: true },
    description:
      'Read-only: validate a Level-3 procedures document against both its procedures blueprint and the procedure engine graph (single Procedure header, nested Step steps, explicit slugs, transitions, cycles, start/terminal steps, and declared slots). Provide path, id, or content.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Domain-relative or absolute path inside domain root',
        },
        id: { type: 'string', description: 'Procedure knowledge id (reads from disk)' },
        content: { type: 'string', description: 'Raw procedure markdown content (inline)' },
        blueprint_url: {
          type: 'string',
          description: 'Optional explicit procedures blueprint URL',
        },
        domain: { type: 'string', description: 'Optional domain root directory override' },
      },
    },
  },
  handler: handleValidateProcedure,
}
