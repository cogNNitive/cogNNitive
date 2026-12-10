#!/usr/bin/env node
'use strict'

/**
 * `npm run regen`: rewrites every committed derived artifact in one command, so a
 * stale-mirror push failure (or CI drift) is fixed by a single step instead of
 * hunting for the right generator.
 *
 * Order: build nn-core and the nn-mcp dist (generators read them), then run each
 * freshness-guard generator (scripts/lib/freshness-guards.js), the docs facts, and
 * the staged copies (catalog, manifest-next, the testlab console fixture). The docs
 * master document runs last, because it concatenates the pages the docs generators
 * just rewrote. The generators are repeated until the `--check` guards pass (max 3
 * passes), because some generated files feed others.
 *
 * `npm run check:regen` (`--check`): runs that same pass and then fails when a path the
 * pass owns does not hold the bytes committed at HEAD, which means the committed artifacts
 * no longer reproduce from their sources. The comparison is against HEAD, never against
 * "clean before the pass ran": a generated artifact that is already dirty in the worktree
 * is judged too, so the verdict is the same here as on CI's clean checkout. That is the
 * single gate the twelve per-artifact freshness steps in `scripts/verify.js` were replaced by.
 *
 * `--must-commit`: runs that pass transactionally and retains only stale MUST_COMMIT outputs,
 * restoring all other generated outputs to their pre-command bytes before printing the paths.
 *
 * Two entries the byte comparison cannot make alone, by construction rather than by omission:
 *  - `iNNfo/specs/bluepriNNts/catalog.json` stamps `release_tag` from the `blueprints-v*` git
 *    tags, so the pass leaves it alone in every mode and the gate never judges it (its own
 *    `--check` normalises the tag away; `verify.js` keeps that step).
 *  - `docs/innfo/blueprints/catalog.json` is the copy `syncCopies` makes of that catalog. The
 *    pass writes it, so the gate does judge it — but `release_tag` is release state, not
 *    content, so it is compared with that field normalised away (`withoutReleaseTag`, shared
 *    with `blueprint-catalog.mjs`, so the two guards cannot disagree). Only a real content
 *    change moves that mirror's verdict.
 *  - `test/fixtures/testlab/domaiNN_console.html` carries the export wall clock in
 *    `meta.generated`, so the gate compares it with the stamped fields masked
 *    (`withoutStamps`, shared with scripts/lib/console-fixture-freshness.js) and the pass
 *    leaves the committed bytes in place when only those fields moved.
 */

const { spawnSync } = require('child_process')
const fs = require('fs')
const path = require('path')
const { FRESHNESS_GUARDS } = require('./lib/freshness-guards.js')
const { checkRegen, parseRegenMode, passOutputGlobs } = require('./lib/regen-gate.js')
const {
  findStaleMustCommitPaths,
  formatWriteModeSummary,
  listRegenerationOutputs,
  regenerateMustCommit,
} = require('./lib/stale-must-commit.js')
const {
  withoutStamps,
  FIXTURE_DOMAIN,
  CONSOLE_FILE,
} = require('./lib/console-fixture-freshness.js')
const { withoutReleaseTag } = require('./lib/release-state.js')

const repoRoot = path.join(__dirname, '..')

// The primary checkout is read-only: regen rewrites every committed derived artifact in
// every mode, `--check` included, because the check half runs the same generators to
// compare their output. The guard is harness-independent, so the rule holds under
// OpenCode as well; GitHub Actions steps aside inside it.
const guardRun = spawnSync(
  process.execPath,
  [path.join(__dirname, 'guard-primary-checkout.mjs'), 'regen'],
  { stdio: 'inherit' },
)
if (guardRun.status !== 0) process.exit(1)

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const mode = parseRegenMode(process.argv.slice(2))
const isCheck = mode === 'check'
const isMustCommit = process.argv.includes('--must-commit')
if (isCheck && isMustCommit) {
  console.error('regen: --check and --must-commit cannot be combined.')
  process.exit(1)
}

/**
 * Guard ids no regeneration pass may run.
 *
 * `blueprint-catalog` stamps `release_tag` from the `blueprints-v*` tags and re-resolves it
 * against HEAD's trees, so rewriting it produces a bookkeeping commit after every release: the
 * commit that lands a blueprint change moves the entry's tree away from the tag, the next pass
 * writes `null`, and the write-back lane commits a file nobody asked to change.
 *
 * It stays in `FRESHNESS_GUARDS` for the read-only checks (`pre-push`, `verify` — which compares
 * it with `release_tag` normalised away), and a blueprint addition regenerates it in the PR that
 * adds it: `verify` fails until it does.
 */
const WRITE_SKIPS = new Set(['blueprint-catalog'])

/** Runs a command; `quiet` captures its output instead of inheriting it. */
function exec(cmd, args, quiet = false) {
  const res = spawnSync(cmd, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: quiet ? 'pipe' : 'inherit',
    shell: process.platform === 'win32' && cmd === npm,
  })
  return {
    status: res.status ?? 1,
    output: (res.stdout || '') + (res.stderr || '') + (res.error ? String(res.error) : ''),
  }
}

