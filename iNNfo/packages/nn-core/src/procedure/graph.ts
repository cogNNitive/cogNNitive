import { IMPORT_AS_SOURCE_COMMAND, migrateDomainCommand } from '../legacy/migrate-command.js'
import type { ElementNode, ParsedKnowledge } from '../types/index.js'
import {
  ELSE_LABEL,
  durationMs,
  objectDeclarations,
  parseRule,
  ruleEdges,
  stepReferences,
} from './objects.js'
import type {
  ArtifactKind,
  EdgeGuard,
  Executor,
  GraphDiagnostic,
  ProcedureArtifact,
  ProcedureGraph,
  ProcedureInput,
  ProcedureObject,
  ProcedureOutput,
  ProcedureStep,
  StepFill,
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

/** A `{name}` placeholder in prose or a command; `{step.result}` is a built-in one. */
const SLOT_RE = /\{([A-Za-z_][\w-]*(?:\.result)?)\}/g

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
      detail: `Legacy "## NN Work:" / "### NN Work:" steps are no longer supported; rename them to "### NN Step:" (run \`${migrateDomainCommand('--procedure-steps --apply')}\` for standalone procedures with no run history, or \`${IMPORT_AS_SOURCE_COMMAND}\` for domains with run history).`,
    })
  }

  const procedureNode = (model.elements.get('Procedure') ?? [])[0]
  const objects = objectsOf(procedureNode, stepNodes, artifactNodes, diagnostics)
  const known = {
    objects: new Set(Object.keys(objects)),
    steps: new Set(stepNodes.map((n) => n.slug ?? '')),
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
    const input = stepReferences(n.fields['input'], known)
    const output = stepReferences(n.fields['output'], known)
    const uses = input.objects.length + input.results.length + output.objects.length > 0
    const deadline = durationMs(n.fields['deadline'])
    if (n.fields['deadline'] !== undefined && deadline === undefined)
      diagnostics.push({
        code: 'INVALID_DEADLINE',
        severity: 'error',
        step: slug,
        detail: `Step "${slug}" has deadline "${String(n.fields['deadline'])}"; write a number of hours, days or weeks: 36h, 14d or 2w.`,
      })
    steps[slug] = {
      slug,
      name: n.name,
      stepType: str(n.fields['step_type']),
      executor: resolvedExecutor,
      next: [],
      edges: [],
      fills: fillsOf(n.fields['fills'], toArtifact).fills,
      decision: str(n.fields['decision']),
      ...(n.description?.trim() ? { instructions: n.description.trim() } : {}),
      command: str(n.fields['command']),
      call: str(n.fields['call']),
      ...(exitCodesOf(n.fields['exit_codes'])
        ? { exitCodes: exitCodesOf(n.fields['exit_codes'])! }
        : {}),
      // The old forms read the value as it was parsed; only a step that names an object or a
      // result hands over the rest of its items.
      inputs: artifactRefs(uses ? input.rest : n.fields['input']),
      outputs: artifactRefs(uses ? output.rest : n.fields['output']),
      ...(input.objects.length > 0 ? { reads: input.objects } : {}),
      ...(output.objects.length > 0 ? { writes: output.objects } : {}),
      ...(input.results.length > 0 ? { resultsRead: input.results } : {}),
      ...(str(n.fields['result']) !== undefined ? { result: str(n.fields['result'])! } : {}),
      ...(deadline !== undefined ? { deadlineMs: deadline } : {}),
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

  const invalidLabels = new Set<string>()
  for (const n of stepNodes) {
    const step = steps[n.slug ?? '']
    if (!step) continue
    // A decision the runner takes has no command and no actor: its labels are conditions.
    const ruled =
      step.executor === 'engine' &&
      step.stepType === 'decision' &&
      !step.command &&
      known.objects.size > 0
    for (const item of ruled ? ruleEdges(n.fields['next']) : nextItems(n.fields['next'])) {
      const target = toStep(item.target)
      if (!target || !steps[target]) {
        diagnostics.push({
          code: 'UNKNOWN_NEXT',
          severity: 'error',
          step: step.slug,
          detail: `Step "${step.slug}" names next "${item.target}", which is not a step of this procedure.`,
        })
        continue
      }
      let guard: EdgeGuard = { kind: 'none' }
      if (ruled) {
        const rule = parseRule(item.label ?? '', known.objects)
        if ('error' in rule) {
          invalidLabels.add(`${step.slug}>${target}`)
          diagnostics.push({
            code: 'INVALID_RULE',
            severity: 'error',
            step: step.slug,
            detail: `Step "${step.slug}" decides "${target}" with "${item.label ?? ''}": ${rule.error}. Write <object>.<field> <operator> <value>, or ${ELSE_LABEL} last.`,
          })
        } else {
          const label = rule.tests.length === 0 ? ELSE_LABEL : item.label!
          guard = { kind: 'outcome', token: label }
          step.rules = [...(step.rules ?? []), { label, to: target, tests: rule.tests }]
        }
      } else if (item.label !== undefined) {
        const parsed = edgeGuardOf(item.label, toArtifact)
        if (parsed) guard = parsed
        else {
          invalidLabels.add(`${step.slug}>${target}`)
          diagnostics.push({
            code: 'INVALID_EDGE_LABEL',
            severity: 'error',
            step: step.slug,
            detail: `Step "${step.slug}" labels its next "${target}" with "${item.label}". A label is one outcome token (bind → @${target}) or an artifact guard (@artifact validated → @${target}); explain a condition in the step body instead.`,
          })
        }
      }
      step.next.push(target)
      step.edges.push({ to: target, guard })
    }
  }

  diagnostics.push(...objectDiagnostics(stepNodes, steps, objects))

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
      ...(str(n.fields['caption']) !== undefined ? { caption: str(n.fields['caption']) } : {}),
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
  diagnostics.push(
    ...designDiagnostics({
      stepNodes,
      steps,
      artifacts,
      objects,
      toArtifact,
      invalidLabels,
      start: starts.length === 1 ? starts[0]! : null,
      backEdges: cycles.backEdges,
      sound: cycles.diagnostics.length === 0 && starts.length === 1,
    }),
  )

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
        ...Object.values(steps).map((s) => s.result),
        ...Object.values(artifacts).map((a) => a.at),
      ),
    ]),
  ].filter((s) => s !== 'run' && !isBuiltInSlot(s))
  function isBuiltInSlot(name: string): boolean {
    if (known.objects.has(name) || name.endsWith('.result')) return true
    return name === 'result' && Object.values(steps).some((s) => s.result !== undefined)
  }

  const graphSteps = Object.values(steps)
  return {
    procedure: procedureNode
      ? {
          slug: procedureNode.slug ?? '',
          name: procedureNode.name,
          ...(str(procedureNode.fields['short_name']) !== undefined
            ? { shortName: str(procedureNode.fields['short_name']) }
            : {}),
          ...(str(procedureNode.fields['caption']) !== undefined
            ? { caption: str(procedureNode.fields['caption']) }
            : {}),
        }
      : null,
    defRev: str(model.frontmatter.knowledge_version) ?? null,
    steps,
    artifacts,
    ...(known.objects.size > 0 ? { objects } : {}),
    inputs: deriveInputs(graphSteps, artifacts, slots),
    outputs: deriveOutputs(graphSteps, artifacts),
    start: starts.length === 1 ? starts[0] : null,
    backEdges: [...cycles.backEdges],
    terminals: graphSteps.filter((s) => s.next.length === 0).map((s) => s.slug),
    slots,
    diagnostics,
  }
}

