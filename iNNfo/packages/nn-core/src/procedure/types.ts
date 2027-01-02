import type { Expression } from '../objects/conditions.js'

/** An object a procedure works on: `receives:: [client: Client]`, `creates:: [contract: Contract]`. */
export interface ProcedureObject {
  /** The name its steps use for it. */
  name: string
  concept: string
  mode: 'receives' | 'creates'
}

/** What a step says about an object: the whole of it, one state or one field. */
export interface ObjectUse {
  object: string
  state?: string
  field?: string
  /** The outcome an output belongs to; absent when it holds whatever the outcome. */
  outcome?: string
}

/** One test of a rule, over one object of the procedure. */
export interface StepRuleTest {
  /** The test as written, object included. */
  text: string
  object: string
  expression: Expression
}

/** One edge of a rule decision; `else` has no tests. */
export interface StepRule {
  label: string
  to: string
  tests: StepRuleTest[]
}

/** Who performs a step (design §3). A step that declares none is performed by an agent. */
export type Executor = 'human' | 'agent' | 'engine'

export interface ProcedureStep {
  slug: string
  name: string
  stepType?: string
  executor: Executor
  /** Target step slugs, in declaration order. */
  next: string[]
  /**
   * The same targets with the label each carries, written on THIS step (the source):
   * `next:: [bind → @pick, export → @resolve]`. An unlabelled edge has `guard.kind` `none`.
   */
  edges: StepEdge[]
  /** The fields of an `element` output artifact this step completes (`fills::`). */
  fills: StepFill[]
  /** The question a decision step asks; its answer is the `outcome`. */
  decision?: string
  /** The step's own prose: what a person or agent does here and what each answer means. */
  instructions?: string
  command?: string
  /**
   * The procedure this step runs as a sub-procedure: the slug of the called document's
   * Procedure element, or `{slot}` naming a procedure slot a scope fills. A run of the
   * caller does not walk it.
   */
  call?: string
  /** Exit code -> outcome name (`waiting`, `failed`, or any outcome the walk branches on). */
  exitCodes?: Record<string, string>
  /** Artifact slugs consumed / produced. */
  inputs: string[]
  outputs: string[]
  /**
   * The most attempts the step may take when a loop sends the run back to it (`max_attempts`).
   * Absent means `DEFAULT_MAX_ATTEMPTS`.
   */
  maxAttempts?: number
  /** Objects the step requires and leaves. Absent in a step that names none. */
  reads?: ObjectUse[]
  writes?: ObjectUse[]
  /** Steps whose result this one reads (`@audit.result`). */
  resultsRead?: string[]
  /** The file this step results in: a name kept with the run, or a domaiNN path. */
  result?: string
  /** The edges of a decision taken from the data, in order. */
  rules?: StepRule[]
  /** How long the step may stay open before it is reported as overdue. */
  deadlineMs?: number
}

/**
 * What a label on an edge tests: the outcome the step reported, or an artifact being
 * validated. The statically declared form of a `Guard`; the fold adds `holds` for the latter.
 */
export type EdgeGuard =
  { kind: 'none' } | { kind: 'outcome'; token: string } | { kind: 'artifact'; artifact: string }

/** One outgoing edge of a step: its target and the label written on the source step. */
export interface StepEdge {
  to: string
  guard: EdgeGuard
}

/** One field of an `element` artifact a step completes: `fills:: @artifact.field`. */
export interface StepFill {
  artifact: string
  field: string
}

/** How an output artifact is carried (design §4.1). */
export type ArtifactKind = 'file' | 'element' | 'changeset'

export interface ProcedureArtifact {
  slug: string
  name: string
  kind: ArtifactKind
  /** The single owner of the output's location: a path, a `model@element` address, or a changeset path. */
  at?: string
  verify?: string
  /** Default true; only meaningful for producers on the walked path. */
  required: boolean
  /** Slugs of the steps that list this artifact as an output. */
  producers: string[]
  /**
   * Optional Mustache template declared by an Artifact element's `caption::` field, rendered
   * over the run context at read time (see `deriveArtifactCaption`). Absent on artifacts that
   * declare none, whose caption falls back to their name.
   */
  caption?: string
}

