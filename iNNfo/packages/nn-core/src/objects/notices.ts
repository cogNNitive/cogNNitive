/**
 * What went out of date in an object (object-procedure-model D2, D5, D7). Pure over the
 * model, its declared concept and the change log: nothing here rewrites a file or a state.
 */
import { unitOf, type ChangeLog, type LoggedChange } from '../changelog/index.js'
import { addElementPlacement } from '../changeset/engine/change-args.js'
import { lifecycleFieldOf } from '../schema/transitions.js'
import { storageOf } from '../schema/storage.js'
import type { Concept, ConceptField, ElementNode, ParsedKnowledge } from '../types/parser.js'
import { fieldUnit, outdatedUnits, valueText, type ObjectSource } from './basis.js'
import type { ExpressionReader } from './conditions.js'
import { versionRecordOf } from './versions.js'

/** One element of a model, with the definition of its concept. */
export interface ObjectRef {
  /** Canonical model id, as the change log spells it. */
  model: string
  document: ParsedKnowledge
  concept: Concept
  element: ElementNode
}

export interface ObjectContext {
  source: ObjectSource
  log: ChangeLog
  /** A version not in the log yet: the one the running changeset records. */
  pending?: (
    path: string,
  ) => { versionOrigin?: string; basis?: Readonly<Record<string, string>> } | undefined
}

export type ObjectNoticeCode =
  'ARTIFACT_OUTDATED' | 'ARTIFACT_CHANGED_ON_DISK' | 'OBJECT_CHANGED_SINCE_STATE'

export interface ObjectNotice {
  code: ObjectNoticeCode
  /** `model@element`, or `model@element&field` for a file. */
  unit: string
  message: string
  /** What changed: basis units, or the addresses of later changes. */
  changed?: string[]
}

export interface ArtifactState {
  path: string
  origin?: string
  /** Units of its basis that changed since. */
  outdated: string[]
  /** The file no longer has the bytes that were recorded. */
  changedOnDisk: boolean
}

const slugOf = (element: ElementNode): string => element.slug ?? element.name

/** The lifecycle field with its conditions; a concept without one has no state. */
export function stateFieldOf(concept: Concept): ConceptField | undefined {
  const lifecycle = lifecycleFieldOf(concept.fields)
  return lifecycle && concept.fields?.find((field) => field.name === lifecycle.name)
}

/** The version a file field holds, or `undefined` when nothing recorded it as one. */
export function artifactState(
  ctx: ObjectContext,
  element: ElementNode,
  field: string,
): ArtifactState | undefined {
  const path = valueText(element.fields[field])
  if (path === '') return undefined
  const pending = ctx.pending?.(path)
  if (pending)
    return {
      path,
      ...(pending.versionOrigin ? { origin: pending.versionOrigin } : {}),
      outdated: outdatedUnits(ctx.source, ctx.log, pending),
      changedOnDisk: false,
    }
  const change = versionRecordOf(ctx.log, path)
  if (!change) return undefined
  const sha = ctx.source.fileSha(path)
  return {
    path,
    ...(change.versionOrigin ? { origin: change.versionOrigin } : {}),
    outdated: outdatedUnits(ctx.source, ctx.log, { basis: change.basis, change }),
    changedOnDisk:
      sha !== undefined && change.artifactSha256 !== undefined && sha !== change.artifactSha256,
  }
}

const same = (a: string | undefined, b: string): boolean => a?.toLowerCase() === b.toLowerCase()

/**
 * The parts of an object: what is nested under it, at any depth. An object stored as its own
 * model owns everything else in that model.
 */
export function partsOf(object: ObjectRef): ElementNode[] {
  const others = [...object.document.elements]
    .flatMap(([, list]) => list)
    .filter((e) => e !== object.element)
  if (storageOf(object.concept).mode === 'distributed') return others
  const parts: ElementNode[] = []
  const pending = [object.element]
  for (let owner = pending.pop(); owner; owner = pending.pop()) {
    const children = others.filter((e) => {
      if (parts.includes(e)) return false
      if (e.parentElement && !same(e.parentElement.concept, owner!.type)) return false
      return e.parentSlug
        ? same(e.parentSlug, slugOf(owner!))
        : e.parentElement !== undefined && same(e.parentElement.name, owner!.name)
    })
    parts.push(...children)
    pending.push(...children)
  }
  return parts
}

