import type { ElementNode, ParsedKnowledge } from '../types/index.js'
import type {
  ArtifactKind,
  Executor,
  GraphDiagnostic,
  ProcedureArtifact,
  ProcedureGraph,
  ProcedureInput,
  ProcedureOutput,
  ProcedureStep,
} from './types.js'

const EXECUTORS: readonly string[] = ['human', 'agent', 'engine']
const ARTIFACT_KINDS: ReadonlySet<string> = new Set(['file', 'element', 'changeset'])
const SLOT_KINDS: ReadonlySet<string> = new Set(['value', 'reference', 'address', 'procedure'])

/** Canonical element slug for an input field or external input reference. */
export function inputSlugOf(name: string): string {
  return name
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
}

/** How many attempts a loop target may take when it declares no `max_attempts`. */
export const DEFAULT_MAX_ATTEMPTS = 3

/** Who performs a step that declares no `executor` (the procedures bluepriNNt's one default). */
export const DEFAULT_EXECUTOR: Executor = 'agent'

/** A `{name}` placeholder in prose or a command. */
const SLOT_RE = /\{([A-Za-z_][\w-]*)\}/g

/** The slot names a text declares through `{name}` placeholders, in order, unique. */
export function slotNames(...texts: Array<string | undefined>): string[] {
  const out: string[] = []
  for (const text of texts) {
    if (!text) continue
    for (const m of text.matchAll(SLOT_RE)) if (!out.includes(m[1])) out.push(m[1])
  }
  return out
}

/** Replaces every `{name}` whose value is known; `{run}` is the built-in one. */
export function fillSlots(text: string, values: Record<string, string>): string {
  return text.replace(SLOT_RE, (whole, name: string) => values[name] ?? whole)
}

/** The `{name}` placeholders still present after substitution, so the caller can refuse. */
export function unresolvedSlots(text: string): string[] {
  return slotNames(text)
}

/** Every reference token in a field value: `[[x]]`, `[[x, y]]`, `@x`, or plain comma-separated text. */
export function referenceTokens(value: unknown): string[] {
  if (value === undefined || value === null || value === '') return []
  if (Array.isArray(value)) return value.flatMap(referenceTokens)
  const text = String(value)
  const links = [...text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1])
  const parts = links.length > 0 ? links : [text.replace(/^\[|\]$/g, '')]
  return parts
    .flatMap((p) => p.split(','))
    .map((p) => p.trim().replace(/^@/, ''))
    .filter((p) => p !== '')
}

/** Resolves a reference token to an element slug: slug first, then element name (case-insensitive). */
function resolver(nodes: ElementNode[]): (token: string) => string | undefined {
  const slugs = new Set(nodes.map((n) => n.slug ?? ''))
  const byName = new Map(nodes.map((n) => [n.name.toLowerCase(), n.slug ?? '']))
  return (token) => (slugs.has(token) ? token : byName.get(token.toLowerCase()))
}

const str = (v: unknown): string | undefined =>
  v === undefined || v === null || v === '' ? undefined : String(v)

/**
 * Parses a procedures-bluepriNNt model into its runnable steps (design §2, §3). Every Step
 * element is a step: the procedure document is the container, so a run walks the whole
 * document. Structural problems are reported, never thrown. A loop is runnable only when it
 * is guarded (see `findCycles`); any other loop is reported as CYCLE.
 */
