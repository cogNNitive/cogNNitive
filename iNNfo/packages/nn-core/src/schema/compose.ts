import type {
  AliasMap,
  Concept,
  ConceptExtensionDecl,
  ConceptField,
  GlobalField,
  IncludedBlueprintRef,
  MatrixDecl,
  ValidationError,
} from '../types/index.js'
import { parseKnowledge } from '../parser/index.js'
import { type BlueprintSchema, CONCEPT_EXTENSION, extractBlueprintSchema } from './extract.js'
import { validateStorage } from './storage.js'
import { validateIcons } from './icons.js'
import { validateWritePolicy } from './writePolicy.js'
import { lifecycleFieldOf } from './transitions.js'

/* ── Additive template composition (`includes`) ─────────────────
 *
 * A level-2 template MAY declare `includes: [{ name, url }, ...]` naming peer
 * templates whose Concept / Field / Marker / Matrix Definitions are merged
 * into its effective schema **additively** (iNNfo "Level 2 Template
 * Structure"). Resolution is depth-first, left to right; each included
 * template is itself composed through its own `includes`. Composition never
 * overrides or removes an inherited Definition.
 *
 * When two sources declare a Definition with the same name (case-insensitive):
 *   - AST-identical bodies  → the duplicate is silently merged (one entry).
 *   - bodies that differ    → a validation ERROR that names both sources.
 *
 * "AST-identical" is decided by `canonicalizeDefinition` (property order,
 * surrounding whitespace and the order of set-like arrays such as `applies_to`
 * / `options` / `target_concepts` do not count). `includes` is orthogonal to
 * the vertical `parent_spec` chain.
 */

/** Resolve the raw content of an included template by name (and optionally
 *  URL). Returns null when it cannot be resolved. Supplied by the host
 *  (nn-mcp / the editor) so this module stays I/O-free. */
export type IncludeResolver = (ref: IncludedBlueprintRef) => string | null

export interface ResolvedBlueprintSchema {
  schema: BlueprintSchema
  /** Collisions, cycles and unresolved includes encountered while composing. */
  errors: ValidationError[]
}

/** Keys whose array values are sets (order carries no meaning). */
const SET_LIKE_KEYS = new Set(['applies_to', 'options', 'target_concepts'])

function canonicalValue(v: unknown, key?: string): unknown {
  if (Array.isArray(v)) {
    const items = v.map((x) => canonicalValue(x))
    if (key === 'fields') {
      return [...items]
        .map((x) => JSON.stringify(x))
        .sort()
        .map((s) => JSON.parse(s) as unknown)
    }
    if (key && SET_LIKE_KEYS.has(key)) {
      return [...items].map((x) => JSON.stringify(x)).sort()
    }
    return items
  }
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      // `declaredBy` records which bluepriNNt authored the Definition; it is
      // provenance, not definition body, so it never makes two otherwise
      // AST-identical Definitions differ.
      if (k === 'declaredBy') continue
      const val = (v as Record<string, unknown>)[k]
      if (val === undefined || val === null) continue
      out[k] = canonicalValue(val, k)
    }
    return out
  }
  if (typeof v === 'string') return v.trim()
  return v
}

/**
 * A stable string form of a Concept / Marker / Matrix / Field Definition, used to decide
 * whether two same-named Definitions coming from different `includes` sources are
 * "the same". Insensitive to property order, surrounding whitespace and the order
 * of set-like arrays; sensitive to every actual value.
 */
export function canonicalizeDefinition(def: Concept | MatrixDecl | ConceptField): string {
  return JSON.stringify(canonicalValue(def))
}

/**
 * Applies frontmatter `alias` map to a BlueprintSchema, renaming concepts, field scopes,
 * matrix source/target concepts, marker applies_to concepts, and taxonomy edges.
 */
