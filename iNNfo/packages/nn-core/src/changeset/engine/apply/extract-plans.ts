/** `extract_instance` plans (design A11). */
import { stat } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { subtreeOf } from '../../../index.js'
import { loadDeclarations } from '../domain-index.js'
import { parseTargetAddress } from '../change-args.js'
import { isInsideRoot, isSafeRelativeId } from '../path-guard.js'
import { loadKnowledge } from '../knowledge-io.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** A compact element becomes its own instance model; every check runs before any write. */
export async function planExtractions(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const {
    rootDir,
    csDoc,
    rejectPhase1,
    rejectProposal,
    blockedChanges,
    plannedConcepts,
    nodeIndex,
    extractPlans,
  } = ctx

  /** Extract changes grouped by source model: one source, one atomic migration set. */
  const extractsBySource = new Map<string, Set<string>>()
  for (const change of csDoc.changes) {
    if (change.op !== 'extract_instance') continue
    const key = parseTargetAddress(change.target).modelSlug.toLowerCase()
    const group = extractsBySource.get(key)
    if (group) group.add(change.id)
    else extractsBySource.set(key, new Set([change.id]))
  }
  for (const change of csDoc.changes) {
    if (change.op !== 'extract_instance') continue
    const blueprintName = String(change.blueprint_name ?? '')
    const blueprintUrl = String(change.blueprint_url ?? '')
    const toId = String(change.to ?? '').trim()
    const { modelSlug: sourceId, parts, error } = parseTargetAddress(change.target)
    const slug = (parts[0] ?? '').trim()
    if (
      error ||
      !sourceId ||
      !slug ||
      slug.includes('&') ||
      !isSafeRelativeId(sourceId) ||
      !isSafeRelativeId(toId)
    ) {
      return rejectProposal(
        'EXTRACT_INVALID_TARGET',
        change.target,
        `change "${change.id}": extract_instance needs a source element address (<compact-id>@<slug>) and a hierarchical "to" id`,
        change.id,
      )
    }
    const { index: domainIndex, pathOf } = await nodeIndex()
    const source = domainIndex.byId(sourceId)
    if (!source) {
      return rejectPhase1(
        'MODEL_NOT_FOUND',
        sourceId,
        `extract_instance source "${sourceId}" does not exist`,
      )
    }
    if (source.storage.kind !== 'compact') {
      return rejectProposal(
        'EXTRACT_REQUIRES_COMPACT',
        sourceId,
        `change "${change.id}": "${sourceId}" is an instance model; extract_instance migrates a compact element into an instance model`,
        change.id,
      )
    }
    const sourcePath = pathOf(sourceId)
    if (!sourcePath) {
      return rejectPhase1(
        'MODEL_NOT_FOUND',
        sourceId,
        `extract_instance source "${sourceId}" has no file`,
      )
    }
    const sourceModel = await loadKnowledge(sourcePath)
    const subtree = subtreeOf(sourceModel, slug)
    if (!subtree) {
      const held = [...sourceModel.elements.entries()]
        .flatMap(([, list]) => list.map((el) => el.slug))
        .filter((s): s is string => Boolean(s))
      return rejectProposal(
        'EXTRACT_ELEMENT_NOT_FOUND',
        change.target,
        `change "${change.id}": "${sourceId}" holds no element "${slug}" (slugs: ${held.join(', ') || 'none'})`,
        change.id,
      )
    }
    const declared = await loadDeclarations(rootDir, { name: blueprintName, url: blueprintUrl })
    if (!declared) {
      return rejectPhase1(
        'BLUEPRINT_UNRESOLVED',
        change.target,
        `change "${change.id}": bluepriNNt "${blueprintName}" could not be resolved from "${blueprintUrl}"`,
      )
    }
    const declaredStorage = [...declared].find(
      ([name]) => name.toLowerCase() === subtree.concept.toLowerCase(),
    )?.[1]
    const distributed = [...declared]
      .filter(([, storage]) => storage.mode === 'distributed')
      .map(([name]) => name)
    if (!declaredStorage || declaredStorage.mode !== 'distributed') {
      return rejectProposal(
        'EXTRACT_NOT_DISTRIBUTED',
        change.target,
        `change "${change.id}": "${subtree.concept}" is not a distributed concept of bluepriNNt "${blueprintName}"` +
          ` (distributed: ${distributed.join(', ') || 'none'}); only a distributed concept may become its own model`,
        change.id,
      )
    }
    const targetSlug = toId.split('/').pop() ?? ''
    if (targetSlug.toLowerCase() !== slug.toLowerCase()) {
      return rejectProposal(
        'EXTRACT_SLUG_MISMATCH',
        toId,
        `change "${change.id}": the extracted element "${slug}" must keep its slug, so "to" must end in "${slug}"`,
        change.id,
      )
    }
    const containerConcept = declaredStorage.container
    const containerId = toId.split('/').slice(0, -1).join('/')
    if (containerConcept && containerId) {
      const holder = domainIndex.byId(containerId)
      const planned = plannedConcepts.get(containerId.toLowerCase())
      const ok =
        planned !== undefined
          ? containerConcept === undefined ||
            planned.toLowerCase() === containerConcept.toLowerCase()
          : holder?.storage.kind === 'instance' &&
            holder.storage.concept.toLowerCase() === containerConcept.toLowerCase()
      if (!ok) {
        return rejectProposal(
          'CONTAINER_MISSING',
          toId,
          `change "${change.id}": container "${containerId}" is not an instance of ${containerConcept}; create the container model first`,
          change.id,
        )
      }
    }
    const placed = domainIndex.placementFor(subtree.concept, toId, blueprintName)
    if (!('folder' in placed)) {
      return rejectProposal(
        'EXTRACT_INVALID_TARGET',
        toId,
        `change "${change.id}": ${placed.message}`,
        change.id,
      )
    }
    const path = join(rootDir, placed.folder, placed.file)
    if (!isInsideRoot(rootDir, path)) {
      return rejectProposal(
        'EXTRACT_INVALID_TARGET',
        toId,
        `model id "${toId}" resolves outside the domain`,
        change.id,
      )
    }
    // An existing instance is a conflict, and it is the double-storage case the
    // registry is cleaned of with `remove_element`, never repaired by extract.
    const occupiedById =
      domainIndex.byId(toId) !== undefined ||
      (await stat(path).then(
        (s) => s.isFile(),
        () => false,
      ))
    // The destination folder is created by the extraction: if something already
    // claims it, the migration would write into a foreign folder.
    const occupiedFolder = await stat(dirname(path)).then(
      (s) => s.isDirectory(),
      () => false,
    )
    if (occupiedById || occupiedFolder) {
      const where = occupiedById
        ? `instance "${toId}" already exists`
        : `"${relative(rootDir, dirname(path)).replace(/\\/g, '/')}/" already exists`
      blockedChanges.set(change.id, {
        code: occupiedById ? 'MODEL_EXISTS' : 'EXTRACT_DESTINATION_OCCUPIED',
        message: `${occupiedById ? 'MODEL_EXISTS' : 'EXTRACT_DESTINATION_OCCUPIED'}: ${where}, so extracting into "${toId}" would write into it; remove the registry copy with remove_element instead`,
      })
      // A-14: extracts of one source are one atomic migration. If one of them
      // cannot land, none of them is attempted.
      for (const otherId of extractsBySource.get(sourceId.toLowerCase()) ?? []) {
        if (otherId === change.id) continue
        blockedChanges.set(otherId, {
          code: 'DEPENDS_ON_CONFLICTED_CHANGE',
          message: `DEPENDS_ON_CONFLICTED_CHANGE: change "${otherId}" extracts from "${sourceId}", whose extraction group conflicted on change "${change.id}"`,
        })
      }
      continue
    }
    extractPlans.set(change.id, {
      changeId: change.id,
      sourceId,
      slug,
      concept: subtree.concept,
      toId,
      blueprintName,
      blueprintUrl,
      folder: placed.folder,
      file: placed.file,
      path,
    })
    plannedConcepts.set(toId.toLowerCase(), subtree.concept)
  }
}
