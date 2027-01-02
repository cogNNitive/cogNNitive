import { readFileSync, statSync } from 'node:fs'
import { readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join, posix, relative, resolve } from 'node:path'
import { isInsideRoot, isSafeRelativeId } from '@cognnitive/nn-core/engine/path-guard'
import {
  crashProbe,
  currentInputRevsOf,
  elementLiveRev,
  externalInputRevOf,
  decidedOutcomeOf,
  decisionMismatchOf,
  findRetiredRunFields,
  hasLegacyExecutionsDomain,
  legacyExecutionsDetail,
  fillSlots,
  foldRun,
  inputSlugOf,
  loadChangeLog,
  parseKnowledge,
  previousStepOf,
  procedureGraph,
  procedureIdOf,
  resolveBlueprintPackage,
  runAttemptsOf,
  runCompletionsOf,
  runModelOf,
  runPauseOf,
} from '@cognnitive/nn-core'
import type {
  ChangeLog,
  DecisionMismatch,
  GraphDiagnostic,
  ProcedureGraph,
  RunModel,
  RunState,
  SlotDecl,
} from '@cognnitive/nn-core'
import { findKnowledgeFile } from '@cognnitive/nn-core/engine/spec'
import type { NodeDomainIndex } from '@cognnitive/nn-core/engine/domain-index'
import { listScopedProcedures } from '@cognnitive/nn-core/engine/scoped-procedures'
import { listInstalledProcedures } from '@cognnitive/nn-core/engine/floor-procedures'
import { readHandoff } from './run-handoff.js'
import { runBanner, runConsoleUrl, runStepConsoleUrl } from './procedure-banner.js'
import { consoleFreshness, refreshFailureWarning } from './console-refresh.js'
import { personTurnMessage, returnToCallerMessage } from './procedure-handoff.js'
import type { BannerInput } from './procedure-banner.js'
import type { RunHandoff } from './run-handoff.js'
import { sha256Hex } from '@cognnitive/nn-core'
import { describeObjects, resultPathOf, templateWrite } from './run-objects.js'

/**
 * Reading side of the procedure runner (design §3.3): a run is a `runs` instance
 * model; its state is never stored twice, it is folded from its own rows by nn-core
 * `foldRun` against the graph nn-core `procedureGraph` reads from the procedure model.
 * Nothing here writes.
 */

export interface ToolError {
  ok: false
  code: string
  detail: string
  [key: string]: unknown
}

export const fail = (
  code: string,
  detail: string,
  extra: Record<string, unknown> = {},
): ToolError => ({
  ok: false,
  code,
  detail,
  ...extra,
})

const FLOOR_PREFIX = 'bluepriNNt:'

export interface ResolvedProcedure {
  /** The id the procedure is listed under. */
  id: string
  /** Set when the ref was a `call::` slug (a Procedure element slug) rather than the id. */
  calledAs?: string
  /** What the run header records: a domain-relative document path, or `bluepriNNt:<package>/<doc>` for the floor. */
  address: string
  slots: readonly SlotDecl[]
  graph: ProcedureGraph
}

/**
 * The folder of the package a `bluepriNNt:<package>/<doc>` address names. The address records
 * the package the resolver chose, so the loader reads that package; the floor the domaiNN's own
 * `parent_spec` names today is only a default, never the authority for a stored address.
 */
async function floorPackageDir(root: string, address: string): Promise<string | null> {
  const rest = address.slice(FLOOR_PREFIX.length)
  const slash = rest.indexOf('/')
  if (slash <= 0) return null
  let pkg: Awaited<ReturnType<typeof resolveBlueprintPackage>>
  try {
    pkg = await resolveBlueprintPackage(root, rest.slice(0, slash))
  } catch {
    return null
  }
  if (!pkg) return null
  return pkg.isPackageDir ? pkg.packagePath : dirname(pkg.specFilePath)
}

/** Reads a procedure document by the address a run header records: a run walks a whole document. */
export async function loadProcedure(
  root: string,
  docAddress: string,
): Promise<{ ok: true; graph: ProcedureGraph } | ToolError> {
  let abs: string
  if (docAddress.startsWith(FLOOR_PREFIX)) {
    const packageDir = await floorPackageDir(root, docAddress)
    if (packageDir === null)
      return fail('PROCEDURE_NOT_FOUND', `No bluepriNNt package holds ${docAddress}.`)
    abs = join(packageDir, docAddress.slice(docAddress.indexOf('/') + 1))
  } else {
    abs = resolve(root, docAddress)
    if (!isInsideRoot(root, abs))
      return fail('PROCEDURE_NOT_FOUND', `${docAddress} is outside the domain root.`)
  }
  let text: string
  try {
    text = await readFile(abs, 'utf-8')
  } catch {
    return fail('PROCEDURE_NOT_FOUND', `The procedure document ${docAddress} cannot be read.`)
  }
  return { ok: true, graph: procedureGraph(parseKnowledge(text)) }
}

