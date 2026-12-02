/**
 * scripts/lib/blueprint-channels.js
 *
 * Channels for distributable bluepriNNts (blueprints-distribution plan, P2).
 *
 * A channel is a published directory that holds distributable units, and nothing
 * else. Its entry is `{ name, distribution_url }` (D4): no version, no tag, no
 * `latest` pointer. Versions are resolved between the installed unit and the unit's
 * own declaration, which is why a channel entry carrying a version is refused here
 * rather than ignored — a second source of truth is how `release_tag: null` breaks an
 * install today.
 *
 * Resolution order is the channel list's order, and the first channel that yields a
 * verifiable unit wins. "Verifiable" is P1's rule, reused unchanged (C3): the channel
 * publishes `<distribution_url>/<name>/versions.json`, the list is a **hint**, and the
 * commit it names is what gets verified by reading that commit's own `blueprint.json`.
 * A branch, a `latest` pointer or a tag list is never read as authority.
 *
 * Discovery is a website, not a protocol (D5): this module answers only "does a
 * channel I was given carry this unit, and at which commit".
 */

'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')

const { resolvePublished } = require('./blueprint-provenance.js')
const { fetchString, downloadFile } = require('./github-client.js')

/** File name an operator or an agent keeps beside the blueprints directory. */
const CHANNELS_FILE = 'channels.json'

/**
 * Where an operator's own list lives: next to the installed blueprints, in the same
 * `~/.agents` root the manager already owns.
 *
 * @param {string} [home]
 * @returns {string}
 */
function defaultChannelsFile(home = os.homedir()) {
  return path.join(home, '.agents', CHANNELS_FILE)
}

/**
 * Channels every installation knows about, resolved in this order.
 *
 * `official` is where the core bluepriNNts are published: every shipped
 * `blueprint.json` that lives in the repository declares its `distribution_url`
 * under `cogNNitive-web`, which is where `publish-web` and the
 * `release (blueprints-*)` leg actually copy `iNNfo/specs`. A default pointing
 * anywhere else would install a unit whose recorded provenance names a different
 * repository than the one it was fetched from.
 *
 * `blueprints` is where a bluepriNNt extracted from core is published on its own:
 * a flat layout at the repository root, so `<base>/<name>` is the unit address.
 * It comes second on purpose — a unit core still publishes resolves from
 * `official`, and only a 404 there falls through to this repository.
 */
const DEFAULT_CHANNELS = [
  {
    name: 'official',
    distribution_url:
      'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts',
  },
  {
    name: 'blueprints',
    distribution_url: 'https://raw.githubusercontent.com/cogNNitive/cogNNitive_blueprints/main',
  },
]

/**
 * Keys a channel entry must never carry: every one of them restates a version or a
 * pointer outside the unit, which D4 exists to prevent.
 */
const FORBIDDEN_CHANNEL_KEYS = ['version', 'versions', 'latest', 'tag', 'release_tag', 'adopted']

/**
 * The one key a channel may declare beyond `{ name, distribution_url }`: `third_party`.
 *
 * The three trust tiers of the distribution contract (blueprint-distribution-trust) are
 * core, curated third-party and uncurated third-party, and only the channel list can say
 * which of the last two a channel is. It cannot say "reviewed": only the curated catalog
 * records that, and a publisher cannot award it to itself (D2).
 */
const CHANNEL_OPTIONAL_KEYS = ['third_party']

const CHANNEL_URL_HELP =
  'a channel distribution_url must be a base address <origin>/<owner>/<repo>/<ref>, e.g. https://raw.githubusercontent.com/owner/repo/main/iNNfo/specs/bluepriNNts or https://raw.githubusercontent.com/owner/repo/main; a unit is resolved at <base>/<name>'

/**
 * Validates one channel entry. Throws instead of skipping: a channel that cannot be
 * used is reported, never silently dropped from the resolution order.
 *
 * @param {unknown} entry
 * @param {number} index
 * @param {string} [source] where the document came from, for messages
 * @returns {{ name: string, distribution_url: string }}
 */