/** What the conditions of an object read. */
export function objectReader(ctx: ObjectContext, object: ObjectRef): ExpressionReader {
  const readerOf = (element: ElementNode): ExpressionReader => ({
    field: (path) => element.fields[path],
    artifact: (path) => {
      const state = artifactState(ctx, element, path)
      return (
        state && {
          outdated: state.outdated.length > 0,
          ...(state.origin ? { origin: state.origin } : {}),
        }
      )
    },
    parts: (concept) =>
      element === object.element
        ? partsOf(object)
            .filter((part) => same(part.type, concept))
            .map(readerOf)
        : [],
  })
  return readerOf(object.element)
}

/** Ops that say nothing about the content of an object. */
const NOT_CONTENT = new Set([
  'produce_artifact',
  'move_source',
  'comment',
  'review_gate',
  'accept_warnings',
  'bump_version',
  'freeze_slugs',
  'close_model',
  'move_model',
])

/**
 * The addresses changed after the object reached its current state, by another changeset.
 * Only a state listed in `conditions` vouches for the content it was reached with: a draft,
 * or a lifecycle without conditions, answers nothing.
 */
export function changedSinceState(ctx: ObjectContext, object: ObjectRef): string[] {
  const field = stateFieldOf(object.concept)
  if (!field) return []
  const value = valueText(object.element.fields[field.name])
  if (!(value in (field.conditions ?? {}))) return []
  const slug = slugOf(object.element)
  const origin = ctx.log.origin(fieldUnit(object.model, slug, field.name))
  if (!origin) return []

  const own = `${object.model}@${slug}`
  const whole = storageOf(object.concept).mode === 'distributed'
  const keys = new Set([own, ...partsOf(object).map((e) => `${object.model}@${slugOf(e)}`)])
  const addedUnder = (key: string): boolean =>
    ctx.log.all.some((change) => {
      if (!change.applied || change.op !== 'add_element') return false
      if (ctx.log.currentUnit(unitOf(change), change) !== key) return false
      return same(addElementPlacement(change).parent, slug)
    })
  const belongs = (change: LoggedChange): string | null => {
    const unit = ctx.log.currentUnit(unitOf(change), change)
    const key = unit.split('&')[0]!
    if (whole ? key.startsWith(`${object.model}@`) : keys.has(key)) return unit
    // A removed part is no longer in the model: the change that added it says whose it was.
    return change.op === 'remove_element' && addedUnder(key) ? unit : null
  }
  const changed = new Set<string>()
  for (const change of ctx.log.all.slice(ctx.log.all.indexOf(origin) + 1)) {
    if (!change.applied || change.changeset === origin.changeset || NOT_CONTENT.has(change.op))
      continue
    const unit = belongs(change)
    if (unit !== null) changed.add(unit)
  }
  return [...changed]
}

/** A state with no way out: what happens around the object no longer concerns it. */
export function isFinalState(object: ObjectRef): boolean {
  const field = stateFieldOf(object.concept)
  if (!field) return false
  return field.transitions?.[valueText(object.element.fields[field.name])]?.length === 0
}

/** Every notice of one object, the files of its parts included. */
export function objectNotices(ctx: ObjectContext, object: ObjectRef): ObjectNotice[] {
  const notices: ObjectNotice[] = []
  const final = isFinalState(object)
  const own = `${object.model}@${slugOf(object.element)}`
  for (const field of object.concept.fields ?? []) {
    if (field.type !== 'file') continue
    const state = artifactState(ctx, object.element, field.name)
    if (!state) continue
    const unit = `${own}&${field.name}`
    if (state.outdated.length > 0 && !final)
      notices.push({
        code: 'ARTIFACT_OUTDATED',
        unit,
        message: `"${state.path}" was made from values that changed since: ${state.outdated.join(', ')}`,
        changed: state.outdated,
      })
    if (state.changedOnDisk)
      notices.push({
        code: 'ARTIFACT_CHANGED_ON_DISK',
        unit,
        message: `"${state.path}" was edited without a record; record the edit as a new version with origin "edited"`,
      })
  }
  const changed = changedSinceState(ctx, object)
  if (changed.length > 0) {
    const field = stateFieldOf(object.concept)!
    notices.push({
      code: 'OBJECT_CHANGED_SINCE_STATE',
      unit: own,
      message: `"${own}" changed after it reached "${valueText(object.element.fields[field.name])}": ${changed.join(', ')}`,
      changed,
    })
  }
  return notices
}
