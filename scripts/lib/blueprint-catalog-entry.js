/**
 * scripts/lib/blueprint-catalog-entry.js
 *
 * What a curated third-party catalog entry must declare (blueprint-curated-catalog).
 *
 * Curation is an organizational decision recorded in the catalog, and the catalog is the
 * only place that record says "reviewed" (D1/D2). A third-party entry therefore carries
 * three things a first-party release does not need:
 *
 *   - `package_url`: where the package is published, because `release_tag` describes a
 *     first-party release and cannot describe a package published elsewhere;
 *   - `digest`: `sha256:<hex>` of the published archive. Curation is a claim and a claim
 *     needs something to point at, so a package with no digest cannot be curated —
 *     installing it by URL stays possible, being admitted does not;
 *   - `author`: the publisher the organization reviewed.
 *
 * A package cannot curate itself: no field a package declares creates or modifies an
 * entry, and validation reads only the catalog it is handed.
 */

'use strict'

/** The fields a curated (third-party) entry must carry besides the ones it already has. */
const CURATED_ENTRY_FIELDS = ['package_url', 'digest', 'author']

const DIGEST_RE = /^sha256:[0-9a-f]{64}$/

/**
 * True when the entry declares itself curated third-party. `tier` is the catalog's own
 * vocabulary (`type: 'third-party'`); `third_party` is the channel vocabulary. Either
 * says the same thing, and neither is ever set by a package.
 *
 * @param {unknown} entry
 * @returns {boolean}
 */
function isThirdPartyEntry(entry) {
  if (!entry || typeof entry !== 'object') return false
  const value = /** @type {Record<string, unknown>} */ (entry)
  // An explicit `third_party: false` is a first-party claim and wins: a stale `tier`
  // string left over from a demoted entry must not re-curate it.
  if (value.third_party === false) return false
  return value.third_party === true || value.tier === 'third-party' || value.type === 'third-party'
}

/**
 * Every problem that keeps one entry out of the curated catalog.
 *
 * @param {unknown} entry
 * @returns {Array<{ name: string, field: string, message: string }>}
 */
function thirdPartyCatalogProblems(entry) {
  if (!isThirdPartyEntry(entry)) return []
  const value = /** @type {Record<string, unknown>} */ (entry)
  const name = typeof value.name === 'string' && value.name ? value.name : '(unnamed)'
  /** @type {Array<{ name: string, field: string, message: string }>} */
  const problems = []

  const packageUrl = value.package_url
  if (typeof packageUrl !== 'string' || !isHttpUrl(packageUrl)) {
    problems.push({
      name,
      field: 'package_url',
      message: `catalog entry "${name}" is curated third-party but declares no usable package_url (an http(s) address where the package is published)`,
    })
  }

  const digest = value.digest
  if (typeof digest !== 'string' || !DIGEST_RE.test(digest.toLowerCase())) {
    problems.push({
      name,
      field: 'digest',
      message: `catalog entry "${name}" is curated third-party but declares no digest; a package without a sha256:<hex> of its archive cannot be curated (install it by URL instead)`,
    })
  }

  const author = value.author
  if (typeof author !== 'string' || author.trim() === '') {
    problems.push({
      name,
      field: 'author',
      message: `catalog entry "${name}" is curated third-party but names no author (the publisher the organization reviewed)`,
    })
  }

  return problems
}

/**
 * The problems of a whole catalog document, flattened. Empty means every curated entry
 * is admissible.
 *
 * @param {{ blueprints?: Record<string, unknown> } | null | undefined} catalog
 * @returns {Array<{ name: string, field: string, message: string }>}
 */
function assertCuratedCatalog(catalog) {
  const blueprints = catalog && typeof catalog === 'object' ? catalog.blueprints : null
  if (!blueprints || typeof blueprints !== 'object') return []
  /** @type {Array<{ name: string, field: string, message: string }>} */
  const problems = []
  for (const [key, entry] of Object.entries(blueprints)) {
    const objectEntry =
      entry && typeof entry === 'object' && !Array.isArray(entry)
        ? /** @type {Record<string, unknown>} */ (entry)
        : null
    // The lock/catalog key is the entry's name when the entry itself omits one.
    for (const problem of thirdPartyCatalogProblems({ ...(objectEntry || {}), name: key })) {
      problems.push(problem)
    }
  }
  return problems
}

/** `http(s)` address, nothing else: a publisher on a static host still passes. */
function isHttpUrl(value) {
  try {
    const parsed = new URL(String(value))
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch (_) {
    return false
  }
}

module.exports = {
  CURATED_ENTRY_FIELDS,
  DIGEST_RE,
  assertCuratedCatalog,
  isThirdPartyEntry,
  thirdPartyCatalogProblems,
}