/**
 * Resolves a procedure with the existing precedence (`list_blueprint_procedures` with a path):
 * an id is the selected definition visible from `scope`; a `.md` path is that domain document.
 * An id no scope declares is looked up in the bluepriNNt packages installed in the domaiNN, and
 * only exactly one declaration resolves it: several are refused naming every candidate, because
 * the scan order is not a choice the caller made.
 */
export async function resolveProcedure(
  root: string,
  ref: string,
  scope = '.',
  /** The document of the run that is calling: a `call::` slug is read in its folder first. */
  callerDoc?: string,
): Promise<{ ok: true; procedure: ResolvedProcedure } | ToolError> {
  const target = ref
  const byPath = target.endsWith('.md')
  const qualified = byPath ? null : splitQualifiedCall(target)
  if (qualified) return resolveQualifiedCall(root, scope, qualified, target)
  const doc = byPath ? posix.normalize(target.replace(/\\/g, '/')) : undefined
  // A document is read in its own chain, so the floor is the bluepriNNt its own `parent_spec`
  // names; an id is read from the scope the caller named.
  const listing = await listScopedProcedures(root, doc ?? scope)
  if (!listing.ok) return fail(listing.code, listing.detail)
  let entry = listing.procedures.find((p) =>
    doc ? p.doc === doc && p.source_kind === 'scope' : p.id === target && p.status === 'selected',
  )
  // The last step of the precedence: an id that only bluepriNNt packages ship is startable
  // when exactly one installed package declares it.
  let declaredBy: string[] = []
  if (!entry && !byPath) {
    const installed = await listInstalledProcedures(root)
    declaredBy = installed
      .filter((p) => p.procedures.some((d) => d.id === target))
      .map((p) => p.name)
    if (declaredBy.length === 1) {
      const scoped = await listScopedProcedures(root, scope, {}, declaredBy[0])
      if (!scoped.ok) return fail(scoped.code, scoped.detail)
      entry = scoped.procedures.find((p) => p.id === target && p.status === 'selected')
    }
  }
  // A `call::` names the called Procedure by its element slug, not by the id its document is
  // listed under: accept the slug when exactly one procedure of the scope carries it.
  let calledAs: string | undefined
  if (!entry && !byPath && declaredBy.length === 0) {
    const called = await findCalledProcedure(root, listing.procedures, target, callerDoc)
    if (called.kind === 'ambiguous')
      return fail(
        'PROCEDURE_NOT_FOUND',
        `"${target}" is the slug of ${called.ids.length} procedures (${called.ids.join(', ')}); start one by its id.`,
      )
    if (called.kind === 'found') {
      entry = called.entry
      calledAs = target
    }
  }
  if (!entry) {
    if (declaredBy.length > 1)
      return fail(
        'PROCEDURE_NOT_FOUND',
        `Procedure "${target}" is declared by ${declaredBy.length} installed bluepriNNts (${declaredBy.join(', ')}), and neither a scope nor the document's parent_spec chooses one.`,
      )
    return fail('PROCEDURE_NOT_FOUND', `No procedure "${target}" is visible from "${scope}".`)
  }
  const document = entry.source_kind === 'blueprint' ? `${entry.source}/${entry.doc}` : entry.doc
  const loaded = await loadProcedure(root, document)
  if (!loaded.ok) return loaded
  return {
    ok: true,
    procedure: {
      id: entry.id,
      ...(calledAs !== undefined ? { calledAs } : {}),
      address: document,
      slots: entry.slots,
      graph: loaded.graph,
    },
  }
}

type ScopedEntry = Extract<
  Awaited<ReturnType<typeof listScopedProcedures>>,
  { ok: true }
>['procedures'][number]

const documentOf = (e: ScopedEntry): string =>
  e.source_kind === 'blueprint' ? `${e.source}/${e.doc}` : e.doc

/**
 * `<package>/<slug>`: a `call::` that names a Procedure of another installed bluepriNNt package
 * instead of one of the calling document's own folder. A file name (`.md`) and a `{slot}` are
 * not one.
 */
export function splitQualifiedCall(call: string): { pkg: string; slug: string } | null {
  const m = /^([^/{}\s]+)\/([^/{}\s]+)$/.exec(call)
  return m && !/\.md$/i.test(call) ? { pkg: m[1]!, slug: m[2]! } : null
}

/**
 * Resolves `<package>/<slug>`: the Procedure element `slug` among the procedures `package`
 * ships. The package is read as the floor, so a scope procedure of the same id never hides it
 * from a call that names its package.
 */
export async function resolveQualifiedCall(
  root: string,
  scope: string,
  q: { pkg: string; slug: string },
  ref: string,
): Promise<{ ok: true; procedure: ResolvedProcedure } | ToolError> {
  const installed = await listInstalledProcedures(root)
  if (!installed.some((p) => p.name === q.pkg))
    return fail(
      'PROCEDURE_NOT_FOUND',
      `"${ref}" names the package "${q.pkg}", which is not installed in this domaiNN or ships no procedures.`,
      { reason: 'package' },
    )
  const listing = await listScopedProcedures(root, scope, {}, q.pkg)
  if (!listing.ok) return fail(listing.code, listing.detail)
  const called = await findCalledProcedure(root, listing.procedures, q.slug, undefined, q.pkg)
  if (called.kind === 'ambiguous')
    return fail(
      'PROCEDURE_NOT_FOUND',
      `"${ref}" is the slug of ${called.ids.length} procedures of "${q.pkg}" (${called.ids.join(', ')}); start one by its id.`,
    )
  if (called.kind === 'none')
    return fail(
      'PROCEDURE_NOT_FOUND',
      `The package "${q.pkg}" declares no procedure "${q.slug}".`,
      { reason: 'slug' },
    )
  const document = documentOf(called.entry)
  const loaded = await loadProcedure(root, document)
  if (!loaded.ok) return loaded
  return {
    ok: true,
    procedure: {
      id: called.entry.id,
      calledAs: ref,
      address: document,
      slots: called.entry.slots,
      graph: loaded.graph,
    },
  }
}

