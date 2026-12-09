/**
 * test/console-provenance-seal.test.mjs
 *
 * UP-19: a console decision is only a human verdict when it carries the seal of the export
 * that produced it. This is the cross-implementation proof: the browser runtime
 * (`nn-runtime.js`) and the engine (`nn-core/console/provenance.ts`) must compute the SAME
 * HMAC over the SAME canonical payload, or the seal is decorative.
 *
 * It also covers the two forgery classes the post-mortem found: a file that says
 * `origin: console` but was written by hand, and a file that recomputes a perfectly
 * self-consistent hash — which a public SHA-256 would have accepted.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac, createHash } from 'node:crypto'

import { nnConsole } from './helpers/console-boot.mjs'

const HASH = 'a'.repeat(64)
const SLICE = 'b'.repeat(64)
/** The shape export-console.mjs keeps per domaiNN: 32 CSPRNG bytes as lowercase hex. */
const SECRET = '5f3c1a9e'.repeat(8)

function stateWith(drafts, meta = {}) {
  return {
    modelTitle: 'Probe',
    modelId: 's/e',
    meta: { changesBlueprintVersion: 'V_0-8-1', consoleSecret: SECRET, ...meta },
    store: { drafts: () => drafts },
  }
}

const verdict = () =>
  nnConsole.verdictDraft({
    gate: 'script',
    target: 's/e@one',
    verdict: 'approved',
    reviewed_hash: HASH,
  })

function frontmatterOf(text) {
  const block = /^---\n([\s\S]*?)\n---\n/.exec(text)
  assert.ok(block, 'the changeset has frontmatter')
  return block[1]
}

function field(fm, name) {
  const match = new RegExp(`^${name}:\\s*"?([^"\\n]*)"?\\s*$`, 'm').exec(fm)
  return match ? match[1] : null
}

test('the runtime HMAC is node:crypto HMAC-SHA-256', () => {
  for (const [key, message] of [
    ['', ''],
    ['k', 'abc'],
    ['Jefe', 'what do ya want for nothing?'],
    [SECRET, JSON.stringify([1, 2, 3])],
    ['k'.repeat(100), 'a key longer than the HMAC block size'],
    [SECRET, 'ñ and € and 😀 — non-ASCII must match'],
  ]) {
    assert.equal(
      nnConsole.hmacSha256Hex(key, message),
      createHmac('sha256', key).update(message, 'utf8').digest('hex'),
    )
  }
})

test('the runtime SHA-256 is node:crypto SHA-256', () => {
  const bytes = new Uint8Array(96)
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 37) % 256
  assert.equal(nnConsole.sha256Hex(bytes), createHash('sha256').update(bytes).digest('hex'))
})

test('a console verdict carries console_nonce and console_seal, never the secret', () => {
  const text = nnConsole.composeChangesetExport(
    stateWith([verdict()], { domainId: 'demo-1' }),
    'Ana',
  )
  assert.equal(text.ok, true, text.errors && text.errors.join('; '))
  const fm = frontmatterOf(text.text)
  // A changeset is committed and shared: carrying the key would let anyone re-seal.
  assert.equal(field(fm, 'console_secret'), null)
  assert.doesNotMatch(text.text, new RegExp(SECRET))
  assert.match(field(fm, 'console_nonce') || '', /^[0-9a-f]{32}$/)
  assert.match(field(fm, 'console_seal') || '', /^[0-9a-f]{64}$/)
})

test('the console seal matches the engine payload byte for byte', () => {
  const drafts = [verdict()]
  const text = nnConsole.composeChangesetExport(stateWith(drafts, { domainId: 'demo-1' }), 'Ana')
  const fm = frontmatterOf(text.text)
  const nonce = field(fm, 'console_nonce')

  // The engine's canonical payload, rebuilt here from the same markers the export writes.
  // The engine's canonical payload, rebuilt here from the same markers the export writes.
  const items = [
    {
      id: 'c-01',
      op: 'review_gate',
      target: 's/e@one',
      gate: 'script',
      verdict: 'approved',
      reviewed_hash: HASH,
    },
  ]
  const payload = JSON.stringify([
    'nn-console-seal:v1',
    nonce,
    'human',
    'console',
    'Ana',
    items.map((i) => [
      i.id,
      i.op,
      i.target,
      i.gate,
      i.verdict,
      i.reviewed_hash,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ]),
  ])
  assert.equal(
    field(fm, 'console_seal'),
    createHmac('sha256', SECRET).update(payload, 'utf8').digest('hex'),
  )
})

