import { ParsedKnowledge, ElementNode, MatrixData, SpecFrontmatter } from '../types/index.js'
import { parseFrontmatter } from './yaml.js'
import { stringify as yamlStringify } from 'yaml'
import { printTaxonomyNode } from './taxonomy.js'
import { parsePropertyValue } from './sections.js'
import { matrixAxes } from '../matrix.js'
import { parseCitation, serializeKnowledgeUnitRef } from '../sourceRef.js'

/**
 * Serializes a property value into the unified `key:: value` form.
 *
 * `rawText`, when provided, is the exact RHS text `parseKnowledge` originally
 * read for this field (`ElementNode.rawFields[key]`). When re-parsing it
 * still produces the current `value` — i.e. the field was not touched by a
 * mutation since it was read — it is re-emitted byte-for-byte, preserving
 * the author's own quoting and bracket choices (Requirement 5). Only a field
 * with no matching raw text (new, or changed by a mutation) falls through to
 * the canonical rules below.
 */
function serializePropertyValue(value: unknown, rawText?: string): string {
  if (rawText !== undefined && rawTextStillMatches(rawText, value)) {
    return rawText
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    // WikiLinks [[Name]]
    if (trimmed.startsWith('[[') && trimmed.endsWith(']]')) {
      return trimmed
    }
    return serializeScalarString(value)
  }
  if (Array.isArray(value)) {
    // If it contains a WikiLink, serialize elements individually
    const hasWikiLink = value.some(
      (v) => typeof v === 'string' && v.trim().startsWith('[[') && v.trim().endsWith(']]'),
    )
    if (hasWikiLink) {
      return `[${value.map((v) => serializePropertyValue(v)).join(', ')}]`
    }
    const list = serializeListValue(value)
    if (list !== null) return list
  }
  return JSON.stringify(value)
}

/** True when re-parsing `rawText` yields the same value currently held —
 *  i.e. nothing mutated this field since `parseKnowledge` read it. */
function rawTextStillMatches(rawText: string, value: unknown): boolean {
  try {
    return JSON.stringify(parsePropertyValue(rawText)) === JSON.stringify(value)
  } catch {
    return false
  }
}

/**
 * Canonical scalar-string grammar (Level-1 spec, "Unified Syntax"): plain
 * unquoted text by default, quoted only when the bare form would round-trip
 * through `parsePropertyValue` as something else (a number, boolean, `null`,
 * an empty value, a bracket/object literal, or leading/trailing whitespace).
 */
function serializeScalarString(value: string): string {
  if (needsQuoting(value)) return JSON.stringify(value)
  return value
}

