/**
 * The domain index (design A5, A8, A12): the single source of model ids,
 * address resolution, collections and layout diagnostics. Pure and browser-safe;
 * plain data in, one resolver port for the declared storage of a bluepriNNt.
 */

import {
  formatAddress,
  isAddressError,
  parseAddress,
  type Address,
  type ModelId,
  type Unit,
} from '../address/index.js'
import { RESERVED_HEAD } from '../address/grammar.js'
import { blueprintNameOf, roleOf } from '../naming/contract.js'
import type { ConceptStorage } from '../schema/storage.js'
import {
  basenameOf,
  byText,
  classifyModel,
  idOf,
  parentSpecOf,
  type Classification,
} from './classify.js'
import {
  buildRules,
  expectedFolder,
  layoutDiagnostic,
  localDiagnostics,
  matrixHygieneDiagnostics,
  placementFor as placementForRules,
  type PlacementRules,
} from './placement.js'
import { versionSkew, versionTokenOf, type SkewModel } from './skew.js'
import type {
  AddressResolution,
  CollectionMember,
  DomainModelInput,
  ElementRef,
  IndexedModel,
  LayoutCode,
  ModelLifecycle,
  LayoutDiagnostic,
  ResolutionProblem,
  ResolveExpectation,
  StorageDeclarationsResolver,
} from './types.js'

export type * from './types.js'
export {
  fileLocalDiagnostics,
  matrixHygieneDiagnostics,
  placementFor as placementForDeclarations,
} from './placement.js'
export { versionSkew } from './skew.js'

export interface DomainIndex {
  /** Every addressable model, ordered by id then path. */
  readonly models: readonly IndexedModel[]
  /** The model with this id; undefined when the id is unknown or carried by several files. */
  byId(id: string): IndexedModel | undefined
  byPath(path: string): IndexedModel | undefined
  resolve(address: string | Address, from?: string, expect?: ResolveExpectation): AddressResolution
  /** Every instance of `concept` across the domaiNN, whatever its storage form, ordered by id. */
  collection(concept: string): readonly CollectionMember[]
  placementFor(
    concept: string,
    id: string,
    blueprint: string,
  ): { folder: string; file: string } | LayoutDiagnostic
  readonly diagnostics: readonly LayoutDiagnostic[]
}

interface Entry {
  input: DomainModelInput
  classification: Classification
  rules: PlacementRules
  model: IndexedModel
  /** The declared lifecycle of the bluepriNNt this model pins, for the version aggregation. */
  lifecycle: NonNullable<SkewModel['lifecycle']>
}

/**
 * The value of one lifecycle field in a model, from the values discovery already read.
 * The field is the concept's own (`status`, `state`, anything), never a hard-coded name.
 */
function lifecycleValueOf(
  input: DomainModelInput,
  concept: string,
  field: string,
): string | undefined {
  return input.statuses?.[(concept + '.' + field).toLowerCase()]
}

/**
 * The model's own lifecycle: the field its root concept declares, the value it carries and
 * whether that value is terminal. `terminal` compares the value against the declared
 * transitions; an absent or unknown value is unknown, never terminal.
 */
function modelLifecycleOf(
  input: DomainModelInput,
  rootConcept: string | undefined,
  transitions: Record<string, string[]> | undefined,
  field: string | undefined,
): ModelLifecycle | undefined {
  if (!rootConcept || !field) return undefined
  const value = lifecycleValueOf(input, rootConcept, field)
  const outgoing = value === undefined ? undefined : transitions?.[value]
  return { field, value, terminal: Array.isArray(outgoing) && outgoing.length === 0 }
}

