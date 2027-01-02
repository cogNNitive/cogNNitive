/**
 * Conditions on a state and the versions an object holds (object-lifecycle). Runs on the
 * mutated models, so a condition reads the state the changeset produces: recording a signed
 * document and moving the contract to `signed` is one changeset.
 */
import { existsSync, readFileSync } from 'node:fs'
import {
  addElementFieldsEntries,
  canonicalUnitModelId,
  changedSinceState,
  findObjectElement,
  humanProvenanceProblems,
  loadChangeLog,
  objectReader,
  parseExpression,
  parseKnowledge,
  unmetTests,
  valueText,
  versionRecordOf,
} from '../../../index.js'
import { parseTargetAddress } from '../change-args.js'
import { domainObjectSource } from '../object-source.js'
import type {
  ChangeItem,
  ConceptField,
  ObjectContext,
  ObjectRef,
  ParsedKnowledge,
} from '../../../index.js'
import { schemaFor } from './policy.js'
import type { ApplyChangeResult, ApplyContext, LoadedModelEntry } from './types.js'

/** One field a changeset writes, with the object it belongs to after the mutations. */
interface ObjectWrite {
  change: ChangeItem
  entry: LoadedModelEntry
  object: ObjectRef
  field: ConceptField
}

/** The fields a change writes that an object rule reads: a file, or a state with conditions. */
async function objectWrites(ctx: ApplyContext): Promise<ObjectWrite[]> {
  const writes: ObjectWrite[] = []
  for (const change of ctx.cleanSubset) {
    if (change.op !== 'update_field' && change.op !== 'add_element') continue
    const { modelSlug, parts } = parseTargetAddress(change.target)
    const entry = ctx.loadedModels.get(modelSlug.toLowerCase())
    if (!entry || entry.removed) continue
    const schema = await schemaFor(ctx.rootDir, entry)
    if (!schema) continue
    const names =
      change.op === 'update_field'
        ? parts.slice(1, 2)
        : addElementFieldsEntries(change).map((sub) => sub.field)
    const slug = change.op === 'update_field' ? parts[0] : change.resolved_slug
    const found = slug ? findObjectElement(entry.model, slug) : undefined
    const concept =
      found && schema.concepts.find((c) => c.name.toLowerCase() === found.concept.toLowerCase())
    if (!found || !concept) continue
    const object: ObjectRef = {
      model: canonicalUnitModelId(entry.movedTo ?? entry.modelSlug),
      document: entry.model,
      concept,
      element: found.element,
    }
    for (const name of names) {
      const field = concept.fields?.find((f) => f.name.toLowerCase() === name.toLowerCase())
      if (!field || (field.type !== 'file' && !field.conditions)) continue
      writes.push({ change, entry, object, field })
    }
  }
  return writes
}

/** Refuses an unmet condition and the replacement of a person's version, unless a person does it. */
export async function checkObjects(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, csDoc, cleanSubset, loadedModels, recordedChanges, recordedIdOf } = ctx
  const writes = await objectWrites(ctx)
  if (writes.length === 0) return undefined

  const log = loadChangeLog(rootDir)
  const byId = (id: string): LoadedModelEntry | undefined =>
    [...loadedModels.values()].find(
      (entry) =>
        canonicalUnitModelId(entry.movedTo ?? entry.modelSlug).toLowerCase() === id.toLowerCase(),
    )
  const source = domainObjectSource(
    rootDir,
    await ctx.nodeIndex(),
    (id) => {
      const entry = byId(id)
      return entry && (entry.removed ? null : entry.model)
    },
    [...loadedModels.values()].map((e) => canonicalUnitModelId(e.movedTo ?? e.modelSlug)),
  )
  // The element as it is on disk: nothing is written before Phase 2.
  const before = new Map<LoadedModelEntry, ParsedKnowledge | undefined>()
  const previous = (write: ObjectWrite): ObjectRef | undefined => {
    const { entry, object } = write
    if (!before.has(entry)) {
      const path = entry.movedFrom ?? entry.filePath
      before.set(
        entry,
        !entry.created && existsSync(path)
          ? parseKnowledge(readFileSync(path, 'utf-8'))
          : undefined,
      )
    }
    const document = before.get(entry)
    const found = findObjectElement(document, object.element.slug ?? object.element.name)
    return document && found ? { ...object, document, element: found.element } : undefined
  }

  const notAPerson = humanProvenanceProblems('this change', csDoc.frontmatter)
  const reasonOf = (change: ChangeItem): string =>
    (
      recordedChanges.find((c) => c.id === recordedIdOf(change.id))?.notes ??
      change.notes ??
      ''
    ).trim()

  for (const write of writes) {
    const { change, object, field } = write
    const old = previous(write)
    const was = valueText(old?.element.fields[field.name])
    const now = valueText(object.element.fields[field.name])
    if (was === now) continue
    const at = `${object.model}@${object.element.slug ?? object.element.name}&${field.name}`

    if (field.type === 'file') {
      const origin = was === '' ? undefined : versionRecordOf(log, was)?.versionOrigin
      if ((origin === 'received' || origin === 'edited') && notAPerson.length > 0)
        return ctx.rejectPhase1(
          'VERSION_NEEDS_PERSON',
          at,
          `change "${change.id}": the current version "${was}" is ${origin}, so only a person can replace it; ask them to confirm it in the console`,
        )
      continue
    }

    const context: ObjectContext = {
      source,
      log,
      pending: (path) => {
        const produced = cleanSubset.find(
          (c) => c.op === 'produce_artifact' && c.target.replace(/\\/g, '/') === path,
        )
        return (
          produced && {
            ...(produced.version_origin ? { versionOrigin: produced.version_origin } : {}),
            ...(produced.basis ? { basis: produced.basis } : {}),
          }
        )
      },
    }
    const reader = objectReader(context, object)
    const unmet = (field.conditions?.[now] ?? []).flatMap((text) => {
      const parsed = parseExpression(text)
      return 'error' in parsed ? [text] : unmetTests(parsed, reader)
    })
    // What was pending is judged on the object as it was: this changeset is not "later".
    const pending = old
      ? changedSinceState(
          { ...context, source: domainObjectSource(rootDir, await ctx.nodeIndex()) },
          old,
        )
      : []
    if (unmet.length === 0 && pending.length === 0) continue

    const reason = reasonOf(change)
    if (notAPerson.length === 0 && reason !== '') {
      change.unmet = [
        ...unmet,
        ...(pending.length > 0 ? [`changed since "${was}": ${pending.join(', ')}`] : []),
      ]
      continue
    }
    const how =
      notAPerson.length > 0
        ? 'a person can continue from the console by giving a reason'
        : 'give a reason in "notes" to continue'
    return unmet.length > 0
      ? ctx.rejectPhase1(
          'CONDITION_UNMET',
          at,
          `change "${change.id}": "${now}" needs ${unmet.map((t) => `"${t}"`).join(' and ')}; ${how}`,
        )
      : ctx.rejectPhase1(
          'STATE_CHANGE_PENDING_NOTICE',
          at,
          `change "${change.id}": the object changed after it reached "${was}" (${pending.join(', ')}); ${how}`,
        )
  }
  return undefined
}