export function procedureGraph(model: ParsedKnowledge): ProcedureGraph {
  const stepNodes = model.elements.get('Step') ?? []
  const legacyWork = model.elements.get('Work') ?? []
  const artifactNodes = model.elements.get('Artifact') ?? []
  const toStep = resolver(stepNodes)
  const toArtifact = resolver(artifactNodes)
  const diagnostics: GraphDiagnostic[] = []

  if (legacyWork.length > 0) {
    diagnostics.push({
      code: 'LEGACY_WORK_STEP',
      severity: 'error',
      detail:
        'Legacy "## NN Work:" / "### NN Work:" steps are no longer supported; rename them to "### NN Step:" (run `migrate-domain.js --procedure-steps` for standalone procedures with no run history, or `migrate-domain.js --import-as-source` for domains with run history).',
    })
  }

  const artifactRefs = (v: unknown) => referenceTokens(v).map((t) => toArtifact(t) ?? t)

  const steps: Record<string, ProcedureStep> = {}
  for (const n of stepNodes) {
    const slug = n.slug ?? ''
    if (!n.slugExplicit) {
      diagnostics.push({
        code: 'MISSING_SLUG',
        severity: 'error',
        step: slug,
        detail: `Step "${n.name}" has no slug:: line; runs reference steps by slug (R4).`,
      })
    }
    const executor = str(n.fields['executor'])
    const resolvedExecutor: Executor =
      executor && EXECUTORS.includes(executor) ? (executor as Executor) : DEFAULT_EXECUTOR
    steps[slug] = {
      slug,
      name: n.name,
      stepType: str(n.fields['step_type']),
      executor: resolvedExecutor,
      next: [],
      condition: str(n.fields['condition']),
      decision: str(n.fields['decision']),
      command: str(n.fields['command']),
      call: str(n.fields['call']),
      ...(exitCodesOf(n.fields['exit_codes'])
        ? { exitCodes: exitCodesOf(n.fields['exit_codes'])! }
        : {}),
      inputs: artifactRefs(n.fields['input']),
      outputs: artifactRefs(n.fields['output']),
      ...(maxAttemptsOf(n.fields['max_attempts']) !== undefined
        ? { maxAttempts: maxAttemptsOf(n.fields['max_attempts'])! }
        : {}),
    }
  }

  // A call names the called Procedure by its slug, the identity the document declares; a
  // file name ties the call to where the document is stored (issue #1502).
  for (const step of Object.values(steps)) {
    if (step.call && /\.md$/i.test(step.call)) {
      diagnostics.push({
        code: 'CALL_NOT_A_PROCEDURE_SLUG',
        severity: 'error',
        step: step.slug,
        detail: `Step "${step.slug}" calls "${step.call}", a file name. Name the called Procedure by its slug.`,
      })
    }
  }

  for (const n of stepNodes) {
    const step = steps[n.slug ?? '']
    if (!step) continue
    for (const token of referenceTokens(n.fields['next'])) {
      const target = toStep(token)
      if (target && steps[target]) step.next.push(target)
      else
        diagnostics.push({
          code: 'UNKNOWN_NEXT',
          severity: 'error',
          step: step.slug,
          detail: `Step "${step.slug}" names next "${token}", which is not a step of this procedure.`,
        })
    }
  }

  diagnostics.push(...stepTypeDiagnostics(stepNodes, steps))

  const artifacts: Record<string, ProcedureArtifact> = {}
  for (const n of artifactNodes) {
    const slug = n.slug ?? ''
    const required = n.fields['required']
    const kindText = str(n.fields['kind'])
    let kind: ArtifactKind = 'file'
    if (kindText !== undefined) {
      if (ARTIFACT_KINDS.has(kindText)) {
        kind = kindText as ArtifactKind
      } else {
        diagnostics.push({
          code: 'UNKNOWN_ARTIFACT_KIND',
          severity: 'error',
          detail: `Artifact "${slug || n.name}" declares unknown kind "${kindText}"; expected file, element, or changeset.`,
        })
      }
    }
    const at = str(n.fields['at'])
    const producers = Object.values(steps)
      .filter((s) => s.outputs.includes(slug))
      .map((s) => s.slug)
    if (producers.length === 0) {
      diagnostics.push({
        code: 'UNPRODUCED_ARTIFACT',
        severity: 'error',
        detail: `Artifact "${slug || n.name}" has no producer step; Artifact elements represent produced outputs only. Reference external inputs directly in Step.input instead.`,
      })
    }
    artifacts[slug] = {
      slug,
      name: n.name,
      kind,
      ...(at !== undefined ? { at } : {}),
      verify: verifyOf(str(n.fields['verify']), kind, at),
      required: !(required === false || required === 'false'),
      producers,
    }
  }

  // A guarded loop's back-edge is not an entry: the step it returns to may be the start.
  const cycles = findCycles(steps)
  const incoming = new Set(
    Object.values(steps).flatMap((s) =>
      s.next.filter((t) => !cycles.backEdges.has(`${s.slug}>${t}`)),
    ),
  )
  const starts = Object.keys(steps).filter((s) => !incoming.has(s))
  if (starts.length === 0 && Object.keys(steps).length > 0)
    diagnostics.push({
      code: 'NO_START',
      severity: 'error',
      detail: 'Every step has an incoming next.',
    })
  if (starts.length > 1)
    diagnostics.push({
      code: 'MULTIPLE_STARTS',
      severity: 'error',
      detail: `Several steps have no incoming next: ${starts.join(', ')}.`,
    })
  diagnostics.push(...cycles.diagnostics)

  // Slots (design §4.6): the `{name}` placeholders the procedure declares, from the
  // frontmatter `slots` list and from every step command, step input, and every artifact `at`.
  const declaredSlots: string[] = []
  const rawSlots = model.frontmatter['slots']
  if (rawSlots !== undefined) {
    if (!Array.isArray(rawSlots)) {
      diagnostics.push({
        code: 'INVALID_SLOT_DECL',
        severity: 'error',
        detail: '"slots" must be a list of { name, kind, required }.',
      })
    } else {
      for (const s of rawSlots as unknown[]) {
        if (typeof s !== 'object' || s === null || Array.isArray(s)) {
          diagnostics.push({
            code: 'INVALID_SLOT_DECL',
            severity: 'error',
            detail: `Slot declaration must be an object { name, kind, required }: ${JSON.stringify(s)}.`,
          })
          continue
        }
        const decl = s as Record<string, unknown>
        const name = typeof decl['name'] === 'string' ? decl['name'].trim() : ''
        const kind = decl['kind']
        const req = decl['required']
        const stepRef = decl['step']
        if (
          name === '' ||
          (kind !== undefined && (typeof kind !== 'string' || !SLOT_KINDS.has(kind))) ||
          (req !== undefined && typeof req !== 'boolean') ||
          (stepRef !== undefined && typeof stepRef !== 'string')
        ) {
          diagnostics.push({
            code: 'INVALID_SLOT_DECL',
            severity: 'error',
            detail: `Invalid slot declaration (expected { name, kind: value | reference | address | procedure, required }): ${JSON.stringify(s)}.`,
          })
          continue
        }
        // Procedure slots are filled by scopes, never passed as run params.
        if (kind !== 'procedure') declaredSlots.push(name)
      }
    }
  }
  const slots = [
    ...new Set([
      ...declaredSlots,
      ...slotNames(
        ...Object.values(steps).map((s) => s.command),
        ...Object.values(steps).flatMap((s) => s.inputs),
        ...Object.values(artifacts).map((a) => a.at),
      ),
    ]),
  ].filter((s) => s !== 'run')

  const procedureNode = (model.elements.get('Procedure') ?? [])[0]
  const graphSteps = Object.values(steps)
  return {
    procedure: procedureNode ? { slug: procedureNode.slug ?? '', name: procedureNode.name } : null,
    defRev: str(model.frontmatter.knowledge_version) ?? null,
    steps,
    artifacts,
    inputs: deriveInputs(graphSteps, artifacts, slots),
    outputs: deriveOutputs(graphSteps, artifacts),
    start: starts.length === 1 ? starts[0] : null,
    backEdges: [...cycles.backEdges],
    terminals: graphSteps.filter((s) => s.next.length === 0).map((s) => s.slug),
    slots,
    diagnostics,
  }
}