export type GraphDiagnosticCode =
  | 'MISSING_SLUG'
  | 'UNKNOWN_NEXT'
  | 'NO_START'
  | 'MULTIPLE_STARTS'
  | 'CYCLE'
  | 'UNRESOLVED_SLOT'
  | 'PROCEDURE_HEADER_COUNT'
  | 'STEP_NOT_UNDER_PROCEDURE'
  | 'LEGACY_WORK_STEP'
  | 'EVENT_IS_TASK'
  | 'CONDITION_REMOVED'
  | 'INVALID_EDGE_LABEL'
  | 'UNLABELLED_BRANCH'
  | 'HUMAN_ARTIFACT_BRANCH'
  | 'UNPRODUCIBLE_LABEL'
  | 'AMBIGUOUS_BRANCH'
  | 'DUPLICATE_EDGE'
  | 'HUMAN_STEP_WITHOUT_FORM'
  | 'INPUT_NOT_ALWAYS_PRODUCED'
  | 'DUPLICATE_FIELD'
  | 'FILE_ARTIFACT_MANY_WRITERS'
  | 'INVALID_FILLS'
  | 'CALL_NOT_A_PROCEDURE_SLUG'
  | 'UNPRODUCED_ARTIFACT'
  | 'UNKNOWN_ARTIFACT_KIND'
  | 'INVALID_SLOT_DECL'
  | 'INVALID_OBJECT_DECL'
  | 'UNKNOWN_OBJECT'
  | 'OBJECT_NOT_CREATED'
  | 'INVALID_OUTPUT_LABEL'
  | 'INVALID_OUTPUT_REF'
  | 'UNKNOWN_RESULT'
  | 'INVALID_RULE'
  | 'INVALID_DEADLINE'

export interface GraphDiagnostic {
  code: GraphDiagnosticCode
  severity: 'error' | 'warning'
  step?: string
  detail: string
}

/** An artifact the procedure takes in, or a parameter slot a run must supply. */
export interface ProcedureInput {
  slug: string
  name: string
  /** The parameter slot a run must fill, from the frontmatter `slots`. */
  slot?: boolean
}

/** The inputs derived from the step graph: artifacts no step produces, then the slots. */
export interface ProcedureInputs {
  /** Artifact slugs no step of this procedure produces. */
  artifacts: string[]
  /** The parameter slot names, in declaration order. */
  slots: string[]
  items: ProcedureInput[]
}

/** An artifact the procedure outputs, with the steps that must produce and consume it. */
export interface ProcedureOutput {
  slug: string
  name: string
  /** Slugs of the steps that list this artifact as an output. */
  producers: string[]
  /** Whether this is a final output (true) or an intermediate handoff (false). */
  final: boolean
}

/** The outputs derived from the step graph: final deliverables, then intermediate handoffs. */
export interface ProcedureOutputs {
  /** Artifacts produced and never consumed, in step order. */
  final: string[]
  /** Artifacts produced and read again by a step, in step order. */
  handoffs: string[]
  items: ProcedureOutput[]
}

export interface ProcedureGraph {
  /** The document's Procedure element, the identity a `call` names; null when it has none. */
  procedure: {
    slug: string
    name: string
    /** The element's `short_name::` field, when it declares one. */
    shortName?: string
    /**
     * Optional Mustache template declared by the Procedure element's `caption::` field,
     * rendered over the run context at read time (see `deriveRunCaption`). Absent when the
     * procedure declares none, whose caption falls back to `shortName`.
     */
    caption?: string
  } | null
  /** The definition's revision (`knowledge_version`), compared with a run's pinned `def_rev` (R5). */
  defRev: string | null
  steps: Record<string, ProcedureStep>
  artifacts: Record<string, ProcedureArtifact>
  /** The objects the procedure works on, by name. Absent when it declares none. */
  objects?: Record<string, ProcedureObject>
  /**
   * The procedure's own inputs, derived from the step graph and the declared `slots`: every
   * `input` no step of this procedure produces, plus the parameter slots. No header field
   * declares them, so they cannot drift from the steps (issue #1532).
   */
  inputs: ProcedureInputs
  /**
   * The artifacts the procedure outputs, split by what the run does with them: a final output
   * no step consumes, or a handoff a later step reads as an `input`.
   */
  outputs: ProcedureOutputs
  /** The one step with no incoming `next`, or null when there is none or several. */
  start: string | null
  /**
   * The guarded loops, as `from>to` keys: an edge that returns to a step the walk
   * already visited. A reader that draws the graph needs these to tell a loop from a
   * forward edge; a run needs them to know the loop is legal (everything here is
   * guarded by construction).
   */
  backEdges: string[]
  /** Steps with no `next`. */
  terminals: string[]
  /** Slot names the procedure declares (`{name}` placeholders). */
  slots: string[]
  diagnostics: GraphDiagnostic[]
}

/**
 * The stored lifecycle of a run (design §3.1). The header holds `status`; the tools return the
 * fold's derived `RunStatus`, which reports `paused` when `status` is `paused`.
 */
