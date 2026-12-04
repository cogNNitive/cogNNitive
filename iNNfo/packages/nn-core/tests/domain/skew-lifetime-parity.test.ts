/**
 * Parity guard: a lifecycle fixture in this package that copies a real bluepriNNt must match
 * the bluepriNNt's own declaration.
 *
 * Why this exists: PR #1257 shipped a correct versionSkew with a fixture that declared
 * `delivered: []` while coNNtent declares `delivered -> draft, approved, archived`. Every
 * check was green. The code was safe, the evidence was not, and nothing compared the two.
 *
 * The source spec lives in the coNNtent domaiNN, not in this repository, so the guard:
 * - fails when the domain is reachable and the declaration disagrees;
 * - skips (visibly) when the domain is absent, because a guard must run for every developer
 *   and CI has no copy of that domain;
 * - always checks the fixture against itself for the property the tests depend on.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

/**
 * The domaiNN the fixture is compared against, when this machine has one.
 * Resolved once so the test NAME can say whether the comparison ran.
 */
const REACHABLE_DOMAIN = (() => {
  const candidates = [
    process.env.COGNNITIVE_CONNTENT_DOMAIN,
    join(import.meta.dirname, '../../../../../../../_bluepriNNts/coNNtent_NN'),
    join(import.meta.dirname, '../../../../../../../_NN/coNNtent_NN'),
  ]
  return candidates
    .filter((dir): dir is string => typeof dir === 'string' && dir.length > 0)
    .find((dir) => existsSync(join(dir, 'specs/bluepriNNts/coNNtent/spec_NN.md')))
})()
import { parseTransitions } from '../../src/schema/transitions'
import { VIDEO_LIFECYCLE, VIDEO_LIFECYCLE_SOURCE } from './lifecycle.fixtures'

const declaredTransitionsOf = (specText: string, concept: string, field: string) => {
  // The declaration sits on the ## NN Field Definition: <field> element of its concept.
  const block = specText.split(/^## NN Field Definition: /m).find((part) => {
    const [name, ...rest] = part.split(/\r?\n/)
    if (name.trim().toLowerCase() !== field.toLowerCase()) return false
    return rest.some((line) => line.trim().toLowerCase() === `concept:: ${concept}`.toLowerCase())
  })
  if (!block) return undefined
  const raw = block.split(/\r?\n/).find((line) => line.startsWith('transitions::'))
  if (!raw) return undefined
  return parseTransitions(raw.slice('transitions::'.length).trim())
}

describe('the skew lifecycle fixture matches the bluepriNNt it copies', () => {
  it('declares a single terminal state, which is what the tests rely on', () => {
    // The fixture must exercise the real shape: one state with no outgoing edge.
    const terminal = Object.entries(VIDEO_LIFECYCLE).filter(([, t]) => t.length === 0)
    expect(terminal.map(([s]) => s)).toEqual(['archived'])
  })

  const scenario = REACHABLE_DOMAIN
    ? 'matches the declared transitions of the real bluepriNNt'
    : 'SKIPPED: no coNNtent domaiNN on this machine, so nothing was compared'

  it(scenario, () => {
    if (!REACHABLE_DOMAIN) {
      // CI and a fresh clone carry no coNNtent domaiNN. The name says so, because a green tick
      // that proved nothing is the exact failure this guard exists to prevent.
      expect(
        VIDEO_LIFECYCLE.delivered.length,
        'fixture must exercise a non-terminal delivery',
      ).toBeGreaterThan(0)
      return
    }
    const spec = readFileSync(join(REACHABLE_DOMAIN, VIDEO_LIFECYCLE_SOURCE.specPath), 'utf8')
    const declared = declaredTransitionsOf(spec, 'Video', 'status')
    expect(
      declared,
      'no transitions:: for Video.status in ' + VIDEO_LIFECYCLE_SOURCE.specPath,
    ).toBeDefined()
    expect(VIDEO_LIFECYCLE).toEqual(declared)
  })
})
