import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import {
  DEFAULT_MAX_ATTEMPTS,
  DEFAULT_STEP_TIMEOUT_MS,
  MAX_STEP_TIMEOUT_MS,
  artifactState,
  chooseNext,
  chooseRule,
  elementLiveRev,
  fillSlots,
  formatUtcStamp,
  holderOf,
  loadChangeLog,
  parseKnowledge,
  inputSlugOf,
  procedureIdOf,
  runPauseOf,
  transitionsOf,
  slotNames,
  unresolvedSlots,
  hasLegacyExecutionsDomain,
  legacyExecutionsDetail,
} from '@cognnitive/nn-core'
import type { ChangeItem, RunState, StepRow } from '@cognnitive/nn-core'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { writeProposedChangeset } from '@cognnitive/nn-core/engine/propose-changeset'
import { findKnowledgeFile } from '@cognnitive/nn-core/engine/spec'
import { isInsideRoot } from '@cognnitive/nn-core/engine/path-guard'
import { artifactRowChange, stageOutputs, writeOutputs } from './run-outputs.js'
import { artifactFileRev, artifactPathCandidate, resolveArtifactPath } from './artifact-path.js'
import { loadDeclarations } from '@cognnitive/nn-core/engine/domain-index'
import {
  calledRunDetailsOf,
  calledRunsOf,
  decisionMismatchOfStep,
  describeRun,
  elementAddressOf,
  ARTIFACT_REPORTING,
  fail,
  foldStoredRun,
  readRun,
  resolveExternalInputRev,
  resolveProcedure,
  resolveStepCall,
  slotValuesOf,
  stepFills,
  substitute,
} from './procedure-state.js'
import type { FoldedRun, ProcedureStateResult, RecordAction, ToolError } from './procedure-state.js'
import {
  addRunObject,
  bindObjects,
  leaveObjects,
  leaveResult,
  objectLens,
  objectsArg,
  requireObjects,
  resultPathOf,
  templateWrite,
} from './run-objects.js'
import type { LeftObjects } from './run-objects.js'
import { recordArtifact } from './record-artifact.js'

/**
 * Writing side of the procedure runner (design §3.1-3.4).
 *
 * A run is a model with state: the header (`seq`, `state`), one `Step Run` row per step and
 * one `Run Artifact` row per artifact. Every call reads the model, folds it, plans one
 * changeset and applies it. The changeset is ATOMIC and holds the header's `seq: n -> n+1`
 * with `from: {seq: n}`, so a concurrent write to the same run conflicts the whole
 * changeset and is reported as `RUN_BUSY`; the caller re-reads and retries. A step
 * completion also guards the step's `status` and `attempt`, the fence against a late
 * completion from an older attempt. There is no run lock and no event log.
 */

/** Where a domain carries the `runs` bluepriNNt package. There is no URL fallback. */
const RUNS_LOCAL = 'specs/bluepriNNts/runs/spec_NN.md'
const RUN_ID = /^[a-z0-9][a-z0-9-]*$/

type Change = Omit<ChangeItem, 'id'>

/**
 * The run context every runner changeset carries (design §3.2): `<run-id>@<step-slug>`. A
 * run-wide write (pause, cancel, finish) has no step and stamps only the run id.
 */
const runContext = (run: string, step?: string): string => (step ? `${run}@${step}` : run)

/**
 * Writes one changeset and applies it. The changeset is atomic: either every change lands or
 * the file is recorded as `conflict` and nothing is written. A conflict of the header `seq`
 * guard is `RUN_BUSY`, the signal to re-read and re-plan.
 */
async function commit(
  root: string,
  changes: Change[],
  meta: { title: string; actor: string; kind: 'agent' | 'engine'; run: string },
): Promise<{ ok: true; changeset: string } | ToolError> {
  const written = await writeProposedChangeset(root, {
    changes: changes as ChangeItem[],
    title: meta.title,
    author: meta.actor,
    authorKind: meta.kind,
    run: meta.run,
    atomic: true,
  })
  let applied: Awaited<ReturnType<typeof applyChange>>
  try {
    applied = await applyChange(root, written.path)
  } catch (err) {
    // Another apply holds the domain's write lock: nothing of this changeset landed, so the
    // caller re-reads and retries exactly as after a seq conflict.
    if ((err as { code?: string }).code === 'CONCURRENT_APPLY_ACTIVE')
      return fail('RUN_BUSY', 'Another write holds the domain lock; re-read the run and retry.', {
        changeset: written.path,
      })
    throw err
  }
  if (!applied.success || (applied.errors ?? []).length > 0) {
    // The header guard is the first change of every runner changeset: when the atomic apply
    // reports this run's seq precondition as the conflicted one, another caller got there
    // first and the caller must re-read. The check names the guarded target instead of
    // matching message prose, so a reworded diagnostic cannot turn RUN_BUSY into a failure.
    const headerTarget = `${meta.run}@${meta.run}&seq`
    const busy = (applied.errors ?? []).some(
      (e) =>
        e.code === 'ATOMIC_CHANGESET_CONFLICT' &&
        typeof e.message === 'string' &&
        e.message.includes(headerTarget),
    )
    if (busy)
      return fail('RUN_BUSY', 'Another caller wrote this run; re-read its state and retry.', {
        changeset: written.path,
      })
    return fail('APPLY_FAILED', 'The run changeset was not applied.', {
      changeset: written.path,
      errors: applied.errors ?? [],
    })
  }
  return { ok: true, changeset: written.path }
}

/** The header `seq` guard every runner changeset carries first. */
const seqGuard = (run: string, seq: number): Change => ({
  op: 'update_field',
  target: `${run}@${run}&seq`,
  from: String(seq),
  to: String(seq + 1),
  evidence: 'decision',
})

const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() !== ''
    ? v.trim()
    : typeof v === 'number'
      ? String(v)
      : undefined

/* ── procedure_start ─────────────────────────────────────────── */

export interface StartResult {
  ok: true
  run: string
  procedure: string
  changeset: string
  state: RunState
  /** The run header `seq` after the start: what a console must cover to show this state. */
  seq: number
  /** One line naming the procedure, run and step: show it at the top of every reply while the run is active. */
  banner: string
  /** Absolute file:// link that opens the run's current step in the domain console. */
  console_url: string
  /** True when the turn is a person's: end the reply with handoff_message. */
  person_turn?: true
  /** Ready Markdown for the person's turn, to relay verbatim. */
  handoff_message?: string
}

/**
 * Starts a run: refuses a graph with an error diagnostic or an unresolved declared slot
 * before writing anything (design §3.1), then writes ONE atomic changeset — the model, the
 * header and one row per step and per artifact. Either the whole run exists or none of it
 * does.
 */
export async function procedureStart(
  root: string,
  args: Record<string, unknown>,
): Promise<StartResult | ToolError> {
  const ref = text(args['procedure'])
  if (!ref)
    return fail(
      'INVALID_ARGUMENT',
      'procedure must be a procedure id or a procedure document path.',
    )
  const given = args['params'] ?? {}
  if (given === null || typeof given !== 'object' || Array.isArray(given))
    return fail('INVALID_ARGUMENT', 'params must be an object of slot values.')
  if (hasLegacyExecutionsDomain(root))
    return fail('LEGACY_EXECUTIONS_DOMAIN', legacyExecutionsDetail(root))
  const callerArg = args['caller']
  const callingRun =
    typeof callerArg === 'string' && callerArg.includes('@')
      ? await readRun(root, callerArg.split('@')[0])
      : undefined
  const resolved = await resolveProcedure(
    root,
    ref,
    text(args['path']) ?? '.',
    callingRun?.ok ? callingRun.run.procedure : undefined,
  )
  if (!resolved.ok) return resolved
  const { address, slots, graph } = resolved.procedure

  // Start-time refusal (design §3.1): structural errors (including legacy `NN Work:` detection)
  // are checked before `PROCEDURE_NOT_IMPLEMENTED`, because a legacy `NN Work:` document parses
  // zero `Step` elements and must emit the actionable `LEGACY_WORK_STEP` error instead.
  const errors = graph.diagnostics.filter((d) => d.severity === 'error')
  const legacyWork = errors.find((d) => d.code === 'LEGACY_WORK_STEP')
  if (legacyWork)
    return fail('LEGACY_WORK_STEP', legacyWork.detail, { diagnostics: graph.diagnostics })

  // A procedure with no steps is declared, not implemented: it is listed, never started.
  if (Object.keys(graph.steps).length === 0)
    return fail(
      'PROCEDURE_NOT_IMPLEMENTED',
      `Procedure "${ref}" declares no steps, so it cannot be run.`,
    )

  if (errors.length > 0)
    return fail(
      'PROCEDURE_NOT_RUNNABLE',
      `Procedure "${ref}" cannot be run: ${errors.map((d) => d.code).join(', ')}.`,
      { diagnostics: graph.diagnostics },
    )

  // Slots of kind `value`, `reference`, or `address` are run parameters; `procedure` slots are filled by scopes.
  const params: Record<string, unknown> = { ...(given as Record<string, unknown>) }
  for (const slot of slots) {
    if (slot.kind === 'procedure' || params[slot.name] !== undefined) continue
    if (slot.default !== undefined) params[slot.name] = slot.default
  }
  const missing = slots
    .filter((s) => s.kind !== 'procedure' && s.required && params[s.name] === undefined)
    .map((s) => s.name)
  if (missing.length > 0)
    return fail('MISSING_REQUIRED_SLOT', `Procedure "${ref}" requires ${missing.join(', ')}.`, {
      missing,
    })
  // A declared slot the procedure declares but the run cannot fill leaves a `{name}` that
  // would be executed verbatim: refuse at start.
  const unfilled = graph.slots.filter((s) => params[s] === undefined)
  if (unfilled.length > 0)
    return fail(
      'MISSING_REQUIRED_SLOT',
      `Procedure "${ref}" declares slots ${unfilled.map((s) => `{${s}}`).join(', ')} with no value.`,
      { missing: unfilled },
    )

  // The objects it receives exist before the run does.
  const objects = objectsArg(args['objects'])
  if ('ok' in objects) return objects
  const declaredObjects = graph.objects ?? {}
  const absent = Object.values(declaredObjects).filter(
    (o) => o.mode === 'receives' && objects.given[o.name] === undefined,
  )
  if (absent.length > 0)
    return fail(
      'OBJECT_REQUIRED',
      `Procedure "${ref}" works on ${absent.map((o) => `"${o.name}" (${o.concept})`).join(', ')}; start it with objects: {"${absent[0]!.name}": "<model>@<element>"}.`,
      { missing: absent.map((o) => o.name) },
    )
  const lens = Object.keys(objects.given).length > 0 ? await objectLens(root) : undefined
  const binding = lens ? await bindObjects(lens, declaredObjects, objects.given) : { bound: {} }
  if ('ok' in binding) return binding

  const procId = resolved.procedure.calledAs ? resolved.procedure.id : procedureIdOf(ref)
  // A run id is a lowercase slug: `Run-Upper` is normalized rather than refused (UP-19).
  const run =
    text(args['run'])?.trim().toLowerCase() ??
    `${procId}-${formatUtcStamp(new Date()).toLowerCase()}`
  if (!RUN_ID.test(run)) return fail('INVALID_ARGUMENT', `run "${run}" must be a lowercase slug.`)
  let taken = existsSync(join(root, 'runs', run))
  try {
    taken ||= (await findKnowledgeFile(root, run)) !== null
  } catch {
    // An id that cannot address a model cannot collide with one.
  }
  if (taken) return fail('RUN_EXISTS', `A model "${run}" already exists.`)

  // The run that called this one: the address names its Step Run row. Nothing is written to it.
  const caller = args['caller']
  if (caller !== undefined) {
    const parts = typeof caller === 'string' ? caller.split('@') : []
    const [callerRun, callerStep] = parts
    if (parts.length !== 2 || !RUN_ID.test(callerRun!) || !RUN_ID.test(callerStep!))
      return fail('INVALID_ARGUMENT', 'caller must be a <run-id>@<step-slug> address.')
    const calling = await readRun(root, callerRun)
    if (!calling.ok && calling.code !== 'RUN_NOT_FOUND') return calling
    if (!calling.ok || calling.run.steps[callerStep!] === undefined)
      return fail(
        'CALLER_NOT_FOUND',
        `Run "${callerRun}" has no Step Run row "${callerStep}" in this domaiNN.`,
      )
    // One call, one open run: a second run of the same procedure for a step that already has a
    // live one is the duplicate a handoff written before this check used to cause. Terminal
    // runs (completed, cancelled, failed) never block a new call.
    if (args['allow_duplicate_caller'] !== true) {
      const open = (await calledRunDetailsOf(root, callerRun!, callerStep!)).filter(
        (r) => r.procedure === address && (r.status === 'open' || r.status === 'paused'),
      )
      if (open.length > 0)
        return fail(
          'DUPLICATE_CALLER',
          `Step "${callerStep}" of run "${callerRun}" already has an open called run of this procedure: ${open.map((r) => r.run).join(', ')}. Continue it with procedure_state / procedure_record, cancel it first, or pass allow_duplicate_caller: true to start another on purpose. Nothing was written.`,
          { open_runs: open.map((r) => r.run), caller: caller },
        )
    }
  }

  // add_model places a run from the declarations it resolves; without them the run would not
  // land at its `runs/{slug}/` placement, so refuse before writing anything.
  const declared = existsSync(join(root, RUNS_LOCAL))
    ? await loadDeclarations(root, { name: 'runs', url: RUNS_LOCAL })
    : null
  if (declared?.get('Procedure Run')?.mode !== 'distributed')
    return fail(
      'RUNS_NOT_INSTALLED',
      `The domaiNN does not carry the runs bluepriNNt package (${RUNS_LOCAL}). Install it with hydrate_blueprint (blueprint_name: "runs"), then start the run again.`,
      { fix: { tool: 'hydrate_blueprint', args: { blueprint_name: 'runs' } } },
    )

  const needsRunObjects =
    graph.objects !== undefined || Object.values(graph.steps).some((s) => s.result !== undefined)
  if (
    needsRunObjects &&
    !(
      parseKnowledge(await readFile(join(root, RUNS_LOCAL), 'utf-8')).elements.get(
        'Concept Definition',
      ) ?? []
    ).some((c) => c.name === 'Run Object')
  )
    return fail(
      'RUNS_OUTDATED',
      `The runs bluepriNNt of this domaiNN (${RUNS_LOCAL}) does not know Run Object. Update it with hydrate_blueprint (blueprint_name: "runs"), then start the run again.`,
      { fix: { tool: 'hydrate_blueprint', args: { blueprint_name: 'runs' } } },
    )

  const actor = text(args['actor']) ?? 'agent'
  const header: Record<string, string> = {
    procedure: address,
    params: JSON.stringify(params),
    seq: '1',
    status: 'open',
  }
  if (graph.defRev) header['def_rev'] = graph.defRev
  if (typeof caller === 'string') header['caller'] = caller

  const slotValues = Object.fromEntries(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  ) as Record<string, string>
  slotValues['run'] = run

  const seenInputs = new Set<string>()
  const externalInputChanges: Change[] = []
  for (const rawRef of graph.inputs.artifacts) {
    const slug = inputSlugOf(rawRef)
    if (!slug || seenInputs.has(slug)) continue
    seenInputs.add(slug)
    const resolved = fillSlots(rawRef, slotValues)
    const rev = resolveExternalInputRev(root, resolved)
    externalInputChanges.push({
      op: 'add_element',
      target: run,
      concept: 'Run Input',
      name: rawRef,
      slug,
      to: JSON.stringify({
        value: resolved,
        ...(rev !== undefined ? { rev } : {}),
      }),
      evidence: 'decision',
    })
  }

  const changes: Change[] = [
    {
      op: 'add_model',
      target: run,
      concept: 'Procedure Run',
      blueprint_name: 'runs',
      blueprint_url: RUNS_LOCAL,
      name: run,
      evidence: 'decision',
    },
    { op: 'set_fields', target: `${run}@${run}`, to: JSON.stringify(header), evidence: 'decision' },
    ...Object.values(graph.steps).map((def): Change => ({
      op: 'add_element',
      target: run,
      concept: 'Step Run',
      name: def.name,
      slug: def.slug,
      to: JSON.stringify({ status: 'pending', attempt: 0 }),
      evidence: 'decision',
    })),
    ...Object.values(graph.artifacts)
      .filter((art) => art.producers.length > 0)
      .map((art): Change => ({
        op: 'add_element',
        target: run,
        concept: 'Run Artifact',
        name: art.name,
        slug: art.slug,
        to: JSON.stringify({
          kind: art.kind,
          status: 'expected',
          ...(art.at !== undefined ? { value: fillSlots(art.at, slotValues) } : {}),
        }),
        evidence: 'decision',
      })),
    ...externalInputChanges,
    ...Object.entries(binding.bound).map(([name, live]) => addRunObject(run, name, lens!, live)),
  ]

  const committed = await commit(root, changes, {
    title: `Start ${run}`,
    actor,
    kind: 'agent',
    run,
  })
  if (!committed.ok) return committed
  const after = await reload(root, run)
  if (!after.ok) return after
  return {
    ok: true,
    run,
    procedure: address,
    changeset: committed.changeset,
    state: after.state,
    seq: after.seq,
    banner: after.banner,
    console_url: after.console_url,
    ...(after.handoff_message !== undefined
      ? { person_turn: true as const, handoff_message: after.handoff_message }
      : {}),
  }
}

