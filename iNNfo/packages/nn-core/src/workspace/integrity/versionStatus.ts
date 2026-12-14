/**
 * Platform-neutral template-version classification primitives.
 *
 * Ported verbatim (behaviour-for-behaviour) from
 * `skills/nn-preflight/scripts/lineage-audit.js:37-215` so the whole
 * cogNNitive ecosystem - the preflight CLI and `nn-mcp` -
 * classifies template versions through ONE implementation with no private copy.
 *
 * Pure: no `node:fs`, no `require`, no network of their own. Remote data (the
 * Level-2 template catalog) is always passed in by the caller.
 */

export interface SemVerTriple {
  major: number
  minor: number
  patch: number
}

/**
 * The five published classification values kept in exact parity with the
 * preflight CLI, plus the additive `unknown` — reachable ONLY when the catalog
 * is offline (`catalog === null`). `lineage-audit.js` skips its scan entirely
 * when the catalog is unreachable, so the CLI can never emit `unknown`.
 */
export type VersionStatus =
  'current' | 'upgrade-available' | 'ahead' | 'unlisted' | 'unpinned' | 'unknown'

/**
 * SemVer bump of the catalog `adopted` version over the model's pinned version.
 * `same` when equal, `null` when a version is unparseable, `none` when there is
 * no meaningful comparison (unpinned / unlisted / offline).
 */
export type VersionGap = 'same' | 'major' | 'minor' | 'patch' | 'none' | null

export interface VersionClassification {
  status: VersionStatus
  template: string | null
  pinned: string | null
  adopted: string | null
  gap: VersionGap
  detail?: string
}

/** One published version entry in the Level-2 template catalog. */
export interface TemplateCatalogVersion {
  blueprint_version: string
  spec_version?: string | null
  title?: string | null
  url?: string
}

/**
 * One template family in the Level-2 template catalog.
 *
 * `package_url`, `digest` and `author` describe a curated third-party entry: where the
 * unit is published, the `sha256:<hex>` pin of its archive, and the publisher the
 * organization reviewed. A curated third-party entry without a `digest` cannot be
 * admitted (`scripts/lib/blueprint-catalog-entry.js`), because curation is a claim and
 * a claim needs something to point at.
 */
export interface TemplateCatalogEntry {
  name: string
  adopted: string
  versions: TemplateCatalogVersion[]
  /** The release the entry was published in (`blueprints-v0.159.1`), when the generator stamped one. */
  release_tag?: string
  package_url?: string
  digest?: string
  author?: string
  third_party?: boolean
}

/**
 * What the installation knows about one installed unit, read from its provenance
 * record by the caller. Pure data: this module never reads the lock, the network or
 * the filesystem.
 */
export interface UnitProvenance {
  /** The channel that published it, when one did. */
  channel?: string | null
  /** True when the publishing channel is not the organization's own. */
  thirdParty?: boolean
  /** The version recorded as installed locally. */
  installed?: string | null
  /** The version the unit's own origin publishes; `null`/absent when unknown. */
  published?: string | null
}

/**
 * The machine-readable Level-2 blueprint catalog produced by
 * `scripts/blueprint-catalog.mjs`. Only `blueprints` participates in
 * classification; `frozen` families are deliberately excluded (they are never
 * an upgrade target).
 */
export interface TemplateCatalog {
  blueprints: Record<string, TemplateCatalogEntry>
  frozen?: Record<string, TemplateCatalogEntry>
  generator?: string
  warnings?: string[]
}

const VERSION_RE = /V_(\d+)-(\d+)-(\d+)/i

/** Extract `{ major, minor, patch }` from any string containing a `V_x-y-z` token. */
export function parseSemVer(v: string): SemVerTriple | null {
  const m = String(v).match(VERSION_RE)
  if (!m) return null
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) }
}

/**
 * Gap between two template versions as the SemVer bump of `adopted` over
 * `pinned`. Returns `same` | `major` | `minor` | `patch`, or `null` when either
 * side is unparseable.
 */
export function gapKind(pinned: string, adopted: string): VersionGap {
  const a = parseSemVer(pinned)
  const b = parseSemVer(adopted)
  if (!a || !b) return null
  if (a.major === b.major && a.minor === b.minor && a.patch === b.patch) return 'same'
  if (a.major !== b.major) return 'major'
  if (a.minor !== b.minor) return 'minor'
  return 'patch'
}

/** Numeric SemVer comparison: negative | 0 | positive. `0` when unparseable. */
export function compareVersions(a: string, b: string): number {
  const va = parseSemVer(a)
  const vb = parseSemVer(b)
  if (!va || !vb) return 0
  return va.major - vb.major || va.minor - vb.minor || va.patch - vb.patch
}

