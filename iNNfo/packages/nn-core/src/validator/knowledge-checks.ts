import type { Concept, MatrixDecl, ParsedKnowledge } from '../types/index.js'
import type { Diagnostics } from '../diagnostics.js'
import {
  checkElementsAgainstSchema,
  extractBlueprintSchema,
  findDeclaredField,
} from '../schema/index.js'
import type { BlueprintSchema, IncludeResolver } from '../schema/index.js'
import { parseKnowledge } from '../parser/index.js'
import { validateFieldValue } from '../schema/field-values.js'
import { RESERVED_CONCEPT_NAMES } from './constants.js'

/** One element group as consumed by `checkElementsAgainstSchema`. */
export type ElementGroup = [string, Array<{ name: string; fields: Record<string, unknown> }>]

/**
 * Frontmatter-level invariants that do not need the resolved template:
 * `level`, `parent_spec`, level-3 `knowledge_version` + no-schema-in-frontmatter,
 * slug collisions and reserved concept names. A FOLDER-mode document is reported once,
 * by the document-hygiene pass (`validateFormatContent`).
 */
export function checkFrontmatterInvariants(model: ParsedKnowledge, d: Diagnostics): void {
  const fm = model.frontmatter

  if (!fm.level) {
    d.error('frontmatter.level', 'Missing level')
  } else if (fm.level !== 3 && fm.level !== 2) {
    d.error(
      'frontmatter.level',
      `Expected level 2 or 3 for model/template validation, got ${fm.level}`,
    )
  }

  if (!fm.parent_spec) {
    d.error('frontmatter.parent_spec', 'Missing parent_spec')
  }

  if (fm.level === 3) {
    if (!fm.knowledge_version) {
      d.error('frontmatter.knowledge_version', 'Missing knowledge_version')
    }
    if (
      fm.matrices !== undefined ||
      fm.concepts !== undefined ||
      fm.markers !== undefined ||
      fm.relationship_types !== undefined
    ) {
      d.error(
        'frontmatter',
        'Level 3 models MUST NOT declare schema components (matrices, concepts, markers, relationship_types) in their frontmatter. Move them to the template.',
        {
          code: 'L3_SCHEMA_COMPONENTS',
          promptHint:
            'Move the schema components from the model frontmatter into the parent template (e.g. declare the matrix under "# NN Matrix Definition" in the level-2 template); level-3 models must not declare schema components.',
        },
      )
    }
  }

  // D4: slug/name collisions are ERRORs per N1 (Identity & Naming).
  for (const col of model.slugCollisions ?? []) {
    d.error(
      `elements.${col.concept}`,
      `Slug collision: "${col.slug}" is shared by elements: ${col.elements.join(', ')}. Element names must be unique across the whole model`,
    )
  }

  // Stable Element Identity: explicit slug uniqueness per model (DUPLICATE_SLUG)
  const elementsBySlug = new Map<string, string[]>()
  for (const [, elements] of model.elements.entries()) {
    for (const el of elements) {
      if (el.slug) {
        const list = elementsBySlug.get(el.slug) ?? []
        list.push(el.name)
        elementsBySlug.set(el.slug, list)
      }
    }
  }
  for (const [slug, names] of elementsBySlug.entries()) {
    if (names.length > 1) {
      d.error(
        'elements',
        `Duplicate slug "${slug}" shared by elements: ${names.join(', ')}. Slugs are immutable and unique per model; ` +
          `a copy-pasted element repeats its original's "slug::" line. On the copy, delete the "slug::" line and give it ` +
          `a unique name, or add elements with the apply_change add_element operation instead of copy-pasting`,
        { code: 'DUPLICATE_SLUG' },
      )
    }
  }

  // Stable Element Identity: unfrozen level-3 models trigger warning (UNFROZEN_MODEL)
  if (fm.level === 3 && model.elements.size > 0) {
    let hasUnfrozen = false
    for (const [, elements] of model.elements.entries()) {
      for (const el of elements) {
        if (!el.slugExplicit) {
          hasUnfrozen = true
          break
        }
      }
      if (hasUnfrozen) break
    }
    if (hasUnfrozen) {
      d.warn(
        'model',
        'Model contains elements without explicit slugs and is not frozen. Element mutations freeze them as a side effect, but bump_version does not; run freeze_slugs to freeze them explicitly.',
        { code: 'UNFROZEN_MODEL' },
      )
    }
  }

  // R-MM-02: reserved concept names in the template frontmatter.
  for (const concept of fm.concepts ?? []) {
    if (RESERVED_CONCEPT_NAMES.has(concept.name)) {
      d.error(
        `frontmatter.concepts.${concept.name}`,
        `Reserved concept name "${concept.name}" — Concepts, Elements, and Markers are reserved pseudo-concepts and MUST NOT be declared`,
        {
          code: 'RESERVED_CONCEPT_NAME',
          promptHint: `Rename the concept (e.g. "${concept.name}" -> "${concept.name}Catalog"); Concepts, Elements, and Markers are reserved pseudo-concepts and must not be declared as normal concepts.`,
        },
      )
    }
  }
}