export type RunStateValue = 'open' | 'paused' | 'completed' | 'failed' | 'cancelled'

/** The stored lifecycle of one step row. `""` (unset) reads as `pending`. */
export type StepRowStatus = 'pending' | 'active' | 'waiting' | 'done' | 'failed'

/** The stored lifecycle of one artifact row. `""` (unset) reads as `expected`. */
export type ArtifactRowStatus = 'expected' | 'produced' | 'validated' | 'rejected'

/** What the tools return: the fold's derived status. Unchanged names for existing consumers. */
export type RunStatus =
  'open' | 'waiting' | 'blocked' | 'drifted' | 'completed' | 'failed' | 'cancelled' | 'paused'
export type StepStatus =
  'pending' | 'active' | 'waiting' | 'done' | 'failed' | 'reopened' | 'off_path'
export type ArtifactStatus =
  'expected' | 'produced' | 'validated' | 'rejected' | 'stale' | 'not_required'

/** Who paused a run, when and why, read from the change log of the pause. */
export interface RunPause {
  by: string
  /** `applied_at` of the pausing change, ISO 8601. */
  at: string
  /** Why the run was paused, when the pauser said. */
  reason?: string
}

/**
 * A call step that also decided, completed with an outcome different from the one its called run
 * decided for itself. Derived from the two runs, never stored: a warning, never a block.
 */
export interface DecisionMismatch {
  /** The outcome the calling step was completed with. */
  stepOutcome: string
  /** The outcome the called run recorded on its own decision step. */
  calledOutcome: string
  /** The called run's id. */
  calledRun: string
}

/** One `Step Run` row as stored (design §3.1). Slug = step slug. */
export interface StepRow {
  status: StepRowStatus
  attempt: number
  outcome?: string
  next?: string
  /** Frozen input artifact revs at claim time: artifact slug -> rev. */
  inputs: Record<string, string>
  waitingOn?: string
  failure?: string
  claimedAt?: string
  timeoutMs?: number
  /** `pid@host` of the claimant, for crash derivation. */
  holder?: string
  /** The file the step resulted in, domain-relative, and its sha256. */
  result?: string
  resultRev?: string
  /** Why the decision was taken. */
  reason?: string
}

/** One `Run Object` row: an object of the procedure and what the run last saw of it. */
export interface RunObjectRow {
  /** `model@element`. */
  address: string
  state?: string
  /** The last change applied to the object when the run looked. */
  change?: string
}

/** One `Run Artifact` row as stored (design §3.1). Slug = artifact slug. */
export interface ArtifactRow {
  kind: ArtifactKind
  value?: string
  rev?: string
  status: ArtifactRowStatus
  /** The step that produced it, from the producing change's run context. */
  step?: string
}

/** The run as its model holds it: header + one row per step and per artifact (design §3.1). */
export interface RunModel {
  state: RunStateValue
  seq: number
  procedure: string
  defRev: string | null
  params: Record<string, unknown>
  /** `<run-id>@<step-slug>`: the Step Run row of the run that called this one. Absent on a run started on its own. */
  caller?: string
  /** Step slug -> row. A step the model has no row for reads as pending. */
  steps: Record<string, StepRow>
  /** Artifact slug -> row. An artifact the model has no row for reads as expected. */
  artifacts: Record<string, ArtifactRow>
  /** Input name -> the value and revision the run recorded. */
  inputs: Record<string, { value?: string; rev?: string }>
  /** Request slug -> the human request that an action be recorded. Empty when nobody asked. */
  requests: Record<string, StepRequestRow>
  /** Object name -> the object this run works on. Absent when it has none. */
  objects?: Record<string, RunObjectRow>
  /** Each step's attempts as the model's change log recorded them, oldest first. */
  attempts: Record<string, AttemptRecord[]>
  /**
   * Step slug -> `applied_at` of the change that last completed it, from the change log. Filled by
   * a reader that has the log (`procedure_state`); absent elsewhere, and the fold never reads it.
   */
  completedAt?: Record<string, string>
  /**
   * Who paused the run, from the change log. Filled by a reader that has the log
   * (`procedure_state`); absent elsewhere. The fold only passes it through.
   */
  pause?: RunPause
}

/** The action a `Step Request` asks the runner to record. Closing a run is never one of them. */
export type StepRequestAction = 'start' | 'wait' | 'complete' | 'fail'

/** The life of one request: nobody consumed it yet, or what became of it. */
export type StepRequestStatus = 'pending' | 'done' | 'stale' | 'rejected'