/**
 * Extract `{ name, version }` from a canonical blueprint URL. Handles both the
 * flat layout (`<name>_V_x-y-z(_spec)?_NN.md`) and the versioned-directory
 * package layout (`bluepriNNts/<name>/V_x-y-z/spec_NN.md`). Returns `null` when
 * the URL does not pin a versioned canonical template (e.g. a local
 * specialization).
 */
export function parsePinnedUrl(url: string): { name: string; version: string } | null {
  const basename = String(url).split('/').pop()?.replace(/\.md$/i, '') ?? ''
  const flat = basename.match(/^(.+?)_V_(\d+)-(\d+)-(\d+)(?:_spec)?_NN$/i)
  if (flat) return { name: flat[1], version: `V_${flat[2]}-${flat[3]}-${flat[4]}` }
  const pkg = String(url).match(/bluepriNNts\/([^/]+)\/V_(\d+)-(\d+)-(\d+)\/spec_NN\.md/i)
  if (pkg) return { name: pkg[1], version: `V_${pkg[2]}-${pkg[3]}-${pkg[4]}` }
  return null
}

/**
 * Extract canonical blueprint name from an unversioned canonical URL, such as:
 *   - .../bluepriNNts/<name>/spec_NN.md
 *   - .../bluepriNNts/<name>/<name>_spec_NN.md
 *   - .../bluepriNNts/<name>_spec_NN.md
 *   - specs/bluepriNNts/<name>/spec_NN.md
 */
export function parseUnversionedBlueprintName(url: string): string | null {
  const str = String(url)
  const pkg = str.match(/bluepriNNts\/([^/]+)\/(?:spec_NN|[a-zA-Z0-9_-]+_spec_NN)\.md$/i)
  if (pkg) return pkg[1]
  const flat = str.match(/bluepriNNts\/([^/]+?)_spec_NN\.md$/i)
  if (flat) return flat[1]
  return null
}

/** True for a version token this module can read, i.e. one containing `V_x-y-z`. */
function isVersionToken(value: unknown): value is string {
  return typeof value === 'string' && parseSemVer(value) !== null
}

/** The name part of an origin URL, when the URL names one. */
function templateNameOf(parentUrl: string | null): string | null {
  if (!parentUrl) return null
  return parsePinnedUrl(parentUrl)?.name ?? parseUnversionedBlueprintName(parentUrl) ?? null
}

/**
 * Classify a recorded unit from its own origin.
 *
 * Reached only when a provenance record names a published version. The catalog does not
 * participate: a unit is reported against the version its origin publishes, and
 * `unlisted` — "no known source carries this name" — is therefore unreachable here.
 * An installed version this module cannot read makes the comparison impossible, which is
 * `unpinned` (the model carries no pin to compare) rather than a claim about the unit.
 */
function classifyRecorded(
  parentUrl: string | null,
  recorded: UnitProvenance,
): VersionClassification {
  const published = recorded.published as string
  const template = templateNameOf(parentUrl)
  const installed = isVersionToken(recorded.installed) ? recorded.installed : null
  const origin = recorded.channel ? ` from ${recorded.channel}` : ''

  if (installed === null) {
    return {
      status: 'unpinned',
      template,
      pinned: recorded.installed ?? null,
      adopted: published,
      gap: 'none',
      detail: `Installed version is not recorded, so it cannot be compared with ${published}${origin}`,
    }
  }

  const cmp = compareVersions(installed, published)
  if (cmp === 0) {
    return {
      status: 'current',
      template,
      pinned: installed,
      adopted: published,
      gap: 'same',
      detail: `Installed ${installed} is the version its origin publishes${origin}`,
    }
  }
  if (cmp < 0) {
    return {
      status: 'upgrade-available',
      template,
      pinned: installed,
      adopted: published,
      gap: gapKind(installed, published) ?? 'none',
      detail: `Installed ${installed}, published ${published}${origin}`,
    }
  }
  return {
    status: 'ahead',
    template,
    pinned: installed,
    adopted: published,
    gap: 'none',
    detail: `Installed ${installed} is newer than the version its origin publishes (${published})${origin}`,
  }
}

/**
 * Classify a Level-3 model's pinned template URL against the resolved catalog.
 *
 * Mirrors the `scanWorkspaceUpgrades` decision tree in `lineage-audit.js`
 * exactly for the five published statuses. `catalog === null` (offline) short
 * circuits to `unknown` with `gap: 'none'` — informational `template` / `pinned`
 * fields are still parsed from the URL when possible.
 *
 * `provenance` is the optional third input: when it names a published version, that
 * version decides (see `classifyRecorded`). Omitting it, or passing a record without a
 * published version, reproduces the catalog-only behaviour exactly.
 */
