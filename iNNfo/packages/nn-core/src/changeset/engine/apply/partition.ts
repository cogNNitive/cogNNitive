/** Slug resolution, delete impact and the clean/conflicted partition. */
import {
  resolveBatchSlugs,
  evaluateBatchDeleteImpact,
  partitionChangeset,
  applyAtomicity,
  buildDeclaredTransitions,
} from '../../../index.js'
import { schemaFor } from './policy.js'
import type { ParsedKnowledge, DeclaredTransitions, FieldTransitions } from '../../../index.js'
import type { ApplyContext } from './types.js'

/**
 * Unions the per-model transition lookups into the one the partition reads. A concept and
 * field declared by two loaded models merge to the union of their edges: a changeset that
 * writes the same concept name in two models declares both, so neither is silently weaker.
 */
function mergeTransitions(perModel: Map<string, DeclaredTransitions>): DeclaredTransitions {
  const merged: DeclaredTransitions = new Map()
  for (const declared of perModel.values()) {
    for (const [concept, fields] of declared) {
      let target = merged.get(concept)
      if (!target) {
        target = new Map()
        merged.set(concept, target)
      }
      for (const [field, transitions] of fields) {
        const existing = target.get(field)
        if (!existing) {
          target.set(field, transitions)
          continue
        }
        const union: FieldTransitions = { ...existing }
        for (const [from, targets] of Object.entries(transitions) as Array<[string, string[]]>) {
          const prior = union[from] ?? []
          union[from] = [...new Set([...prior, ...targets])]
        }
        target.set(field, union)
      }
    }
  }
  return merged
}

/** D11, D12, D10 and atomicity. */
export async function partitionBatch(ctx: ApplyContext): Promise<undefined> {
  const {
    rootDir,
    csDoc,
    changesDir,
    blockedChanges,
    setFieldsParts,
    loadedModels,
    workspaceModels,
  } = ctx

  // D11: Batch Slug Resolution & Intra-Batch Rewriting
  const loadedModelAsts = new Map<string, ParsedKnowledge>()
  ctx.loadedModelAsts = loadedModelAsts
  for (const [, v] of loadedModels) {
    loadedModelAsts.set(v.modelSlug, v.model)
    if (v.model.frontmatter.knowledge_slug) {
      loadedModelAsts.set(v.model.frontmatter.knowledge_slug.toLowerCase(), v.model)
    }
  }
  const slugResolution = resolveBatchSlugs(csDoc.changes, loadedModelAsts)
  ctx.slugResolution = slugResolution
  csDoc.changes = slugResolution.changes
  // D11 rewrites target/to/name/slug in memory for the model mutation. The changeset
  // file is written back through the raw-text-preserving serializer, which never
  // re-renders a normative line, so the persisted proposal and its seal stay exactly
  // as proposed â€” no re-seal here, or the on-disk seal would no longer match its body.

  // D12: Delete Impact Pre-Computation & Reference Scanning
  const { matrixCascades, referenceConflicts } = evaluateBatchDeleteImpact(
    csDoc.changes,
    loadedModelAsts,
    workspaceModels,
  )

  ctx.matrixCascades = matrixCascades

  // D10: Precondition, Staleness & Reference Conflict Partitioning
  const modelBaseVersions = new Map<string, string>()
  for (const [, v] of loadedModels) {
    modelBaseVersions.set(v.modelSlug, v.baseVersion)
    if (v.model.frontmatter.knowledge_slug) {
      modelBaseVersions.set(v.model.frontmatter.knowledge_slug.toLowerCase(), v.baseVersion)
    }
  }
  // Declared transitions (iNNfo V_0-9-0): collect every declared edge of the models this
  // changeset writes, so the partition can refuse a write outside them. A model whose
  // bluepriNNt cannot be resolved contributes none, and its writes stay unchecked here
  // (the mutation itself reports the unresolved bluepriNNt).
  const declaredTransitionsByModel = new Map<string, ReturnType<typeof buildDeclaredTransitions>>()
  for (const [modelKey, entry] of loadedModels) {
    const schema = await schemaFor(rootDir, entry)
    if (!schema) continue
    declaredTransitionsByModel.set(modelKey, buildDeclaredTransitions(schema.concepts))
  }
  const declaredTransitions = mergeTransitions(declaredTransitionsByModel)
  const partition = await partitionChangeset(
    csDoc.changes,
    loadedModelAsts,
    changesDir,
    modelBaseVersions,
    referenceConflicts,
    blockedChanges,
    declaredTransitions,
  )
  const { cleanSubset, conflictedSubset, conflictDiagnostics } = partition

  // set_fields is all or nothing: one conflicted sub-item conflicts every sibling.
  for (const subIds of setFieldsParts.values()) {
    const failed = conflictedSubset.find((c) => subIds.includes(c.id))
    if (!failed) continue
    const diag = conflictDiagnostics.get(failed.id)
    for (let i = cleanSubset.length - 1; i >= 0; i--) {
      const sibling = cleanSubset[i]!
      if (!subIds.includes(sibling.id)) continue
      cleanSubset.splice(i, 1)
      conflictedSubset.push(sibling)
      if (diag) conflictDiagnostics.set(sibling.id, diag)
    }
  }

  // D8 / 1B: changesets are atomic by default unless `atomic: false` opts into partial apply.
  // One conflicted change — a `from` mismatch, a missing target, a stale base, a reference
  // conflict — conflicts every change of the file and nothing is written.
  if (csDoc.frontmatter.atomic !== false) {
    // `applyAtomicity` returns the input partition untouched when nothing conflicts, so
    // it must be handed a snapshot: the arrays below are the same objects it returns.
    const atomicPartition = applyAtomicity(
      {
        cleanSubset: [...cleanSubset],
        conflictedSubset: [...conflictedSubset],
        conflictDiagnostics: new Map(conflictDiagnostics),
      },
      csDoc.frontmatter.atomic,
    )
    cleanSubset.length = 0
    cleanSubset.push(...atomicPartition.cleanSubset)
    conflictedSubset.length = 0
    conflictedSubset.push(...atomicPartition.conflictedSubset)
    conflictDiagnostics.clear()
    for (const [id, diag] of atomicPartition.conflictDiagnostics) {
      conflictDiagnostics.set(id, diag)
    }
  }

  ctx.cleanSubset = cleanSubset
  ctx.conflictedSubset = conflictedSubset
  ctx.conflictDiagnostics = conflictDiagnostics
}
