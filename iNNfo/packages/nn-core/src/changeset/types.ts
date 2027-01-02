/**
 * Changeset data models, types, and interfaces.
 * Normative document model for changesets conforming to blueprint 'changes'.
 */

/** Every operation a changeset change may carry. */
export const CHANGE_OPS = [
  'update_field',
  'set_fields',
  'add_element',
  'remove_element',
  'rename_element',
  'rename_concept',
  'update_matrix_cell',
  'update_concept_text',
  'update_concept_field',
  'remove_matrix',
  'add_matrix',
  'comment',
  'add_model',
  'move_model',
  'move_source',
  'remove_model',
  'extract_instance',
  'freeze_slugs',
  'bump_version',
  'update_element_text',
  'produce_artifact',
  'repin_blueprint',
  'rename_field',
  'set_field_default',
  'review_gate',
  'close_model',
  'accept_warnings',
] as const

/** Provenance warning codes that `accept_warnings` may acknowledge. */
export const ACCEPTABLE_WARNING_CODES = [
  'EVIDENCE_UNKNOWN',
  'UNIT_WITHOUT_RECORD',
  'MODEL_WITHOUT_FILE',
  'EVIDENCE_SOURCE_CHANGED',
  'EDITED_WITHOUT_RECORD',
] as const

export type AcceptableWarningCode = (typeof ACCEPTABLE_WARNING_CODES)[number]

/** Execution fact stamped by `apply_change` when applying `accept_warnings`. */
export interface ProvenanceAcceptedFact {
  model: string
  codes: Record<string, number>
  reviewer: string
  accepted_at: string
  change_ids?: string[]
}

/** Version levels a `bump_version` change may request (carried in `to`). */
export const BUMP_LEVELS = ['patch', 'minor', 'major'] as const
export type BumpLevel = (typeof BUMP_LEVELS)[number]

export function isBumpLevel(val: unknown): val is BumpLevel {
  return typeof val === 'string' && (BUMP_LEVELS as readonly string[]).includes(val)
}

export type ChangeOp = (typeof CHANGE_OPS)[number]

export type ChangeStatus =
  | 'proposed'
  | 'applied'
  | 'partially_applied'
  | 'rejected'
  | 'conflict'
  | 'withdrawn'
  | 'superseded'