test('a console export without a secret in its payload writes no seal', () => {
  // An older console (or a payload built before secrets existed) must still export; it
  // simply produces a decision the engine can only mark unverified.
  const text = nnConsole.composeChangesetExport(
    stateWith([verdict()], { consoleSecret: '' }),
    'Ana',
  )
  assert.equal(text.ok, true)
  assert.doesNotMatch(text.text, /^console_seal:/m)
  assert.match(text.text, /^author_kind: human$/m, 'the markers are still written as before')
})

test('a reply sealed with a different secret differs from the console seal', () => {
  // The forgery class the public hash could not stop: compute a self-consistent seal with
  // a secret of its own and the file looks perfectly valid to anyone without the domain's.
  const drafts = [verdict()]
  const honest = frontmatterOf(
    nnConsole.composeChangesetExport(stateWith(drafts, { domainId: 'demo-1' }), 'Ana').text,
  )
  const forged = frontmatterOf(
    nnConsole.composeChangesetExport(
      stateWith(drafts, { domainId: 'demo-1', consoleSecret: 'ab'.repeat(32) }),
      'Ana',
    ).text,
  )
  assert.notEqual(field(honest, 'console_seal'), field(forged, 'console_seal'))
})

test('a hand-written file claiming origin: console carries no seal (the UP-19 forgery)', () => {
  // The agent writes the file itself to skip a gate: these are the markers it used.
  const forged = [
    '---',
    'spec_version: "V_0-4-0"',
    'level: 3',
    'status: proposed',
    'title: "x"',
    'author: "Ana"',
    'author_kind: human',
    'origin: console',
    'reviewer: "Ana"',
    '---',
    '',
    '## NN Change: c-01',
    'op:: review_gate',
    'target:: s/e@one',
    'gate:: script',
    'verdict:: approved',
    `reviewed_hash:: ${HASH}`,
    '',
  ].join('\n')
  assert.match(forged, /^origin: console$/m, 'the old scheme accepted exactly these markers')
  assert.doesNotMatch(forged, /^console_seal:/m, 'and cannot produce a seal it has no secret for')
})

test('accept_warnings seals codes and change_ids in the canonical payload alongside a verdict', () => {
  const acceptDraft = {
    id: 'fb-01',
    kind: 'accept_warnings',
    target: 'strategy',
    knowledge_id: 'strategy',
    codes: ['EVIDENCE_UNKNOWN', 'UNIT_WITHOUT_RECORD'],
    change_ids: ['c-01'],
    notes: 'Reviewed historical import',
  }
  const res = nnConsole.composeChangesetExport(
    stateWith([verdict(), acceptDraft], { domainId: 'demo-1' }),
    'Ana',
  )
  assert.equal(res.ok, true)
  const fm = frontmatterOf(res.text)
  const nonce = field(fm, 'console_nonce')
  const payload = JSON.stringify([
    'nn-console-seal:v1',
    nonce,
    'human',
    'console',
    'Ana',
    [
      [
        'c-01',
        'review_gate',
        's/e@one',
        'script',
        'approved',
        HASH,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
      ],
      [
        'fb-01',
        'accept_warnings',
        'strategy',
        '',
        '',
        '',
        '',
        'Reviewed historical import',
        'decision',
        '',
        '',
        '',
        '',
        '',
        'Ana',
        JSON.stringify(['EVIDENCE_UNKNOWN', 'UNIT_WITHOUT_RECORD']),
        JSON.stringify(['c-01']),
      ],
    ],
  ])
  assert.equal(
    field(fm, 'console_seal'),
    createHmac('sha256', SECRET).update(payload, 'utf8').digest('hex'),
  )
})
