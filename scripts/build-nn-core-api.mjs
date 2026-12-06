#!/usr/bin/env node
/**
 * scripts/build-nn-core-api.mjs
 *
 * Builds the nn-core public-API release artifact, the three files a bluepriNNt that vendors
 * the engine copies instead of unpacking the engine source (#1255, option B):
 *
 *   iNNfo/packages/nn-core/bin/nn-core-api.cjs         one CommonJS file, every dependency inlined
 *   iNNfo/packages/nn-core/bin/nn-core-api.d.ts        its TypeScript declarations, one file
 *   iNNfo/packages/nn-core/bin/nn-core-api.cjs.sha256  `sha256sum`-format digest of the .cjs
 *
 * Entry: `iNNfo/packages/nn-core/src/public.ts`. What it exports is pinned by
 * `scripts/check-nn-core-public-api.mjs`.
 *
 * The files are lane-owned derived artifacts, like `nn-mcp.bundle.js`: `regen` rebuilds them on
 * `main`, a feature branch never commits them, and the `nn-mcp` release key publishes them
 * beside the MCP bundle. The bytes are a function of this tree only: the build reads nn-core's
 * TypeScript sources, never a `dist/` another checkout built.
 *
 * Usage:
 *   node scripts/build-nn-core-api.mjs            rebuild the three files
 *   node scripts/build-nn-core-api.mjs --check    compare them with a fresh build, write nothing
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const defaultRepoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export const API_REL_DIR = path.join('iNNfo', 'packages', 'nn-core', 'bin')
const CORE_REL_DIR = path.join('iNNfo', 'packages', 'nn-core')
const ENTRY_REL = path.join(CORE_REL_DIR, 'src', 'public.ts')

/** The three artifact file names, in the order they are listed and published. */
export const API_FILES = Object.freeze({
  bundle: 'nn-core-api.cjs',
  types: 'nn-core-api.d.ts',
  digest: 'nn-core-api.cjs.sha256',
})

/**
 * esbuild empties `import.meta` in CommonJS output, so nn-core code that locates itself with
 * `import.meta.url` is given its own file URL instead (the same shim `build-core-mirrors.mjs`
 * applies to the skill mirrors).
 */
const IMPORT_META_URL = '__nnImportMetaUrl'
const IMPORT_META_URL_SHIM = `const ${IMPORT_META_URL} = require('node:url').pathToFileURL(__filename).href;`

/** @param {Buffer | string} bytes */
export function digestLine(bytes) {
  const hex = crypto.createHash('sha256').update(bytes).digest('hex')
  return `${hex}  ${API_FILES.bundle}\n`
}

function loadEsbuild(repoRoot) {
  for (const base of [path.join(repoRoot, 'iNNfo'), repoRoot]) {
    try {
      return require(require.resolve('esbuild', { paths: [base] }))
    } catch {
      // try the next base
    }
  }
  throw new Error('esbuild not found. Run `npm ci` so the hoisted esbuild dependency is installed.')
}

function tsupCli() {
  const pkgPath = require.resolve('tsup/package.json')
  const { bin } = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  return path.join(path.dirname(pkgPath), bin.tsup)
}

function banner(version) {
  return (
    '/**\n' +
    ' * nn-core-api.cjs: the public nn-core surface for bluepriNNts that vendor the engine.\n' +
    ` * Version: ${version}\n` +
    ' * GENERATED FILE, DO NOT EDIT. Source: iNNfo/packages/nn-core/src/public.ts\n' +
    ' * Regenerate: node scripts/build-nn-core-api.mjs\n' +
    ' *\n' +
    ' * Includes third-party code:\n' +
    ' *   - yaml (ISC - Copyright (c) Eemeli Aro <eemeli@gmail.com>)\n' +
    ' */\n' +
    `${IMPORT_META_URL_SHIM}`
  )
}

/**
 * The bundle text. Paths esbuild prints into its module comments are normalised so a checkout
 * on another drive, or a worktree whose `node_modules` is a junction, produces the same bytes.
 */