/**
 * The selected procedure whose Procedure element slug is `slug` (what `call::` names). With a
 * calling document, only procedures in its folder count, as in the console; without one, every
 * procedure of the listing does. With `pkg`, the procedures that package ships count, whatever
 * the caller's folder. Two matches are never guessed between.
 */
async function findCalledProcedure(
  root: string,
  procedures: readonly ScopedEntry[],
  slug: string,
  callerDoc?: string,
  pkg?: string,
): Promise<
  | { kind: 'found'; entry: ScopedEntry; name?: string }
  | { kind: 'ambiguous'; ids: string[] }
  | { kind: 'none' }
> {
  const dir = pkg === undefined && callerDoc ? posix.dirname(callerDoc) : undefined
  const matches: Array<{ entry: ScopedEntry; name?: string }> = []
  for (const e of procedures) {
    if (pkg !== undefined) {
      if (e.source !== `${FLOOR_PREFIX}${pkg}`) continue
    } else if (e.status !== 'selected') continue
    if (dir !== undefined && posix.dirname(documentOf(e)) !== dir) continue
    const loaded = await loadProcedure(root, documentOf(e))
    if (loaded.ok && loaded.graph.procedure?.slug === slug) {
      const name = loaded.graph.procedure.name
      matches.push({ entry: e, ...(name ? { name } : {}) })
    }
  }
  if (matches.length === 1) return { kind: 'found', ...matches[0]! }
  if (matches.length > 1) return { kind: 'ambiguous', ids: matches.map((m) => m.entry.id) }
  return { kind: 'none' }
}

/** What a step's `call::` resolves to: the slug as written (slots filled) and the id to start. */
export interface CallView {
  slug: string
  /**
   * What `procedure_start` takes for the called procedure: its id, or the qualified call itself
   * for a procedure of another package; absent when it cannot be resolved.
   */
  procedure?: string
  /**
   * The called procedure's display name, the label of the console's "Run <name>" button. Only the
   * handoff text reads it: `step.call` in the state carries `slug` and `procedure`.
   */
  name?: string
}

/**
 * Resolves the `call::` of a step against the procedures visible from the run's own document.
 * A slot form (`{name}`) is filled from the run's parameters first.
 */
export async function resolveStepCall(
  f: Pick<FoldedRun, 'run' | 'graph' | 'root'>,
  step: string,
): Promise<CallView | undefined> {
  const raw = f.graph.steps[step]?.call
  if (raw === undefined) return undefined
  const slug = substitute(raw, slotValuesOf(f.run)) ?? raw
  if (/^\{[^{}]+\}$/.test(slug)) return { slug }
  const qualified = splitQualifiedCall(slug)
  if (qualified) {
    // `procedure_start` takes the qualified call itself: an id is not unique across packages.
    const resolved = await resolveQualifiedCall(f.root, '.', qualified, slug)
    if (!resolved.ok) return { slug }
    const name = resolved.procedure.graph.procedure?.name
    return { slug, procedure: slug, ...(name ? { name } : {}) }
  }
  const listing = await listScopedProcedures(f.root, '.')
  if (!listing.ok) return { slug }
  const found = await findCalledProcedure(f.root, listing.procedures, slug, f.run.procedure)
  return found.kind === 'found'
    ? { slug, procedure: found.entry.id, ...(found.name ? { name: found.name } : {}) }
    : { slug }
}

/**
 * The step of the calling run that started this one: who performs it and what a person calls it
 * (the procedure's name and the step's title). Empty when the caller cannot be read.
 */
async function callerStepInfo(
  root: string,
  callerRun: string,
  callerStep: string,
): Promise<{ executor?: string; stepName?: string; procedureName?: string }> {
  const read = await readRun(root, callerRun)
  if (!read.ok) return {}
  const loaded = await loadProcedure(root, read.run.procedure)
  if (!loaded.ok) return {}
  const step = loaded.graph.steps[callerStep]
  const procedureName = loaded.graph.procedure?.name
  return {
    ...(step?.executor !== undefined ? { executor: step.executor } : {}),
    ...(step?.name ? { stepName: step.name } : {}),
    ...(procedureName ? { procedureName } : {}),
  }
}

/** A run started from a `call::` step of another run, with how it stands. */
export interface CalledRun {
  run: string
  status: RunState['status']
}

