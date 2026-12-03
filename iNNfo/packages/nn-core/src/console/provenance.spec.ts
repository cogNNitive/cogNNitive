import { createHmac } from 'node:crypto'
import { describe, it, expect } from 'vitest'
import { parseChangeset } from '../changeset/parser.js'
import {
  CONSOLE_PROVENANCE_INVALID_SECRET,
  CONSOLE_PROVENANCE_TAMPERED,
  CONSOLE_PROVENANCE_UNSEALED,
  computeConsoleChangesetSeal,
  computeConsoleSnapshotSeal,
  computeHmacSha256,
  consoleIdentityOfMeta,
  deriveConsoleNonce,
  verifyConsoleChangesetProvenance,
  verifyConsoleSnapshotProvenance,
} from './provenance.js'

const HASH = 'a'.repeat(64)
const SLICE = 'b'.repeat(64)
/** Two 64-char secrets, as `export-console.mjs` mints them from CSPRNG bytes. */
const SECRET = 'c0ffee'.repeat(10) + 'c0ff'
const OTHER_SECRET = 'deadbeef'.repeat(8)

function changesetMd(extraFm: string[], extraChangeLines: string[] = []): string {
  return [
    '---',
    'spec_version: "V_0-4-0"',
    'level: 3',
    'parent_spec:',
    '  name: changes',
    '  url: "https://example.com/changes/spec_NN.md"',
    'blueprint_version: "V_0-8-1"',
    'status: proposed',
    'title: "Review"',
    'author: "lucas"',
    ...extraFm,
    '---',
    '',
    '# NN index',
    '',
    '* [[Change]]',
    '',
    '# NN Change',
    '',
    '## NN Change: c-01',
    'op:: review_gate',
    'target:: series/ep@scene-1',
    'gate:: preview',
    'verdict:: approved',
    `reviewed_hash:: ${HASH}`,
    `plan_hash:: ${SLICE}`,
    ...extraChangeLines,
    '',
  ].join('\n')
}

const CONSOLE_MARKERS = ['author_kind: human', 'origin: console', 'reviewer: "lucas"']

/** A changeset sealed exactly as the console exports it. */
function sealedMd(secret = SECRET, overrides: Partial<Record<string, string>> = {}): string {
  const nonce =
    overrides['nonce'] ?? deriveConsoleNonce({ domainId: 'demo-12345678', modelHashes: [HASH] })
  const base = parseChangeset(changesetMd(CONSOLE_MARKERS))
  const seal = computeConsoleChangesetSeal({
    secret,
    nonce,
    authorKind: 'human',
    origin: 'console',
    reviewer: 'lucas',
    changes: base.changes as unknown as Array<Record<string, unknown>>,
  })
  return changesetMd([...CONSOLE_MARKERS, `console_nonce: "${nonce}"`, `console_seal: "${seal}"`])
}