interface H2Section {
  title: string
  subheadings: string[]
}

/**
 * Scan `## ` / `### ` headings out of a template's raw content into a flat
 * list of H2 sections each carrying its immediate H3 subheadings. Used for the
 * per-concept guidance-documentation check (R-MVW-01 / R-MVW-02).
 */
export function scanGuidanceSections(rawContent: string): H2Section[] {
  const sections: H2Section[] = []
  let current: H2Section | null = null
  for (const line of rawContent.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed.startsWith('## ')) {
      current = { title: trimmed.substring(3).trim(), subheadings: [] }
      sections.push(current)
    } else if (trimmed.startsWith('### ') && current) {
      current.subheadings.push(trimmed.substring(4).trim())
    }
  }
  return sections
}

const REQUIRED_GUIDANCE_H3S = ['Summary', 'Description', 'Methodologies', 'Prompts']

/** Where a composed Concept's guidance lives: the raw blueprint that defines it, under its own name there. */
interface GuidanceSource {
  raw: string
  name: string
}

const PARSE_CACHE_LIMIT = 64
const parseCache = new Map<string, ReturnType<typeof parseKnowledge>>()

/**
 * `parseKnowledge` memoized on the raw text (a pure function of it; callers must not
 * mutate the result). Validating a workspace re-reads the same few blueprints once per
 * model, and re-parsing them dominated the cost of the guidance check.
 */
function parseBlueprintCached(raw: string): ReturnType<typeof parseKnowledge> {
  const hit = parseCache.get(raw)
  if (hit) return hit
  const parsed = parseKnowledge(raw)
  if (parseCache.size >= PARSE_CACHE_LIMIT)
    parseCache.delete(parseCache.keys().next().value as string)
  parseCache.set(raw, parsed)
  return parsed
}

/**
 * Map every composed Concept (lower-cased, post-alias name) to the blueprint file
 * that DEFINES it, following `includes` the way `resolveBlueprintSchema` composes
 * them: nested includes first, the host's own definitions on top, concept aliases
 * applied on the way up.
 */
function mapGuidanceSources(
  raw: string,
  resolveInclude: IncludeResolver,
  seen: Set<string> = new Set(),
  depth = 0,
): Map<string, GuidanceSource> {
  const sources = new Map<string, GuidanceSource>()
  const parsed = parseBlueprintCached(raw)
  if (depth < 10) {
    for (const ref of parsed.frontmatter?.includes ?? []) {
      const key = ref.name.toLowerCase()
      if (seen.has(key)) continue
      const content = resolveInclude(ref)
      if (content === null) continue
      const renames = new Map(
        Object.entries(ref.alias?.concepts ?? {}).map(([from, to]) => [from.toLowerCase(), to]),
      )
      for (const [name, source] of mapGuidanceSources(
        content,
        resolveInclude,
        new Set([...seen, key]),
        depth + 1,
      )) {
        sources.set((renames.get(name) ?? name).toLowerCase(), source)
      }
    }
  }
  for (const concept of extractBlueprintSchema(parsed).concepts) {
    sources.set(concept.name.toLowerCase(), { raw, name: concept.name })
  }
  return sources
}

