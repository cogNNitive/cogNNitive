/**
 * Drift: the fold must reproduce the file (change-provenance).
 *
 * `checkProvenance` compares every live unit of the log with every unit the model
 * file carries. A mismatch, or an expected value missing from the file, is
 * `EDITED_WITHOUT_RECORD`; a file unit with no live entry is `UNIT_WITHOUT_RECORD`.
 * Evidence diagnostics (`EVIDENCE_UNKNOWN`, `EVIDENCE_SOURCE_CHANGED`) come from
 * the applied changes themselves. Warnings in fold mode, errors in strict mode.
 *
 * Browser-safe: pure over parsed input. The caller supplies the model entries and,
 * optionally, a sha resolver for the evidence anchors.
 */
import type { AcceptedWarningEntry, ChangeLog, LoggedChange } from './index.js'
import type { ModelId } from '../address/index.js'
import { canonicalUnitModelId } from '../changeset/resolved-target.js'
import { isModelClosed } from '../schema/writePolicy.js'
import { canonicalValue, splitUnitKey } from './fold.js'
import type { ParsedKnowledge, ElementNode } from '../types/index.js'
import { slugifyHeading } from '../sourceRef.js'
import { conceptTextPlaceholder } from '../scaffold/placeholder.js'
import { splitEvidence } from '../changeset/evidence.js'
import {
  CONSOLE_PROVENANCE_INVALID_SECRET,
  CONSOLE_PROVENANCE_TAMPERED,
  CONSOLE_PROVENANCE_UNSEALED,
} from '../console/provenance.js'

export interface ProvenanceModel {
  /** Canonical model id (no version token), as `resolved_target` carries it. */
  modelId: string
  model: ParsedKnowledge
  /** Workspace-relative path, used in messages only. */
  path?: string
  /** True when the model is archived (e.g. terminal lifecycle or manifest `status:: archived`). */
  archived?: boolean
}

export interface ProvenanceOptions {
  /** Errors instead of warnings (the strict contract; the replay engine lands in S2b). */
  strict?: boolean
  /** Current sha256 of a cited file, for `EVIDENCE_SOURCE_CHANGED`. */
  sha256?: (path: string) => string | undefined
  /**
   * Include archived and closed models in `diagnostics` instead of collapsing
   * them into `archived`. Defaults to `false` in fold mode and `true` in strict mode.
   */
  includeArchived?: boolean
}

export interface ProvenanceDiagnostic {
  code:
    | 'EDITED_WITHOUT_RECORD'
    | 'UNIT_WITHOUT_RECORD'
    | 'MODEL_WITHOUT_RECORD'
    | 'MODEL_WITHOUT_FILE'
    | 'EVIDENCE_UNKNOWN'
    | 'EVIDENCE_SOURCE_CHANGED'
    | typeof CONSOLE_PROVENANCE_UNSEALED
    | typeof CONSOLE_PROVENANCE_INVALID_SECRET
    | typeof CONSOLE_PROVENANCE_TAMPERED
  severity: 'warning' | 'error'
  message: string
  /** Unit address the diagnostic is filed against, when it has one. */
  unit?: string
  expected?: string
  actual?: string
  changeId?: string
  author?: string
  citation?: string
}

export interface ProvenanceArchivedSummary {
  models: number
  diagnostics: number
  codes: Record<string, number>
  detail: string
}

export interface ProvenanceReport {
  ok: boolean
  mode: 'fold' | 'strict'
  /** Present when any changeset in `changes/` claims console/human provenance. */
  consoleProvenance?: 'verified' | 'unverified'
  diagnostics: ProvenanceDiagnostic[]
  /** Diagnostics covered by an applied `accept_warnings` snapshot whose count has not grown. */
  acknowledged: ProvenanceDiagnostic[]
  /** Summary of unaccepted provenance diagnostics suppressed for archived or closed models. */
  archived?: ProvenanceArchivedSummary
}