export function buildDomainIndex(
  inputs: readonly DomainModelInput[],
  declarations: StorageDeclarationsResolver,
): DomainIndex {
  const diagnostics: LayoutDiagnostic[] = []
  const resolved = new Map<
    string,
    { map: ReadonlyMap<string, ConceptStorage>; rules: PlacementRules } | null
  >()
  const lookup = (name: string, url?: string) => {
    const key = `${name}\n${url ?? ''}`
    if (!resolved.has(key)) {
      const map = declarations({ name, url })
      resolved.set(key, map ? { map, rules: buildRules(map) } : null)
    }
    return resolved.get(key) ?? null
  }

  const entries: Entry[] = []
  for (const input of [...inputs].sort((a, b) => byText(a.path, b.path))) {
    const { name, url } = parentSpecOf(input.frontmatter)
    // A model is a document with the knowledge role OR the root of a run. The role says
    // what a document IS, so a run model keeps its id instead of falling out of the index.
    const _role = roleOf({ path: basenameOf(input.path), parentSpecName: name })
    if (_role !== 'knowledge' && _role !== 'procedure-execution') continue
    const declared = name ? lookup(name, url) : null
    if (!declared) {
      const subject = name
        ? `bluepriNNt "${name}" cannot be resolved`
        : 'it pins no bluepriNNt (parent_spec.name is missing)'
      diagnostics.push(
        layoutDiagnostic(
          'MODEL_UNADDRESSABLE',
          `${input.path} - ${subject}, so the model has no id; pin a resolvable bluepriNNt`,
          [input.path],
        ),
      )
      continue
    }
    const classification = classifyModel(input, declared.rules)
    const id = idOf(input, classification)
    if (id === RESERVED_HEAD || id.startsWith(`${RESERVED_HEAD}/`)) {
      diagnostics.push(
        layoutDiagnostic(
          'RESERVED_MODEL_ID',
          `${input.path} - id "${id}" starts with "${RESERVED_HEAD}", which is reserved for blueprint addresses; rename the file or its folder`,
          [input.path],
          { id },
        ),
      )
      continue
    }
    const segments = id.split('/')
    const storage: IndexedModel['storage'] =
      classification.kind === 'instance'
        ? {
            kind: 'instance',
            concept: classification.rootConcept,
            container: segments.length > 1 ? (segments.slice(0, -1).join('/') as ModelId) : null,
            slug: segments[segments.length - 1],
          }
        : { kind: 'compact' }
    const blueprint = { name: blueprintNameOf(name ?? ''), version: versionTokenOf(name ?? '') }
    const rootConcept = classification.kind === 'instance' ? classification.rootConcept : undefined
    // The bluepriNNt's own declared lifecycle: which field carries it and its transitions,
    // read from the same declarations that give the storage rules, plus the value this
    // model's own ROOT element carries. A nested row with its own lifecycle never decides
    // the model's life.
    const rootStorage = rootConcept ? declared.map.get(rootConcept) : undefined
    const lifecycle = modelLifecycleOf(
      input,
      rootConcept,
      rootStorage?.lifecycleTransitions,
      rootStorage?.lifecycleField,
    )
    entries.push({
      input,
      classification,
      rules: declared.rules,
      model: {
        id: id as ModelId,
        path: input.path,
        blueprint,
        storage,
        ...(lifecycle ? { lifecycle } : {}),
      },
      lifecycle: {
        value: lifecycle?.value,
        transitions: rootStorage?.lifecycleTransitions,
      },
    })
  }
  const byIdGroups = new Map<string, Entry[]>()
  for (const entry of entries)
    byIdGroups.set(entry.model.id, [...(byIdGroups.get(entry.model.id) ?? []), entry])
  for (const [id, group] of [...byIdGroups].sort(([a], [b]) => byText(a, b))) {
    if (group.length < 2) continue
    const paths = group.map((e) => e.model.path)
    diagnostics.push(
      layoutDiagnostic(
        'DUPLICATE_MODEL_ID',
        `id "${id}" is carried by ${paths.join(', ')} - ids must be unique in a domaiNN; rename or move one`,
        paths,
        { id },
      ),
    )
  }

  const alsoStoredAt = (concept: string, slugs: readonly string[]): string[] =>
    entries
      .filter(
        ({ model: m }) =>
          m.storage.kind === 'instance' &&
          m.storage.concept === concept &&
          slugs.includes(m.storage.slug),
      )
      .map((e) => e.model.path)
  for (const e of entries) {
    diagnostics.push(
      ...localDiagnostics(e.input, e.classification, e.rules, alsoStoredAt),
      ...matrixHygieneDiagnostics(e.input),
    )
  }

  for (const { classification: c, input, rules, model: m } of entries) {
    if (c.kind !== 'instance' || !c.matched || !c.rule.container || m.storage.kind !== 'instance')
      continue
    const { container: containerId, slug } = m.storage
    const containerRule = rules.get(c.rule.container.toLowerCase())
    const holder = (byIdGroups.get(containerId ?? '') ?? []).find(
      (e) => e.model.storage.kind === 'instance' && e.model.storage.concept === c.rule.container,
    )
    if (!holder && containerRule) {
      const where = expectedFolder(containerRule, c.matched.slice(0, -1))
      diagnostics.push(
        layoutDiagnostic(
          'CONTAINER_MISSING',
          `${input.path} - container ${c.rule.container} "${containerId}" is not an instance of ${c.rule.container} (expected a model in ${where}); add it or move the file`,
          [input.path],
          { id: m.id },
        ),
      )
    } else if (holder?.input.elements.some((el) => el.slug === slug)) {
      const folder = `${input.path.split('/').slice(0, -1).join('/')}/`
      diagnostics.push(
        layoutDiagnostic(
          'INSTANCE_SHADOWS_ELEMENT_ASSETS',
          `${input.path} - folder ${folder} is used by the ${m.storage.concept} instance "${m.id}" and by the assets of element "${slug}" in ${holder.model.path}; give one of them another slug`,
          [holder.model.path, input.path],
          { id: m.id, severity: 'warning' },
        ),
      )
    }
  }

  diagnostics.push(
    ...versionSkew(
      entries.map((e) => ({
        path: e.input.path,
        frontmatter: e.input.frontmatter,
        concepts: e.model.storage.kind === 'instance' ? [e.model.storage.concept] : [],
        lifecycle: e.lifecycle,
      })),
    ),
  )

  const models = entries
    .map((e) => e.model)
    .sort((a, b) => byText(a.id, b.id) || byText(a.path, b.path))
  const pathMap = new Map(models.map((m) => [m.path, m]))
  const elementsOf = new Map(entries.map((e) => [e.model.path, e.input.elements]))
  const byId = (id: string): IndexedModel | undefined => {
    const group = byIdGroups.get(id)
    return group?.length === 1 ? group[0].model : undefined
  }

  const resolve = (
    address: string | Address,
    from?: string,
    expect?: ResolveExpectation,
  ): AddressResolution => {
    const parsed = typeof address === 'string' ? parseAddress(address) : address
    const text = typeof address === 'string' ? address.trim() : formatAddress(address)
    const fail = (code: ResolutionProblem['code'], message: string): AddressResolution => ({
      ok: false,
      problem: { code, severity: 'error', message: `${code}: ${text} - ${message}` },
    })
    if (isAddressError(parsed)) return fail(parsed.code, parsed.message)
    if (parsed.kind === 'blueprint' || parsed.kind === 'source') {
      return fail('ADDRESS_MALFORMED', 'not a model address; use `<hierarchical-id>@<slug>`')
    }

    const unit: Unit | null = parsed.kind === 'unit' ? parsed.unit : null
    const modelId = parsed.model ?? from
    if (modelId === undefined || modelId === null) {
      return fail(
        'ADDRESS_MALFORMED',
        'a relative address needs its containing model; write the full address',
      )
    }
    if (parsed.kind === 'unit' && parsed.model !== null && parsed.model === from) {
      const slug = unit && 'slug' in unit ? unit.slug : '<slug>'
      return fail(
        'ADDRESS_NOT_CANONICAL',
        `a reference to its own model must be relative; write @${slug}`,
      )
    }

    const model = byId(modelId)
    if (!model) {
      const duplicate = (byIdGroups.get(modelId)?.length ?? 0) > 1
      const last = modelId.split('/').pop()
      const candidates = models
        .filter((m) => m.id !== modelId && m.id.split('/').pop() === last)
        .map((m) => m.id)
      const hint = duplicate
        ? 'the id is carried by several files (DUPLICATE_MODEL_ID); fix that first'
        : candidates.length > 0
          ? `use a full id (candidates: ${candidates.join(', ')})`
          : 'use the id of an existing model'
      return fail('REF_MODEL_NOT_FOUND', `no model has the id "${modelId}"; ${hint}`)
    }

    const elements = elementsOf.get(model.path) ?? []
    let element: ElementRef | null = null
    if (unit === null && model.storage.kind === 'instance') {
      const { concept, slug } = model.storage
      element = { concept, slug }
    } else if (unit && (unit.kind === 'element' || unit.kind === 'body')) {
      const found = elements.find((e) => e.slug === unit.slug)
      if (!found) {
        return fail(
          'REF_ELEMENT_NOT_FOUND',
          `model "${model.id}" has no element with slug "${unit.slug}"; use one of its slugs`,
        )
      }
      element = { concept: found.concept, slug: found.slug }
    }

    const warnings: ResolutionProblem[] = []
    const warn = (code: ResolutionProblem['code'], message: string) =>
      warnings.push({ code, severity: 'warning', message: `${code}: ${text} - ${message}` })
    if (
      element &&
      expect?.concepts &&
      !expect.concepts.some((c) => c.toLowerCase() === element.concept.toLowerCase())
    ) {
      warn(
        'REF_CONCEPT_MISMATCH',
        `the target is a ${element.concept} but the field accepts ${expect.concepts.join(', ')}; point it at one of those`,
      )
    }
    if (
      expect?.blueprint &&
      expect.blueprint.toLowerCase() !== model.blueprint.name.toLowerCase()
    ) {
      warn(
        'REF_BLUEPRINT_MISMATCH',
        `the target model pins "${model.blueprint.name}" but the field expects "${expect.blueprint}"; point it at a model of that bluepriNNt`,
      )
    }
    return { ok: true, model, element, unit, warnings }
  }

  let flagsByPath: Map<string, LayoutCode[]> | undefined
  const collection = (concept: string): CollectionMember[] => {
    if (!flagsByPath) {
      flagsByPath = new Map()
      for (const d of diagnostics) {
        for (const path of d.paths)
          flagsByPath.set(path, [...new Set([...(flagsByPath.get(path) ?? []), d.code])])
      }
    }
    const members: CollectionMember[] = []
    for (const { model: m, input } of entries) {
      const flags = flagsByPath.get(m.path)
      for (const el of input.elements.filter(
        (e) => e.concept.toLowerCase() === concept.toLowerCase(),
      )) {
        const root =
          m.storage.kind === 'instance' && m.storage.concept.toLowerCase() === concept.toLowerCase()
        members.push({
          concept: el.concept,
          address: root ? m.id : `${m.id}@${el.slug}`,
          slug: el.slug,
          modelId: m.id,
          path: m.path,
          storage: root ? 'distributed' : 'compact',
          ...(flags ? { flags } : {}),
        })
      }
    }
    return members.sort(
      (a, b) => byText(a.modelId, b.modelId) || byText(a.slug, b.slug) || byText(a.path, b.path),
    )
  }

  return {
    models,
    byId,
    collection,
    byPath: (path) => pathMap.get(path),
    resolve,
    placementFor: (concept, id, blueprint) => {
      const declared = lookup(blueprint)
      if (!declared) {
        return layoutDiagnostic(
          'MODEL_UNADDRESSABLE',
          `bluepriNNt "${blueprint}" cannot be resolved - no placement can be computed; pin a resolvable bluepriNNt`,
          [],
        )
      }
      return placementForRules(declared.map, concept, id, blueprint)
    },
    diagnostics,
  }
}