/**
 * The RUN_PAUSED message: that the run is paused and, from the change log, who paused it, when and
 * why (the reason the pause carried, when it carried one).
 */
async function pausedDetail(root: string, runId: string): Promise<string> {
  const pause = runPauseOf(loadChangeLog(root).all, runId)
  if (!pause) return 'The run is paused: record resume first.'
  // One flat sentence: the console reads "paused by <who>" and "at <time>" off it.
  const why = pause.reason ? ` because: ${pause.reason}` : ', and no pause reason is recorded'
  return `The run was paused by ${pause.by} at ${pause.at}${why}. Record resume first.`
}

/**
 * A `call::` step completed with no completed called run: the call may have been skipped on
 * purpose, so this only warns (CALL_NOT_RUN) and the completion stands.
 */
async function callNotRunWarning(
  root: string,
  run: string,
  folded: FoldedRun,
  step: string,
): Promise<{ code: 'CALL_NOT_RUN'; message: string } | undefined> {
  const call = await resolveStepCall(folded, step)
  if (!call) return undefined
  const called = await calledRunsOf(root, run, step)
  if (called.some((r) => r.status === 'completed')) return undefined
  const seen =
    called.length === 0
      ? 'no called run was started'
      : `no called run completed (${called.map((r) => `${r.run}: ${r.status}`).join(', ')})`
  return {
    code: 'CALL_NOT_RUN',
    message: `Step "${step}" calls ${call.slug}, but ${seen}. The step is complete; if the call was needed, start ${call.procedure ?? call.slug} with caller ${run}@${step}.`,
  }
}

/**
 * A call step that decided and was completed with another outcome than its called run decided:
 * warns (DECISION_MISMATCH) and the completion stands. Reads the run as it is after the write.
 */
async function decisionMismatchWarning(
  root: string,
  run: string,
  step: string,
): Promise<{ code: 'DECISION_MISMATCH'; message: string } | undefined> {
  const read = await readRun(root, run)
  if (!read.ok) return undefined
  const folded = await foldStoredRun(root, read.run)
  if (!folded.ok) return undefined
  const mismatch = await decisionMismatchOfStep(folded.folded, step)
  if (!mismatch) return undefined
  return {
    code: 'DECISION_MISMATCH',
    message: `Step "${step}" was completed with outcome "${mismatch.stepOutcome}", but its called run ${mismatch.calledRun} decided "${mismatch.calledOutcome}". The step is complete; check which decision is right.`,
  }
}

/**
 * Why a request is stale, said to the person who made it: the step moved on after they asked, so
 * the action no longer applies. The step is named by its title, never by a status code.
 */
function staleStepReason(step: string | null | undefined, status: string, action: string): string {
  const now =
    status === 'done'
      ? 'done'
      : status === 'active'
        ? 'already started'
        : status === 'waiting'
          ? 'waiting'
          : status === 'failed'
            ? 'marked as failed'
            : 'not started yet'
  return `The step "${step ?? 'this step'}" is ${now} now, so this ${action} request no longer applies and nothing was recorded.`
}

async function reload(root: string, run: string): Promise<ProcedureStateResult | ToolError> {
  const read = await readRun(root, run)
  if (!read.ok) return read
  const folded = await foldStoredRun(root, read.run)
  return folded.ok ? await describeRun(folded.folded) : folded
}

/* ── procedure_record ────────────────────────────────────────── */

const ACTIONS: readonly RecordAction[] = [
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
]
const ARTIFACT_STATUS = {
  produced: 'produced',
  validated: 'validated',
  rejected: 'rejected',
} as const

/** A step reports an artifact fact only once it has started. */

export interface RecordResult extends ProcedureStateResult {
  /** The applied changeset path (the run context is on it); replaces the old event list. */
  changeset: string
  exitCode?: number | null
}

/**
 * The holder a plain `start` records. It only books the step for a later `run`, so it names
 * the claim rather than a process; `action=run` records the pid of the child that executes
 * the command, because that child — not the long-lived MCP server — is what a crash kills.
 */
const AGENT_HOLDER = 'agent'

/**
 * A parameter value spliced into a shell command: letters, digits, the plain space and a safe
 * punctuation set. No tab, newline or carriage return (a line break ends a shell command), and
 * no word that starts with `-`, so a value cannot smuggle an option into the command line.
 */
const SHELL_SAFE = /^[A-Za-z0-9._+\-/:,=@ ]+$/
const OPTION_WORD = /(^| )-/

/** Whether a parameter value can be spliced into an engine command without shell syntax. */
export const shellSafe = (value: unknown): boolean => {
  const text = String(value)
  return SHELL_SAFE.test(text) && !OPTION_WORD.test(text)
}

/**
 * Spawns one engine command in the domain root. The child is asynchronous, so the MCP server
 * keeps answering while a step runs. Nothing is written here: the caller has already claimed
 * the step, and records the child's pid as the holder once it exists.
 */
interface EngineResult {
  exitCode: number | null
  reason?: string
}

const quoteIfSpaced = (path: string): string => (/\s/.test(path) ? `"${path}"` : path)

/**
 * The command line an engine step spawns (UP-10). A shell on Windows neither expands `~`
 * nor runs a bare `.mjs`/`.js` path, so a word that starts with `~/` (or `~\`) is expanded
 * to the home directory, and a command whose program is a script path, or `node`, runs
 * with the Node binary that runs this server. Any other command is left as written.
 */
export function engineCommandLine(
  command: string,
  env: { home: string; node: string } = { home: homedir(), node: process.execPath },
): string {
  const expanded = command.replace(
    /(^|\s)~(?=[/\\])(\S*)/g,
    (_m, lead: string, rest: string) => `${lead}${quoteIfSpaced(`${env.home}${rest}`)}`,
  )
  const words = expanded.trimStart().match(/^("[^"]*"|\S+)(\s+([\s\S]*))?$/)
  if (!words) return expanded
  const program = words[1]!.replace(/^"|"$/g, '')
  const rest = words[3] ?? ''
  if (program === 'node' || program === 'node.exe') {
    return rest ? `"${env.node}" ${rest}` : `"${env.node}"`
  }
  if (/\.(mjs|cjs|js)$/i.test(program)) return `"${env.node}" ${expanded.trimStart()}`
  return expanded
}

function startEngineCommand(opts: {
  root: string
  command: string
  timeout: number
  params: Record<string, unknown>
}): { pid?: number; kill: () => void; done: Promise<EngineResult> } {
  // Slot values also travel as environment variables, so a procedure can read a parameter
  // without splicing it into shell text.
  const env = { ...process.env }
  for (const [name, value] of Object.entries(opts.params)) env[`NN_SLOT_${name}`] = String(value)
  const child = spawn(engineCommandLine(opts.command), {
    cwd: opts.root,
    shell: true,
    env,
    stdio: 'ignore',
  })
  const done = new Promise<EngineResult>((resolve) => {
    let settled = false
    const finish = (result: EngineResult): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => {
      child.kill()
      finish({ exitCode: null, reason: `timed out after ${opts.timeout} ms` })
    }, opts.timeout)
    timer.unref?.()
    child.on('error', (err) => finish({ exitCode: null, reason: err.message }))
    child.on('close', (code, signal) =>
      finish({ exitCode: code, reason: code === null ? `signal ${signal}` : undefined }),
    )
  })
  return { pid: child.pid, kill: () => child.kill(), done }
}