/**
 * Warn (never error) when a template Concept has no `## <Concept>` guidance
 * section, or one that is missing required `### ` subsections. With a
 * `resolveInclude`, each composed Concept is judged against the raw content of the
 * blueprint that defines it (an included blueprint documents its own Concepts);
 * without one, only `templateRawContent` is consulted. What counts as complete is
 * the same either way.
 */
export function checkBlueprintDocumentation(
  templateConcepts: Concept[],
  templateRawContent: string,
  d: Diagnostics,
  resolveInclude?: IncludeResolver,
): void {
  const definers = resolveInclude ? mapGuidanceSources(templateRawContent, resolveInclude) : null
  const sectionsByRaw = new Map<string, H2Section[]>()
  const sectionsOf = (raw: string): H2Section[] => {
    let sections = sectionsByRaw.get(raw)
    if (!sections) {
      sections = scanGuidanceSections(raw)
      sectionsByRaw.set(raw, sections)
    }
    return sections
  }
  const incomplete: Array<{ name: string; missing: string[] }> = []

  for (const concept of templateConcepts) {
    const source = definers?.get(concept.name.toLowerCase()) ?? {
      raw: templateRawContent,
      name: concept.name,
    }
    const section = sectionsOf(source.raw).find((s) => s.title === source.name)
    const missing = section
      ? REQUIRED_GUIDANCE_H3S.filter((req) => !section.subheadings.includes(req))
      : [...REQUIRED_GUIDANCE_H3S]
    if (missing.length > 0) incomplete.push({ name: concept.name, missing })
  }

  if (incomplete.length === 0) return

  const describe = (c: { name: string; missing: string[] }) =>
    `'${c.name}' (missing: ${c.missing.join(', ')})`
  const message =
    incomplete.length === 1
      ? `Concept ${describe(incomplete[0])} lacks complete guidance section in parent template`
      : `${incomplete.length} template concepts lack complete guidance sections: ${incomplete.map(describe).join('; ')}`

  const headings = REQUIRED_GUIDANCE_H3S.map((h) => `\`### ${h}\``).join(', ')
  d.warn('parent.concepts', message, {
    code: 'PARENT_CONCEPT_GUIDANCE_INCOMPLETE',
    promptHint: `In the parent template, add a \`## <ConceptName>\` section for each listed concept containing the subsections ${headings}.`,
    meta: { concepts: incomplete },
  })
}

/**
 * Match a concept name against template concepts, tolerating singular/plural forms.
 */
export function matchConcept(name: string, concepts: Concept[]): Concept | undefined {
  const lower = name.toLowerCase()
  const exact = concepts.find((c) => c.name.toLowerCase() === lower)
  if (exact) return exact

  return concepts.find((c) => {
    const cLower = c.name.toLowerCase()
    if (lower + 's' === cLower || lower + 'es' === cLower) return true
    if (cLower + 's' === lower || cLower + 'es' === lower) return true
    return false
  })
}

/**
 * Match each model element group to a template Concept. Unknown concepts are
 * ERRORs (and dropped from the returned groups); `text`-type concepts that
 * carry element headings get a WARNING. Returns the groups that resolved to a
 * known Concept, for the shared schema-conformance pass.
 */