/** @returns {number} exit status */
function run(cmd, args) {
  return exec(cmd, args).status
}

function fail(what) {
  console.error(`regen: ${what} failed.`)
  process.exit(1)
}

/**
 * Exports the testlab console fixture, then puts the committed bytes back when the
 * only difference is a wall-clock stamp, so the pass is idempotent and the gate can
 * judge the fixture's content.
 * @returns {{ status: number, output: string }}
 */
function syncConsoleFixture() {
  const fixture = path.join(repoRoot, FIXTURE_DOMAIN.split('/').join(path.sep), CONSOLE_FILE)
  const before = fs.existsSync(fixture) ? fs.readFileSync(fixture, 'utf8') : null
  const res = exec(
    process.execPath,
    ['scripts/export-console.mjs', FIXTURE_DOMAIN, '--domain', '--no-open'],
    true,
  )
  if (res.status !== 0)
    return { status: 1, output: `regen: console fixture export failed.\n${res.output}` }
  if (before === null) return { status: 0, output: '' }
  const after = fs.readFileSync(fixture, 'utf8')
  // `meta.generated`, `citationsResolvedAt` and each swept file's `mtime` move on every
  // export and carry no content: the fixture's own freshness check masks them for the
  // same reason, and restamping here would dirty a 1.3 MB file on every run.
  if (withoutStamps(before) === withoutStamps(after)) fs.writeFileSync(fixture, before)
  return { status: 0, output: '' }
}

/** Staged copies of generated or authored sources that live in a second location. */
function syncCopies() {
  const catalogSrc = path.join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'catalog.json')
  const catalogDst = path.join(repoRoot, 'docs', 'innfo', 'blueprints', 'catalog.json')
  if (fs.existsSync(catalogSrc)) {
    fs.mkdirSync(path.dirname(catalogDst), { recursive: true })
    fs.copyFileSync(catalogSrc, catalogDst)
  }
  const manifestNextSrc = path.join(repoRoot, 'docs', 'use', 'manifest-next.md')
  const manifestNextDst = path.join(repoRoot, 'docs', 'update', 'manifest-next.md')
  if (fs.existsSync(manifestNextSrc)) {
    fs.mkdirSync(path.dirname(manifestNextDst), { recursive: true })
    fs.copyFileSync(manifestNextSrc, manifestNextDst)
  }
}

// A missing generator would silently drop the artifact it rebuilds: refuse before any build.
const missingScripts = FRESHNESS_GUARDS.map((g) => path.join(repoRoot, g.script)).filter(
  (p) => !fs.existsSync(p),
)
if (missingScripts.length > 0) {
  console.error(`regen: missing freshness-guard script(s):\n  ${missingScripts.join('\n  ')}`)
  process.exit(1)
}

const guards = FRESHNESS_GUARDS.filter((g) => !WRITE_SKIPS.has(g.id))

/**
 * The preview manifest renders the channel's refs against the clone it runs in: its `ref` is
 * `main` and its `commit` is whatever `main` resolves to here. `syncCopies` copies it to
 * `docs/update/`, so regenerating it is what keeps that copy off a dead SHA.
 *
 * `--check` is deliberately NOT part of this pass. The render embeds the tip of `main`, so a
 * committed `manifest-next.md` reproduces only on the exact commit it was generated from; a
 * gate that compared it to HEAD would red every later commit, and `chore/regen` would rewrite
 * it on every write-back. The pass owns the file's freshness, not its byte stability.
 */
const PREVIEW_MANIFEST = 'scripts/manifest/generate-manifest.js'

const generate = [
  ...guards.map((g) => [g.script]),
  [PREVIEW_MANIFEST, '--channel', 'preview'],
  ['scripts/generate-docs-facts.mjs'],
  ['scripts/generate-vocabulary-doc.mjs'],
  // Last: it concatenates the pages those generators just rewrote.
  ['scripts/generate-docs-master.mjs'],
]
const check = [
  ...guards.map((g) => [g.script, ...g.args]),
  ['scripts/generate-docs-facts.mjs', '--check'],
  ['scripts/generate-vocabulary-doc.mjs', '--check'],
  ['scripts/generate-docs-master.mjs', '--check'],
]

/**
 * The generators this pass runs, by their `scripts/lib/artifact-lanes.js` id, so `--check`
 * can ask "what may the pass write" instead of "what is dirty in the tree".
 *
 * `blueprint-catalog` is deliberately absent: its guard is in `WRITE_SKIPS`, and its
 * `release_tag` encodes git tag state, so the pass never writes it and the gate never judges
 * it (its own `--check` normalises that field away and `verify.js` keeps that step).
 */
const PASS_GENERATOR_IDS = [
  ...guards.map((g) => g.id),
  'manifest',
  'docs-facts',
  'vocabulary-doc',
  'docs-master',
  // The domain console export `syncConsoleFixture` runs.
  'console-fixture',
]

/**
 * Destinations `syncCopies` writes and no generator declares. The docs catalog mirror is a
 * copy of `iNNfo/specs/bluepriNNts/catalog.json`, which the pass leaves alone; the source is
 * not on the surface, so a dirty catalog is never read as this pass's drift.
 */