/** Canonical form of a value the parser already typed. */
function canonicalFromValue(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (Array.isArray(value)) return `[${value.map((v) => String(v)).join(', ')}]`
  if (typeof value === 'string') return canonicalValue(value)
  return String(value)
}

/**
 * A concept unit key in its canonical form: the concept segment is the concept
 * slug (`model@concept:goal`). Earlier changesets recorded the display name
 * (`model@concept:Goal`); both sides compare in the slug form so no recorded
 * history is rewritten (distributed-storage S6c).
 */
function normalizeConceptKey(key: string): string {
  const { model, parts } = splitUnitKey(key)
  if (parts.length === 0 || !parts[0].startsWith('concept:')) return key
  const name = parts[0].slice('concept:'.length)
  const slug = slugifyHeading(name)
  if (slug === name) return key
  const rest = parts.length > 1 ? `&${parts.slice(1).join('&')}` : ''
  return `${model}@concept:${slug}${rest}`
}

function isKeyword(item: string): boolean {
  const lower = item.toLowerCase()
  return lower === 'decision' || lower === 'unknown'
}

/** Every unit the model file currently carries, in canonical value form. */
function fileUnits(modelId: string, model: ParsedKnowledge): Map<string, string> {
  const units = new Map<string, string>()
  const nameToSlug = new Map<string, string>()
  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (el.slug) nameToSlug.set(el.name.toLowerCase(), el.slug)
    }
  }

  for (const [concept, elements] of model.elements.entries()) {
    for (const el of elements as ElementNode[]) {
      if (!el.slug) continue
      const elementKey = `${modelId}@${el.slug}`
      for (const [field, value] of Object.entries(el.fields ?? {})) {
        const canonical = canonicalFromValue(value)
        if (canonical !== '') units.set(`${elementKey}&${field}`, canonical)
      }
      const body = canonicalFromValue(el.description)
      if (body !== '') units.set(`${elementKey}&#body`, body)
    }
  }

  // Every concept section's prose, including a text concept that holds no elements
  // (it never appears in `model.elements`). The placeholder the scaffold writes into an
  // untouched text concept is no text: nobody set it, so it is not a unit.
  for (const [concept, text] of Object.entries(model.rawSections ?? {})) {
    const conceptText = canonicalFromValue(text)
    if (conceptText !== '' && conceptText !== conceptTextPlaceholder(concept))
      units.set(`${modelId}@concept:${slugifyHeading(concept)}`, conceptText)
  }

  for (const [concept, fields] of Object.entries(model.conceptFields ?? {})) {
    for (const [field, value] of Object.entries(fields)) {
      const canonical = canonicalFromValue(value)
      if (canonical !== '')
        units.set(`${modelId}@concept:${slugifyHeading(concept)}&${field}`, canonical)
    }
  }

  for (const matrix of model.matrices ?? []) {
    const matrixSlug = slugifyHeading(matrix.name)
    for (const cell of matrix.cells ?? []) {
      const canonical = canonicalFromValue(cell.value)
      if (canonical === '') continue
      const rowSlug = nameToSlug.get(cell.row.toLowerCase()) ?? slugifyHeading(cell.row)
      const colSlug = nameToSlug.get(cell.col.toLowerCase()) ?? slugifyHeading(cell.col)
      units.set(`${modelId}@${matrixSlug}&${rowSlug}&${colSlug}`, canonical)
    }
  }

  return units
}

function modelOfUnit(unit: string): string {
  return splitUnitKey(unit).model
}

/**
 * The model ids the log names: model id -> the first applied change that touches
 * it. A rekey moves units (and element origins) under a model id no change ever
 * targeted directly: an extracted instance and a moved model are both touched by
 * the change that carried the rekey (design A10, A11). A `remove_model` touches
 * its own id even when no element change ever named it. The keys are the raw model
 * part of the unit address, exactly as the log spells it.
 */