export interface ChangeItem {
  id: string
  op: ChangeOp
  /**
   * Canonical D5 target address: model@element&field or model@matrix&row&col or model@concept.
   * `freeze_slugs`, `bump_version` and `close_model` target a bare model id; `bump_version` carries its level in `to`.
   */
  target: string
  from?: string
  to?: string
  /**
   * Content hash of the target element when the change was written (the console's
   * element `hash`). A different current hash is a precondition failure. Optional:
   * absent means the change is not guarded by element content.
   */
  base_hash?: string
  concept?: string
  name?: string
  slug?: string
  fields?: Record<string, string>
  author?: string
  notes?: string
  /**
   * Evidence the change derives from — the ONLY provenance of the mutation — in the
   * shared citation grammar (`<path>@## <Heading>`, `<csv>@<row>`, `<json>@/<pointer>`,
   * a bare path, or the literal tokens `decision` / `unknown`), or a bracketed list of
   * those (the keywords only ever alone). Mandatory at apply intake; the serialized
   * string is sealed into `proposal_sha`.
   */
  evidence?: string
  /**
   * `add_matrix` only: the header elements the matrix is created with, `{columns, rows}`.
   * Sealed into `proposal_sha`; creates empty cells and records no cell units.
   */
  seed?: { columns?: string[]; rows?: string[] }
  /**
   * `add_model` only: the parent bluepriNNt of the model to create (name and immutable
   * URL) and its optional initial `knowledge_version`. Sealed into `proposal_sha`.
   */
  blueprint_name?: string
  blueprint_url?: string
  knowledge_version?: string
  /** `review_gate` only: the gate this verdict addresses (declared by the target's bluepriNNt). */
  gate?: string
  /** `review_gate` only: exactly `approved` or `needs-change`. */
  verdict?: string
  /** `review_gate` only: the sha256 hex the verdict reviewed (opaque to nn-core). */
  reviewed_hash?: string
  /** `review_gate` only: optional sha256 hex of the plan the verdict did not approve. */
  plan_hash?: string
  /** `produce_artifact` only: how this version of an object's file came to be. Sealed. */
  version_origin?: string
  /**
   * `produce_artifact` only: what the file was made from, as unit -> sha256 of the value
   * read. Not evidence: it names live units of open models, and nothing cites it. Sealed.
   */
  basis?: Record<string, string>
  /** `accept_warnings` only: provenance warning codes accepted for `target`. Sealed into `proposal_sha`. */
  codes?: string[]
  /** `accept_warnings` only: optional change ids scoping the acceptance. Sealed into `proposal_sha`. */
  change_ids?: string[]
  /** Execution fact (`accept_warnings` only): snapshot counts stamped at apply. Outside the seal. */
  provenance_accepted?: ProvenanceAcceptedFact
  /** Execution / Resolution annotations (excluded from proposal_sha) */
  status?: ChangeStatus
  resolution?: string
  resolved_slug?: string
  /**
   * Execution fact stamped at apply: the canonical unit address of the change.
   * Outside the seal; also an annotation line, rewritten on write-back.
   */
  resolved_target?: string
  /** Execution fact: one sha256 per evidence entry, in evidence order. Outside the seal. */
  evidence_sha256?: string[]
  /** Execution fact (`produce_artifact` only): lowercase hex sha256 of the produced artifact file. Outside the seal. */
  artifact_sha256?: string
  /**
   * Execution fact (`extract_instance` only): the element slugs that moved into
   * the new instance model — the instance root first, then every descendant the
   * cut carried. The fold re-keys exactly this slug set (design A11), so it is
   * written by apply and excluded from `proposal_sha`.
   */
  extracted_slugs?: string[]
  /**
   * A same-model slug move (#1515): `"<model>@<old-slug>@<new-slug>"`. The fold re-keys that
   * element (and its descendants) from this change on, so a sealed changeset that spelled the
   * old slug resolves to the live element again. A repair writes it; no op produces it.
   * Excluded from `proposal_sha`, like every execution fact.
   */
  slug_rekeys?: string[]
  /** Execution fact: the conditions and notices a person passed, with the reason in `notes`. */
  unmet?: string[]
  /** Per-change execution fact: when the change was applied, UTC (excluded from proposal_sha). */
  applied_at?: string
  /** Per-change execution fact: the batch identity, the changeset stem (excluded from proposal_sha). */
  batch?: string
  /** Every `key::` seen on this change, in order — including undeclared ones. Not serialized. */
  rawKeys?: string[]
}

export interface ModelVersionTransition {
  /** Absent for a model created by `add_model` in the same apply. */
  base_version?: string
  result_version: string
}

export interface ChangesetParentSpec {
  name: 'changes'
  url: string
}

export interface ChangesetFrontmatter {
  spec_version: string
  /** A changeset is a valid iNNfo Level-3 document. */
  level: 3
  parent_spec: ChangesetParentSpec
  blueprint_version: string
  status: ChangeStatus
  /**
   * Deterministic SHA-256 seal computed over canonical proposed changes.
   * Absent only on an unsealed proposal; the apply engine seals it at intake.
   */
  proposal_sha?: string
  applied_at?: string
  /**
   * Batch-wide execution fact: the batch identity (the changeset stem), inherited by
   * every change that does not carry its own. Excluded from `proposal_sha`.
   */
  batch?: string
  /**
   * Batch-wide execution fact: cited workspace-relative path -> lowercase hex sha256
   * of the file when the batch was applied. Excluded from `proposal_sha`.
   */
  evidence_sha256?: Record<string, string>
  /**
   * Why the changeset was `rejected`, `withdrawn`, or `superseded`.
   * Execution annotation, excluded from `proposal_sha`.
   */
  resolution?: string
  /** Workspace-relative path of the replacement changeset when `status === 'superseded'`. */
  superseded_by?: string
  /** Map of affected model slugs to base and result versions */
  models?: Record<string, ModelVersionTransition>
  title?: string
  author?: string
  /**
   * Atomicity of the proposal: defaults to `true` (any conflicted change conflicts every
   * change of the changeset and nothing is written, design D8). Set `atomic: false`
   * explicitly to allow partial apply. Sealed into `proposal_sha`.
   */
  atomic?: boolean
  /**
   * Run context (design D3, B1): `<run-id>@<step-slug>` when the changeset was written
   * inside a procedure step. Sealed into `proposal_sha`: it is part of what was proposed,
   * and it is a frontmatter fact rather than `evidence` because an open run is not citable.
   * A human gate verdict carries none and links to its step through the step's evidence.
   */
  run?: string
  workspace_id?: string
  /** Provenance of every change in the file: exactly `human`, `agent` or `engine`. */
  author_kind?: string
  /** A token naming the writer (for example `console`). */
  origin?: string
  /** Non-empty text naming a person (required when the file carries a `review_gate` change). */
  reviewer?: string
  [key: string]: unknown
}

