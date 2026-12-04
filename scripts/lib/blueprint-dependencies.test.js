'use strict'

/**
 * The dependency plan (delta `blueprint-package-resolution`).
 *
 * These tests read the pure half only: a manifest and a lock go in, a plan comes out. Nothing here
 * touches the network or installs anything, so a regression in "does an installed unit satisfy the
 * range" fails in milliseconds instead of at the end of an install.
 */

const test = require('node:test')
const assert = require('node:assert/strict')

const {
  satisfiesRange,
  planDependencyInstall,
  findDependencyCycle,
  declaredDependencies,
} = require('./blueprint-dependencies.js')

test('a plain version accepts exactly itself', () => {
  assert.equal(satisfiesRange('V_0-3-0', 'V_0-3-0'), true)
  assert.equal(satisfiesRange('V_0-3-1', 'V_0-3-0'), false)
  assert.equal(satisfiesRange('V_0-2-0', 'V_0-3-0'), false)
  assert.equal(satisfiesRange('V_1-3-0', 'V_0-3-0'), false)
})

test('a caret range keeps the major and treats the floor as a minimum', () => {
  assert.equal(satisfiesRange('V_0-3-0', '^V_0-3-0'), true)
  assert.equal(satisfiesRange('V_0-4-1', '^V_0-3-0'), true)
  assert.equal(satisfiesRange('V_0-2-9', '^V_0-3-0'), false)
  assert.equal(satisfiesRange('V_1-0-0', '^V_0-3-0'), false)
  // The patch of the floor is a minimum within that minor, not a free pass.
  assert.equal(satisfiesRange('V_0-3-0', '^V_0-3-1'), false)
  assert.equal(satisfiesRange('V_0-3-1', '^V_0-3-1'), true)
})

test('a tilde range stays on its minor', () => {
  assert.equal(satisfiesRange('V_0-3-1', '~V_0-3-1'), true)
  assert.equal(satisfiesRange('V_0-3-2', '~V_0-3-1'), true)
  assert.equal(satisfiesRange('V_0-4-0', '~V_0-3-1'), false)
  assert.equal(satisfiesRange('V_0-3-0', '~V_0-3-1'), false)
})

test('tilde and caret agree within the floor minor and differ across it', () => {
  // The pair that distinguishes them: a higher minor is a caret install and a tilde refusal. A
  // test of `~` alone cannot tell the two operators apart, which is exactly how a `~` that behaved
  // like `^` slipped past the first version of these tests.
  for (const installed of ['V_0-3-1', 'V_0-3-9']) {
    assert.equal(satisfiesRange(installed, '~V_0-3-1'), true, installed)
    assert.equal(satisfiesRange(installed, '^V_0-3-1'), true, installed)
  }
  assert.equal(satisfiesRange('V_0-4-0', '^V_0-3-1'), true)
  assert.equal(satisfiesRange('V_0-4-0', '~V_0-3-1'), false)
  // A high patch on a different minor: the minor decides the tilde, not the patch. Without this
  // case a `~` that forgot the minor still passes every patch-based assertion.
  assert.equal(satisfiesRange('V_0-4-9', '~V_0-3-1'), false)
  assert.equal(satisfiesRange('V_0-9-9', '~V_0-3-1'), false)
})

test('an unreadable version or range satisfies nothing', () => {
  assert.equal(satisfiesRange('1.2.3', '^V_0-3-0'), false)
  assert.equal(satisfiesRange('V_0-4-1', '>=V_0-3-0'), false)
  assert.equal(satisfiesRange('', '^V_0-3-0'), false)
})

test('a declaration without dependencies declares none', () => {
  assert.deepEqual(declaredDependencies({ name: 'a' }), [])
  assert.deepEqual(declaredDependencies(null), [])
  assert.deepEqual(declaredDependencies({ dependencies: 'sales' }), [])
})

test('the plan installs what the lock does not record', () => {
  const plan = planDependencyInstall({
    manifest: { dependencies: [{ name: 'sales', version: '^V_0-3-0' }] },
    lock: { blueprints: {} },
  })
  assert.deepEqual(plan.steps, [
    { name: 'sales', version: '^V_0-3-0', status: 'missing', installedVersion: null },
  ])
})

test('the plan leaves a satisfying install alone', () => {
  const plan = planDependencyInstall({
    manifest: { dependencies: [{ name: 'sales', version: '^V_0-3-0' }] },
    lock: { blueprints: { sales: { version: 'V_0-4-1' } } },
  })
  assert.deepEqual(plan.steps, [
    { name: 'sales', version: '^V_0-3-0', status: 'present', installedVersion: 'V_0-4-1' },
  ])
})

test('the plan reports an installed unit outside the range as unsatisfied', () => {
  const plan = planDependencyInstall({
    manifest: { dependencies: [{ name: 'sales', version: '^V_0-3-0' }] },
    lock: { blueprints: { sales: { version: 'V_0-2-0' } } },
  })
  assert.deepEqual(plan.steps, [
    { name: 'sales', version: '^V_0-3-0', status: 'unsatisfied', installedVersion: 'V_0-2-0' },
  ])
})

test('a lock entry with no version is treated as not installed', () => {
  const plan = planDependencyInstall({
    manifest: { dependencies: [{ name: 'sales', version: '^V_0-3-0' }] },
    lock: { blueprints: { sales: { version: null } } },
  })
  assert.equal(plan.steps[0].status, 'missing')
})

test('files on disk without a lock entry do not satisfy a dependency', () => {
  // The lock is the only truth: a copied directory is not an installed unit.
  const plan = planDependencyInstall({
    manifest: { dependencies: [{ name: 'sales', version: 'V_0-3-0' }] },
    lock: { blueprints: { business: { version: 'V_0-1-0' } } },
  })
  assert.equal(plan.steps[0].status, 'missing')
})

test('a cycle is found and named from the unit that was asked for', () => {
  const graph = {
    a: [{ name: 'b', version: 'V_0-1-0' }],
    b: [{ name: 'a', version: 'V_0-1-0' }],
  }
  assert.deepEqual(
    findDependencyCycle('a', (name) => graph[name] || []),
    ['a', 'b', 'a'],
  )
})

test('a diamond is not a cycle', () => {
  const graph = {
    a: [
      { name: 'b', version: 'V_0-1-0' },
      { name: 'c', version: 'V_0-1-0' },
    ],
    b: [{ name: 'd', version: 'V_0-1-0' }],
    c: [{ name: 'd', version: 'V_0-1-0' }],
    d: [],
  }
  assert.equal(
    findDependencyCycle('a', (name) => graph[name] || []),
    null,
  )
})

test('a self-dependency is reported as its own cycle', () => {
  const graph = { a: [{ name: 'a', version: 'V_0-1-0' }] }
  assert.deepEqual(
    findDependencyCycle('a', (name) => graph[name] || []),
    ['a', 'a'],
  )
})

test('a graph with no declarations has no cycle', () => {
  assert.equal(
    findDependencyCycle('a', () => []),
    null,
  )
})
