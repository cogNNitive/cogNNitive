#!/usr/bin/env node

/**
 * scripts/build-skills-manager-bundle.test.mjs
 *
 * Unit tests for scripts/build-skills-manager-bundle.mjs (plain node, matches the
 * repo's zero-framework .test convention).
 */

import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const BUILDER = path.join(SCRIPT_DIR, 'build-skills-manager-bundle.mjs')
const BUNDLE = path.join(
  SCRIPT_DIR,
  '..',
  'skills',
  'nn-skills-lifecycle',
  'scripts',
  'skills-manager.js',
)

function run(args) {
  return spawnSync(process.execPath, [BUILDER, ...args], { encoding: 'utf-8' })
}

function runTests() {
  console.log('Running build-skills-manager-bundle unit tests...')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-manager-bundle-'))
  const tmpBundle = path.join(tmp, 'skills-manager.js')

  try {
    // Test 1: render mode writes a self-contained bundle with a generated header to --out
    {
      const res = run(['--out', tmpBundle])
      assert.strictEqual(res.status, 0, res.stderr)
      assert.ok(fs.existsSync(tmpBundle), 'bundle written to isolated out path')
      const text = fs.readFileSync(tmpBundle, 'utf-8')
      assert.ok(text.includes('GENERATED FILE'), 'generated-file header present')
      assert.ok(text.startsWith('#!/usr/bin/env node'), 'shebang kept on the first line')
      assert.ok(!/require\(["']\.{1,2}\//.test(text), 'no relative require() left in the bundle')
      console.log('✔ render mode emits a self-contained bundle with a generated header')
    }

    // Test 2: the bundle runs without the repo's scripts/lib (prints usage)
    {
      const res = spawnSync(process.execPath, [tmpBundle], { encoding: 'utf-8' })
      assert.ok((res.stdout + res.stderr).includes('Usage:'), res.stdout + res.stderr)
      console.log('✔ bundle runs standalone')
    }

    // Test 2b: outside the repo, the bundle reports the engine it was built from and
    // every published iNNfo format version (nothing resolved relative to __dirname).
    {
      const repoRoot = path.join(SCRIPT_DIR, '..')
      const coreVersion = JSON.parse(
        fs.readFileSync(
          path.join(repoRoot, 'iNNfo', 'packages', 'nn-core', 'package.json'),
          'utf-8',
        ),
      ).version
      const formats = fs
        .readdirSync(path.join(repoRoot, 'iNNfo', 'specs'))
        .map((f) => /^iNNfo_(V_\d+-\d+-\d+)_NN\.md$/.exec(f))
        .filter(Boolean)
        .map((m) => m[1])
      const bundle = createRequire(import.meta.url)(tmpBundle)
      assert.strictEqual(
        bundle.getEngineVersion(),
        coreVersion,
        'bundle carries the nn-core version',
      )
      const bp = path.join(tmp, 'bp')
      fs.mkdirSync(bp)
      for (const format_version of formats) {
        fs.writeFileSync(
          path.join(bp, 'blueprint.json'),
          JSON.stringify({ name: 'bp', requires: { engine: `>=${coreVersion}` }, format_version }),
        )
        assert.doesNotThrow(() => bundle.assertBlueprintCompatibility('bp', bp), format_version)
      }
      console.log('✔ bundle carries the engine version and the published format versions')
    }

    // Test 3: --check passes when in sync
    {
      const res = run(['--check'])
      assert.strictEqual(res.status, 0, res.stderr)
      console.log('✔ --check passes when the artifact is in sync')
    }

    // Test 4: --check exits 1 on a stale bundle.
    //
    // The stale bytes live in a scratch COPY, named with --out, and the tracked bundle is
    // only read. Tampering the tracked file and restoring it in a `finally` — what this test
    // used to do — is indistinguishable from a real build problem: any concurrent reader
    // (another step of the same verify run, a hand-run `--check`) sees the tampered bytes,
    // and an overlapping write leaves them behind. Measured 2026-12-01: a parallel run left
    // `// tampered` in the tracked bundle and read as a bad merge. A test proves a guard
    // works; it never mutates a tracked artifact to do it.
    {
      const before = fs.readFileSync(BUNDLE, 'utf-8')
      const stale = path.join(tmp, 'tampered-skills-manager.js')
      fs.writeFileSync(stale, `${before}\n// tampered\n`)
      const res = run(['--check', '--out', stale])
      assert.strictEqual(res.status, 1, '--check must exit 1 on a stale artifact')
      assert.ok(res.stderr.includes('DRIFT'), 'drift report present')
      assert.strictEqual(
        fs.readFileSync(BUNDLE, 'utf-8'),
        before,
        'the tracked bundle must be byte-identical after the guard test',
      )
      console.log('✔ --check exits 1 with a drift report on a stale copy')
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }

  console.log('All build-skills-manager-bundle tests passed successfully!\n')
}

try {
  runTests()
} catch (err) {
  console.error('Test failure:', err)
  process.exit(1)
}
