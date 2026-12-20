import type {
  ArtifactRow,
  ArtifactState,
  FoldOptions,
  EdgeGuard,
  Guard,
  ProcedureGraph,
  RunModel,
  RunState,
  RunStatus,
  StepRow,
  StepState,
  Transition,
} from './types.js'
import { inputSlugOf } from './graph.js'
import { deriveArtifactCaption, deriveRunCaption } from './caption.js'

const TERMINAL: ReadonlySet<string> = new Set(['completed', 'failed', 'cancelled'])

/**
 * Derives the state of a run from its stored rows (design Â§3.3): steps, outcomes, chosen
 * `next` and attempts are read directly from `Step Run`; artifacts from `Run Artifact`. The
 * walk, branches, guards, drift and `canComplete` are unchanged from the event fold.
 *
 * Reads no change log: it is pure over (graph, run model, options).
 */
export function foldRun(graph: ProcedureGraph, run: RunModel, opts: FoldOptions): RunState {
  const steps: Record<string, StepState> = {}
  const startedInputs: Record<string, Record<string, string>> = {}
  for (const slug of Object.keys(graph.steps)) {
    const row: StepRow | undefined = run.steps[slug]
    steps[slug] = {
      status: rowStatusOf(row),
      attempt: row?.attempt ?? 0,
      ...(row?.outcome !== undefined ? { outcome: row.outcome } : {}),
      ...(row?.next !== undefined ? { next: row.next } : {}),
      ...(row?.waitingOn !== undefined ? { waitingOn: row.waitingOn } : {}),
      ...(row?.failure !== undefined ? { failure: row.failure } : {}),
    }
    if (row?.inputs && Object.keys(row.inputs).length > 0) startedInputs[slug] = row.inputs
  }

  const artifacts: Record<string, ArtifactState> = {}
  const validatedRev: Record<string, string | undefined> = {}
  for (const [slug, row] of Object.entries(run.artifacts)) {
    artifacts[slug] = artifactStateOf(row)
    if (row.status === 'validated' && row.rev !== undefined) validatedRev[slug] = row.rev
  }

  const pinned = opts.defRev
  const paused = run.state === 'paused'
  const terminal: RunStatus | undefined = TERMINAL.has(run.state)
    ? (run.state as RunStatus)
    : undefined

  // Walk the path from the start step.
  const path: string[] = []
  let current: string | null = null
  let blockedBy: string | undefined
  if (graph.start === null) blockedBy = 'The procedure has no single start step.'
  for (let s: string | undefined = graph.start ?? undefined; s !== undefined;) {
    if (path.includes(s)) {
      // A loop's back-edge reopens its span when it is taken (the runner's `complete`), so a
      // walk that meets a step twice reads rows nobody reopened.
      blockedBy = `Step "${s}" is reached twice; a loop's back-edge must reopen its span.`
      current = s
      break
    }
    path.push(s)
    const def = graph.steps[s]
    const st = steps[s]
    if (st.status !== 'done') {
      current = s
      break
    }
    if (def.next.length === 0) break
    const t: string | undefined = st.next ?? (def.next.length === 1 ? def.next[0] : undefined)
    if (t === undefined || !def.next.includes(t)) {
      current = s
      blockedBy =
        t === undefined
          ? `Step "${s}" completed without choosing among ${def.next.join(', ')}.`
          : `Step "${s}" completed with next "${t}", which is not one of ${def.next.join(', ')}.`
      break
    }
    s = t
  }

  // Stale artifacts and reopened steps (including frozen external inputs whose live rev moved).
  const externalRevFor = (inp: string): string | undefined =>
    opts.currentRevs?.[inp] ?? opts.currentRevs?.[inputSlugOf(inp)]
  const isInputStale = (inp: string, rev: string): boolean => {
    if (validatedRev[inp] !== undefined && validatedRev[inp] !== rev) return true
    const live = externalRevFor(inp)
    return live !== undefined && live !== rev
  }
  const stepHasStaleExternalInput = (slug: string): boolean => {
    const consumed = startedInputs[slug] ?? {}
    for (const [inp, rev] of Object.entries(consumed)) {
      if (validatedRev[inp] !== undefined || graph.artifacts[inp]?.producers.length) continue
      const live = externalRevFor(inp)
      if (live !== undefined && live !== rev) return true
    }
    for (const inp of graph.steps[slug]?.inputs ?? []) {
      if (graph.artifacts[inp]?.producers.length) continue
      const inpSlug = inputSlugOf(inp)
      if (consumed[inp] !== undefined || consumed[inpSlug] !== undefined) continue
      const recorded = run.inputs[inpSlug]?.rev
      const live = externalRevFor(inp)
      if (recorded !== undefined && live !== undefined && live !== recorded) return true
    }
    return false
  }
  const stale = Object.keys(artifacts).filter((slug) => {
    const a = artifacts[slug]
    if (a.status !== 'validated') return false
    const producer = a.step ?? graph.artifacts[slug]?.producers[0]
    const consumed = (producer && startedInputs[producer]) || {}
    // A step whose input and output are the SAME artifact (capture: read the element, write it
    // back) records the new rev as its own result, not drift: skip that input when the step
    // that holds it is the one that produced the artifact.
    const own = new Set(producer ? (graph.steps[producer]?.outputs ?? []) : [])
    return Object.entries(consumed).some(([inp, rev]) => !own.has(inp) && isInputStale(inp, rev))
  })
  // A loop reopened the producer (pending again after an attempt): what it produced in the
  // earlier pass is stale until the producer runs again and reports it. A producer the walk
  // left (off the path once the loop exits) will not run again, so its last output stands.
  const runsAgain = reachable(graph, current)
  for (const [slug, row] of Object.entries(run.artifacts)) {
    if (row.status !== 'produced' && row.status !== 'validated') continue
    const producer = row.step ?? graph.artifacts[slug]?.producers[0]
    const prow = producer ? run.steps[producer] : undefined
    if (
      prow?.status === 'pending' &&
      prow.attempt > 0 &&
      (path.includes(producer!) || runsAgain.has(producer!)) &&
      !stale.includes(slug)
    )
      stale.push(slug)
  }
  const producerOf = (o: string) => run.artifacts[o]?.step ?? graph.artifacts[o]?.producers[0]
  for (const slug of path) {
    if (steps[slug].status !== 'done' || !stepHasStaleExternalInput(slug)) continue
    for (const o of graph.steps[slug].outputs) {
      if (artifacts[o]?.status === 'validated' && producerOf(o) === slug && !stale.includes(o)) {
        stale.push(o)
      }
    }
  }
  for (const slug of stale) artifacts[slug] = { ...artifacts[slug], status: 'stale' }
  // A done step is reopened by a stale output it produced itself or by a stale frozen external
  // input; an artifact several steps produce (a draft and its redraft) belongs to the step that
  // last reported it.
  const reopened = path.filter(
    (slug) =>
      steps[slug].status === 'done' &&
      (graph.steps[slug].outputs.some((o) => stale.includes(o) && producerOf(o) === slug) ||
        stepHasStaleExternalInput(slug)),
  )
  for (const slug of reopened) steps[slug] = { ...steps[slug], status: 'reopened' }
  if (reopened.length > 0) current = reopened[0]

  // Steps off the walked path: pending when still reachable from the current step.
  const ahead = reachable(graph, current)
  for (const slug of Object.keys(steps))
    if (!path.includes(slug) && !ahead.has(slug))
      steps[slug] = { ...steps[slug], status: 'off_path' }

  for (const [slug, def] of Object.entries(graph.artifacts)) {
    if (artifacts[slug]) continue
    if (def.producers.length === 0) continue
    const offPath = def.producers.every((p) => steps[p].status === 'off_path')
    artifacts[slug] = { status: !def.required || offPath ? 'not_required' : 'expected' }
  }

  // Crash derivation (design Â§3.3): an engine step left `active` whose holder is gone. The
  // I/O layer owns the probe; the fold only asks. Never read from the apply lock.
  let crashed = false
  if (opts.activeStepIsStale) {
    for (const [slug, row] of Object.entries(run.steps)) {
      if (row.status !== 'active') continue
      if (graph.steps[slug]?.executor !== 'engine') continue
      if (opts.activeStepIsStale(slug, row)) {
        crashed = true
        if (!blockedBy) blockedBy = `Engine step "${slug}" started and never reported back.`
        break
      }
    }
  }
  if (current && steps[current].status === 'failed' && !blockedBy)
    blockedBy = `Step "${current}" failed: ${steps[current].failure ?? 'no reason recorded'}.`

  const drift = pinned !== graph.defRev ? { pinned, current: graph.defRev } : null
  const waiting = paused || (current !== null && steps[current].status === 'waiting')
  const status: RunStatus =
    terminal ??
    (drift ? 'drifted' : blockedBy ? 'blocked' : paused ? 'paused' : waiting ? 'waiting' : 'open')

  // Captions are derived here, at read time, from the finished state: templates see the final
  // artifact statuses and the step the walk stopped on, and no stored row is touched.
  for (const [slug, artifact] of Object.entries(artifacts)) {
    artifacts[slug] = {
      ...artifact,
      caption: deriveArtifactCaption(graph, run, slug, artifact, {
        runId: opts.runId,
        step: current,
        status,
      }),
    }
  }

  return {
    status,
    caption: deriveRunCaption(graph, run, { runId: opts.runId, step: current, status }),
    currentStep: current,
    path,
    steps,
    artifacts,
    allowedNext: current ? transitionsOf(graph, current, artifacts) : [],
    stale,
    reopened,
    drift,
    crashed,
    paused,
    pause: paused ? (run.pause ?? null) : null,
    blockedBy,
    canComplete: terminal === undefined && current === null && path.length > 0 && !blockedBy,
    inputs: run.inputs,
    staleInputs: staleInputs(run.inputs, opts.currentRevs),
    attempts: run.attempts,
  }
}

