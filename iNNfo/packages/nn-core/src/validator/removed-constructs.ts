import type { ParsedKnowledge, ValidationError, MatrixData } from '../types/index.js'
const MARKER_DEFINITION = 'Marker Definition'
import { parseMarkdownTable, normalizeSource } from '../parser/markdown.js'
import { slugify } from '../parser/slug.js'
import { slugifyHeading } from '../sourceRef.js'

/** One valued `item-markers` cell whose value is not carried by a field of the same name. */
export interface UnexpressedMarkerCell {
  /** Concept of the element (or the concept itself for a concept-level row); `''` when unresolved. */
  concept: string
  /** Element name as the matrix writes it. */
  element: string
  /** The marker (column) the value was scored on. */
  column: string
  value: string
}

/** True for the legacy `item-markers` matrix (`item-markers` or `item-markers matrix`). */
export function isItemMarkersMatrix(matrix: Pick<MatrixData, 'name'>): boolean {
  return /^item-markers(?:\s+matrix)?$/i.test(matrix.name.trim())
}

/** A flag cell carries no value: a symbol only (`X`, `!`, `*`, `✓`) or an `x`. */
function isFlagValue(value: string): boolean {
  return /^[^\p{L}\p{N}]+$/u.test(value) || value.toLowerCase() === 'x'
}

function sameName(a: string, b: string): boolean {
  const lower = a.toLowerCase()
  return (
    lower === b.toLowerCase() ||
    slugify(a).toLowerCase() === slugify(b).toLowerCase() ||
    slugifyHeading(a).toLowerCase() === slugifyHeading(b).toLowerCase()
  )
}

/** Whether `holder[marker]` already holds `value` (a scalar, or a list that contains it). */
function holdsValue(holder: Record<string, unknown> | undefined, marker: string, value: string) {
  if (!holder) return false
  const key = Object.keys(holder).find((k) => sameName(k, marker))
  if (key === undefined) return false
  const held = holder[key]
  const wanted = value.trim().toLowerCase()
  const parts = Array.isArray(held) ? held : [held]
  return parts.some(
    (p) =>
      String(p ?? '')
        .trim()
        .toLowerCase() === wanted,
  )
}

/**
 * The valued cells of every `item-markers` matrix that the document does not yet carry
 * as a field value: a non-empty, non-flag cell whose element (or concept) has no field
 * named after the marker holding that value. These are the cells `remove_matrix` would
 * silently discard.
 *
 * The rows of a canonical legacy matrix are the items and the columns the markers
 * (`Item \ Marker`); a matrix whose left axis is labelled `marker` is read the other way.
 */
export function findUnexpressedMarkerCells(parsed: ParsedKnowledge): UnexpressedMarkerCell[] {
  const found: UnexpressedMarkerCell[] = []
  for (const matrix of parsed.matrices ?? []) {
    if (!isItemMarkersMatrix(matrix)) continue
    const rowsAreMarkers = /marker/i.test(matrix.source ?? '')
    for (const cell of matrix.cells) {
      const value = cell.value.trim()
      if (value === '' || isFlagValue(value)) continue
      const item = rowsAreMarkers ? cell.col : cell.row
      const marker = rowsAreMarkers ? cell.row : cell.col

      let concept = ''
      let holder: Record<string, unknown> | undefined
      for (const [conceptName, nodes] of parsed.elements.entries()) {
        const node = nodes.find((n) => sameName(n.name, item) || (n.slug && sameName(n.slug, item)))
        if (node) {
          concept = conceptName
          holder = node.fields
          break
        }
      }
      if (!holder) {
        const conceptName = Object.keys(parsed.conceptFields ?? {}).find((c) => sameName(c, item))
        if (conceptName) {
          concept = conceptName
          holder = parsed.conceptFields?.[conceptName]
        }
      }
      if (!holdsValue(holder, marker, value)) {
        found.push({ concept, element: item, column: marker, value })
      }
    }
  }
  return found
}

/**
 * Checks for removed Marker constructs (Marker Definitions and item-markers matrix)
 * in Level-2 and Level-3 documents.
 * Emits exactly ONE `MARKERS_REMOVED` ERROR per document if either or both are found.
 */
export function checkRemovedMarkerConstructs(
  parsed: ParsedKnowledge,
  filePath?: string,
): ValidationError[] {
  const markerDefs = parsed.elements.get(MARKER_DEFINITION) ?? []
  const markers: string[] = markerDefs.map((el) => el.name)

  const matrixColumns: string[] = []
  const raw = parsed.rawContent || ''
  const normalized = normalizeSource(raw)

  // Detect # NN matrices: item-markers matrix in raw content
  const itemMarkersMatch = normalized.match(
    /^#\s+NN\s+matrices:\s*item-markers(?:\s+matrix)?\s*$/im,
  )
  if (itemMarkersMatch) {
    const afterHeading = normalized.slice(itemMarkersMatch.index! + itemMarkersMatch[0].length)
    const nextSection = afterHeading.search(/^#\s/m)
    const matrixBody = nextSection === -1 ? afterHeading : afterHeading.slice(0, nextSection)
    const rows = parseMarkdownTable(matrixBody)
    if (rows.length > 0) {
      const allCols = Object.keys(rows[0] || {})
      // The first column is Element / Concept (row header), rest are marker columns
      for (let i = 1; i < allCols.length; i++) {
        if (!matrixColumns.includes(allCols[i])) {
          matrixColumns.push(allCols[i])
        }
      }
    }
  }

  if (markers.length === 0 && matrixColumns.length === 0) {
    return []
  }

  const fileName = filePath || 'Document'

  // Construct message according to spec:
  // `<file> uses Marker Definitions (<names>) / an item-markers matrix (<columns>), removed in iNNfo V_0-5-0. A flag marker becomes a value of the tags Field (tags:: [name]). A valued marker becomes a declared Field (concept:: * or a list, with type/widget) whose cells become field:: value lines; concept rows become concept-level values; scores with no declared Field are dropped. Then delete the Marker Definition section or the item-markers matrix. Agents: submit the fix as a changeset.`
  const parts: string[] = []
  if (markers.length > 0) {
    parts.push(`Marker Definitions (${markers.join(', ')})`)
  }
  if (matrixColumns.length > 0) {
    parts.push(`an item-markers matrix (${matrixColumns.join(', ')})`)
  }
  const constructStr = parts.join(' / ')

  const message = `${fileName} uses ${constructStr}, removed in iNNfo V_0-5-0. A flag marker becomes a value of the tags Field (tags:: [name]). A valued marker becomes a declared Field (concept:: * or a list, with type/widget) whose cells become field:: value lines; concept rows become concept-level values; scores with no declared Field are dropped. Then delete the Marker Definition section or the item-markers matrix. Agents: submit the fix as a changeset.`

  return [
    {
      path: markers.length > 0 ? MARKER_DEFINITION : 'matrices.item-markers matrix',
      code: 'MARKERS_REMOVED',
      severity: 'error',
      message,
      promptHint: 'nn-innfo recipe MARKERS_REMOVED',
      filePath,
      meta: {
        markers,
        matrixColumns,
        // Valued cells no field carries yet: `remove_matrix` refuses to drop them
        // unless the changeset states the loss. Re-express each one first.
        unexpressibleCells: findUnexpressedMarkerCells(parsed),
      },
    },
  ]
}