function needsQuoting(value: string): boolean {
  if (value === '') return true
  if (value !== value.trim()) return true
  if (/\n/.test(value)) return true
  if (/^[[{"']/.test(value)) return true
  const lower = value.toLowerCase()
  if (lower === 'true' || lower === 'false' || lower === 'null') return true
  if (/^-?\d+$/.test(value) || /^-?\d+\.\d+$/.test(value)) return true
  return false
}

/**
 * Bracket-list grammar (Requirement 5), generalized from the citation-only
 * form it originally shipped as: a bracketed list of bare, unquoted items
 * joined with `, `. Returns `null` (caller falls through to the default
 * `JSON.stringify` path) when any item is not a plain string/number/boolean,
 * or a string item contains a character (`,` `[` `]`) that the naive
 * comma-split reader (`parsePropertyValue`) cannot round-trip safely.
 */
function serializeListValue(value: unknown[]): string | null {
  if (value.length === 0) return '[]'
  if (!value.every(isSafeListItem)) return null
  return `[${value.map(String).join(', ')}]`
}

function isSafeListItem(v: unknown): boolean {
  if (typeof v === 'number' || typeof v === 'boolean') return true
  return typeof v === 'string' && !/[,[\]]/.test(v)
}

/**
 * True when re-parsing `rawFrontmatter` yields the frontmatter currently
 * held — i.e. nothing mutated it since `parseKnowledge` read it, so the author's
 * own text (key order, quoting, and any key outside the constructed path's
 * allow-list) can be re-emitted verbatim.
 */
function rawFrontmatterStillMatches(rawFrontmatter: string, fm: SpecFrontmatter): boolean {
  try {
    const reparsed = parseFrontmatter(rawFrontmatter, () => {})
    return JSON.stringify(reparsed) === JSON.stringify(fm)
  } catch {
    return false
  }
}

/**
 * Frontmatter keys that the constructed emit path handles explicitly. Any other key
 * present in the parsed frontmatter is unrecognised by that path, so it is
 * re-emitted verbatim at the end of the block (see `serializeKnowledge`). That
 * keeps a managed mutation of one known key — a `bump_version`, for instance —
 * from silently dropping the rest, such as a blueprint's `procedures` or
 * `relationship_types`.
 */
const CONSTRUCTED_FRONTMATTER_KEYS = new Set([
  'spec_version',
  'spec_url',
  'knowledge_slug',
  'workspace_id',
  'level',
  'parent_spec',
  'knowledge_version',
  'blueprint_version',
  'blueprint_name',
  'title',
  'matrices',
  'concepts',
])

/**
 * Quote a constructed-frontmatter scalar. A JSON string literal is a valid YAML
 * double-quoted scalar, so quotes, backslashes and newlines in the value are
 * escaped instead of breaking the YAML (or smuggling in another key).
 */
function q(value: unknown): string {
  return JSON.stringify(String(value))
}

export function serializeKnowledge(model: ParsedKnowledge): string {
  const lines: string[] = []
  const fm = model.frontmatter
  const useRawFrontmatter =
    model.rawFrontmatter !== undefined && rawFrontmatterStillMatches(model.rawFrontmatter, fm)
  if (useRawFrontmatter) {
    lines.push(...model.rawFrontmatter!.split('\n'))
  } else {
    lines.push('---')
    if (fm.level !== 3 || fm.spec_version) {
      // Fallback only reached for a non-level-3 doc that somehow lacks an
      // explicit spec_version; track the adopted L1 (iNNfo_V_0-5-0), not superseded.
      lines.push(`spec_version: ${q(fm.spec_version || 'V_0-5-0')}`)
    }
    if (fm.spec_url) {
      lines.push(`spec_url: ${q(fm.spec_url)}`)
    }
    if (fm.knowledge_slug) {
      lines.push(`knowledge_slug: ${q(fm.knowledge_slug)}`)
    }
    if (fm.workspace_id) {
      lines.push(`workspace_id: ${q(fm.workspace_id)}`)
    }
    if (fm.level !== undefined) lines.push(`level: ${fm.level}`)
    if (fm.parent_spec) {
      lines.push('parent_spec:')
      lines.push(`  name: ${q(fm.parent_spec.name)}`)
      lines.push(`  url: ${q(fm.parent_spec.url)}`)
    }
    if (fm.knowledge_version) {
      lines.push(`knowledge_version: ${q(fm.knowledge_version)}`)
    }
    if (fm.blueprint_version) lines.push(`blueprint_version: ${q(fm.blueprint_version)}`)
    if (fm.blueprint_name) lines.push(`blueprint_name: ${q(fm.blueprint_name)}`)
    if (fm.title) lines.push(`title: ${q(fm.title)}`)

    // Matrix declarations
    const matrices = fm.matrices as
      | Array<{
          name: string
          slug?: string
          source: string
          target: string
          params?: string
          values?: string[]
          widgetType?: string
          description?: string
          label?: string
          min_color?: string
          max_color?: string
        }>
      | undefined
    if (matrices && matrices.length > 0) {
      lines.push('matrices:')
      for (const m of matrices) {
        lines.push(`  - name: ${q(m.name)}`)
        if (m.slug) lines.push(`    slug: ${q(m.slug)}`)
        lines.push(`    source: ${q(m.source)}`)
        lines.push(`    target: ${q(m.target)}`)
        if (m.values && m.values.length > 0) {
          lines.push(`    values: [${m.values.map(q).join(', ')}]`)
        } else if (m.params) {
          lines.push(`    params: ${q(m.params)}`)
        }
        if (m.widgetType) lines.push(`    widgetType: ${q(m.widgetType)}`)
        if (m.description) lines.push(`    description: ${q(m.description)}`)
        if (m.label) lines.push(`    label: ${q(m.label)}`)
        if (m.min_color) lines.push(`    min_color: ${q(m.min_color)}`)
        if (m.max_color) lines.push(`    max_color: ${q(m.max_color)}`)
      }
    }

    // Concept declarations (level-2 templates, legacy frontmatter form)
    if (fm.concepts && fm.concepts.length > 0) {
      lines.push('concepts:')
      for (const c of fm.concepts) {
        lines.push(`  - name: ${q(c.name)}`)
        if (c.slug) lines.push(`    slug: ${q(c.slug)}`)
        if (c.icon) lines.push(`    icon: ${q(c.icon)}`)
        if (c.type) lines.push(`    type: ${q(c.type)}`)
        if (c.color) lines.push(`    color: ${q(c.color)}`)
        if (c.weight !== undefined) lines.push(`    weight: ${c.weight}`)
      }
    }

    // Re-emit any frontmatter key the constructed path does not recognise
    // (blueprint-specific keys such as `procedures` and `relationship_types`,
    // or arbitrary custom keys). Without this, mutating one known key switches
    // `serializeKnowledge` off the raw-frontmatter path and silently drops the
    // rest — the exact data loss a `bump_version` used to cause.
    for (const [key, value] of Object.entries(fm)) {
      if (CONSTRUCTED_FRONTMATTER_KEYS.has(key) || value === undefined) continue
      lines.push(yamlStringify({ [key]: value }).trim())
    }

    lines.push('---')
  }
  lines.push('')
  // The preamble is an author-owned channel: whatever sits between the
  // frontmatter and the first `# NN` heading is reproduced verbatim. It is
  // optional, so a document whose author wrote none is emitted with no banner
  // at all rather than a boilerplate one.
  if (model.rawPreamble) {
    lines.push(...model.rawPreamble.split('\n'))
    lines.push('')
  }

  // AD-2: `model.sectionOrder` (when present) drives emission order, so a
  // `# NN Analysis` text section authored above the element sections stays
  // above them. Each `emit*` below is idempotent (guarded by an "already
  // emitted" set) so the same entry can be dispatched twice — once while
  // walking `sectionOrder`, once while appending anything sectionOrder
  // didn't cover (sections created by a mutation after parsing) — without
  // double-printing.
  // Whether this document put a blank line between a `# NN` heading and the
  // first line of its body. `fallback` is what a programmatically built model
  // (no recorded source) gets for that kind of section.
  const headingBlankLine = (sectionKey: string, fallback: boolean) =>
    model.sectionBlankLine?.[sectionKey.toLowerCase()] ?? fallback

  let indexEmitted = false
  const emitIndex = () => {
    if (indexEmitted) return
    indexEmitted = true
    if (model.taxonomy.length === 0) return
    lines.push('# NN index')
    if (headingBlankLine('index', false)) lines.push('')
    const hasEmptyParent = model.taxonomy.some((e) => e.parent === '')
    if (hasEmptyParent) {
      printTaxonomyNode('', model.taxonomy, lines, -1)
    } else {
      const allParents = new Set(model.taxonomy.map((e) => e.parent))
      const allChildren = new Set(model.taxonomy.map((e) => e.child))
      const rootNames = [...allParents].filter((p) => !allChildren.has(p))
      for (const rootName of rootNames) {
        printTaxonomyNode(rootName, model.taxonomy, lines, 0)
      }
    }
    lines.push('')
  }

  const emittedConcepts = new Set<string>()
  const emittedElements = new Set<ElementNode>()
  const allElements: ElementNode[] = []
  for (const [, list] of model.elements.entries()) {
    allElements.push(...list)
  }

  const isChildOf = (ch: ElementNode, node: ElementNode): boolean =>
    Boolean(
      (ch.parentSlug && node.slug && ch.parentSlug.toLowerCase() === node.slug.toLowerCase()) ||
      (ch.parentElement &&
        ch.parentElement.concept.toLowerCase() === node.type.toLowerCase() &&
        (ch.parentElement.name.toLowerCase() === node.name.toLowerCase() ||
          (ch.parentElement.slug &&
            node.slug &&
            ch.parentElement.slug.toLowerCase() === node.slug.toLowerCase()))),
    )
  // A nested element is written under its parent, never by its own concept
  // section: a section emitted before the parent's (an empty `# NN Layer`
  // above `# NN Preset`) would otherwise pull it out of the parent. An element
  // whose parent is not in the model has no other place, so its section keeps it.
  //
  // "Written under its parent" only holds when the parent chain ends at an
  // element a section emits. Elements in a parent cycle (or hanging below one)
  // never reach such an element: nobody would emit them and they would vanish on
  // the next serialize. Those stay with their own concept section.
  //
  // Every element is indexed once under the keys `isChildOf` matches on, so
  // parents are looked up rather than scanned for, with one lower-casing each.
  const keyIndex = new Map<string, ElementNode[]>()
  const indexKey = (key: string, node: ElementNode) => {
    const list = keyIndex.get(key)
    if (list) list.push(node)
    else keyIndex.set(key, [node])
  }
  for (const node of allElements) {
    const concept = node.type.toLowerCase()
    if (node.slug) {
      indexKey(`s|${node.slug.toLowerCase()}`, node)
      indexKey(`cs|${concept}|${node.slug.toLowerCase()}`, node)
    }
    indexKey(`cn|${concept}|${node.name.toLowerCase()}`, node)
  }
  const parentsOf = (ch: ElementNode): ElementNode[] => {
    const keys: string[] = []
    if (ch.parentSlug) keys.push(`s|${ch.parentSlug.toLowerCase()}`)
    if (ch.parentElement) {
      const concept = ch.parentElement.concept.toLowerCase()
      keys.push(`cn|${concept}|${ch.parentElement.name.toLowerCase()}`)
      if (ch.parentElement.slug) {
        keys.push(`cs|${concept}|${ch.parentElement.slug.toLowerCase()}`)
      }
    }
    const found = new Set<ElementNode>()
    for (const key of keys) {
      for (const p of keyIndex.get(key) ?? []) if (p !== ch) found.add(p)
    }
    return [...found]
  }
  const withParent = new Set<ElementNode>()
  const childrenOf = new Map<ElementNode, ElementNode[]>()
  const rooted = new Set<ElementNode>()
  const queue: ElementNode[] = []
  for (const node of allElements) {
    const parents = parentsOf(node)
    if (parents.length === 0) {
      rooted.add(node)
      queue.push(node)
      continue
    }
    withParent.add(node)
    for (const p of parents) {
      const list = childrenOf.get(p)
      if (list) list.push(node)
      else childrenOf.set(p, [node])
    }
  }
  for (let i = 0; i < queue.length; i++) {
    for (const child of childrenOf.get(queue[i]) ?? []) {
      if (!rooted.has(child)) {
        rooted.add(child)
        queue.push(child)
      }
    }
  }
  const hasParentInModel = (ch: ElementNode): boolean => withParent.has(ch) && rooted.has(ch)

  const emitElement = (node: ElementNode, depth: number, isLast: boolean) => {
    emittedElements.add(node)
    const hDepth = node.headingDepth || depth
    const hashes = '#'.repeat(hDepth)
    lines.push(`${hashes} NN ${node.type}: ${node.name}`)
    // An authored `slug::` is an identity declaration and leads the
    // element. A derived slug is not written: see `slugExplicit`.
    if (node.slugExplicit && node.slug) lines.push(`slug:: ${node.slug}`)
    // Element metadata captured between the heading and the first field, in place.
    if (node.rawLeading) {
      for (const leading of node.rawLeading) lines.push(leading)
    }
    for (const [k, v] of Object.entries(node.fields)) {
      lines.push(`${k}:: ${serializePropertyValue(v, node.rawFields?.[k])}`)
    }
    if (node.description) {
      if (node.descriptionBlankLine) lines.push('')
      for (const descLine of node.description.split('\n')) {
        lines.push(descLine)
      }
    }

    // Emit nested child elements immediately after parent body
    const children = allElements.filter((ch) => !emittedElements.has(ch) && isChildOf(ch, node))

    if (children.length > 0) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') {
        lines.push('')
      }
      children.forEach((child, cIdx) => {
        const isChildLast = cIdx === children.length - 1
        emitElement(child, hDepth + 1, isChildLast)
      })
    }

    if (isLast || node.trailingBlankLine !== false) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') {
        lines.push('')
      }
    }
  }

  const emitConceptSection = (conceptName: string) => {
    const key = conceptName.toLowerCase()
    if (emittedConcepts.has(key)) return
    emittedConcepts.add(key)
    const elementNodes = model.elements.get(conceptName)
    const rawBody = model.rawSections?.[conceptName]
    const pending = elementNodes?.filter((n) => !emittedElements.has(n)) ?? []
    const unEmitted = pending.filter((n) => !hasParentInModel(n))
    const hasUnEmitted = unEmitted.length > 0
    const cFields = model.conceptFields?.[conceptName]
    const hasConceptFields = cFields && Object.keys(cFields).length > 0
    // An authored section whose elements all live under a parent keeps its heading.
    const authoredNestedOnly =
      pending.length > 0 &&
      !hasUnEmitted &&
      (model.sectionOrder ?? []).some((entry) => entry.toLowerCase() === key)
    if (!hasUnEmitted && (!rawBody || !rawBody.trim()) && !hasConceptFields && !authoredNestedOnly)
      return

    lines.push(`# NN ${conceptName}`)
    const hasProperties = Boolean(hasConceptFields)
    if (headingBlankLine(conceptName, true) && !hasProperties) {
      lines.push('')
    }
    if (hasConceptFields) {
      for (const [k, v] of Object.entries(cFields)) {
        const raw = model.rawConceptFields?.[conceptName]?.[k]
        lines.push(`${k}:: ${serializePropertyValue(v, raw)}`)
      }
    }
    if (hasProperties && (hasUnEmitted || (rawBody && rawBody.trim()))) {
      lines.push('')
    }
    if (hasUnEmitted) {
      unEmitted.forEach((node, idx) => {
        const isLast = idx === unEmitted.length - 1
        emitElement(node, 2, isLast)
      })
    } else if (rawBody) {
      lines.push(rawBody)
      lines.push('')
    } else if (lines[lines.length - 1] !== '' || !authoredNestedOnly) {
      lines.push('')
    }
  }

  const matrixBlankLine = (name: string) => headingBlankLine(`matrices: ${name}`, false)

  const emitMatrixTable = (matrix: MatrixData) => {
    // Preserve declaration-only matrices (no cells) too: a `# NN matrices:`
    // block that only declares the matrix must not silently vanish on
    // round-trip, otherwise the tree loses the matrix entirely.
    lines.push(`# NN matrices: ${matrix.name}`)
    if (matrixBlankLine(matrix.name)) lines.push('')
    // Only cells are data. `-` is written as the hole marker for a pair with no
    // cell, which the parser reads back as absent; the axes keep the table order.
    const { rows, cols } = matrixAxes(matrix)
    const cellMap = new Map(matrix.cells.map((c) => [`${c.row}||${c.col}`, c.value]))

    // Axis labels are emitted exactly as held, empty ones included. An
    // earlier `Row` / `Col` placeholder was substituted here for label-less
    // matrices; it invented axis names that came back as real data on the
    // next parse, which breaks round-trip identity and idempotency
    // (Requirements 1 and 2). Cosmetics do not outrank fidelity.
    const headerLine = `| ${matrix.source} \\ ${matrix.target} | ${cols.join(' | ')} |`
    const sepLine = `| :--- | ${cols.map(() => ':---:').join(' | ')} |`
    lines.push(headerLine)
    lines.push(sepLine)
    for (const row of rows) {
      const vals = cols.map((c) => cellMap.get(`${row}||${c}`) || '-')
      lines.push(`| ${row} | ${vals.join(' | ')} |`)
    }
    lines.push('')
  }

  const emittedMatrices = new Set<string>()
  const emitMatrixSection = (matrixName: string) => {
    const key = matrixName.toLowerCase()
    if (emittedMatrices.has(key)) return
    emittedMatrices.add(key)
    const matrix = model.matrices.find((m) => m.name.toLowerCase() === key)
    if (matrix) emitMatrixTable(matrix)
  }

  // A top-level section the grammar does not model (an app/template prose
  // block, or any `# Heading` that is not `# NN …`). Re-emitted verbatim so a
  // managed mutation elsewhere in the document cannot drop it.
  const emittedOpaque = new Set<string>()
  const emitOpaqueSection = (title: string) => {
    if (emittedOpaque.has(title)) return
    emittedOpaque.add(title)
    const text = model.rawOtherSections?.[title]
    if (!text || !text.trim()) return
    for (const line of text.split('\n')) lines.push(line)
    lines.push('')
  }
  const isOpaque = (entry: string) =>
    model.rawOtherSections !== undefined &&
    Object.prototype.hasOwnProperty.call(model.rawOtherSections, entry)

  for (const entry of model.sectionOrder ?? []) {
    if (entry === 'index') emitIndex()
    else if (entry.startsWith('matrices: ')) emitMatrixSection(entry.slice('matrices: '.length))
    else if (isOpaque(entry)) emitOpaqueSection(entry)
    else emitConceptSection(entry)
  }

  // Anything not covered by `sectionOrder` — either because the model was
  // built programmatically (no `sectionOrder` at all) or because a mutation
  // added it after parsing — is appended here, in current insertion order.
  emitIndex()
  for (const [conceptName] of model.elements.entries()) emitConceptSection(conceptName)
  if (model.conceptFields) {
    for (const conceptName of Object.keys(model.conceptFields)) emitConceptSection(conceptName)
  }
  if (model.rawSections) {
    for (const conceptName of Object.keys(model.rawSections)) emitConceptSection(conceptName)
  }
  for (const matrix of model.matrices) emitMatrixSection(matrix.name)
  if (model.rawOtherSections) {
    for (const title of Object.keys(model.rawOtherSections)) emitOpaqueSection(title)
  }

  // Last line of defence: an element nothing emitted is written under a repeat
  // of its concept heading rather than dropped.
  let leftoverConcept: string | undefined
  for (const node of allElements) {
    if (emittedElements.has(node)) continue
    if (node.type !== leftoverConcept) {
      leftoverConcept = node.type
      lines.push(`# NN ${node.type}`, '')
    }
    emitElement(node, 2, true)
  }

  return lines.join('\n')
}
