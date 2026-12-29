#!/usr/bin/env node

/**
 * scripts/build/build-skills-manager-bundle.mjs
 *
 * Bundles scripts/skills-manager.js (and scripts/lib/*, plus the projection
 * helper it requires from nn-preflight) into one committed, zero-dependency
 * CommonJS file shipped inside the `nn-skills-lifecycle` skill, so the skill
 * can run on a fresh install with no repo checkout.
 *
 *   source: scripts/skills-manager.js
 *   output: skills/nn-skills-lifecycle/scripts/skills-manager.js
 *
 * Usage:
 *   node scripts/build/build-skills-manager-bundle.mjs [--check] [--out <file>]
 *
 *   --check   render the bundle and compare to the committed file; exit 1 on drift.
 *   --out     write (or, with --check, compare) at <file> instead of the committed path,
 *             so a test can hand the guard stale bytes without touching the artifact.
 */

import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { artifactStaleLine } from '../lib/artifact-staleness.js'

const require = createRequire(import.meta.url)

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..')

const ENTRY = path.join(REPO_ROOT, 'scripts', 'skills-manager.js')
const OUT = path.join(REPO_ROOT, 'skills', 'nn-skills-lifecycle', 'scripts', 'skills-manager.js')

const BANNER =
  '/**\n' +
  ' * GENERATED FILE — DO NOT EDIT.\n' +
  ' * Source: scripts/skills-manager.js (+ scripts/lib/*)\n' +
  ' * Regenerate: node scripts/build/build-skills-manager-bundle.mjs\n' +
  ' * Drift-guarded by scripts/verify.js (build-skills-manager-bundle --check).\n' +
  ' *\n' +
  ' * Includes third-party code:\n' +
  ' *   - yaml (ISC - Copyright (c) Eemeli Aro <eemeli@gmail.com>)\n' +
  ' */\n// @ts-nocheck'

/** Resolve esbuild from the hoisted iNNfo workspace (root has no node_modules). */
function loadEsbuild() {
  for (const base of [
    path.join(REPO_ROOT, 'iNNfo'),
    REPO_ROOT,
    path.join(process.cwd(), 'iNNfo'),
    process.cwd(),
  ]) {
    try {
      return require(require.resolve('esbuild', { paths: [base] }))
    } catch {
      // try the next base
    }
  }
  throw new Error(
    'esbuild not found. Run `npm ci` in iNNfo/ so the hoisted esbuild/tsup dependency is available.',
  )
}

async function render() {
  // The bundle ships without a repo checkout: inline the engine version and the
  // published iNNfo format versions it was built against (scripts/lib/engine-facts.js).
  const { readEngineFacts } = require('../lib/engine-facts.js')
  const result = await loadEsbuild().build({
    entryPoints: [ENTRY],
    absWorkingDir: REPO_ROOT,
    nodePaths: [
      path.join(REPO_ROOT, 'iNNfo', 'node_modules'),
      path.join(process.cwd(), 'iNNfo', 'node_modules'),
      path.join(REPO_ROOT, 'node_modules'),
      path.join(process.cwd(), 'node_modules'),
    ],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node20',
    write: false,
    legalComments: 'none',
    // The skills manager never loads the engine; it stays out of the bundle (measured 0.5 → 2 MB
    // when inlined), so nothing in the graph may start requiring it without this test noticing.
    external: ['@cognnitive/nn-core'],
    banner: { js: BANNER },
    define: { __NN_ENGINE_FACTS__: JSON.stringify(readEngineFacts(REPO_ROOT)) },
  })
  return result.outputFiles[0].text.replace(/\r\n/g, '\n')
}

async function main() {
  const check = process.argv.includes('--check')
  const outIdx = process.argv.indexOf('--out')
  const customOut =
    outIdx !== -1 && process.argv[outIdx + 1] ? path.resolve(process.argv[outIdx + 1]) : null
  const outPath = customOut || OUT
  const rel = path.relative(REPO_ROOT, outPath).split(path.sep).join('/')
  const rendered = await render()

  if (check) {
    const committed = fs.existsSync(outPath)
      ? fs.readFileSync(outPath, 'utf-8').replace(/\r\n/g, '\n')
      : null
    if (rendered !== committed) {
      console.error(`build-skills-manager-bundle: DRIFT — ${rel} is stale. Re-run without --check.`)
      console.error(artifactStaleLine(rel))
      process.exit(1)
    }
    console.log(`build-skills-manager-bundle: OK — ${rel} is up to date.`)
    return
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, rendered, 'utf-8')
  console.log(`build-skills-manager-bundle: wrote ${rel}.`)
}

main().catch((err) => {
  console.error(err && err.message ? err.message : err)
  process.exit(2)
})