/**
 * The procedure's own inputs (issue #1532): every artifact a step reads that no step of this
 * procedure produces, then the parameter slots the run must supply. No header field declares
 * them, so the inputs cannot drift from the steps.
 */
function deriveInputs(
  steps: ProcedureStep[],
  artifacts: Record<string, ProcedureArtifact>,
  slots: string[],
): ProcedureGraph['inputs'] {
  const produced = new Set(steps.flatMap((s) => s.outputs))
  const external: string[] = []
  for (const step of steps)
    for (const slug of step.inputs)
      if (!produced.has(slug) && !external.includes(slug)) external.push(slug)
  const items: ProcedureInput[] = external.map((slug) => ({
    slug,
    name: artifacts[slug]?.name ?? slug,
  }))
  for (const slot of slots) items.push({ slug: slot, name: slot, slot: true })
  return { artifacts: external, slots: [...slots], items }
}

/**
 * The artifacts the procedure outputs (issue #1532), in the order its steps declare them: a
 * final output is consumed by no step of the procedure, and an intermediate handoff is
 * produced by one step and read again by another.
 */
function deriveOutputs(
  steps: ProcedureStep[],
  artifacts: Record<string, ProcedureArtifact>,
): ProcedureGraph['outputs'] {
  const consumed = new Set(steps.flatMap((s) => s.inputs))
  const produced: string[] = []
  for (const step of steps)
    for (const slug of step.outputs) if (!produced.includes(slug)) produced.push(slug)
  const final = produced.filter((slug) => !consumed.has(slug))
  const handoffs = produced.filter((slug) => consumed.has(slug))
  const item = (slug: string, isFinal: boolean): ProcedureOutput => ({
    slug,
    name: artifacts[slug]?.name ?? slug,
    producers: steps.filter((s) => s.outputs.includes(slug)).map((s) => s.slug),
    final: isFinal,
  })
  return {
    final,
    handoffs,
    items: [...final.map((s) => item(s, true)), ...handoffs.map((s) => item(s, false))],
  }
}