/**
 * One planned change: the changeset lines that record it, plus what the caller reports back.
 * `step` is the step the write belongs to, for the run context.
 */
interface Planned {
  changes: Change[]
  step?: string
  close?: boolean
  kind?: 'engine'
  exitCode?: number | null
  /** The attempt this plan guarded, for a completion fence. */
  attempt?: number
  /**
   * The header `seq` this plan already advanced and wrote itself, because the command had to
   * run after the claim landed. The completion changeset then guards `seq + 1`.
   */
  claimedSeq?: number
  /** The objects whose state this plan moves, for the message of a refused apply. */
  moves?: string[]
}

/** Validates the step a step action names: known, current, and in the status the action needs. */
function stepFor(
  f: FoldedRun,
  args: Record<string, unknown>,
): { ok: true; step: string } | ToolError {
  const named = text(args['step'])
  if (named !== undefined && !f.graph.steps[named])
    return fail('UNKNOWN_STEP', `"${named}" is not a step of the procedure.`)
  const current = f.state.currentStep
  if (current === null) return fail('STEP_NOT_CURRENT', 'The run has no current step.')
  if (named !== undefined && named !== current)
    return fail(
      'STEP_NOT_CURRENT',
      `"${named}" is not the current step; the current step is "${current}".`,
      { currentStep: current },
    )
  return { ok: true, step: current }
}

/** The engine row for a step, or a fresh pending row when the model has none. */
const rowOf = (f: FoldedRun, step: string): StepRow =>
  f.run.steps[step] ?? { status: 'pending', attempt: 0, inputs: {} }

/** A reopened step row: pending again, its attempt kept so the next start counts on from it. */
const reopenedRow = (attempt: number, leaves: Record<string, string> = {}): string =>
  JSON.stringify({
    ...leaves,
    status: 'pending',
    attempt,
    outcome: '',
    next: '',
    waiting_on: '',
    failure: '',
    holder: '',
  })

/**
 * A loop's back-edge (design §10.2): `next` is a step the walk already passed before `step`.
 * Taking it reopens that step and every step walked from it up to `step`: their rows go back
 * to `pending` with their attempts kept, and every output of the span that was validated goes
 * back to `produced`, so the fold reports it stale until its producer runs again. The caller
 * writes `step`'s own row as reopened too, in the same changeset.
 *
 * Bounded: when the target already took its `max_attempts` (default `DEFAULT_MAX_ATTEMPTS`),
 * the back-edge is refused with `LOOP_LIMIT` and nothing is written. Null for a forward next.
 */
function backEdge(
  f: FoldedRun,
  step: string,
  next: string | undefined,
): { changes: Change[] } | ToolError | null {
  if (next === undefined) return null
  const at = f.state.path.indexOf(next)
  const from = f.state.path.indexOf(step)
  if (at === -1 || from === -1 || at >= from) return null
  const max = f.graph.steps[next]!.maxAttempts ?? DEFAULT_MAX_ATTEMPTS
  const attempt = f.state.steps[next]!.attempt
  if (attempt >= max)
    return fail(
      'LOOP_LIMIT',
      `Step "${next}" already took ${attempt} of its ${max} attempts, so "${step}" cannot send the run back to it; fail "${step}" or take another branch.`,
      { step: next, attempt, maxAttempts: max },
    )
  const span = f.state.path.slice(at, from)
  const changes: Change[] = span.map((slug) => {
    const row = rowOf(f, slug)
    return {
      op: 'set_fields',
      target: `${f.run.id}@${slug}`,
      from: JSON.stringify({ status: row.status, attempt: row.attempt }),
      to: reopenedRow(row.attempt),
      evidence: 'decision',
    }
  })
  // What the completing step itself just recorded is the loop's fresh result (the revised
  // report its review reads next), so only the earlier outputs of the span go back.
  const outputs = new Set([...span, step].flatMap((slug) => f.graph.steps[slug]!.outputs))
  for (const slug of outputs) {
    if (f.run.artifacts[slug]?.status !== 'validated') continue
    if (f.run.artifacts[slug]?.step === step) continue
    changes.push({
      op: 'set_fields',
      target: `${f.run.id}@${slug}`,
      from: JSON.stringify({ status: 'validated' }),
      to: JSON.stringify({ status: 'produced' }),
      evidence: 'decision',
    })
  }
  return { changes }
}

/**
 * The loop step a forward `next` is certain to walk back to: following `next` through steps
 * with a single successor (no branch left to choose) reaches a step already on the walked path
 * at or before `step`. Null when the walk can leave the loop, or `next` is not forward.
 */
function certainLoopTarget(f: FoldedRun, step: string, next: string | undefined): string | null {
  if (next === undefined) return null
  const from = f.state.path.indexOf(step)
  if (from === -1 || f.state.path.indexOf(next) !== -1) return null
  const seen = new Set<string>()
  let at: string | undefined = next
  while (at !== undefined && !seen.has(at)) {
    seen.add(at)
    const succ: string[] = f.graph.steps[at]?.next ?? []
    if (succ.length !== 1) return null
    const to = succ[0]!
    const idx = f.state.path.indexOf(to)
    if (idx !== -1) return idx <= from ? to : null
    at = to
  }
  return null
}

/**
 * A decision on its loop target's last attempt cannot choose the branch that only leads back
 * to it: that branch's back-edge would be refused with `LOOP_LIMIT` one step later, leaving the
 * run with no way forward but failing the step it is sent to. Refusing here keeps the choice
 * where it can still be made (another outcome, or failing the decision). Null when allowed.
 */
function exhaustedLoop(f: FoldedRun, step: string, next: string | undefined): ToolError | null {
  const target = certainLoopTarget(f, step, next)
  if (target === null) return null
  const max = f.graph.steps[target]!.maxAttempts ?? DEFAULT_MAX_ATTEMPTS
  const attempt = f.state.steps[target]!.attempt
  if (attempt < max) return null
  return fail(
    'LOOP_LIMIT',
    `Step "${target}" already took ${attempt} of its ${max} attempts, so "${step}" cannot choose "${next}": that branch only leads back to "${target}". Choose another outcome or fail "${step}".`,
    { step: target, attempt, maxAttempts: max, next },
  )
}

/**
 * A step's required outputs that this step has not recorded. Completing a step is the point
 * where the runner stops letting an actor move on with an empty result: `required` emphasizes
 * the gate for the artifacts every run needs, and an optional output (declared without it) is
 * never a reason to stop. The fold already reports the worth of an output for this run; an
 * artifact the fold marks `not_required` (off the walked path) is not asked of this step.
 *
 * The output counts only when this step recorded it. An artifact another producer validated
 * earlier (the first draft, before a loop's revise step) is not this step's result, so every
 * pass of a loop records its own output, the first one included.
 */
function unrecordedRequiredOutputs(
  f: FoldedRun,
  step: string,
): Array<{ slug: string; name: string }> {
  return f.graph.steps[step]!.outputs.filter((slug) => f.graph.artifacts[slug]?.required !== false)
    .filter((slug) => {
      const status = f.state.artifacts[slug]?.status
      if (status === 'not_required') return false
      return status !== 'validated' || f.run.artifacts[slug]?.step !== step
    })
    .map((slug) => ({ slug, name: f.graph.artifacts[slug]!.name }))
}

/**
 * The fields a completing step `fills::`. Every field of every element it names must hold a
 * value by now: the person's drafts and the `complete` request travel in one changeset, so the
 * runner reads the element as that changeset left it. A step that fills nothing plans nothing.
 * Once all are filled, the runner records the element output itself (validated, at the revision
 * the change log gives it), so the step is not asked to report an artifact it just completed.
 */
async function planFills(
  f: FoldedRun,
  step: string,
  root: string,
): Promise<{ changes: Change[]; artifacts: Set<string> } | ToolError> {
  const artifacts = new Set<string>()
  const def = f.graph.steps[step]!
  if (def.fills.length === 0) return { changes: [], artifacts }
  const view = await stepFills(f, step)
  const missing = def.fills
    .filter(
      (fill) =>
        !view.some((v) => v.artifact === fill.artifact && v.field === fill.field && v.filled),
    )
    .map((fill) => {
      const element = elementAddressOf(f, fill.artifact)
      return {
        artifact: fill.artifact,
        field: fill.field,
        ...(element !== undefined ? { target: `${element}&${fill.field}` } : {}),
      }
    })
  if (missing.length > 0)
    return fail(
      'FILLS_INCOMPLETE',
      `Step "${step}" cannot be completed yet: ${missing.map((m) => `"${m.artifact}.${m.field}"`).join(', ')} still ${missing.length === 1 ? 'holds' : 'hold'} no value. Fill ${missing.length === 1 ? 'it' : 'them'} in the console, then attach or import the saved console file so the values arrive together with the completion. (Agents: write the fields with update_field and complete again.)`,
      { step, missing },
    )
  const changes: Change[] = []
  const log = loadChangeLog(root)
  for (const slug of new Set(def.fills.map((fill) => fill.artifact))) {
    const element = elementAddressOf(f, slug)!
    const rev = elementLiveRev(log, element)
    changes.push(
      artifactRowChange(f.run.id, slug, {
        status: 'validated',
        value: element,
        ...(rev !== undefined ? { rev } : {}),
        step,
      }),
    )
    artifacts.add(slug)
  }
  return { changes, artifacts }
}