export function checkElementGroups(
  model: ParsedKnowledge,
  templateConcepts: Concept[],
  d: Diagnostics,
): ElementGroup[] {
  const known: ElementGroup[] = []
  for (const [conceptName, elements] of model.elements) {
    if (conceptName.toLowerCase() === 'marker definition') {
      continue
    }
    const conceptDef = matchConcept(conceptName, templateConcepts)
    if (!conceptDef) {
      d.error(`elements.${conceptName}`, `Concept "${conceptName}" is not defined in template`)
      continue
    }
    if (conceptDef.type === 'text' && elements.length > 0) {
      d.warn(
        `elements.${conceptName}`,
        `Text-type concept "${conceptName}" should use plain Markdown content, not element headings (## NN ${conceptName}:). Found ${elements.length} element(s).`,
      )
    }
    known.push([conceptDef.name, elements])
  }
  return known
}

/**
 * Shared property/enum conformance pass (the same check `validateBlueprint` runs
 * against the level-1 metaschema). On L3 validation, undeclared properties are
 * ignored silently by default (Concept Extension rule 7 / Q2: an upstream
 * validator stays silent on extension fields it does not declare). Callers that
 * need the undeclared-property signal (such as `nn-update` checking whether a
 * repin would strand fields) pass `{ unknownProperty: 'warning' }`.
 * Bad `select` values remain ERRORs.
 */
export function checkSchemaConformance(
  groups: ElementGroup[],
  templateConcepts: Concept[],
  d: Diagnostics,
  opts?: { unknownProperty?: 'warning' | 'ignore' },
): void {
  for (const diag of checkElementsAgainstSchema(groups, templateConcepts, {
    unknownProperty: opts?.unknownProperty ?? 'ignore',
  })) {
    d.add({ ...diag, path: `elements.${diag.path}` })
  }
}

/** First L1 that reserves `sources::` and scopes `citation` to `changes.evidence`. */
const PROVENANCE_BAN_FLOOR = 'V_0-6-0'

function versionParts(token: string): [number, number, number] | undefined {
  const m = /^V_(\d+)-(\d+)-(\d+)$/i.exec(token)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : undefined
}

/**
 * True when `scope` names an L1 (`iNNfo_V_x-y-z`) at or after `floor`. The
 * comparison is numeric per component (`V_0-10-0` is later than `V_0-6-0`), and
 * only L1 tokens count: a bluepriNNt version such as `business_V_0-9-0` is not
 * an L1 pin.
 */
export function l1AtLeast(scope: string, floor: string): boolean {
  const min = versionParts(floor)
  if (!min) return false
  for (const m of scope.matchAll(/iNNfo_(V_\d+-\d+-\d+)/gi)) {
    const v = versionParts(m[1])
    if (!v) continue
    for (let i = 0; i < 3; i++) {
      if (v[i] !== min[i]) {
        if (v[i] > min[i]) return true
        break
      }
      if (i === 2) return true
    }
  }
  return false
}

/**
 * Provenance ban on L3 (change-provenance A13): a kNNowledge document declares
 * no citation syntax of its own.
 *
 * - `SOURCES_FIELD_BANNED`: an element field named `sources`/`source`.
 * - `CITATION_FIELD_BANNED`: any other field the schema declares `type:: citation`
 *   (or a field whose declared `type:: citation` comes from a non-`changes` parent).
 *   The ONE allowed citation is `changes.evidence`, identified by the parent
 *   blueprint name — no exemption list.
 * - `conflicts::` is a pointer (`type:: address`); a plain unit pointer is fine
 *   and only a `sources::`-shaped value is reported (as the sources ban above).
 *
 * L2 templates are exempt: they DEFINE the `citation` type. The ban is scoped by
 * L1 version: it fires only for a document whose bluepriNNt (or whose own
 * `parent_spec`) pins an L1 at or after V_0-6-0, the L1 that reserves `sources::`
 * and scopes `citation` to `changes.evidence` (`l1AtLeast`, numeric comparison,
 * so a repin to a later L1 cannot disable it). A document pinned to an older L1 stays valid
 * under that L1 — the bluepriNNts that adopt V_0-6-0 are the ones this change
 * repins (`changes`, `sidecar`, `visual-catalog`, A14).
 */
