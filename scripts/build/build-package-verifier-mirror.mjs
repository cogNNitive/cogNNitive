#!/usr/bin/env node
/**
 * Builds the narrow CJS mirror of the package manifest verifier.
 *
 * Pulling @cognnitive/nn-core into the skills-manager bundle inlines the whole engine
 * (~1.3 MB) and trips the known "import.meta in CJS" trap the mirrors exist to avoid. This
 * bundles one module and its single dependency, so the installer verifies bytes with the same
 * code the builder and the engine use, at a fraction of the size.
 *
 *   source: iNNfo/packages/nn-core/src/validator/packageManifest.ts
 *   output: scripts/lib/package-verifier.generated.cjs
 *
 * Usage: node scripts/build/build-package-verifier-mirror.mjs [--check]
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..')
const ENTRY = path.join(
  REPO_ROOT,
  'iNNfo',
  'packages',
  'nn-core',
  'src',
  'validator',
  'packageManifest.ts',
)
const OUT = path.join(REPO_ROOT, 'scripts', 'lib', 'package-verifier.generated.cjs')

function loadEsbuild() {
  for (const base of [
    path.join(REPO_ROOT, 'iNNfo', 'node_modules'),
    path.join(REPO_ROOT, 'node_modules'),
  ]) {
    try {
      return require(require.resolve('esbuild', { paths: [base] }))
    } catch {}
  }
  throw new Error('esbuild not found. Run `npm ci` first.')
}

const result = await loadEsbuild().build({
  entryPoints: [ENTRY],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  logLevel: 'silent',
  write: false,
})

const body = result.outputFiles[0].text
const banner =
  '// @ts-nocheck - generated from nn-core sources; the types live in the engine, not here.\n' +
  '/**\n' +
  ' * GENERATED FILE - DO NOT EDIT.\n' +
  ' * Source: iNNfo/packages/nn-core/src/validator/packageManifest.ts\n' +
  ' * Regenerate: node scripts/build/build-package-verifier-mirror.mjs\n' +
  ' */\n'
const rendered = banner + body

if (process.argv.includes('--check')) {
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : ''
  if (current !== rendered) {
    console.error(
      'package-verifier.generated.cjs is stale; run node scripts/build/build-package-verifier-mirror.mjs',
    )
    process.exit(1)
  }
  console.log('package verifier mirror is fresh')
} else {
  fs.writeFileSync(OUT, rendered)
  console.log(`wrote ${path.relative(REPO_ROOT, OUT)} (${rendered.length} bytes)`)
}