function planStepStart(
  f: FoldedRun,
  step: string,
  args: Record<string, unknown>,
  holder = AGENT_HOLDER,
): Planned | ToolError {
  const st = f.state.steps[step]!
  // A live engine claim is released only by the crash probe. A `waiting` step is a controlled
  // stop of the same attempt, so both paths reclaim it as the next attempt instead of the run
  // being stuck between waiting and done.
  if (
    st.status === 'active' &&
    !f.state.crashed &&
    f.graph.steps[step]!.executor === 'engine' &&
    holder === AGENT_HOLDER
  )
    return fail('STEP_ALREADY_STARTED', `Step "${step}" is already active.`)
  // A precondition is an `input::`: a step does not start until every artifact it reads that
  // another step of this procedure produces is validated. An optional one (`required:: false`)
  // may legitimately be missing, so it never blocks.
  const unvalidated = f.graph.steps[step]!.inputs.filter(
    (a) => (f.graph.artifacts[a]?.producers.length ?? 0) > 0,
  )
    .filter((a) => f.graph.artifacts[a]?.required !== false)
    // The stored status, not the fold's: a loop marks an artifact `stale` while the step that
    // validated it is still reopened, and that artifact is still the one the step must read.
    .map((a) => ({ artifact: a, status: f.run.artifacts[a]?.status ?? 'expected' }))
    .filter((a) => a.status !== 'validated')
  if (unvalidated.length > 0)
    return fail(
      'INPUT_NOT_VALIDATED',
      `Step "${step}" reads ${unvalidated.map((u) => `"${u.artifact}" (${u.status})`).join(', ')}, which must be validated before the step starts.`,
      { step, inputs: unvalidated },
    )
  const row = rowOf(f, step)
  const inputs: Record<string, string> = {}
  const inputRowChanges: Change[] = []
  const seenStepInputs = new Set<string>()
  const slots = slotValuesOf(f.run)
  // The revision the step reads is the stored row's for internal handoffs, and the live
  // revision for external inputs (frozen into both Step Run.inputs and the Run Input row).
  for (const a of f.graph.steps[step]!.inputs) {
    if (f.graph.artifacts[a] && f.graph.artifacts[a].producers.length > 0) {
      const artRow = f.run.artifacts[a]
      if (artRow?.status === 'validated' && artRow.rev !== undefined) inputs[a] = artRow.rev
    } else {
      const inpSlug = inputSlugOf(a)
      if (!inpSlug || seenStepInputs.has(inpSlug)) continue
      seenStepInputs.add(inpSlug)
      const resolved = substitute(a, slots)
      const liveRev = resolved !== undefined ? resolveExternalInputRev(f.root, resolved) : undefined
      const recorded = f.run.inputs[inpSlug]
      const rev = liveRev ?? recorded?.rev
      if (rev !== undefined) inputs[inpSlug] = rev
      if (
        (resolved !== undefined || rev !== undefined) &&
        (recorded === undefined ||
          (resolved !== undefined && recorded.value !== resolved) ||
          (rev !== undefined && recorded.rev !== rev))
      ) {
        const fields: Record<string, string> = {}
        if (resolved !== undefined) fields['value'] = resolved
        if (rev !== undefined) fields['rev'] = rev
        inputRowChanges.push(
          recorded !== undefined
            ? {
                op: 'set_fields',
                target: `${f.run.id}@${inpSlug}`,
                to: JSON.stringify(fields),
                evidence: 'decision',
              }
            : {
                op: 'add_element',
                target: f.run.id,
                concept: 'Run Input',
                name: a,
                slug: inpSlug,
                to: JSON.stringify(fields),
                evidence: 'decision',
              },
        )
      }
    }
  }
  const attempt = (row.attempt ?? 0) + 1
  const requested =
    typeof args['timeout_ms'] === 'number' ? args['timeout_ms'] : DEFAULT_STEP_TIMEOUT_MS
  // The step's length is the crash window (design §3.3), so it is bounded: an unbounded
  // (or zero, which means "no timeout") value makes a live holder indistinguishable from a
  // crashed one.
  const timeout = Number.isFinite(requested)
    ? Math.min(Math.max(requested, 1_000), MAX_STEP_TIMEOUT_MS)
    : DEFAULT_STEP_TIMEOUT_MS
  // Claim (design §3.4): pending|failed -> active, attempt + 1, the claim facts. The `from`
  // guards make it a compare-and-set, so only one caller wins.
  return {
    step,
    attempt,
    changes: [
      {
        op: 'set_fields',
        target: `${f.run.id}@${step}`,
        from: JSON.stringify({ status: row.status, attempt: row.attempt }),
        to: JSON.stringify({
          status: 'active',
          attempt,
          claimed_at: new Date().toISOString(),
          timeout_ms: timeout,
          holder,
          inputs: JSON.stringify(inputs),
          ...(row.reason !== undefined ? { reason: '' } : {}),
        }),
        evidence: 'decision',
      },
      // A loop or external input staleness sent the run back through this step: what it
      // validated in its earlier pass is not this pass's result, so it goes back to
      // `produced` and the completion gate asks the step to record it again.
      ...((row.status === 'pending' && (row.attempt ?? 0) > 0) ||
      f.state.steps[step]?.status === 'reopened'
        ? f.graph.steps[step]!.outputs.filter(
            (slug) =>
              f.run.artifacts[slug]?.status === 'validated' && f.run.artifacts[slug]?.step === step,
          ).map((slug) => ({
            op: 'set_fields' as const,
            target: `${f.run.id}@${slug}`,
            from: JSON.stringify({ status: 'validated' }),
            to: JSON.stringify({ status: 'produced' }),
            evidence: 'decision' as const,
          }))
        : []),
      ...inputRowChanges,
    ],
  }
}

