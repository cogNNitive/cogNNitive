/** `move_source` plans (move-source-relink). */
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { moveSourceProblems } from '../../../index.js'
import { isInsideRoot } from '../path-guard.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** The previous path must hold a file and the destination must be free. */
export async function planSourceMoves(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, csDoc, rejectProposal, blockedChanges, sourceMovePlans } = ctx

  for (const change of csDoc.changes) {
    if (change.op !== 'move_source') continue
    const problem = moveSourceProblems(change)[0]
    if (problem !== undefined) {
      return rejectProposal('MOVE_SOURCE_INVALID_TARGET', change.target, problem, change.id)
    }
    const from = change.target.trim()
    const to = String(change.to ?? '').trim()
    const fromPath = join(rootDir, from)
    const toPath = join(rootDir, to)
    if (!isInsideRoot(rootDir, fromPath) || !isInsideRoot(rootDir, toPath)) {
      return rejectProposal(
        'MOVE_SOURCE_INVALID_TARGET',
        change.target,
        `change "${change.id}" moves a path outside the domain`,
        change.id,
      )
    }
    // Two moves of one path, or two moves onto one path, cannot both land: the
    // second would rename what the first already relocated.
    const clash = [...sourceMovePlans.values()].find((plan) => plan.from === from || plan.to === to)
    if (clash) {
      return rejectProposal(
        'MOVE_SOURCE_DUPLICATE',
        change.target,
        `change "${change.id}" moves "${from}" to "${to}", which change "${clash.changeId}" already moves`,
        change.id,
      )
    }
    const source = await stat(fromPath).then(
      (s) => s.isFile(),
      () => false,
    )
    if (!source) {
      blockedChanges.set(change.id, {
        code: 'MOVE_SOURCE_MISSING_FILE',
        message:
          `MOVE_SOURCE_MISSING_FILE: "${from}" has no file on disk, so no move from it is recorded; ` +
          `a typo cannot manufacture a move`,
      })
      continue
    }
    const occupied = await stat(toPath).then(
      () => true,
      () => false,
    )
    if (occupied) {
      blockedChanges.set(change.id, {
        code: 'MOVE_SOURCE_DESTINATION_EXISTS',
        message: `MOVE_SOURCE_DESTINATION_EXISTS: "${to}" already exists; a move never overwrites a file`,
      })
      continue
    }
    sourceMovePlans.set(change.id, { changeId: change.id, from, to, fromPath, toPath })
  }
}
