/**
 * Changeset → console element history.
 *
 * The generated console shows a "Changeset Lineage & Revision History" section
 * per element (ui-kit.js), reading `element.history`. The console is static and
 * offline, so it is embedded in the payload, exactly like citations.
 *
 * History is derived from the change log (`changelog/`), never from a field of
 * the model: it is every recorded change per unit, whatever its status.
 */
import { join } from 'node:path'
import { readChangesDir } from '../changeset/changeset-index.js'
import { isNNName, isSidecarName, parseName } from '../naming/contract.js'
import type { ResolvedCitation } from './citations.js'
import {
  buildChangeLogFromChangesets,
  changesetLikeOf,
  resolveChangeFacts,
  type ChangesetLike,
} from '../changelog/load.js'
import type { ChangeLog, LoggedChange } from '../changelog/index.js'
import { unitOf } from '../changelog/index.js'

/** One hop of a unit's value timeline, in the shared order. */
export interface ValueHop {
  changeId: string
  batch?: string
  op: string
  author?: string
  /** The change's evidence — the sole provenance of this hop. */
  evidence?: string
  appliedAt?: string
  from?: string
  to?: string
}

/** The last change that touched a unit: its author, evidence and resulting value. */
export interface FieldOrigin {
  changeId: string
  batch?: string
  author?: string
  evidence?: string
  appliedAt?: string
  from?: string
  to?: string
}

/** One lineage entry as the console modal renders it (a change card). */
export interface ElementHistoryItem {
  id: string
  op: string
  /** The unit address the change touched. */
  target?: string
  /** The batch (changeset stem) of the change, resolved: its own, else the changeset's. */
  batch?: string
  author?: string
  reviewer?: string
  origin?: string
  run?: string
  timestamp?: string
  notes?: string
  status?: string
  /** The evidence the change derives from (its proposal-time `evidence`). */
  evidence?: string
  /** The evidence resolved to a citation entry (for the icon's dialog), when a resolver ran. */
  evidenceCitation?: ResolvedCitation
  /** Diff / payload for the change card. */
  from?: string
  to?: string
  concept?: string
  name?: string
  fields?: Record<string, string>
  resolution?: string
}

/** A field unit's value timeline and its origin, derived from applied changes. */
export interface UnitProvenance {
  history: ValueHop[]
  origin: FieldOrigin | null
}

function hopOf(change: LoggedChange): ValueHop {
  return {
    changeId: change.id,
    batch: change.batch,
    op: change.op,
    author: change.author,
    evidence: change.evidence,
    appliedAt: change.appliedAt,
    from: change.from,
    to: change.to,
  }
}

/** The full value timeline of a unit address (`model@element&field`), oldest first. */
export function deriveValueHistory(log: ChangeLog, unit: string): ValueHop[] {
  return log.history(unit).map(hopOf)
}

/** The origin of a unit address: the last applied change that set it, or null. */
export function deriveFieldOrigin(log: ChangeLog, unit: string): FieldOrigin | null {
  const change = log.origin(unit)
  if (!change) return null
  const { changeId, batch, author, evidence, appliedAt, from, to } = hopOf(change)
  return { changeId, batch, author, evidence, appliedAt, from, to }
}

interface ChangesetChangeRecord {
  id: string
  op: string
  target: string
  author?: string
  notes?: string
  status?: string
  evidence?: string
  applied_at?: string
  batch?: string
  resolved_target?: string
  evidence_sha256?: readonly string[]
  /** Card data for the Changes tab: the diff, the added fields and the reason. */
  from?: string
  to?: string
  concept?: string
  name?: string
  /** add_model only: the bluepriNNt of the document it creates. */
  blueprint_name?: string
  fields?: Record<string, string>
  resolution?: string
}

/** A parsed changeset reduced to what element history needs. */
export interface ChangesetRecord {
  path: string
  title?: string
  status?: string
  author?: string
  reviewer?: string
  origin?: string
  run?: string
  appliedAt?: string
  resolution?: string
  changes: ChangesetChangeRecord[]
}

/** Structural element shape this module needs (avoids importing payload-builder). */
interface HistoryBearingElement {
  id: string
  name: string
  slug?: string
  history?: ElementHistoryItem[]
  /** Total hops before the cap, present only when `history` was truncated. */
  historyTotal?: number
}

/** A `changes/` document: an `_NN.md` file (not a sidecar) whose stem ends in `_changes`. */
function isChangesetFile(name: string): boolean {
  if (!isNNName(name) || isSidecarName(name)) return false
  const parsed = parseName(name)
  return parsed.kind === 'nn' && parsed.stem.endsWith('_changes')
}

/** Splits a unit address `model@element&field` into its model and element parts. */
export function parseChangesetTarget(target: string): { modelPart: string; elementPart: string } {
  const at = String(target || '').indexOf('@')
  if (at === -1) return { modelPart: '', elementPart: '' }
  const rest = String(target).slice(at + 1)
  return {
    modelPart: String(target).slice(0, at).trim(),
    elementPart: rest.split('&')[0].trim(),
  }
}

function stripWrappingQuotes(value?: string): string | undefined {
  if (typeof value !== 'string') return value
  const t = value.trim()
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) return t.slice(1, -1)
  return value
}

/**
 * Reads every `changes/*_changes_NN.md` document under `rootDir` (sorted by file
 * name) and reduces it to a `ChangesetRecord`. Every status is kept: the review
 * UI lists them all (`changeLog().all`).
 */