async function plan(
  f: FoldedRun,
  action: RecordAction,
  args: Record<string, unknown>,
  root: string,
  /** Set by the runner itself when it completes a decision its rules took. */
  ruled = false,
): Promise<Planned | ToolError> {
  const { state, graph, run } = f
  if (run.closed || ['completed', 'failed', 'cancelled'].includes(state.status))
    return fail('RUN_CLOSED', `Run "${run.id}" is closed (${state.status}).`)
  const value = text(args['value'])
  const stepAction = ['start', 'run', 'wait', 'complete', 'fail'].includes(action)
  if (state.drift && (stepAction || action === 'artifact'))
    return fail(
      'RUN_DRIFTED',
      'The procedure changed since the run started; record rebase first.',
      { drift: state.drift },
    )
  if (state.paused && stepAction) return fail('RUN_PAUSED', await pausedDetail(root, run.id))

  switch (action) {
    case 'input': {
      const field = text(args['field'])
      if (!field) return fail('INVALID_ARGUMENT', 'input needs field.')
      const rev = text(args['rev'])
      // One row per input name: slug it, and set the row's value and rev.
      const slug = field
        .replace(/[^A-Za-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase()
      const exists = f.run.inputs[slug] !== undefined
      const fields: Record<string, string> = {}
      if (value !== undefined) fields['value'] = value
      if (rev !== undefined) fields['rev'] = rev
      return {
        changes: [
          exists
            ? {
                op: 'set_fields',
                target: `${run.id}@${slug}`,
                to: JSON.stringify(fields),
                evidence: 'decision',
              }
            : {
                op: 'add_element',
                target: run.id,
                concept: 'Run Input',
                name: field,
                slug,
                to: JSON.stringify(fields),
                evidence: 'decision',
              },
        ],
      }
    }
    case 'artifact': {
      const status = ARTIFACT_STATUS[text(args['fact']) as keyof typeof ARTIFACT_STATUS]
      if (!status)
        return fail('INVALID_ARGUMENT', 'artifact needs fact: produced, validated or rejected.')
      const field = text(args['field'])
      if (!field || !graph.artifacts[field])
        return fail('UNKNOWN_ARTIFACT', `"${field ?? ''}" is not an artifact of the procedure.`)
      const named = text(args['step'])
      if (named !== undefined && !graph.steps[named])
        return fail('UNKNOWN_STEP', `"${named}" is not a step of the procedure.`)
      // With no step named, the current step reports the output when it declares it: a loop's
      // revise step re-records the artifact the first producer made, and the gate asks it to.
      const producers = graph.artifacts[field]!.producers
      const current = state.currentStep ?? undefined
      const step =
        named ??
        (current !== undefined && producers.includes(current) ? current : undefined) ??
        producers[0] ??
        current
      if (step === undefined)
        return fail(
          'STEP_NOT_STARTED',
          `Artifact "${field}" has no producer step to report it from; start a step first.`,
        )
      const stepStatus = state.steps[step]!.status
      if (!ARTIFACT_REPORTING.has(stepStatus))
        return fail(
          'STEP_NOT_STARTED',
          `Step "${step}" is ${stepStatus}; an artifact can only be reported by a step that started.`,
          { step, status: stepStatus },
        )
      const rev = text(args['rev'])
      // An element artifact's rev is the element's last applied change id, computed by the
      // runner and never passed by the agent (design §4.3): the agent records the output, the
      // run model pins what the change log says it is now.
      const kind = f.graph.artifacts[field]!.kind
      let elementRev: string | undefined
      let existingElement = false
      let verifiedByModelLookup = false
      if (kind === 'element') {
        const address =
          text(args['value']) ??
          substitute(f.graph.artifacts[field]!.at, slotValuesOf(f.run)) ??
          undefined
        if (!address)
          return fail(
            'INVALID_ARGUMENT',
            `Artifact "${field}" is an element artifact with no address; give value as model@element.`,
          )
        // The rev is the element's origin change id, and `origin()` is asked for
        // `<model>@<element>`. An address with no `@` names no element at all: refuse it
        // instead of slicing a different name out of it.
        const at = address.indexOf('@')
        if (at <= 0 || at === address.length - 1)
          return fail(
            'INVALID_ARGUMENT',
            `Artifact "${field}" is an element artifact; give value as model@element, not "${address}".`,
            { artifact: field, address },
          )
        elementRev = elementLiveRev(loadChangeLog(root), address)
        existingElement = elementRev !== undefined
        if (!elementRev) {
          const model = address.slice(0, at)
          const element = address.slice(at + 1)
          const directPath = resolve(root, `${model}_NN.md`)
          const modelPath =
            (await findKnowledgeFile(root, model)) ??
            (isInsideRoot(root, directPath) && existsSync(directPath) ? directPath : null)
          if (modelPath) {
            const modelDoc = parseKnowledge(await readFile(modelPath, 'utf-8'))
            verifiedByModelLookup = [...modelDoc.elements].some(([, elements]) =>
              elements.some((candidate) => candidate.slug === element),
            )
            existingElement = verifiedByModelLookup
          }
        }
        if (!existingElement)
          return fail(
            'ARTIFACT_NOT_RECORDED',
            `Element "${address}" is not present in the model and has no applied change record.`,
            { artifact: field, address },
          )
      }
      let fileRevValue: string | undefined
      let effectiveValue = value
      if (kind === 'file') {
        const candidate = artifactPathCandidate(f.graph.artifacts[field], f.run, value)
        const resolved = candidate ? resolveArtifactPath(root, field, candidate) : undefined
        if (resolved && 'ok' in resolved) return resolved
        const filePath = resolved?.path
        if (filePath) {
          const onDisk = artifactFileRev(root, field, filePath)
          if ('ok' in onDisk) return onDisk
          const actualRev = onDisk.rev
          if (status === 'validated') {
            if (!actualRev) {
              return fail(
                'FILE_NOT_FOUND',
                `Artifact "${field}" file "${filePath}" does not exist on disk; an unwritten file cannot be validated.`,
                { artifact: field, path: filePath },
              )
            }
            if (rev !== undefined && rev.trim() !== '' && rev.trim() !== actualRev) {
              return fail(
                'REV_MISMATCH',
                `Artifact "${field}" rev mismatch: supplied "${rev}" does not match file sha256 "${actualRev}".`,
                { artifact: field, path: filePath, supplied: rev, actual: actualRev },
              )
            }
            fileRevValue = actualRev
            effectiveValue = filePath
          } else {
            if (actualRev) {
              if (rev !== undefined && rev.trim() !== '' && rev.trim() !== actualRev) {
                return fail(
                  'REV_MISMATCH',
                  `Artifact "${field}" rev mismatch: supplied "${rev}" does not match file sha256 "${actualRev}".`,
                  { artifact: field, path: filePath, supplied: rev, actual: actualRev },
                )
              }
              fileRevValue = actualRev
              effectiveValue = filePath
            } else if (rev !== undefined && rev.trim() !== '') {
              return fail(
                'FILE_NOT_FOUND',
                `Artifact "${field}" file "${filePath}" does not exist on disk; cannot supply rev for an unwritten file.`,
                { artifact: field, path: filePath },
              )
            }
          }
        } else {
          fileRevValue = rev
        }
      }
      return {
        step,
        changes: [
          artifactRowChange(run.id, field, {
            // A successful model query is the verification for a pre-existing element: it
            // exists in the authored model, even though no change log can establish origin.
            status: verifiedByModelLookup && status === 'produced' ? 'validated' : status,
            ...(effectiveValue !== undefined ? { value: effectiveValue } : {}),
            ...(kind === 'element' && elementRev !== undefined ? { rev: elementRev } : {}),
            ...(kind === 'file' && fileRevValue !== undefined ? { rev: fileRevValue } : {}),
            ...(kind !== 'element' && kind !== 'file' && rev !== undefined ? { rev } : {}),
            step,
          }),
        ],
      }
    }
    case 'pause':
      return state.paused
        ? fail('RUN_PAUSED', 'The run is already paused.')
        : {
            changes: [
              {
                op: 'update_field',
                target: `${run.id}@${run.id}&status`,
                from: run.state,
                to: 'paused',
                evidence: 'decision',
                // The change log keeps who and when; the reason travels as the change's notes.
                ...(text(args['reason'] ?? args['value']) !== undefined
                  ? { notes: text(args['reason'] ?? args['value'])! }
                  : {}),
              },
            ],
          }
    case 'resume':
      return state.paused
        ? {
            changes: [
              {
                op: 'update_field',
                target: `${run.id}@${run.id}&status`,
                from: 'paused',
                to: 'open',
                evidence: 'decision',
              },
            ],
          }
        : fail('NOT_PAUSED', 'The run is not paused.')
    case 'rebase': {
      if (!state.drift)
        return fail('NOT_DRIFTED', 'The run follows the current definition revision.')
      const next = value ?? state.drift.current ?? ''
      // A definition that grew since the run started names steps and artifacts the model has
      // no row for: without one, every later `start` or `artifact` on them addresses nothing.
      // The rebase is the one call that accepts the new definition, so it creates their rows.
      const stepRows: Change[] = Object.keys(graph.steps)
        .filter((slug) => f.run.steps[slug] === undefined)
        .map((slug) => ({
          op: 'add_element',
          target: run.id,
          concept: 'Step Run',
          name: graph.steps[slug]!.name,
          slug,
          to: JSON.stringify({ status: 'pending', attempt: 0 }),
          evidence: 'decision',
        }))
      const artifactRows: Change[] = Object.keys(graph.artifacts)
        .filter(
          (slug) =>
            f.run.artifacts[slug] === undefined && graph.artifacts[slug]!.producers.length > 0,
        )
        .map((slug) => ({
          op: 'add_element',
          target: run.id,
          concept: 'Run Artifact',
          name: graph.artifacts[slug]!.name,
          slug,
          to: JSON.stringify({ kind: graph.artifacts[slug]!.kind, status: 'expected' }),
          evidence: 'decision',
        }))
      return {
        changes: [
          {
            op: 'update_field',
            target: `${run.id}@${run.id}&def_rev`,
            to: next,
            evidence: 'decision',
          },
          ...stepRows,
          ...artifactRows,
        ],
      }
    }
    case 'cancel':
      return {
        close: true,
        changes: [
          {
            op: 'update_field',
            target: `${run.id}@${run.id}&status`,
            from: run.state,
            to: 'cancelled',
            evidence: 'decision',
          },
        ],
      }
    case 'finish': {
      const outcome = text(args['outcome']) ?? 'completed'
      if (outcome === 'failed')
        return {
          close: true,
          changes: [
            {
              op: 'update_field',
              target: `${run.id}@${run.id}&status`,
              from: run.state,
              to: 'failed',
              evidence: 'decision',
            },
          ],
        }
      if (outcome !== 'completed')
        return fail('INVALID_ARGUMENT', 'finish outcome is completed or failed.')
      if (!state.canComplete)
        return fail(
          'CANNOT_COMPLETE',
          state.blockedBy ?? 'The walk has not reached a done terminal step.',
          { currentStep: state.currentStep },
        )
      // The run's own gate: every required artifact the walked path produced is recorded
      // before the execution closes. Optional outputs never block it.
      const unrecorded = Object.entries(f.graph.artifacts)
        .filter(([, def]) => def.required)
        .filter(([, def]) => def.producers.some((p) => state.steps[p]?.status === 'done'))
        .filter(([slug]) => {
          const status = state.artifacts[slug]?.status
          return status !== 'validated' && status !== 'not_required'
        })
        .map(([slug, def]) => ({ slug, name: def.name }))
      if (unrecorded.length > 0)
        return fail(
          'MISSING_OUTPUT',
          `The run cannot close: required output${unrecorded.length > 1 ? 's' : ''} not recorded: ${unrecorded.map((m) => `"${m.name}" (${m.slug})`).join(', ')}.`,
          { missing: unrecorded },
        )
      return {
        close: true,
        changes: [
          {
            op: 'update_field',
            target: `${run.id}@${run.id}&status`,
            from: run.state,
            to: 'completed',
            evidence: 'decision',
          },
        ],
      }
    }
  }

  const located = stepFor(f, args)
  if (!located.ok) return located
  const step = located.step
  const status = state.steps[step]!.status
  if (action === 'start') {
    const required = await requireObjects(f, step)
    if ('ok' in required) return required
    const started = planStepStart(f, step, args)
    return 'ok' in started
      ? started
      : { ...started, changes: [...started.changes, ...required.changes] }
  }
  if (action === 'run') {
    if (graph.steps[step]!.rules) return planRule(f, step, args, root)
    if (templateWrite(graph.steps[step]!)) return planTemplate(f, step, args, root)
    return planEngineRun(f, step, args, root)
  }
  if (status !== 'active' && status !== 'waiting')
    return fail('STEP_NOT_STARTED', `Step "${step}" is ${status}; record start first.`)
  if (action === 'wait') {
    if (!value) return fail('INVALID_ARGUMENT', 'wait needs value: who or what the step waits on.')
    // `waiting` is a step STATUS, not only a note: the fold reports the run as waiting while the
    // current step holds it, and the row may then be completed or failed. A second `wait` only
    // restates what it waits on.
    return {
      step,
      changes: [
        ...(status === 'active'
          ? [
              {
                op: 'update_field' as const,
                target: `${run.id}@${step}&status`,
                from: 'active',
                to: 'waiting',
                evidence: 'decision' as const,
              },
            ]
          : []),
        {
          op: 'update_field',
          target: `${run.id}@${step}&waiting_on`,
          to: value,
          evidence: 'decision',
        },
      ],
    }
  }
  if (action === 'fail')
    return {
      step,
      changes: [
        {
          op: 'update_field',
          target: `${run.id}@${step}&status`,
          from: status,
          to: 'failed',
          evidence: 'decision',
        },
        ...(value
          ? [
              {
                op: 'update_field' as const,
                target: `${run.id}@${step}&failure`,
                to: value,
                evidence: 'decision',
              },
            ]
          : []),
      ],
    }

  // complete
  const def = graph.steps[step]!
  if (def.rules && !ruled)
    return fail('RULE_DECISION', `Step "${step}" is decided by its rules; record action run.`, {
      step,
    })
  const reason = text(args['reason'])
  if (
    graph.objects &&
    def.stepType === 'decision' &&
    def.executor === 'agent' &&
    reason === undefined
  )
    return fail('REASON_REQUIRED', `Step "${step}" is a decision: give its reason.`, { step })
  const result = leaveResult(f, step, rowOf(f, step).attempt)
  if ('ok' in result) return result
  // Completing the step is where the runner refuses to walk past an unrecorded result: the
  // outputs the procedure declares as required exist by the time it moves on. A refusal
  // writes nothing, so the step stays active and the actor can attach the output and retry.
  // This check runs before the transition is chosen on purpose: a missing output is the
  // actionable answer, and reporting a transition problem first would hide it.
  const filled = await planFills(f, step, root)
  if ('ok' in filled) return filled
  const missing = unrecordedRequiredOutputs(f, step).filter((m) => !filled.artifacts.has(m.slug))
  if (missing.length > 0)
    return fail(
      'MISSING_OUTPUT',
      `Step "${step}" must record its required output${missing.length > 1 ? 's' : ''}: ${missing.map((m) => `"${m.name}" (${m.slug})`).join(', ')}.`,
      { step, missing },
    )
  const stepOutputs = f.graph.steps[step]?.outputs ?? []
  let stagedSlugs = new Set<string>()
  if (args['outputs'] !== undefined) {
    let raw = args['outputs']
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw)
      } catch {
        // Ignored: downstream handles malformed payloads
      }
    }
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      stagedSlugs = new Set(Object.keys(raw))
    }
  }
  for (const slug of stepOutputs) {
    if (stagedSlugs.has(slug)) continue
    const artDef = f.graph.artifacts[slug]
    if (!artDef || artDef.kind !== 'file') continue
    const artRow = f.run.artifacts[slug]
    if (artRow?.status === 'validated') {
      const candidate = artifactPathCandidate(artDef, f.run, artRow.value)
      if (!candidate) continue
      const resolved = resolveArtifactPath(root, slug, candidate)
      if ('ok' in resolved) return resolved
      const filePath = resolved.path
      const onDisk = artifactFileRev(root, slug, filePath)
      if ('ok' in onDisk) return onDisk
      const actualRev = onDisk.rev
      if (!actualRev) {
        return fail(
          'FILE_NOT_FOUND',
          `Artifact "${slug}" file "${filePath}" does not exist on disk; an unwritten file cannot be validated.`,
          { artifact: slug, path: filePath },
        )
      }
      if (artRow.rev && artRow.rev.trim() !== '' && artRow.rev.trim() !== actualRev) {
        return fail(
          'REV_MISMATCH',
          `Artifact "${slug}" rev mismatch: file sha256 "${actualRev}" does not match recorded "${artRow.rev}".`,
          { artifact: slug, path: filePath, supplied: artRow.rev, actual: actualRev },
        )
      }
    }
  }
  const outcome = text(args['outcome'])
  const targets = state.allowedNext
  const chosen = chooseNext(targets, outcome, text(args['next']))
  if (!chosen.ok && chosen.reason === 'invalid')
    return fail(
      'INVALID_TRANSITION',
      `"${chosen.next}" is not an allowed next step for this outcome.`,
      {
        allowedNext: targets,
      },
    )
  if (!chosen.ok)
    return fail(
      'AMBIGUOUS_TRANSITION',
      `${chosen.holding.length} transitions hold for outcome "${outcome ?? ''}"; give next or an outcome that picks one.`,
      { allowedNext: targets },
    )
  const next = chosen.next
  const row = rowOf(f, step)
  const loop = backEdge(f, step, next)
  if (loop && 'ok' in loop) return loop
  const exhausted = exhaustedLoop(f, step, next)
  if (exhausted) return exhausted
  const given = objectsArg(args['objects'])
  if ('ok' in given) return given
  const left = await leaveObjects(f, step, outcome, given.given)
  if ('ok' in left) return left
  const leaves = { ...result.fields, ...(reason !== undefined ? { reason } : {}) }
  // Completion (design §3.4): the step row guard (`from` status + attempt) is the fence
  // against a late completion from an older attempt. A waiting step completes the same way.
  // Taking a loop's back-edge reopens this step with the rest of its span instead.
  return {
    step,
    attempt: row.attempt,
    ...(left.moves.length > 0 ? { moves: left.moves } : {}),
    changes: [
      ...left.changes,
      ...(loop?.changes ?? []),
      ...filled.changes,
      {
        op: 'set_fields',
        target: `${run.id}@${step}`,
        from: JSON.stringify({ status, attempt: row.attempt }),
        to: loop
          ? reopenedRow(row.attempt, leaves)
          : JSON.stringify({
              status: 'done',
              attempt: row.attempt,
              ...(outcome ? { outcome } : {}),
              ...(next ? { next } : {}),
              ...leaves,
            }),
        evidence: 'decision',
      },
    ],
  }
}

/** A decision the data takes: the first rule that holds, recorded with the value it read. */
async function planRule(
  f: FoldedRun,
  step: string,
  args: Record<string, unknown>,
  root: string,
): Promise<Planned | ToolError> {
  const lens = await objectLens(root)
  const required = await requireObjects(f, step, lens)
  if ('ok' in required) return required
  const started = planStepStart(f, step, args, holderOf(process.pid))
  if ('ok' in started) return started
  const rules = f.graph.steps[step]!.rules!
  const live = new Map<string, NonNullable<Awaited<ReturnType<typeof lens.read>>>>()
  for (const { object } of rules.flatMap((r) => r.tests)) {
    const found = live.has(object) ? null : await lens.read(f.run.objects![object]!.address)
    if (found) live.set(object, found)
  }
  const rule = chooseRule(rules, (object) => live.get(object)?.reader)!
  const claimed = [...started.changes, ...required.changes]
  const after = await overlaid(root, f, claimed)
  if (!after.ok) return after
  const seen = [
    ...new Set(
      rules
        .flatMap((r) => r.tests)
        .filter((t) => t.expression.tests[0]!.parts === undefined)
        .map((t) => {
          const { path } = t.expression.tests[0]!
          const value = live.get(t.object)?.reader.field(path)
          return `${t.object}.${path} = ${value === undefined || value === '' ? '(empty)' : String(value)}`
        }),
    ),
  ]
  const completed = await plan(
    after.folded,
    'complete',
    { step, outcome: rule.label, next: rule.to, reason: `${rule.label}; ${seen.join(', ')}` },
    root,
    true,
  )
  if ('ok' in completed) return completed
  return {
    ...completed,
    kind: 'engine',
    exitCode: 0,
    changes: [...claimed, ...completed.changes],
  }
}