/** An evaluable condition: `outcome == <token>` or `[[artifact]] validated`. */
const EVALUABLE_OUTCOME = /^outcome\s*==\s*["']?([\w-]+)["']?$/
const EVALUABLE_ARTIFACT = /^(?:\[\[([^\]]+)\]\]|@([\w-]+))\s+validated$/

function isEvaluable(condition: string | undefined): boolean {
  if (!condition) return false
  const c = condition.trim()
  return EVALUABLE_OUTCOME.test(c) || EVALUABLE_ARTIFACT.test(c)
}

/**
 * The milestone and discretionary rules (design \u00a74.1, \u00a74.2, \u00a76). A milestone observes an
 * evaluable fact and carries no work; judgement is a discretionary step and is reported, never
 * refused. Structural facts only: nothing here reads a run.
 */
function stepTypeDiagnostics(
  work: ElementNode[],
  steps: Record<string, ProcedureStep>,
): GraphDiagnostic[] {
  const out: GraphDiagnostic[] = []
  for (const n of work) {
    const slug = n.slug ?? ''
    const step = steps[slug]
    if (!step) continue
    const evaluable = isEvaluable(step.condition)
    const prose = step.condition !== undefined && !evaluable

    if (step.stepType === 'event') {
      // Written by absence, never by default value: `agent` is the default, so comparing the
      // executor against it would let an explicit `executor:: agent` through.
      const carriesWork = ['executor', 'command', 'output', 'call'].filter(
        (f) => n.fields[f] !== undefined && String(n.fields[f]).trim() !== '',
      )
      for (const field of carriesWork)
        out.push({
          code: 'EVENT_IS_TASK',
          severity: 'error',
          step: slug,
          detail: `Step "${slug}" is an event but carries "${field}"; a milestone runs no work, so make it a task.`,
        })
      if (prose)
        out.push({
          code: 'EVENT_NEEDS_JUDGE',
          severity: 'error',
          step: slug,
          detail: `Step "${slug}" is an event with a prose condition; a milestone observes an evaluable fact. Make the judging a task or decision, and the milestone observe its output.`,
        })
    }

    // A prose guard on an engine step is refused only where the fold would consult it: a step
    // with more than one successor. A single-successor guard is never read (section 3 of the
    // design page), and a trigger written there documents the procedure instead of guarding it.
    if (prose && step.executor === 'engine' && step.next.length > 1)
      out.push({
        code: 'ENGINE_CANNOT_JUDGE',
        severity: 'error',
        step: slug,
        detail: `Step "${slug}" runs on the engine and branches, but its condition is prose; an engine cannot judge.`,
      })

    if (prose)
      out.push({
        code: 'PROSE_CONDITION',
        severity: 'warning',
        step: slug,
        detail: `Step "${slug}" is offered to the actor: its condition is prose the fold does not evaluate.`,
      })

    if (step.stepType === 'decision' && step.next.length > 1) {
      const targets = step.next.map((s) => steps[s]).filter((s) => s !== undefined)
      if (targets.length > 0 && !targets.some((s) => isEvaluable(s.condition)))
        out.push({
          code: 'PROSE_DEPENDENTS',
          severity: 'warning',
          step: slug,
          detail: `Decision "${slug}" branches on targets with no evaluable condition; no branch can be chosen deterministically.`,
        })
      const tokens = new Map<string, number>()
      for (const target of targets) {
        const m = EVALUABLE_OUTCOME.exec((target.condition ?? '').trim())
        if (!m) continue
        const token = m[1]!
        tokens.set(token, (tokens.get(token) ?? 0) + 1)
      }
      for (const [token, count] of tokens)
        if (count > 1)
          out.push({
            code: 'AMBIGUOUS_BRANCH',
            severity: 'warning',
            step: slug,
            detail: `Decision "${slug}" has ${count} targets that accept "${token}"; the runner refuses more than one.`,
          })
    }
  }
  return out
}