function renderBundle(repoRoot, version) {
  const esbuild = loadEsbuild(repoRoot)
  const result = esbuild.buildSync({
    entryPoints: [path.join(repoRoot, ENTRY_REL)],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node20',
    absWorkingDir: repoRoot,
    write: false,
    legalComments: 'none',
    define: { 'import.meta.url': IMPORT_META_URL },
    banner: { js: banner(version) },
  })
  return result.outputFiles[0].text
    .replace(/\r\n/g, '\n')
    .replace(/(?:\.\.\/)+(?:[\w.-]+\/)?node_modules\//g, 'node_modules/')
    .replace(/(?:\.\.\/)+(?:[\w.-]+\/)?iNNfo\//g, 'iNNfo/')
    .replace(/(?<![A-Za-z0-9:])[A-Za-z]:[\\/][^"'\n]*?[\\/]node_modules[\\/]/g, 'node_modules/')
    .replace(/(?<![A-Za-z0-9:])[A-Za-z]:[\\/][^"'\n]*?[\\/]iNNfo[\\/]/g, 'iNNfo/')
}

/** The declarations, rolled up into one file by tsup's dts bundler. @returns {string | null} */
function renderTypes(repoRoot, version, quiet) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-core-api-dts-'))
  try {
    const res = spawnSync(
      process.execPath,
      [
        tsupCli(),
        'src/public.ts',
        '--no-config',
        '--format',
        'cjs',
        '--dts-only',
        '--tsconfig',
        'tsconfig.json',
        '--out-dir',
        work,
      ],
      {
        cwd: path.join(repoRoot, CORE_REL_DIR),
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    if (res.status !== 0) {
      process.stderr.write(`${res.stdout ?? ''}${res.stderr ?? ''}`)
      return null
    }
    if (!quiet) process.stdout.write(res.stdout ?? '')
    const text = fs.readFileSync(path.join(work, 'public.d.cts'), 'utf8').replace(/\r\n/g, '\n')
    return (
      `/**\n * nn-core-api.d.ts: declarations for nn-core-api.cjs (nn-core ${version}).\n` +
      ' * GENERATED FILE, DO NOT EDIT. Regenerate: node scripts/build-nn-core-api.mjs\n */\n' +
      text
    )
  } finally {
    fs.rmSync(work, { recursive: true, force: true })
  }
}

/**
 * Builds the three files into `outDir`.
 *
 * @param {string} repoRoot
 * @param {string} outDir
 * @param {{ quiet?: boolean }} [options]
 * @returns {number} exit status
 */
export function buildNnCoreApi(repoRoot, outDir, options = {}) {
  const version = JSON.parse(
    fs.readFileSync(path.join(repoRoot, CORE_REL_DIR, 'package.json'), 'utf8'),
  ).version
  let bundle
  try {
    bundle = renderBundle(repoRoot, version)
  } catch (err) {
    process.stderr.write(`build-nn-core-api: bundling failed: ${err.message}\n`)
    return 1
  }
  const types = renderTypes(repoRoot, version, options.quiet)
  if (types === null) return 1

  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, API_FILES.bundle), bundle)
  fs.writeFileSync(path.join(outDir, API_FILES.types), types)
  fs.writeFileSync(path.join(outDir, API_FILES.digest), digestLine(Buffer.from(bundle)))
  return 0
}

/**
 * Compares the committed files with a fresh build without touching the tree.
 *
 * @param {{ repoRoot?: string, freshDir?: string }} [options] `freshDir` is a build the caller
 *   already made (the tests share one); without it the check builds into a throwaway directory.
 * @returns {{ ok: boolean, error?: string }}
 */
export function checkNnCoreApi(options = {}) {
  const repoRoot = options.repoRoot || defaultRepoRoot
  const dir = path.join(repoRoot, API_REL_DIR)

  for (const name of Object.values(API_FILES)) {
    if (!fs.existsSync(path.join(dir, name))) {
      return { ok: false, error: `${name} is missing from ${API_REL_DIR}` }
    }
  }

  const bundle = fs.readFileSync(path.join(dir, API_FILES.bundle))
  const recorded = fs.readFileSync(path.join(dir, API_FILES.digest), 'utf8')
  if (recorded !== digestLine(bundle)) {
    return {
      ok: false,
      error: `${API_FILES.digest} does not match the sha256 of ${API_FILES.bundle} it sits beside`,
    }
  }

  const ownFresh = options.freshDir === undefined
  const fresh = options.freshDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'nn-core-api-check-'))
  try {
    if (ownFresh && buildNnCoreApi(repoRoot, fresh, { quiet: true }) !== 0) {
      return { ok: false, error: 'the artifact did not build, so it cannot be compared' }
    }
    for (const name of Object.values(API_FILES)) {
      const committed = fs.readFileSync(path.join(dir, name))
      if (!committed.equals(fs.readFileSync(path.join(fresh, name)))) {
        return {
          ok: false,
          error:
            `${name} does not match a fresh build of nn-core/src/public.ts. ` +
            'Rebuild it with `node scripts/build-nn-core-api.mjs` (or `npm run regen`) before releasing.',
        }
      }
    }
    return { ok: true }
  } finally {
    if (ownFresh) fs.rmSync(fresh, { recursive: true, force: true })
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repoRoot = process.env.INNFO_REPO_ROOT
    ? path.resolve(process.env.INNFO_REPO_ROOT)
    : defaultRepoRoot

  if (process.argv.includes('--check')) {
    const res = checkNnCoreApi({ repoRoot })
    if (!res.ok) {
      console.error(`nn-core API bundle freshness: ${res.error}`)
      process.exit(1)
    }
    console.log('nn-core API bundle freshness: OK, matches a fresh build byte for byte.')
    process.exit(0)
  }

  if (buildNnCoreApi(repoRoot, path.join(repoRoot, API_REL_DIR)) !== 0) {
    console.error('build-nn-core-api: the nn-core API bundle build failed.')
    process.exit(1)
  }
  console.log(`Rebuilt nn-core API bundle -> ${API_REL_DIR}`)
}