/** A called run with what the handoff of its caller needs: its procedure and whose turn it is. */
export interface CalledRunDetail extends CalledRun {
  /** The procedure address the run was started from. */
  procedure: string
  /** Whose turn the open run waits on; absent once the run is paused or finished. */
  turn?: 'person' | 'agent'
  /** What a completed run decided for itself (its last recorded outcome); absent otherwise. */
  outcome?: string
}

/**
 * The runs whose `caller` is this step of this run, with their procedure and, while open, whose
 * turn it is. Scans `runs/`; a run that cannot be read is left out.
 */
export async function calledRunDetailsOf(
  root: string,
  runId: string,
  step: string,
): Promise<CalledRunDetail[]> {
  const address = `${runId}@${step}`
  let names: string[]
  try {
    names = readdirSync(join(root, 'runs'), { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name !== runId)
      .map((e) => e.name)
      .sort()
  } catch {
    return []
  }
  const out: CalledRunDetail[] = []
  for (const name of names) {
    const read = await readRun(root, name)
    if (!read.ok || read.run.caller !== address) continue
    const folded = await foldStoredRun(root, read.run)
    if (!folded.ok) continue
    const { state, graph } = folded.folded
    const executor = state.currentStep ? graph.steps[state.currentStep]?.executor : undefined
    const outcome = state.status === 'completed' ? decidedOutcomeOf(graph, state) : undefined
    out.push({
      run: name,
      status: state.status,
      procedure: read.run.procedure,
      ...(state.status === 'open' && executor !== undefined
        ? { turn: executor === 'human' ? ('person' as const) : ('agent' as const) }
        : {}),
      ...(outcome !== undefined ? { outcome } : {}),
    })
  }
  return out
}

/** The runs started from this step of this run, so the caller can see a called run finished without opening it. */
export async function calledRunsOf(
  root: string,
  runId: string,
  step: string,
): Promise<CalledRun[]> {
  return (await calledRunDetailsOf(root, runId, step)).map(({ run, status }) => ({ run, status }))
}

/**
 * The mismatch between the outcome a call step was completed with and what its called run
 * decided for itself (`state.steps[step].decisionMismatch`), or null. Warn-only: nothing here
 * ever blocks a completion. Needs the called runs, so only a reader of the domaiNN can derive it.
 */
export async function decisionMismatchOfStep(
  f: Pick<FoldedRun, 'run' | 'graph' | 'state' | 'root'>,
  step: string,
): Promise<DecisionMismatch | null> {
  if (f.graph.steps[step]?.call === undefined) return null
  const row = f.state.steps[step]
  if (row?.status !== 'done' || row.outcome === undefined) return null
  const called = (await calledRunDetailsOf(f.root, f.run.id, step)).filter(
    (r) => r.status === 'completed',
  )
  return decisionMismatchOf(row.outcome, called)
}

/**
 * What a call step whose called run was cancelled needs next: the called run is no call at all,
 * so the step either calls again or the run ends. Undefined while a called run is live or
 * completed, or when nothing was cancelled.
 */
export function cancelledCallHint(
  run: string,
  step: string,
  calledRuns: ReadonlyArray<{ run: string; status: string }>,
): string | undefined {
  if (calledRuns.some((r) => r.status !== 'cancelled' && r.status !== 'failed')) return undefined
  const cancelled = calledRuns.filter((r) => r.status === 'cancelled')
  if (cancelled.length === 0) return undefined
  return (
    `Called run ${cancelled.map((r) => r.run).join(', ')} was cancelled. ` +
    `Start a new called run from this step (procedure_start with caller ${run}@${step}) and wait for it, or cancel this run.`
  )
}

export interface RunRecord extends RunModel {
  id: string
  /** Whether the run model carries the `close_model` event (frontmatter `closed`). */
  closed: boolean
}

/**
 * Reads a run instance model: its header and its step and artifact rows. `index` is a domain
 * index built for `root` earlier in the same tool call (see `findKnowledgeFile`), so a sweep
 * over many runs resolves them all against one index.
 */
export async function readRun(
  root: string,
  run: unknown,
  opts: { index?: NodeDomainIndex } = {},
): Promise<{ ok: true; run: RunRecord } | ToolError> {
  if (typeof run !== 'string' || run.trim() === '')
    return fail('INVALID_ARGUMENT', 'run must be a non-empty run id.')
  let file: string | null
  try {
    file = await findKnowledgeFile(root, run.trim(), { index: opts.index })
  } catch {
    file = null
  }
  if (!file) {
    if (hasLegacyExecutionsDomain(root)) {
      return fail('LEGACY_EXECUTIONS_DOMAIN', legacyExecutionsDetail(root))
    }
    return fail('RUN_NOT_FOUND', `No run "${run}" exists in this domaiNN.`)
  }
  const model = parseKnowledge(await readFile(file, 'utf-8'))
  const runModel = runModelOf(model)
  if (!runModel) {
    const legacy = findRetiredRunFields(model)
    if (legacy) {
      return fail(legacy.code, legacy.detail)
    }
    if (
      hasLegacyExecutionsDomain(root) ||
      (model.elements.get('Procedure Execution') ?? []).length > 0
    ) {
      return fail('LEGACY_EXECUTIONS_DOMAIN', legacyExecutionsDetail(root))
    }
    return fail('RUN_NOT_FOUND', `"${run}" is not a Procedure Run.`)
  }
  return {
    ok: true,
    run: {
      id: run.trim(),
      ...runModel,
      closed: (model.frontmatter as Record<string, unknown>)['closed'] === true,
    },
  }
}

/** `{slot}` placeholders replaced by the run parameters; unknown placeholders are kept. */
export const substitute = (
  text: string | undefined,
  params: Record<string, unknown>,
): string | undefined =>
  text === undefined
    ? undefined
    : fillSlots(text, Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])))

