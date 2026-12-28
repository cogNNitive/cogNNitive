/** The `accept_warnings` provenance snapshot and its stamped counts. */
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import {
  isNNName,
  readChangesDir,
  canonicalUnitModelId,
  changesetLikeOf,
  buildChangeLogFromChangesets,
  checkProvenance,
} from '../../../index.js'
import { isInsideRoot } from '../path-guard.js'
import { collectProvenanceModels } from '../provenance-models.js'
import type { ChangesetLike, ProvenanceAcceptedFact, ChangeItem } from '../../../index.js'
import type { ApplyContext, ProvenanceSnapshot } from './types.js'

/** The diagnostics the applied `accept_warnings` changes acknowledge. */
export async function buildProvenanceSnapshot(
  ctx: ApplyContext,
): Promise<ProvenanceSnapshot | undefined> {
  const { rootDir, relChangesetPath, csDoc, changesDir } = ctx

  const appliedAcceptWarnings = csDoc.changes.filter(
    (c) => c.status === 'applied' && c.op === 'accept_warnings',
  )
  let provenanceSnapshot: ProvenanceSnapshot | undefined
  if (appliedAcceptWarnings.length > 0) {
    const priorChangesets: ChangesetLike[] = []
    const normCurrent = relChangesetPath.replace(/\\/g, '/')
    for (const { name, doc } of readChangesDir(changesDir, isNNName)) {
      if (doc === null) continue
      const rel = `changes/${name}`
      if (rel === normCurrent) continue
      priorChangesets.push(changesetLikeOf(rel, doc))
    }
    const currentOthers = csDoc.changes.filter((c) => c.op !== 'accept_warnings')
    if (currentOthers.length > 0) {
      priorChangesets.push(changesetLikeOf(normCurrent, { ...csDoc, changes: currentOthers }))
    }
    const combinedLog = buildChangeLogFromChangesets(priorChangesets)
    const models = await collectProvenanceModels(rootDir, combinedLog)
    const shaResolver = (refPath: string): string | undefined => {
      const abs = join(rootDir, refPath)
      if (!isInsideRoot(rootDir, abs)) return undefined
      try {
        return createHash('sha256').update(readFileSync(abs)).digest('hex')
      } catch {
        return undefined
      }
    }
    const provReport = checkProvenance(combinedLog, models, {
      includeArchived: true,
      sha256: shaResolver,
    })
    provenanceSnapshot = {
      log: combinedLog,
      diagnostics: [...provReport.diagnostics, ...provReport.acknowledged],
    }
  }

  return provenanceSnapshot
}

/** Stamps `provenance_accepted` on one applied `accept_warnings` change. */
export function stampProvenanceAccepted(
  ctx: ApplyContext,
  change: ChangeItem,
  provenanceSnapshot: ProvenanceSnapshot,
  appliedAt: string,
): void {
  const { csDoc } = ctx

  const rawCanonical = canonicalUnitModelId(change.target)
  const currentModel =
    (provenanceSnapshot.log.successorOf(rawCanonical as never) as string | undefined) ??
    rawCanonical
  const counts: Record<string, number> = {}
  const scopedIds =
    change.change_ids && change.change_ids.length > 0 ? new Set(change.change_ids) : null
  for (const code of change.codes ?? []) {
    let matched = 0
    for (const d of provenanceSnapshot.diagnostics) {
      if (d.code !== code) continue
      const unit = d.unit ?? ''
      const at = unit.indexOf('@')
      const diagModelRaw =
        at === -1
          ? unit
            ? canonicalUnitModelId(unit)
            : ''
          : canonicalUnitModelId(unit.slice(0, at))
      const diagModel = diagModelRaw
        ? ((provenanceSnapshot.log.successorOf(diagModelRaw as never) as string | undefined) ??
          diagModelRaw)
        : ''
      // For UNIT_WITHOUT_RECORD with missing slug, unit is undefined; match modelId in message.
      const matchesModel =
        diagModel !== ''
          ? diagModel.toLowerCase() === currentModel.toLowerCase()
          : d.message.includes(`"${currentModel}"`)
      if (!matchesModel) continue
      if (scopedIds && (!d.changeId || !scopedIds.has(d.changeId))) continue
      matched++
    }
    counts[code] = matched
  }
  const fact: ProvenanceAcceptedFact = {
    model: currentModel,
    codes: counts,
    reviewer:
      (typeof csDoc.frontmatter.reviewer === 'string' ? csDoc.frontmatter.reviewer.trim() : '') ||
      change.author ||
      csDoc.frontmatter.author ||
      'unknown',
    accepted_at: appliedAt,
    ...(change.change_ids && change.change_ids.length > 0
      ? { change_ids: [...change.change_ids] }
      : {}),
  }
  change.provenance_accepted = fact
}
