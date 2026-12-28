/** Gate declarations (changeset-review-gate). */
import { gateDeclarationProblems } from '../../../index.js'
import { parseTargetAddress } from '../change-args.js'
import { resolveBlueprintForKnowledge } from '../knowledge-io.js'
import { declaresBlueprint } from './policy.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** A verdict needs its gate declared by the target model bluepriNNt. */
export async function checkGateDeclarations(
  ctx: ApplyContext,
): Promise<ApplyChangeResult | undefined> {
  const { rootDir, csDoc, recordRejection, rejectPhase1, loadedModels } = ctx

  // Gate declarations (changeset-review-gate): nn-core holds no gate name, so a
  // verdict is accepted only when the target model's bluepriNNt declares the gate
  // and the unit it accepts. A missing target is a per-change conflict, not a
  // policy failure, so it is left to the conflict partition.
  for (const change of csDoc.changes) {
    if (change.op !== 'review_gate') continue
    const { modelSlug } = parseTargetAddress(change.target)
    const entry = loadedModels.get(modelSlug.toLowerCase())
    if (!entry) continue
    // A bluepriNNt that did not resolve declares nothing this code can read, so
    // probing the gate against an empty declaration would attribute the failure to
    // the gate. That is the sibling cause BLUEPRINT_UNRESOLVED, not GATE_UNDECLARED.
    let gates: unknown
    let resolveFailure = ''
    try {
      const { template } = await resolveBlueprintForKnowledge(rootDir, entry.model)
      if (!template && declaresBlueprint(entry.model))
        resolveFailure = 'the declared bluepriNNt did not resolve'
      gates = template?.frontmatter?.gates
    } catch (err) {
      resolveFailure = err instanceof Error ? err.message : String(err)
      gates = undefined
    }
    if (resolveFailure !== '') {
      const parent = entry.model.frontmatter.parent_spec
      const named = [parent?.name, parent?.url].filter(Boolean).join(' from ')
      return rejectPhase1(
        'BLUEPRINT_UNRESOLVED',
        change.target,
        `change "${change.id}": the bluepriNNt ${named ? `"${named}" ` : ''}of model "${modelSlug}" could not be resolved (${resolveFailure}), so gate "${change.gate}" cannot be checked against its declaration`,
      )
    }
    const problems = gateDeclarationProblems(change, gates)
    if (problems.length > 0) {
      return recordRejection(
        problems.map((message) => ({
          path: change.target,
          message,
          code: message.split(':')[0],
        })),
        change.id,
      )
    }
  }
}
