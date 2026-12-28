/** `remove_model` plans. */
import { dirname, resolve } from 'node:path'
import { isInsideRoot, isSafeRelativeId } from '../path-guard.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** Every check runs before any write; the file is deleted in Phase 2. */
export async function planRemovals(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, csDoc, rejectPhase1, rejectProposal, nodeIndex, removePlans } = ctx

  for (const change of csDoc.changes) {
    if (change.op !== 'remove_model') continue
    const id = change.target.trim()
    if (!isSafeRelativeId(id)) {
      return rejectProposal(
        'REMOVE_INVALID_TARGET',
        change.target,
        `change "${change.id}" carries an unsafe model id`,
        change.id,
      )
    }
    const { index: domainIndex, pathOf } = await nodeIndex()
    const target = domainIndex.byId(id)
    if (!target) {
      return rejectPhase1('MODEL_NOT_FOUND', id, `remove_model target "${id}" does not exist`)
    }
    if (target.storage.kind !== 'instance') {
      return rejectProposal(
        'REMOVE_REQUIRES_INSTANCE',
        id,
        `change "${change.id}": "${id}" is a compact model; remove_model removes an instance model only`,
        change.id,
      )
    }
    const path = pathOf(id)
    if (!path) {
      return rejectPhase1('MODEL_NOT_FOUND', id, `remove_model target "${id}" has no file`)
    }
    // A container's folder holds its contents. Deleting it would orphan them, so
    // the children go first — a separate, reviewable change. The index paths are
    // workspace-relative, so the comparison stays on that side.
    const folder = resolve(rootDir, dirname(target.path))
    const children = domainIndex.models
      .filter((m) => {
        if (m.id === id) return false
        return isInsideRoot(folder, resolve(rootDir, m.path))
      })
      .map((m) => m.id)
    if (children.length > 0) {
      return rejectProposal(
        'REMOVE_MODEL_HAS_DESCENDANTS',
        id,
        `change "${change.id}": "${id}" still holds ${children.length} model(s) in its folder (${children.join(', ')}); remove them first`,
        change.id,
      )
    }
    removePlans.set(change.id, { changeId: change.id, id, path })
  }
}