/**
 * `exit_codes::` maps an exit code to an outcome name (design §4.6). A JSON object of
 * `"<code>": "<outcome>"`. Exit 0 is always `done`, and an unmapped nonzero exit is
 * `failed`; the map only overrides those, so a controlled gate stop can become a wait.
 */
function exitCodesOf(v: unknown): Record<string, string> | undefined {
  if (v === null || v === undefined || v === '') return undefined
  let value: unknown = v
  if (typeof v === 'string') {
    const trimmed = v.trim()
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return undefined
    try {
      value = JSON.parse(trimmed)
    } catch {
      return undefined
    }
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([k, val]) => [k, String(val)]),
  )
}

/**
 * An artifact's `verify` defaults from its `kind` (design §4.1): `file` verifies the file at
 * `at`, `element` the element at `at`, and `changeset` is satisfied by being applied. An
 * explicit `verify` wins.
 */
function verifyOf(
  declared: string | undefined,
  kind: ProcedureArtifact['kind'],
  at?: string,
): string | undefined {
  if (declared) return declared
  if (kind === 'changeset') return 'applied'
  if (kind === 'file' && at) return `file:${at}`
  if (kind === 'element' && at) return `element:${at}`
  return undefined
}

/** A positive integer `max_attempts`, or undefined. */
function maxAttemptsOf(v: unknown): number | undefined {
  const n = Number(str(v))
  return Number.isInteger(n) && n > 0 ? n : undefined
}

/**
 * Loops (design §10.2). A loop is runnable when it is guarded: one of its edges leaves a step
 * with several targets for a target that carries a `condition`, so the run only goes round
 * when an actor chooses that branch, and the other targets are the way out. Taking the loop's
 * back-edge reopens its span (the runner's `complete`), bounded by the target's attempts.
 * Every other loop is a CYCLE error. Back-edges are `from>to` keys. A loop back to the start
 * step has no step without an incoming edge, so its start is the first one declared.
 */
function findCycles(steps: Record<string, ProcedureStep>): {
  diagnostics: GraphDiagnostic[]
  backEdges: Set<string>
} {
  const diagnostics: GraphDiagnostic[] = []
  const backEdges = new Set<string>()
  const state = new Map<string, 'visiting' | 'done'>()
  const guarded = (loop: string[]): boolean =>
    loop
      .slice(0, -1)
      .some((from, i) => steps[from].next.length > 1 && steps[loop[i + 1]].condition !== undefined)
  const visit = (slug: string, trail: string[]): void => {
    state.set(slug, 'visiting')
    for (const t of steps[slug].next) {
      if (state.get(t) === 'visiting') {
        const walked = [...trail, slug]
        const loop = [...walked.slice(walked.indexOf(t)), t]
        if (guarded(loop)) backEdges.add(`${slug}>${t}`)
        else
          diagnostics.push({
            code: 'CYCLE',
            severity: 'error',
            step: slug,
            detail: `Loop ${loop.join(' -> ')} has no guarded branch: a loop needs a decision step whose target carries a condition, so the run can leave it.`,
          })
      } else if (!state.has(t)) visit(t, [...trail, slug])
    }
    state.set(slug, 'done')
  }
  // Walk from the steps nothing points at first, then in declaration order, so the edge that
  // closes a loop is the one that returns to a step walked earlier, as a run meets it.
  const incoming = new Set(Object.values(steps).flatMap((s) => s.next))
  const roots = [
    ...Object.keys(steps).filter((slug) => !incoming.has(slug)),
    ...Object.keys(steps).filter((slug) => incoming.has(slug)),
  ]
  for (const slug of roots) if (!state.has(slug)) visit(slug, [])
  return { diagnostics, backEdges }
}