export interface ChangesetDocument {
  frontmatter: ChangesetFrontmatter
  changes: ChangeItem[]
  rawContent?: string
}

/** How a version of an object's file came to be. */
export const VERSION_ORIGINS = ['template', 'authored', 'edited', 'received'] as const

export type VersionOrigin = (typeof VERSION_ORIGINS)[number]

/** Structural problems of the version facts a change carries. */
export function versionFactProblems(change: ChangeItem): string[] {
  const { version_origin: origin, basis, id } = change
  if (origin === undefined && basis === undefined) return []
  if (change.op !== 'produce_artifact')
    return [`change "${id}": version_origin and basis are valid only on produce_artifact`]
  const problems: string[] = []
  if (origin === undefined || !(VERSION_ORIGINS as readonly string[]).includes(origin))
    problems.push(
      `change "${id}": version_origin must be one of ${VERSION_ORIGINS.join(', ')}; got "${origin ?? ''}"`,
    )
  if (origin === 'received' && basis !== undefined)
    problems.push(`change "${id}": a received version has no basis`)
  for (const [unit, sha] of Object.entries(basis ?? {}))
    if (unit.trim() === '' || typeof sha !== 'string' || !/^[0-9a-f]{64}$/.test(sha))
      problems.push(
        `change "${id}": basis maps each unit to the sha256 of its value; "${unit}" does not`,
      )
  return problems
}

export function isChangeStatus(val: unknown): val is ChangeStatus {
  return (
    typeof val === 'string' &&
    [
      'proposed',
      'applied',
      'partially_applied',
      'rejected',
      'conflict',
      'withdrawn',
      'superseded',
    ].includes(val)
  )
}

export function isChangeOp(val: unknown): val is ChangeOp {
  return typeof val === 'string' && (CHANGE_OPS as readonly string[]).includes(val)
}

/**
 * Structural problems of one `add_model` change, as human-readable messages naming the
 * change id. An empty list means the change is well formed. `add_model` creates a model:
 * it requires `target`, `blueprint_name` and `blueprint_url`, and it carries no
 * precondition (`from`, `to`, `base_hash`) and no element payload.
 *
 * `target` is a plain model id, UNLESS the change names the distributed concept it
 * instantiates (`concept`, design A9): then it is the instance's hierarchical id
 * (`<container-id>/<slug>`) and its folder and file are derived from the concept's
 * declared placement by the apply engine, never from the id's spelling.
 */
export function addModelProblems(change: ChangeItem): string[] {
  if (change.op !== 'add_model') return []
  const problems: string[] = []
  const id = change.id
  for (const key of ['from', 'to', 'base_hash'] as const) {
    if (change[key] !== undefined) {
      problems.push(`change "${id}": add_model must not carry "${key}"`)
    }
  }
  if (change.fields !== undefined || change.slug !== undefined) {
    problems.push(`change "${id}": add_model must not carry element payload (slug, fields)`)
  }
  if (!change.blueprint_name) problems.push(`change "${id}": add_model requires "blueprint_name"`)
  if (!change.blueprint_url) problems.push(`change "${id}": add_model requires "blueprint_url"`)
  const target = change.target
  const hierarchical = typeof change.concept === 'string' && change.concept.trim() !== ''
  if (
    !target ||
    target.includes('@') ||
    target.includes('&') ||
    target.includes('..') ||
    /^[a-zA-Z]:/.test(target) ||
    (hierarchical ? target.includes('\\') : /[\\/]/.test(target))
  ) {
    problems.push(
      hierarchical
        ? `change "${id}": add_model target must be a hierarchical model id (no "@", "&", "..", backslashes, or absolute path)`
        : `change "${id}": add_model target must be a plain model id (no "@", "&", "..", path separators, or absolute path)`,
    )
  }
  return problems
}