export function touchedModels(log: ChangeLog): Map<string, LoggedChange> {
  const touched = new Map<string, LoggedChange>()
  for (const change of log.all) {
    if (!change.applied) continue
    const model = modelOfUnit(change.resolvedTarget ?? change.target)
    if (model && !touched.has(model)) touched.set(model, change)
  }
  for (const rekey of log.rekeys) {
    if (touched.has(rekey.to)) continue
    if (rekey.change) touched.set(rekey.to, rekey.change)
  }
  for (const change of log.all) {
    if (!change.applied || change.op !== 'remove_model') continue
    const model = (change.resolvedTarget ?? change.target).trim()
    if (model && !touched.has(model)) touched.set(model, change)
  }
  return touched
}

export interface AttributedDiagnostic {
  diag: ProvenanceDiagnostic
  modelId: string
}

/**
 * Resolves the canonical current model id for a change (following any `move_model`
 * chain forward). Artifact and source-move ops do not address a model and return `''`.
 */
export function diagnosticModelIdForChange(change: LoggedChange, log: ChangeLog): string {
  if (change.op === 'produce_artifact' || change.op === 'move_source') return ''
  const unit = change.resolvedTarget ?? change.target
  const at = unit.indexOf('@')
  const raw = (at === -1 ? unit : unit.slice(0, at)).trim()
  if (!raw) return ''
  const canonical = canonicalUnitModelId(raw)
  return log.successorOf(canonical as ModelId) ?? canonical
}

function isInstanceModelArchived(entry: ProvenanceModel): boolean {
  if (!entry.modelId.includes('/')) return false
  const slug = entry.modelId.split('/').pop()?.toLowerCase() ?? ''
  for (const [, elements] of entry.model.elements.entries()) {
    for (const el of elements) {
      if (slug && el.slug?.toLowerCase() === slug) {
        return (
          String(el.fields?.status ?? '')
            .trim()
            .toLowerCase() === 'archived'
        )
      }
    }
  }
  return false
}

/**
 * True when a model is archived (`status:: archived` in frontmatter, root lifecycle,
 * or manifest) or closed (`close_model` / frontmatter `closed: true`).
 */
export function isModelArchivedOrClosed(
  modelId: string,
  entry: ProvenanceModel | undefined,
  log: ChangeLog,
): boolean {
  if (entry?.archived === true) return true
  if (entry) {
    const fm = entry.model.frontmatter as Record<string, unknown> | undefined
    if (isModelClosed(fm)) return true
    if (
      String(fm?.status ?? '')
        .trim()
        .toLowerCase() === 'archived'
    )
      return true
    if (isInstanceModelArchived(entry)) return true
  }
  const canonical = canonicalUnitModelId(modelId)
  if (log.closedModels.has(canonical)) return true
  for (const former of log.identities(canonical as ModelId)) {
    if (log.closedModels.has(canonicalUnitModelId(former))) return true
  }
  return false
}

interface AcceptanceScope {
  /** Undefined means model-wide; otherwise matches diagnostics with a `changeId` in this set. */
  changeIds?: Set<string>
  count: number
}

/**
 * Splits provenance diagnostics into `acknowledged` (accepted by `accept_warnings` and
 * count <= accepted snapshot) and `live` (everything else, including any acceptance whose
 * count has grown).
 */
