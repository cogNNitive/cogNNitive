#!/usr/bin/env node
/**
 * scripts/check/check-artifact-exhaustiveness.mjs
 *
 * The gate that forces every generator output into a lane.
 *
 * On 2026-11-29 `main` went red five times on one property of the CI contract, and the
 * file at the centre of it (`iNNfo/packages/nn-core/src/schema/canonical-registry.ts`)
 * had been produced by `scripts/generate/generate-canonical-registry.mjs` for months without being
 * classified as anything. It is not a `SHARED_ARTIFACTS` shape, so the tolerant regen gate
 * treated it as foreign; it is not one of the three test-gated artifacts, so no test read
 * its committed bytes. Nothing was wrong with either list — both are closed, and nobody is
 * made to extend a closed list when they add a generator.
 *
 * This guard closes that hole from the other side: it walks every generator in the
 * repository and fails when one of them writes a path that belongs to no category. Four
 * checks, each naming the script and the declaration that fixes it:
 *
 *   E1 a generator on disk is not declared in scripts/lib/artifact-lanes.js;
 *   E2 a declared generator's script does not exist (the declaration rotted);
 *   E3 a declared output is classified neither lane-owned nor must-commit;
 *   E4 a must-commit entry matches no tracked file (the entry rotted);
 *   E5 a declared generator writes a path its own `outputs` does not list.
 *
 * It is deliberately static and offline: ~30 files read, no builds, no generators run, so
 * it belongs in the fast tier. What it cannot see is a declared generator that grew a new
 * output at runtime — the empirical half of that is the regen gate itself, which fails on
 * any path the pass moves that is neither lane-owned nor something the branch commits.
 *
 * Usage: node scripts/check/check-artifact-exhaustiveness.mjs [--json]
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  GENERATORS,
  MUST_COMMIT_ARTIFACTS,
  artifactLanes,
  globToRegExp,
  generatorsFor,
} = require('../lib/artifact-lanes.js')

const here = path.dirname(fileURLToPath(import.meta.url))

/** Directories that hold generators, and the ones that hold none of ours. */
const SEARCH_ROOTS = ['scripts', 'skills', 'iNNfo/specs']
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  // `build` is not skipped: scripts/build/ holds generators.
  '.git',
  'temp',
  '.verify-logs',
  'coverage',
])
/** A generator is named for what it does; a test suite and a generated file are not generators. */
const GENERATOR_NAME = /^(build|generate|export|sync)-.*\.(mjs|js|ts)$/
const GENERATOR_EXTRAS = new Set(['scripts/blueprint-catalog.mjs'])

/**
 * Every script under the search roots whose name says "generator".
 *
 * @param {string} repoRoot
 * @returns {string[]} repository-relative POSIX paths, sorted.
 */
export function discoverGeneratorScripts(repoRoot) {
  const found = []
  const walk = (relativeDir) => {
    const absolute = path.join(repoRoot, relativeDir)
    if (!fs.existsSync(absolute)) return
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue
        walk(path.posix.join(relativeDir.split(path.sep).join('/'), entry.name))
        continue
      }
      if (!entry.isFile()) continue
      if (/\.test\.[cm]?js$/.test(entry.name) || /\.generated\./.test(entry.name)) continue
      const relative = path.posix.join(relativeDir.split(path.sep).join('/'), entry.name)
      if (GENERATOR_NAME.test(entry.name) || GENERATOR_EXTRAS.has(relative)) found.push(relative)
    }
  }
  for (const root of SEARCH_ROOTS) walk(root)
  return found.sort()
}

/**
 * The tracked paths, or null when this is not a git work tree.
 *
 * @param {string} repoRoot
 * @returns {string[] | null}
 */