/**
 * Recorded inputs whose rev no longer matches the current one the caller supplied (design A7):
 * the computed value must be recomputed. Without a current rev there is nothing to compare the
 * recorded one against, so nothing is stale.
 */
function staleInputs(
  inputs: RunModel['inputs'],
  current: Record<string, string> | undefined,
): string[] {
  if (!current) return []
  return Object.keys(inputs).filter((name) => {
    const recorded = inputs[name]?.rev
    return recorded !== undefined && current[name] !== undefined && current[name] !== recorded
  })
}

function rowStatusOf(row: StepRow | undefined): StepState['status'] {
  if (!row) return 'pending'
  return row.status
}

function artifactStateOf(row: ArtifactRow): ArtifactState {
  return {
    status: row.status,
    ...(row.rev !== undefined ? { rev: row.rev } : {}),
    ...(row.value !== undefined ? { value: row.value } : {}),
    ...(row.step !== undefined ? { step: row.step } : {}),
  }
}

function reachable(graph: ProcedureGraph, from: string | null): Set<string> {
  const seen = new Set<string>()
  const todo = from ? [...graph.steps[from].next] : []
  for (let s = todo.pop(); s !== undefined; s = todo.pop()) {
    if (seen.has(s)) continue
    seen.add(s)
    todo.push(...graph.steps[s].next)
  }
  return seen
}

/**
 * The edges of `from`, each with its own label evaluated: an outcome token to match, or whether
 * an artifact is validated. One entry per declared edge, so several labelled edges to one target
 * (`next:: [credit → @check, correction → @check]`) stay distinct instead of collapsing onto the
 * first edge that reaches that target.
 */
export function transitionsOf(
  graph: ProcedureGraph,
  from: string,
  artifacts: Record<string, ArtifactState>,
): Transition[] {
  return (graph.steps[from]?.edges ?? []).map((edge) => ({
    to: edge.to,
    guard: evaluateGuard(edge.guard, artifacts),
  }))
}

function evaluateGuard(guard: EdgeGuard, artifacts: Record<string, ArtifactState>): Guard {
  if (guard.kind === 'none') return { kind: 'none' }
  if (guard.kind === 'outcome') return guard
  return {
    kind: 'artifact',
    artifact: guard.artifact,
    holds: artifacts[guard.artifact]?.status === 'validated',
  }
}
