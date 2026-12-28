/** Apply the clean subset to the loaded models, in memory. */
import {
  parseKnowledge,
  applyMutation as coreApplyMutation,
  resolveBlueprintSchema,
  isBumpLevel,
  BUMP_LEVELS,
  scaffoldKnowledgeDocument,
  seedExtractedModel,
  writeOperationOf,
  isModelClosed,
} from '../../../index.js'
import { resolveBlueprintWithCache, normalizeId } from '../spec.js'
import { findElementInModel, mutationArgsForChange, parseTargetAddress } from '../change-args.js'
import { isNonMutating } from './non-mutating.js'
import { writeScopesFor, schemaFor, writePolicyRejection } from './policy.js'
import type { ParsedKnowledge, BlueprintSchema, ChangeItem, BumpLevel } from '../../../index.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

const isEmptyValue = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && value.trim() === '') ||
  (Array.isArray(value) && value.length === 0)

/**
 * True when an update only writes values the element does not have yet: the
 * fields an `update_field` or `set_fields` sets are all empty, or the text an
 * `update_element_text` sets is empty. Anything else (a rename, an overwrite) is
 * a real update.
 */
function writesOnlyEmptyValues(change: ChangeItem, element: Record<string, any>): boolean {
  const fields = (element.fields ?? {}) as Record<string, unknown>
  if (change.op === 'update_field') {
    const field = change.target.slice(change.target.lastIndexOf('&') + 1).trim()
    return change.target.includes('&') && field !== '' && isEmptyValue(fields[field])
  }
  if (change.op === 'set_fields') {
    let keys: string[]
    try {
      keys = Object.keys(JSON.parse(String(change.to ?? '')) as Record<string, unknown>)
    } catch {
      return false
    }
    return keys.length > 0 && keys.every((key) => isEmptyValue(fields[key]))
  }
  if (change.op === 'update_element_text') return isEmptyValue(element.description)
  return false
}

/** The concepts that have at least one instance in a model. */
function conceptsIn(model: ParsedKnowledge): string[] {
  return [...model.elements.entries()]
    .filter(([, list]) => list.length > 0)
    .map(([concept]) => concept)
}

/**
 * Preconditions of the model-level maintenance changes (`bump_version`, `freeze_slugs`, `close_model`):
 * they target a Level-3 kNNowledge model, never the unversioned lineage record, and a
 * bump names a valid level.
 */
function maintenanceChangeProblem(
  change: ChangeItem,
  model: ParsedKnowledge,
  createdInThisApply = false,
): { code: string; message: string } | null {
  if (change.op === 'bump_version' && createdInThisApply) {
    return {
      code: 'BUMP_ON_CREATED_MODEL',
      message:
        'a model created by add_model in the same changeset is not bumped; set its initial knowledge_version on add_model',
    }
  }
  if (model.frontmatter.level !== 3) {
    return { code: 'LEVEL3_ONLY', message: `${change.op} applies to a level-3 model only` }
  }
  if (change.op === 'bump_version') {
    const parent = model.frontmatter.parent_spec as { name?: string } | undefined
    if (!isBumpLevel(change.to)) {
      return {
        code: 'INVALID_BUMP_LEVEL',
        message: `bump_version needs "to" to be one of ${BUMP_LEVELS.join(', ')}; got "${change.to ?? ''}"`,
      }
    }
  }
  return null
}

function hasUnfrozenElements(model: ParsedKnowledge): boolean {
  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) if (!el.slugExplicit) return true
  }
  return false
}

