/**
 * The objects of a run (object-procedure-model D4, D7, D9): what a step requires of them when it
 * starts, what it leaves when it completes, and whether somebody else moved them meanwhile.
 *
 * The object holds its own state. A `Run Object` row only says which object the run works on and
 * what the run last saw of it. Nothing here writes: it plans the changes the runner commits.
 */
import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  artifactState,
  elementLiveRev,
  fieldUnit,
  findObjectElement,
  inputSlugOf,
  loadChangeLog,
  objectReader,
  parseAddress,
  resolveBlueprintSchema,
  stateFieldOf,
  valueText,
} from '@cognnitive/nn-core'
import type {
  ChangeItem,
  ChangeLog,
  ExpressionReader,
  ObjectContext,
  ObjectRef,
  ObjectUse,
  ProcedureObject,
  ProcedureStep,
  RunObjectRow,
} from '@cognnitive/nn-core'
import { buildNodeDomainIndex } from '@cognnitive/nn-core/engine/domain-index'
import { resolveBlueprintForKnowledge } from '@cognnitive/nn-core/engine/knowledge-io'
import { domainObjectSource } from '@cognnitive/nn-core/engine/object-source'
import { isInsideRoot, isSafeRelativeId } from '@cognnitive/nn-core/engine/path-guard'
import { fail, readRun, slotValuesOf, substitute } from './procedure-state.js'
import type { FoldedRun, ToolError } from './procedure-state.js'

type Change = Omit<ChangeItem, 'id'>

/** An object as it is now. */
export interface LiveObject {
  /** `model@element`, as the change log spells it. */
  address: string
  ref: ObjectRef
  ctx: ObjectContext
  /** `''` for a concept that declares no states, or one not set yet. */
  state: string
  reader: ExpressionReader
}

export interface ObjectLens {
  log: ChangeLog
  read(address: string): Promise<LiveObject | null>
}

/** Reads live objects; one lens is one moment, so a write needs a new one. */
export async function objectLens(root: string): Promise<ObjectLens> {
  const index = await buildNodeDomainIndex(root)
  const log = loadChangeLog(root)
  const source = domainObjectSource(root, index)
  const ctx: ObjectContext = { source, log }
  return {
    log,
    async read(address) {
      const parsed = parseAddress(address)
      if (parsed.kind !== 'unit' || !parsed.model || parsed.unit.kind !== 'element') return null
      if (parsed.unit.field) return null
      const document = source.model(parsed.model)
      const found = document && findObjectElement(document, parsed.unit.slug)
      if (!document || !found) return null
      const { template, resolveInclude } = await resolveBlueprintForKnowledge(root, document)
      const concept = template
        ? resolveBlueprintSchema(template.rawContent, resolveInclude).schema.concepts.find(
            (c) => c.name.toLowerCase() === found.concept.toLowerCase(),
          )
        : undefined
      if (!concept) return null
      const ref: ObjectRef = { model: parsed.model, document, concept, element: found.element }
      const field = stateFieldOf(concept)
      return {
        address: `${parsed.model}@${found.element.slug ?? parsed.unit.slug}`,
        ref,
        ctx,
        state: field ? valueText(found.element.fields[field.name]) : '',
        reader: objectReader(ctx, ref),
      }
    },
  }
}

const quoted = (names: readonly string[]): string => names.map((n) => `"${n}"`).join(' or ')
const spell = (state: string): string => (state === '' ? 'unset' : `"${state}"`)

/* ── binding ─────────────────────────────────────────────────── */

/** The `objects` argument: object name -> `model@element`, or its JSON text. */
export function objectsArg(raw: unknown): { given: Record<string, string> } | ToolError {
  let value: unknown = raw ?? {}
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      value = null
    }
  }
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.values(value).some((v) => typeof v !== 'string' || v.trim() === '')
  )
    return fail('INVALID_ARGUMENT', 'objects is a map of object name to its model@element address.')
  return {
    given: Object.fromEntries(
      Object.entries(value as Record<string, string>).map(([k, v]) => [k, v.trim()]),
    ),
  }
}

