import { basename, join, relative, isAbsolute } from 'node:path'
import {
  parseKnowledge,
  serializeKnowledge,
  applyMutation as coreApplyMutation,
  resolveBlueprintSchema,
  displayStem,
  acquireLock,
  isChangeOp,
} from '../../index.js'
import type { ParsedKnowledge, ChangeItem } from '../../index.js'
import { findKnowledgeFile, ModelIdError } from './spec.js'
import { resolveDefaultAuthor, writeProposedChangeset } from './propose-changeset.js'
import { isInsideRoot, isSafeRelativeId } from './path-guard.js'
import { loadKnowledge, saveKnowledge, resolveBlueprintForKnowledge } from './knowledge-io.js'
import { validateBlueprint } from './validate.js'
import type { ApplyChangeResult, ApplyContext, ChangesetApplyOptions } from './apply/types.js'
import { computeNewVersion } from './apply/versions.js'
import { checkAddModelIds, hydrateBlueprints, planAddModels } from './apply/add-model-checks.js'
import { checkAddModelTargets } from './apply/add-model-existence.js'
import { checkArtifacts } from './apply/artifact-checks.js'
import { resolveConflicts } from './apply/conflicts.js'
import { createApplyContext } from './apply/context.js'
import { collectWorkspaceModels } from './apply/delete-impact.js'
import { verifyEvidence } from './apply/evidence.js'
import { planExtractions } from './apply/extract-plans.js'
import { checkGateDeclarations } from './apply/gates.js'
import { loadTouchedModels } from './apply/load-models.js'
import { readChangeset } from './apply/load.js'
import { planMoves } from './apply/move-plans.js'
import { applyMutations } from './apply/mutate.js'
import { checkObjects } from './apply/object-checks.js'
import { partitionBatch } from './apply/partition.js'
import { recordApply } from './apply/record.js'
import { checkReferrers } from './apply/referrers.js'
import { planRemovals } from './apply/remove-plans.js'
import { checkReplay } from './apply/replay.js'
import { expandSetFields } from './apply/set-fields.js'
import { checkProposalSha } from './apply/sha-check.js'
import { checkChangeShapes } from './apply/shape-checks.js'
import { planSourceMoves } from './apply/source-moves.js'
import { bumpVersions, validateModels, checkPlacement } from './apply/validate-models.js'
import { checkRecordedStatus, checkVerdictPolicy } from './apply/verdict.js'
import { checkImmutability, finishDryRun } from './apply/write-gates.js'
import { persistModels } from './apply/write.js'

export {
  REVIEW_ORIGINS_KEY,
  resolveReviewOrigins,
  isDelegatedVerdictOrigin,
} from './apply/review-origins.js'
export type { ApplyChangeResult, ChangesetApplyOptions } from './apply/types.js'

/**
 * Apply the `bump_version` operation to a Level-2 bluepriNNt: set
 * `frontmatter.blueprint_version` in place (the live filename is invariant) and
 * validate before writing, and reject-without-writing on invalid args or a failed
 * validation. A Level-3 model is never bumped here: its bump is a `bump_version`
 * changeset operation.
 */
async function bumpBlueprintVersion(
  rootDir: string,
  filePath: string,
  model: ParsedKnowledge,
  args: Record<string, unknown>,
): Promise<ApplyChangeResult> {
  const prevVersion = String(
    model.frontmatter.blueprint_version ?? model.frontmatter.knowledge_version ?? '',
  )
  const next = computeNewVersion(prevVersion, args)
  if (!next) {
    return {
      success: false,
      errors: [
        {
          path: 'frontmatter.blueprint_version',
          message:
            'Invalid version args for bump_version: provide { version: "V_x-y-z" } or { bump: "major" | "minor" | "patch" } against a valid version frontmatter',
        },
      ],
    }
  }

  if (
    model.frontmatter.blueprint_version === undefined &&
    model.frontmatter.knowledge_version !== undefined
  ) {
    model.frontmatter.knowledge_version = next.version
  } else {
    model.frontmatter.blueprint_version = next.version
  }

  const validationResult = await validateBlueprint(rootDir, undefined, serializeKnowledge(model))
  if (!validationResult.valid) {
    return { success: false, errors: validationResult.errors, warnings: validationResult.warnings }
  }

  try {
    await saveKnowledge(filePath, model)
  } catch (err) {
    return { success: false, errors: [{ path: '', message: `Failed to write model: ${err}` }] }
  }
  return { success: true, model, newPath: filePath, warnings: validationResult.warnings }
}