/**
 * The values a run fills `{slot}` placeholders with: its parameters, the address of each of its
 * objects, the result of each step that left one (`{audit.result}`) and the built-in `{run}`.
 * None of the last three is stored as a parameter the person gave.
 */
export const slotValuesOf = (
  run: Pick<RunRecord, 'id' | 'params'> & Partial<Pick<RunRecord, 'objects' | 'steps'>>,
): Record<string, unknown> => ({
  ...run.params,
  ...Object.fromEntries(Object.entries(run.objects ?? {}).map(([k, v]) => [k, v.address])),
  ...Object.fromEntries(
    Object.entries(run.steps ?? {}).flatMap(([k, v]) =>
      v.result !== undefined ? [[`${k}.result`, v.result]] : [],
    ),
  ),
  run: run.id,
})

export interface FoldedRun {
  run: RunRecord
  graph: ProcedureGraph
  state: RunState
  /** The domaiNN root the run was read from, for a plan that must write before it executes. */
  root: string
}

/**
 * Resolves the live revision of an external input (`model@element` -> latest applied change ref;
 * domain-relative file -> sha256). Returns undefined when the value is not an address or regular
 * file (e.g., an opaque scalar, a directory, or an unrecorded fixture element).
 */
export function resolveExternalInputRev(
  root: string,
  value: string,
  cachedLog?: ChangeLog,
): string | undefined {
  return externalInputRevOf(value, {
    element: (address) => elementLiveRev(cachedLog ?? loadChangeLog(root), address),
    file: (normalized) => {
      if (!isSafeRelativeId(normalized) || !isInsideRoot(root, normalized)) return undefined
      const abs = join(root, ...normalized.split('/'))
      const entry = statSync(abs, { throwIfNoEntry: false })
      if (!entry?.isFile()) return undefined
      return sha256Hex(readFileSync(abs))
    },
  })
}

/**
 * Folds a run against its procedure. Crash derivation probes the holder of an `active`
 * engine step (design §3.3): a pid probe on this host, an age fallback beyond it. It never
 * reads the apply lock.
 */
export async function foldStoredRun(
  root: string,
  run: RunRecord,
): Promise<{ ok: true; folded: FoldedRun } | ToolError> {
  const loaded = await loadProcedure(root, run.procedure)
  if (!loaded.ok) return loaded
  let cachedLog: ChangeLog | undefined
  const log = () => (cachedLog ??= loadChangeLog(root))
  const currentRevs = currentInputRevsOf(loaded.graph, run, (val) =>
    resolveExternalInputRev(root, val, val.includes('@') ? log() : undefined),
  )
  const state = foldRun(loaded.graph, run, {
    defRev: run.defRev,
    runId: run.id,
    currentRevs,
    activeStepIsStale: (_slug, row) => crashProbe(row, { now: Date.now() }),
  })
  return { ok: true, folded: { run, graph: loaded.graph, state, root } }
}

export type RecordAction =
  | 'start'
  | 'run'
  | 'wait'
  | 'complete'
  | 'fail'
  | 'artifact'
  | 'input'
  | 'pause'
  | 'resume'
  | 'rebase'
  | 'cancel'
  | 'finish'

/** The step statuses from which an artifact fact may be reported. */
export const ARTIFACT_REPORTING: ReadonlySet<string> = new Set([
  'active',
  'waiting',
  'done',
  'reopened',
])

/** The `procedure_record` actions the fold allows now, in a stable order. */
export function allowedActions({ run, graph, state }: FoldedRun): RecordAction[] {
  if (run.closed || ['completed', 'failed', 'cancelled'].includes(state.status)) return []
  // Allowed in every open state, drift and pause included: recording an input is an external
  // fact, and pause/resume, cancel and finish never touch the walked path.
  const rest: RecordAction[] = [state.paused ? 'resume' : 'pause', 'cancel', 'finish']
  // Drift blocks every step action and every artifact fact until `rebase` is recorded
  // (`procedure-record.ts` `plan`), so the advertisement must not offer them.
  if (state.drift) return ['rebase', 'input', ...rest]
  // An artifact fact is reported by a step that started (`procedure-record.ts` refuses it
  // otherwise with STEP_NOT_STARTED), so it is offered only once some step can report it.
  const reporting = Object.values(state.steps).some((s) => ARTIFACT_REPORTING.has(s.status))
  const open: RecordAction[] = ['input', ...(reporting ? (['artifact'] as const) : []), ...rest]
  if (state.paused) return open
  const actions: RecordAction[] = []
  const current = state.currentStep
  if (current) {
    const status = state.steps[current]!.status
    const def = graph.steps[current]!
    if (status === 'active' || status === 'waiting') {
      // `waiting` is already waiting; the two facts that end it are complete and fail.
      if (status === 'active') actions.push('wait')
      actions.push('complete', 'fail')
    }
    if (!(status === 'active' || status === 'waiting') || state.crashed) {
      actions.push('start')
      if (def.executor === 'engine' && (def.command || def.rules || templateWrite(def)))
        actions.push('run')
    }
  }
  return [...actions, ...open]
}