export function partitionAcceptedDiagnostics(
  items: readonly AttributedDiagnostic[],
  acceptedWarnings: readonly AcceptedWarningEntry[],
): { acknowledged: AttributedDiagnostic[]; live: AttributedDiagnostic[] } {
  if (acceptedWarnings.length === 0 || items.length === 0) {
    return { acknowledged: [], live: [...items] }
  }

  // Build effective rules per (lowercase modelId, code) in canonical order:
  // a model-wide acceptance supersedes earlier rules for that (model, code),
  // and a scoped acceptance updates its own change_ids scope.
  const rulesByBucket = new Map<string, Map<string, AcceptanceScope>>()
  for (const entry of acceptedWarnings) {
    const bucketKey = `${canonicalUnitModelId(entry.model).toLowerCase()}\u0000${entry.code}`
    let scopes = rulesByBucket.get(bucketKey)
    if (!scopes) {
      scopes = new Map()
      rulesByBucket.set(bucketKey, scopes)
    }
    if (!entry.changeIds || entry.changeIds.length === 0) {
      scopes.clear()
      scopes.set('*', { count: entry.count })
    } else {
      const sortedIds = [...entry.changeIds]
        .map((c) => c.trim())
        .filter(Boolean)
        .sort()
      if (sortedIds.length > 0) {
        scopes.set(sortedIds.join('\u0001'), {
          changeIds: new Set(sortedIds),
          count: entry.count,
        })
      }
    }
  }

  // Group items by bucket so count checks evaluate the whole snapshot per (model, code).
  const itemsByBucket = new Map<string, AttributedDiagnostic[]>()
  for (const item of items) {
    const key = `${canonicalUnitModelId(item.modelId).toLowerCase()}\u0000${item.diag.code}`
    const list = itemsByBucket.get(key)
    if (list) list.push(item)
    else itemsByBucket.set(key, [item])
  }

  const acknowledgedSet = new Set<AttributedDiagnostic>()
  for (const [bucketKey, bucketItems] of itemsByBucket) {
    const scopes = rulesByBucket.get(bucketKey)
    if (!scopes || scopes.size === 0) continue

    const modelWide = scopes.get('*')
    if (modelWide) {
      if (bucketItems.length <= modelWide.count) {
        for (const item of bucketItems) acknowledgedSet.add(item)
      }
      continue
    }

    for (const scope of scopes.values()) {
      if (!scope.changeIds) continue
      const matching = bucketItems.filter(
        (item) => item.diag.changeId !== undefined && scope.changeIds!.has(item.diag.changeId),
      )
      if (matching.length > 0 && matching.length <= scope.count) {
        for (const item of matching) acknowledgedSet.add(item)
      }
    }
  }

  const acknowledged: AttributedDiagnostic[] = []
  const live: AttributedDiagnostic[] = []
  for (const item of items) {
    if (acknowledgedSet.has(item)) acknowledged.push(item)
    else live.push(item)
  }
  return { acknowledged, live }
}

/**
 * Summarizes unaccepted diagnostics belonging to archived/closed models when
 * `include_archived` is false.
 */
export function summarizeArchivedDiagnostics(
  items: readonly AttributedDiagnostic[],
): ProvenanceArchivedSummary | undefined {
  if (items.length === 0) return undefined
  const models = new Set<string>()
  const codes: Record<string, number> = {}
  for (const item of items) {
    if (item.modelId) models.add(canonicalUnitModelId(item.modelId))
    codes[item.diag.code] = (codes[item.diag.code] ?? 0) + 1
  }
  return {
    models: models.size,
    diagnostics: items.length,
    codes,
    detail: 'Pass include_archived: true to list them.',
  }
}

function evidenceDiagnostics(
  log: ChangeLog,
  options: ProvenanceOptions,
  severity: 'warning' | 'error',
): AttributedDiagnostic[] {
  const out: AttributedDiagnostic[] = []
  for (const change of log.all) {
    if (!change.applied) continue
    const items = change.evidenceItems ?? splitEvidence(change.evidence)
    const modelId = diagnosticModelIdForChange(change, log)

    // `unknown` (or no evidence at all) applies, but is a visible warning.
    if (items.length === 0 || items.some((item) => item.toLowerCase() === 'unknown')) {
      out.push({
        modelId,
        diag: {
          code: 'EVIDENCE_UNKNOWN',
          severity,
          message: `EVIDENCE_UNKNOWN: change "${change.id}" by ${change.author ?? 'unknown'} on ${change.target} has ${items.length === 0 ? 'no evidence' : 'unknown evidence'}`,
          unit: change.resolvedTarget ?? change.target,
          changeId: change.id,
          author: change.author,
          citation: items.join(', '),
        },
      })
    }

    if (!options.sha256 || !change.evidenceSha256) continue
    items.forEach((item, index) => {
      if (isKeyword(item)) return
      const stamped = change.evidenceSha256?.[index]
      if (!stamped) return
      const path = item.split('@')[0]
      const current = options.sha256!(path)
      if (current !== undefined && current !== stamped) {
        out.push({
          modelId,
          diag: {
            code: 'EVIDENCE_SOURCE_CHANGED',
            severity,
            message: `EVIDENCE_SOURCE_CHANGED: change "${change.id}" cites ${item}, but the source changed since it was applied`,
            unit: change.resolvedTarget ?? change.target,
            changeId: change.id,
            author: change.author,
            citation: item,
          },
        })
      }
    })
  }
  return out
}

