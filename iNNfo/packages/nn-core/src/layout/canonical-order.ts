import type { TaxonomyEdge } from '../types/index.js'

/** The slice of a blueprint schema the canonical section order is derived from. */
export interface CanonicalOrderSchema {
  concepts: ReadonlyArray<{ name: string }>
  taxonomy?: readonly TaxonomyEdge[]
}

/**
 * The blueprint's canonical concept order, lowercased name -> rank (UP-07).
 *
 * The ROOT concepts of the `# NN index` come first, in index order, then every other
 * concept in the order the index first names it, then the body declarations the index
 * does not name. So `Series` (a root) precedes `Preset`, and both precede `Scene` and
 * `Layer` (children), whatever order the changes that created the sections arrived in.
 */
export function canonicalConceptRank(schema: CanonicalOrderSchema): Map<string, number> {
  const taxonomy = schema.taxonomy ?? []
  const rank = new Map<string, number>()
  const push = (name: string): void => {
    const key = name.trim().toLowerCase()
    if (key !== '' && !rank.has(key)) rank.set(key, rank.size)
  }
  for (const edge of taxonomy) if (!edge.parent) push(edge.child)
  for (const edge of taxonomy) {
    push(edge.parent)
    push(edge.child)
  }
  for (const c of schema.concepts) push(c.name)
  return rank
}

/**
 * Concepts the blueprint declares ONLY as children (a `Layer` under a Preset or Scene):
 * they never get a top-level section of their own, their rows nest under a parent.
 */
export function childOnlyConcepts(schema: CanonicalOrderSchema): Set<string> {
  const taxonomy = schema.taxonomy ?? []
  const roots = new Set(taxonomy.filter((e) => !e.parent).map((e) => e.child.toLowerCase()))
  const out = new Set<string>()
  for (const edge of taxonomy) {
    const child = edge.child.toLowerCase()
    if (edge.parent && !roots.has(child)) out.add(child)
  }
  return out
}

/**
 * Inserts each name of `added` into `order` at its canonical place: before the first
 * entry the blueprint ranks after it. Entries already in `order` never move, so a
 * document's own layout survives byte-for-byte; unknown names go last.
 */
export function insertCanonically(
  order: string[],
  added: readonly string[],
  rank: ReadonlyMap<string, number>,
): void {
  const rankOf = (name: string): number => rank.get(name.toLowerCase()) ?? Number.MAX_SAFE_INTEGER
  for (const name of added) {
    const r = rankOf(name)
    const ranked = (entry: string): boolean => rank.has(entry.toLowerCase())
    let at = order.findIndex((entry) => ranked(entry) && rankOf(entry) > r)
    if (at === -1) {
      // Nothing ranks after it: right after the last concept section, so it stays above
      // the matrices and opaque sections that close the document.
      let last = -1
      order.forEach((entry, i) => {
        if (ranked(entry)) last = i
      })
      at = last === -1 ? order.length : last + 1
    }
    order.splice(at, 0, name)
  }
}