describe('console provenance seal (HMAC, not a public hash)', () => {
  it('computes HMAC-SHA-256 exactly as node:crypto does', () => {
    for (const [key, message] of [
      ['k', 'The quick brown fox jumps over the lazy dog'],
      [SECRET, ''],
      [SECRET, 'x'.repeat(200)],
      ['k'.repeat(100), 'a key longer than the HMAC block size'],
    ] as const) {
      expect(computeHmacSha256(key, message)).toBe(
        createHmac('sha256', key).update(message, 'utf8').digest('hex'),
      )
    }
  })

  it('derives a deterministic 32-char hex nonce that differs per domain and model set', () => {
    const a = deriveConsoleNonce({ domainId: 'demo-12345678', modelHashes: [SLICE, HASH] })
    const b = deriveConsoleNonce({ domainId: 'demo-12345678', modelHashes: [HASH, SLICE] })
    const c = deriveConsoleNonce({ domainId: 'other-12345678', modelHashes: [HASH, SLICE] })
    expect(a).toMatch(/^[0-9a-f]{32}$/)
    expect(a).toBe(b)
    expect(a).not.toBe(c)
  })

  it('flags a hand-forged origin: console / author_kind: human file as UNSEALED', () => {
    const forged = parseChangeset(changesetMd(CONSOLE_MARKERS))
    const verdict = verifyConsoleChangesetProvenance(forged, 'changes/forged_changes_NN.md')
    expect(verdict.status).toBe('unverified')
    if (verdict.status === 'unverified') {
      expect(verdict.code).toBe(CONSOLE_PROVENANCE_UNSEALED)
      expect(verdict.message).toContain('forged_changes_NN.md')
    }
  })

  it('REJECTS a forger who recomputes the seal with a secret of its own', () => {
    // The whole point of UP-19: a hash anyone can recompute proves nothing. The forger
    // seals a perfectly self-consistent file with a secret it invented.
    const forged = parseChangeset(sealedMd(OTHER_SECRET))
    // The file carries no key, so without the domaiNN's copy nothing is vouched for...
    const blind = verifyConsoleChangesetProvenance(forged)
    expect(blind.status).toBe('unverified')
    if (blind.status === 'unverified') expect(blind.code).toBe(CONSOLE_PROVENANCE_INVALID_SECRET)
    // ...and under the domaiNN's secret the forger's seal does not match.
    const verdict = verifyConsoleChangesetProvenance(forged, 'changes/x_changes_NN.md', {
      secret: SECRET,
    })
    expect(verdict.status).toBe('invalid')
    if (verdict.status === 'invalid') expect(verdict.code).toBe(CONSOLE_PROVENANCE_TAMPERED)
  })

  it('verifies a console-sealed changeset both before and after apply_change annotations', () => {
    const signed = parseChangeset(sealedMd())
    expect(verifyConsoleChangesetProvenance(signed, undefined, { secret: SECRET }).status).toBe(
      'verified',
    )

    const applied = parseChangeset(
      sealedMd()
        .replace('status: proposed', 'status: applied')
        .replace('\n\n', '\napplied_at: "2026-12-02T20:00:00Z"\nbatch: x\n\n') +
        'status:: applied\napplied_at:: "2026-12-02T20:00:00Z"\n',
    )
    const verdict = verifyConsoleChangesetProvenance(applied, undefined, { secret: SECRET })
    expect(verdict.status).toBe('verified')
  })

  it('flags an edited verdict as TAMPERED even with the right secret', () => {
    const edited = parseChangeset(sealedMd().replace('verdict:: approved', 'verdict:: rejected'))
    const verdict = verifyConsoleChangesetProvenance(edited, 'changes/tampered_changes_NN.md', {
      secret: SECRET,
    })
    expect(verdict.status).toBe('invalid')
    if (verdict.status === 'invalid') expect(verdict.code).toBe(CONSOLE_PROVENANCE_TAMPERED)
  })

  it('flags a transplanted proposal (a verdict moved to another target) as TAMPERED', () => {
    const moved = parseChangeset(
      sealedMd().replace('target:: series/ep@scene-1', 'target:: series/ep@scene-9'),
    )
    expect(verifyConsoleChangesetProvenance(moved, undefined, { secret: SECRET }).status).toBe(
      'invalid',
    )
  })

  it('returns not_applicable for agent/engine changesets', () => {
    const agentMd = [
      '---',
      'spec_version: "V_0-4-0"',
      'level: 3',
      'parent_spec:',
      '  name: changes',
      '  url: "https://example.com/changes/spec_NN.md"',
      'blueprint_version: "V_0-8-1"',
      'status: proposed',
      'author: "agent"',
      'author_kind: agent',
      '---',
      '',
      '# NN index',
      '',
      '* [[Change]]',
      '',
      '# NN Change',
      '',
      '## NN Change: c-01',
      'op:: update_field',
      'target:: m@e&title',
      'evidence:: decision',
      'to:: "New"',
      '',
    ].join('\n')
    expect(verifyConsoleChangesetProvenance(parseChangeset(agentMd)).status).toBe('not_applicable')
  })

  it("seals and verifies the saved console snapshot against the domaiNN's secret", () => {
    const nonce = deriveConsoleNonce({ domainId: 'demo-12345678' })
    const drafts = [{ id: 'd1', kind: 'verdict', gate: 'script', target: 's/e@one' }]
    const meta = { domainId: 'demo-12345678', consoleNonce: nonce, consoleSecret: SECRET }
    const seal = computeConsoleSnapshotSeal({
      secret: SECRET,
      nonce,
      domainId: 'demo-12345678',
      reviewer: 'lucas',
      drafts,
    })
    const uiState = {
      reviewer: 'lucas',
      consoleNonce: nonce,
      consoleSecret: SECRET,
      consoleSeal: seal,
    }

    const domain = { secret: SECRET }
    expect(verifyConsoleSnapshotProvenance({ meta, uiState, drafts, ...domain }).status).toBe(
      'verified',
    )
    // Without the domaiNN's secret the snapshot vouches for nothing.
    expect(verifyConsoleSnapshotProvenance({ meta, uiState, drafts }).status).toBe('unverified')

    // A draft edited after the save breaks the seal.
    const bad = verifyConsoleSnapshotProvenance({
      meta,
      uiState,
      drafts: [{ ...drafts[0], verdict: 'approved' }],
      ...domain,
    })
    expect(bad.status).toBe('invalid')
    if (bad.status === 'invalid') expect(bad.code).toBe(CONSOLE_PROVENANCE_TAMPERED)

    // A console carrying another secret (another domaiNN's, or one an agent minted) is
    // a decision, never a vouched one.
    const moved = verifyConsoleSnapshotProvenance({
      meta: { ...meta, consoleSecret: OTHER_SECRET },
      uiState,
      drafts,
      ...domain,
    })
    expect(moved.status).toBe('unverified')

    // A snapshot without a seal stays importable (older consoles), just unverified.
    expect(
      verifyConsoleSnapshotProvenance({
        meta,
        uiState: { reviewer: 'lucas' },
        drafts,
        ...domain,
      }).status,
    ).toBe('unverified')
  })

  it('reads the nonce and secret a payload carries', () => {
    expect(consoleIdentityOfMeta({})).toEqual({ nonce: '', secret: '' })
    const withSecret = consoleIdentityOfMeta({
      domainId: 'demo-12345678',
      consoleSecret: SECRET.toUpperCase(),
    })
    expect(withSecret.secret).toBe(SECRET)
    expect(withSecret.nonce).toMatch(/^[0-9a-f]{32}$/)
  })
})
