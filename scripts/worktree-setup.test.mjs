#!/usr/bin/env node
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { planWorktreeSetup, runWorktreeSetup } from './worktree-setup.mjs'

function makeFakeWorktree() {
  const dir = mkdtempSync(join(tmpdir(), 'wt-setup-test-'))
  mkdirSync(join(dir, 'skills', 'nn-sources'), { recursive: true })
  mkdirSync(join(dir, 'iNNfo', 'packages', 'nn-core'), { recursive: true })
  mkdirSync(join(dir, 'iNNfo', 'packages', 'nn-mcp'), { recursive: true })
  writeFileSync(join(dir, 'package.json'), '{"name":"root"}')
  writeFileSync(join(dir, 'package-lock.json'), '{"lockfileVersion":3}')
  writeFileSync(join(dir, 'skills', 'nn-sources', 'package.json'), '{"name":"sources"}')
  writeFileSync(join(dir, 'skills', 'nn-sources', 'package-lock.json'), '{"lockfileVersion":3}')
  writeFileSync(join(dir, 'iNNfo', 'packages', 'nn-core', 'package.json'), '{"name":"core"}')
  writeFileSync(join(dir, 'iNNfo', 'packages', 'nn-mcp', 'package.json'), '{"name":"mcp"}')
  return dir
}

test('planWorktreeSetup refuses when node_modules is a junction/symlink', () => {
  const dir = makeFakeWorktree()
  const primaryModules = mkdtempSync(join(tmpdir(), 'wt-primary-nm-'))
  try {
    symlinkSync(primaryModules, join(dir, 'node_modules'), 'junction')
    const plan = planWorktreeSetup(dir)
    assert.equal(plan.ok, false)
    assert.match(plan.error ?? '', /junction\/symlink/i)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(primaryModules, { recursive: true, force: true })
  }
})

test('runWorktreeSetup is idempotent and detects lockfile changes', () => {
  const dir = makeFakeWorktree()
  try {
    assert.equal(runWorktreeSetup(dir, { check: true }), 1)
    assert.equal(runWorktreeSetup(dir, { stub: true }), 0)
    assert.equal(runWorktreeSetup(dir, { check: true }), 0)

    // Mutate lockfile -> check must flag stale again
    writeFileSync(join(dir, 'package-lock.json'), '{"lockfileVersion":3,"rev":2}')
    const plan = planWorktreeSetup(dir)
    assert.equal(plan.ok, true)
    assert.equal(plan.needsRootInstall, true)
    assert.equal(runWorktreeSetup(dir, { check: true }), 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
