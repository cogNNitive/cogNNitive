/** Phase 1 load: create or read every model the changeset touches. */
import { basename, join } from 'node:path'
import {
  parseKnowledge,
  resolveBlueprintSchema,
  displayStem,
  scaffoldKnowledgeDocument,
  fileLocalDiagnostics,
  canonicalUnitModelId,
  slugify,
  WRITE_POLICY_KEY,
  loadChangeLog,
  touchedModels,
} from '../../../index.js'
import { findKnowledgeFile, resolveBlueprintWithCache, normalizeId, ModelIdError } from '../spec.js'
import { parseTargetAddress } from '../change-args.js'
import { isInsideRoot } from '../path-guard.js'
import { loadKnowledge } from '../knowledge-io.js'
import { computeNewVersion } from './versions.js'
import { writeScopesAt, writePolicyRejection } from './policy.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** Fills `loadedModels`, scaffolding the models `add_model` creates. */
export async function loadTouchedModels(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const {
    rootDir,
    relChangesetPath,
    csDoc,
    recordRejection,
    rejectPhase1,
    existingAddModelIds,
    addModelPlans,
    nodeIndex,
    movePlans,
    loadedModels,
  } = ctx

  for (const change of csDoc.changes) {
    if (change.op === 'comment' || change.op === 'produce_artifact' || change.op === 'move_source')
      continue
    const { modelSlug } = parseTargetAddress(change.target)
    if (!modelSlug) continue
    // A model whose add_model conflicted is never loaded: nothing may touch it.
    if (existingAddModelIds.has(modelSlug.toLowerCase())) continue

    // `accept_warnings` never mutates a model file: it is valid on open, closed,
    // and missing-file models (`MODEL_WITHOUT_FILE`) as long as the model exists on
    // disk or is touched by the change log (or created earlier in this changeset).
    if (change.op === 'accept_warnings') {
      const canonicalTarget = canonicalUnitModelId(modelSlug).toLowerCase()
      if (!loadedModels.has(modelSlug.toLowerCase())) {
        let foundFile: string | null = null
        try {
          foundFile = await findKnowledgeFile(rootDir, modelSlug)
        } catch (err) {
          if (err instanceof ModelIdError) {
            return recordRejection(
              [{ path: change.target, message: err.message, code: err.code }],
              change.id,
            )
          }
          throw err
        }
        if (!foundFile) {
          const touched = touchedModels(loadChangeLog(rootDir))
          const inLog = [...touched.keys()].some(
            (id) => canonicalUnitModelId(id).toLowerCase() === canonicalTarget,
          )
          if (!inLog) {
            return rejectPhase1('MODEL_NOT_FOUND', change.target, `Model not found: ${modelSlug}`)
          }
        }
      }
      continue
    }

    if (change.op === 'add_model') {
      const cleanId = normalizeId(change.target)
      const plan = addModelPlans.get(change.id)
      const blueprintName = change.blueprint_name as string
      const blueprintUrl = change.blueprint_url as string
      let resolvedBlueprint: Awaited<ReturnType<typeof resolveBlueprintWithCache>> | null = null
      let resolveFailure = ''
      try {
        resolvedBlueprint = await resolveBlueprintWithCache(rootDir, blueprintUrl, blueprintName)
      } catch (err) {
        resolveFailure = err instanceof Error ? err.message : String(err)
      }
      if (!resolvedBlueprint?.template) {
        const detail = resolveFailure ? ` (${resolveFailure})` : ''
        return rejectPhase1(
          'BLUEPRINT_UNRESOLVED',
          change.target,
          `change "${change.id}": bluepriNNt "${blueprintName}" could not be resolved from "${blueprintUrl}"${detail}`,
        )
      }
      const composed = resolveBlueprintSchema(
        resolvedBlueprint.template.rawContent,
        resolvedBlueprint.resolveInclude,
      )
      if (composed.errors.length > 0) {
        const detail = composed.errors.map((e) => `${e.path}: ${e.message}`).join('; ')
        return rejectPhase1(
          'BLUEPRINT_INVALID',
          change.target,
          `change "${change.id}": bluepriNNt "${blueprintName}" does not compose: ${detail}`,
        )
      }
      // A distributed instance model is the addition of its root element.
      if (plan?.root) {
        const rejected = await writePolicyRejection(ctx, {
          change,
          concepts: [plan.root.concept],
          schema: composed.schema,
          blueprintPolicy: (
            resolvedBlueprint.template.frontmatter as unknown as Record<string, unknown>
          )?.[WRITE_POLICY_KEY],
          scopes: writeScopesAt(plan.path),
          modelSlug: cleanId,
        })
        if (rejected) return rejected
      }
      // A model no plan placed is a compact document: the scaffold declares one
      // section per concept. A concept stored as its own model may not appear there
      // (check_domain refuses it as DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL), so the
      // change is refused instead, before anything is written.
      // A compact concept named explicitly (`Video Defaults`) is the only concept the
      // scaffold seeds (UP-04), so only it is checked.
      const namedConcept =
        typeof change.concept === 'string' && change.concept.trim()
          ? composed.schema.concepts.find(
              (c) => c.name.toLowerCase() === String(change.concept).trim().toLowerCase(),
            )
          : undefined
      const compactConcept =
        !plan && namedConcept && namedConcept.storage?.mode !== 'distributed'
          ? namedConcept.name
          : undefined
      if (!plan) {
        const found = fileLocalDiagnostics(
          {
            path: `kNNowledge/${cleanId}_NN.md`,
            frontmatter: {},
            elements: composed.schema.concepts
              .filter((c) => c.type !== 'text')
              .filter((c) => compactConcept === undefined || c.name === compactConcept)
              .map((c) => ({ concept: c.name, slug: slugify(`Example ${c.name}`) })),
          },
          new Map(
            composed.schema.concepts.flatMap((c) => (c.storage ? [[c.name, c.storage]] : [])),
          ),
        ).find(
          (d) =>
            d.severity === 'error' &&
            (d.code === 'MIXED_INSTANCE_MODEL' ||
              d.code === 'DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL'),
        )
        if (found) {
          const distributed = composed.schema.concepts
            .filter((c) => c.storage?.mode === 'distributed')
            .map((c) => `${c.name} (${c.storage?.placement ?? 'no placement'})`)
          // The code and wording are the ones check_domain reports for that file, so the
          // refusal reads the same before and after the model would have existed.
          return recordRejection(
            [
              {
                path: change.target,
                message:
                  `${found.message}; name the concept to instantiate with "concept" so the model ` +
                  `is an instance of it (distributed: ${distributed.join(', ')})`,
                code: found.code,
              },
            ],
            undefined,
            undefined,
            false,
          )
        }
      }
      const content = scaffoldKnowledgeDocument({
        id: cleanId,
        blueprintName,
        blueprintUrl,
        title: change.name,
        knowledgeVersion: change.knowledge_version,
        schema: composed.schema,
        blueprintFrontmatter: resolvedBlueprint.template.frontmatter as unknown as Record<
          string,
          unknown
        >,
        ...(plan?.root ? { root: plan.root } : {}),
        ...(compactConcept ? { concept: compactConcept } : {}),
      })
      const filePath = plan ? plan.path : join(rootDir, 'kNNowledge', `${cleanId}_NN.md`)
      if (!isInsideRoot(rootDir, filePath)) {
        return rejectPhase1(
          'ADD_MODEL_INVALID_TARGET',
          change.target,
          `model id "${change.target}" resolves outside the domain`,
        )
      }
      const created = parseKnowledge(content)
      const initialVersion = String(created.frontmatter.knowledge_version ?? 'V_0-1-0')
      loadedModels.set(modelSlug.toLowerCase(), {
        modelSlug,
        filePath,
        model: created,
        baseVersion: initialVersion,
        nextVersion: initialVersion,
        mutated: true,
        created: true,
        schema: composed.schema,
      })
      continue
    }

    if (!loadedModels.has(modelSlug.toLowerCase())) {
      let modelFile: string | null = null
      try {
        modelFile = await findKnowledgeFile(rootDir, modelSlug)
      } catch (err) {
        if (err instanceof ModelIdError) {
          return {
            success: false,
            changesetPath: relChangesetPath,
            status: 'rejected',
            models: {},
            appliedCount: 0,
            errors: [{ path: change.target, message: err.message }],
          }
        }
        throw err
      }
      if (!modelFile) {
        // A target model part that does not resolve is reported with the ids that
        // share its last segment, and a filename stem is named as the removed form
        // it is (changeset-document-model): neither is ever guessed.
        const { index: di } = await nodeIndex()
        const stem = di.models.find((m) => displayStem(basename(m.path)) === modelSlug)
        if (stem) {
          return {
            success: false,
            changesetPath: relChangesetPath,
            status: 'rejected',
            models: {},
            appliedCount: 0,
            errors: [
              {
                path: change.target,
                message: `MODEL_ADDRESSED_BY_STEM: "${modelSlug}" is a filename stem, not a model id; address "${stem.id}" instead`,
                code: 'MODEL_ADDRESSED_BY_STEM',
              },
            ],
          }
        }
        const last = modelSlug.split('/').pop()
        const candidates = di.models
          .filter((m) => m.id !== modelSlug && m.id.split('/').pop() === last)
          .map((m) => m.id)
        const hint =
          candidates.length > 0
            ? `; no model has that id (candidates: ${candidates.join(', ')})`
            : ''
        return {
          success: false,
          changesetPath: relChangesetPath,
          status: 'rejected',
          models: {},
          appliedCount: 0,
          errors: [{ path: change.target, message: `Model not found: ${modelSlug}${hint}` }],
        }
      }
      const model = await loadKnowledge(modelFile)
      const parentName = (model.frontmatter.parent_spec as { name?: string } | undefined)?.name
      const baseVersion = String(
        model.frontmatter.knowledge_version ?? model.frontmatter.blueprint_version ?? 'V_0-1-0',
      )
      const nextVer = computeNewVersion(baseVersion, { bump: 'patch' })
      const nextVersion = nextVer ? nextVer.version : 'V_0-1-1'

      // A move that changes the slug is the only sanctioned slug change: the
      // instance slug IS the id, so the root element moves with it (design A10).
      const movePlan = [...movePlans.values()].find((plan) => plan.fromId === modelSlug)
      let movedBody = false
      if (movePlan) {
        const oldSlug = movePlan.fromId.split('/').pop() ?? ''
        const newSlug = movePlan.toId.split('/').pop() ?? ''
        if (oldSlug !== newSlug) {
          const rootElements = model.elements.get(movePlan.concept) ?? []
          for (const element of rootElements) {
            if (element.slug !== oldSlug) continue
            element.slug = newSlug
            element.slugExplicit = true
            movedBody = true
          }
          const documentSlug = model.frontmatter.knowledge_slug
          if (typeof documentSlug === 'string' && documentSlug === oldSlug) {
            model.frontmatter.knowledge_slug = newSlug
            movedBody = true
          }
        }
      }

      loadedModels.set(modelSlug.toLowerCase(), {
        modelSlug,
        filePath: modelFile,
        model,
        baseVersion,
        nextVersion,
        mutated: movedBody,
        created: false,
        ...(movePlan ? { movedTo: movePlan.toId, plannedPath: movePlan.toPath } : {}),
      })
    }
  }
}
