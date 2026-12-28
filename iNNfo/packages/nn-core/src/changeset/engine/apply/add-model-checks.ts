/** `add_model` pre-checks: ids, ordering, bluepriNNt hydration and placement. */
import { existsSync } from 'node:fs'
import { join, isAbsolute } from 'node:path'
import { placementForDeclarations, instanceBasisOf } from '../../../index.js'
import { findUninstalledBlueprints, hydrateBlueprint } from '../spec.js'
import { parseSpecName, resolveBlueprintPackage } from '../../../resolver.js'
import { loadDeclarations } from '../domain-index.js'
import { canonicalizeTarget, modelIdAliases } from '../model-id.js'
import { isInsideRoot, isSafeRelativeId } from '../path-guard.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** A bluepriNNt name hydration can take: one path segment, no separators. */
const SIMPLE_BLUEPRINT_NAME = /^[\w.-]+$/

/** `business_V_0-2-0` → `business`; an unversioned name is returned as is. */
function blueprintBaseName(name: string): string {
  return parseSpecName(name).version ? name.slice(0, name.lastIndexOf('_V_')) : name
}

/**
 * Whether the domaiNN carries the bluepriNNt an `add_model` names: its declared local
 * spec file exists, or the domaiNN's own tiers resolve the name.
 */
async function carriesBlueprint(rootDir: string, name: unknown, url: unknown): Promise<boolean> {
  if (typeof url === 'string' && url !== '' && !/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    const local = isAbsolute(url) ? url : join(rootDir, url)
    if (isInsideRoot(rootDir, local) && existsSync(local)) return true
  }
  const full = String(name ?? '')
  if (!full) return true
  return (
    (await resolveBlueprintPackage(rootDir, full)) !== null ||
    (await resolveBlueprintPackage(rootDir, blueprintBaseName(full))) !== null
  )
}

/** Canonicalizes targets and checks `add_model` ids and duplicates. */
export async function checkAddModelIds(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { csDoc, rejectProposal, addModelIndex } = ctx

  // A new model is created under its canonical id (<name>_<blueprint>, no version token).
  // Later changes may address it by the id passed to add_model or by the canonical one;
  // both are rewritten in memory (like D11 below), so the sealed proposal text is untouched.
  const idAliases = modelIdAliases(csDoc.changes)
  for (const change of csDoc.changes) change.target = canonicalizeTarget(change.target, idAliases)
  for (const [index, change] of csDoc.changes.entries()) {
    if (change.op !== 'add_model') continue
    const key = change.target.toLowerCase()
    const hierarchical = typeof change.concept === 'string' && change.concept.trim() !== ''
    if (
      !isSafeRelativeId(change.target) ||
      (hierarchical ? change.target.includes('\\') : /[\\/]/.test(change.target))
    ) {
      return rejectProposal(
        'ADD_MODEL_INVALID_TARGET',
        change.target,
        `change "${change.id}" has an unsafe model id "${change.target}"`,
        change.id,
      )
    }
    if (addModelIndex.has(key)) {
      return rejectProposal(
        'ADD_MODEL_DUPLICATE',
        change.target,
        `more than one add_model change targets "${change.target}"`,
        change.id,
      )
    }
    addModelIndex.set(key, index)
  }
}

/** Hydrates the bluepriNNts an `add_model` needs that the domaiNN lacks. */
export async function hydrateBlueprints(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, dryRun, csDoc, rejectPhase1, hydratedBlueprints } = ctx

  // A model needs its bluepriNNt inside the domaiNN, which resolves only what it carries.
  // An add_model of a bluepriNNt the domaiNN does not carry hydrates it from the global
  // store first; one that is not installed refuses the changeset before anything is
  // written. A dry run checks the store but writes nothing.
  const toHydrate = new Set<string>()
  for (const change of csDoc.changes) {
    if (change.op !== 'add_model') continue
    const name = blueprintBaseName(String(change.blueprint_name ?? ''))
    if (!SIMPLE_BLUEPRINT_NAME.test(name) || toHydrate.has(name)) continue
    if (!(await carriesBlueprint(rootDir, change.blueprint_name, change.blueprint_url))) {
      toHydrate.add(name)
    }
  }
  if (toHydrate.size > 0) {
    const missing = await findUninstalledBlueprints([...toHydrate])
    if (missing.length > 0) {
      return rejectPhase1(
        'BLUEPRINT_NOT_INSTALLED',
        missing.map((m) => m.name).join(', '),
        `the domaiNN does not carry bluepriNNt(s) ${missing.map((m) => `"${m.name}"`).join(', ')} ` +
          'and the global store does not hold them; nothing was written. Install them with:\n' +
          missing.map((m) => `  ${m.installCommand}`).join('\n'),
      )
    }
    if (!dryRun) {
      for (const name of toHydrate) {
        try {
          const hydrated = await hydrateBlueprint(rootDir, name)
          hydratedBlueprints.push({ name, version: hydrated.version ?? '' })
        } catch (err) {
          const code = (err as { code?: unknown }).code
          return rejectPhase1(
            typeof code === 'string' ? code : 'BLUEPRINT_HYDRATION_FAILED',
            name,
            `could not hydrate bluepriNNt "${name}": ${(err as Error).message}`,
          )
        }
      }
    }
  }
}