export function applyAliasToSchema(schema: BlueprintSchema, alias?: AliasMap): BlueprintSchema {
  if (!alias || (!alias.concepts && !alias.fields)) {
    return schema
  }

  const conceptMap = alias.concepts ?? {}
  const fieldMap = alias.fields ?? {}

  const conceptRenameLookup = new Map<string, string>()
  for (const [oldName, newName] of Object.entries(conceptMap)) {
    conceptRenameLookup.set(oldName.toLowerCase(), newName)
  }

  const fieldRenameLookup = new Map<string, string>()
  for (const [oldKey, newKey] of Object.entries(fieldMap)) {
    fieldRenameLookup.set(oldKey.toLowerCase(), newKey)
  }

  const concepts: Concept[] = schema.concepts.map((c) => {
    const oldName = c.name
    const newConceptName = conceptRenameLookup.get(oldName.toLowerCase()) ?? oldName

    const fields = c.fields?.map((f) => {
      const oldFieldKey = `${oldName.toLowerCase()}.${f.name.toLowerCase()}`
      const aliasVal = fieldRenameLookup.get(oldFieldKey)
      let newFieldName = f.name
      if (aliasVal) {
        newFieldName = aliasVal.includes('.') ? aliasVal.split('.').pop()! : aliasVal
      }

      let target_concepts = f.target_concepts
      if (target_concepts) {
        target_concepts = target_concepts.map(
          (tc) => conceptRenameLookup.get(tc.toLowerCase()) ?? tc,
        )
      }

      return {
        ...f,
        name: newFieldName,
        ...(target_concepts ? { target_concepts } : {}),
      }
    })

    const storage = c.storage?.container
      ? {
          ...c.storage,
          container:
            conceptRenameLookup.get(c.storage.container.toLowerCase()) ?? c.storage.container,
        }
      : c.storage

    return {
      ...c,
      name: newConceptName,
      ...(fields ? { fields } : {}),
      ...(storage ? { storage } : {}),
    }
  })

  const matrices: MatrixDecl[] = schema.matrices.map((mx) => {
    const source = conceptRenameLookup.get(mx.source.toLowerCase()) ?? mx.source
    const target = conceptRenameLookup.get(mx.target.toLowerCase()) ?? mx.target
    return {
      ...mx,
      source,
      target,
    }
  })

  const taxonomy = schema.taxonomy.map((edge) => {
    const parent = conceptRenameLookup.get(edge.parent.toLowerCase()) ?? edge.parent
    const child = conceptRenameLookup.get(edge.child.toLowerCase()) ?? edge.child
    return { parent, child }
  })

  return { concepts, matrices, taxonomy }
}

interface Provenanced<T> {
  source: string
  def: T
}

interface Provenance {
  concept: Map<string, Provenanced<Concept>>
  matrix: Map<string, Provenanced<MatrixDecl>>
  field: Map<string, string>
  starField: Map<string, Provenanced<ConceptField>>
  /** Declaring-blueprint identity per source label (family/version/location). */
  meta: Map<string, DeclMeta>
}

/** Identity of the bluepriNNt that declared a Definition. */
export interface DeclMeta {
  family: string
  version?: string
  location?: string
}

