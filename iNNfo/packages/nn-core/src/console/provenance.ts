/**
 * Console provenance attestation and verification (UP-19).
 *
 * The problem this closes: a `changes/<ws>_<reviewer>_<stamp>_changes_NN.md` claiming
 * `origin: console` / `author_kind: human` used to be trusted because it said so, so an
 * agent that needed a gate approved wrote the file itself and the engine read it as a
 * human verdict.
 *
 * The guarantee here is a MAC, not a hash. A public hash is recomputable by whoever holds
 * the file, so it detects an accidental edit and authenticates nothing. Every console
 * payload therefore carries, in its `nn-model` meta, the domaiNN's console secret
 * (`consoleSecret`: 32 CSPRNG bytes `export-console.mjs` mints once and keeps in
 * `CONSOLE_SECRET_FILE`); that secret is the HMAC-SHA-256 key of a seal over the human
 * decision:
 *
 * - a changeset seal binds nonce, `author_kind`, `origin`, reviewer and the immutable
 *   proposal fields of every change, so a verdict cannot be edited or transplanted;
 * - a snapshot seal binds nonce, domain, reviewer and the `nn-drafts` payload, so the
 *   saved console's pending set cannot be edited outside the console.
 *
 * Verification always uses the domaiNN's own copy of the secret, read by the caller from
 * `CONSOLE_SECRET_FILE`. A changeset never carries the secret, so a file cannot vouch for
 * itself, and a key committed with `changes/` would let anyone re-seal.
 *
 * Scope, stated honestly:
 * - A hand-written `origin: console` file has no seal: `unverified` (UNSEALED). A seal that
 *   does not match under the domaiNN's secret is `invalid` (TAMPERED): edited after export,
 *   forged, or sealed by another domaiNN's console. `import_console` refuses an invalid
 *   seal and reports an unverified one.
 * - The secret is a bearer credential, not a signature of a human identity. It lives in the
 *   console HTML (the page must seal in the browser) and in `CONSOLE_SECRET_FILE`, both
 *   readable by an agent with file access. The seal stops a changeset written by hand or by
 *   a tool that recomputes a public hash; it cannot stop an agent that deliberately reads
 *   the key. Deleting `CONSOLE_SECRET_FILE` revokes every console exported before.
 * - Consuming the verdict is `check_domain`'s and `apply_change`'s decision; neither reads
 *   this module yet (they are outside this module's scope).
 */

import { computeSha256, computeSha256Bytes } from '../validator/crypto.js'
import type { ChangeItem, ChangesetDocument } from '../changeset/types.js'

export const CONSOLE_PROVENANCE_VERSION = 'v1'
export const CONSOLE_PROVENANCE_UNSEALED = 'CONSOLE_PROVENANCE_UNSEALED'
export const CONSOLE_PROVENANCE_INVALID_SECRET = 'CONSOLE_PROVENANCE_INVALID_SECRET'
export const CONSOLE_PROVENANCE_TAMPERED = 'CONSOLE_PROVENANCE_TAMPERED'

/** Where a domaiNN keeps its console secret (workspace-local state, never tracked). */
export const CONSOLE_SECRET_FILE = '.cognnitive/console-secret'
/** The frontmatter marker that tells `parseChangeset` how to reach `computeProvenanceSeal`. */
export const CONSOLE_SEAL_ANCHOR = `nn-console-seal:${CONSOLE_PROVENANCE_VERSION}`

const SECRET_PATTERN = /^[0-9a-f]{32,128}$/

/**
 * Immutable proposal keys covered by the seal. Execution annotations written by
 * `apply_change` (`status`, `applied_at`, `resolution`, `resolved_slug`,
 * `resolved_target`, `evidence_sha256`, `extracted_slugs`) are intentionally omitted so a
 * seal still verifies after the changeset is applied.
 */
export const CONSOLE_PROVENANCE_ITEM_KEYS = [
  'id',
  'op',
  'target',
  'gate',
  'verdict',
  'reviewed_hash',
  'plan_hash',
  'notes',
  'evidence',
  'from',
  'to',
  'name',
  'concept',
  'base_hash',
  'author',
  'codes',
  'change_ids',
] as const

