/**
 * What an instance model of a distributed concept is when it is born, derived from the
 * declaration alone.
 *
 * A concept that another distributed concept is placed inside (`container::`) is the
 * scope document of that level: `coNNtent` places `Video` inside a `Series`, so a
 * Series instance is the `series` scope its episodes resolve through. It declares that
 * about itself (`scope: true`) instead of carrying values of its own level, which would
 * hand one series' settings to every series the template later declares.
 */
import type { ConceptStorage } from '../schema/storage.js'

/** The shape an instance model of a concept is born with. */
export type InstanceBasis = { kind: 'registry'; scope: { level: string } } | { kind: 'instance' }

/** Declared storage of `concept`, matched by name the way the placement rules match it. */
function storageOf(
  concept: string,
  declarations: ReadonlyMap<string, ConceptStorage>,
): ConceptStorage | undefined {
  const wanted = concept.trim().toLowerCase()
  for (const [name, storage] of declarations) {
    if (String(name ?? '').toLowerCase() === wanted) return storage
  }
  return undefined
}

/**
 * The basis of an instance of `concept`: the scope document when another distributed
 * concept is placed inside it, the plain instance otherwise.
 *
 * The declaration says which instances are scopes, not which elements a scope holds:
 * `coNNtent` places `Video` inside a `Series` and also keeps `Scene Kind` and `Chrome`
 * as plain elements OF the series, and no rule separates the two. So the basis is the
 * identity an instance declares about itself — its root and its slug — and nothing
 * else; every other element a run needs is added by a recorded change.
 */
export function instanceBasisOf(
  concept: string,
  declarations: ReadonlyMap<string, ConceptStorage>,
): InstanceBasis {
  const own = storageOf(concept, declarations)
  if (own?.mode !== 'distributed') return { kind: 'instance' }
  const wanted = concept.trim().toLowerCase()
  const holdsAnother = [...declarations.values()].some(
    (storage) =>
      storage.mode === 'distributed' && storage.container?.trim().toLowerCase() === wanted,
  )
  if (!holdsAnother) return { kind: 'instance' }
  // The level this document supplies is the one its own events name: the container it
  // is placed inside, else the literal first folder segment of its placement.
  const segments = (own.placement ?? '').split('/').filter(Boolean)
  const level =
    own.container?.toLowerCase() ??
    (segments.length > 0 && !segments[0].startsWith('{') ? segments[0] : undefined)
  if (!level) return { kind: 'instance' }
  return { kind: 'registry', scope: { level } }
}
