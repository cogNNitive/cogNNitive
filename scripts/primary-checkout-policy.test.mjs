#!/usr/bin/env node

/**
 * scripts/primary-checkout-policy.test.mjs
 *
 * Pins the decision half of the OpenCode plugin that keeps sessions out of the primary
 * checkout. The wiring in `.opencode/plugins/primary-readonly/index.ts` needs a live
 * server to exercise; this does not, which is the point of splitting them.
 */

import assert from 'node:assert'
import test from 'node:test'
import { primaryCheckoutRules, samePath } from './lib/primary-checkout-policy.mjs'

const PRIMARY = 'D:\\Users\\lucas\\Documents\\GitHub\\cogNNitive'
const WORKTREE = 'D:\\Users\\lucas\\Documents\\GitHub\\cogNNitive-feature'

test('a session in its own worktree gets no rules', () => {
  assert.deepStrictEqual(primaryCheckoutRules({ directory: WORKTREE, canonical: PRIMARY }), [])
})

test('a session in the primary checkout may not edit', () => {
  const edit = primaryCheckoutRules({ directory: PRIMARY, canonical: PRIMARY }).filter(
    (rule) => rule.action === 'edit',
  )
  assert.strictEqual(edit.length, 1)
  assert.strictEqual(edit[0].resource, '*')
  assert.strictEqual(edit[0].effect, 'deny')
})

test('the shell rules deny the operations the git hooks already refuse', () => {
  const shells = primaryCheckoutRules({ directory: PRIMARY, canonical: PRIMARY })
    .filter((rule) => rule.action === 'shell')
    .map((rule) => rule.resource)
  assert.deepStrictEqual(shells, ['*rm *', '*git checkout *', '*git reset *'])
})

test('a trailing separator or the other separator is the same checkout', () => {
  const rules = primaryCheckoutRules({
    directory: 'D:/Users/lucas/Documents/GitHub/cogNNitive/',
    canonical: PRIMARY,
  })
  assert.ok(rules.length > 0)
})

test(
  'on Windows the comparison ignores case, as OpenCode matching does',
  { skip: process.platform !== 'win32' },
  () => {
    const rules = primaryCheckoutRules({ directory: PRIMARY.toLowerCase(), canonical: PRIMARY })
    assert.ok(rules.length > 0)
  },
)

test('a sibling directory is not the primary checkout', () => {
  assert.deepStrictEqual(
    primaryCheckoutRules({
      directory: 'D:\\Users\\lucas\\Documents\\GitHub\\cogNNitive-other',
      canonical: PRIMARY,
    }),
    [],
  )
})

test('a missing side yields no rules, never a silent deny', () => {
  assert.deepStrictEqual(primaryCheckoutRules({}), [])
  assert.deepStrictEqual(primaryCheckoutRules({ directory: PRIMARY }), [])
  assert.deepStrictEqual(primaryCheckoutRules({ canonical: PRIMARY }), [])
})

test('samePath refuses empty input', () => {
  assert.strictEqual(samePath('', 'x'), false)
  assert.strictEqual(samePath(undefined, undefined), false)
})