/**
 * Execute a two-phase apply of a changeset file: an in-memory compute/validate
 * phase (no writes) followed by a persist phase that rewrites each touched model
 * through an atomic rename. No snapshot of the prior model is kept: history is the
 * ordered change chain (by `target` and `applied_at`). Mutual exclusion is
 * guaranteed via changes/.lock. Persistence is not atomic across models â€” a
 * mid-phase failure leaves earlier models updated and later ones untouched, and
 * the changeset is not annotated, so it is not recorded as applied.
 */
export async function executeChangesetApply(
  rootDir: string,
  changesetPathInput: string,
  options: ChangesetApplyOptions = {},
): Promise<ApplyChangeResult> {
  const dryRun = options.dryRun === true
  const resolvedChangesetPath = isAbsolute(changesetPathInput)
    ? changesetPathInput
    : join(rootDir, changesetPathInput)

  // `changesetPathInput` is untrusted (LLM-composed). `isAbsolute`/`join` alone do
  // not prove containment â€” `join(root, '../..')` and absolute paths outside the
  // workspace must never reach `readFile`/`writeFile` below.
  if (!isInsideRoot(rootDir, resolvedChangesetPath)) {
    return {
      success: false,
      changesetPath: changesetPathInput,
      status: 'rejected',
      models: {},
      appliedCount: 0,
      errors: [
        {
          path: changesetPathInput,
          message: 'Changeset path must resolve inside the workspace root',
        },
      ],
    }
  }

  const changesetStem = displayStem(basename(resolvedChangesetPath))
  const relChangesetPath = relative(rootDir, resolvedChangesetPath).replace(/\\/g, '/')

  // 1. Single-writer lock acquisition at changes/.lock
  const lockHandle = await acquireLock(rootDir, changesetStem)

  try {
    // 2. Read and parse changeset document
    const loaded = await readChangeset(resolvedChangesetPath, relChangesetPath)
    if ('success' in loaded) return loaded

    const ctx = createApplyContext({
      rootDir,
      dryRun,
      resolvedChangesetPath,
      changesetStem,
      relChangesetPath,
      ...loaded,
    })
    for (const phase of APPLY_PHASES) {
      const stopped = await phase(ctx)
      if (stopped) return stopped
    }
    return await recordApply(ctx)
  } finally {
    await lockHandle.release()
  }
}

/**
 * The phases of an apply, in execution order. Everything up to `persistModels` writes no
 * model; a phase that returns a result ends the apply.
 */
const APPLY_PHASES: ReadonlyArray<(ctx: ApplyContext) => Promise<ApplyChangeResult | undefined>> = [
  checkRecordedStatus,
  checkVerdictPolicy,
  checkProposalSha,
  checkReplay,
  verifyEvidence,
  // Phase 1: in-memory compute and validate
  checkAddModelIds,
  hydrateBlueprints,
  planAddModels,
  planExtractions,
  checkChangeShapes,
  expandSetFields,
  checkArtifacts,
  planSourceMoves,
  checkAddModelTargets,
  planMoves,
  planRemovals,
  loadTouchedModels,
  collectWorkspaceModels,
  checkGateDeclarations,
  partitionBatch,
  resolveConflicts,
  checkReferrers,
  applyMutations,
  checkObjects,
  bumpVersions,
  validateModels,
  checkPlacement,
  checkImmutability,
  finishDryRun,
  // Phase 2: atomic persistence
  persistModels,
]

