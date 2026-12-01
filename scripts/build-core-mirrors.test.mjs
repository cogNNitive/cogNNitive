#!/usr/bin/env node

/**
 * scripts/build-core-mirrors.test.mjs
 *
 * Unit tests for scripts/build-core-mirrors.mjs (plain node, zero-framework .test convention).
 */

import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const BUILDER = path.join(SCRIPT_DIR, 'build-core-mirrors.mjs')

const COMMITTED_TARGETS = [
  path.join(SCRIPT_DIR, '..', 'skills', 'nn-sources', 'scripts', 'lib', 'nn-core.generated.cjs'),
  path.join(
    SCRIPT_DIR,
    '..',
    'iNNfo',
    'specs',
    'bluepriNNts',
    'coNNtent',
    'skills',
    'nn-conntent',
    'scripts',
    'lib',
    'nn-core.generated.cjs',
  ),
]

function run(args) {
  return spawnSync(process.execPath, [BUILDER, ...args], { encoding: 'utf-8' })
}

async function runTests() {
  console.log('Running build-core-mirrors unit tests...')

  // Test 1: render mode writes all requireable CJS bundles to isolated temp files
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'core-mirrors-render-'))
    try {
      const targets = [
        { name: 'trannsform', file: path.join(tmp, 'trannsform.generated.cjs') },
        { name: 'coNNtent', file: path.join(tmp, 'coNNtent.generated.cjs') },
      ]
      for (const t of targets) {
        const res = run(['--target', t.name, '--out', t.file])
        assert.strictEqual(res.status, 0, res.stderr)
        assert.ok(fs.existsSync(t.file), `bundle written: ${path.basename(t.file)}`)
        const mod = require(t.file)
        if (t.name === 'trannsform') {
          for (const fn of [
            'slugifyHeading',
            'parseCitation',
            'createFsSourceResolver',
            'validateCitations',
            'projectLineage',
          ]) {
            assert.strictEqual(typeof mod[fn], 'function', `nn-sources mirror exports ${fn}`)
          }
        } else if (t.name === 'coNNtent') {
          for (const fn of [
            'findDomainRoot',
            'resolve',
            'findScopeChain',
            'loadChain',
            'loadElementChain',
            'elementChain',
            'driftReport',
            'resolveProcedures',
          ]) {
            assert.strictEqual(typeof mod[fn], 'function', `coNNtent scope mirror exports ${fn}`)
          }
        }
      }
      console.log('✔ Test 1: all core mirrors rendered and export required functions')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  }

  // Test 2: --check succeeds against a mirror it just rendered.
  // The committed copies are deliberately NOT compared here: the write-back lane regenerates
  // them on `main` after the merge, so a change branch carries stale ones by design
  // (nn-dev-development §3). Comparing against them would fail every PR that moves the source.
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'core-mirrors-check-'))
    try {
      const target = path.join(tmp, 'nn-core.generated.cjs')
      const built = run(['--target', 'trannsform', '--out', target])
      assert.strictEqual(built.status, 0, built.stderr)
      const res = run(['--check', '--target', 'trannsform', '--out', target])
      assert.strictEqual(res.status, 0, res.stderr)
      assert.ok(res.stdout.includes('is up to date'), 'stdout confirms up to date')
      console.log('✔ Test 2: --check succeeds when mirrors match')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  }

  // Test 3: drift detection in temp file
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'core-mirrors-test-'))
    try {
      const tempTarget = path.join(tmp, 'nn-core.generated.cjs')
      fs.writeFileSync(tempTarget, '/* stale content */\n', 'utf-8')
      const res = run(['--check', '--target', 'trannsform', '--out', tempTarget])
      assert.strictEqual(res.status, 1, 'expected status 1 on drift')
      assert.ok(res.stderr.includes('DRIFT'), 'stderr reports DRIFT')
      console.log('✔ Test 3: --check exits 1 on stale/drifted mirror')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  }

  // Test 4: a target whose output package is missing fails and names the path.
  // A copy of the builder outside the repo has no iNNfo/ tree; cwd stays in the repo so
  // esbuild still resolves.
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'core-mirrors-missing-'))
    try {
      fs.mkdirSync(path.join(tmp, 'scripts'))
      const copy = path.join(tmp, 'scripts', 'build-core-mirrors.mjs')
      fs.copyFileSync(BUILDER, copy)
      // The builder imports its staleness marker from `scripts/lib/`. A copy that does not
      // carry it dies on MODULE_NOT_FOUND before reaching the check this test exercises.
      fs.mkdirSync(path.join(tmp, 'scripts', 'lib'))
      fs.copyFileSync(
        path.join(SCRIPT_DIR, 'lib', 'artifact-staleness.js'),
        path.join(tmp, 'scripts', 'lib', 'artifact-staleness.js'),
      )
      for (const args of [
        ['--check', '--target', 'coNNtent'],
        ['--target', 'coNNtent'],
      ]) {
        const res = spawnSync(process.execPath, [copy, ...args], {
          encoding: 'utf-8',
          cwd: path.join(SCRIPT_DIR, '..'),
        })
        assert.strictEqual(res.status, 1, `${args.join(' ')}: ${res.stdout}${res.stderr}`)
        const missingOut = path.join(
          tmp,
          'iNNfo',
          'specs',
          'bluepriNNts',
          'coNNtent',
          'skills',
          'nn-conntent',
          'scripts',
          'lib',
        )
        assert.ok(res.stderr.includes(missingOut), res.stderr)
        assert.strictEqual(fs.existsSync(path.join(tmp, 'iNNfo')), false, 'nothing written')
      }
      console.log('✔ Test 4: a missing target package fails loudly and names the path')
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  }

  console.log('All build-core-mirrors unit tests passed successfully!')
}

runTests().catch((err) => {
  console.error(err)
  process.exit(1)
})