/**
 * Structural problems of one `move_model` change, as human-readable messages naming
 * the change id. `move_model` renames or relocates an instance model: it carries the
 * old model id in `target` and the new one in `to`, and nothing else.
 */
export function moveModelProblems(change: ChangeItem): string[] {
  if (change.op !== 'move_model') return []
  const problems: string[] = []
  const id = change.id
  const bareModelId = (value: string): boolean =>
    value.length > 0 &&
    !value.includes('@') &&
    !value.includes('&') &&
    !value.includes('\\') &&
    !value.includes('..') &&
    !/^[a-zA-Z]:/.test(value) &&
    value !== '.'
  // `/` is legal: an instance id is hierarchical.
  const target = String(change.target ?? '').trim()
  if (!target || !bareModelId(target) || target.startsWith('/')) {
    problems.push(`change "${id}": move_model target must be the old instance model id`)
  }
  const to = String(change.to ?? '').trim()
  if (!to) problems.push(`change "${id}": move_model requires "to" (the new instance model id)`)
  else if (!bareModelId(to) || to.startsWith('/')) {
    problems.push(`change "${id}": move_model "to" must be the new instance model id`)
  }
  return problems
}

/**
 * Structural problems of one `move_source` change, as human-readable messages
 * naming the change id. `move_source` records a source move: `target` is the
 * previous workspace path, `to` the new one, and nothing else.
 */
export function moveSourceProblems(change: ChangeItem): string[] {
  if (change.op !== 'move_source') return []
  const problems: string[] = []
  const id = change.id

  const unsafe = (value: string): string | undefined => {
    if (value === '') return 'is empty'
    if (value.startsWith('/')) return 'starts at the domain root'
    if (/^[a-zA-Z]:/.test(value)) return 'is absolute'
    if (value.includes('\\')) return 'uses a backslash (write the path with "/")'
    if (value.includes('..')) return 'escapes the domain'
    if (value.includes('@') || value.includes('&'))
      return 'addresses an element or a field, not a file'
    return undefined
  }

  const target = String(change.target ?? '').trim()
  const targetProblem = unsafe(target)
  if (targetProblem !== undefined) {
    problems.push(`change "${id}": move_source target (the previous path) ${targetProblem}`)
  }
  const to = String(change.to ?? '').trim()
  if (!to) {
    problems.push(`change "${id}": move_source requires "to" (the new path)`)
  } else {
    const toProblem = unsafe(to)
    if (toProblem !== undefined) {
      problems.push(`change "${id}": move_source "to" ${toProblem}`)
    } else if (to === target) {
      problems.push(`change "${id}": move_source "to" is the same path as target`)
    }
  }
  if (change.from !== undefined) {
    problems.push(
      `change "${id}": move_source must not carry "from"; the previous path is target and the new one is "to"`,
    )
  }
  for (const key of [
    'base_hash',
    'concept',
    'name',
    'knowledge_version',
    'blueprint_name',
    'blueprint_url',
    'slug',
    'fields',
    'seed',
  ] as const) {
    if (change[key] !== undefined) {
      problems.push(`change "${id}": move_source must not carry "${key}"`)
    }
  }
  return problems
}

/**
 * Structural problems of one `remove_model` change, as human-readable messages
 * naming the change id. `remove_model` removes an instance model: `target` is the
 * model id and the change carries nothing else beyond `evidence`, `notes` and
 * `author`. A destination (`to`) would make it a move, and an element payload
 * would make it an element change; both are refused here rather than guessed at.
 */
export function removeModelProblems(change: ChangeItem): string[] {
  if (change.op !== 'remove_model') return []
  const problems: string[] = []
  const id = change.id
  for (const key of ['to', 'from', 'base_hash', 'concept', 'name', 'knowledge_version'] as const) {
    if (change[key] !== undefined) {
      problems.push(`change "${id}": remove_model must not carry "${key}"`)
    }
  }
  if (change.fields !== undefined || change.slug !== undefined) {
    problems.push(`change "${id}": remove_model must not carry element payload (slug, fields)`)
  }
  if (change.seed !== undefined) {
    problems.push(`change "${id}": seed is valid only on add_matrix`)
  }
  const target = String(change.target ?? '').trim()
  // `/` is legal: an instance id is hierarchical. An `@` makes it an element
  // address, which names a unit, not the model this change removes.
  const bareModelId =
    target.length > 0 &&
    !target.includes('@') &&
    !target.includes('&') &&
    !target.includes('\\') &&
    !target.includes('..') &&
    !/^[a-zA-Z]:/.test(target) &&
    !target.startsWith('/')
  if (!bareModelId) {
    problems.push(`change "${id}": remove_model target must be the instance model id`)
  }
  return problems
}