/** The objects the header declares, each name used once among objects, steps and artifacts. */
function objectsOf(
  header: ElementNode | undefined,
  stepNodes: ElementNode[],
  artifactNodes: ElementNode[],
  diagnostics: GraphDiagnostic[],
): Record<string, ProcedureObject> {
  const objects: Record<string, ProcedureObject> = {}
  const taken = new Set([...stepNodes, ...artifactNodes].map((n) => n.slug ?? ''))
  for (const mode of ['receives', 'creates'] as const) {
    const declared = objectDeclarations(header?.fields[mode], mode)
    for (const item of declared.malformed)
      diagnostics.push({
        code: 'INVALID_OBJECT_DECL',
        severity: 'error',
        detail: `"${mode}" holds "${item}"; write name: Concept, as in ${mode}:: [contract: Contract].`,
      })
    for (const object of declared.objects) {
      // Its row in a run is addressed by slug, beside the rows of the steps.
      if (taken.has(inputSlugOf(object.name)))
        diagnostics.push({
          code: 'INVALID_OBJECT_DECL',
          severity: 'error',
          detail: `"${object.name}" in "${mode}" already names another object, step or artifact of this procedure.`,
        })
      else {
        objects[object.name] = object
        taken.add(inputSlugOf(object.name))
      }
    }
  }
  return objects
}