export interface ConsoleChangesetSealInput {
  secret: string
  nonce: string
  authorKind: string
  origin: string
  reviewer: string
  changes: ReadonlyArray<Partial<ChangeItem> & Record<string, unknown>>
}

export interface ConsoleSnapshotSealInput {
  secret: string
  nonce: string
  domainId: string
  reviewer: string
  drafts: ReadonlyArray<unknown>
}

export type ConsoleProvenanceVerdict =
  | { status: 'not_applicable' }
  | { status: 'verified'; nonce: string; seal: string }
  | {
      status: 'unverified'
      code: typeof CONSOLE_PROVENANCE_UNSEALED | typeof CONSOLE_PROVENANCE_INVALID_SECRET
      message: string
      nonce: string
      seal: string
    }
  | {
      status: 'invalid'
      code: typeof CONSOLE_PROVENANCE_TAMPERED
      message: string
      nonce: string
      expected: string
      actual: string
    }

export type ConsoleSnapshotVerdict =
  | { status: 'verified'; nonce: string; seal: string }
  | { status: 'unverified' }
  | {
      status: 'invalid'
      code: typeof CONSOLE_PROVENANCE_INVALID_SECRET | typeof CONSOLE_PROVENANCE_TAMPERED
      message: string
    }

// ---- HMAC-SHA-256, portable (browser and Node), built on the pure SHA-256 above ----------

const BLOCK_BYTES = 64

