/** `move_model` plans (design A10). */
import { stat } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { loadDeclarations } from '../domain-index.js'
import { isInsideRoot, isSafeRelativeId } from '../path-guard.js'
import { loadKnowledge } from '../knowledge-io.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** Every check runs before any write; nothing is touched here. */
export async function planMoves(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, csDoc, rejectPhase1, rejectProposal, nodeIndex, movePlans } = ctx

  for (const change of csDoc.changes) {
    if (change.op !== 'move_model') continue
    const fromId = change.target.trim()
    const toId = String(change.to ?? '').trim()
    if (!isSafeRelativeId(fromId) || !isSafeRelativeId(toId)) {
      return rejectProposal(
        'MOVE_INVALID_TARGET',
        change.target,
        `change "${change.id}" carries an unsafe model id`,
        change.id,
      )
    }
    const { index: domainIndex, pathOf } = await nodeIndex()
    const from = domainIndex.byId(fromId)
    if (!from) {
      return rejectPhase1('MODEL_NOT_FOUND', fromId, `move_model target "${fromId}" does not exist`)
    }
    const fromStorage = from.storage
    if (fromStorage.kind !== 'instance') {
      return rejectProposal(
        'MOVE_REQUIRES_INSTANCE',
        fromId,
        `change "${change.id}": "${fromId}" is a compact model; move_model moves an instance model only`,
        change.id,
      )
    }
    const concept = fromStorage.concept
    if (domainIndex.byId(toId)) {
      return rejectPhase1(
        'MODEL_EXISTS',
        toId,
        `MODEL_EXISTS: moving "${fromId}" to "${toId}" would overwrite the model that already carries that id`,
      )
    }
    const fromPath = pathOf(fromId)
    if (!fromPath) {
      return rejectPhase1('MODEL_NOT_FOUND', fromId, `move_model target "${fromId}" has no file`)
    }
    const oldModel = await loadKnowledge(fromPath)
    const parent = oldModel.frontmatter.parent_spec as { name?: string; url?: string } | undefined
    const declarations = parent?.name
      ? await loadDeclarations(rootDir, { name: parent.name, url: parent.url })
      : null
    const storage = declarations
      ? [...declarations].find(([name]) => name.toLowerCase() === concept.toLowerCase())?.[1]
      : undefined
    const containerConcept = storage?.container
    const segments = toId.split('/')
    if (containerConcept) {
      const holder = segments.length === 2 ? domainIndex.byId(segments[0]!) : undefined
      if (
        !holder ||
        holder.storage.kind !== 'instance' ||
        holder.storage.concept.toLowerCase() !== containerConcept.toLowerCase()
      ) {
        return rejectPhase1(
          'CONTAINER_MISSING',
          toId,
          `CONTAINER_MISSING: container "${segments[0] ?? ''}" is not an instance of ${containerConcept}; create the container model first`,
        )
      }
    }
    // The index resolves declarations by the pinned bluepriNNt NAME, which keeps its
    // version token (`TestLab_V_0-1-0`); a version-less name resolves empty.
    const blueprintName = parent?.name ?? from.blueprint.name
    const placed = domainIndex.placementFor(concept, toId, blueprintName)
    if (!('folder' in placed)) {
      return rejectProposal(
        'MOVE_INVALID_TARGET',
        toId,
        `change "${change.id}": ${placed.message}`,
        change.id,
      )
    }
    const toPath = join(rootDir, placed.folder, placed.file)
    if (!isInsideRoot(rootDir, toPath)) {
      return rejectProposal(
        'MOVE_INVALID_TARGET',
        toId,
        `model id "${toId}" resolves outside the domain`,
        change.id,
      )
    }
    const fromDir = dirname(fromPath)
    const toDir = dirname(toPath)
    if (toDir !== fromDir) {
      if (
        await stat(toDir).then(
          () => true,
          () => false,
        )
      ) {
        return rejectPhase1(
          'MOVE_DESTINATION_OCCUPIED',
          toId,
          `moving "${fromId}" to "${toId}" would write into "${relative(rootDir, toDir)}", which already exists`,
        )
      }
    } else if (
      toPath !== fromPath &&
      (await stat(toPath).then(
        () => true,
        () => false,
      ))
    ) {
      return rejectPhase1('MODEL_EXISTS', toId, `MODEL_EXISTS: "${toId}" already has a file`)
    }
    movePlans.set(change.id, {
      changeId: change.id,
      fromId,
      toId,
      concept: concept,
      blueprintName,
      fromPath,
      toPath,
    })
  }
}