const DOCS_CATALOG_MIRROR = 'docs/innfo/blueprints/catalog.json'
const PASS_COPY_PATHS = [DOCS_CATALOG_MIRROR, 'docs/update/manifest-next.md']

/** The committed console fixture: judged with its wall-clock fields masked. */
const FIXTURE_PATH = `${FIXTURE_DOMAIN}/${CONSOLE_FILE}`

/**
 * One full pass: every generator, then every `--check`, repeated until they agree.
 * Returns the status instead of exiting so the gate can read the tree before it runs.
 * @returns {{ status: number, output: string }}
 */
function runPass() {
  let summary = ''
  for (let pass = 1; pass <= 3; pass++) {
    for (const args of generate) {
      const res = exec(process.execPath, args, true)
      if (res.status !== 0) return { status: 1, output: `regen: ${args[0]} failed.\n${res.output}` }
    }
    const results = check.map((args) => ({ args, ...exec(process.execPath, args, true) }))
    const stale = results.filter((r) => r.status !== 0)
    if (stale.length === 0) {
      syncCopies()
      const fixture = syncConsoleFixture()
      if (fixture.status !== 0) return fixture
      return { status: 0, output: `regen: all derived artifacts fresh (pass ${pass}).` }
    }
    const details = stale.map((r) => `--- ${r.args[0]}\n${r.output.trim()}`).join('\n')
    summary = `${stale.length} stale after 3 passes:\n${details}`
    if (pass < 3) console.log(`regen: pass ${pass} left ${stale.length} stale:\n${details}`)
  }
  return { status: 1, output: `regen: ${summary}` }
}

if (run(npm, ['--workspace=@cognnitive/nn-core', 'run', 'build']) !== 0) fail('nn-core build')
if (run(npm, ['--workspace=@cognnitive/nn-mcp', 'run', 'build:dist']) !== 0)
  fail('nn-mcp build:dist')

if (isMustCommit) {
  const result = regenerateMustCommit({
    root: repoRoot,
    runPass,
    getOutputPaths: () => {
      const outputs = listRegenerationOutputs({
        root: repoRoot,
        generatorIds: PASS_GENERATOR_IDS,
        extraPaths: PASS_COPY_PATHS,
      })
      if (!outputs.ok) throw new Error(outputs.message)
      return outputs.paths
    },
  })
  console.log(result.message)
  if (!result.ok) process.exit(1)
  process.exit(0)
}

/**
 * The PR lane's second half: a must-commit artifact is never repaired on `main`, so a
 * branch that commits a stale one has to be told here.
 *
 * CI materializes the derived artifacts in the PR's own checkout before `verify` runs, so
 * the pass below finds fresh bytes already in the tree. `checkRegen` still judges them
 * against HEAD (a must-commit path on the lane's surface is foreign to `--tolerant`), so this
 * opt-in is now a second, explicitly-named verdict rather than the only one: only the PR lane
 * passes it (`NN_PR_DERIVED_IN_WORKSPACE=1`), and a local run stays silent because an
 * author's regeneration is not committed yet and a lane-owned artifact is theirs to leave
 * alone.
 *
 * It runs AFTER the pass below, on the tree the pass just materialized, so it needs no
 * second pass of its own.
 */
if (isCheck) {
  console.log('regen: regenerating every derived artifact, then diffing against HEAD...')
  const { globs: outputGlobs, missing: unjudged } = passOutputGlobs({
    generatorIds: PASS_GENERATOR_IDS,
    extraPaths: PASS_COPY_PATHS,
  })
  // Fail closed: a generator with no declared output is a script the gate cannot judge, and
  // "cannot judge" is never a pass. Write mode is untouched by this — it writes the tree.
  if (unjudged.length > 0) {
    console.error(
      `regen: no declared output for generator(s): ${unjudged.join(', ')}, so --check cannot ` +
        'say what they wrote.\nfix: add them to GENERATORS in scripts/lib/artifact-lanes.js',
    )
    process.exit(1)
  }
  const gate = checkRegen({
    root: repoRoot,
    runPass,
    tolerant: process.argv.includes('--tolerant'),
    outputs: outputGlobs,
    stampMasked: [
      { path: FIXTURE_PATH, mask: withoutStamps },
      // `release_tag` is release state, not catalog content. The mirror is a byte copy of a
      // catalog the PR may have restamped; judging it byte for byte forced a 25-entry restamp
      // a session never decided. Same normalisation as `blueprint-catalog --check`.
      { path: DOCS_CATALOG_MIRROR, mask: withoutReleaseTag },
    ],
  })
  console.log(gate.message)
  if (!gate.ok) process.exit(1)

  if (process.argv.includes('--stale-must-commit')) {
    const stale = findStaleMustCommitPaths({ root: repoRoot })
    console.log(stale.message)
    if (!stale.ok) process.exit(1)
  }
  process.exit(0)
}

const pass = runPass()
if (pass.status !== 0) {
  console.error(pass.output)
  process.exit(1)
}
const stale = findStaleMustCommitPaths({ root: repoRoot })
console.log(formatWriteModeSummary({ passOutput: pass.output, stale }))