export function checkProvenanceBan(
  model: ParsedKnowledge,
  schema: BlueprintSchema | undefined,
  d: Diagnostics,
  l1Version?: string,
): void {
  if (model.frontmatter?.level !== 3) return
  const parent = (model.frontmatter?.parent_spec ?? {}) as { name?: string; url?: string }
  const parentName = String(parent.name ?? '')
  const parentUrl = String(parent.url ?? '')
  const scope = `${l1Version ?? ''} ${parentName} ${parentUrl}`
  // A14: the ban is version-independent. Every L3 document declares no citation
  // of its own, whatever L1 its bluepriNNt pins.
  void scope
  const isChangesDocument = parentName.trim().toLowerCase().startsWith('changes')

  for (const [concept, elements] of model.elements.entries()) {
    for (const el of elements) {
      for (const fieldName of Object.keys(el.fields ?? {})) {
        const lower = fieldName.toLowerCase()
        const path = `${concept}#${el.name}.${fieldName}`
        if (lower === 'sources' || lower === 'source') {
          d.error(
            path,
            `"${fieldName}::" is banned on L3; provenance is the applied change's evidence`,
            {
              code: 'SOURCES_FIELD_BANNED',
            },
          )
          continue
        }
        if (lower === 'conflicts') continue
        const declared = schema ? findDeclaredField(schema, concept, fieldName) : undefined
        if (declared?.type === 'citation' && !(isChangesDocument && lower === 'evidence')) {
          d.error(
            path,
            `a "citation" field is banned on L3 (the only allowed citation is changes.evidence): "${fieldName}::"`,
            { code: 'CITATION_FIELD_BANNED' },
          )
        }
      }
    }
  }
}

/**
 * Validate concept-level field values once against the concept's declared Field (R-CF-01).
 * Invalid values report ERROR with path naming the concept and Field.
 */
export function checkConceptFields(
  model: ParsedKnowledge,
  templateConcepts: Concept[],
  d: Diagnostics,
): void {
  if (!model.conceptFields) return

  for (const [conceptName, fields] of Object.entries(model.conceptFields)) {
    const conceptDef = matchConcept(conceptName, templateConcepts)
    if (!conceptDef) continue

    const fieldByName = new Map((conceptDef.fields || []).map((f) => [f.name.toLowerCase(), f]))

    for (const [key, rawVal] of Object.entries(fields)) {
      const fieldDef = fieldByName.get(key.toLowerCase())
      if (!fieldDef) continue

      const fieldDiags = validateFieldValue(fieldDef, rawVal, `concepts.${conceptDef.name}.${key}`)
      for (const diag of fieldDiags) {
        d.add(diag)
      }
    }
  }
}

/**
 * Matrix cell values must belong to the declared `values` set (R-MM-08). The
 * empty cell `-` and the boolean marker `X` are always accepted; an undeclared
 * matrix is a WARNING.
 */
export function checkMatrixCells(
  model: ParsedKnowledge,
  templateMatrices: MatrixDecl[],
  d: Diagnostics,
): void {
  for (const matrix of model.matrices) {
    const decl = templateMatrices.find((m) => m.name.toLowerCase() === matrix.name.toLowerCase())
    if (!decl) {
      d.warn(`matrices.${matrix.name}`, `Matrix "${matrix.name}" is not declared in template`)
      continue
    }
    const declaredValues = Array.isArray(decl.values)
      ? (decl.values as string[]).map((v) => v.toLowerCase())
      : undefined
    if (!declaredValues || declaredValues.length === 0) continue
    for (const cell of matrix.cells) {
      const raw = cell.value
      if (raw === '-' || raw === '' || raw === 'X' || raw === 'x') continue
      if (!declaredValues.includes(raw.toLowerCase())) {
        d.warn(
          `matrices.${matrix.name}.cells["${cell.row}"]["${cell.col}"]`,
          `Matrix "${matrix.name}" cell value "${raw}" is not in the declared value set: ${(decl.values as string[]).join(', ')}`,
        )
      }
    }
  }
}