function parseChannelEntry(entry, index, source = CHANNELS_FILE) {
  const where = `channels[${index}]`
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error(`${source}: ${where} must be an object with name and distribution_url`)
  }
  /** @type {Record<string, unknown>} */
  const raw = /** @type {Record<string, unknown>} */ (entry)

  const forbidden = FORBIDDEN_CHANNEL_KEYS.filter((key) => raw[key] !== undefined)
  if (forbidden.length > 0) {
    throw new Error(
      `${source}: ${where} ("${typeof raw.name === 'string' && raw.name ? raw.name : 'unnamed'}") carries ${forbidden.join(', ')}. ` +
        'A channel never restates versions (D4): it is { name, distribution_url } and nothing else. ' +
        "The version belongs to the unit's own blueprint.json.",
    )
  }

  const allowed = ['name', 'distribution_url', ...CHANNEL_OPTIONAL_KEYS]
  const unknown = Object.keys(raw).filter((key) => !allowed.includes(key))
  if (unknown.length > 0) {
    throw new Error(
      `${source}: ${where} carries unknown field(s) ${unknown.join(', ')}. ` +
        `A channel entry is { name, distribution_url${CHANNEL_OPTIONAL_KEYS.map((k) => `, ${k}?`).join('')} } and nothing else.`,
    )
  }

  // A truthy substitute (`"true"`, `1`, an object) would be read as consent by any
  // consumer that checks truthiness, so the flag is a boolean or the entry is refused.
  if (raw.third_party !== undefined && typeof raw.third_party !== 'boolean') {
    throw new Error(
      `${source}: ${where} ("${typeof raw.name === 'string' && raw.name ? raw.name : 'unnamed'}") ` +
        `third_party must be a boolean, got ${JSON.stringify(raw.third_party)}.`,
    )
  }

  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  if (!name) {
    throw new Error(`${source}: ${where} needs a non-empty name`)
  }

  const url = typeof raw.distribution_url === 'string' ? raw.distribution_url.trim() : ''
  if (!url) {
    throw new Error(`${source}: ${where} ("${name}") needs a non-empty distribution_url`)
  }

  // The shape matters: commit verification replaces the ref segment, so an address
  // without one cannot name an immutable tree. Three segments are the minimum because a
  // channel is a BASE: `<origin>/<owner>/<repo>/<ref>`, and the unit name is the fourth
  // segment appended when the unit is resolved. A unit address itself still needs all
  // four, which is the separate check distributionUrlParts enforces per unit.
  const segments = (() => {
    try {
      return new URL(url).pathname.split('/').filter(Boolean)
    } catch (_) {
      return []
    }
  })()
  if (segments.length < 3) {
    throw new Error(
      `${source}: ${where} ("${name}") distribution_url is unusable — ${CHANNEL_URL_HELP}`,
    )
  }

  // Only a third-party channel carries the key: every first-party entry keeps the exact
  // shape `{ name, distribution_url }` it had before the flag existed.
  /** @type {{ name: string, distribution_url: string, third_party?: boolean }} */
  const channel = { name, distribution_url: url }
  if (raw.third_party === true) channel.third_party = true
  if (raw.third_party === false) channel.third_party = false
  return channel
}

/**
 * Validates a whole channels document. Accepts `{ channels: [...] }` or a bare array;
 * both are read strictly.
 *
 * @param {unknown} raw parsed JSON
 * @param {string} [source] name of where it came from, for messages
 * @returns {{ channels: Array<{ name: string, distribution_url: string }> }}
 */
function parseChannels(raw, source = CHANNELS_FILE) {
  /** @type {any} */
  const doc = raw
  const list = Array.isArray(doc) ? doc : doc && Array.isArray(doc.channels) ? doc.channels : null
  if (!list) {
    throw new Error(
      `${source}: expected { "channels": [ { "name": "...", "distribution_url": "..." } ] }`,
    )
  }
  if (list.length === 0) {
    throw new Error(`${source}: declares no channels, so nothing can be resolved by name`)
  }
  const channels = list.map((entry, index) => parseChannelEntry(entry, index, source))
  const seen = new Set()
  for (const channel of channels) {
    const key = channel.name.toLowerCase()
    if (seen.has(key)) {
      throw new Error(`${source}: duplicate channel name ${JSON.stringify(channel.name)}`)
    }
    seen.add(key)
  }
  return { channels }
}

/**
 * The URL of one unit inside a channel.
 *
 * @param {{ distribution_url: string }} channel
 * @param {string} name
 * @returns {string}
 */
function unitDistributionUrl(channel, name) {
  return `${String(channel.distribution_url).replace(/\/+$/, '')}/${String(name).trim()}`
}

/**
 * Resolves which channel list to use. Order: an explicit path or URL, then
 * `COGNNITIVE_CHANNELS`, then the file the caller points at, then the built-in
 * defaults. A malformed source throws — it never falls back to the defaults, because
 * a broken configuration that silently becomes "the official channel" is
 * indistinguishable from a deliberate choice.
 *
 * @param {{ override?: string, file?: string, home?: string, env?: Record<string, string|undefined>, deps?: { fetchString?: (url: string) => Promise<string> } }} [options]
 * @returns {Promise<{ channels: Array<{ name: string, distribution_url: string }>, source: string }>}
 */
