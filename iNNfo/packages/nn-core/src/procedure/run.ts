import { retiredFieldDetail } from '../legacy/migrate-command.js'
import type { ParsedKnowledge } from '../types/index.js'
import type {
  ArtifactRow,
  ArtifactRowStatus,
  RunModel,
  RunObjectRow,
  RunStateValue,
  StepRequestAction,
  StepRequestRow,
  StepRequestStatus,
  StepRow,
  StepRowStatus,
} from './types.js'

const str = (v: unknown): string | undefined =>
  v === undefined || v === null || v === '' ? undefined : String(v)

function json(v: unknown): Record<string, unknown> | undefined {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  const text = str(v)
  if (text === undefined) return undefined
  try {
    const parsed: unknown = JSON.parse(text)
    return parsed !== null && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}

function stringMap(v: unknown): Record<string, string> {
  const obj = json(v)
  if (!obj) return {}
  return Object.fromEntries(Object.entries(obj).map(([k, val]) => [k, String(val)]))
}

function num(v: unknown): number | undefined {
  const text = str(v)
  if (text === undefined) return undefined
  const n = Number(text)
  return Number.isFinite(n) ? n : undefined
}

const RUN_STATES: ReadonlySet<string> = new Set([
  'open',
  'paused',
  'completed',
  'failed',
  'cancelled',
])
const STEP_STATES: ReadonlySet<string> = new Set(['pending', 'active', 'waiting', 'done', 'failed'])
const ARTIFACT_STATES: ReadonlySet<string> = new Set([
  'expected',
  'produced',
  'validated',
  'rejected',
])
const REQUEST_STATES: ReadonlySet<string> = new Set(['pending', 'done', 'stale', 'rejected'])
const REQUEST_ACTIONS: ReadonlySet<string> = new Set(['start', 'wait', 'complete', 'fail'])

export type LegacyFieldCode =
  | 'LEGACY_RUN_STATE'
  | 'LEGACY_STEP_REQUEST_STATUS'
  | 'LEGACY_SYNCHRONIZATION_STATE'
  | 'LEGACY_SOURCE_MODEL'
  | 'LEGACY_ARTIFACT_MODEL'

export interface LegacyFieldFinding {
  code: LegacyFieldCode
  concept: string
  field: string
  detail: string
  element?: string
}

/**
 * Detects retired run-model field names (`Procedure Run.state`, `Step Request.request_status`)
 * without dual-reading or silently falling back. Returns the first finding or null.
 */
export function findRetiredRunFields(model: ParsedKnowledge): LegacyFieldFinding | null {
  const finding = findRetiredModelFields(model).find(
    (f) => f.code === 'LEGACY_RUN_STATE' || f.code === 'LEGACY_STEP_REQUEST_STATUS',
  )
  return finding ?? null
}

/**
 * Detects all retired `#1531c-1` field names across `runs`, `sources`, and `artifacts` models
 * (`Procedure Run.state`, `Step Request.request_status`, `Synchronization.state`,
 * `Source.source_model`, `Artifact.artifact_model`).
 */
export function findRetiredModelFields(model: ParsedKnowledge): LegacyFieldFinding[] {
  const findings: LegacyFieldFinding[] = []
  const header = model.elements.get('Procedure Run')?.[0]
  if (header && header.fields['state'] !== undefined) {
    findings.push({
      code: 'LEGACY_RUN_STATE',
      concept: 'Procedure Run',
      field: 'state',
      element: header.name,
      detail: retiredFieldDetail('Procedure Run', header.name, 'state', 'status'),
    })
  }
  for (const el of model.elements.get('Step Request') ?? []) {
    if (el.fields['request_status'] !== undefined) {
      findings.push({
        code: 'LEGACY_STEP_REQUEST_STATUS',
        concept: 'Step Request',
        field: 'request_status',
        element: el.name,
        detail: retiredFieldDetail('Step Request', el.name, 'request_status', 'status'),
      })
    }
  }
  for (const el of model.elements.get('Synchronization') ?? []) {
    if (el.fields['state'] !== undefined) {
      findings.push({
        code: 'LEGACY_SYNCHRONIZATION_STATE',
        concept: 'Synchronization',
        field: 'state',
        element: el.name,
        detail: retiredFieldDetail('Synchronization', el.name, 'state', 'status'),
      })
    }
  }
  for (const el of model.elements.get('Source') ?? []) {
    if (el.fields['source_model'] !== undefined) {
      findings.push({
        code: 'LEGACY_SOURCE_MODEL',
        concept: 'Source',
        field: 'source_model',
        element: el.name,
        detail: retiredFieldDetail('Source', el.name, 'source_model', 'source_knowledge'),
      })
    }
  }
  for (const el of model.elements.get('Artifact') ?? []) {
    if (el.fields['artifact_model'] !== undefined) {
      findings.push({
        code: 'LEGACY_ARTIFACT_MODEL',
        concept: 'Artifact',
        field: 'artifact_model',
        element: el.name,
        detail: retiredFieldDetail('Artifact', el.name, 'artifact_model', 'artifact_knowledge'),
      })
    }
  }
  return findings
}

/**
 * A template seed writes its field values as the type placeholders the bluepriNNt template
 * carries (`<string>`, `<model>@<element>`, …). A value that is exactly one of those is not a
 * value a person recorded.
 */
function isTemplatePlaceholder(v: unknown): boolean {
  const text = str(v)
  return text !== undefined && /^<[^>]+>(@<[^>]+>)?$/.test(text)
}

function runStateOf(v: unknown): RunStateValue {
  const text = str(v)
  return text !== undefined && RUN_STATES.has(text) ? (text as RunStateValue) : 'open'
}

function stepStatusOf(v: unknown): StepRowStatus {
  const text = str(v)
  return text !== undefined && STEP_STATES.has(text) ? (text as StepRowStatus) : 'pending'
}

function artifactStatusOf(v: unknown): ArtifactRowStatus {
  const text = str(v)
  return text !== undefined && ARTIFACT_STATES.has(text) ? (text as ArtifactRowStatus) : 'expected'
}

/**
 * A request's `requested_outputs` as JSON text. The property parser already turns a `{...}`
 * value into an object, so an object is serialized back; anything else is kept as written, and
 * the runner refuses what does not parse.
 */
function outputsTextOf(v: unknown): string | undefined {
  if (v !== null && typeof v === 'object') return JSON.stringify(v)
  return str(v)
}

function requestRowOf(fields: Record<string, unknown>): StepRequestRow | null {
  const action = str(fields['action'])
  const status = str(fields['status'])
  // `add_model` seeds one example row per list concept from the bluepriNNt template, whose
  // field values are `<type>` placeholders. That seed is not a person's request.
  if (action === undefined || !REQUEST_ACTIONS.has(action)) return null
  if (isTemplatePlaceholder(fields['step'])) return null
  return {
    action: action as StepRequestAction,
    status:
      status !== undefined && REQUEST_STATES.has(status)
        ? (status as StepRequestStatus)
        : 'pending',
    ...(num(fields['base_seq']) !== undefined ? { baseSeq: num(fields['base_seq']) } : {}),
    ...(str(fields['step']) !== undefined ? { step: str(fields['step']) } : {}),
    ...(str(fields['requested_outcome']) !== undefined
      ? { outcome: str(fields['requested_outcome']) }
      : {}),
    ...(str(fields['requested_value']) !== undefined
      ? { value: str(fields['requested_value']) }
      : {}),
    ...(outputsTextOf(fields['requested_outputs']) !== undefined
      ? { outputs: outputsTextOf(fields['requested_outputs']) }
      : {}),
    ...(str(fields['reason']) !== undefined ? { reason: str(fields['reason']) } : {}),
    ...(str(fields['at']) !== undefined ? { at: str(fields['at']) } : {}),
  }
}

function stepRowOf(fields: Record<string, unknown>): StepRow {
  const row: StepRow = {
    status: stepStatusOf(fields['status']),
    attempt: num(fields['attempt']) ?? 0,
    inputs: stringMap(fields['inputs']),
  }
  for (const key of ['outcome', 'next', 'waiting_on', 'failure', 'claimed_at', 'holder'] as const) {
    const v = str(fields[key])
    if (v !== undefined) {
      if (key === 'waiting_on') row.waitingOn = v
      else if (key === 'claimed_at') row.claimedAt = v
      else row[key] = v
    }
  }
  const timeout = num(fields['timeout_ms'])
  if (timeout !== undefined) row.timeoutMs = timeout
  const result = str(fields['result'])
  if (result !== undefined) row.result = result
  const resultRev = str(fields['result_rev'])
  if (resultRev !== undefined) row.resultRev = resultRev
  const reason = str(fields['reason'])
  if (reason !== undefined) row.reason = reason
  return row
}

function artifactRowOf(fields: Record<string, unknown>): ArtifactRow {
  const kind = str(fields['kind'])
  return {
    kind: kind === 'element' || kind === 'changeset' ? kind : 'file',
    status: artifactStatusOf(fields['status']),
    ...(str(fields['value']) !== undefined ? { value: str(fields['value']) } : {}),
    ...(str(fields['rev']) !== undefined ? { rev: str(fields['rev']) } : {}),
    ...(str(fields['step']) !== undefined ? { step: str(fields['step']) } : {}),
  }
}

/**
 * Reads a parsed `runs` instance model as the run it holds (design §3.1): the header
 * (`status`, `seq`, `procedure`, `def_rev`, `params`) and one row per `Step Run`, per
 * `Run Artifact`, and per `Run Input` element, by slug. Null when the model holds no run header
 * or carries retired legacy fields (`Procedure Run.state`, `Step Request.request_status`).
 *
 * The model is the state; its history is the change log of that model, never a second ledger.
 * `attempts` is that history, so it is empty here: a reader with the change log fills it with
 * `runAttemptsOf`.
 */
export function runModelOf(model: ParsedKnowledge): RunModel | null {
  const header = model.elements.get('Procedure Run')?.[0]
  if (!header) return null
  if (findRetiredRunFields(model) !== null) return null
  const steps: Record<string, StepRow> = {}
  for (const el of model.elements.get('Step Run') ?? []) {
    if (el.slug) steps[el.slug] = stepRowOf(el.fields)
  }
  const artifacts: Record<string, ArtifactRow> = {}
  for (const el of model.elements.get('Run Artifact') ?? []) {
    if (el.slug) artifacts[el.slug] = artifactRowOf(el.fields)
  }
  const inputs: Record<string, { value?: string; rev?: string }> = {}
  for (const el of model.elements.get('Run Input') ?? []) {
    if (!el.slug) continue
    // A template seed writes placeholders; it is not an input the run recorded.
    if (isTemplatePlaceholder(el.fields['rev'])) continue
    inputs[el.slug] = {
      ...(str(el.fields['value']) !== undefined ? { value: str(el.fields['value'])! } : {}),
      ...(str(el.fields['rev']) !== undefined ? { rev: str(el.fields['rev'])! } : {}),
    }
  }
  const objects: Record<string, RunObjectRow> = {}
  for (const el of model.elements.get('Run Object') ?? []) {
    const address = str(el.fields['address'])
    if (!el.slug || address === undefined || isTemplatePlaceholder(address)) continue
    const state = str(el.fields['state'])
    const change = str(el.fields['change'])
    // The name as the procedure writes it: a slug is lowercase, an object name may not be.
    objects[el.name] = {
      address,
      ...(state !== undefined ? { state } : {}),
      ...(change !== undefined ? { change } : {}),
    }
  }
  const requests: Record<string, StepRequestRow> = {}
  for (const el of model.elements.get('Step Request') ?? []) {
    if (!el.slug) continue
    const row = requestRowOf(el.fields)
    if (row) requests[el.slug] = row
  }
  return {
    state: runStateOf(header.fields['status']),
    seq: num(header.fields['seq']) ?? 0,
    procedure: str(header.fields['procedure']) ?? '',
    defRev: str(header.fields['def_rev']) ?? null,
    params: json(header.fields['params']) ?? {},
    ...(str(header.fields['caller']) !== undefined
      ? { caller: str(header.fields['caller'])! }
      : {}),
    steps,
    artifacts,
    inputs,
    requests,
    ...(Object.keys(objects).length > 0 ? { objects } : {}),
    attempts: {},
  }
}