function familySlug(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

/** Derive the declaring-blueprint identity from a blueprint's frontmatter. */
function declMetaOf(
  fm: Record<string, any> | undefined,
  label: string,
  location?: string,
): DeclMeta {
  const family = familySlug(fm?.blueprint_name || fm?.title || label)
  const version = fm?.blueprint_version ? String(fm.blueprint_version) : undefined
  return { family, ...(version ? { version } : {}), ...(location ? { location } : {}) }
}

/**
 * Attaches `declaredBy` to every concept, field and matrix from the composition
 * provenance, so a definition keeps the identity of the bluepriNNt that declared it.
 */
function attachDeclaredBy(
  schema: BlueprintSchema,
  provenance: Provenance,
  fallback?: DeclMeta,
): void {
  const metaFor = (source?: string): DeclMeta | undefined =>
    (source ? provenance.meta.get(source) : undefined) ?? fallback

  for (const c of schema.concepts) {
    const cm = metaFor(provenance.concept.get(c.name.toLowerCase())?.source)
    if (cm) (c as any).declaredBy = cm
    for (const f of c.fields ?? []) {
      const fk = `${c.name.toLowerCase()}.${f.name.toLowerCase()}`
      const src = provenance.field.get(fk) ?? provenance.starField.get(f.name.toLowerCase())?.source
      const fm = metaFor(src)
      if (fm) (f as any).declaredBy = fm
    }
  }
  for (const mx of schema.matrices) {
    const mm = metaFor(provenance.matrix.get(mx.name.toLowerCase())?.source)
    if (mm) (mx as any).declaredBy = mm
  }
}

/**
 * Expands `*` and list targets against the effective schema concepts.
 * - `*` reaches all concepts except `type:: text`.
 * - Concept-specific fields beat `*` fields of the same name silently.
 * - Unknown list targets report an ERROR.
 * - Same-name `*` fields with differing bodies report COMPOSITION_COLLISION.
 */
export function expandFieldTargets(
  concepts: Concept[],
  globalFields: GlobalField[],
  sourceLabel: string,
  errors: ValidationError[],
  provenance?: Provenance,
  isHost: boolean = true,
): void {
  if (!globalFields || globalFields.length === 0) return

  for (const gf of globalFields) {
    if (gf.scope === '*') {
      if (provenance) {
        const key = gf.field.name.toLowerCase()
        const prior = provenance.starField.get(key)
        if (prior) {
          if (canonicalizeDefinition(prior.def) !== canonicalizeDefinition(gf.field)) {
            errors.push({
              path: `includes.Field.${gf.field.name}`,
              message: `[COMPOSITION_COLLISION] Field Definition "${gf.field.name}" with concept:: * collision detected between included templates "${prior.source}" and "${sourceLabel}". Use frontmatter \`alias\` to resolve collisions.`,
              severity: 'error',
            })
          }
        } else {
          provenance.starField.set(key, { source: sourceLabel, def: gf.field })
        }
      }

      for (const c of concepts) {
        if (c.type === 'text') continue
        if (!c.fields) c.fields = []
        const existingField = c.fields.find(
          (f) => f.name.toLowerCase() === gf.field.name.toLowerCase(),
        )
        if (!existingField) {
          c.fields.push({ ...gf.field })
        }
      }
    } else if (gf.scope === 'list') {
      const targets = gf.targets ?? []
      for (const t of targets) {
        const concept = concepts.find((c) => c.name.toLowerCase() === t.toLowerCase())
        if (!concept) {
          errors.push({
            path: `Field Definition.${gf.field.name}.concept`,
            message: `Unknown concept "${t}" in Field "${gf.field.name}" concept list`,
            severity: 'error',
          })
          continue
        }
        if (!concept.fields) concept.fields = []
        const existingIdx = concept.fields.findIndex(
          (f) => f.name.toLowerCase() === gf.field.name.toLowerCase(),
        )
        if (existingIdx === -1) {
          concept.fields.push({ ...gf.field })
        } else if (concept.fields[existingIdx].scope !== 'concept') {
          concept.fields[existingIdx] = { ...gf.field }
        }
      }
    }
  }
}

interface TaggedConceptExtension {
  concept: string
  fields: ConceptField[]
  source: string
}

function applyAliasToExtensions(
  extensions: TaggedConceptExtension[],
  alias?: AliasMap,
): TaggedConceptExtension[] {
  if (!alias || (!alias.concepts && !alias.fields)) return extensions
  const conceptMap = alias.concepts ?? {}
  const fieldMap = alias.fields ?? {}
  const conceptRenameLookup = new Map<string, string>()
  for (const [oldName, newName] of Object.entries(conceptMap)) {
    conceptRenameLookup.set(oldName.toLowerCase(), newName)
  }
  const fieldRenameLookup = new Map<string, string>()
  for (const [oldKey, newKey] of Object.entries(fieldMap)) {
    fieldRenameLookup.set(oldKey.toLowerCase(), newKey)
  }
  return extensions.map((ext) => {
    const oldConcept = ext.concept
    const newConcept = conceptRenameLookup.get(oldConcept.toLowerCase()) ?? oldConcept
    const fields = ext.fields.map((f) => {
      const oldFieldKey = `${oldConcept.toLowerCase()}.${f.name.toLowerCase()}`
      const aliasVal = fieldRenameLookup.get(oldFieldKey)
      const newFieldName = aliasVal
        ? aliasVal.includes('.')
          ? aliasVal.split('.').pop()!
          : aliasVal
        : f.name
      const target_concepts = f.target_concepts?.map(
        (tc) => conceptRenameLookup.get(tc.toLowerCase()) ?? tc,
      )
      return {
        ...f,
        name: newFieldName,
        ...(target_concepts ? { target_concepts } : {}),
      }
    })
    return { ...ext, concept: newConcept, fields }
  })
}

function collectLocalExtensions(
  localExtensions: ConceptExtensionDecl[] | undefined,
  includedConceptNames: Set<string>,
  includesIncomplete: boolean,
  selfLabel: string,
  errors: ValidationError[],
  out: TaggedConceptExtension[],
): void {
  if (!localExtensions || localExtensions.length === 0) return
  for (const ext of localExtensions) {
    for (const prop of ext.forbiddenProperties ?? []) {
      errors.push({
        path: `${CONCEPT_EXTENSION}.${ext.concept}.${prop}`,
        code: 'EXTENSION_PROPERTY_FORBIDDEN',
        message: `Concept Extension "${ext.concept}" MUST NOT declare property "${prop}": a Concept Extension only adds Field Definitions and accepts only slug.`,
        severity: 'error',
      })
    }
    for (const af of ext.ambiguousFields ?? []) {
      errors.push({
        path: `Field Definition.${af.name}.concept`,
        code: 'EXTENSION_FIELD_TARGET_AMBIGUOUS',
        message: `Extension field "${af.name}" declares concept:: ${af.target}: an extension field MUST name exactly one Concept in concept:: (neither "*" nor an array).`,
        severity: 'error',
      })
    }
    if (!includesIncomplete && !includedConceptNames.has(ext.concept.toLowerCase())) {
      errors.push({
        path: `${CONCEPT_EXTENSION}.${ext.concept}`,
        code: 'EXTENSION_TARGET_UNKNOWN',
        message: `Concept Extension "${ext.concept}" targets a Concept not found in the bluepriNNt's \`includes\` closure.`,
        severity: 'error',
      })
      continue
    }
    if (ext.fields.length > 0) {
      out.push({ concept: ext.concept, fields: ext.fields, source: selfLabel })
    }
  }
}

function applyConceptExtensions(
  concepts: Concept[],
  extensions: TaggedConceptExtension[],
  provenance: Provenance,
  errors: ValidationError[],
): void {
  if (extensions.length === 0) return
  const appliedExtFields = new Map<string, { source: string; field: ConceptField }>()

  for (const ext of extensions) {
    const target = concepts.find((c) => c.name.toLowerCase() === ext.concept.toLowerCase())
    if (!target) continue
    target.fields = target.fields ? [...target.fields] : []

    for (const extField of ext.fields) {
      const fk = `${target.name.toLowerCase()}.${extField.name.toLowerCase()}`
      const priorExt = appliedExtFields.get(fk)
      if (priorExt) {
        if (
          priorExt.source === ext.source &&
          canonicalizeDefinition(priorExt.field) === canonicalizeDefinition(extField)
        ) {
          // Diamond include of the exact same extension from the same source: deduplicate.
          continue
        }
        errors.push({
          path: `${CONCEPT_EXTENSION}.${target.name}.${extField.name}`,
          code: 'EXTENSION_FIELD_COLLISION',
          message: `Extension field "${extField.name}" on Concept "${target.name}" collides between Concept Extensions in "${priorExt.source}" and "${ext.source}".`,
          severity: 'error',
          meta: {
            concept: target.name,
            field: extField.name,
            sources: [priorExt.source, ext.source],
          },
        })
        continue
      }

      const existing = target.fields.find(
        (f) => f.name.toLowerCase() === extField.name.toLowerCase(),
      )
      if (existing) {
        const upstreamSource =
          provenance.field.get(fk) ??
          provenance.starField.get(extField.name.toLowerCase())?.source ??
          provenance.concept.get(target.name.toLowerCase())?.source ??
          'upstream'
        if (canonicalizeDefinition(existing) === canonicalizeDefinition(extField)) {
          errors.push({
            path: `${CONCEPT_EXTENSION}.${target.name}.${extField.name}`,
            code: 'EXTENSION_FIELD_REDUNDANT',
            message: `Extension field "${extField.name}" on Concept "${target.name}" in "${ext.source}" has the identical canonical form to the field declared by "${upstreamSource}" and was merged; consider removing the redundant extension field from "${ext.source}".`,
            severity: 'info',
            meta: {
              concept: target.name,
              field: extField.name,
              upstreamSource,
              extensionSource: ext.source,
            },
          })
        } else {
          const resolutions = [
            'rename the local extension field with a reconcile of its values',
            'drop the local extension field in favor of the upstream field',
          ]
          errors.push({
            path: `${CONCEPT_EXTENSION}.${target.name}.${extField.name}`,
            code: 'EXTENSION_FIELD_COLLISION',
            message: `Extension field "${extField.name}" on Concept "${target.name}" collides between "${upstreamSource}" and "${ext.source}". Choose one resolution: (1) ${resolutions[0]}, or (2) ${resolutions[1]}.`,
            severity: 'error',
            promptHint: `Resolve EXTENSION_FIELD_COLLISION on ${target.name}.${extField.name}: either ${resolutions[0]}, or ${resolutions[1]}.`,
            meta: {
              concept: target.name,
              field: extField.name,
              upstreamSource,
              extensionSource: ext.source,
              resolutions,
            },
          })
        }
        continue
      }

      target.fields.push({ ...extField })
      appliedExtFields.set(fk, { source: ext.source, field: extField })
      provenance.field.set(fk, ext.source)
    }

    if (target.storage && !target.storage.lifecycleTransitions) {
      const lifecycle = lifecycleFieldOf(target.fields)
      if (lifecycle) {
        target.storage.lifecycleField = lifecycle.name
        target.storage.lifecycleTransitions = lifecycle.transitions
      }
    }
  }
}

/**
 * Merge one already-resolved schema into the accumulator. A same-named
 * Definition from a different source is silently dropped when its body is
 * AST-identical to the one already merged, and is an ERROR (naming both
 * sources) when the bodies differ or un-aliased collisions occur.
 */
function mergeDefinition<T extends Concept | MatrixDecl>(
  incoming: T,
  incomingSource: string,
  kindLabel: 'Concept' | 'Matrix',
  seen: Map<string, Provenanced<T>>,
  target: T[],
  errors: ValidationError[],
  isHost: boolean = false,
): boolean {
  const key = incoming.name.toLowerCase()
  const prior = seen.get(key)
  const alreadyInTarget = target.some((item) => item.name.toLowerCase() === key)
  if (prior) {
    if (canonicalizeDefinition(prior.def) !== canonicalizeDefinition(incoming)) {
      if (!isHost && prior.source !== incomingSource) {
        errors.push({
          path: `includes.${kindLabel}.${incoming.name}`,
          message: `[COMPOSITION_COLLISION] ${kindLabel} Definition "${incoming.name}" collision detected between included templates "${prior.source}" and "${incomingSource}". Use frontmatter \`alias\` to resolve collisions.`,
          severity: 'error',
        })
      } else {
        errors.push({
          path: `includes.${kindLabel}.${incoming.name}`,
          message: `${kindLabel} Definition "${incoming.name}" is declared with different bodies by both "${prior.source}" and "${incomingSource}" — \`includes\` composition is additive and MUST NOT redeclare a Definition differently`,
          severity: 'error',
        })
      }
    } else if (!alreadyInTarget) {
      // Transitive include: the definition was registered in `seen` at a deeper frame,
      // so carry it up into this frame's accumulator without overwriting its origin.
      target.push(incoming)
    }
    // AST-identical → deduplicate silently
    return false
  }
  seen.set(key, { source: incomingSource, def: incoming })
  target.push(incoming)
  return true
}

function mergeSchemaInto(
  acc: BlueprintSchema,
  incoming: BlueprintSchema,
  incomingSource: string,
  provenance: Provenance,
  errors: ValidationError[],
  isHost: boolean = false,
): void {
  for (const c of incoming.concepts) {
    mergeDefinition(c, incomingSource, 'Concept', provenance.concept, acc.concepts, errors, isHost)
    for (const f of c.fields ?? []) {
      const fieldKey = `${c.name.toLowerCase()}.${f.name.toLowerCase()}`
      const priorFieldSource = provenance.field.get(fieldKey)
      if (priorFieldSource && priorFieldSource !== incomingSource && !isHost) {
        const existingConcept = acc.concepts.find(
          (ac) => ac.name.toLowerCase() === c.name.toLowerCase(),
        )
        const existingField = existingConcept?.fields?.find(
          (af) => af.name.toLowerCase() === f.name.toLowerCase(),
        )
        if (existingField && JSON.stringify(existingField) !== JSON.stringify(f)) {
          errors.push({
            path: `includes.Field.${c.name}.${f.name}`,
            message: `[COMPOSITION_COLLISION] Field "${c.name}.${f.name}" collision detected between included templates "${priorFieldSource}" and "${incomingSource}". Use frontmatter \`alias\` to resolve collisions.`,
            severity: 'error',
          })
        }
      } else if (!priorFieldSource) {
        provenance.field.set(fieldKey, incomingSource)
      }
    }
  }
  for (const mx of incoming.matrices) {
    mergeDefinition(mx, incomingSource, 'Matrix', provenance.matrix, acc.matrices, errors, isHost)
  }
  for (const edge of incoming.taxonomy) {
    const existingIndex = acc.taxonomy.findIndex(
      (e) => e.child.toLowerCase() === edge.child.toLowerCase(),
    )
    if (existingIndex !== -1) {
      if (isHost) {
        acc.taxonomy[existingIndex] = edge
      }
    } else {
      acc.taxonomy.push(edge)
    }
  }
}

interface ResolvedTreeResult extends ResolvedBlueprintSchema {
  extensions: TaggedConceptExtension[]
}

function resolveBlueprintTree(
  templateContent: string,
  resolveInclude: IncludeResolver | undefined,
  _seen: Set<string>,
  _depth: number,
  provenance: Provenance,
): ResolvedTreeResult {
  const parsed = parseKnowledge(templateContent)
  const local = extractBlueprintSchema(parsed)
  const includes = parsed.frontmatter?.includes ?? []
  const selfLabel = String(parsed.frontmatter?.title ?? 'this template')
  const errors: ValidationError[] = []

  provenance.meta.set(selfLabel, declMetaOf(parsed.frontmatter, selfLabel))

  if (!resolveInclude || includes.length === 0) {
    if (local.globalFields && local.globalFields.length > 0) {
      expandFieldTargets(local.concepts, local.globalFields, selfLabel, errors, provenance, true)
      delete local.globalFields
    }
    const extensions: TaggedConceptExtension[] = []
    collectLocalExtensions(
      local.conceptExtensions,
      new Set(),
      includes.length > 0,
      selfLabel,
      errors,
      extensions,
    )
    delete local.conceptExtensions
    if (_depth === 0) {
      attachDeclaredBy(local, provenance, declMetaOf(parsed.frontmatter, selfLabel))
      // With includes declared but no resolver the schema is incomplete (a container may live in an
      // include), so the storage check only runs on a schema that is whole.
      if (includes.length === 0) {
        errors.push(
          ...validateStorage(local.concepts),
          ...validateWritePolicy(local.concepts),
          ...validateIcons(local.concepts),
        )
      }
    }
    return { schema: local, errors, extensions }
  }

  if (_depth >= 10) {
    return {
      schema: local,
      errors: [
        {
          path: 'includes',
          message: 'Max inclusion depth of 10 exceeded',
          severity: 'error',
        },
      ],
      extensions: [],
    }
  }

  const base: BlueprintSchema = { concepts: [], matrices: [], taxonomy: [] }
  const allExtensions: TaggedConceptExtension[] = []
  let hadUnresolvedInclude = false

  for (const ref of includes) {
    const key = ref.name.toLowerCase()
    if (_seen.has(key)) {
      errors.push({
        path: `includes.${ref.name}`,
        message: `Cyclic \`includes\`: "${ref.name}" is already being composed further up the chain`,
        severity: 'error',
      })
      continue
    }
    const content = resolveInclude(ref)
    if (content === null) {
      hadUnresolvedInclude = true
      errors.push({
        path: `includes.${ref.name}`,
        // One call per include, in the message itself: a reader told to hydrate a group
        // hydrates one and comes back. #1526 — `business` needs five siblings and the
        // domain user has no list of them. The call lives in the text because the
        // workspace integrity report does not carry `promptHint` through to the caller.
        code: 'MISSING_INCLUDE',
        message:
          `Included bluepriNNt "${ref.name}" is not carried by the domaiNN` +
          `${ref.url ? ` (declared at "${ref.url}")` : ''}` +
          `${selfLabel ? `; "${selfLabel}" declares it in \`includes\`` : ''}. ` +
          `Hydrate it: hydrate_blueprint { "blueprint_name": "${ref.name}" }`,
        promptHint: `hydrate_blueprint { "blueprint_name": "${ref.name}" }`,
        meta: { include: ref.name, requestedBy: selfLabel },
        severity: 'error',
      })
      continue
    }
    const nested = resolveBlueprintTree(
      content,
      resolveInclude,
      new Set([..._seen, key]),
      _depth + 1,
      provenance,
    )
    errors.push(...nested.errors)
    const aliasedSchema = ref.alias ? applyAliasToSchema(nested.schema, ref.alias) : nested.schema
    const aliasedExtensions = ref.alias
      ? applyAliasToExtensions(nested.extensions, ref.alias)
      : nested.extensions
    const includedFm = parseKnowledge(content).frontmatter
    const includedLabel = String(includedFm?.title ?? ref.name)
    provenance.meta.set(includedLabel, declMetaOf(includedFm, includedLabel, ref.url || ref.name))
    mergeSchemaInto(base, aliasedSchema, includedLabel, provenance, errors, false)
    allExtensions.push(...aliasedExtensions)
  }

  // Snapshot the concepts coming strictly from this blueprint's `includes` closure before
  // merging local definitions, so a Concept Extension cannot target a local Concept.
  const includedConceptNames = new Set(base.concepts.map((c) => c.name.toLowerCase()))

  // The composite template's own definitions apply on top of the union.
  mergeSchemaInto(base, local, selfLabel, provenance, errors, true)

  // Validate and collect this blueprint's own Concept Extensions (in depth-first order after includes).
  collectLocalExtensions(
    local.conceptExtensions,
    includedConceptNames,
    hadUnresolvedInclude,
    selfLabel,
    errors,
    allExtensions,
  )

  // Expand the root template's local globalFields across base.concepts
  if (local.globalFields && local.globalFields.length > 0) {
    expandFieldTargets(base.concepts, local.globalFields, selfLabel, errors, provenance, true)
    delete base.globalFields
  }

  // Validate matrix endpoints and apply all collected Concept Extensions at top-level resolution
  if (_depth === 0) {
    applyConceptExtensions(base.concepts, allExtensions, provenance, errors)

    const conceptNames = new Set(base.concepts.map((c) => c.name.toLowerCase()))
    const BUILTIN_TARGETS = new Set(['element', 'item'])

    // #1526: a matrix endpoint that is missing because an `include` never arrived is
    // reported once, as that MISSING_INCLUDE — not again per matrix. Only matrices are
    // suppressed, and only when an include is unresolved, so a genuinely broken matrix in
    // a schema whose includes all resolved is still an error.
    for (const mx of base.matrices) {
      const srcKey = mx.source.toLowerCase()
      const tgtKey = mx.target.toLowerCase()
      if (!hadUnresolvedInclude && !conceptNames.has(srcKey) && !BUILTIN_TARGETS.has(srcKey)) {
        errors.push({
          path: `matrix.${mx.name}.source`,
          message: `Matrix "${mx.name}" source concept "${mx.source}" does not resolve to any concept in the composed template schema`,
          severity: 'error',
        })
      }
      if (!hadUnresolvedInclude && !conceptNames.has(tgtKey) && !BUILTIN_TARGETS.has(tgtKey)) {
        errors.push({
          path: `matrix.${mx.name}.target`,
          message: `Matrix "${mx.name}" target concept "${mx.target}" does not resolve to any concept in the composed template schema`,
          severity: 'error',
        })
      }
    }

    attachDeclaredBy(base, provenance, declMetaOf(parsed.frontmatter, selfLabel))
    // A composition that failed to resolve an include is incomplete, same as above.
    if (!hadUnresolvedInclude) {
      errors.push(
        ...validateStorage(base.concepts),
        ...validateWritePolicy(base.concepts),
        ...validateIcons(base.concepts),
      )
    }
  }

  return { schema: base, errors, extensions: allExtensions }
}

/**
 * Resolve a level-2 template's effective schema, composing every template it
 * `includes` (recursively, depth-first, left to right up to depth 10) on top of a base of
 * the included schemas, and applying Concept Extensions transitively. Returns the merged
 * schema plus any composition diagnostics (name collisions, cycles, unresolved includes,
 * extension target/property/field checks). When the template declares no `includes`, or no
 * resolver is supplied, this still validates local Concept Extensions and storage/icon rules.
 */
export function resolveBlueprintSchema(
  templateContent: string,
  resolveInclude?: IncludeResolver,
  _seen: Set<string> = new Set(),
  _depth: number = 0,
  _provenance?: Provenance,
): ResolvedBlueprintSchema {
  const provenance: Provenance = _provenance ?? {
    concept: new Map(),
    matrix: new Map(),
    field: new Map(),
    starField: new Map(),
    meta: new Map(),
  }
  const { schema, errors } = resolveBlueprintTree(
    templateContent,
    resolveInclude,
    _seen,
    _depth,
    provenance,
  )
  return { schema, errors }
}