/** Runs every clean change and annotates its resolution. */
export async function applyMutations(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const {
    rootDir,
    recordRejection,
    rejectPhase1,
    rejectProposal,
    extractPlans,
    sourceMovePlans,
    movePlans,
    removePlans,
    loadedModels,
    slugResolution,
    matrixCascades,
    cleanSubset,
  } = ctx

  // Apply mutations for clean subset in memory
  for (const change of cleanSubset) {
    if (isNonMutating(change.op)) {
      if (change.op === 'review_gate') {
        change.status = 'applied'
        change.resolution = `Recorded verdict "${String(change.verdict ?? '')}" for gate "${String(change.gate ?? '')}"`
      } else if (change.op === 'accept_warnings') {
        change.status = 'applied'
        change.resolution = `Accepted provenance warnings (${(change.codes ?? []).join(', ')}) for "${change.target}"`
      }
      continue
    }
    if (change.op === 'produce_artifact') {
      change.status = 'applied'
      change.resolution = `Recorded artifact ${change.target}`
      continue
    }
    // A recorded source move carries its own mutation: Phase 2 renames the file
    // inside the same rollback, so the register and the filesystem never disagree.
    if (change.op === 'move_source') {
      const plan = sourceMovePlans.get(change.id)
      if (!plan) {
        return rejectPhase1(
          'MOVE_SOURCE_INVALID_TARGET',
          change.target,
          `change "${change.id}" has no move plan`,
        )
      }
      change.status = 'applied'
      change.resolution = `Moved source "${plan.from}" to "${plan.to}"`
      continue
    }
    const { modelSlug, parts, remainder } = parseTargetAddress(change.target)
    const entry = loadedModels.get(modelSlug.toLowerCase())
    if (!entry) continue

    // A closed model accepts nothing after its closing event, whatever its write
    // policy, including a second close.
    if (
      (writeOperationOf(change.op) !== null || change.op === 'close_model') &&
      isModelClosed(entry.model.frontmatter as Record<string, unknown>)
    ) {
      return recordRejection(
        [
          {
            path: change.target,
            message: `MODEL_CLOSED: model "${entry.modelSlug}" has a closing event; "${change.op}" cannot write to it`,
            code: 'MODEL_CLOSED',
          },
        ],
        change.id,
      )
    }

    // Write policy on whole models: a removal removes every instance the model
    // holds, a move updates their address, an extraction removes the element
    // from this model.
    if (
      change.op === 'move_model' ||
      change.op === 'remove_model' ||
      change.op === 'extract_instance'
    ) {
      const extracted =
        change.op === 'extract_instance' ? extractPlans.get(change.id)?.concept : undefined
      const rejected = await writePolicyRejection(ctx, {
        change,
        concepts:
          change.op === 'extract_instance'
            ? extracted
              ? [extracted]
              : []
            : conceptsIn(entry.model),
        schema: await schemaFor(rootDir, entry),
        blueprintPolicy: entry.blueprintWritePolicy,
        blueprintUnresolved: entry.blueprintUnresolved,
        scopes: writeScopesFor(entry),
        modelSlug: entry.modelSlug,
      })
      if (rejected) return rejected
    }

    // A move carries no element mutation: the slug rewrite (if any) ran at load,
    // and Phase 2 relocates the folder and file inside the atomic persist.
    if (change.op === 'move_model') {
      const plan = movePlans.get(change.id)
      if (!plan) {
        return rejectPhase1(
          'MOVE_INVALID_TARGET',
          change.target,
          `change "${change.id}" has no move plan`,
        )
      }
      change.status = 'applied'
      change.resolution = `Moved model "${plan.fromId}" to "${plan.toId}"`
      continue
    }

    // A removal carries no element mutation: the record is the change itself and
    // the file disappears inside Phase 2's atomic persistence.
    if (change.op === 'remove_model') {
      const plan = removePlans.get(change.id)
      if (!plan) {
        return rejectPhase1(
          'REMOVE_INVALID_TARGET',
          change.target,
          `change "${change.id}" has no removal plan`,
        )
      }
      entry.removed = true
      change.status = 'applied'
      change.resolution = `Removed model "${plan.id}"`
      continue
    }

    // `extract_instance` (design A11): cut the subtree out of the source and
    // write it as a new instance model through the S6a skeleton. The source is
    // mutated (bumped once); the new model records only its result version.
    if (change.op === 'extract_instance') {
      const plan = extractPlans.get(change.id)
      if (!plan) {
        return rejectPhase1(
          'EXTRACT_INVALID_TARGET',
          change.target,
          `change "${change.id}" has no extract plan`,
        )
      }
      const mutRes = coreApplyMutation(entry.model, 'extract_instance', {
        elementName: plan.slug,
        conceptName: plan.concept,
      })
      const subtree = mutRes.extracted
      if (!mutRes.success || !subtree) {
        return recordRejection(
          (mutRes.errors ?? [{ path: '', message: `extract_instance "${plan.slug}" failed` }]).map(
            (e) => ({
              ...e,
              code: 'MUTATION_FAILED',
            }),
          ),
          change.id,
          mutRes.warnings,
        )
      }
      let extractedBlueprint: Awaited<ReturnType<typeof resolveBlueprintWithCache>> | null = null
      try {
        extractedBlueprint = await resolveBlueprintWithCache(
          rootDir,
          plan.blueprintUrl,
          plan.blueprintName,
        )
      } catch {
        extractedBlueprint = null
      }
      if (!extractedBlueprint?.template) {
        return rejectPhase1(
          'BLUEPRINT_UNRESOLVED',
          change.to ?? '',
          `change "${change.id}": bluepriNNt "${plan.blueprintName}" could not be resolved from "${plan.blueprintUrl}"`,
        )
      }
      const composed = resolveBlueprintSchema(
        extractedBlueprint.template.rawContent,
        extractedBlueprint.resolveInclude,
      )
      if (composed.errors.length > 0) {
        return rejectPhase1(
          'BLUEPRINT_INVALID',
          change.to ?? '',
          `change "${change.id}": bluepriNNt "${plan.blueprintName}" does not compose: ${composed.errors
            .map((e) => `${e.path}: ${e.message}`)
            .join('; ')}`,
        )
      }
      const rootNode = subtree.elements[0]!.node
      const content = scaffoldKnowledgeDocument({
        id: normalizeId(plan.toId),
        blueprintName: plan.blueprintName,
        blueprintUrl: plan.blueprintUrl,
        title: change.name ?? rootNode.name,
        knowledgeVersion: change.knowledge_version,
        schema: composed.schema,
        blueprintFrontmatter: extractedBlueprint.template.frontmatter as unknown as Record<
          string,
          unknown
        >,
        root: {
          concept: plan.concept,
          slug: plan.slug,
          ...(change.name ? { name: change.name } : { name: rootNode.name }),
        },
      })
      const created = parseKnowledge(content)
      // The extracted element IS the instance root, and its descendants
      // replace the skeleton's placeholders: values and citations travel
      // untouched, nothing is re-recorded.
      seedExtractedModel(created, subtree)
      const initialVersion = String(created.frontmatter.knowledge_version ?? 'V_0-1-0')
      entry.mutated = true
      loadedModels.set(plan.toId.toLowerCase(), {
        modelSlug: plan.toId,
        filePath: plan.path,
        model: created,
        baseVersion: initialVersion,
        nextVersion: initialVersion,
        mutated: true,
        created: true,
        schema: composed.schema,
      })
      change.status = 'applied'
      change.resolution = `Extracted "${plan.slug}" from "${plan.sourceId}" into "${plan.toId}"`
      change.extracted_slugs = [...subtree.slugs]
      continue
    }

    if (
      change.op === 'bump_version' ||
      change.op === 'freeze_slugs' ||
      change.op === 'close_model'
    ) {
      const problem = maintenanceChangeProblem(change, entry.model, entry.created)
      if (problem)
        return rejectProposal(
          problem.code,
          change.target,
          `change "${change.id}": ${problem.message}`,
          change.id,
        )
    }

    // Freezing a fully frozen model changes nothing: an applied no-op that must not
    // mark the model touched (and so must not burn a version).
    if (change.op === 'freeze_slugs' && !hasUnfrozenElements(entry.model)) {
      change.status = 'applied'
      change.resolution = 'Slugs already frozen; nothing to do'
      continue
    }

    entry.mutated = true

    if (change.op === 'add_model') {
      // The document was created and registered in the load phase above.
      change.status = 'applied'
      change.resolution = `Created model "${change.target}"`
      continue
    }

    if (change.op === 'bump_version') {
      // The bump is applied once per model below, to the highest requested level.
      const level = change.to as BumpLevel
      const rank = (l: BumpLevel | undefined): number => (l ? BUMP_LEVELS.indexOf(l) + 1 : 0)
      if (rank(level) > rank(entry.bumpLevel)) entry.bumpLevel = level
      change.status = 'applied'
      change.resolution = `Bumped knowledge_version (${level})`
      continue
    }

    // The resolved bluepriNNt schema is passed to the mutation so a concept the
    // bluepriNNt does not declare is rejected when the mutation runs, not only by the
    // post-mutation validation. An add_element cannot be checked without it.
    let renameSchema: BlueprintSchema | undefined
    if (
      change.op === 'rename_element' ||
      change.op === 'add_element' ||
      change.op === 'update_field' ||
      change.op === 'update_concept_field'
    ) {
      renameSchema = await schemaFor(rootDir, entry)
      if (!renameSchema && change.op === 'add_element') {
        // A file that names no bluepriNNt at all (a plain overlay such as
        // `model-catalog_NN.md`) is not an unresolved one: say what is missing (UP-10).
        const spec = entry.model.frontmatter.parent_spec as { name?: unknown } | undefined
        if (!spec || typeof spec !== 'object' || !spec.name) {
          return rejectPhase1(
            'MODEL_WITHOUT_BLUEPRINT',
            change.target,
            `change "${change.id}": "${entry.modelSlug}" declares no bluepriNNt (its frontmatter has no parent_spec), so an element cannot be added through a changeset; give it frontmatter with parent_spec (name and url of its bluepriNNt), or edit the plain file directly`,
          )
        }
        return rejectPhase1(
          'BLUEPRINT_UNRESOLVED',
          change.target,
          `change "${change.id}": the bluepriNNt of model "${entry.modelSlug}" could not be resolved, so the concept cannot be checked`,
        )
      }
    }

    const mutationArgs = mutationArgsForChange(change, entry.model, renameSchema)
    // An add_element writes its initial fields (`to`) in the same mutation, so the
    // element and its values are one change (and one write for an append-only concept).
    if (change.op === 'add_element' && change.to !== undefined) mutationArgs.to = change.to
    // A change that addresses an element already carrying its explicit slug fills
    // that element (the batch resolver decided it): the mutation merges, never appends.
    if (change.op === 'add_element' && slugResolution.mergedSlugs.has(change.id)) {
      mutationArgs.merge = true
    }

    // Write policy (write-policy): the concept's declaration, its bluepriNNt default and
    // the domaiNN chain decide which kinds of write the concept's instances accept.
    const writeOperation = writeOperationOf(change.op)
    if (writeOperation !== null) {
      const policySchema = renameSchema ?? (await schemaFor(rootDir, entry))
      const elementIdent =
        String(mutationArgs.elementName ?? '') ||
        parseTargetAddress(change.target).remainder.split('&')[0].trim()
      const found = findElementInModel(
        entry.model,
        String(mutationArgs.conceptName ?? '') || undefined,
        elementIdent,
      )
      const conceptName = String(mutationArgs.conceptName ?? '') || found?.concept || ''
      // Filling a value that is still empty writes something new, so it is checked
      // as an add: an append-only instance is written once, never overwritten.
      const fillsEmpty =
        writeOperation === 'update' &&
        found !== null &&
        writesOnlyEmptyValues(change, found.element)
      const rejected = await writePolicyRejection(ctx, {
        change: fillsEmpty ? { ...change, op: 'add_element' } : change,
        concepts: conceptName ? [conceptName] : [],
        schema: policySchema,
        blueprintPolicy: entry.blueprintWritePolicy,
        blueprintUnresolved: entry.blueprintUnresolved,
        scopes: writeScopesFor(entry),
        modelSlug: entry.modelSlug,
      })
      if (rejected) return rejected
    }

    const mutRes = coreApplyMutation(entry.model, change.op, mutationArgs, renameSchema)
    if (!mutRes.success) {
      return recordRejection(
        (mutRes.errors ?? []).map((e) => ({ ...e, code: 'MUTATION_FAILED' })),
        change.id,
        mutRes.warnings,
      )
    }

    // Record successful resolution annotation
    change.status = 'applied'
    if (change.op === 'remove_element') {
      const cascadedCount = mutRes.cascadedMatrixCells ?? matrixCascades.get(change.id)?.length ?? 0
      change.resolution =
        cascadedCount > 0
          ? `Removed element and cascaded ${cascadedCount} matrix cell(s)`
          : 'Removed element successfully'
    } else if (change.op === 'remove_matrix' && mutRes.droppedCells?.length) {
      // The loss was stated in the change (`to` = the reason); the resolution names
      // every discarded cell so the recorded changeset says exactly what went.
      change.resolution = `Removed matrix and discarded ${mutRes.droppedCells.length} valued cell(s): ${mutRes.droppedCells
        .map((c) => `${c.concept || '?'}.${c.element}.${c.column} = ${c.value}`)
        .join('; ')}`
    } else {
      change.resolution = 'Applied successfully'
    }

    // D20 removed: apply no longer writes a companion citation on the model (the change
    // is the only provenance). `add_element` still records the resolved slug.
    if (change.op === 'add_element') {
      const conceptName = (mutationArgs.conceptName as string) || change.concept
      if (conceptName) {
        const list = entry.model.elements.get(conceptName)
        if (list && list.length > 0) {
          // A merge keeps the slug the batch resolver assigned (the existing
          // element's own); only a fresh append needs it read back from the tail.
          if (!change.resolved_slug) {
            const addedEl = list[list.length - 1]
            if (addedEl.slug) {
              change.resolved_slug = addedEl.slug
            }
          }
        }
      }
    }
  }
}