/**
 * An automatic step that renders a file of an object from the template its field declares. The
 * claim lands first, as for a command: the version is its own changeset, and the completion
 * then finds the field as that version left it.
 */
async function planTemplate(
  f: FoldedRun,
  step: string,
  args: Record<string, unknown>,
  root: string,
): Promise<Planned | ToolError> {
  const write = templateWrite(f.graph.steps[step]!)!
  const lens = await objectLens(root)
  const required = await requireObjects(f, step, lens)
  if ('ok' in required) return required
  const address = f.run.objects?.[write.object]?.address
  const live = address === undefined ? null : await lens.read(address)
  if (!live)
    return fail(
      'OBJECT_NOT_BOUND',
      `Step "${step}" writes "${write.object}", which this run has not created yet.`,
      {
        object: write.object,
      },
    )
  const field = live.ref.concept.fields?.find((x) => x.name === write.field)
  if (field?.type !== 'file' || !field.template)
    return fail(
      'TEMPLATE_REQUIRED',
      `Step "${step}" is automatic and has no command, so "${write.object}.${write.field}" must be a file field that declares template::. Otherwise give the step to an agent.`,
      { step },
    )
  const started = planStepStart(f, step, args, holderOf(process.pid))
  if ('ok' in started) return started
  const run = runContext(f.run.id, step)
  const meta = { title: `run ${f.run.id}`, actor: 'engine', kind: 'engine' as const, run }
  const claimed = await commit(
    root,
    [seqGuard(f.run.id, f.run.seq), ...started.changes, ...required.changes],
    meta,
  )
  if (!claimed.ok) return claimed

  const attempt = started.attempt!
  const settle = (to: Record<string, string>): Change => ({
    op: 'set_fields',
    target: `${f.run.id}@${step}`,
    from: JSON.stringify({ status: 'active', attempt }),
    to: JSON.stringify({ attempt, holder: '', ...to }),
    evidence: 'decision',
  })
  const end = (changes: Change[], exitCode: number): Planned => ({
    step,
    attempt,
    kind: 'engine',
    exitCode,
    claimedSeq: f.run.seq + 1,
    changes,
  })
  const current = artifactState(live.ctx, live.ref.element, field.name)
  const upToDate =
    current?.origin === 'template' && current.outdated.length === 0 && !current.changedOnDisk
  if (!upToDate) {
    const recorded = await recordArtifact(root, {
      target: `${live.address}&${field.name}`,
      origin: 'template',
      params: f.run.params,
      run,
    }).catch((err: Error) => fail('APPLY_FAILED', err.message))
    if (!recorded.ok)
      return end([settle({ status: 'failed', failure: `${recorded.code}: ${recorded.detail}` })], 1)
    if (!recorded.current)
      return end([settle({ status: 'waiting', waiting_on: recorded.next! })], 0)
  }
  const read = await readRun(root, f.run.id)
  if (!read.ok) return read
  const again = await foldStoredRun(root, read.run)
  if (!again.ok) return again
  const completed = await plan(again.folded, 'complete', { step }, root)
  if ('ok' in completed)
    return end([settle({ status: 'failed', failure: `${completed.code}: ${completed.detail}` })], 1)
  return { ...completed, ...end([...completed.changes], 0) }
}

/**
 * `action=run`: claims the engine step in its own changeset, executes its command (slots
 * substituted) in the domain root, maps its exit code through `exit_codes` (§4.6), verifies
 * the `file:` outputs it can, and completes or fails the step in a second atomic changeset.
 *
 * The claim lands first on purpose: a second caller then folds the row as `active` and finds
 * the step taken instead of running the same command twice. It also carries the placeholder
 * holder that `runEngineCommand` replaces with the pid of the child it spawns.
 */
async function planEngineRun(
  f: FoldedRun,
  step: string,
  args: Record<string, unknown>,
  root: string,
): Promise<Planned | ToolError> {
  const def = f.graph.steps[step]!
  if (def.executor !== 'engine' || !def.command)
    return Promise.resolve(
      fail('NOT_ENGINE_STEP', `Step "${step}" is not an engine step with a command.`),
    )
  const required = await requireObjects(f, step)
  if ('ok' in required) return required
  const started = planStepStart(f, step, args)
  if ('ok' in started) return started
  const claim = started.changes[0] as { to: string }
  const claimFields = JSON.parse(claim.to) as { timeout_ms: number }
  const slots = slotValuesOf(f.run)
  const resultPath = resultPathOf(f, step, started.attempt!)
  if (resultPath !== undefined) slots['result'] = resultPath
  const command = substitute(def.command, slots)!
  const left = unresolvedSlots(command)
  if (left.length > 0)
    return Promise.resolve(
      fail(
        'UNRESOLVED_SLOT',
        `Step "${step}" still carries ${left.map((s) => `{${s}}`).join(', ')}; fill the slots first.`,
        { missing: left },
      ),
    )
  // The command runs through a shell with the run's parameter values spliced in, so a value
  // carrying shell syntax would execute. Refuse the whole call before anything runs.
  const spliced = new Set([...Object.keys(f.run.params), ...slotNames(def.command)])
  const unsafe = [...spliced].filter((name) => slots[name] !== undefined && !shellSafe(slots[name]))
  if (unsafe.length > 0)
    return Promise.resolve(
      fail(
        'UNSAFE_COMMAND',
        `Parameter${unsafe.length > 1 ? 's' : ''} ${unsafe.map((n) => `"${n}"`).join(', ')} carr${unsafe.length > 1 ? 'y' : 'ies'} shell syntax; a command parameter may only hold letters, digits, spaces and . _ + - / : , = @, and no word may start with -`,
        { unsafe },
      ),
    )
  const timeout = claimFields.timeout_ms
  const claimTo = JSON.parse(claim.to) as Record<string, string>
  const attempt = started.attempt

  return (async () => {
    const meta = {
      title: `run ${f.run.id}`,
      actor: text(args['actor']) ?? 'engine',
      kind: 'engine' as const,
      run: runContext(f.run.id, step),
    }
    // The claim lands BEFORE the child exists: the seq guard lets one caller win, and only the
    // winner spawns, so two concurrent runs never execute the command twice. Until the child's
    // pid is known the holder is this server, which waits on the child: the crash probe then
    // reads a live claim while the command runs, and a crashed server as a crashed claim.
    const claimed = await commit(
      f.root!,
      [
        seqGuard(f.run.id, f.run.seq),
        {
          ...(started.changes[0] as Change),
          to: JSON.stringify({ ...claimTo, holder: holderOf(process.pid) }),
        },
        ...required.changes,
      ],
      meta,
    )
    if (!claimed.ok) return claimed
    if (resultPath !== undefined)
      await mkdir(dirname(join(root, ...resultPath.split('/'))), { recursive: true })
    const claimedSeq = f.run.seq + 1
    const claimedRow = { status: 'active', attempt }

    let child: ReturnType<typeof startEngineCommand> | undefined
    let spawnError: string | undefined
    try {
      child = startEngineCommand({ root, command, timeout, params: slots })
    } catch (err) {
      spawnError = (err as Error).message
    }
    if (child?.pid === undefined) {
      // No process was created: the claim already landed, so the step fails instead of
      // staying active with nothing running.
      const reason = spawnError ?? (await child?.done)?.reason ?? 'no process'
      return {
        step,
        attempt,
        kind: 'engine',
        exitCode: null,
        claimedSeq,
        changes: [
          {
            op: 'set_fields',
            target: `${f.run.id}@${step}`,
            from: JSON.stringify(claimedRow),
            to: JSON.stringify({
              status: 'failed',
              attempt,
              holder: '',
              failure: `could not start: ${reason}`,
            }),
            evidence: 'decision',
          },
        ],
      }
    }
    // The holder now names the child, the process a crash would actually kill. A refused
    // write keeps this server as the holder, which stays true while it waits on the child.
    // Any throw from here on would leave the child running untracked, so it is killed.
    try {
      const current = await readRun(root, f.run.id)
      await commit(
        root,
        [
          seqGuard(f.run.id, current.ok ? current.run.seq : claimedSeq),
          {
            op: 'set_fields',
            target: `${f.run.id}@${step}`,
            from: JSON.stringify(claimedRow),
            to: JSON.stringify({ ...claimedRow, holder: holderOf(child.pid) }),
            evidence: 'decision',
          },
        ],
        meta,
      )
    } catch (err) {
      child.kill()
      throw err
    }
    const { exitCode, reason: runError } = await child.done
    // Re-read the run model: if other writes landed while the command was running, the
    // header seq moved. Re-reading ensures the completion changeset guards the CURRENT seq.
    const reloaded = await readRun(root, f.run.id)
    const freshSeq = reloaded.ok ? reloaded.run.seq : claimedSeq
    // The holder is the child's pid, so the crash probe names the process that runs the
    // command; the completion clears that column.
    const settledClaim = { ...claimTo, holder: '' }

    // The claim and the completion of one engine call are ONE `set_fields` on the step row:
    // `from` is evaluated against the model as it stands, so a separate completion change could
    // not guard the `active` status its sibling in the same batch writes. The claim's guard
    // (`from` status + attempt) is delivered once and fences the whole column.
    const finishRow = (
      status: 'done' | 'waiting' | 'failed' | 'pending',
      extra: Record<string, string>,
    ): Change => ({
      op: 'set_fields',
      target: `${f.run.id}@${step}`,
      from: JSON.stringify({ status: 'active', attempt }),
      to: JSON.stringify({ ...claimTo, ...settledClaim, status, attempt, ...extra }),
      evidence: 'decision',
    })
    // A transition the engine takes back to an earlier step is a loop's back-edge, exactly as
    // in `complete`. The claim already landed, so a refused one fails the step instead.
    let moves: string[] = []
    const settle = async (
      next: string | undefined,
      done: Record<string, string>,
    ): Promise<Change[]> => {
      const loop = backEdge(f, step, next)
      if (loop && 'ok' in loop)
        return [finishRow('failed', { failure: `${loop.code}: ${loop.detail}` })]
      const result = leaveResult(f, step, attempt!)
      const left =
        'ok' in result || !reloaded.ok
          ? result
          : await leaveObjects({ ...f, run: reloaded.run }, step, done['outcome'], {})
      if ('ok' in result || 'ok' in left) {
        const refused = ('ok' in result ? result : left) as ToolError
        return [finishRow('failed', { failure: `${refused.code}: ${refused.detail}` })]
      }
      const { changes, moves: moved } = left as LeftObjects
      moves = moved
      if (loop)
        return [
          ...changes,
          ...loop.changes,
          finishRow('pending', {
            outcome: '',
            next: '',
            waiting_on: '',
            failure: '',
            ...result.fields,
          }),
        ]
      return [...changes, finishRow('done', { ...done, ...result.fields })]
    }

    if (exitCode !== 0) {
      // Exit-code mapping (design §4.6): 0 is done, an unmapped nonzero is failed, and
      // `exit_codes` turns a controlled stop into a wait or a named outcome.
      const mapped = def.exitCodes?.[String(exitCode)]
      const reason = runError ?? (exitCode === null ? 'terminated by a signal' : `exit ${exitCode}`)
      if (mapped === 'waiting')
        return {
          step,
          attempt,
          kind: 'engine',
          exitCode,
          claimedSeq: freshSeq,
          changes: [finishRow('waiting', { waiting_on: reason })],
        }
      if (mapped && mapped !== 'failed') {
        // A named outcome branches exactly like a human one: it is what the guards test.
        const targets = transitionsOf(f.graph, step, f.state.artifacts)
        const chosen = chooseNext(targets, mapped, text(args['next']))
        if (!chosen.ok && chosen.reason === 'ambiguous')
          return fail(
            'AMBIGUOUS_TRANSITION',
            `Outcome "${mapped}" holds for ${chosen.holding.length} next steps (${chosen.holding.map((t) => t.to).join(', ')}); name one with next.`,
            { allowedNext: targets },
          )
        if (!chosen.ok)
          return fail(
            'INVALID_TRANSITION',
            `next "${chosen.next}" is not an outcome "${mapped}" target.`,
            { allowedNext: targets },
          )
        const settled = await settle(chosen.next, {
          outcome: mapped,
          ...(chosen.next ? { next: chosen.next } : {}),
        })
        return {
          step,
          attempt,
          kind: 'engine',
          exitCode,
          claimedSeq: freshSeq,
          moves,
          changes: settled,
        }
      }
      return {
        step,
        attempt,
        kind: 'engine',
        exitCode,
        claimedSeq: freshSeq,
        changes: [
          finishRow('failed', {
            failure: mapped && mapped !== 'failed' ? `${mapped}: ${reason}` : reason,
          }),
        ],
      }
    }

    const missing: string[] = []
    const artifactChanges: Change[] = []
    for (const slug of def.outputs) {
      const declaredAt = substitute(f.graph.artifacts[slug]?.at, slots)
      const verify = substitute(f.graph.artifacts[slug]?.verify, slots)
      const candidate = verify?.startsWith('file:')
        ? verify.slice('file:'.length).trim()
        : f.graph.artifacts[slug]?.kind === 'file'
          ? declaredAt?.trim()
          : undefined
      if (!candidate) continue
      // A path outside the domaiNN, a model or a directory is never hashed: the step did
      // not produce a file the run can pin, so the output is rejected like a missing one.
      const resolved = resolveArtifactPath(root, slug, candidate)
      const path = 'ok' in resolved ? candidate.replace(/\\/g, '/') : resolved.path
      const onDisk = 'ok' in resolved ? resolved : artifactFileRev(root, slug, path)
      const rev = 'ok' in onDisk ? undefined : onDisk.rev
      if (rev)
        artifactChanges.push({
          op: 'set_fields',
          target: `${f.run.id}@${slug}`,
          to: JSON.stringify({ status: 'validated', value: path, rev, step }),
          evidence: 'decision',
        })
      else {
        artifactChanges.push({
          op: 'set_fields',
          target: `${f.run.id}@${slug}`,
          to: JSON.stringify({ status: 'rejected', value: path, step }),
          evidence: 'decision',
        })
        missing.push(path)
      }
    }
    // A step with no declared target never asks for one, so nothing can be ambiguous.
    const targets = transitionsOf(f.graph, step, f.state.artifacts)
    const chosen = chooseNext(targets, text(args['outcome']), text(args['next']))
    if (!chosen.ok && targets.length > 0)
      return fail(
        chosen.reason === 'ambiguous' ? 'AMBIGUOUS_TRANSITION' : 'INVALID_TRANSITION',
        chosen.reason === 'ambiguous'
          ? `${chosen.holding.length} transitions hold for this step (${chosen.holding.map((t) => t.to).join(', ')}); name one with next.`
          : `"${chosen.next}" is not an allowed next step.`,
        { allowedNext: targets },
      )
    const next = chosen.ok ? chosen.next : undefined
    // An engine step that finishes without one of its required outputs fails with that same
    // `missing` reason, so a gate never looks like a plain absent command.
    const unrecorded = [
      ...missing,
      ...unrecordedRequiredOutputs(f, step)
        .filter(
          (m) =>
            !def.outputs.some(
              (o) =>
                f.graph.artifacts[o]?.verify?.trim().startsWith('file:') ||
                (f.graph.artifacts[o]?.kind === 'file' && f.graph.artifacts[o]?.at?.trim()),
            ),
        )
        .map((m) => m.name),
    ]
    const settled =
      unrecorded.length > 0
        ? [finishRow('failed', { failure: `missing ${unrecorded.join(', ')}` })]
        : await settle(next, { ...(next ? { next } : {}) })
    return {
      step,
      attempt,
      kind: 'engine',
      exitCode,
      claimedSeq,
      moves,
      changes: [...artifactChanges, ...settled],
    }
  })()
}