/** What the steps say about objects, results and rules that cannot be run. */
function objectDiagnostics(
  stepNodes: ElementNode[],
  steps: Record<string, ProcedureStep>,
  objects: Record<string, ProcedureObject>,
): GraphDiagnostic[] {
  const out: GraphDiagnostic[] = []
  const error = (code: GraphDiagnostic['code'], detail: string, step?: string): void => {
    out.push({ code, severity: 'error', ...(step !== undefined ? { step } : {}), detail })
  }
  const all = Object.values(steps)
  const modern = Object.keys(objects).length > 0 || all.some((s) => s.result !== undefined)
  for (const n of stepNodes) {
    const step = steps[n.slug ?? '']
    if (!step) continue
    for (const field of ['input', 'output'] as const) {
      const rest = stepReferences(n.fields[field], {
        objects: new Set(Object.keys(objects)),
        steps: new Set(Object.keys(steps)),
      }).rest
      for (const item of modern ? rest : []) {
        const name = /(?:^|(?:→|->)\s*)@([^\s.]+)[\s.]/u.exec(item)?.[1]
        if (name !== undefined)
          error(
            'UNKNOWN_OBJECT',
            `Step "${step.slug}" names "${item}", but "${name}" is not in receives or creates.`,
            step.slug,
          )
      }
    }
    const labels = new Set(
      step.edges.flatMap((e) => (e.guard.kind === 'outcome' ? [e.guard.token] : [])),
    )
    const states = new Map<string, string>()
    for (const use of step.writes ?? []) {
      if (use.state !== undefined) {
        const key = `${use.object} ${use.outcome ?? ''}`
        if (states.has(key))
          error(
            'INVALID_OUTPUT_LABEL',
            `Step "${step.slug}" leaves "${use.object}" both "${states.get(key)}" and "${use.state}"; label each with the outcome it belongs to.`,
            step.slug,
          )
        states.set(key, use.state)
      }
      if (use.outcome !== undefined && !labels.has(use.outcome))
        error(
          'INVALID_OUTPUT_LABEL',
          `Step "${step.slug}" has an output for "${use.outcome}", which labels none of its next steps.`,
          step.slug,
        )
    }
    for (const source of step.resultsRead ?? [])
      if (steps[source]?.result === undefined)
        error(
          'UNKNOWN_RESULT',
          `Step "${step.slug}" reads "@${source}.result", but step "${source}" declares no result.`,
          step.slug,
        )
    if (step.rules) {
      const last = step.rules[step.rules.length - 1]!
      const elses = step.rules.filter((r) => r.tests.length === 0).length
      if (last.tests.length > 0 || elses > 1)
        error(
          'INVALID_RULE',
          `Step "${step.slug}" decides by rule, so its last label, and only that one, is ${ELSE_LABEL}.`,
          step.slug,
        )
    }
  }
  for (const object of Object.values(objects))
    if (
      object.mode === 'creates' &&
      !all.some((s) => s.writes?.some((w) => w.object === object.name))
    )
      error(
        'OBJECT_NOT_CREATED',
        `The procedure creates "${object.name}", but no step has it as an output.`,
      )
  return out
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

/** A label's artifact form: `[[x]] validated` or `@x validated`. */
const LABEL_ARTIFACT = /^(?:\[\[([^\]]+)\]\]|@([\w-]+))\s+validated$/
/** A label's outcome form: one token. */
const LABEL_OUTCOME = /^([\w-]+)$/
/** `label → target`, written with either arrow. */
const ARROW = /\s*(?:→|->)\s*/

