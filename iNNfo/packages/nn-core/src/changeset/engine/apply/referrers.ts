/** Dangling-reference gates of model moves and removals. */
import { findDanglingReferrers, findDanglingReferrersForRemoval } from '../move-referrers.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** A move or removal leaves no typed reference behind. */
export async function checkReferrers(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, rejectPhase1, movePlans, removePlans, cleanSubset } = ctx

  // Referrers (design A10): a move is allowed only when every typed reference to
  // the old id (or a descendant) is retargeted by an `update_field` in the SAME
  // changeset. Recorded targets are never rewritten, and referrers are never
  // silently rewritten either: the move is rejected and the caller gets the
  // missing update_field changes.
  if (movePlans.size > 0) {
    const retargets = new Map<string, string>()
    for (const change of cleanSubset) {
      if (change.op !== 'update_field' || change.to === undefined) continue
      retargets.set(change.target, change.to)
    }
    for (const plan of movePlans.values()) {
      const dangling = await findDanglingReferrers(
        rootDir,
        { fromId: plan.fromId, toId: plan.toId, fromPath: plan.fromPath },
        retargets,
      )
      if (dangling.length === 0) continue
      return rejectPhase1(
        'MOVE_LEAVES_DANGLING_REFERENCES',
        plan.fromId,
        `MOVE_LEAVES_DANGLING_REFERENCES: moving "${plan.fromId}" to "${plan.toId}" leaves ` +
          `${dangling.length} reference(s) pointing at the old id (${dangling
            .map((d) => d.unit)
            .join(', ')}); add one update_field per reference to this changeset`,
      )
    }
  }

  // Referrers of a removal: a model may disappear only when every typed reference
  // to its id (or a descendant) is cleared by an `update_field` in the SAME
  // changeset. A dangling reference would make a sealed graph unaddressable, so the
  // removal is rejected and the caller gets the missing update_field changes.
  if (removePlans.size > 0) {
    const retargets = new Map<string, string>()
    for (const change of cleanSubset) {
      if (change.op !== 'update_field' || change.to === undefined) continue
      retargets.set(change.target, change.to)
    }
    for (const plan of removePlans.values()) {
      const dangling = await findDanglingReferrersForRemoval(
        rootDir,
        { id: plan.id, path: plan.path },
        retargets,
      )
      if (dangling.length === 0) continue
      return rejectPhase1(
        'REMOVE_LEAVES_DANGLING_REFERENCES',
        plan.id,
        `REMOVE_LEAVES_DANGLING_REFERENCES: removing "${plan.id}" leaves ` +
          `${dangling.length} reference(s) addressing it (${dangling
            .map((d) => d.unit)
            .join(', ')}); retarget or clear each with an update_field in this changeset`,
      )
    }
  }
}
