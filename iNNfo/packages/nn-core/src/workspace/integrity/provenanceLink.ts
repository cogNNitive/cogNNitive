/**
 * Platform-neutral provenance linking: from a model's `parent_spec.url` to the one
 * installed-unit record that describes it.
 *
 * Two surfaces answer "what version is installed, and where does it come from?" — the
 * preflight CLI and `nn-mcp` `check_domain` — and they used to answer differently: the
 * CLI read the lock, `check_domain` did not, so a registered third-party unit read
 * `unlisted` there. The rule now lives here, once, and both surfaces call it.
 *
 * Pure: this module parses and joins data the caller already read. Reading the lock,
 * the filesystem and the network stays in the provider (`scripts/lib/provenance-link.js`
 * for the CLI and the skills bundle, `nn-mcp` for the tool), exactly like every other
 * port in this directory.
 *
 * Identity is the unit's ORIGIN URL, never its name: the name is a label a publisher
 * chooses, and indexing by it lets a second publisher of a common name shadow or
 * overwrite the first without anybody noticing.
 */

import type { UnitProvenance } from './versionStatus.js'

/** One installed-unit record, as the lock stores it. */
export interface ProvenanceRecord {
  /** The unit's label, from the lock's own key. Never an identity. */
  name: string
  /** The version recorded as installed. */
  installed: string | null
  /** Where the unit was published, verbatim. */
  distribution_url: string | null
  /**
   * `url` for an install from an archive URL, `file` for a local archive, `channel` for a
   * digest-pinned channel install; absent for the catalog path. A `url`/`file` record is
   * never first-party. Records written before archive installs recorded their address carry a
   * source and no `distribution_url`: they have no origin, so they link to nothing.
   */
  source?: string | null
  /** 40-hex commit, when the install was pinned to one. */
  commit?: string | null
  /** `blueprints-vX.Y.Z` tag, when the install was pinned to one. */
  tag?: string | null
}

/** The lock document as JSON parsed it, or the caller's best guess at its shape. */
export type ProvenanceLockDocument = unknown

export interface LockIndex {
  ok: boolean
  reason: string | null
  /** Keyed by `originOf(distribution_url)`. A record with no URL is not indexed. */
  byOrigin: Map<string, ProvenanceRecord>
}

/** One channel, as far as linking cares: its root and whether the organization runs it. */
export interface ChannelRef {
  name: string
  distribution_url: string
  third_party?: boolean
}

export interface ProvenanceLink {
  /** The record that describes this model, or `null` when none does. */
  record: ProvenanceRecord | null
  /** The channel whose root contains the origin, when one does. */
  channel: string | null
  /**
   * True when the unit is not the organization's own. A channel flagged
   * `third_party: true` says so, and so does any origin outside every first-party
   * channel root — an unknown publisher is not a trusted one by default.
   */
  thirdParty: boolean
  /** One line per lock that could not be read. Never silently treated as empty. */
  unreadable: string[]
}

const RECORD_FIELDS = ['version', 'distribution_url', 'source', 'commit', 'tag'] as const