/** Checks that each address is an object of the concept its name declares. */
export async function bindObjects(
  lens: ObjectLens,
  declared: Record<string, ProcedureObject>,
  given: Record<string, string>,
): Promise<{ bound: Record<string, LiveObject> } | ToolError> {
  const bound: Record<string, LiveObject> = {}
  for (const [name, address] of Object.entries(given)) {
    const object = declared[name]
    if (!object)
      return fail(
        'UNKNOWN_OBJECT',
        `"${name}" is not an object of this procedure (${Object.keys(declared).join(', ') || 'it declares none'}).`,
      )
    const live = await lens.read(address)
    if (!live)
      return fail(
        'OBJECT_NOT_FOUND',
        `"${address}", given for "${name}", is not in this domaiNN.`,
        {
          object: name,
          address,
        },
      )
    if (live.ref.concept.name.toLowerCase() !== object.concept.toLowerCase())
      return fail(
        'OBJECT_CONCEPT_MISMATCH',
        `"${name}" is a ${object.concept}, and "${live.address}" is a ${live.ref.concept.name}.`,
        { object: name, address: live.address },
      )
    bound[name] = live
  }
  return { bound }
}

function rowFields(lens: ObjectLens, live: LiveObject, state = live.state): RunObjectRow {
  const change = elementLiveRev(lens.log, live.address)
  return {
    address: live.address,
    ...(state !== '' ? { state } : {}),
    ...(change !== undefined ? { change } : {}),
  }
}

/** The `Run Object` row of an object the run has just been given. */
export const addRunObject = (
  run: string,
  name: string,
  lens: ObjectLens,
  live: LiveObject,
  state?: string,
): Change => ({
  op: 'add_element',
  target: run,
  concept: 'Run Object',
  name,
  slug: inputSlugOf(name),
  to: JSON.stringify(rowFields(lens, live, state)),
  evidence: 'decision',
})

const updateRunObject = (
  f: FoldedRun,
  name: string,
  lens: ObjectLens,
  live: LiveObject,
  state?: string,
): Change[] => {
  const seen = f.run.objects![name]!
  const now = rowFields(lens, live, state)
  if (seen.state === now.state && seen.change === now.change) return []
  return [
    {
      op: 'set_fields',
      target: `${f.run.id}@${inputSlugOf(name)}`,
      to: JSON.stringify({ state: now.state ?? '', change: now.change ?? '' }),
      evidence: 'decision',
    },
  ]
}

/* ── what a step touches ─────────────────────────────────────── */

const forOutcome = (def: ProcedureStep, outcome: string | undefined): ObjectUse[] =>
  (def.writes ?? []).filter((w) => w.outcome === undefined || w.outcome === outcome)

/** Every object a step names, as input, output or in a rule. */
export function stepObjects(def: ProcedureStep): string[] {
  return [
    ...new Set([
      ...(def.reads ?? []).map((r) => r.object),
      ...(def.writes ?? []).map((w) => w.object),
      ...(def.rules ?? []).flatMap((r) => r.tests.map((t) => t.object)),
    ]),
  ]
}

const usesObjects = (def: ProcedureStep): boolean =>
  stepObjects(def).length > 0 || (def.resultsRead?.length ?? 0) > 0

/** The one file field an automatic step without command renders from its template. */
export function templateWrite(def: ProcedureStep): ObjectUse | undefined {
  if (def.executor !== 'engine' || def.command || def.rules || def.writes?.length !== 1) return
  return def.writes[0]!.field !== undefined ? def.writes[0] : undefined
}

/* ── start ───────────────────────────────────────────────────── */

/** The requirements of a step that starts, and the rows that record what the run saw. */
export async function requireObjects(
  f: FoldedRun,
  step: string,
  lens?: ObjectLens,
): Promise<{ changes: Change[] } | ToolError> {
  const def = f.graph.steps[step]!
  if (!usesObjects(def)) return { changes: [] }
  const look = lens ?? (await objectLens(f.root))
  const rows = f.run.objects ?? {}
  const needed = new Set([
    ...(def.reads ?? []).map((r) => r.object),
    ...(def.rules ?? []).flatMap((r) => r.tests.map((t) => t.object)),
  ])
  const changes: Change[] = []
  for (const name of stepObjects(def)) {
    const row = rows[name]
    if (!row) {
      if (!needed.has(name)) continue
      return fail(
        'OBJECT_NOT_BOUND',
        `Step "${step}" reads "${name}", which this run has not created yet.`,
        {
          object: name,
        },
      )
    }
    const live = await look.read(row.address)
    if (!live)
      return fail(
        'OBJECT_NOT_FOUND',
        `"${row.address}", the "${name}" of this run, is no longer in this domaiNN.`,
        {
          object: name,
          address: row.address,
        },
      )
    const uses = (def.reads ?? []).filter((r) => r.object === name)
    const states = uses.flatMap((r) => (r.state !== undefined ? [r.state] : []))
    if (states.length > 0 && !states.includes(live.state))
      return fail(
        'OBJECT_STATE_MISMATCH',
        `Step "${step}" needs "${name}" in ${quoted(states)}, and ${live.address} is ${spell(live.state)}.`,
        { object: name, address: live.address, expected: states, found: live.state },
      )
    for (const use of uses)
      if (use.field !== undefined && valueText(live.ref.element.fields[use.field]) === '')
        return fail(
          'OBJECT_FIELD_EMPTY',
          `Step "${step}" reads "${name}.${use.field}", which holds no value in ${live.address}.`,
          { object: name, target: `${live.address}&${use.field}` },
        )
    changes.push(...updateRunObject(f, name, look, live))
  }
  for (const source of def.resultsRead ?? []) {
    const path = f.run.steps[source]?.result
    if (path === undefined || fileSha(f.root, path) === undefined)
      return fail(
        'RESULT_NOT_READY',
        `Step "${step}" reads the result of "${source}", and ${path === undefined ? 'it has none yet' : `"${path}" is not there`}.`,
        { step: source },
      )
  }
  return { changes }
}