/** What the current step needs: its executor, the decision it asks, its command, its inputs and outputs. */
export function currentStepNeeds({ run, graph, state }: FoldedRun): Record<string, unknown> | null {
  const slug = state.currentStep
  if (!slug) return null
  const def = graph.steps[slug]!
  const slots = slotValuesOf(run)
  const artifact = (a: string) => ({
    status: state.artifacts[a]?.status ?? 'expected',
    ...(state.artifacts[a]?.rev ? { rev: state.artifacts[a]!.rev } : {}),
    ...(graph.artifacts[a]?.verify
      ? { verify: substitute(graph.artifacts[a]!.verify, slots) }
      : {}),
  })
  const externalInput = (inp: string) => {
    const slug = inputSlugOf(inp)
    const recorded = state.inputs[slug]
    const resolved = substitute(inp, slots)
    const isStale = state.staleInputs.includes(slug)
    return {
      status: isStale ? 'stale' : recorded ? 'frozen' : 'external',
      ...(recorded?.value !== undefined
        ? { value: recorded.value }
        : resolved !== undefined
          ? { value: resolved }
          : {}),
      ...(recorded?.rev !== undefined ? { rev: recorded.rev } : {}),
    }
  }
  const optional = {
    stepType: def.stepType,
    executor: def.executor,
    decision: substitute(def.decision, slots),
    command: substitute(def.command, slots),
  }
  return {
    slug,
    name: def.name,
    status: state.steps[slug]!.status,
    attempt: state.steps[slug]!.attempt,
    ...Object.fromEntries(Object.entries(optional).filter(([, v]) => v !== undefined)),
    inputs: Object.fromEntries(
      def.inputs.map((a) => [
        a,
        graph.artifacts[a] && graph.artifacts[a].producers.length > 0
          ? artifact(a)
          : externalInput(a),
      ]),
    ),
    outputs: Object.fromEntries(def.outputs.map((a) => [a, artifact(a)])),
  }
}

/** One field a step completes (`fills::`), with the element it belongs to and what it holds now. */
export interface FillView {
  artifact: string
  field: string
  /** The element's address, `model@element`. */
  element: string
  /** The address of the field itself, the `target` of the `update_field` change that fills it. */
  target: string
  /** What the field holds now; absent while the element or the field has no value. */
  value?: string
  filled: boolean
}

/**
 * The element address of an `element` artifact for this run: the row's recorded value, else the
 * artifact's `at` with the run's slots substituted.
 */
export function elementAddressOf(f: FoldedRun, artifact: string): string | undefined {
  const recorded = f.run.artifacts[artifact]?.value
  const address = recorded ?? substitute(f.graph.artifacts[artifact]?.at, slotValuesOf(f.run))
  const at = address?.indexOf('@') ?? -1
  return address !== undefined && at > 0 && at < address.length - 1 ? address : undefined
}

/** The values the fields of one element hold now, or null when the element cannot be read. */
async function readElementFields(
  root: string,
  address: string,
): Promise<Record<string, unknown> | null> {
  const at = address.indexOf('@')
  const model = address.slice(0, at)
  const slug = address.slice(at + 1)
  let file: string | null
  try {
    file = await findKnowledgeFile(root, model)
  } catch {
    return null
  }
  if (!file) return null
  const parsed = parseKnowledge(await readFile(file, 'utf-8'))
  for (const [, list] of parsed.elements.entries())
    for (const el of list) if (el.slug === slug) return el.fields
  return null
}

const fieldText = (v: unknown): string | undefined => {
  if (v === undefined || v === null) return undefined
  const text = Array.isArray(v) ? v.join(', ') : String(v)
  return text.trim() === '' ? undefined : text
}

/**
 * The fields the step completes, each with the element it belongs to and the value it holds now,
 * read from the domaiNN. A console renders them as editable and sends the values as
 * `update_field` changes on `target`.
 */
export async function stepFills(f: FoldedRun, step: string): Promise<FillView[]> {
  const out: FillView[] = []
  const cache = new Map<string, Record<string, unknown> | null>()
  for (const fill of f.graph.steps[step]?.fills ?? []) {
    const element = elementAddressOf(f, fill.artifact)
    if (element === undefined) continue
    if (!cache.has(element)) cache.set(element, await readElementFields(f.root, element))
    const value = fieldText(cache.get(element)?.[fill.field])
    out.push({
      artifact: fill.artifact,
      field: fill.field,
      element,
      target: `${element}&${fill.field}`,
      ...(value !== undefined ? { value } : {}),
      filled: value !== undefined,
    })
  }
  return out
}