/**
 * Structural problems of one `extract_instance` change (design A11), as
 * human-readable messages naming the change id. `extract_instance` migrates a
 * compact element into its own distributed model: `target` is the source address
 * (`<compact-id>@<slug>`), `to` is the instance id it becomes, and the change
 * carries the destination bluepriNNt (`blueprint_name` / `blueprint_url`) and
 * nothing else — the element payload already lives in the source.
 */
export function extractInstanceProblems(change: ChangeItem): string[] {
  if (change.op !== 'extract_instance') return []
  const problems: string[] = []
  const id = change.id
  for (const key of ['from', 'base_hash'] as const) {
    if (change[key] !== undefined) {
      problems.push(`change "${id}": extract_instance must not carry "${key}"`)
    }
  }
  if (change.fields !== undefined || change.slug !== undefined) {
    problems.push(`change "${id}": extract_instance must not carry element payload (slug, fields)`)
  }
  if (!change.blueprint_name)
    problems.push(`change "${id}": extract_instance requires "blueprint_name"`)
  if (!change.blueprint_url)
    problems.push(`change "${id}": extract_instance requires "blueprint_url"`)
  const target = String(change.target ?? '').trim()
  const at = target.indexOf('@')
  const modelPart = at === -1 ? target : target.slice(0, at)
  const elementPart = at === -1 ? '' : target.slice(at + 1)
  const unsafe = (value: string): boolean =>
    value.includes('&') ||
    value.includes('\\') ||
    value.includes('..') ||
    /^[a-zA-Z]:/.test(value) ||
    value.startsWith('/')
  if (!modelPart || !elementPart || unsafe(modelPart) || unsafe(elementPart)) {
    problems.push(
      `change "${id}": extract_instance target must be the source element address (<compact-id>@<slug>)`,
    )
  }
  const to = String(change.to ?? '').trim()
  if (!to)
    problems.push(`change "${id}": extract_instance requires "to" (the new instance model id)`)
  // A distributed concept with no `container::` has a one-segment id, so the
  // shape is decided by the concept, not here: only reject a malformed id.
  else if (unsafe(to) || to.startsWith('/') || to.endsWith('/') || to.includes('//')) {
    problems.push(`change "${id}": extract_instance "to" must be a valid instance model id`)
  }
  return problems
}

/**
 * Structural problems of a lineage operation (`repin_blueprint`, `rename_field`,
 * `set_field_default`), as human-readable messages naming the change id. An empty
 * list means the change is well formed. All three target a bare model id and
 * carry no element payload.
 */
export function lineageChangeProblems(change: ChangeItem): string[] {
  const op = change.op
  if (op !== 'repin_blueprint' && op !== 'rename_field' && op !== 'set_field_default') return []
  const problems: string[] = []
  const id = change.id

  if (change.target.includes('@')) {
    problems.push(`change "${id}": ${op} targets a bare model id, not an element address`)
  }
  if (change.fields !== undefined || change.slug !== undefined) {
    problems.push(`change "${id}": ${op} must not carry element payload (slug, fields)`)
  }

  if (op === 'repin_blueprint') {
    if (!change.to)
      problems.push(`change "${id}": repin_blueprint requires "to" (the target parent_spec.name)`)
    if (!change.blueprint_url) {
      problems.push(`change "${id}": repin_blueprint requires "blueprint_url"`)
    }
  }

  if (op === 'rename_field') {
    if (!change.from)
      problems.push(`change "${id}": rename_field requires "from" (the current field name)`)
    if (!change.to) problems.push(`change "${id}": rename_field requires "to" (the new field name)`)
    if (change.from && change.to && change.from.toLowerCase() === change.to.toLowerCase()) {
      problems.push(`change "${id}": rename_field "from" and "to" are the same field`)
    }
  }

  if (op === 'set_field_default') {
    if (!change.name)
      problems.push(`change "${id}": set_field_default requires "name" (the field name)`)
    if (change.to === undefined) {
      problems.push(`change "${id}": set_field_default requires "to" (the default value)`)
    }
  }

  return problems
}