export async function loadChangesetRecords(rootDir: string): Promise<ChangesetRecord[]> {
  // Through the persistent changeset index: only new or changed files are parsed.
  const read = readChangesDir(join(rootDir, 'changes'), isChangesetFile).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  )
  const records: ChangesetRecord[] = []
  for (const { name, doc } of read) {
    if (doc === null) continue
    const fm = doc.frontmatter as Record<string, unknown>
    // Execution facts are resolved here, once (own value, else the changeset's), so
    // the payload carries them per change and the browser never re-implements
    // the inheritance.
    const changeset = changesetLikeOf(`changes/${name}`, doc)
    records.push({
      path: `changes/${name}`,
      title: fm.title as string | undefined,
      status: fm.status as string | undefined,
      author: fm.author as string | undefined,
      reviewer: fm.reviewer as string | undefined,
      origin: fm.origin as string | undefined,
      run: fm.run as string | undefined,
      appliedAt: fm.applied_at as string | undefined,
      resolution: fm.resolution as string | undefined,
      changes: doc.changes.map((c) => {
        const facts = resolveChangeFacts(c, changeset)
        return {
          id: c.id,
          op: c.op,
          target: c.target,
          author: facts.author,
          notes: c.notes,
          status: facts.status,
          evidence: c.evidence,
          applied_at: facts.appliedAt,
          batch: facts.batch,
          resolved_target: facts.resolvedTarget,
          evidence_sha256: facts.evidenceSha256,
          from: c.from,
          to: c.to,
          concept: c.concept,
          name: c.name,
          ...(c.blueprint_name ? { blueprint_name: c.blueprint_name } : {}),
          fields: c.fields,
          resolution: c.resolution,
        }
      }),
    })
  }
  // Canonical order for applied records: `appliedAt` (when `apply_change` ran) before filename,
  // so verdicts/changes exported out of apply order never flip chronologically (U2-2).
  records.sort((a, b) => {
    const atA = a.appliedAt ?? ''
    const atB = b.appliedAt ?? ''
    if (atA !== atB) return atA < atB ? -1 : 1
    return a.path < b.path ? -1 : a.path > b.path ? 1 : 0
  })
  return records
}

function historyItem(
  change: LoggedChange,
  resolveEvidence?: (evidence: string) => ResolvedCitation,
): ElementHistoryItem {
  return {
    id: change.id,
    op: change.op,
    target: unitOf(change),
    ...(change.batch !== undefined ? { batch: change.batch } : {}),
    author: change.author,
    ...(change.reviewer !== undefined ? { reviewer: change.reviewer } : {}),
    ...(change.origin !== undefined ? { origin: change.origin } : {}),
    ...(change.run !== undefined ? { run: change.run } : {}),
    timestamp: change.appliedAt,
    notes: stripWrappingQuotes(change.notes),
    status: change.status,
    evidence: change.evidence,
    ...(change.evidence && resolveEvidence
      ? { evidenceCitation: resolveEvidence(change.evidence) }
      : {}),
    from: change.from,
    to: change.to,
    concept: change.concept,
    name: change.name,
    fields: change.fields ? { ...change.fields } : undefined,
    resolution: change.resolution,
  }
}

/**
 * How many hops of an element's change history the console payload carries.
 *
 * `history` repeats the change log on every element and measured about half of a real
 * payload (9.27 MB of ~18 MB). The modal shows the recent hops; the full lineage lives
 * in the `changes` model, and the payload says when it truncated (`historyTotal`) so the
 * modal can point there instead of quietly showing less.
 */
export const CONSOLE_HISTORY_LIMIT = 12

/**
 * Attaches `history` (every status, for the Changes tab) to every element whose
 * slug, id or name matches the element part of a change's unit address. Matching
 * is exact on the element part, so `a-b` and `ab` never collide. Mutates
 * `elements`.
 */
export function attachChangesetHistory(
  elements: HistoryBearingElement[],
  changesets: ChangesetRecord[] | undefined,
  resolveEvidence?: (evidence: string) => ResolvedCitation,
  prebuiltLog?: ChangeLog,
  modelFilter?: Set<string> | string[] | ((modelPart: string) => boolean),
): void {
  if (!Array.isArray(changesets) || changesets.length === 0) return
  const log = prebuiltLog ?? buildChangeLogFromChangesets(changesets as unknown as ChangesetLike[])
  if (log.all.length === 0) return

  for (const el of elements) {
    const keys = new Set(
      [el.slug, el.id, el.name]
        .filter((value): value is string => typeof value === 'string' && value.length > 0)
        .map((value) => value.toLowerCase()),
    )
    if (keys.size === 0) continue

    for (const change of log.all) {
      const { modelPart, elementPart } = parseChangesetTarget(unitOf(change))
      if (!elementPart || !keys.has(elementPart.toLowerCase())) continue
      if (modelFilter && modelPart) {
        const matchesModel =
          typeof modelFilter === 'function'
            ? modelFilter(modelPart)
            : modelFilter instanceof Set
              ? modelFilter.has(modelPart.toLowerCase())
              : modelFilter.some((k) => k.toLowerCase() === modelPart.toLowerCase())
        if (!matchesModel) continue
      }
      if (!el.history) el.history = []
      el.history.push(historyItem(change, resolveEvidence))
    }
  }

  // Cap after collecting: `log.all` order is not a promise, so sort by each change's own
  // timestamp and keep the newest. `historyTotal` is what lets the modal say it truncated
  // instead of showing fewer hops and letting the reader believe that is all there is.
  for (const el of elements) {
    if (!el.history || el.history.length <= CONSOLE_HISTORY_LIMIT) continue
    el.historyTotal = el.history.length
    el.history = el.history
      .sort((a, b) => {
        const ta = String(a.timestamp ?? '')
        const tb = String(b.timestamp ?? '')
        return ta < tb ? -1 : ta > tb ? 1 : 0
      })
      .slice(-CONSOLE_HISTORY_LIMIT)
  }
}