/** `http(s)` directory of a URL, without query, fragment or trailing slash. */
export function originOf(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null
  let parsed: URL
  try {
    parsed = new URL(value.trim())
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
  const segments = parsed.pathname.split('/').filter(Boolean)
  // A published file (`spec_NN.md`, `<name>_V_x-y-z_NN.md`, `versions.json`) sits one
  // segment below the directory that published it, and so does the version directory of a
  // package layout (`V_x-y-z/spec_NN.md`). The origin is the directory that holds both:
  // a package URL (`https://host/reporting`) is already one.
  while (segments.length > 0) {
    const last = segments[segments.length - 1]
    if (/\.[a-z0-9]+$/i.test(last) || /^V_\d+-\d+-\d+$/i.test(last)) segments.pop()
    else break
  }
  return segments.length > 0 ? `${parsed.origin}/${segments.join('/')}` : parsed.origin
}

/**
 * Indexes one lock document by origin.
 *
 * A missing document is an empty lock — every unit installed before provenance existed.
 * An unreadable one is NOT empty: it is reported, because "nothing is installed" and "I
 * could not read what is installed" are different answers and only one of them is true.
 */
export function lockRecords(document: ProvenanceLockDocument): LockIndex {
  const empty = (): LockIndex => ({ ok: true, reason: null, byOrigin: new Map() })
  if (document === null || document === undefined) return empty()

  let parsed: unknown = document
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed)
    } catch {
      return { ok: false, reason: 'the lock is not JSON', byOrigin: new Map() }
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'the lock is not a JSON object', byOrigin: new Map() }
  }
  const blueprints = (parsed as { blueprints?: unknown }).blueprints
  if (blueprints === undefined) return empty()
  if (!blueprints || typeof blueprints !== 'object' || Array.isArray(blueprints)) {
    return { ok: false, reason: '"blueprints" is not an object', byOrigin: new Map() }
  }

  const byOrigin = new Map<string, ProvenanceRecord>()
  for (const [name, value] of Object.entries(blueprints as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue
    const raw = value as Record<string, unknown>
    const distributionUrl = typeof raw.distribution_url === 'string' ? raw.distribution_url : null
    const origin = originOf(distributionUrl)
    // No origin, no identity: a record that names no URL cannot describe any model.
    if (!origin || byOrigin.has(origin)) continue
    const record: ProvenanceRecord = {
      name,
      installed: typeof raw.version === 'string' ? raw.version : null,
      distribution_url: distributionUrl,
    }
    for (const field of RECORD_FIELDS) {
      if (field === 'version' || field === 'distribution_url') continue
      const entry = raw[field]
      if (typeof entry === 'string' && entry !== '') {
        if (field === 'source') record.source = entry
        else if (field === 'commit') record.commit = entry
        else if (field === 'tag') record.tag = entry
      }
    }
    byOrigin.set(origin, record)
  }
  return { ok: true, reason: null, byOrigin }
}

/** True when `origin` is the channel's root or sits below it. */
function underChannel(origin: string, channel: ChannelRef): boolean {
  const root = originOf(channel.distribution_url)
  if (!root) return false
  return origin === root || origin.startsWith(`${root}/`)
}

/**
 * Links one model to its provenance record.
 *
 * `locks` is ordered and the first lock that carries the origin wins, so a caller
 * passes the workspace lock first and the machine-wide one second: a workspace that
 * installed its own copy is the more specific answer.
 */
export function resolveProvenance(input: {
  parentUrl: string | null
  locks: LockIndex[]
  channels: ChannelRef[]
}): ProvenanceLink {
  const unreadable = input.locks
    .filter((lock) => !lock.ok)
    .map((lock) => lock.reason ?? 'unreadable')
  const origin = originOf(input.parentUrl)
  if (!origin) return { record: null, channel: null, thirdParty: false, unreadable }

  let record: ProvenanceRecord | null = null
  for (const lock of input.locks) {
    const hit = lock.byOrigin.get(origin)
    if (hit) {
      record = hit
      break
    }
  }

  const channel = input.channels.find((c) => underChannel(origin, c)) ?? null
  const firstParty = input.channels.some((c) => c.third_party !== true && underChannel(origin, c))
  // A unit installed from an archive URL or a local file was never resolved through a channel,
  // whatever address it sits at: its record says so, and that wins over a lookalike origin.
  const offChannel = record?.source === 'url' || record?.source === 'file'
  const thirdParty = offChannel || (channel ? channel.third_party === true : !firstParty)

  return { record, channel: channel?.name ?? null, thirdParty, unreadable }
}

/**
 * One model's provenance, folded into the classifier's shape.
 *
 * `published` belongs to the caller: it comes from the origin's own `versions.json`, and
 * this module never fetches. A record with no `published` therefore classifies exactly as
 * the catalog says.
 */
export function provenanceInput(
  link: ProvenanceLink,
  published?: string | null,
): UnitProvenance | null {
  if (!link.record) return null
  return {
    channel: link.channel,
    thirdParty: link.thirdParty,
    installed: link.record.installed,
    published: published ?? null,
  }
}