/** One field a `set_fields` change sets: its serialized value and optional precondition. */
export interface SetFieldsEntry {
  field: string
  to: string
  /** Expected current value; absent means no precondition on this field. */
  from?: string
}

/** A problem of a `set_fields` change, with the code the proposal is refused with. */
export interface SetFieldsProblem {
  code: 'INVALID_OPERATION' | 'USE_UPDATE_ELEMENT_TEXT'
  message: string
}

/**
 * The top-level keys of a JSON object text, in order and WITH repetitions
 * (`JSON.parse` keeps only the last of a repeated key). `text` must already be
 * valid JSON.
 */
function jsonObjectKeys(text: string): string[] {
  const keys: string[] = []
  let depth = 0
  let expectKey = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      let j = i + 1
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1
      if (depth === 1 && expectKey) {
        keys.push(JSON.parse(text.slice(i, j + 1)) as string)
        expectKey = false
      }
      i = j
      continue
    }
    if (ch === '{' || ch === '[') {
      depth++
      if (ch === '{' && depth === 1) expectKey = true
    } else if (ch === '}' || ch === ']') {
      depth--
    } else if (ch === ',' && depth === 1) {
      expectKey = true
    }
  }
  return keys
}

type ParsedFieldMap = { ok: true; values: Map<string, string> } | { ok: false; reason: string }

/**
 * Parses a `set_fields` `to` / `from` payload: a non-empty JSON object whose keys are
 * field names (unique, no `&`/`@`) and whose values are serialized field values
 * (a string, or a number or boolean written as its text).
 */
function parseFieldMap(
  raw: string | undefined,
  key: 'to' | 'from',
  op: 'set_fields' | 'add_element' = 'set_fields',
): ParsedFieldMap {
  if (raw === undefined) return { ok: false, reason: `${op} requires "${key}"` }
  const text = String(raw).trim()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, reason: `${op} "${key}" must be a JSON object of field -> value` }
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, reason: `${op} "${key}" must be a JSON object of field -> value` }
  }
  const keys = jsonObjectKeys(text)
  if (keys.length === 0) {
    // An add_element of a container concept (a Preset that only holds nested Layers) has
    // no field of its own: `to: {}` is the same as no initial fields (UP-04).
    if (op === 'add_element') return { ok: true, values: new Map() }
    return { ok: false, reason: `${op} "${key}" must set at least one field` }
  }
  const seen = new Set<string>()
  const values = new Map<string, string>()
  for (const field of keys) {
    if (seen.has(field)) return { ok: false, reason: `${op} "${key}" repeats the field "${field}"` }
    seen.add(field)
    if (field.trim() === '' || field !== field.trim() || /[&@]/.test(field)) {
      return { ok: false, reason: `${op} "${key}" has an invalid field name "${field}"` }
    }
    const value = (parsed as Record<string, unknown>)[field]
    if (typeof value === 'string') values.set(field, value)
    else if (typeof value === 'number' || typeof value === 'boolean')
      values.set(field, String(value))
    else
      return { ok: false, reason: `${op} "${key}".${field} must be a serialized value (a string)` }
  }
  return { ok: true, values }
}

/**
 * Structural problems of one `set_fields` change. `set_fields` sets several fields of
 * one element (`target` `model@element`, no `&field`) from one evidence: `to` is a JSON
 * object field -> serialized value, and the optional `from` holds the expected current
 * value of a subset of the keys of `to`. A malformed payload is `INVALID_OPERATION`; the
 * key `description` is `USE_UPDATE_ELEMENT_TEXT` (the prose body is not a field).
 */