async function loadChannels(options = {}) {
  const env = options.env || process.env
  const deps = { fetchString: (options.deps && options.deps.fetchString) || fetchString }
  const homeFile = defaultChannelsFile(options.home)
  const explicit = options.override || env.COGNNITIVE_CHANNELS
  // An operator's own list wins over the built-in defaults, but only when it exists:
  // a missing `~/.agents/channels.json` is "nobody configured anything", not an error.
  const candidate = explicit || options.file || (fs.existsSync(homeFile) ? homeFile : null)

  if (!candidate) {
    return { channels: DEFAULT_CHANNELS.map((c) => ({ ...c })), source: 'built-in defaults' }
  }

  const isUrl = /^https?:\/\//i.test(candidate)
  let text
  if (isUrl) {
    text = await deps.fetchString(candidate)
  } else {
    if (!fs.existsSync(candidate)) {
      throw new Error(`channels file not found: ${candidate}`)
    }
    text = fs.readFileSync(candidate, 'utf-8')
  }

  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (err) {
    throw new Error(`${candidate}: ${err instanceof Error ? err.message : String(err)}`)
  }
  return { ...parseChannels(parsed, candidate), source: candidate }
}

/**
 * Resolves a unit by name across the channels, in order. The first channel that
 * yields a verifiable unit wins; every channel tried is reported when none does, so
 * `unlisted` can say *which* channels were asked instead of "not found".
 *
 * A `third_party: true` channel is skipped unless the caller passes
 * `consentThirdParty: true`, and it is skipped **before** its `versions.json` is
 * requested: consent is a decision about reaching a publisher, not about trusting a
 * response, so a refusal must not depend on the network. A hit reports `third_party`
 * and `verified` so every consumer labels it the same way — `verified` is `true` only
 * for a channel the organization runs, and a curated third party is still not the
 * organization's own channel.
 *
 * @param {{ name: string, channels: Array<{ name: string, distribution_url: string, third_party?: boolean }>, consentThirdParty?: boolean }} request
 * @param {{ fetchString?: (url: string) => Promise<string>, downloadFile?: (url: string, dest: string) => Promise<void> }} [deps]
 * @returns {Promise<{
 *   ok: boolean,
 *   channel: { name: string, distribution_url: string } | null,
 *   distribution_url: string | null,
 *   entry: { version: string, tag: string | null, commit?: string, digest?: string, file?: string } | null,
 *   archive?: Buffer | null,
 *   archive_url?: string | null,
 *   third_party: boolean,
 *   verified: boolean,
 *   tried: Array<{ channel: string, reason: string }>
 * }>}
 */
async function resolveBlueprintInChannels(request, deps = {}) {
  // Both halves travel together: a commit entry is proven by reading its tree (fetchString)
  // and a digest entry is proven by hashing its archive (downloadFile). Dropping either one
  // silently unverifies the pins that need it.
  const resolvedDeps = {
    fetchString: deps.fetchString || fetchString,
    downloadFile: deps.downloadFile || downloadFile,
  }
  const name = String(request.name || '').trim()
  if (!name) throw new Error('resolveBlueprintInChannels: a blueprint name is required')
  const consentThirdParty = request.consentThirdParty === true

  /** @type {Array<{ channel: string, reason: string }>} */
  const tried = []
  for (const channel of request.channels || []) {
    const thirdParty = channel.third_party === true
    if (thirdParty && !consentThirdParty) {
      tried.push({
        channel: channel.name,
        reason:
          'is a third-party channel and no explicit consent was given (install with --third-party), so nothing was fetched from it',
      })
      continue
    }
    const distributionUrl = unitDistributionUrl(channel, name)
    const published = await resolvePublished({ distributionUrl, name }, resolvedDeps)
    if (published.ok && published.entry) {
      return {
        ok: true,
        channel,
        distribution_url: distributionUrl,
        entry: published.entry,
        // A digest hit carries the bytes it was verified against, so the installer installs
        // exactly those and never downloads the archive a second time.
        archive: published.archive || null,
        archive_url: published.archiveUrl || null,
        third_party: thirdParty,
        verified: !thirdParty,
        tried,
      }
    }
    tried.push({ channel: channel.name, reason: published.reason })
  }
  return {
    ok: false,
    channel: null,
    distribution_url: null,
    entry: null,
    third_party: false,
    verified: false,
    tried,
  }
}

module.exports = {
  CHANNELS_FILE,
  CHANNEL_URL_HELP,
  DEFAULT_CHANNELS,
  FORBIDDEN_CHANNEL_KEYS,
  defaultChannelsFile,
  loadChannels,
  parseChannelEntry,
  parseChannels,
  resolveBlueprintInChannels,
  unitDistributionUrl,
}