/* ── moved by somebody else ──────────────────────────────────── */

/** Why an open step cannot go on with an object, or null while it is as the step found it. */
async function movedAway(
  f: FoldedRun,
  step: string,
  name: string,
  live: LiveObject,
  log: ChangeLog,
  targets: readonly string[],
): Promise<string | null> {
  const seen = f.run.objects?.[name]?.state ?? ''
  if (live.state === seen) return null
  const field = stateFieldOf(live.ref.concept)
  const [model, slug] = live.address.split('@') as [string, string]
  const run = field && log.origin(fieldUnit(model, slug, field.name))?.run?.split('@')[0]
  let other = run !== undefined && run !== f.run.id
  if (other) {
    // A run this step called works on its behalf.
    const caller = await readRun(f.root, run)
    if (caller.ok && caller.run.caller === `${f.run.id}@${step}`) other = false
  }
  if (run !== undefined ? !other : targets.includes(live.state)) return null
  return `"${name}" (${live.address}) was ${spell(seen)} when step "${step}" started and is ${spell(live.state)} now${other ? `: run ${run} moved it` : ''}. Record fail on the step and decide how to go on, or cancel the run.`
}

/** What `procedure_state` shows of the objects of the current step. */
export async function describeObjects(f: FoldedRun): Promise<{
  objects: Record<string, { address: string; state: string; seen?: string }>
  stopped?: string
}> {
  const objects: Record<string, { address: string; state: string; seen?: string }> = {}
  let stopped: string | undefined
  const rows = f.run.objects ?? {}
  if (Object.keys(rows).length === 0) return { objects }
  const lens = await objectLens(f.root)
  const step = f.state.currentStep
  const def = step ? f.graph.steps[step]! : undefined
  const open = step !== null && ['active', 'waiting'].includes(f.state.steps[step]!.status)
  for (const [name, row] of Object.entries(rows)) {
    const live = await lens.read(row.address)
    objects[name] = {
      address: row.address,
      state: live?.state ?? '',
      ...(row.state !== undefined ? { seen: row.state } : {}),
    }
    if (!live || !open || !stepObjects(def!).includes(name) || stopped) continue
    const targets = (def!.writes ?? []).flatMap((w) =>
      w.object === name && w.state !== undefined ? [w.state] : [],
    )
    stopped = (await movedAway(f, step, name, live, lens.log, targets)) ?? undefined
  }
  return { objects, ...(stopped ? { stopped } : {}) }
}

/* ── completion ──────────────────────────────────────────────── */

export interface LeftObjects {
  changes: Change[]
  /** Objects whose state this completion moves: an apply refusal is then about them. */
  moves: string[]
}

/**
 * What a completing step leaves: the objects it created are bound, the fields it writes hold a
 * value, and the state its outcome names is set in the same changeset.
 */