/**
 * What the step before the current one chose and filled (`step.previous`), so an agent step needs
 * no run files to learn the decision a person made. `fills` holds the fields the previous step
 * completes (`fills::`) that have a value now, keyed by field name (`artifact.field` when two
 * fills share a field name). `summary` is the one line the agent can read without the structure.
 */
export interface PreviousStepView {
  step: string
  outcome?: string
  fills?: Record<string, string>
  completed_by: 'human' | 'agent' | 'engine'
  completed_at?: string
  summary: string
}

export async function previousStepView(f: FoldedRun): Promise<PreviousStepView | undefined> {
  const previous = previousStepOf(f.graph, f.run, f.state)
  if (!previous) return undefined
  const filled = (await stepFills(f, previous.step)).filter((v) => v.value !== undefined)
  const taken = new Map<string, number>()
  for (const v of filled) taken.set(v.field, (taken.get(v.field) ?? 0) + 1)
  const fills = Object.fromEntries(
    filled.map((v) => [taken.get(v.field)! > 1 ? `${v.artifact}.${v.field}` : v.field, v.value!]),
  )
  const names = Object.keys(fills)
  return {
    step: previous.step,
    ...(previous.outcome !== undefined ? { outcome: previous.outcome } : {}),
    ...(names.length > 0 ? { fills } : {}),
    completed_by: previous.completedBy,
    ...(previous.completedAt !== undefined ? { completed_at: previous.completedAt } : {}),
    summary:
      `Previous step ${previous.step}: ${previous.outcome ?? 'done'}` +
      (names.length > 0 ? `; filled ${names.join(', ')}` : ''),
  }
}

export interface ProcedureStateResult {
  ok: true
  run: string
  procedure: string
  def_rev: string | null
  params: Record<string, unknown>
  /** `<run-id>@<step-slug>` of the Step Run row that called this run; omitted when it has none. */
  caller?: string
  closed: boolean
  /** The stored header state (`open`, `paused`, …). The derived status is on `state.status`. */
  headerState: string
  seq: number
  diagnostics: GraphDiagnostic[]
  state: RunState
  step: Record<string, unknown> | null
  allowedNext: RunState['allowedNext']
  actions: RecordAction[]
  /** The person's final choice for a completed run, once an import recorded it. */
  handoff?: RunHandoff
  /** One line naming the procedure, run and step: show it at the top of every reply while the run is active. */
  banner: string
  /** Absolute file:// link that opens this run's current step in the domain console. */
  console_url: string
  /** The objects this run works on: where each is, its state now and the one the run last saw. */
  objects?: Record<string, { address: string; state: string; seen?: string }>
  /**
   * The console on disk was written from this run's current `seq`. False while the background
   * regeneration a procedure_start / procedure_record asked for is still running: console_url
   * then opens the previous state until it finishes.
   */
  console_fresh: boolean
  /** Present (true) when the open run's current step is a person's: relay handoff_message. */
  person_turn?: true
  /** Ready Markdown for the person's turn: end the reply with it verbatim. */
  handoff_message?: string
  /** The regeneration that covered this `seq` failed; the write itself stands. */
  console_warning?: string
  /** Notes on a write that stood: today only CALL_NOT_RUN, a call step completed with no completed called run. */
  warnings?: Array<{ code: string; message: string }>
}