export function setFieldsProblems(
  change: Pick<ChangeItem, 'op' | 'target' | 'to' | 'from'>,
): SetFieldsProblem[] {
  if (change.op !== 'set_fields') return []
  const problems: SetFieldsProblem[] = []
  const target = String(change.target ?? '')
  const at = target.indexOf('@')
  if (at <= 0 || target.slice(at + 1).trim() === '' || target.includes('&')) {
    problems.push({
      code: 'INVALID_OPERATION',
      message: 'set_fields target must be model@element (no &field)',
    })
  }
  const to = parseFieldMap(change.to, 'to')
  if (!to.ok) {
    problems.push({ code: 'INVALID_OPERATION', message: to.reason })
    return problems
  }
  if (change.from !== undefined) {
    const from = parseFieldMap(change.from, 'from')
    if (!from.ok) problems.push({ code: 'INVALID_OPERATION', message: from.reason })
    else {
      for (const field of from.values.keys()) {
        if (!to.values.has(field)) {
          problems.push({
            code: 'INVALID_OPERATION',
            message: `set_fields "from" names "${field}", which "to" does not set`,
          })
        }
      }
    }
  }
  for (const field of to.values.keys()) {
    if (field.toLowerCase() === 'description') {
      problems.push({
        code: 'USE_UPDATE_ELEMENT_TEXT',
        message:
          'the element prose is not a field; use update_element_text on the bare element target',
      })
    }
  }
  return problems
}

/**
 * The fields a `set_fields` change sets, in the order `to` writes them, each with its
 * precondition from `from`. Empty for a malformed change (see `setFieldsProblems`).
 */
export function setFieldsEntries(change: Pick<ChangeItem, 'op' | 'to' | 'from'>): SetFieldsEntry[] {
  if (change.op !== 'set_fields') return []
  const to = parseFieldMap(change.to, 'to')
  if (!to.ok) return []
  const from = change.from !== undefined ? parseFieldMap(change.from, 'from') : undefined
  if (from && !from.ok) return []
  return [...to.values].map(([field, value]) => {
    const expected = from?.ok ? from.values.get(field) : undefined
    return expected === undefined ? { field, to: value } : { field, to: value, from: expected }
  })
}

/**
 * Structural problems of the initial field values an `add_element` carries. `to` is
 * optional on `add_element`; when present it has exactly the `set_fields` shape (a
 * non-empty one-line JSON object field -> serialized value), and the key
 * `description` is `USE_UPDATE_ELEMENT_TEXT`. An `add_element` without `to` has none.
 */
export function addElementFieldsProblems(
  change: Pick<ChangeItem, 'op' | 'to'>,
): SetFieldsProblem[] {
  if (change.op !== 'add_element' || change.to === undefined) return []
  const to = parseFieldMap(change.to, 'to', 'add_element')
  if (!to.ok) return [{ code: 'INVALID_OPERATION', message: to.reason }]
  return [...to.values.keys()]
    .filter((field) => field.toLowerCase() === 'description')
    .map(() => ({
      code: 'USE_UPDATE_ELEMENT_TEXT' as const,
      message:
        'the element prose is not a field; use update_element_text on the bare element target',
    }))
}

/**
 * The initial fields an `add_element` sets, in the order `to` writes them. Empty
 * when it carries no `to` or a malformed one (see `addElementFieldsProblems`).
 */
export function addElementFieldsEntries(change: Pick<ChangeItem, 'op' | 'to'>): SetFieldsEntry[] {
  if (change.op !== 'add_element' || change.to === undefined) return []
  const to = parseFieldMap(change.to, 'to', 'add_element')
  return to.ok ? [...to.values].map(([field, value]) => ({ field, to: value })) : []
}

/** The closed verdict values of a `review_gate` change (changeset-review-gate). */
export const GATE_VERDICTS = ['approved', 'needs-change'] as const

/** A hex sha256: 64 lowercase hex characters, opaque to nn-core. */
const HEX64 = /^[0-9a-f]{64}$/

/**
 * Structural problems of one `review_gate` change, as human-readable messages naming
 * the change id. An empty list means the change is well formed.
 *
 * A `review_gate` change carries `gate`, `verdict` and `reviewed_hash`, MAY carry
 * `plan_hash` and `notes`, and MUST NOT carry a mutation payload or an evidence
 * citation (its provenance is the human reviewer, see `author_kind`) — any other key
 * is undeclared. `target` is a canonical unit address (a bare model id or
 * `model@element`).
 */