function sha256Bytes(bytes: Uint8Array): Uint8Array {
  // Byte-exact on purpose: a latin1 string would be re-encoded as UTF-8 by the text
  // helper, turning every byte >= 0x80 into two and hashing the wrong message.
  const hex = computeSha256Bytes(bytes)
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

/**
 * Lowercase hex HMAC-SHA-256 (RFC 2104) of `message` under `key`, both UTF-8.
 * Composition: K' = key padded to 64 bytes (or sha256(key) when longer);
 * H((K' xor 0x5c) || H((K' xor 0x36) || message)).
 */
export function computeHmacSha256(key: string, message: string): string {
  const encoder = new TextEncoder()
  const keyBytes = encoder.encode(key)
  const block = new Uint8Array(BLOCK_BYTES)
  block.set(keyBytes.length > BLOCK_BYTES ? sha256Bytes(keyBytes) : keyBytes)
  const msg = encoder.encode(message)
  const xored = (pad: number): Uint8Array => {
    const out = new Uint8Array(BLOCK_BYTES + msg.length)
    for (let i = 0; i < BLOCK_BYTES; i++) out[i] = block[i]! ^ pad
    out.set(msg, BLOCK_BYTES)
    return out
  }
  const innerHash = sha256Bytes(xored(0x36))
  const outerInput = new Uint8Array(BLOCK_BYTES + 32)
  for (let i = 0; i < BLOCK_BYTES; i++) outerInput[i] = block[i]! ^ 0x5c
  outerInput.set(innerHash, BLOCK_BYTES)
  return Array.from(sha256Bytes(outerInput), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Constant-time comparison for two lowercase hex digests. */
function sameDigest(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** True for a secret this module accepts as an HMAC key (32+ lowercase hex chars). */
export function isConsoleSecret(value: unknown): value is string {
  return typeof value === 'string' && SECRET_PATTERN.test(value.trim().toLowerCase())
}

// ---- Deterministic nonce: identity only, never a secret ---------------------------------

/**
 * Deterministic 32-char lowercase hex nonce of a console payload. It names WHICH console
 * (domain + model hashes) sealed a decision; the secret names who could seal it. Distinct
 * domains/snapshots differ; an unchanged export keeps a stable nonce.
 */
export function deriveConsoleNonce(input: {
  domainId?: string
  modelHashes?: ReadonlyArray<string>
  fallbackSeed?: string
}): string {
  const domainId = String(input.domainId ?? '').trim()
  const hashes = Array.isArray(input.modelHashes)
    ? [...input.modelHashes]
        .map((h) => String(h).trim())
        .filter(Boolean)
        .sort()
    : []
  const seed = domainId
    ? `${domainId}|${hashes.join(',')}`
    : String(input.fallbackSeed ?? 'console').trim()
  return computeSha256(`nn-console-nonce:${CONSOLE_PROVENANCE_VERSION}:${seed}`).slice(0, 32)
}

// ---- Canonical payloads ----------------------------------------------------------------

/**
 * Canonical ordered tuple of immutable proposal fields for one change item.
 * Mirrors the browser runtime's `canonicalConsoleItem` verbatim.
 */
export function canonicalizeConsoleItem(item: Record<string, unknown>): string[] {
  return CONSOLE_PROVENANCE_ITEM_KEYS.map((key) => {
    const val = item[key]
    if (val === undefined || val === null) return ''
    return Array.isArray(val) ? JSON.stringify(val) : String(val)
  })
}

/** The MAC input of a changeset seal. Matches `nn-runtime.js`'s `consoleChangesetPayload`. */
export function consoleChangesetPayload(input: Omit<ConsoleChangesetSealInput, 'secret'>): string {
  return JSON.stringify([
    CONSOLE_SEAL_ANCHOR,
    String(input.nonce ?? '').trim(),
    String(input.authorKind ?? '').trim(),
    String(input.origin ?? '').trim(),
    String(input.reviewer ?? '').trim(),
    input.changes.map((c) => canonicalizeConsoleItem(c)),
  ])
}

/** The MAC input of a snapshot seal. Matches `nn-runtime.js`'s `consoleSnapshotPayload`. */
export function consoleSnapshotPayload(input: Omit<ConsoleSnapshotSealInput, 'secret'>): string {
  return JSON.stringify([
    `nn-console-snapshot:${CONSOLE_PROVENANCE_VERSION}`,
    String(input.nonce ?? '').trim(),
    String(input.domainId ?? '').trim(),
    String(input.reviewer ?? '').trim(),
    input.drafts,
  ])
}

/** The 64-char lowercase hex seal of a console changeset. */
export function computeConsoleChangesetSeal(input: ConsoleChangesetSealInput): string {
  return computeHmacSha256(input.secret, consoleChangesetPayload(input))
}

/** The 64-char lowercase hex seal of a saved console `nn-drafts` snapshot. */
export function computeConsoleSnapshotSeal(input: ConsoleSnapshotSealInput): string {
  return computeHmacSha256(input.secret, consoleSnapshotPayload(input))
}

// ---- Verdicts --------------------------------------------------------------------------

/**
 * True when a changeset claims a human console decision (and so owes a seal). It reads the
 * frontmatter markers only: `apply_change` rewrites execution lines but never these, so a
 * claimed origin cannot shed its provenance verdict by being applied first.
 */
export function claimsConsoleOrigin(doc: ChangesetDocument): boolean {
  const fm = doc.frontmatter ?? ({} as ChangesetDocument['frontmatter'])
  const origin = typeof fm.origin === 'string' ? fm.origin.trim().toLowerCase() : ''
  const authorKind = typeof fm.author_kind === 'string' ? fm.author_kind.trim().toLowerCase() : ''
  return origin === 'console' || authorKind === 'human'
}

function reviewerOf(doc: ChangesetDocument): string {
  const fm = doc.frontmatter ?? ({} as ChangesetDocument['frontmatter'])
  const reviewer = typeof fm.reviewer === 'string' ? fm.reviewer.trim() : ''
  if (reviewer) return reviewer
  return typeof fm.author === 'string' ? fm.author.trim() : ''
}

/**
 * Verifies the seal of a parsed changeset against `opts.secret`, the domaiNN's console
 * secret (the caller reads it from `CONSOLE_SECRET_FILE`). Without it nothing can be
 * verified: the file's own fields never stand in for the key.
 */
export function verifyConsoleChangesetProvenance(
  doc: ChangesetDocument,
  filePath?: string,
  opts: { secret?: string } = {},
): ConsoleProvenanceVerdict {
  if (!claimsConsoleOrigin(doc)) return { status: 'not_applicable' }
  const fm = doc.frontmatter ?? ({} as ChangesetDocument['frontmatter'])
  const label = filePath ? `"${filePath}"` : 'changeset'
  const nonce = typeof fm.console_nonce === 'string' ? fm.console_nonce.trim() : ''
  const seal = typeof fm.console_seal === 'string' ? fm.console_seal.trim().toLowerCase() : ''

  if (!nonce || !seal) {
    return {
      status: 'unverified',
      code: CONSOLE_PROVENANCE_UNSEALED,
      nonce,
      seal,
      message: `${CONSOLE_PROVENANCE_UNSEALED}: ${label} claims a human console decision (author_kind/origin) but carries no console_nonce/console_seal; it was written outside the console's export.`,
    }
  }
  const secret = isConsoleSecret(opts.secret) ? opts.secret.trim().toLowerCase() : ''
  if (!secret) {
    return {
      status: 'unverified',
      code: CONSOLE_PROVENANCE_INVALID_SECRET,
      nonce,
      seal,
      message: `${CONSOLE_PROVENANCE_INVALID_SECRET}: ${label} is sealed, but this domaiNN holds no console secret (${CONSOLE_SECRET_FILE}) to verify it against.`,
    }
  }

  const origin = typeof fm.origin === 'string' ? fm.origin.trim() : ''
  const authorKind = typeof fm.author_kind === 'string' ? fm.author_kind.trim() : ''
  const expected = computeConsoleChangesetSeal({
    secret,
    nonce,
    authorKind,
    origin,
    reviewer: reviewerOf(doc),
    changes: doc.changes as unknown as Array<Record<string, unknown>>,
  })
  if (!sameDigest(seal, expected)) {
    return {
      status: 'invalid',
      code: CONSOLE_PROVENANCE_TAMPERED,
      nonce,
      expected,
      actual: seal,
      message: `${CONSOLE_PROVENANCE_TAMPERED}: ${label} carries a console_seal that does not match this domaiNN's console secret: edited after export, forged, or sealed by another domaiNN's console.`,
    }
  }
  return { status: 'verified', nonce, seal }
}

/**
 * Resolves the nonce of a console payload `meta`: an explicit `meta.consoleNonce` wins,
 * otherwise it is derived from `meta.domainId` and `meta.models[].sha256`.
 */
export function resolveConsoleNonceFromMeta(meta: Record<string, unknown>): string {
  const explicit = typeof meta['consoleNonce'] === 'string' ? meta['consoleNonce'].trim() : ''
  if (explicit) return explicit
  const domainId = typeof meta['domainId'] === 'string' ? meta['domainId'].trim() : ''
  const models = Array.isArray(meta['models']) ? meta['models'] : []
  const modelHashes = models
    .map((m) =>
      m && typeof m === 'object' && typeof (m as Record<string, unknown>)['sha256'] === 'string'
        ? String((m as Record<string, unknown>)['sha256']).trim()
        : '',
    )
    .filter(Boolean)
  const fallbackSeed =
    typeof meta['workspaceId'] === 'string' && meta['workspaceId'].trim()
      ? meta['workspaceId'].trim()
      : typeof meta['source_knowledge'] === 'string' && meta['source_knowledge'].trim()
        ? meta['source_knowledge'].trim()
        : typeof meta['title'] === 'string' && meta['title'].trim()
          ? meta['title'].trim()
          : 'console'
  return deriveConsoleNonce({ domainId, modelHashes, fallbackSeed })
}

/** The secret a console payload carries in its meta, or ''. */
export function consoleSecretOfMeta(meta: Record<string, unknown>): string {
  return isConsoleSecret(meta['consoleSecret']) ? meta['consoleSecret'].trim().toLowerCase() : ''
}

/** The nonce and secret a console payload carries (both '' when they are absent). */
export function consoleIdentityOfMeta(meta: Record<string, unknown>): {
  nonce: string
  secret: string
} {
  const explicitNonce = typeof meta['consoleNonce'] === 'string' ? meta['consoleNonce'].trim() : ''
  return {
    nonce: explicitNonce || (consoleSecretOfMeta(meta) ? resolveConsoleNonceFromMeta(meta) : ''),
    secret: consoleSecretOfMeta(meta),
  }
}

/**
 * Verifies the seal stamped into `nn-drafts.uiState` by `nn-runtime.js`'s `saveSnapshot`,
 * using the secret of the same file's `nn-model` meta. Without a seal the snapshot is
 * `unverified` (older consoles and hand-built files keep importing); a seal under another
 * secret or a mismatched seal is reported.
 */
export function verifyConsoleSnapshotProvenance(input: {
  meta: Record<string, unknown>
  uiState: Record<string, unknown>
  drafts: ReadonlyArray<unknown>
  /** The domaiNN's console secret; a console carrying another one proves nothing here. */
  secret?: string
}): ConsoleSnapshotVerdict {
  const rawSeal = input.uiState['consoleSeal']
  const seal = typeof rawSeal === 'string' ? rawSeal.trim().toLowerCase() : ''
  if (!seal) return { status: 'unverified' }

  const metaSecret = consoleSecretOfMeta(input.meta)
  const domainSecret = isConsoleSecret(input.secret) ? input.secret.trim().toLowerCase() : ''
  // Sealed, but by a console this domaiNN's secret did not produce: a decision, not a vouched one.
  if (!domainSecret || !metaSecret || !sameDigest(domainSecret, metaSecret)) {
    if (metaSecret) return { status: 'unverified' }
  }
  const declaredSecret =
    typeof input.uiState['consoleSecret'] === 'string'
      ? input.uiState['consoleSecret'].trim().toLowerCase()
      : ''
  if (!metaSecret) {
    return {
      status: 'invalid',
      code: CONSOLE_PROVENANCE_INVALID_SECRET,
      message: `${CONSOLE_PROVENANCE_INVALID_SECRET}: the saved console's nn-drafts is sealed but its nn-model slot carries no console_secret.`,
    }
  }
  if (declaredSecret && !sameDigest(metaSecret, declaredSecret)) {
    return {
      status: 'invalid',
      code: CONSOLE_PROVENANCE_INVALID_SECRET,
      message: `${CONSOLE_PROVENANCE_INVALID_SECRET}: the saved console's nn-drafts names a secret its own nn-model slot does not carry.`,
    }
  }

  const uiNonce =
    typeof input.uiState['consoleNonce'] === 'string' ? input.uiState['consoleNonce'].trim() : ''
  if (uiNonce && uiNonce !== resolveConsoleNonceFromMeta(input.meta)) {
    return {
      status: 'invalid',
      code: CONSOLE_PROVENANCE_TAMPERED,
      message: `${CONSOLE_PROVENANCE_TAMPERED}: the saved console's uiState.consoleNonce does not match this console payload.`,
    }
  }
  const nonce = uiNonce || resolveConsoleNonceFromMeta(input.meta)
  const domainId = typeof input.meta['domainId'] === 'string' ? input.meta['domainId'].trim() : ''
  const reviewer =
    typeof input.uiState['reviewer'] === 'string' ? input.uiState['reviewer'].trim() : ''
  const expected = computeConsoleSnapshotSeal({
    secret: metaSecret,
    nonce,
    domainId,
    reviewer,
    drafts: input.drafts,
  })
  if (!sameDigest(seal, expected)) {
    return {
      status: 'invalid',
      code: CONSOLE_PROVENANCE_TAMPERED,
      message: `${CONSOLE_PROVENANCE_TAMPERED}: the saved console's console_seal does not match its nn-drafts payload (edited outside the console).`,
    }
  }
  return { status: 'verified', nonce, seal }
}