/**
 * What a `next::` value declares: each target with the label written before its arrow, if any.
 * `next:: [bind → @a, export → @b]` is two labelled edges; `next:: @a` and `next:: [@a, @b]`
 * are unlabelled ones.
 */
function nextItems(value: unknown): Array<{ label?: string; target: string }> {
  if (value === undefined || value === null || value === '') return []
  const entries: string[] = Array.isArray(value) ? value.map(String) : [String(value)]
  const out: Array<{ label?: string; target: string }> = []
  for (const entry of entries) {
    if (!ARROW.test(entry)) {
      for (const target of referenceTokens(entry)) out.push({ target })
      continue
    }
    const inner = /^\s*\[(?!\[)/.test(entry) ? entry.replace(/^\s*\[|\]\s*$/g, '') : entry
    for (const part of inner.split(',')) {
      const [label, target] = part.split(ARROW, 2)
      if (target === undefined) {
        for (const t of referenceTokens(part)) out.push({ target: t })
        continue
      }
      const targets = referenceTokens(target)
      if (targets.length === 0) continue
      out.push({ label: label!.trim(), target: targets[0]! })
    }
  }
  return out
}

/** The guard an edge label declares, or undefined when the label is neither form. */
function edgeGuardOf(
  label: string,
  toArtifact: (token: string) => string | undefined,
): EdgeGuard | undefined {
  const art = LABEL_ARTIFACT.exec(label)
  if (art) {
    const ref = (art[1] ?? art[2])!.trim()
    return { kind: 'artifact', artifact: toArtifact(ref) ?? ref }
  }
  const token = LABEL_OUTCOME.exec(label)
  return token ? { kind: 'outcome', token: token[1]! } : undefined
}

/** `fills:: @artifact.field, ...`: the well-formed pairs, and the entries that are not. */
function fillsOf(
  value: unknown,
  toArtifact: (token: string) => string | undefined,
): { fills: StepFill[]; malformed: string[] } {
  const fills: StepFill[] = []
  const malformed: string[] = []
  for (const token of referenceTokens(value)) {
    const dot = token.indexOf('.')
    const ref = dot > 0 ? token.slice(0, dot) : ''
    const field = dot > 0 ? token.slice(dot + 1) : ''
    if (ref === '' || !/^[\w-]+$/.test(field)) {
      malformed.push(token)
      continue
    }
    const fill = { artifact: toArtifact(ref) ?? ref, field }
    if (!fills.some((f) => f.artifact === fill.artifact && f.field === fill.field)) fills.push(fill)
  }
  return { fills, malformed }
}

interface DesignContext {
  stepNodes: ElementNode[]
  steps: Record<string, ProcedureStep>
  artifacts: Record<string, ProcedureArtifact>
  objects: Record<string, ProcedureObject>
  toArtifact: (token: string) => string | undefined
  /** `from>to` edges whose label was already reported as invalid. */
  invalidLabels: ReadonlySet<string>
  start: string | null
  backEdges: ReadonlySet<string>
  /** Whether the graph is a single-start DAG once back-edges are set aside (path analysis is sound). */
  sound: boolean
}

/**
 * The design rules of a procedure: what a step may declare, whether its branches can be taken and
 * whether its inputs exist when it starts. Structural facts only: nothing here reads a run.
 */
/**
 * Verbs that ask a person to hand data over. Deliberately short: a false positive here is noise on
 * every procedure, a miss only a lint not shown. Whole words only.
 */
const DATA_ENTRY_VERB =
  /\b(enter|fill in|fill out|type in|key in|upload|attach|provide|supply|choose|select|pick)\b/i

/**
 * Verbs a person's step uses to offer a choice between outcomes. Only counted together with an
 * "or" (a choice has alternatives): "Confirm the extraction and return it" offers none. "record" and
 * a bare "return" are left out on purpose: "record the approval" and "return to the caller" are
 * work, not a choice, and shipped procedures say both.
 */
const CHOICE_WORDING =
  /\b(approve|reject|decide|choose|select|pick|request (a )?(correction|changes?)|return\b[^.;]*\bfor (correction|rework|revision|changes?))\b/i

/**
 * A person's step whose text asks for data entry or a choice but that declares nowhere to put it.
 * Data entry: a step that calls a procedure (the called one collects the data), an event and a
 * step with an output or fills are not flagged. A choice ("approve, reject, or return") is lost
 * unless a labelled edge carries it, so a call does not excuse it: the called run returns no
 * outcome to this step.
 */
function asksPersonForData(prose: string, step: ProcedureStep): boolean {
  if (step.executor !== 'human' || step.stepType === 'event') return false
  if (step.outputs.length > 0 || step.fills.length > 0) return false
  if ((step.writes?.length ?? 0) > 0 || step.result !== undefined) return false
  if (step.edges.some((e) => e.guard.kind === 'outcome')) return false
  if (DATA_ENTRY_VERB.test(prose) && !step.call) return true
  return CHOICE_WORDING.test(prose) && /\bor\b/i.test(prose)
}

function designDiagnostics(ctx: DesignContext): GraphDiagnostic[] {
  const { stepNodes, steps, artifacts } = ctx
  const out: GraphDiagnostic[] = []

  for (const n of stepNodes) {
    const slug = n.slug ?? ''
    const step = steps[slug]
    if (!step) continue

    // `condition::` is retired: it was written on the TARGET step, so an author who meant a
    // precondition and one who meant an edge guard wrote the same line.
    if (n.fields['condition'] !== undefined)
      out.push(conditionRemoved(slug, String(n.fields['condition']), steps))

    for (const field of n.duplicateFields ?? [])
      out.push({
        code: 'DUPLICATE_FIELD',
        severity: 'warning',
        step: slug,
        detail: `Step "${slug}" writes "${field}::" on more than one line; only the last one counts, so the earlier lines are silently lost.`,
      })

    for (const bad of fillsOf(n.fields['fills'], ctx.toArtifact).malformed)
      out.push({
        code: 'INVALID_FILLS',
        severity: 'error',
        step: slug,
        detail: `Step "${slug}" fills "${bad}", which is not @artifact.field.`,
      })
    for (const fill of step.fills) {
      const artifact = artifacts[fill.artifact]
      const problem = !artifact
        ? `"${fill.artifact}" is not an artifact of this procedure`
        : artifact.kind !== 'element'
          ? `"${fill.artifact}" is kind:: ${artifact.kind}, and only an element has fields to fill`
          : !step.outputs.includes(fill.artifact)
            ? `"${fill.artifact}" is not an output of this step; add output:: @${fill.artifact}`
            : undefined
      if (problem)
        out.push({
          code: 'INVALID_FILLS',
          severity: 'error',
          step: slug,
          detail: `Step "${slug}" fills "@${fill.artifact}.${fill.field}", but ${problem}.`,
        })
    }

    if (asksPersonForData(n.description ?? '', step)) {
      out.push({
        code: 'HUMAN_STEP_WITHOUT_FORM',
        severity: 'warning',
        step: slug,
        detail: `Step "${slug}" is done by a person and its text asks them to enter or choose something, but it declares no output:: or fills:: and no labelled next:: edge, so the console has nothing to collect it with. For data, add output:: @<element artifact> and fills:: @<artifact>.<field> for each fact the person gives. For a choice, make the step a decision and label one edge per outcome: next:: [approve -> @x, reject -> @y].`,
      })
    }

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
    }

    if (step.next.length > 1) {
      const unlabelled = step.edges.filter(
        (e) => e.guard.kind === 'none' && !ctx.invalidLabels.has(`${slug}>${e.to}`),
      )
      if (unlabelled.length > 0)
        out.push({
          code: 'UNLABELLED_BRANCH',
          severity: 'error',
          step: slug,
          detail: `Step "${slug}" has ${step.next.length} successors but ${unlabelled.map((e) => `"${e.to}"`).join(', ')} carry no label; a branch is written on the step that branches: next:: [outcome → @${unlabelled[0]!.to}, ...].`,
        })
    }

    if (step.executor === 'human' && step.edges.length > 1) {
      const guarded = step.edges.filter((e) => e.guard.kind === 'artifact')
      if (guarded.length > 0) {
        const list = guarded
          .map(
            (e) => `@${e.guard.kind === 'artifact' ? e.guard.artifact : ''} validated → @${e.to}`,
          )
          .join(', ')
        out.push({
          code: 'HUMAN_ARTIFACT_BRANCH',
          severity: 'error',
          step: slug,
          detail: `Step "${slug}" is done by a person but branches on artifact guards (${list}); a person's step cannot wait for validation to pick its route. Give it one next:: to a step an agent or processor runs, and branch there: next:: [@<artifact> validated → @<step>, ...]. A choice the person makes is an outcome: next:: [<outcome> → @<step>, ...].`,
        })
      }
    }

    // An outcome token leading to two different steps is a choice the runner cannot make. The
    // same token written twice towards ONE step is a redundant edge, never a choice.
    const tokens = new Map<string, string[]>()
    for (const edge of step.edges)
      if (edge.guard.kind === 'outcome')
        tokens.set(edge.guard.token, [...(tokens.get(edge.guard.token) ?? []), edge.to])
    for (const [token, targets] of tokens) {
      if (new Set(targets).size > 1)
        out.push({
          code: 'AMBIGUOUS_BRANCH',
          severity: 'warning',
          step: slug,
          detail: `Step "${slug}" has ${targets.length} edges labelled "${token}" leading to different steps (${[...new Set(targets)].map((t) => `"${t}"`).join(', ')}); the runner refuses more than one.`,
        })
      else if (targets.length > 1)
        out.push({
          code: 'DUPLICATE_EDGE',
          severity: 'warning',
          step: slug,
          detail: `Step "${slug}" writes the edge "${token} → @${targets[0]}" ${targets.length} times; keep one. Different outcomes may share a target (next:: [credit → @check, correction → @check]), but a repeated label tells the run nothing new.`,
        })
    }

    const produced = new Set(
      Object.values(step.exitCodes ?? {}).filter((o) => o !== 'waiting' && o !== 'failed'),
    )
    for (const edge of step.edges) {
      const g = edge.guard
      if (g.kind === 'artifact' && (artifacts[g.artifact]?.producers.length ?? 0) === 0)
        out.push({
          code: 'UNPRODUCIBLE_LABEL',
          severity: 'error',
          step: slug,
          detail: `Step "${slug}" labels "${edge.to}" with "@${g.artifact} validated", but no step of this procedure produces "${g.artifact}", so the label can never hold.`,
        })
      if (g.kind === 'outcome' && step.executor === 'engine') {
        // A controlled stop (`waiting`) or a failure is not an outcome a branch can follow.
        if (g.token === 'waiting' || g.token === 'failed')
          out.push({
            code: 'UNPRODUCIBLE_LABEL',
            severity: 'error',
            step: slug,
            detail: `Step "${slug}" labels "${edge.to}" with "${g.token}", which on an engine step is the stop an exit code maps to (a wait or a failure), never an outcome the run branches on.`,
          })
        // With `exit_codes` declared, the exit code is the engine's own way to name an outcome;
        // a label none of them produces can still be taken, but only by an explicit `outcome`.
        else if (step.exitCodes && !produced.has(g.token))
          out.push({
            code: 'UNPRODUCIBLE_LABEL',
            severity: 'warning',
            step: slug,
            detail: `Step "${slug}" labels "${edge.to}" with "${g.token}", but none of its exit_codes produces "${g.token}"; only an explicit outcome can take that branch. Map an exit code to it ("exit_codes:: {\\"2\\": \\"${g.token}\\"}").`,
          })
      }
    }
  }

  for (const artifact of Object.values(artifacts))
    if (artifact.kind === 'file' && artifact.producers.length >= 3)
      out.push({
        code: 'FILE_ARTIFACT_MANY_WRITERS',
        severity: 'warning',
        detail: `File artifact "${artifact.slug}" is the output of ${artifact.producers.length} steps (${artifact.producers.join(', ')}). A data object several steps build up is an element: declare it kind:: element and let each step name its part with fills:: @${artifact.slug}.<field>.`,
      })

  if (ctx.sound && ctx.start) out.push(...availabilityDiagnostics(ctx, ctx.start))
  return out
}

/**
 * An input produced by a step of this procedure must exist whichever way the run reaches the
 * step that reads it: a step on a branch that skipped the producer would wait on an artifact that
 * can never be validated. A forward walk over the edges that leave loops out, intersecting what
 * every path has produced by then.
 */
function availabilityDiagnostics(ctx: DesignContext, start: string): GraphDiagnostic[] {
  const { steps, artifacts, backEdges } = ctx
  const preds = new Map<string, string[]>()
  for (const s of Object.values(steps))
    for (const t of s.next)
      if (!backEdges.has(`${s.slug}>${t}`)) preds.set(t, [...(preds.get(t) ?? []), s.slug])
  const reachable = new Set<string>()
  const order: string[] = []
  const visit = (slug: string): void => {
    if (reachable.has(slug)) return
    reachable.add(slug)
    for (const t of steps[slug]!.next) if (!backEdges.has(`${slug}>${t}`)) visit(t)
    order.unshift(slug)
  }
  visit(start)
  const availOut = new Map<string, Set<string>>()
  const availIn = new Map<string, Set<string>>()
  for (const slug of order) {
    const from = (preds.get(slug) ?? []).filter((p) => reachable.has(p))
    let inSet: Set<string>
    if (from.length === 0) inSet = new Set()
    else {
      inSet = new Set(availOut.get(from[0]!))
      for (const p of from.slice(1))
        for (const a of [...inSet]) if (!availOut.get(p)!.has(a)) inSet.delete(a)
    }
    availIn.set(slug, inSet)
    availOut.set(slug, new Set([...inSet, ...steps[slug]!.outputs, ...madeBy(steps[slug]!)]))
  }
  const out: GraphDiagnostic[] = []
  for (const slug of order) {
    for (const needed of needsOf(steps[slug]!, ctx.objects)) {
      if (availIn.get(slug)!.has(needed.key)) continue
      out.push({
        code: 'INPUT_NOT_ALWAYS_PRODUCED',
        severity: 'error',
        step: slug,
        detail: `Step "${slug}" reads "${needed.text}", which does not exist yet on every path that reaches it. Produce it on every branch, or move the step.`,
      })
    }
    for (const input of steps[slug]!.inputs) {
      const artifact = artifacts[input]
      if (!artifact || artifact.producers.length === 0 || artifact.required === false) continue
      // A step that reads and writes the same artifact revises it; what it reads is the earlier
      // version or the value the run was given, which this analysis cannot see.
      if (steps[slug]!.outputs.includes(input)) continue
      if (availIn.get(slug)!.has(input)) continue
      out.push({
        code: 'INPUT_NOT_ALWAYS_PRODUCED',
        severity: 'error',
        step: slug,
        detail: `Step "${slug}" reads "${input}", which is produced by ${artifact.producers.map((p) => `"${p}"`).join(', ')} but not on every path that reaches "${slug}"; on a path that skips it the step waits for an artifact that never arrives. Produce it on every branch, or move the step.`,
      })
    }
  }
  return out
}

/** What a step brings into being, as keys no artifact slug can have. */
function madeBy(step: ProcedureStep): string[] {
  return [
    ...(step.writes ?? []).map((w) => `object:${w.object}`),
    ...(step.result !== undefined ? [`result:${step.slug}`] : []),
  ]
}

/** The created objects and the results a step cannot start without. */
function needsOf(
  step: ProcedureStep,
  objects: Record<string, ProcedureObject>,
): Array<{ key: string; text: string }> {
  const read = [
    ...(step.reads ?? []).map((r) => r.object),
    ...(step.rules ?? []).flatMap((r) => r.tests.map((t) => t.object)),
  ]
  return [
    ...[...new Set(read)]
      .filter((name) => objects[name]?.mode === 'creates')
      .map((name) => ({ key: `object:${name}`, text: `@${name}` })),
    ...(step.resultsRead ?? []).map((s) => ({ key: `result:${s}`, text: `@${s}.result` })),
  ]
}

/** The error a retired `condition::` line gets: where its content goes now. */
function conditionRemoved(
  slug: string,
  condition: string,
  steps: Record<string, ProcedureStep>,
): GraphDiagnostic {
  const text = condition.trim()
  const sources = Object.values(steps)
    .filter((s) => s.next.includes(slug))
    .map((s) => s.slug)
  const outcome = /^outcome\s*==\s*["']?([\w-]+)["']?$/.exec(text)
  const artifact = /^(?:\[\[([^\]]+)\]\]|@([\w-]+))\s+validated$/.exec(text)
  const hint = outcome
    ? sources.length > 0
      ? `The guard belongs on the step that branches: edit ${sources.map((s) => `"${s}"`).join(' and ')} and write next:: [${outcome[1]} → @${slug}, ...].`
      : `The guard belongs on the step that branches to "${slug}": write next:: [${outcome[1]} → @${slug}, ...] there.`
    : artifact
      ? `A precondition is an input: write input:: @${(artifact[1] ?? artifact[2])!.trim()} on this step (it starts once that artifact is validated), or label the edge: next:: [@${(artifact[1] ?? artifact[2])!.trim()} validated → @${slug}].`
      : 'A prose condition is documentation: move the sentence into the step body, under its fields.'
  return {
    code: 'CONDITION_REMOVED',
    severity: 'error',
    step: slug,
    detail: `Step "${slug}" has "condition:: ${text}", and procedures no longer have a condition field. ${hint} \`${migrateDomainCommand('--procedure-branches --apply')}\` (nn-update) rewrites outcome guards for a whole domaiNN.`,
  }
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
 * with several targets under a label (`next:: [again → @back, done → @out]`), so the run only goes round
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
      .some(
        (from, i) =>
          steps[from].next.length > 1 &&
          steps[from].edges.some((e) => e.to === loop[i + 1] && e.guard.kind !== 'none'),
      )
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
            detail: `Loop ${loop.join(' -> ')} has no guarded branch: a loop needs a decision step whose edge back carries a label, so the run can leave it.`,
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
