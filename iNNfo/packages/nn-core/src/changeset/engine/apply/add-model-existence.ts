/** An `add_model` never overwrites a model. */
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { findKnowledgeFile, ModelIdError } from '../spec.js'
import { parseTargetAddress } from '../change-args.js'
import { isNonMutating } from './non-mutating.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** Conflicts an `add_model` of an existing model and requires `kNNowledge/`. */
export async function checkAddModelTargets(
  ctx: ApplyContext,
): Promise<ApplyChangeResult | undefined> {
  const { rootDir, csDoc, rejectPhase1, existingAddModelIds, blockedChanges, addModelPlans } = ctx

  let needsKnowledgeDir = false
  for (const change of csDoc.changes) {
    if (change.op !== 'add_model') continue
    const key = change.target.toLowerCase()
    const plan = addModelPlans.get(change.id)
    let exists = false
    try {
      exists = Boolean(await findKnowledgeFile(rootDir, change.target))
    } catch (err) {
      if (err instanceof ModelIdError) exists = true
      else throw err
    }
    // The id can be free while the placement path is already taken: add_model
    // never writes over a file, whether or not that file is a model.
    if (!exists && plan) {
      exists = await stat(plan.path).then(
        (s) => s.isFile(),
        () => false,
      )
    }
    if (exists) {
      existingAddModelIds.add(key)
      blockedChanges.set(change.id, {
        code: 'MODEL_EXISTS',
        message: `MODEL_EXISTS: model "${change.target}" already exists; add_model never overwrites or repairs a model`,
      })
      for (const other of csDoc.changes) {
        if (
          other.id === change.id ||
          isNonMutating(other.op) ||
          other.op === 'produce_artifact' ||
          other.op === 'move_source'
        )
          continue
        if (parseTargetAddress(other.target).modelSlug.toLowerCase() !== key) continue
        blockedChanges.set(other.id, {
          code: 'DEPENDS_ON_CONFLICTED_CHANGE',
          message: `DEPENDS_ON_CONFLICTED_CHANGE: change "${other.id}" depends on add_model change "${change.id}", which conflicted`,
        })
      }
    } else if (!plan) {
      needsKnowledgeDir = true
    }
  }
  if (needsKnowledgeDir) {
    const kDir = await stat(join(rootDir, 'kNNowledge')).catch(() => null)
    if (!kDir || !kDir.isDirectory()) {
      return rejectPhase1(
        'DOMAIN_LAYOUT_INVALID',
        'kNNowledge',
        'the domain has no kNNowledge/ directory to create models in',
      )
    }
  }
}