export function reviewGateProblems(change: ChangeItem): string[] {
  if (change.op !== 'review_gate') return []
  const problems: string[] = []
  const id = change.id

  if (!change.gate || String(change.gate).trim() === '') {
    problems.push(`change "${id}": review_gate requires "gate"`)
  }
  if (!change.verdict || !(GATE_VERDICTS as readonly string[]).includes(change.verdict)) {
    problems.push(
      `change "${id}": review_gate "verdict" must be one of ${GATE_VERDICTS.join(', ')}`,
    )
  }
  if (typeof change.reviewed_hash !== 'string' || !HEX64.test(change.reviewed_hash)) {
    problems.push(
      `change "${id}": review_gate requires "reviewed_hash" as a 64-char lowercase hex sha256`,
    )
  }
  if (
    change.plan_hash !== undefined &&
    (typeof change.plan_hash !== 'string' || !HEX64.test(change.plan_hash))
  ) {
    problems.push(`change "${id}": review_gate "plan_hash" must be a 64-char lowercase hex sha256`)
  }
  const allowed = new Set(['gate', 'verdict', 'reviewed_hash', 'plan_hash', 'notes'])
  for (const key of change.rawKeys || []) {
    if (!allowed.has(key)) {
      problems.push(`change "${id}": review_gate declares undeclared key "${key}"`)
    }
  }
  for (const key of [
    'from',
    'to',
    'base_hash',
    'fields',
    'slug',
    'concept',
    'name',
    'evidence',
  ] as const) {
    if (change[key] !== undefined) {
      problems.push(`change "${id}": review_gate must not carry "${key}"`)
    }
  }
  return problems
}

const ACCEPTABLE_WARNING_SET: ReadonlySet<string> = new Set(ACCEPTABLE_WARNING_CODES)

/**
 * Structural problems of one `accept_warnings` change, as human-readable messages
 * naming the change id. An empty list means the change is well formed.
 */
export function acceptWarningsProblems(change: ChangeItem): string[] {
  if (change.op !== 'accept_warnings') return []
  const problems: string[] = []
  const id = change.id

  if (
    !change.target ||
    change.target.includes('@') ||
    change.target.includes('&') ||
    change.target.includes('\\') ||
    /\.[a-z0-9]+$/i.test(change.target)
  ) {
    problems.push(`change "${id}": accept_warnings target must be a bare model id`)
  }
  const codes = change.codes ?? []
  if (!Array.isArray(change.codes) || codes.length === 0) {
    problems.push(`change "${id}": accept_warnings requires a non-empty "codes" list`)
  } else {
    const seen = new Set<string>()
    for (const raw of codes) {
      const code = String(raw ?? '').trim()
      if (!ACCEPTABLE_WARNING_SET.has(code)) {
        problems.push(
          `change "${id}": accept_warnings code "${code}" is not an acceptable provenance warning (${ACCEPTABLE_WARNING_CODES.join(', ')})`,
        )
      } else if (seen.has(code)) {
        problems.push(`change "${id}": accept_warnings repeats code "${code}"`)
      }
      seen.add(code)
    }
  }
  if (change.change_ids !== undefined) {
    if (
      !Array.isArray(change.change_ids) ||
      change.change_ids.length === 0 ||
      change.change_ids.some((c) => typeof c !== 'string' || c.trim() === '')
    ) {
      problems.push(
        `change "${id}": accept_warnings "change_ids" must be a non-empty list of change ids`,
      )
    } else if (codes.includes('UNIT_WITHOUT_RECORD')) {
      problems.push(
        `change "${id}": accept_warnings cannot scope UNIT_WITHOUT_RECORD by "change_ids" (unit warnings carry no change id)`,
      )
    }
  }
  if (!change.notes || String(change.notes).trim() === '') {
    problems.push(`change "${id}": accept_warnings requires "notes" explaining the acceptance`)
  }
  for (const key of [
    'from',
    'to',
    'base_hash',
    'fields',
    'slug',
    'concept',
    'name',
    'seed',
    'blueprint_name',
    'blueprint_url',
    'knowledge_version',
    'gate',
    'verdict',
    'reviewed_hash',
    'plan_hash',
  ] as const) {
    if (change[key] !== undefined) {
      problems.push(`change "${id}": accept_warnings must not carry "${key}"`)
    }
  }
  return problems
}

export interface LockPayload {
  pid: number
  timestamp: number
  changeset: string
  /** Written on acquire; release unlinks only when the file still carries it. */
  nonce?: string
}

export interface LockHandle {
  lockPath: string
  payload: LockPayload
  release: () => Promise<void>
}