/**
 * One `Step Request` row as stored. Intent, never state: it names an action and the `seq` it
 * was asked at, and only the runner consumes it.
 */
export interface StepRequestRow {
  action: StepRequestAction
  status: StepRequestStatus
  /** The run header's `seq` at creation; a consumer refuses the request when the run moved on. */
  baseSeq?: number
  /** The step slug the request names. */
  step?: string
  /** The outcome the person asked for, on a branching step. */
  outcome?: string
  /** Who or what a wait waits on, or why a step failed. */
  value?: string
  /**
   * The `requested_outputs` of a `complete` request, as the JSON text it was stored as: artifact
   * slug -> `{ name?, text }`. The runner parses and validates it; the reader keeps it verbatim.
   */
  outputs?: string
  /** Why the runner rejected the request or found it stale. */
  reason?: string
  /** When the request was made (ISO 8601). */
  at?: string
}

/** One attempt of a step, rebuilt from the run model's change log (design B2 acceptance). */
export interface AttemptRecord {
  attempt: number
  inputs: Record<string, string>
  failure?: string
  actor?: string
}

export interface StepState {
  status: StepStatus
  /** Highest attempt recorded, 0 when never started. */
  attempt: number
  outcome?: string
  next?: string
  /** What a waiting step waits on. */
  waitingOn?: string
  /** Reason of the last failure. */
  failure?: string
  /**
   * Set by a reader that also reads the called runs: the step called a run and decided, and its
   * outcome differs from the one the called run decided. The fold never sets it.
   */
  decisionMismatch?: DecisionMismatch | null
}

export interface ArtifactState {
  status: ArtifactStatus
  rev?: string
  value?: string
  step?: string
  /**
   * The artifact's readable label, derived at read time by the fold: its `caption::` template
   * rendered over the run context, else its name. Never stored on the artifact row.
   */
  caption?: string
}

/** How a target of the current step may be entered: the label on its edge, evaluated against the run. */
export type Guard =
  | { kind: 'none' }
  | { kind: 'outcome'; token: string }
  | { kind: 'artifact'; artifact: string; holds: boolean }

export interface Transition {
  to: string
  guard: Guard
}

export interface RunState {
  status: RunStatus
  /**
   * The run's readable label, derived at read time by the fold: the procedure's `caption::`
   * template rendered over the run context, else its `short_name`. Never stored in the run
   * header, so stored run data is unchanged by deriving it.
   */
  caption?: string
  /** The step to act on, or null when the walk reached a done terminal step. */
  currentStep: string | null
  /** Steps walked from the start, current included. */
  path: string[]
  steps: Record<string, StepState>
  artifacts: Record<string, ArtifactState>
  /** Targets of the current step and their guards. */
  allowedNext: Transition[]
  /** Validated artifacts whose producer consumed an outdated input rev. */
  stale: string[]
  /** Done steps on the path with a stale output. */
  reopened: string[]
  /** Set when the pinned def_rev differs from the definition's (R5). */
  drift: { pinned: string | null; current: string | null } | null
  /** An engine step left `active` whose holder is gone (or whose attempt outlived its timeout). Derived, never written. */
  crashed: boolean
  paused: boolean
  /**
   * Who paused the run, when and why while it is paused; null when it is not paused or the reader
   * had no change log (`RunModel.pause`).
   */
  pause: RunPause | null
  /** Why the run is blocked, when it is. */
  blockedBy?: string
  /** The walk reached a done terminal step and nothing is stale: the terminal `completed` may be recorded. */
  canComplete: boolean
  /** Latest recorded input per field (design §7). */
  inputs: Record<string, { value?: string; rev?: string }>
  /** Recorded inputs whose rev differs from the caller-supplied current rev: the computed value must be recomputed. */
  staleInputs: string[]
  /** Every attempt of every step, as the run model's change log recorded them (design B2). */
  attempts: Record<string, AttemptRecord[]>
}

export interface FoldOptions {
  /** The run's pinned `def_rev` from its header. */
  defRev: string | null
  /** The run's id, when the reader knows it, exposed to caption templates as `{{run}}`. */
  runId?: string
  /**
   * Crash derivation input (design §3.3): whether the holder of an `active` step is gone.
   * The I/O layer probes the pid for this host and falls back to `claimed_at + timeout_ms +
   * grace` when the pid cannot be probed. Never read from the apply lock.
   */
  activeStepIsStale?: (step: string, row: StepRow) => boolean
  /** Current revisions of recorded input fields, for computed values (design §7). */
  currentRevs?: Record<string, string>
}