/**
 * Marks a request `stale` or `rejected` in its own small changeset and reports the mark instead
 * of the refusal that produced it. The mark IS the answer the person gets, so the tool succeeds
 * at marking even though the action was refused: the queue must say what happened to the ask.
 */
async function markRequest(
  root: string,
  run: string,
  id: string,
  seq: number,
  status: 'stale' | 'rejected',
  meta: { title: string; reason: string },
): Promise<RecordResult | ToolError> {
  const committed = await commit(
    root,
    [
      seqGuard(run, seq),
      {
        op: 'set_fields',
        target: `${run}@${id}`,
        from: JSON.stringify({ status: 'pending' }),
        to: JSON.stringify({ status, reason: meta.reason }),
        evidence: 'decision',
      },
    ],
    { title: meta.title, actor: 'agent', kind: 'agent', run: runContext(run) },
  )
  if (!committed.ok) return committed
  const after = await reload(root, run)
  if (!after.ok) return after
  return { ...after, changeset: committed.changeset }
}

/** A request whose action the planner refused: mark it, and report the planner's refusal. */
async function rejectRequest(
  root: string,
  read: { run: { id: string; seq: number } },
  requestId: string | undefined,
  refused: ToolError,
): Promise<RecordResult | ToolError> {
  if (requestId === undefined) return refused
  await markRequest(root, read.run.id, requestId, read.run.seq, 'rejected', {
    title: `request ${requestId} rejected`,
    reason: `${refused.code}: ${refused.detail}`,
  })
  return refused
}

/**
 * The apply refused the state a completion gives to an object: a condition is unmet, or a person
 * must review that change. Nothing landed, and the changeset goes away, so nobody can apply the
 * completion of a step by accepting it later. A command that already ran keeps its claim.
 */
async function refusedMove(
  root: string,
  run: string,
  planned: Planned,
  refused: ToolError,
): Promise<ToolError> {
  const path = refused['changeset']
  if (typeof path === 'string') await rm(join(root, ...path.split('/')), { force: true })
  const errors = (refused['errors'] ?? []) as Array<{ code?: string; message: string }>
  const moves = planned.changes
    .filter((c) => c.op === 'update_field' && !c.target.startsWith(`${run}@`))
    .map((c) => `${c.target} = "${String(c.to)}"`)
  return fail(
    'OBJECT_STATE_REFUSED',
    `Step "${planned.step}" was not completed: ${errors.map((e) => e.message).join('; ')}. Ask a person to set ${moves.join(', ')} in the console, with a reason if they continue anyway, and complete the step again.`,
    { step: planned.step, objects: planned.moves, errors },
  )
}

/* ── compact completion ──────────────────────────────────────── */

/**
 * The run as it would read with `changes` applied: every `set_fields` on a step row or an
 * artifact row is merged into the in-memory model, so a later part of the same completion is
 * planned against what the earlier parts record. Nothing is written.
 */
function overlayRun(f: FoldedRun, changes: Change[]): FoldedRun['run'] {
  const steps = { ...f.run.steps }
  const artifacts = { ...f.run.artifacts }
  const inputs = { ...f.run.inputs }
  const objects = { ...f.run.objects }
  const objectOf = Object.fromEntries(Object.keys(objects).map((name) => [inputSlugOf(name), name]))
  const prefix = `${f.run.id}@`
  for (const c of changes) {
    if (c.op === 'add_element' && c.concept === 'Run Input' && c.slug && typeof c.to === 'string') {
      const to = JSON.parse(c.to) as { value?: string; rev?: string }
      inputs[c.slug] = {
        ...(to.value !== undefined ? { value: to.value } : {}),
        ...(to.rev !== undefined ? { rev: to.rev } : {}),
      }
      continue
    }
    if (c.op !== 'set_fields' || typeof c.to !== 'string' || !c.target.startsWith(prefix)) continue
    const slug = c.target.slice(prefix.length)
    const to = JSON.parse(c.to) as Record<string, unknown>
    const str = (v: unknown): string | undefined =>
      v === '' || v === undefined ? undefined : String(v)
    if (f.graph.steps[slug]) {
      const row: StepRow = { ...rowOf({ ...f, run: { ...f.run, steps } }, slug) }
      for (const [k, v] of Object.entries(to)) {
        if (k === 'status') row.status = v as StepRow['status']
        else if (k === 'attempt') row.attempt = Number(v)
        else if (k === 'inputs')
          row.inputs =
            typeof v === 'string' ? (JSON.parse(v || '{}') as Record<string, string>) : {}
        else if (k === 'timeout_ms') row.timeoutMs = Number(v)
        else if (k === 'claimed_at') row.claimedAt = str(v)
        else if (k === 'waiting_on') row.waitingOn = str(v)
        else if (k === 'result_rev') row.resultRev = str(v)
        else if (
          k === 'outcome' ||
          k === 'next' ||
          k === 'failure' ||
          k === 'holder' ||
          k === 'result' ||
          k === 'reason'
        )
          row[k] = str(v)
      }
      steps[slug] = row
    } else if (f.graph.artifacts[slug]) {
      artifacts[slug] = { ...artifacts[slug], ...(to as object) } as (typeof artifacts)[string]
    } else if (objectOf[slug] !== undefined) {
      const name = objectOf[slug]!
      objects[name] = {
        address: objects[name]!.address,
        ...(str(to['state']) !== undefined ? { state: str(to['state']) } : {}),
        ...(str(to['change']) !== undefined ? { change: str(to['change']) } : {}),
      }
    } else if (inputs[slug] !== undefined) {
      inputs[slug] = {
        ...inputs[slug],
        ...(to['value'] !== undefined ? { value: String(to['value']) } : {}),
        ...(to['rev'] !== undefined ? { rev: String(to['rev']) } : {}),
      }
    }
  }
  return {
    ...f.run,
    steps,
    artifacts,
    inputs,
    ...(f.run.objects ? { objects } : {}),
  }
}

/** Refolds the run with `changes` overlaid; the plan of the next part reads this. */
async function overlaid(
  root: string,
  f: FoldedRun,
  changes: Change[],
): Promise<{ ok: true; folded: FoldedRun } | ToolError> {
  return changes.length === 0
    ? { ok: true, folded: f }
    : foldStoredRun(root, overlayRun(f, changes))
}

/** The `artifacts` argument: an array of `{ fact, field, value?, rev?, step? }`, or its JSON text. */
function artifactsArg(raw: unknown): { list: Record<string, unknown>[] } | ToolError {
  let value = raw
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw)
    } catch {
      value = undefined
    }
  }
  if (
    !Array.isArray(value) ||
    value.some((e) => e === null || typeof e !== 'object' || Array.isArray(e))
  )
    return fail(
      'INVALID_ARGUMENT',
      'artifacts must be an array of { fact, field, value?, rev?, step? }.',
    )
  return { list: value as Record<string, unknown>[] }
}

/** The `finish` argument: `true` or `"completed"` closes the run completed, `"failed"` failed. */
function finishArg(raw: unknown): { outcome: 'completed' | 'failed' } | ToolError {
  if (raw === true || raw === 'completed') return { outcome: 'completed' }
  if (raw === 'failed') return { outcome: 'failed' }
  return fail('INVALID_ARGUMENT', 'finish is true, "completed" or "failed".')
}