export async function leaveObjects(
  f: FoldedRun,
  step: string,
  outcome: string | undefined,
  given: Record<string, string>,
): Promise<LeftObjects | ToolError> {
  const def = f.graph.steps[step]!
  const names = stepObjects(def)
  const declared = f.graph.objects ?? {}
  if (names.length === 0 && Object.keys(given).length === 0) return { changes: [], moves: [] }
  const lens = await objectLens(f.root)
  const binding = await bindObjects(lens, declared, given)
  if ('ok' in binding) return binding
  const rows = f.run.objects ?? {}
  for (const [name, live] of Object.entries(binding.bound)) {
    if (!(def.writes ?? []).some((w) => w.object === name))
      return fail('INVALID_ARGUMENT', `Step "${step}" does not create "${name}".`)
    if (rows[name] && rows[name].address !== live.address)
      return fail(
        'OBJECT_ALREADY_BOUND',
        `The "${name}" of this run is ${rows[name].address}; a run keeps working on the same object.`,
        { object: name, address: rows[name].address },
      )
  }
  const writes = forOutcome(def, outcome)
  const changes: Change[] = []
  const moves: string[] = []
  for (const name of names) {
    const own = writes.filter((w) => w.object === name)
    const row = rows[name]
    const address = row?.address ?? binding.bound[name]?.address
    if (address === undefined) {
      if (own.length === 0) continue
      return fail(
        'OBJECT_NOT_BOUND',
        `Step "${step}" creates "${name}": complete it with objects: {"${name}": "<model>@<element>"}, the address of the ${declared[name]!.concept} it made.`,
        { object: name },
      )
    }
    const live = binding.bound[name] ?? (await lens.read(address))
    if (!live)
      return fail(
        'OBJECT_NOT_FOUND',
        `"${address}", the "${name}" of this run, is no longer in this domaiNN.`,
        {
          object: name,
          address,
        },
      )
    const target = own.find((w) => w.state !== undefined)?.state
    if (row) {
      const moved = await movedAway(f, step, name, live, lens.log, target ? [target] : [])
      if (moved) return fail('OBJECT_STATE_CHANGED', moved, { object: name, address: live.address })
    }
    for (const use of own) {
      if (use.field === undefined) continue
      const unit = `${live.address}&${use.field}`
      if (valueText(live.ref.element.fields[use.field]) === '')
        return fail(
          'OUTPUT_EMPTY',
          `Step "${step}" writes "${name}.${use.field}", and ${unit} still holds no value.`,
          { object: name, target: unit },
        )
      const file = artifactState(live.ctx, live.ref.element, use.field)
      if (file && (file.outdated.length > 0 || file.changedOnDisk))
        return fail(
          'OUTPUT_OUTDATED',
          `Step "${step}" writes "${name}.${use.field}", and "${file.path}" ${file.changedOnDisk ? 'was edited without a record' : `was made from values that changed since: ${file.outdated.join(', ')}`}. Record a new version with record_artifact.`,
          { object: name, target: unit, changed: file.outdated },
        )
    }
    if (target !== undefined && live.state !== target) {
      const field = stateFieldOf(live.ref.concept)
      if (!field)
        return fail(
          'OBJECT_HAS_NO_STATE',
          `${declared[name]!.concept} declares no states, so "${name}" cannot be "${target}".`,
          {
            object: name,
          },
        )
      changes.push({
        op: 'update_field',
        target: `${live.address}&${field.name}`,
        ...(live.state !== '' ? { from: live.state } : {}),
        to: target,
        evidence: 'decision',
      })
      moves.push(name)
    }
    const after = target ?? live.state
    changes.push(
      ...(row
        ? updateRunObject(f, name, lens, live, after)
        : [addRunObject(f.run.id, name, lens, live, after)]),
    )
  }
  return { changes, moves }
}

/* ── results ─────────────────────────────────────────────────── */

/** sha256 of a file of the domaiNN, undefined when it is not a file there. */
function fileSha(root: string, path: string): string | undefined {
  if (!isSafeRelativeId(path) || !isInsideRoot(root, join(root, path))) return undefined
  const absolute = join(root, ...path.split('/'))
  if (!statSync(absolute, { throwIfNoEntry: false })?.isFile()) return undefined
  return createHash('sha256').update(readFileSync(absolute)).digest('hex')
}

/** Where a step leaves its result: its own file per attempt, or the domaiNN path it names. */
export function resultPathOf(f: FoldedRun, step: string, attempt: number): string | undefined {
  const declared = f.graph.steps[step]?.result
  if (declared === undefined) return undefined
  const path = substitute(declared, slotValuesOf(f.run))!.trim().replace(/\\/g, '/')
  return path.includes('/') ? path : `runs/${f.run.id}/outputs/${step}/${attempt}/${path}`
}

/** The result columns of a completing step, or the refusal when nobody wrote the file. */
export function leaveResult(
  f: FoldedRun,
  step: string,
  attempt: number,
): { fields: Record<string, string> } | ToolError {
  const path = resultPathOf(f, step, attempt)
  if (path === undefined) return { fields: {} }
  const sha = fileSha(f.root, path)
  return sha === undefined
    ? fail('MISSING_RESULT', `Step "${step}" results in "${path}", and that file is not there.`, {
        step,
        path,
      })
    : { fields: { result: path, result_rev: sha } }
}