/**
 * Computes the provenance report for the given models. Only models the log
 * touches are checked; a log with no applied change yields no drift diagnostics.
 */
export function checkProvenance(
  log: ChangeLog,
  models: readonly ProvenanceModel[],
  options: ProvenanceOptions = {},
): ProvenanceReport {
  const strict = options.strict === true
  const includeArchived = options.includeArchived ?? strict
  const mode: 'fold' | 'strict' = strict ? 'strict' : 'fold'
  const severity: 'warning' | 'error' = strict ? 'error' : 'warning'
  const attributed: AttributedDiagnostic[] = []
  const modelById = new Map<string, ProvenanceModel>()
  for (const entry of models) {
    modelById.set(canonicalUnitModelId(entry.modelId).toLowerCase(), entry)
  }

  /** Touched model id -> the first applied change that touched it. */
  const touched = touchedModels(log)

  attributed.push(...evidenceDiagnostics(log, options, severity))

  // An id the log touched is covered by a live entry when it is the entry's id or
  // one of the ids the entry carried before a recorded move (design A10). A
  // rename whose chain ends in a live model is therefore not drift; a model that
  // vanished without a recorded move is (A-5).
  const covered = new Set<string>()
  for (const entry of models) {
    covered.add(entry.modelId)
    for (const former of log.identities(entry.modelId as ModelId)) covered.add(former)
  }
  for (const [modelId, change] of touched) {
    if (covered.has(modelId)) continue
    // A recorded removal is a terminal state: the fold never saw a later change
    // re-create the id, so the missing file is explained by the removal rather
    // than by a loss. A missing file with no recorded removal stays an error.
    if (log.removalOf(modelId as ModelId)) continue
    const canonical = log.successorOf(modelId as ModelId) ?? canonicalUnitModelId(modelId)
    attributed.push({
      modelId: canonical,
      diag: {
        code: 'MODEL_WITHOUT_FILE',
        severity,
        message: `MODEL_WITHOUT_FILE: model "${modelId}" is touched by change "${change.id}" but has no file entry; restore the file or record the change`,
        unit: modelId,
        changeId: change.id,
      },
    })
  }

  for (const entry of models) {
    if (
      !touched.has(entry.modelId) &&
      !log.identities(entry.modelId as ModelId).some((former) => touched.has(former))
    )
      continue
    const units = fileUnits(entry.modelId, entry.model)
    const live = new Map(
      [...log.units(entry.modelId)].map((unit) => [normalizeConceptKey(unit.key), unit]),
    )
    const cleared = new Set([...log.cleared].map(normalizeConceptKey))

    for (const [key, actual] of units) {
      const unit = live.get(key)
      if (unit) {
        if (unit.value !== actual) {
          attributed.push({
            modelId: entry.modelId,
            diag: {
              code: 'EDITED_WITHOUT_RECORD',
              severity,
              message: `EDITED_WITHOUT_RECORD: ${key} is "${actual}" in the file but the last applied change sets "${unit.value}"; record the change or revert it`,
              unit: key,
              expected: unit.value,
              actual,
              changeId: unit.origin.id,
            },
          })
        }
      } else if (cleared.has(key)) {
        attributed.push({
          modelId: entry.modelId,
          diag: {
            code: 'EDITED_WITHOUT_RECORD',
            severity,
            message: `EDITED_WITHOUT_RECORD: ${key} was cleared by an applied change but is "${actual}" in the file`,
            unit: key,
            expected: '',
            actual,
          },
        })
      } else {
        attributed.push({
          modelId: entry.modelId,
          diag: {
            code: 'UNIT_WITHOUT_RECORD',
            severity,
            message: `UNIT_WITHOUT_RECORD: ${key} is "${actual}" in the file and no applied change set it`,
            unit: key,
            actual,
          },
        })
      }
    }

    for (const [key, unit] of live) {
      if (units.has(key)) continue
      attributed.push({
        modelId: entry.modelId,
        diag: {
          code: 'EDITED_WITHOUT_RECORD',
          severity,
          message: `EDITED_WITHOUT_RECORD: the last applied change sets ${key} to "${unit.value}" but the file has no such value`,
          unit: key,
          expected: unit.value,
          actual: '',
          changeId: unit.origin.id,
        },
      })
    }

    // Element existence: a frozen slug is required to address an element at all.
    const fileSlugs = new Set<string>()
    for (const [, elements] of entry.model.elements.entries()) {
      for (const el of elements) {
        if (!el.slug || el.slugExplicit !== true) {
          attributed.push({
            modelId: entry.modelId,
            diag: {
              code: 'UNIT_WITHOUT_RECORD',
              severity,
              message: `UNIT_WITHOUT_RECORD: element "${el.name}" of model "${entry.modelId}" has no frozen slug`,
              unit: el.slug ? `${entry.modelId}@${el.slug}` : undefined,
              actual: el.name,
            },
          })
        }
        if (el.slug) fileSlugs.add(el.slug)
      }
    }
    for (const [key, origin] of log.elements) {
      if (modelOfUnit(key) !== entry.modelId) continue
      const slug = key.slice(key.indexOf('@') + 1)
      if (origin.op === 'remove_element') {
        if (fileSlugs.has(slug)) {
          attributed.push({
            modelId: entry.modelId,
            diag: {
              code: 'EDITED_WITHOUT_RECORD',
              severity,
              message: `EDITED_WITHOUT_RECORD: element ${key} was removed by an applied change but is present in the file`,
              unit: key,
              expected: '',
              actual: slug,
              changeId: origin.id,
            },
          })
        }
        continue
      }
      if (!fileSlugs.has(slug)) {
        attributed.push({
          modelId: entry.modelId,
          diag: {
            code: 'EDITED_WITHOUT_RECORD',
            severity,
            message: `EDITED_WITHOUT_RECORD: element ${key} was created by an applied change but is missing from the file`,
            unit: key,
            expected: slug,
            actual: '',
            changeId: origin.id,
          },
        })
      }
    }
  }

  const { acknowledged, live } = partitionAcceptedDiagnostics(attributed, log.acceptedWarnings)

  const activeItems: AttributedDiagnostic[] = []
  const archivedItems: AttributedDiagnostic[] = []
  if (includeArchived) {
    activeItems.push(...live)
  } else {
    for (const item of live) {
      const entry = modelById.get(canonicalUnitModelId(item.modelId).toLowerCase())
      if (item.modelId && isModelArchivedOrClosed(item.modelId, entry, log)) {
        archivedItems.push(item)
      } else {
        activeItems.push(item)
      }
    }
  }

  const diagnostics = activeItems.map((item) => item.diag)
  const archived = summarizeArchivedDiagnostics(archivedItems)
  return {
    ok: !live.some((item) => item.diag.severity === 'error'),
    mode,
    diagnostics,
    acknowledged: acknowledged.map((item) => item.diag),
    ...(archived ? { archived } : {}),
  }
}
