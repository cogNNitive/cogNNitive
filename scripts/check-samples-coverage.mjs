#!/usr/bin/env node

/**
 * scripts/check-samples-coverage.mjs
 *
 * The other half of the sample guard. `sync-samples.mjs --check` answers
 * "are the published samples byte-identical to the SSOT", and
 * `check-samples-version.mjs` answers "does each one track its blueprint's
 * current version". Neither answers the question a package consumer actually
 * cares about: does this sample satisfy the schema it ships with?
 *
 * A sample can be in perfect sync and still miss a concept, a `select` option
 * or a declared conditional field. Before this guard the only place that ran
 * the coverage rule was packaging, on a throwaway domaiNN, after the archive
 * bytes were built; a stale or partial published sample shipped silently.
 *
 * The rule is the engine's own (`checkSampleCoverage` in `blueprint-package.js`,
 * delegating to `@cognnitive/nn-core`), read from the shipped spec, so the
 * published tree and the packaged archive cannot disagree about what covers
 * what.
 *
 * Usage:
 *   node scripts/check-samples-coverage.mjs          # check (default); exit 1 on failure
 *   node scripts/check-samples-coverage.mjs --json   # machine-readable failures
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { checkSampleCoverage, describeCoverageProblem } = require('./lib/blueprint-package.js')

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..')
const DEFAULT_BLUEPRINTS_ROOT = path.join(REPO_ROOT, 'iNNfo', 'specs', 'bluepriNNts')

/** Every `samples/*.md` a blueprint publishes, as `{ path, text }`. */
function sampleDocsOf(blueprintDir) {
  const samplesDir = path.join(blueprintDir, 'samples')
  if (!fs.existsSync(samplesDir)) return []
  return fs
    .readdirSync(samplesDir)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => ({
      path: `samples/${name}`,
      text: fs.readFileSync(path.join(samplesDir, name), 'utf-8'),
    }))
}

/**
 * Coverage of every published sample set against its own blueprint spec.
 *
 * A blueprint with no `samples/` is not judged: shipping no sample is a
 * packaging decision, not a coverage failure to report here. A directory with
 * samples but no `spec_NN.md` is reported, because there is then nothing
 * declaring what the sample covers.
 *
 * @param {{ blueprintsRoot?: string }} [options]
 * @returns {{ ok: boolean, failures: Array<{ blueprint: string, detail: string }> }}
 */
export function checkPublishedSampleCoverage({ blueprintsRoot = DEFAULT_BLUEPRINTS_ROOT } = {}) {
  const failures = []
  if (!fs.existsSync(blueprintsRoot)) return { ok: true, failures }

  const blueprints = fs
    .readdirSync(blueprintsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  for (const blueprint of blueprints) {
    const dir = path.join(blueprintsRoot, blueprint)
    const samples = sampleDocsOf(dir)
    if (samples.length === 0) continue

    const specPath = path.join(dir, 'spec_NN.md')
    if (!fs.existsSync(specPath)) {
      failures.push({ blueprint, detail: 'samples/ without a spec_NN.md to judge them against' })
      continue
    }

    const specText = fs.readFileSync(specPath, 'utf-8')
    // The engine's return is a discriminated union resolved at runtime through `require`, so a
    // clean answer carries no `problems` key at all. Read it as a plain record here instead of
    // asking the type checker to see through a module it cannot load statically.
    /** @type {{ ok: boolean, problems?: Array<import('@cognnitive/nn-core').CoverageProblem> }} */
    const coverage = checkSampleCoverage(specText, samples)
    for (const problem of coverage.problems ?? []) {
      failures.push({ blueprint, detail: describeCoverageProblem(problem) })
    }
  }

  return { ok: failures.length === 0, failures }
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

if (invokedDirectly) {
  const asJson = process.argv.includes('--json')
  const res = checkPublishedSampleCoverage()

  if (asJson) {
    console.log(JSON.stringify({ ok: res.ok, failures: res.failures }, null, 2))
  } else if (!res.ok) {
    console.error('Samples do not cover the schema they ship with:')
    for (const failure of res.failures) {
      console.error(`  - ${failure.blueprint}: ${failure.detail}`)
    }
    console.error(
      '\nFix the sample in test/_samples_nn/kNNowledge/ and run `npm run sync:samples`,' +
        ' never the published copy by hand.',
    )
  } else {
    console.log('All published samples cover their blueprint specs.')
  }

  if (!res.ok) process.exit(1)
}