/** Where each `add_model` writes. */
export async function planAddModels(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const {
    rootDir,
    csDoc,
    rejectPhase1,
    rejectProposal,
    addModelIndex,
    addModelPlans,
    plannedConcepts,
    nodeIndex,
  } = ctx

  for (const [index, change] of csDoc.changes.entries()) {
    if (change.op !== 'add_model') continue
    const concept = typeof change.concept === 'string' ? change.concept.trim() : ''
    if (!concept) continue
    const blueprintName = String(change.blueprint_name ?? '')
    const blueprintUrl = String(change.blueprint_url ?? '')
    const declared = await loadDeclarations(rootDir, { name: blueprintName, url: blueprintUrl })
    const declaredStorage = declared
      ? [...declared].find(([name]) => name.toLowerCase() === concept.toLowerCase())?.[1]
      : undefined
    const { index: domainIndex } = await nodeIndex()
    // The domain index learns a bluepriNNt's storage from the models that already use
    // it, so the first instance of a distributed concept is placed from the
    // declarations this change resolved itself.
    const placed =
      declared && declaredStorage?.mode === 'distributed'
        ? placementForDeclarations(declared, concept, change.target, blueprintName)
        : domainIndex.placementFor(concept, change.target, blueprintName)
    if (!('folder' in placed)) {
      // No declarations means the bluepriNNt itself never resolved: report that
      // cause (the same code and wording the load phase uses) rather than the
      // placement it prevented.
      if (!declared) {
        return rejectPhase1(
          'BLUEPRINT_UNRESOLVED',
          change.target,
          `change "${change.id}": bluepriNNt "${blueprintName}" could not be resolved from "${blueprintUrl}"`,
        )
      }
      if (!declaredStorage) {
        return rejectProposal(
          'ADD_MODEL_INVALID_TARGET',
          change.target,
          `change "${change.id}": bluepriNNt "${blueprintName}" declares no concept "${concept}"`,
          change.id,
        )
      }
      return rejectProposal(
        'ADD_MODEL_INVALID_TARGET',
        change.target,
        `change "${change.id}": ${placed.message}`,
        change.id,
      )
    }
    // A compact concept declared explicitly stays on the compact branch: its
    // target is a plain id and the file keeps the `kNNowledge/` name rules.
    if (placed.folder === 'kNNowledge/') continue
    const filePath = join(rootDir, placed.folder, placed.file)
    if (!isInsideRoot(rootDir, filePath)) {
      return rejectProposal(
        'ADD_MODEL_INVALID_TARGET',
        change.target,
        `model id "${change.target}" resolves outside the domain`,
        change.id,
      )
    }
    const segments = change.target.split('/')
    const slug = segments[segments.length - 1]!
    const containerId = segments.slice(0, -1).join('/')
    if (containerId) {
      const containerConcept = declaredStorage?.container
      const createdAt = addModelIndex.get(containerId.toLowerCase())
      const holderConcept = plannedConcepts.get(containerId.toLowerCase())
      const holder = createdAt === undefined ? domainIndex.byId(containerId) : undefined
      if (createdAt !== undefined && createdAt > index) {
        return rejectProposal(
          'ADD_MODEL_ORDER',
          change.target,
          `change "${change.id}" targets container "${containerId}" before the add_model change that creates it`,
          change.id,
        )
      }
      const holderIsContainer =
        holderConcept !== undefined
          ? containerConcept === undefined ||
            holderConcept.toLowerCase() === containerConcept.toLowerCase()
          : holder?.storage.kind === 'instance' &&
            (containerConcept === undefined ||
              holder.storage.concept.toLowerCase() === containerConcept.toLowerCase())
      if (!holderIsContainer) {
        const expected = containerConcept
          ? `an instance of ${containerConcept}`
          : 'an instance model'
        return rejectProposal(
          'CONTAINER_MISSING',
          change.target,
          `change "${change.id}": container "${containerId}" is not ${expected}; create the container model first`,
          change.id,
        )
      }
    }
    // A concept another distributed concept is placed inside is the scope document
    // of that level: it is born declaring itself (`scope: true`), with its root
    // element and none of its own level's values, so its subtree resolves through it.
    // The declarations are the ones this change resolved for its placement above;
    // no reading of the domain is needed, and `undefined` means a plain instance.
    const basis = declared ? instanceBasisOf(concept, declared) : { kind: 'instance' as const }
    addModelPlans.set(change.id, {
      folder: placed.folder,
      file: placed.file,
      path: filePath,
      root: {
        concept,
        slug,
        ...(change.name ? { name: change.name } : {}),
        ...(basis.kind === 'registry' ? { scope: basis.scope } : {}),
      },
    })
    plannedConcepts.set(change.target.toLowerCase(), concept)
  }
}
