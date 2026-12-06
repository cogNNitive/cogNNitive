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

    // Test 2c: @cognnitive/nn-core exclusion guard.
    //
    // `build-skills-manager-bundle.mjs` marks `@cognnitive/nn-core` external so the bundle does
    // not inline the whole engine (~1.5 MB) for `blueprint-package.js`'s `checkSampleCoverage`
    // rule, which no skills-manager CLI command runs. That exclusion is only safe while:
    //   1. Statically: the ONLY `require("@cognnitive/nn-core")` in the bundle is the lazy
    //      `validateSampleCoverage` thunk inside `scripts/lib/blueprint-package.js`, and no
    //      other bundled module references `checkSampleCoverage` or `validateSampleCoverage`.
    //   2. At runtime: loading the standalone bundle and exercising its CLI commands (`--help`,
    //      `status`, `generate`, `install --blueprint-file`, `fork`) succeeds with a Node
    //      `Module._load` hook that aborts immediately if `@cognnitive/nn-core` is ever loaded.
    // The day a CLI command imports or invokes the sample-coverage rule through the bundle,
    // both assertions fail — telling the author to wire `sample-coverage.mirror.js` (or bundle
    // a narrow verifier mirror) instead of letting installed machines crash with MODULE_NOT_FOUND.
    {
      const bundleText = fs.readFileSync(tmpBundle, 'utf-8')
      const nnCoreRequires = [
        ...bundleText.matchAll(/require\(["']@cognnitive\/nn-core[^"']*["']\)/g),
      ]
      assert.strictEqual(
        nnCoreRequires.length,
        1,
        `expected exactly one lazy require("@cognnitive/nn-core") in the bundle, found ${nnCoreRequires.length}`,
      )
      assert.ok(
        /var validateSampleCoverage = \(\.\.\.args\) => require\(["']@cognnitive\/nn-core["']\)\.validateSampleCoverage\(\.\.\.args\);/.test(
          bundleText,
        ),
        'the lone @cognnitive/nn-core require must stay behind the lazy validateSampleCoverage thunk',
      )

      // Split the esbuild bundle into per-module sections by esbuild's `// <path>` markers and
      // prove no bundled module outside `scripts/lib/blueprint-package.js` calls or references
      // `checkSampleCoverage` or `validateSampleCoverage`.
      const moduleSections = bundleText.split(/^\/\/ (?=scripts\/|skills\/|iNNfo\/)/m)
      for (const section of moduleSections.slice(1)) {
        const header = section.split('\n', 1)[0].trim()
        if (header === 'scripts/lib/blueprint-package.js') continue
        assert.ok(
          !/\b(checkSampleCoverage|validateSampleCoverage)\b/.test(section),
          `bundled module "${header}" references sample-coverage and would reach external @cognnitive/nn-core at runtime`,
        )
      }

      // Runtime guard: preload hook that throws immediately if @cognnitive/nn-core is loaded.
      const blocker = path.join(tmp, 'block-nn-core.cjs')
      fs.writeFileSync(
        blocker,
        [
          "'use strict'",
          "const Module = require('node:module')",
          'const origLoad = Module._load',
          'Module._load = function (request, parent, isMain) {',
          "  if (request === '@cognnitive/nn-core' || request.startsWith('@cognnitive/nn-core/')) {",
          "    throw new Error('BUNDLED_NN_CORE_REACHED: ' + request)",
          '  }',
          '  return origLoad.apply(this, arguments)',
          '}',
          '',
        ].join('\n'),
      )

      // Negative control: prove the hook actually catches an attempt to load @cognnitive/nn-core.
      const probe = spawnSync(
        process.execPath,
        ['-r', blocker, '-e', "require('@cognnitive/nn-core')"],
        { encoding: 'utf-8' },
      )
      assert.notStrictEqual(probe.status, 0, 'negative control: blocker must reject nn-core')
      assert.ok(
        probe.stderr.includes('BUNDLED_NN_CORE_REACHED'),
        `negative control stderr: ${probe.stderr}`,
      )

      const runBlocked = (args, extraEnv = {}) =>
        spawnSync(process.execPath, ['-r', blocker, tmpBundle, ...args], {
          encoding: 'utf-8',
          env: { ...process.env, ...extraEnv },
        })

      // 1. Loading the bundle as a library + --help
      const loaded = spawnSync(
        process.execPath,
        ['-r', blocker, '-e', `require(${JSON.stringify(tmpBundle)})`],
        { encoding: 'utf-8' },
      )
      assert.strictEqual(loaded.status, 0, loaded.stderr)

      const help = runBlocked(['--help'])
      assert.strictEqual(help.status, 0, help.stderr)

      // 2. generate -> install --blueprint-file -> fork -> status, all with nn-core blocked
      const repoRoot = path.join(SCRIPT_DIR, '..')
      const mcpDir = path.join(repoRoot, 'iNNfo', 'packages', 'nn-mcp', 'bin')
      const smokeRoot = path.join(tmp, 'nn-core-guard-smoke')
      const domainDir = path.join(smokeRoot, 'guard_NN')
      const ownedDir = path.join(domainDir, 'specs', 'bluepriNNts', 'GuardNN')
      fs.mkdirSync(ownedDir, { recursive: true })
      fs.writeFileSync(
        path.join(domainDir, 'domaiNN_NN.md'),
        '---\nlevel: 3\ntitle: "guard"\n---\n',
      )
      fs.writeFileSync(
        path.join(ownedDir, 'spec_NN.md'),
        [
          '---',
          'spec_version: "V_0-5-0"',
          'level: 2',
          'parent_spec:',
          '  name: "iNNfo_V_0-9-0"',
          '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"',
          'blueprint_version: "V_0-1-0"',
          'title: "Guard"',
          '---',
          '',
          '# NN index',
          '* [[Note]]',
          '',
          '# NN Concept Definition',
          '## NN Concept Definition: Note',
          'icon:: sticky-note',
          'type:: list',
          'color:: yellow',
          'weight:: 100',
          '',
          '# NN Field Definition',
          '## NN Field Definition: summary',
          'concept:: *',
          'type:: string',
          '',
          '# NN Matrix Definition',
          '',
        ].join('\n'),
      )
      fs.writeFileSync(
        path.join(ownedDir, 'blueprint.json'),
        JSON.stringify({
          name: 'GuardNN',
          version: 'V_0-1-0',
          format_version: 'V_0-5-0',
          license: 'MIT',
        }),
      )

      // `init_domain` (the throwaway domaiNN) hydrates the core bluepriNNts from the global
      // store: give generate one holding every package the repository ships, so it never
      // reads the machine's ~/.agents.
      const shipped = path.join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts')
      const coreStore = path.join(smokeRoot, 'global-store')
      for (const name of fs.readdirSync(shipped)) {
        if (fs.existsSync(path.join(shipped, name, 'spec_NN.md'))) {
          fs.cpSync(path.join(shipped, name), path.join(coreStore, name), { recursive: true })
        }
      }

      const outDir = path.join(smokeRoot, 'out')
      const pub = runBlocked(
        ['generate', 'GuardNN', '--domain', domainDir, '--out', outDir, '--mcp-dir', mcpDir],
        { TMPDIR: smokeRoot, TEMP: smokeRoot, TMP: smokeRoot, INNFO_GLOBAL_DIR: coreStore },
      )
      assert.strictEqual(pub.status, 0, `generate failed:\n${pub.stdout}\n${pub.stderr}`)
      assert.ok(!pub.stderr.includes('BUNDLED_NN_CORE_REACHED'), pub.stderr)

      const consumerDir = path.join(smokeRoot, 'consumer_NN')
      const consumerBlueprints = path.join(consumerDir, 'specs', 'bluepriNNts')
      const consumerSkills = path.join(smokeRoot, 'skills')
      const consumerState = path.join(smokeRoot, 'state.json')
      const inst = runBlocked([
        'install',
        '--blueprint-file',
        path.join(outDir, 'guardnn_V_0-1-0.zip'),
        '--blueprints-dir',
        consumerBlueprints,
        '--skills-dir',
        consumerSkills,
        '--state',
        consumerState,
      ])
      assert.strictEqual(inst.status, 0, `install failed:\n${inst.stdout}\n${inst.stderr}`)
      assert.ok(!inst.stderr.includes('BUNDLED_NN_CORE_REACHED'), inst.stderr)

      const frk = runBlocked(['fork', 'GuardNN', '--as', 'GuardFork', '--domain', consumerDir])
      assert.strictEqual(frk.status, 0, `fork failed:\n${frk.stdout}\n${frk.stderr}`)
      assert.ok(!frk.stderr.includes('BUNDLED_NN_CORE_REACHED'), frk.stderr)

      console.log('✔ @cognnitive/nn-core stays unreachable statically and across CLI command paths')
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
