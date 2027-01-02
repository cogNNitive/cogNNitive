/** `set_fields` expansion into `update_field` sub-items, and its fold back. */
import { setFieldsEntries } from '../../../index.js'
import type { ChangesetDocument, ChangeItem } from '../../../index.js'
import type { ApplyContext } from './types.js'

/** Expands every `set_fields` change into one `update_field` sub-item per field. */
export async function expandSetFields(ctx: ApplyContext): Promise<undefined> {
  const { csDoc, parentOf, setFieldsParts } = ctx

  /** The changes as recorded in the file: one entry per `## NN Change` block. */
  ctx.recordedChanges = csDoc.changes
  csDoc.changes = csDoc.changes.flatMap((change): ChangeItem[] => {
    if (change.op !== 'set_fields') return [change]
    const subs = setFieldsEntries(change).map((entry): ChangeItem => {
      const id = `${change.id}&${entry.field}`
      parentOf.set(id, change.id)
      return {
        id,
        op: 'update_field',
        target: `${change.target}&${entry.field}`,
        to: entry.to,
        ...(entry.from !== undefined ? { from: entry.from } : {}),
        ...(change.base_hash !== undefined ? { base_hash: change.base_hash } : {}),
        ...(change.concept !== undefined ? { concept: change.concept } : {}),
        ...(change.author !== undefined ? { author: change.author } : {}),
        evidence: change.evidence,
      }
    })
    setFieldsParts.set(
      change.id,
      subs.map((sub) => sub.id),
    )
    return subs
  })
}

/**
 * The document as it is written back: every recorded change, a set_fields folded
 * back from its sub-items (conflict when any sub-item conflicted, its element
 * address as resolved_target), so the file keeps ONE block per change.
 */
export function recordedDocument(ctx: ApplyContext): ChangesetDocument {
  const { csDoc, recordedChanges, setFieldsParts } = ctx
  const current = new Map(csDoc.changes.map((c) => [c.id, c]))
  const changes = recordedChanges.map((recorded): ChangeItem => {
    const subIds = setFieldsParts.get(recorded.id)
    if (!subIds) return current.get(recorded.id) ?? recorded
    const subs = subIds.map((id) => current.get(id)).filter((c): c is ChangeItem => c !== undefined)
    const folded: ChangeItem = { ...recorded }
    for (const key of [
      'status',
      'resolution',
      'resolved_target',
      'evidence_sha256',
      'applied_at',
      'batch',
      'unmet',
    ] as const) {
      delete folded[key]
    }
    const failed = subs.find((c) => c.status !== undefined && c.status !== 'applied')
    const first = subs[0]
    const unmet = subs.flatMap((c) => c.unmet ?? [])
    if (failed) {
      folded.status = failed.status
      if (failed.resolution !== undefined) folded.resolution = failed.resolution
    } else if (first?.status === 'applied') {
      folded.status = 'applied'
      folded.resolution = first.resolution
      if (unmet.length > 0) folded.unmet = unmet
      const unit = first.resolved_target
      if (unit) folded.resolved_target = unit.slice(0, unit.lastIndexOf('&'))
      if (first.evidence_sha256) folded.evidence_sha256 = first.evidence_sha256
    }
    if (first?.applied_at !== undefined) folded.applied_at = first.applied_at
    if (first?.batch !== undefined) folded.batch = first.batch
    return folded
  })
  return { ...csDoc, changes }
}