export async function describeRun(folded: FoldedRun): Promise<ProcedureStateResult> {
  const { run, graph, state } = folded
  const step = currentStepNeeds(folded)
  const described = graph.objects ? await describeObjects(folded) : undefined
  // Somebody else moved an object of the open step: the run stops and says so.
  if (described?.stopped && ['open', 'waiting'].includes(state.status)) {
    state.status = 'blocked'
    state.blockedBy = described.stopped
  }
  if (step && state.currentStep) Object.assign(step, stepDeclares(folded, state.currentStep))
  const banner: BannerInput = {
    title: graph.procedure?.name ?? procedureIdOf(run.procedure),
    run: run.id,
    graph,
    state,
    closed: run.closed,
  }
  let call: CallView | undefined
  let calledRuns: CalledRunDetail[] = []
  // A paused run says who paused it, when and why: the change log has all three.
  if (state.paused && state.pause === null) {
    const pause = runPauseOf(loadChangeLog(folded.root).all, run.id)
    if (pause) state.pause = pause
  }
  // A call step that also decided and disagrees with its called run carries the marker.
  for (const slug of state.path) {
    const mismatch = await decisionMismatchOfStep(folded, slug)
    if (mismatch) state.steps[slug]!.decisionMismatch = mismatch
  }
  if (step && state.currentStep) {
    const fills = await stepFills(folded, state.currentStep)
    if (fills.length > 0) step['fills'] = fills
    const previous = await previousStepView(folded)
    if (previous) step['previous'] = previous
    call = await resolveStepCall(folded, state.currentStep)
    if (call) {
      step['call'] = { slug: call.slug, ...(call.procedure ? { procedure: call.procedure } : {}) }
      calledRuns = await calledRunDetailsOf(folded.root, run.id, state.currentStep)
      step['called_runs'] = calledRuns.map(({ run: id, status }) => ({ run: id, status }))
      const hint = cancelledCallHint(run.id, state.currentStep, calledRuns)
      if (hint) step['call_hint'] = hint
    }
  }
  const freshness = consoleFreshness(folded.root, run.id, run.seq)
  // A failure recorded by a request that covers no run (an apply) still means the console on
  // disk is stale: report it unless the run's own freshness already carries the same failure.
  const recorded = refreshFailureWarning(folded.root)
  const consoleWarning = freshness.warning ?? recorded
  const bannerText = runBanner(banner)
  const consoleUrl = runConsoleUrl(folded.root, banner)
  const personTurn = !run.closed && step !== null && step['executor'] === 'human'
  // A called run that completed points back at the step that called it. Not a person's turn
  // (no `person_turn`): the message only says where the work goes next.
  const [callerRun, callerStep] = (run.caller ?? '').split('@')
  const callerInfo =
    run.closed && state.status === 'completed' && callerRun && callerStep
      ? await callerStepInfo(folded.root, callerRun, callerStep)
      : undefined
  const returnMessage =
    callerInfo && callerRun && callerStep
      ? returnToCallerMessage({
          banner: bannerText,
          caller: run.caller!,
          callerUrl: runStepConsoleUrl(folded.root, callerRun, callerStep),
          callerExecutor: callerInfo.executor,
          callerStepName: callerInfo.stepName,
          callerProcedureName: callerInfo.procedureName,
        })
      : undefined
  return {
    ok: true,
    run: run.id,
    procedure: run.procedure,
    def_rev: run.defRev,
    params: run.params,
    ...(run.caller !== undefined ? { caller: run.caller } : {}),
    closed: run.closed,
    headerState: run.state,
    seq: run.seq,
    diagnostics: graph.diagnostics,
    state,
    step,
    allowedNext: state.allowedNext,
    actions: allowedActions(folded),
    banner: bannerText,
    console_url: consoleUrl,
    ...(described ? { objects: described.objects } : {}),
    console_fresh: freshness.fresh,
    ...(personTurn
      ? {
          person_turn: true as const,
          handoff_message: personTurnMessage({
            banner: bannerText,
            consoleUrl,
            consoleFresh: freshness.fresh,
            stepName: String(step['name']),
            root: folded.root,
            graph,
            artifacts: run.artifacts,
            ...(call ? { call, calledRuns } : {}),
          }),
        }
      : {}),
    ...(returnMessage !== undefined ? { handoff_message: returnMessage } : {}),
    ...(consoleWarning ? { console_warning: consoleWarning } : {}),
  }
}

/** When an open step should have ended, and whether that moment has passed. */
export function deadlineOf(
  f: Pick<FoldedRun, 'run' | 'graph' | 'state'>,
  step: string,
  now = Date.now(),
): { due: string; overdue: boolean } | undefined {
  const limit = f.graph.steps[step]?.deadlineMs
  const since = Date.parse(f.run.steps[step]?.claimedAt ?? '')
  const status = f.state.steps[step]?.status
  if (limit === undefined || Number.isNaN(since) || (status !== 'active' && status !== 'waiting'))
    return undefined
  return { due: new Date(since + limit).toISOString(), overdue: now > since + limit }
}

/** What the current step requires and leaves, in the terms of its objects and results. */
function stepDeclares(f: FoldedRun, step: string): Record<string, unknown> {
  const def = f.graph.steps[step]!
  const row = f.state.steps[step]!
  // The path a new attempt will use, unless one is open.
  const attempt = ['active', 'waiting'].includes(row.status) ? row.attempt : row.attempt + 1
  const result = resultPathOf(f, step, attempt)
  const deadline = deadlineOf(f, step)
  return {
    ...(def.reads ? { reads: def.reads } : {}),
    ...(def.writes ? { writes: def.writes } : {}),
    ...(def.rules ? { rules: def.rules.map(({ label, to }) => ({ label, to })) } : {}),
    ...(def.resultsRead
      ? { results: Object.fromEntries(def.resultsRead.map((s) => [s, f.run.steps[s]?.result])) }
      : {}),
    ...(result !== undefined ? { result } : {}),
    ...(deadline ? { deadline } : {}),
  }
}

/**
 * `procedure_state`: read-only. It is the one reader that rebuilds `state.attempts` from the
 * run model's change log: that reads every changeset of the domaiNN, a cost the writers do
 * not pay, since no runner decision depends on an earlier attempt.
 */
export async function procedureState(
  root: string,
  args: Record<string, unknown>,
): Promise<ProcedureStateResult | ToolError> {
  const read = await readRun(root, args['run'])
  if (!read.ok) return read
  const changes = loadChangeLog(root).all
  read.run.attempts = runAttemptsOf(changes, read.run.id, Object.keys(read.run.steps))
  read.run.completedAt = runCompletionsOf(changes, read.run.id)
  const folded = await foldStoredRun(root, read.run)
  if (!folded.ok) return folded
  const handoff = await readHandoff(root, read.run.id)
  return { ...(await describeRun(folded.folded)), ...(handoff ? { handoff } : {}) }
}