async function synthesizeAndExecuteChangeset(
  rootDir: string,
  id: string,
  op: string,
  opArgs: Record<string, unknown>,
): Promise<ApplyChangeResult> {
  // `id` is interpolated into a filename below; it must be a safe workspace-relative
  // identifier (no `..`, no absolute/drive-qualified path) or it escapes `changes/`.
  if (!isSafeRelativeId(id)) {
    return {
      success: false,
      errors: [
        { path: id, message: 'Invalid knowledge id: must be a safe workspace-relative path' },
      ],
    }
  }
  let target = id
  if (op === 'update_field') {
    const el = (opArgs.elementName as string) || (opArgs.slug as string) || ''
    const field = (opArgs.fieldName as string) || ''
    target = `${id}@${el}&${field}`
  } else if (op === 'add_element') {
    const concept = (opArgs.conceptName as string) || ''
    // A nested child travels in the target: `model@<parent>/<Concept>` (UP-06).
    const parent = typeof opArgs.parent === 'string' ? opArgs.parent.trim() : ''
    target = parent ? `${id}@${parent}/${concept}` : `${id}@${concept}`
  } else if (op === 'update_matrix_cell') {
    const m = (opArgs.matrixName as string) || (opArgs.matrixSlug as string) || ''
    const r = (opArgs.row as string) || ''
    const c = (opArgs.col as string) || ''
    target = `${id}@${m}&${r}&${c}`
  } else if (op === 'rename_element') {
    const el = (opArgs.elementName as string) || (opArgs.slug as string) || ''
    target = `${id}@${el}`
  } else if (op === 'remove_element') {
    const el = (opArgs.elementName as string) || (opArgs.slug as string) || ''
    target = `${id}@${el}`
  } else if (op === 'rename_concept') {
    const c = (opArgs.conceptName as string) || ''
    target = `${id}@${c}`
  } else if (op === 'update_concept_field') {
    const c = (opArgs.conceptName as string) || ''
    const field = (opArgs.fieldName as string) || ''
    target = `${id}@concept:${c}&${field}`
  } else if (op === 'update_element_text') {
    const el = (opArgs.elementName as string) || (opArgs.slug as string) || ''
    target = `${id}@${el}`
  } else if (op === 'remove_matrix') {
    const m = (opArgs.matrixName as string) || ''
    target = `${id}@matrix:${m}`
  } else if (op === 'add_matrix') {
    const m = (opArgs.matrixName as string) || (opArgs.name as string) || ''
    target = `${id}@matrix:${m}`
  } else if (op === 'bump_version' || op === 'freeze_slugs') {
    target = id
  } else if (opArgs.target && typeof opArgs.target === 'string') {
    target = opArgs.target.includes('@') ? opArgs.target : `${id}@${opArgs.target}`
  }

  const isAddMatrix = op === 'add_matrix'
  if (isAddMatrix && (opArgs.columns !== undefined || opArgs.rows !== undefined)) {
    return {
      success: false,
      errors: [
        {
          path: 'columns',
          code: 'INVALID_OPERATION',
          message:
            'MUTATION_FAILED: columns and rows are retired arguments; the axis universe is derived from the source and targetConcept concepts',
        },
      ],
    }
  }
  const matrixSeed = undefined

  // `fields` is not a change key: add_element carries its initial fields in `to`.
  if (!isAddMatrix && op === 'add_element' && opArgs.fields !== undefined) {
    return {
      success: false,
      errors: [
        {
          path: 'fields',
          code: 'INVALID_OPERATION',
          message:
            'INVALID_OPERATION: add_element carries its initial fields in "to" (a JSON object of field -> value, the shape set_fields uses), never in "fields"',
        },
      ],
    }
  }
  // The initial fields of an add_element may arrive as an object: the change records
  // them as their one-line JSON text.
  const directTo =
    op === 'add_element' && opArgs.to !== null && typeof opArgs.to === 'object'
      ? JSON.stringify(opArgs.to)
      : undefined

  const changeItem: ChangeItem = {
    id: 'c-01',
    op: op as ChangeItem['op'],
    target,
    from: opArgs.from !== undefined ? String(opArgs.from) : undefined,
    to: isAddMatrix
      ? (opArgs.targetConcept as string) || (opArgs.to as string) || undefined
      : op === 'bump_version'
        ? String(opArgs.bump ?? 'patch')
        : op === 'remove_matrix' && typeof opArgs.allowDataLoss === 'string'
          ? opArgs.allowDataLoss
          : opArgs.value !== undefined
            ? String(opArgs.value)
            : opArgs.to !== undefined
              ? (directTo ?? String(opArgs.to))
              : opArgs.text !== undefined
                ? String(opArgs.text)
                : (opArgs.newName as string | undefined),
    concept: isAddMatrix
      ? (opArgs.source as string) || undefined
      : (opArgs.conceptName as string) || undefined,
    name: isAddMatrix
      ? (opArgs.matrixName as string) || (opArgs.name as string) || undefined
      : (opArgs.newName as string) || (opArgs.elementName as string) || undefined,
    slug: (opArgs.slug as string) || undefined,
    seed: matrixSeed && Object.keys(matrixSeed).length > 0 ? matrixSeed : undefined,
    author: (opArgs.author as string)?.trim() || resolveDefaultAuthor(rootDir),
    notes: (opArgs.rationale as string) || undefined,
  }

  const written = await writeProposedChangeset(rootDir, {
    changes: [changeItem],
    title: `Synthesized change: ${op}`,
    author: (opArgs.author as string)?.trim() || resolveDefaultAuthor(rootDir),
  })
  return executeChangesetApply(rootDir, written.path)
}