export async function procedureRecord(
  root: string,
  args: Record<string, unknown>,
): Promise<RecordResult | ToolError> {
  const requestId = text(args['request'])
  const action = text(args['action']) as RecordAction | undefined
  if (requestId === undefined && (!action || !ACTIONS.includes(action)))
    return fail(
      'INVALID_ACTION',
      `action must be one of ${ACTIONS.join(', ')} unless a request names it.`,
    )
  if (action !== undefined && !ACTIONS.includes(action))
    return fail('INVALID_ACTION', `action must be one of ${ACTIONS.join(', ')}.`)
  const runId = text(args['run'])
  if (!runId) return fail('INVALID_ARGUMENT', 'run must be a non-empty run id.')

  // The compact form (S8): `artifacts` and `finish` ride on a direct `complete` only, so one
  // completion writes the claim, the step's artifacts, the completion and the closing of the
  // run in ONE atomic changeset. Both are checked before anything is read or written.
  if (
    (args['artifacts'] !== undefined || args['finish'] !== undefined) &&
    (requestId !== undefined || action !== 'complete')
  )
    return fail(
      'INVALID_ARGUMENT',
      'artifacts and finish travel only with action complete, never with a request.',
    )
  const artifactList =
    args['artifacts'] !== undefined ? artifactsArg(args['artifacts']) : { list: [] }
  if ('ok' in artifactList) return artifactList
  const finishWith = args['finish'] !== undefined ? finishArg(args['finish']) : undefined
  if (finishWith !== undefined && 'ok' in finishWith) return finishWith

  for (const name of ['objects', 'reason'] as const)
    if (
      args[name] !== undefined &&
      requestId === undefined &&
      action !== 'complete' &&
      !(name === 'reason' && action === 'pause')
    )
      return fail('INVALID_ARGUMENT', `${name} travels only with action complete.`)

  const read = await readRun(root, runId)
  if (!read.ok) return read
  const folded = await foldStoredRun(root, read.run)
  if (!folded.ok) return folded

  // A request is consumed here and marked in the same changeset that records the action: one
  // read, one plan, one write. An action given alongside a request is refused rather than
  // merged, so nobody can feed two intents into one call.
  let effectiveArgs = args
  let resolvedAction = action
  let requestMark: Change | undefined
  if (requestId !== undefined) {
    if (action !== undefined)
      return fail(
        'INVALID_ARGUMENT',
        'give a request or an action, never both: the request already names the action.',
      )
    // A deliverable consumed with a request is the person's own; the caller never adds one.
    if (args['outputs'] !== undefined)
      return fail(
        'INVALID_ARGUMENT',
        'give a request or outputs, never both: the outputs of a request are the ones the person attached to it.',
      )
    const request = read.run.requests[requestId]
    if (!request) return fail('REQUEST_NOT_FOUND', `Run "${runId}" has no request "${requestId}".`)
    if (request.status !== 'pending')
      return fail(
        'REQUEST_NOT_PENDING',
        `Request "${requestId}" is ${request.status}; only a pending request can be consumed.`,
      )
    const currentSeq = read.run.seq
    const targetStep = request.step ?? folded.folded.state.currentStep
    const stepRow = targetStep ? read.run.steps[targetStep] : undefined
    const stepStatus = stepRow?.status ?? 'pending'
    const stepName = (targetStep && folded.folded.graph.steps[targetStep]?.name) || targetStep

    let isStale = false
    let staleReason = ''
    if (request.baseSeq === undefined) {
      isStale = true
      staleReason = `Request "${requestId}" carries no baseSeq.`
    } else if (request.baseSeq > currentSeq) {
      isStale = true
      staleReason = `Request "${requestId}" was made at future seq ${request.baseSeq}; run is at ${currentSeq}.`
    } else if (request.baseSeq < currentSeq) {
      // The run advanced since the request was made. A request is only stale if the step it
      // targets moved away from the state the action needed.
      if (
        targetStep &&
        request.action === 'start' &&
        (stepStatus === 'active' || stepStatus === 'done')
      ) {
        isStale = true
        staleReason = staleStepReason(stepName, stepStatus, 'start')
      } else if (
        targetStep &&
        (request.action === 'complete' || request.action === 'fail') &&
        stepStatus !== 'active' &&
        stepStatus !== 'waiting'
      ) {
        isStale = true
        staleReason = staleStepReason(stepName, stepStatus, request.action)
      } else if (targetStep && request.action === 'wait' && stepStatus !== 'active') {
        isStale = true
        staleReason = staleStepReason(stepName, stepStatus, 'wait')
      }
    }

    if (isStale) {
      const marked = await markRequest(root, runId, requestId, currentSeq, 'stale', {
        title: `request ${requestId} stale`,
        reason: staleReason,
      })
      if ('ok' in marked && !marked.ok) return marked
      return fail(
        'REQUEST_STALE',
        `Request "${requestId}" was made at seq ${request.baseSeq ?? '?'}; the run is at ${currentSeq}. It is marked stale: ${staleReason}`,
        { request: requestId, baseSeq: request.baseSeq, seq: currentSeq },
      )
    }
    resolvedAction = request.action
    effectiveArgs = {
      ...args,
      action: request.action,
      ...(request.step !== undefined ? { step: request.step } : {}),
      ...(request.outcome !== undefined ? { outcome: request.outcome } : {}),
      ...(request.value !== undefined ? { value: request.value } : {}),
      ...(request.outputs !== undefined ? { outputs: request.outputs } : {}),
    }
    requestMark = {
      op: 'set_fields',
      target: `${runId}@${requestId}`,
      from: JSON.stringify({ status: 'pending' }),
      to: JSON.stringify({ status: 'done' }),
      evidence: 'decision',
    }
  }

  // Private outputs (runs spec, "Artifacts") travel only with a completion, from a
  // request's requested_outputs or the outputs argument alike. They are validated before
  // anything is written, and the completion is planned against the run with their artifact
  // rows applied, so the MISSING_OUTPUT gate sees them as recorded by this step. A step the
  // planner will refuse anyway (not current, run closed) is left to its refusal.
  let target = folded.folded

  // A direct `complete` on the current step that was not started claims it first, with the
  // same plan (and the same refusals) as `start`. The claim is planned now and folded into the
  // run the rest of the call reads, and it lands in the completion's changeset: the claim and
  // the completion become ONE `set_fields` on the step row, guarded by the row as it stands.
  // A request keeps its own staleness rules, so it never claims implicitly.
  let claim: Planned | undefined
  if (requestId === undefined && resolvedAction === 'complete') {
    const located = stepFor(target, effectiveArgs)
    const status = located.ok ? target.state.steps[located.step]!.status : undefined
    if (status === 'pending' || status === 'failed' || status === 'reopened') {
      const started = await plan(target, 'start', effectiveArgs, root)
      if ('ok' in started) return started
      const next = await overlaid(root, target, started.changes)
      if (!next.ok) return next
      target = next.folded
      claim = started
    }
  }

  let staged: Exclude<ReturnType<typeof stageOutputs>, ToolError> | undefined
  if (effectiveArgs['outputs'] !== undefined) {
    if (resolvedAction !== 'complete')
      return rejectRequest(
        root,
        read,
        requestId,
        fail('INVALID_OUTPUT', `outputs travel only with action complete, not ${resolvedAction}.`),
      )
    const located = stepFor(target, effectiveArgs)
    if (located.ok) {
      const outputs = stageOutputs(root, target, located.step, effectiveArgs['outputs'])
      if ('ok' in outputs) return rejectRequest(root, read, requestId, outputs)
      const overlaid = await foldStoredRun(root, outputs.run)
      if (!overlaid.ok) return overlaid
      target = overlaid.folded
      staged = outputs
    }
  }

  // The artifacts a completion carries are planned one by one exactly as `action=artifact`
  // plans them, each against the run with the earlier ones applied, so the completion's
  // MISSING_OUTPUT gate sees them. Any refusal refuses the whole call before anything lands.
  const recorded: Change[] = []
  for (const entry of artifactList.list) {
    const one = await plan(target, 'artifact', entry, root)
    if ('ok' in one) return one
    const next = await overlaid(root, target, one.changes)
    if (!next.ok) return next
    target = next.folded
    recorded.push(...one.changes)
  }

  const planned = await plan(target, resolvedAction!, effectiveArgs, root)
  if ('ok' in planned) return rejectRequest(root, read, requestId, planned)

  // `finish` closes the run in the same changeset, planned exactly as `action=finish` against
  // the run as this completion leaves it. A run the completion does not make closable refuses
  // the whole call (CANNOT_COMPLETE, MISSING_OUTPUT), so nothing is written.
  if (finishWith !== undefined) {
    const after = await overlaid(root, target, planned.changes)
    if (!after.ok) return after
    const closing = await plan(after.folded, 'finish', { outcome: finishWith.outcome }, root)
    if ('ok' in closing) return closing
    planned.changes = [...planned.changes, ...closing.changes]
    planned.close = true
  }

  // The implicit claim and the completion are one `set_fields` on the step row: `from` is
  // evaluated against the model as it stands, so the completion cannot guard the `active`
  // status its claim writes in the same batch. The claim's guard fences the whole write.
  // The claim's own resets (a loop pass's earlier outputs back to `produced`) go first, ahead
  // of the outputs and artifacts this call records again.
  let claimResets: Change[] = []
  if (claim) {
    const [claimRow, ...claimRest] = claim.changes as [Change, ...Change[]]
    claimResets = claimRest
    // A FAILED row cannot jump to `done` (the Step Run lifecycle declares only
    // `failed -> active`), so merging would write an undeclared edge. Its claim stays its own
    // change, ahead of the completion: the changeset's `from` and transition checks read the
    // running state, so the completion starts from the `active` the claim writes (UP-19).
    const claimedFrom =
      typeof claimRow.from === 'string'
        ? (JSON.parse(claimRow.from) as Record<string, unknown>)
        : {}
    if (claimedFrom['status'] === 'failed') {
      claimResets = [claimRow, ...claimRest]
      planned.changes = [...recorded, ...planned.changes]
    } else
      planned.changes = [
        ...recorded,
        ...planned.changes.map((c) =>
          c.op === 'set_fields' && c.target === claimRow.target
            ? {
                ...c,
                from: claimRow.from,
                to: JSON.stringify({
                  ...(JSON.parse(claimRow.to as string) as object),
                  ...(JSON.parse(c.to as string) as object),
                }),
              }
            : c,
        ),
      ]
  } else planned.changes = [...recorded, ...planned.changes]

  const kind = planned.kind ?? 'agent'
  const actor = text(args['actor']) ?? kind
  const run = read.run.id
  // A plan that already wrote its own claim continues the counter it advanced.
  let seq = planned.claimedSeq ?? read.run.seq
  if (planned.kind === 'engine') {
    const fresh = await readRun(root, run)
    if (fresh.ok) seq = fresh.run.seq
  }
  const changes: Change[] = [
    seqGuard(run, seq),
    ...claimResets,
    ...(staged?.changes ?? []),
    ...planned.changes,
  ]
  if (requestMark) changes.push(requestMark)
  if (planned.close) changes.push({ op: 'close_model', target: run, evidence: 'decision' })
  // The output files land right before the commit that records them, and go away again when
  // that commit does not apply: the run folder never holds an output its model does not pin.
  let rollback: (() => Promise<void>) | undefined
  if (staged && staged.outputs.length > 0) {
    try {
      rollback = await writeOutputs(root, staged.outputs)
    } catch (err) {
      return fail('APPLY_FAILED', `The run outputs could not be written: ${(err as Error).message}`)
    }
  }
  let committed = await commit(root, changes, {
    title: `${resolvedAction} ${run}`,
    actor,
    kind,
    run: runContext(run, planned.step),
  })
  if (!committed.ok && committed.code === 'RUN_BUSY' && planned.kind === 'engine') {
    // Retry completion once if another writer bumped seq at this exact instant
    const fresh = await readRun(root, run)
    if (
      fresh.ok &&
      fresh.run.steps[planned.step!]?.status === 'active' &&
      fresh.run.steps[planned.step!]?.attempt === planned.attempt
    ) {
      const retryChanges = [seqGuard(run, fresh.run.seq), ...planned.changes]
      if (requestMark) retryChanges.push(requestMark)
      if (planned.close) retryChanges.push({ op: 'close_model', target: run, evidence: 'decision' })
      committed = await commit(root, retryChanges, {
        title: `${resolvedAction} ${run}`,
        actor,
        kind,
        run: runContext(run, planned.step),
      })
    }
  }
  if (!committed.ok) {
    await rollback?.()
    if (committed.code !== 'APPLY_FAILED' || !planned.moves?.length) return committed
    return await refusedMove(root, run, planned, committed)
  }
  const after = await reload(root, run)
  if (!after.ok) return after
  const warnings: Array<{ code: string; message: string }> = []
  if (resolvedAction === 'complete' && planned.step !== undefined) {
    const notRun = await callNotRunWarning(root, run, target, planned.step)
    if (notRun) warnings.push(notRun)
    const mismatch = await decisionMismatchWarning(root, run, planned.step)
    if (mismatch) warnings.push(mismatch)
  }
  return {
    ...after,
    ...(warnings.length > 0 ? { warnings } : {}),
    changeset: committed.changeset,
    ...(planned.kind === 'engine' ? { exitCode: planned.exitCode } : {}),
  }
}