export function classifyAgainstCatalog(
  parentUrl: string | null,
  catalog: TemplateCatalog | null,
  provenance?: UnitProvenance | Record<string, never> | null,
): VersionClassification {
  // Precedence (D5): a record that names a published version decides the answer on its
  // own, before the catalog — and before the offline short-circuit, because the unit's
  // own origin is a source that does not go offline with the catalog. No record, or a
  // record without a published version, falls through to the historical path below,
  // byte for byte.
  const recorded = provenance && typeof provenance === 'object' ? provenance : null
  if (catalog !== null && recorded && isVersionToken(recorded.published)) {
    return classifyRecorded(parentUrl, recorded)
  }

  const pinned = parentUrl ? parsePinnedUrl(parentUrl) : null

  // Additive sixth value: the catalog was unreachable. The pass degrades every
  // model to `unknown` rather than guessing a status from stale data.
  if (catalog === null) {
    const unversionedName = parentUrl ? parseUnversionedBlueprintName(parentUrl) : null
    return {
      status: 'unknown',
      template: pinned?.name ?? unversionedName ?? null,
      pinned: pinned?.version ?? null,
      adopted: null,
      gap: 'none',
      detail: 'Catalog unavailable (offline)',
    }
  }

  if (!parentUrl) {
    return {
      status: 'unpinned',
      template: null,
      pinned: null,
      adopted: null,
      gap: 'none',
      detail: 'No parent_spec.url',
    }
  }

  if (!pinned) {
    const unversionedName = parseUnversionedBlueprintName(parentUrl)
    if (unversionedName) {
      const matchKey = Object.keys(catalog.blueprints || {}).find(
        (k) => k.toLowerCase() === unversionedName.toLowerCase(),
      )
      const entry = matchKey ? catalog.blueprints[matchKey] : catalog.frozen?.[unversionedName]
      if (entry) {
        return {
          status: 'current',
          template: entry.name,
          pinned: entry.adopted,
          adopted: entry.adopted,
          gap: 'same',
          detail: 'Canonical unversioned blueprint URL resolved to catalog adopted version',
        }
      }
      return {
        status: 'unlisted',
        template: unversionedName,
        pinned: null,
        adopted: null,
        gap: 'none',
        detail: 'Template not in catalog',
      }
    }

    // Direct match against any version.url in catalog blueprints or frozen
    const allCatalogEntries = [
      ...Object.values(catalog.blueprints || {}),
      ...Object.values(catalog.frozen || {}),
    ]
    for (const entry of allCatalogEntries) {
      if (entry.versions?.some((v) => v.url === parentUrl)) {
        return {
          status: 'current',
          template: entry.name,
          pinned: entry.adopted,
          adopted: entry.adopted,
          gap: 'same',
          detail: 'Canonical unversioned blueprint URL resolved to catalog adopted version',
        }
      }
    }

    return {
      status: 'unlisted',
      template: null,
      pinned: null,
      adopted: null,
      gap: 'none',
      detail: 'Not a versioned canonical template URL',
    }
  }

  let entry = catalog.blueprints?.[pinned.name]
  if (!entry && catalog.frozen?.[pinned.name]) {
    entry = catalog.frozen[pinned.name]
  }
  if (!entry) {
    return {
      status: 'unlisted',
      template: pinned.name,
      pinned: pinned.version,
      adopted: null,
      gap: 'none',
      detail: 'Template not in catalog',
    }
  }

  const known = entry.versions.some((v) => v.blueprint_version === pinned.version)
  if (!known && compareVersions(pinned.version, entry.adopted) > 0) {
    return {
      status: 'ahead',
      template: pinned.name,
      pinned: pinned.version,
      adopted: entry.adopted,
      gap: 'none',
      detail: 'Model is ahead of the catalog adopted version',
    }
  }
  if (!known) {
    return {
      status: 'unlisted',
      template: pinned.name,
      pinned: pinned.version,
      adopted: entry.adopted,
      gap: 'none',
      detail: 'Version not in catalog',
    }
  }

  const kind = gapKind(pinned.version, entry.adopted)
  const cmp = compareVersions(pinned.version, entry.adopted)
  let status: VersionStatus
  if (kind === 'same') status = 'current'
  else if (cmp < 0) status = 'upgrade-available'
  else if (cmp > 0) status = 'ahead'
  else status = 'unlisted'

  return {
    status,
    template: pinned.name,
    pinned: pinned.version,
    adopted: entry.adopted,
    gap: status === 'upgrade-available' ? kind : status === 'current' ? 'same' : 'none',
    detail: status === 'ahead' ? 'Model is ahead of the catalog adopted version' : undefined,
  }
}