/**
 * Direct operations that never touch Level-3 content: `generate_index` regenerates the
 * index of a Level-2 bluepriNNt (a Level-3 model is refused). Every operation that
 * mutates a Level-3 kNNowledge model, `freeze_slugs` and `bump_version` included, is a
 * changeset operation, so it is sealed, recorded, versioned and citable.
 * (`bump_version` on a Level-2 bluepriNNt is the one direct exception: bluepriNNts are
 * traced by git and their own `blueprint_version`.)
 */
export const MAINTENANCE_OPS = ['generate_index'] as const

/**
 * Direct operations: Level-2 bluepriNNt authoring (traced by git and the bluepriNNt version).
 * They have no meaning on a Level-3 model, where they fail `SCHEMA_OP_ON_LEVEL3`.
 */
export const SCHEMA_OPS = ['add_concept', 'add_field'] as const

function isDirectOperation(op: string): boolean {
  return (
    (MAINTENANCE_OPS as readonly string[]).includes(op) ||
    (SCHEMA_OPS as readonly string[]).includes(op)
  )
}

/**
 * Apply an intent-level change or changeset to a model.
 */
export async function applyChange(
  rootDir: string,
  idOrChangesetPath: string,
  op?: string,
  args?: Record<string, unknown>,
  options: ChangesetApplyOptions = {},
): Promise<ApplyChangeResult> {
  if (
    !op ||
    idOrChangesetPath.endsWith('_changes_NN.md') ||
    idOrChangesetPath.startsWith('changes/')
  ) {
    return executeChangesetApply(rootDir, idOrChangesetPath, options)
  }

  const id = idOrChangesetPath
  const opArgs = args || {}

  if (op === 'bump_version') {
    let filePath: string | null = null
    try {
      filePath = await findKnowledgeFile(rootDir, id)
    } catch (err) {
      if (err instanceof ModelIdError) {
        return { success: false, errors: [{ path: '', message: err.message }] }
      }
      throw err
    }
    if (!filePath) {
      return { success: false, errors: [{ path: '', message: `Model not found: ${id}` }] }
    }
    const model = await loadKnowledge(filePath)
    const parent = model.frontmatter.parent_spec as { name?: string } | undefined
    if (model.frontmatter.level === 2) {
      return bumpBlueprintVersion(rootDir, filePath, model, opArgs)
    }
    if (opArgs.version !== undefined) {
      return {
        success: false,
        errors: [
          {
            path: 'version',
            code: 'INVALID_BUMP_LEVEL',
            message:
              'INVALID_BUMP_LEVEL: a level-3 bump_version takes a level ({ bump: "patch" | "minor" | "major" }), not an explicit version',
          },
        ],
      }
    }
    return synthesizeAndExecuteChangeset(rootDir, id, op, opArgs)
  }

  if (op === 'generate_index') {
    let filePath: string | null = null
    try {
      filePath = await findKnowledgeFile(rootDir, id)
    } catch (err) {
      if (err instanceof ModelIdError) {
        return { success: false, errors: [{ path: '', message: err.message }] }
      }
      throw err
    }
    if (!filePath) {
      return { success: false, errors: [{ path: '', message: `Model not found: ${id}` }] }
    }
    const model = await loadKnowledge(filePath)
    if (model.frontmatter.level === 3) {
      return {
        success: false,
        errors: [
          {
            path: 'frontmatter.level',
            message: `generate_index does not apply to a level-3 model (${id}): the level-2 blueprint owns the index`,
          },
        ],
      }
    }
    try {
      const { template: idxBlueprint, resolveInclude: idxInclude } =
        await resolveBlueprintForKnowledge(rootDir, model)
      if (idxBlueprint) {
        const { schema } = resolveBlueprintSchema(idxBlueprint.rawContent, idxInclude)
        opArgs.taxonomy = schema.taxonomy.length
          ? schema.taxonomy
          : parseKnowledge(idxBlueprint.rawContent).taxonomy
      }
    } catch (err) {
      console.warn(`[apply-change] Index template resolution failed; using model taxonomy: ${err}`)
    }
    const mutRes = coreApplyMutation(model, op, opArgs)
    if (!mutRes.success) return mutRes
    await saveKnowledge(filePath, model)
    return { success: true, model, newPath: filePath }
  }

  // add_model creates a model and needs a bluepriNNt: it exists only inside a changeset.
  if (op === 'add_model') {
    return {
      success: false,
      errors: [
        {
          path: 'op',
          code: 'ADD_MODEL_REQUIRES_CHANGESET',
          message:
            'ADD_MODEL_REQUIRES_CHANGESET: add_model is only valid inside a changeset; propose it with propose_changeset and apply that changeset with apply_change',
        },
      ],
    }
  }

  // set_fields is a recorded multi-field change: a bare call has the single-field
  // update_field, so the op exists only inside a changeset.
  if (op === 'set_fields') {
    return {
      success: false,
      errors: [
        {
          path: 'op',
          code: 'SET_FIELDS_REQUIRES_CHANGESET',
          message:
            'SET_FIELDS_REQUIRES_CHANGESET: set_fields is only valid inside a changeset; use propose_changeset, or update_field for one field',
        },
      ],
    }
  }

  // extract_instance creates a model and cuts another one: an unrecorded cut is
  // exactly the drift the migration exists to avoid (design A11).
  if (op === 'extract_instance') {
    return {
      success: false,
      errors: [
        {
          path: 'op',
          code: 'EXTRACT_INSTANCE_REQUIRES_CHANGESET',
          message:
            'EXTRACT_INSTANCE_REQUIRES_CHANGESET: extract_instance migrates a compact element into its own model and is only valid inside a changeset; use propose_changeset',
        },
      ],
    }
  }

  // accept_warnings records a reviewed acceptance snapshot with codes, rationale and
  // stamped provenance_accepted counts: it exists only inside a changeset.
  if (op === 'accept_warnings') {
    return {
      success: false,
      errors: [
        {
          path: 'op',
          code: 'ACCEPT_WARNINGS_REQUIRES_CHANGESET',
          message:
            'ACCEPT_WARNINGS_REQUIRES_CHANGESET: accept_warnings is only valid inside a changeset; propose it with propose_changeset and apply that changeset with apply_change',
        },
      ],
    }
  }

  // Direct operations are a closed, classified set. Maintenance and schema operations
  // alter no Level-3 content, so they run straight against the engine and leave no
  // changeset. Anything that is neither a ChangeOp nor in those lists is rejected.
  if (!isChangeOp(op)) {
    if (!isDirectOperation(op)) {
      return {
        success: false,
        errors: [
          {
            path: 'op',
            code: 'UNKNOWN_OPERATION',
            message: `UNKNOWN_OPERATION: "${op}" is neither a changeset operation, a maintenance operation (${MAINTENANCE_OPS.join(', ')}) nor a schema operation (${SCHEMA_OPS.join(', ')})`,
          },
        ],
      }
    }
    const filePath = await findKnowledgeFile(rootDir, id, { includeSpecs: true })
    if (!filePath) {
      return { success: false, errors: [{ path: '', message: `Model not found: ${id}` }] }
    }
    const model = await loadKnowledge(filePath)
    if (model.frontmatter.level === 3) {
      return {
        success: false,
        errors: [
          {
            path: 'frontmatter.level',
            code: 'SCHEMA_OP_ON_LEVEL3',
            message: `SCHEMA_OP_ON_LEVEL3: ${op} authors bluepriNNt primitives and has no meaning on the level-3 model "${id}"; target the parent bluepriNNt, or use add_element/update_field on the model`,
          },
        ],
      }
    }
    const mutRes = coreApplyMutation(model, op, opArgs)
    if (!mutRes.success) return mutRes
    await saveKnowledge(filePath, model)
    return { success: true, model, newPath: filePath }
  }

  return synthesizeAndExecuteChangeset(rootDir, id, op, opArgs)
}