export function listTrackedFiles(repoRoot) {
  try {
    return execFileSync('git', ['ls-files', '-z'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split('\0')
      .filter(Boolean)
  } catch {
    return null
  }
}

/**
 * The paths a generator script writes, read statically out of its own source.
 *
 * E5's whole reason for existing: `outputs` is a hand-maintained list beside a script that
 * decides at runtime what it writes, so the list can silently fall behind. On 2026-11-30 it
 * already had: `scripts/build/build-preflight-primitives.mjs` wrote six bundles and `outputs`
 * named three, and because `SHARED_ARTIFACTS` has a catch-all `.generated.*` shape, E3
 * passed all six anyway. A stale `blueprint-channels.generated.cjs` mirror was then only
 * found by a red `main` (#1141).
 *
 * The reading is deliberately narrow and literal: it collects the string literals inside
 * every `out: path.join(...)` call, which is the shape every generator in this repository
 * uses for a destination. A script with no such call, or any literal it cannot resolve to a
 * repository-relative path, returns null and E5 stays silent rather than guessing.
 *
 * @param {string} repoRoot
 * @param {string} script repository-relative path.
 * @returns {string[] | null} repository-relative POSIX paths, or null when unreadable.
 */
export function writtenPathsOf(repoRoot, script) {
  let source
  try {
    source = fs.readFileSync(path.join(repoRoot, script), 'utf-8')
  } catch {
    return null
  }
  const found = new Set()
  const call = /\bout:\s*path\.join\(([\s\S]*?)\),\s*\n/g
  let match
  while ((match = call.exec(source)) !== null) {
    const literals = [...match[1].matchAll(/'([^']*)'/g)].map((literal) => literal[1])
    if (literals.length === 0) continue
    // `path.join(REPO_ROOT, 'skills', 'nn-preflight', ..., 'x.generated.cjs')`: REPO_ROOT is
    // an identifier, not a literal, so the literals alone are the repository-relative tail.
    const relative = literals
      .map((literal) => literal.replace(/\\/g, '/'))
      .filter((literal) => literal.length > 0)
      .join('/')
    if (relative.startsWith('/') || /^[A-Za-z]:/.test(relative)) continue
    found.add(relative)
  }
  return found.size === 0 ? null : [...found].sort()
}
/**
 * Turns a declared output glob into something a human can act on: a real tracked path
 * when one exists, the glob itself otherwise.
 *
 * @param {string} glob
 * @param {string[] | null} tracked
 * @returns {string}
 */
function concretePath(glob, tracked) {
  if (tracked === null) return glob
  const test = globToRegExp(glob)
  const hit = tracked.find((file) => test.test(file))
  return hit === undefined ? glob : `${hit} (declared as ${glob})`
}

/**
 * The guard.
 *
 * @param {{
 *   repoRoot: string,
 *   generators?: Array<{ id: string, script: string, outputs?: string[], driver?: boolean, note?: string }>,
 *   discovered?: string[],
 *   classify?: (path: string) => string[],
 *   tracked?: string[] | null,
 *   mustCommit?: Array<{ glob: string, reason: string }>,
 *   scriptExists?: (script: string) => boolean,
 *   writtenPaths?: (script: string) => string[] | null,
 * }} options - every input is injectable so the tests can build a synthetic generator
 *   without touching a real one.
 * @returns {{ ok: boolean, errors: string[], checked: { generators: number, outputs: number, mustCommit: number } }}
 */
export function checkArtifactExhaustiveness(options) {
  const {
    repoRoot,
    generators = GENERATORS,
    discovered = discoverGeneratorScripts(repoRoot),
    classify = artifactLanes,
    tracked = listTrackedFiles(repoRoot),
    mustCommit = MUST_COMMIT_ARTIFACTS,
    scriptExists = (script) => fs.existsSync(path.join(repoRoot, script)),
    writtenPaths = (script) => writtenPathsOf(repoRoot, script),
  } = options

  const errors = []
  const declaredScripts = new Set(generators.map((generator) => generator.script))

  for (const script of discovered) {
    if (declaredScripts.has(script)) continue
    errors.push(
      `${script} is a generator (its name matches build|generate|export|sync-*) but no entry in ` +
        'scripts/lib/artifact-lanes.js declares it: add one and classify every path it writes',
    )
  }

  let outputCount = 0
  for (const generator of generators) {
    if (!scriptExists(generator.script)) {
      errors.push(
        `generator '${generator.id}' is declared with script ${generator.script}, which does not exist: ` +
          'the declaration rotted, remove it or point it at the current script',
      )
      continue
    }
    const outputs = generator.outputs || []
    if (outputs.length === 0 && generator.driver !== true) {
      errors.push(
        `generator '${generator.id}' (${generator.script}) declares no output, so nothing about it is ` +
          'classified: list what it writes, or mark it driver:true when it only invokes other generators',
      )
      continue
    }
    for (const glob of outputs) {
      outputCount += 1
      const lanes = classify(glob)
      if (lanes.length > 0) continue
      errors.push(
        `generator '${generator.id}' (${generator.script}) writes ${concretePath(glob, tracked)}, ` +
          `which is classified neither lane-owned (scripts/lib/shared-artifacts.js) nor must-commit ` +
          `(scripts/lib/artifact-lanes.js)`,
      )
    }
  }

  for (const entry of mustCommit) {
    if (tracked === null) break
    const test = globToRegExp(entry.glob)
    if (tracked.some((file) => test.test(file))) continue
    errors.push(
      `must-commit entry '${entry.glob}' matches no tracked file: the entry is stale, remove it or fix the glob`,
    )
  }

  for (const generator of generators) {
    if (!scriptExists(generator.script)) continue
    const written = writtenPaths(generator.script)
    if (written === null) continue
    const declared = generator.outputs || []
    const declaredTests = declared.map((glob) => globToRegExp(glob))
    for (const actual of written) {
      if (declaredTests.some((test) => test.test(actual))) continue
      errors.push(
        `generator '${generator.id}' (${generator.script}) writes ${actual}, which its entry in ` +
          'scripts/lib/artifact-lanes.js does not list: a path nobody declared is a path nobody ' +
          'classifies (that is how #1141 shipped a stale vendored mirror). Add it to `outputs`',
      )
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    checked: { generators: generators.length, outputs: outputCount, mustCommit: mustCommit.length },
  }
}

/**
 * Reports every declared generator that produces a given path. Used by callers that see a
 * path and need the name of the script behind it.
 *
 * @param {string} repoRelativePath
 * @returns {Array<{ id: string, glob: string }>}
 */
export function generatorsWriting(repoRelativePath) {
  return generatorsFor(repoRelativePath)
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  const repoRoot = path.resolve(here, '..', '..')
  const result = checkArtifactExhaustiveness({ repoRoot })
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(result, null, 2))
  } else if (result.ok) {
    console.log(
      `artifact lanes: ${result.checked.generators} generator(s), ${result.checked.outputs} declared output(s) ` +
        `and ${result.checked.mustCommit} must-commit entr${result.checked.mustCommit === 1 ? 'y' : 'ies'} are classified.`,
    )
  } else {
    console.error(`artifact lanes: ${result.errors.length} unclassified generator output(s):`)
    for (const error of result.errors) console.error(`  - ${error}`)
    console.error('fix: scripts/lib/artifact-lanes.js')
  }
  process.exit(result.ok ? 0 : 1)
}
