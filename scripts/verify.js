#!/usr/bin/env node

/**
 * scripts/verify.js
 *
 * Deterministic workspace verification runner for cogNNitive tooling.
 * Enforces template inventory parity, scripts static type safety, orchestrator
 * line-count limits, and generated-manifest freshness.
 *
 * Verification is OFFLINE and deterministic in every mode (quality-gates spec):
 * no network, no GitHub API, no release tags. `NN_OFFLINE=1` is set for every
 * child process and the GitHub client throws when it is set. Release state
 * (pins, tags, the published manifest) is checked by the release workflow, not
 * here. `--release` is accepted for compatibility and changes nothing.
 *
 * Two tiers: the default is the full gate (CI on main/dev/PRs, releases).
 * `--fast` runs every guard and drift check but skips the SLOW_SUITES below
 * (~two thirds of the wall time) for branch pushes that feed back to the author.
 *
 * Test suites and the read-only child-process guards run through a bounded worker pool
 * (`--jobs=N` / `VERIFY_JOBS`, default min(8, floor(cpus*0.75)); `--jobs=1` is fully
 * serial). Only steps that build or mutate shared workspace state, the SERIAL_SUITES,
 * and the in-process checks keep their order and run one at a time after the pool. Each
 * step's output is buffered in its log and printed in one piece when it finishes, so
 * lines never interleave.
 *
 * `--only=<substring>` (`--only <substring>`) keeps only steps and suites whose
 * id/desc/script/cmd/args match, for fast inner-loop checks; matching zero steps is an
 * error.
 *
 * Output is quiet: each step writes to `.verify-logs/<id>.log`; passing steps
 * print one line, failing steps print the last 60 lines. `--verbose` streams.
 * Every step runs; the run ends with a summary and exits 1 if any step failed.
 */

const { execFileSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { pathToFileURL } = require('url')
const { freshnessGuard } = require('./lib/freshness-guards.js')
const { runStep, runStepAsync } = require('./lib/verify-reporter.js')
const {
  FAILURE_CLASS,
  classifyVerifyFailures,
  driftSummary,
  staleArtifactSummary,
  failureClassLine,
  writeFailureClass,
} = require('./lib/verify-failure-class.js')

// Ensure local node_modules/.bin is accessible on PATH for standalone node invocations
const binDir = path.join(__dirname, '..', 'node_modules', '.bin')
const pathKey = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') || 'PATH'
if (fs.existsSync(binDir) && !(process.env[pathKey] || '').includes(binDir)) {
  process.env[pathKey] = `${binDir}${path.delimiter}${process.env[pathKey] || ''}`
}

function extractDeclaredBlueprints(sourceText) {
  /** @type {Set<string>} */
  const declaredBlueprints = new Set()
  const matchRegex = /-\s+name:\s+([^\s\n]+)/g
  for (const block of ['blueprints:', 'seam_dirs:']) {
    const templatesMatch = sourceText.match(
      new RegExp(`(?:^|\\n)${block}\\s*\\r?\\n([\\s\\S]*?)(?=\\r?\\n[a-z_]+:|$)`),
    )
    const templatesBlock = templatesMatch ? templatesMatch[1] : ''
    let match
    while ((match = matchRegex.exec(templatesBlock)) !== null) {
      declaredBlueprints.add(match[1])
    }
  }
  return declaredBlueprints
}

function checkBlueprintInventory(blueprintsDir, sourceYamlPath, repoRoot = null) {
  const sourceText = fs.readFileSync(sourceYamlPath, 'utf8')
  const declaredBlueprints = extractDeclaredBlueprints(sourceText)

  // Optional vertical bluepriNNts are governed by catalog.json rather than
  // source.yaml. When present, its `blueprints`/`frozen` partitions also
  // satisfy the inventory guard; when absent, behavior is unchanged (the
  // source.yaml partitions are the sole authority).
  const catalogPath = path.join(blueprintsDir, 'catalog.json')
  if (fs.existsSync(catalogPath)) {
    try {
      const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))
      for (const partition of ['blueprints', 'frozen']) {
        if (catalog[partition] && typeof catalog[partition] === 'object') {
          for (const name of Object.keys(catalog[partition])) declaredBlueprints.add(name)
        }
      }
    } catch {
      // A malformed catalog must not mask an inventory gap: fall back to
      // source.yaml declarations only.
    }
  }

  let diskFolders = []
  if (fs.existsSync(blueprintsDir)) {
    diskFolders = fs
      .readdirSync(blueprintsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== 'assets')
      .map((d) => d.name)
  }

  const missing = diskFolders.filter((name) => !declaredBlueprints.has(name))
  const missingPaths = []

  if (repoRoot) {
    const { parseFocusedYaml } = require('./lib/yaml-parser.js')
    try {
      const doc = parseFocusedYaml(sourceText) || {}
      for (const s of doc.skills || []) {
        if (s.path && !fs.existsSync(path.join(repoRoot, s.path, 'SKILL.md'))) {
          missingPaths.push(`Skill '${s.name || s.path}' missing at ${s.path}/SKILL.md`)
        }
        for (const m of s.mcp || []) {
          if (m.path && !fs.existsSync(path.join(repoRoot, m.path))) {
            missingPaths.push(`Skill MCP '${m.name || m.path}' missing at ${m.path}`)
          }
        }
      }
      for (const b of doc.blueprints || []) {
        if (b.path && !fs.existsSync(path.join(repoRoot, b.path))) {
          missingPaths.push(`Blueprint '${b.name || b.path}' missing at ${b.path}`)
        }
      }
      for (const a of doc.console_assets || []) {
        if (a.file && !fs.existsSync(path.join(repoRoot, a.file))) {
          missingPaths.push(`Console asset '${a.name || a.file}' missing at ${a.file}`)
        }
      }
    } catch (err) {
      missingPaths.push(`Failed to parse source.yaml: ${err.message}`)
    }
  }

  return {
    ok: missing.length === 0 && missingPaths.length === 0,
    missing,
    missingPaths,
    diskFolders,
  }
}

/**
 * Scans git-tracked docs source files under `docs/innfo/**` (`.md`/`.txt`) at
 * `ref` for hand-typed facts that must
 * instead be derived: a literal MCP tool count, or a registered skill name
 * paired with a literal version string (spec docs-derived-facts,
 * "CI Drift Guard").
 *
 * Reuses the canonical ESM `findHandTypedFacts` from `scripts/lib/docs-facts.mjs`
 * — never duplicated here (this codebase has already been bitten once by two
 * copies of the same parser drifting apart) — via a one-shot Node subprocess,
 * since `verify.js` itself is CommonJS and cannot `require()` an ESM module
 * synchronously. The bridge script is written to a throwaway OS-tmp file
 * (never a tracked repo file) and removed once it has run.
 *
 * @param {string} repoRoot - target repo whose git-tracked docs are scanned
 *   (its own working tree is never read — only blobs read from `ref` via
 *   `git ls-tree` + a single `git cat-file --batch`).
 * @param {string} ref - git ref to scan (design D5: never the working tree —
 *   CI runs `build:docs` before `verify.js`, so a working-tree scan could
 *   never see drift that write mode already rewrote).
 * @param {{ execFileSync?: Function, scriptsDir?: string }} [deps] - injectable
 *   for tests. `scriptsDir` is where `lib/docs-facts.mjs` and
 *   `manifest/generate-manifest.js` are loaded from — defaults to this file's
 *   own directory, deliberately independent of `repoRoot` so a test fixture
 *   repo can be scanned using the real, unduplicated generator code.
 * @returns {{ ok: boolean, output: string }}
 */
function checkHandTypedFactsAtRef(repoRoot, ref, deps = {}) {
  const exec = deps.execFileSync || execFileSync
  const scriptsDir = deps.scriptsDir || __dirname
  const libHref = pathToFileURL(path.join(scriptsDir, 'lib', 'docs-facts.mjs')).href
  const generateManifestPath = path.join(scriptsDir, 'manifest', 'generate-manifest.js')

  const bridgeSource = [
    `import { findHandTypedFacts } from ${JSON.stringify(libHref)};`,
    "import { execFileSync } from 'node:child_process';",
    "import { createRequire } from 'node:module';",
    '',
    'const require = createRequire(import.meta.url);',
    `const repoRoot = ${JSON.stringify(repoRoot)};`,
    `const ref = ${JSON.stringify(ref)};`,
    '',
    'function git(args, input) {',
    "  return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf-8', input, maxBuffer: 64 * 1024 * 1024 });",
    '}',
    '',
    "const listing = git(['ls-tree', '-r', '--name-only', ref, '--', 'docs/innfo']);",
    'const docPaths = listing.split(/\\r?\\n/).filter((p) => p && /\\.(md|txt)$/.test(p));',
    '',
    '// One batched read for every blob: ls-tree + cat-file are the only two git spawns.',
    "const specs = [...docPaths, 'manifest/source.yaml'];",
    "const input = specs.map((p) => ref + ':' + p).join('\\n') + '\\n';",
    '// No encoding: cat-file --batch is parsed as raw bytes (a string would break indexOf(10)).',
    "const batch = execFileSync('git', ['cat-file', '--batch'], { cwd: repoRoot, input: Buffer.from(input, 'utf-8'), maxBuffer: 64 * 1024 * 1024 });",
    '',
    '// Parse `<sha> <type> <size>\\n<bytes>\\n` records; a missing object is a single',
    '// `<spec> missing` line, recorded as null so skill-version checks can be skipped.',
    'function parseBatch(buf) {',
    '  const records = [];',
    '  let pos = 0;',
    '  while (pos < buf.length) {',
    '    const nl = buf.indexOf(10, pos);',
    '    if (nl === -1) break;',
    '    const header = buf.toString("utf-8", pos, nl);',
    '    pos = nl + 1;',
    '    const m = header.match(/^[0-9a-f]{4,} (?:blob|tree|commit|tag) (\\d+)$/);',
    '    if (!m) { records.push(null); continue; }',
    '    const size = Number(m[1]);',
    '    records.push(buf.toString("utf-8", pos, pos + size));',
    '    pos += size + 1;',
    '  }',
    '  return records;',
    '}',
    '',
    'const contents = parseBatch(batch);',
    "const files = docPaths.map((p, i) => ({ path: p, content: contents[i] ?? '' }));",
    '',
    `const { parseSourceYaml } = require(${JSON.stringify(generateManifestPath)});`,
    'let skillNames = [];',
    'const manifestContent = contents[docPaths.length];',
    'if (typeof manifestContent === "string") {',
    '  try {',
    '    skillNames = parseSourceYaml(manifestContent).skills.map((s) => s.name);',
    '  } catch (err) {',
    '    // manifest present but unparsable at ref: the tool-count rule still runs',
    '  }',
    '}',
    '',
    'const violations = findHandTypedFacts(files, { skillNames });',
    'if (violations.length > 0) {',
    '  for (const v of violations) {',
    "    console.log('FAIL: hand-typed ' + v.rule + ' at ' + v.path + ':' + v.line + ': ' + v.excerpt);",
    '  }',
    '  process.exit(1);',
    '}',
    "console.log('OK: no hand-typed docs facts found across ' + files.length + ' file(s) at ' + ref);",
    'process.exit(0);',
    '',
  ].join('\n')

  const tmpFile = path.join(
    os.tmpdir(),
    `cognnitive-hand-typed-facts-${process.pid}-${Date.now()}.mjs`,
  )
  fs.writeFileSync(tmpFile, bridgeSource, 'utf-8')
  try {
    const output = exec(process.execPath, [tmpFile], { encoding: 'utf-8' })
    return { ok: true, output }
  } catch (err) {
    return { ok: false, output: (err.stdout || '') + (err.stderr || err.message || '') }
  } finally {
    fs.rmSync(tmpFile, { force: true })
  }
}

/**
 * Step 7e: Docs-Derived Facts Drift Guard (spec docs-derived-facts,
 * "CI Drift Guard"). Runs the generated-region freshness check and the
 * hand-typed-fact repo scan, all against a committed git ref rather than the
 * working tree (design D5) — CI's `build:docs` step already ran write mode
 * before `verify.js` runs, so a working-tree check could never see drift.
 *
 * `workspace` is the one exception, and the caller — never this function — decides it.
 * A feature PR materializes the derived artifacts in its own tree before this step
 * runs, so there is no base-ref copy of them that would be current: comparing the
 * render against `<base>` would validate main's stale bytes and pass. The flag lives
 * on the call site so that a `ref` argument always means "read that ref". Reading
 * `process.env` here would silently rewrite the guarantee this step exists to keep,
 * including for the tests that call it with `HEAD` inside the same process.
 *
 * @param {string} repoRoot - target repo to check (see `checkHandTypedFactsAtRef`).
 * @param {string} ref
 * @param {{ execFileSync?: Function, scriptsDir?: string, workspace?: boolean }} [deps]
 *   - injectable for tests; see `checkHandTypedFactsAtRef` for `scriptsDir`.
 * @returns {{ ok: boolean, failures: string[] }}
 */
function checkDocsFactsDriftAtRef(repoRoot, ref, deps = {}) {
  const exec = deps.execFileSync || execFileSync
  const scriptsDir = deps.scriptsDir || __dirname
  const failures = []
  const workspace = deps.workspace === true

  const generatorChecks = [['generate-docs-facts.mjs', 'MCP tool facts region']]

  const prWorkspaceDerived = workspace

  for (const [scriptName, label] of generatorChecks) {
    const checkArgs = prWorkspaceDerived
      ? [path.join(scriptsDir, scriptName), '--check']
      : [path.join(scriptsDir, scriptName), '--check', '--against', ref]
    try {
      exec(process.execPath, checkArgs, {
        cwd: repoRoot,
        encoding: 'utf-8',
      })
    } catch (err) {
      failures.push(
        `${label} (${scriptName} --check${prWorkspaceDerived ? '' : ` --against ${ref}`}) is stale:\n${(err.stdout || '') + (err.stderr || err.message || '')}`,
      )
    }
  }

  const scan = checkHandTypedFactsAtRef(repoRoot, ref, deps)
  if (!scan.ok) {
    failures.push(`Hand-typed docs facts reintroduced at ${ref}:\n${scan.output}`)
  }

  return { ok: failures.length === 0, failures }
}

/**
 * Collects every self-contained Node test suite under `scripts/` and `skills/`
 * by shape (`*.test.js` / `*.test.mjs`), instead of an enumerated allowlist.
 *
 * The allowlist this replaces drifted twice: the `actioNN/` -> `skills/`
 * consolidation left skill suites ungated through a green CI run, and eight
 * further suites (export-console, guard-text-encoding, git-visible,
 * mcp-config-adapter, skills-manager, template-catalog, upgrade-check,
 * backup-workspace) were added afterwards and never wired in. Discovering them
 * by filename means a new suite is gated the moment it exists.
 *
 * Suites that do NOT match the pattern stay wired explicitly below
 * (`nn-sources/test/run.js`, `specs/scripts/test-vocabulary.js`), as do the
 * `--check` drift guards, whose ordering is load-bearing.
 *
 * @param {string} dir - Absolute directory to walk.
 * @param {string[]} [found] - Accumulator.
 * @returns {string[]} Repo-relative POSIX paths, sorted for a stable run order.
 */
function collectTestSuites(dir, found = []) {
  if (!fs.existsSync(dir)) return found
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    // skills/nn-sources ships its own dependency tree; never walk into it.
    if (entry.name === 'node_modules') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collectTestSuites(full, found)
    else if (/\.test\.(js|mjs)$/.test(entry.name)) found.push(full)
  }
  return found.sort()
}

/**
 * Suites that take >= 5s each (measured 2026-10-18; together about two thirds of
 * the full run). Skipped only by `--fast`. A stale entry is harmless: the suite
 * just stays in the full tier only.
 */
const SLOW_SUITES = new Set([
  // 8s: five real tsup builds, two of them in checkouts at different paths.
  'scripts/build-mcp-bundle.test.mjs',
  'scripts/check-licenses.test.mjs',
  'scripts/export-console.test.mjs',
  'scripts/generate-docs-facts.test.mjs',
  'scripts/guard-template-immutability.test.js',
  'scripts/nn-session.test.mjs',
  'scripts/pre-push-check.test.js',
  'scripts/release/run-release.test.js',
  'scripts/skills-manager.test.js',
  'scripts/sync-samples.test.mjs',
  'scripts/verify.test.js',
  'skills/nn-preflight/scripts/preflight-check.test.js',
  'test/console-draft-Reconcile.test.mjs',
  'test/console-draft-count-live.test.mjs',
  'test/console-element-card.test.mjs',
  'test/console-export-filename.test.mjs',
  'test/console-export-view.test.mjs',
  'test/console-export.test.mjs',
  'test/console-golden-parity.test.mjs',
  'test/console-ku-actions.test.mjs',
  'test/console-matrix-cells.test.mjs',
  'test/console-s3b-parity.test.mjs',
  'test/console-sample-custom-view.test.mjs',
  'test/console-sandbox-storage.test.mjs',
  'test/console-view-context.test.mjs',
  'test/init-domain-blueprints.test.mjs',
])

/**
 * Suites that must not share the machine with another suite. Run one at a time after the
 * parallel pool (and before the guards). Add an entry only with the reason.
 */
const SERIAL_SUITES = new Set([])

/**
 * Resolves the pool size: `--jobs=N` beats `VERIFY_JOBS`, which beats
 * `min(8, max(1, floor(cpuCount * 0.75)))`.
 * @param {string[]} [argv]
 * @param {NodeJS.ProcessEnv} [env]
 * @param {number} [cpuCount]
 * @returns {number} an integer >= 1
 */
function resolveJobs(argv = process.argv, env = process.env, cpuCount = os.cpus().length) {
  const flag = argv.find((a) => a.startsWith('--jobs='))
  const raw = flag ? flag.slice('--jobs='.length) : env.VERIFY_JOBS
  if (raw !== undefined && raw !== '') {
    const n = Number(raw)
    if (!Number.isInteger(n) || n < 1)
      throw new Error(`invalid job count: ${raw} (expected an integer >= 1)`)
    return n
  }
  return Math.min(8, Math.max(1, Math.floor(cpuCount * 0.75)))
}

const OFFLINE_GUARD = path.join(__dirname, 'lib', 'offline-guard.js').split(path.sep).join('/')

/**
 * Environment for every child process: offline mode is enforced, never optional.
 * `NN_OFFLINE=1` plus a `--require` preload that refuses non-loopback connections
 * at the net/tls/dns/fetch level, so even a suite that bypasses the GitHub client
 * (or stubs the wrong transport) fails closed. `INNFO_CONSOLE_NO_OPEN=1` keeps every
 * suite from opening a browser tab on the maintainer's desktop. Existing NODE_OPTIONS
 * are kept.
 * @param {NodeJS.ProcessEnv} [base]
 * @returns {NodeJS.ProcessEnv}
 */
function childEnv(base = process.env) {
  /** @type {NodeJS.ProcessEnv} */
  const childEnvironment = { ...base, NN_OFFLINE: '1', INNFO_CONSOLE_NO_OPEN: '1' }
  const options = childEnvironment.NODE_OPTIONS || ''
  if (!options.includes(OFFLINE_GUARD)) {
    childEnvironment.NODE_OPTIONS = `${options} --require "${OFFLINE_GUARD}"`.trim()
  }
  return childEnvironment
}

/**
 * Wraps an in-process check so its console output lands in the step's log
 * instead of the console.
 * @param {() => { ok: boolean, lines: string[] }} check
 * @returns {() => { ok: boolean, output: string }}
 */
function inline(check) {
  return () => {
    const { ok, lines } = check()
    return { ok, output: lines.join('\n') + '\n' }
  }
}

/**
 * Keeps only steps whose id, desc, script, cmd or args contain `only` (case-insensitive
 * substring). Powers `--only=<substring>` for targeted inner-loop verification.
 * @param {Array<{ id: string, desc: string, script?: string, cmd?: string, args?: string[] }>} steps
 * @param {string} [only]
 * @returns {Array<{ id: string, desc: string, script?: string, cmd?: string, args?: string[] }>}
 */
function filterSteps(steps, only, exclude = undefined, roots = []) {
  return excludeSteps(matchesNeedle(steps, only, roots), exclude, roots)
}

/**
 * Keeps the steps whose id, desc, script, cmd or args contain `only` (case-insensitive
 * substring). Powers `--only=<substring>` for targeted inner-loop verification.
 * @param {Array<{ id: string, desc: string, script?: string, cmd?: string, args?: string[] }>} steps
 * @param {string} [only]
 * @returns {Array<{ id: string, desc: string, script?: string, cmd?: string, args?: string[] }>}
 */
function matchesNeedle(steps, only, roots = []) {
  if (only === undefined || only === null || only === '') return steps
  const needle = String(only).toLowerCase()
  const searchable = (value) => {
    if (typeof value !== 'string' || !path.isAbsolute(value)) return value
    for (const root of roots) {
      const relative = path.relative(root, value)
      if (
        relative === '' ||
        (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))
      ) {
        return relative || '.'
      }
    }
    return value
  }
  return steps.filter((step) => {
    const haystack = [step.id, step.desc, step.script, step.cmd, ...(step.args || [])]
      .filter(Boolean)
      .map(searchable)
      .join(' ')
      .toLowerCase()
    return haystack.includes(needle)
  })
}

/**
 * Drops the steps whose id, desc, script, cmd or args contain `exclude`. The complement of
 * `--only`, for the half of a split CI gate that must run everything else.
 * @param {Array<{ id: string, desc: string, script?: string, cmd?: string, args?: string[] }>} steps
 * @param {string} [exclude]
 * @returns {Array<{ id: string, desc: string, script?: string, cmd?: string, args?: string[] }>}
 */
function excludeSteps(steps, exclude, roots = []) {
  if (exclude === undefined || exclude === null || exclude === '') return steps
  const dropped = new Set(matchesNeedle(steps, exclude, roots).map((step) => step))
  return steps.filter((step) => !dropped.has(step))
}

/**
 * Builds the ordered list of verification steps. Pure: nothing runs here.
 * @param {string} repoRoot
 * @param {{ release?: boolean, fast?: boolean, only?: string, exclude?: string }} [options] - `release` is
 *   accepted for CLI compatibility and changes nothing; `fast` omits SLOW_SUITES;
 *   `only` filters steps by substring and `exclude` drops them by substring.
 * @returns {Array<{ id: string, desc: string, parallel?: boolean, cmd?: string, args?: string[], run?: () => { ok: boolean, output?: string } }>}
 */
function buildSteps(repoRoot, options = {}) {
  const node = (id, desc, ...args) => ({ id, desc, cmd: process.execPath, args })
  const freshness = (id) => {
    const g = freshnessGuard(id)
    return node(g.id, g.desc, g.script, ...g.args)
  }
  // Read-only child-process guards are pool-eligible (quality-gates spec: they can
  // run concurrently with the discovered test suites).
  const ro = (id, desc, ...args) => ({ ...node(id, desc, ...args), parallel: true })
  const roFresh = (id) => ({ ...freshness(id), parallel: true })
  const steps = []

  // 0a. Workspace links must resolve into this checkout. A build or a test run from a tree
  //     whose `@cognnitive/*` points at another worktree exercises someone else's code, so a
  //     green there is not evidence about this branch. Cheap and deterministic (#792).
  steps.push(
    ro(
      'workspace-links',
      'Check Workspace Links',
      'scripts/nn-session.mjs',
      'status',
      '--assert-linked',
    ),
  )

  // 0b. Every `*.test.js` / `*.test.mjs` suite under scripts/, skills/, test/ and the skills
  //     embedded in bluepriNNt packages,
  //     discovered by shape rather than enumerated (the allowlist this replaced
  //     drifted twice). Self-contained, so they run first.
  const suites = [
    ...collectTestSuites(path.join(repoRoot, 'scripts')),
    ...collectTestSuites(path.join(repoRoot, 'skills')),
    ...collectTestSuites(path.join(repoRoot, 'test')),
    // Skills embedded in a bluepriNNt package. Vitest suites
    // are `*.spec.ts` under iNNfo/packages, so this tree is never double-run.
    ...collectTestSuites(path.join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts')),
  ]
  for (const suite of suites) {
    const rel = path.relative(repoRoot, suite).split(path.sep).join('/')
    if (options.fast && SLOW_SUITES.has(rel)) continue
    const step = node('test-' + rel.replace(/[^A-Za-z0-9]+/g, '-'), 'Test ' + rel, rel)
    // Child-process suites are pool-eligible; SERIAL_SUITES opt out.
    step.parallel = !SERIAL_SUITES.has(rel)
    steps.push(step)
  }

  // 0c. Suites whose filenames do not match the `*.test.*` shape. Keep explicit.
  steps.push(ro('test-nn-sources', 'Test nn-sources Skill Suite', 'skills/nn-sources/test/run.js'))
  steps.push(
    ro(
      'test-vocabulary',
      'Test Canonical Vocabulary Guard',
      'iNNfo/specs/scripts/test-vocabulary.js',
    ),
  )
  steps.push(
    ro(
      'vocabulary-doc',
      'Check Canonical Vocabulary Doc Fresh',
      'scripts/generate-vocabulary-doc.mjs',
      '--check',
    ),
  )

  // 1. Template Inventory Guard: every template folder is declared in manifest/source.yaml.
  steps.push({
    id: 'blueprint-inventory',
    desc: 'Template Inventory Guard',
    run: inline(() => {
      const blueprintsDir = path.join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts')
      const sourceYamlPath = path.join(repoRoot, 'manifest', 'source.yaml')
      if (!fs.existsSync(blueprintsDir) || !fs.existsSync(sourceYamlPath)) {
        return { ok: true, lines: ['skipped: blueprints dir or source.yaml missing'] }
      }
      const { ok, missing, missingPaths, diskFolders } = checkBlueprintInventory(
        blueprintsDir,
        sourceYamlPath,
        repoRoot,
      )
      const errLines = []
      if (missing && missing.length > 0) {
        errLines.push(
          `Folders exist in specs/bluepriNNts/ but are missing from manifest/source.yaml: ${missing.join(', ')}`,
        )
      }
      if (missingPaths && missingPaths.length > 0) {
        errLines.push(...missingPaths.map((p) => `Missing source path: ${p}`))
      }
      return ok
        ? {
            ok,
            lines: [`all ${diskFolders.length} template folders and declared source paths exist.`],
          }
        : { ok: false, lines: errLines }
    }),
  })

  // 1b. Console Shell Integrity Guard: shells match needs registry & pins.
  steps.push({
    id: 'console-shell',
    desc: 'Console Shell Integrity Guard',
    run: inline(() => {
      const { checkConsoleShellIntegrity } = require('./lib/console-shell-guard.js')
      const res = checkConsoleShellIntegrity(repoRoot)
      return res.ok
        ? { ok: true, lines: [`all ${res.shells.length} shells adhere to contract.`] }
        : { ok: false, lines: res.errors.map((e) => `  - ${e}`) }
    }),
  })

  // 2. Orchestrator Line-Count Guard: strictly < 200 physical lines per orchestrator.
  steps.push({
    id: 'line-count',
    desc: 'Orchestrator Line-Count Guard',
    run: inline(() => {
      const ORCHESTRATORS = [
        'scripts/manifest/validate-manifest.js',
        'scripts/skills-manager.js',
        'scripts/release/run-release.js',
        'skills/nn-sources/scripts/scanner.js',
      ]
      const MAX_LINES = 200
      const lines = []
      let ok = true
      for (const relPath of ORCHESTRATORS) {
        const fullPath = path.join(repoRoot, relPath)
        if (!fs.existsSync(fullPath)) continue
        const lineCount = fs.readFileSync(fullPath, 'utf8').split('\n').length
        if (lineCount >= MAX_LINES) {
          ok = false
          lines.push(`${relPath} has ${lineCount} lines (limit: strictly < ${MAX_LINES}).`)
        } else {
          lines.push(`${relPath} (${lineCount} lines < ${MAX_LINES}).`)
        }
      }
      return { ok, lines }
    }),
  })

  // 4. Script static type checking.
  steps.push(
    ro(
      'typecheck-scripts',
      'Typecheck Scripts',
      'node_modules/typescript/bin/tsc',
      '--noEmit',
      '-p',
      'tsconfig.scripts.json',
    ),
  )

  // 4b. Third-party license gate (offline, reads installed node_modules): no denied/unknown
  //     license, vendored assets unchanged, THIRD_PARTY.md fresh.
  steps.push(
    ro('check-licenses', 'Check Third-Party Licenses', 'scripts/check-licenses.mjs', '--check'),
  )

  // 4c. Referenced external skills guard: every external `skills:` entry a bluepriNNt
  //     declares is pinned (commit + license) and integrity-anchored (sha256). Structural
  //     and offline; runs here so a mis-pinned reference is caught by the merge gate, not
  //     only by check-integrity (which is not part of the gate).
  steps.push({
    id: 'external-skills',
    desc: 'Referenced External Skills Guard',
    run: inline(() => {
      const { collectExternalSkillViolations } = require('./manifest/lib/external-skill-policy.js')
      const res = collectExternalSkillViolations(repoRoot)
      if (res.errors.length) return { ok: false, lines: res.errors.map((e) => `  - ${e}`) }
      const lines = res.warnings.map((w) => `  ⚠️ ${w}`)
      lines.push(
        `${res.checked} referenced external skill entr${res.checked === 1 ? 'y' : 'ies'} satisfy the pin/license policy.`,
      )
      return { ok: true, lines }
    }),
  })

  // 5. Derived-artifact gate: ONE pass (`scripts/regen.js --check`) regenerates every
  //    committed derived artifact — console bundle, console payload mirror, nn-mcp
  //    bundle, every generated skill lib, the testlab console fixture, the catalog
  //    copies, the docs facts regions — and fails when that pass moves a tracked path.
  //    It replaces the twelve per-artifact freshness steps that used to sit here: a new
  //    artifact now joins scripts/lib/freshness-guards.js instead of needing its own
  //    step, so an artifact nobody remembered cannot go unguarded.
  //    Serial by necessity (the pass writes the tree) and kept out of --fast: it runs
  //    the nn-core and nn-mcp builds, measured far past a branch-push budget.
  if (!options.fast) {
    steps.push({
      id: 'regen-gate',
      desc: 'Derived Artifacts Reproduce (npm run check:regen)',
      cmd: process.execPath,
      // `--tolerant`: a derived artifact that moves with this change is committed on `main` by
      // the write-back lane, so the branch must not carry it. A path whose generator is not
      // allowed to own it still fails here.
      //
      // `--stale-must-commit` is the PR lane's second half. CI materializes the derived
      // artifacts in the PR's own checkout before this step runs, so the pass above is green
      // by construction; a MUST_COMMIT artifact is never repaired on `main` after the merge, so
      // the branch that carries a stale copy has to be told here. Deliberately opt-in and
      // CI-only (`NN_PR_DERIVED_IN_WORKSPACE=1`, set by ci.yml): locally the pass just rewrote
      // the author's tree, so every must-commit artifact would read as stale and every
      // regeneration would red a run that is behaving correctly.
      args: [
        'scripts/regen.js',
        '--check',
        '--tolerant',
        ...(process.env.NN_PR_DERIVED_IN_WORKSPACE === '1' ? ['--stale-must-commit'] : []),
      ],
    })
  }
  // 5e. Artifact-lane exhaustiveness: every generator in the repository must write into a
  //     declared lane — lane-owned (regenerated on `main`) or must-commit (the branch
  //     carries it). `SHARED_ARTIFACTS` is a closed list and nothing forced a new
  //     generator into it, which is how `canonical-registry.ts` lived months outside every
  //     category and composed itself into five red `main` pushes on 2026-11-29. Static and
  //     offline: it reads declarations and tracked paths, so it fits the fast tier.
  steps.push({
    id: 'artifact-lanes',
    desc: 'Generator Outputs Are Classified (artifact lanes)',
    run: inline(() => {
      const { checkArtifactExhaustiveness } = require('./check-artifact-exhaustiveness.mjs')
      const res = checkArtifactExhaustiveness({ repoRoot })
      if (res.ok) {
        const { generators, outputs, mustCommit } = res.checked
        return {
          ok: true,
          lines: [
            `${generators} generator(s) and ${outputs} declared output(s) are classified; ${mustCommit} must-commit entr${mustCommit === 1 ? 'y' : 'ies'}.`,
          ],
        }
      }
      return { ok: false, lines: res.errors.map((e) => `  - ${e}`) }
    }),
  })
  // 5f. The nn-core public API (#1255): the names `public.ts` exports must equal the committed
  //     snapshot, so a name never joins or leaves the surface vendoring bluepriNNts rely on
  //     by accident. Static and offline (it reads two files), so it fits the fast tier.
  steps.push(
    ro(
      'nn-core-public-api',
      'Check nn-core Public API Snapshot',
      'scripts/check-nn-core-public-api.mjs',
    ),
  )
  // 5d. Workflow reachability: a gate can be correct and unreachable. On 2026-11-29 the
  //     release lane's `allow_major` input existed and `plan-auto-tags.js` honoured it, but
  //     `auto-tag.if` was push-only, so a manual dispatch never reached the plan. Every unit
  //     test was green. This step reads the workflow and fails on that shape.
  steps.push({
    id: 'workflow-reachability',
    desc: 'Workflow Reachability Guard',
    run: inline(() => {
      const { checkWorkflowReachability } = require('./check-workflow-reachability.mjs')
      return checkWorkflowReachability(repoRoot)
    }),
  })
  // 5c. Distributed skills are self-contained: referenced `node scripts/<file>` exists in the skill folder.
  steps.push({
    id: 'skill-script-refs',
    desc: 'Distributed Skill Script References Guard',
    run: inline(() => {
      const { checkSkillScriptReferences } = require('./lib/skill-script-refs.js')
      const res = checkSkillScriptReferences(repoRoot)
      return res.ok
        ? {
            ok: true,
            lines: [`${res.checked} script reference(s) resolve inside their skill folders.`],
          }
        : { ok: false, lines: res.errors.map((e) => `  - ${e}`) }
    }),
  })
  // 7. Blueprint Catalog Drift Guard. Deliberately not part of the gate above: its write
  //    path stamps `release_tag` from the `blueprints-v*` git tags while this --check
  //    compares the catalog with that field normalised away, so a byte diff would redden
  //    on every tag cut instead of on real drift (the regen gate excludes it for the same reason).
  steps.push(roFresh('blueprint-catalog'))
  // 7b-ter-bis. The committed console fixture must reproduce a fresh export of its domain
  // (the export itself, not a digest: `regen` exports it but cannot diff it, because the
  // export stamps `meta.generated` on every run; this check masks the stamps and names
  // the first line that diverged).
  steps.push(
    ro(
      'console-fixture',
      'Check Console Fixture Fresh',
      'scripts/lib/console-fixture-freshness.js',
      '--check',
    ),
  )
  // 7c-bis. Samples version coherence: every sample tracks a current shipped blueprint_version.
  steps.push(
    ro('samples-version', 'Check Samples Version Coherence', 'scripts/check-samples-version.mjs'),
  )
  // 7c-bis-2. Samples coverage: a published sample that is in sync and on-version can still
  // miss a concept, a `select` option or a declared conditional field.
  steps.push(ro('samples-coverage', 'Check Samples Coverage', 'scripts/check-samples-coverage.mjs'))
  // 7c-ter. Procedures version coherence: every procedure tracks the current `procedures` blueprint_version.
  steps.push(
    ro(
      'procedures-version',
      'Check Procedures Version Coherence',
      'scripts/check-procedures-version.mjs',
    ),
  )
  // 7c-quater. Usage procedure convention: every procedure-bearing blueprint declares a `usage` procedure.
  steps.push(
    ro('usage-procedure', 'Check Usage Procedure Convention', 'scripts/check-usage-procedure.mjs'),
  )
  // 7c-quinquies. Runnable procedures: nn-core's procedureGraph reports no error for any shipped procedure.
  steps.push(
    ro(
      'procedures-runnable',
      'Check Shipped Procedures Runnable',
      'scripts/check-procedures-runnable.mjs',
    ),
  )
  // 4d. OpenSpec delta guard: offline mirror of the `openspec validate` delta rules.
  //     The CLI is a global tool, not a CI gate, so an invalid delta used to commit
  //     silently and only fail when a maintainer ran validate by hand.
  steps.push(
    ro('openspec-deltas', 'Check OpenSpec Delta Specs', 'scripts/check-openspec-deltas.mjs'),
  )

  // 7e. Docs-Derived Facts Drift Guard, checked against HEAD, never the working tree (design D5).
  //     A child step (verify.js re-enters with --check-docs-facts-drift) so its batched
  //     `git cat-file --batch` scan runs concurrently in the worker pool.
  steps.push({
    id: 'docs-facts-drift',
    desc: 'Docs-Derived Facts Drift Guard (against HEAD)',
    cmd: process.execPath,
    args: [__filename, '--check-docs-facts-drift', '--root', repoRoot],
    parallel: true,
  })

  // 12-15. Repository guards.
  steps.push(
    ro(
      'template-immutability',
      'Template Immutability Guard',
      'scripts/guard-template-immutability.js',
    ),
  )
  steps.push(
    ro('skill-package-paths', 'Skill Package Path Guard', 'scripts/guard-skill-package-paths.js'),
  )
  steps.push(ro('text-encoding', 'Guard Tracked Text Encoding', 'scripts/guard-text-encoding.js'))
  steps.push(ro('nn-name-regex', 'NN Name Regex Guard', 'scripts/lib/nn-name-regex-guard.js'))
  steps.push(
    ro('nn-name-invariant', 'NN Name Invariant Guard', 'scripts/lib/nn-name-invariant-guard.js'),
  )

  return filterSteps(steps, options.only, options.exclude, [
    repoRoot,
    path.resolve(__dirname, '..'),
  ])
}

/**
 * Runs every step (never stops at the first failure), then prints a summary.
 * Steps flagged `parallel` go through a pool of `options.jobs` workers; everything else
 * runs afterwards, one at a time, in list order. Results come back in list order.
 * @param {ReturnType<typeof buildSteps>} steps
 * @param {{ logDir: string, jobs?: number, verbose?: boolean, ci?: boolean, cwd?: string, env?: NodeJS.ProcessEnv, write?: (l: string) => void }} options
 * @returns {Promise<{ ok: boolean, results: any[], failed: any[] }>}
 */
async function runSteps(steps, options) {
  const write = options.write || ((line) => console.log(line))
  const stepOptions = { ...options, write }
  // Verbose streams straight to the terminal, which only makes sense one step at a time.
  const jobs = options.verbose ? 1 : Math.max(1, options.jobs || 1)
  const results = new Array(steps.length)

  const pooled =
    jobs > 1 ? steps.map((s, i) => i).filter((i) => steps[i].parallel && !steps[i].run) : []
  let next = 0
  const worker = async () => {
    while (next < pooled.length) {
      const i = pooled[next++]
      results[i] = await runStepAsync(steps[i], stepOptions)
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, pooled.length) }, worker))

  steps.forEach((step, i) => {
    if (!results[i]) results[i] = runStep(step, stepOptions)
  })
  const failed = results.filter((r) => !r.ok)
  if (failed.length > 0) {
    write(`
❌ ${failed.length} of ${results.length} step(s) failed:`)
    failed.forEach((f) => write(`  - ${f.desc}${f.logPath ? ` → ${f.logPath}` : ''}`))
  }
  return { ok: failed.length === 0, results, failed }
}

/**
 * @param {{ release?: boolean, fast?: boolean, verbose?: boolean, jobs?: number, only?: string, exclude?: string }} [options]
 * @returns {Promise<boolean>} true when every step passed
 */
async function runVerification(options = {}) {
  const repoRoot = path.join(__dirname, '..')
  // In-process checks (and the children they spawn) must be offline too.
  const previousOffline = process.env.NN_OFFLINE
  process.env.NN_OFFLINE = '1'
  console.log('🔍 [cogNNitive Verify] Running workspace verification (offline)...')

  const steps = buildSteps(repoRoot, options)
  if (options.only && steps.length === 0) {
    console.error(`✖ --only=${options.only} matched no steps or suites.`)
    if (previousOffline === undefined) delete process.env.NN_OFFLINE
    else process.env.NN_OFFLINE = previousOffline
    return false
  }
  const jobs = options.jobs || resolveJobs()
  console.log(`▶ ${steps.length} steps, ${jobs} job(s).`)
  const logDir = path.join(repoRoot, '.verify-logs')
  let ok
  let failed = []
  try {
    ;({ ok, failed } = await runSteps(steps, {
      jobs,
      logDir,
      verbose: options.verbose === true,
      ci: Boolean(process.env.GITHUB_ACTIONS),
      cwd: repoRoot,
      env: childEnv(),
    }))
  } finally {
    // Do not leak offline mode into a caller (check-integrity runs more after us).
    if (previousOffline === undefined) delete process.env.NN_OFFLINE
    else process.env.NN_OFFLINE = previousOffline
  }
  // The class is written even on success, so a class from an earlier run can never be read
  // back. `main` red on this ONE reason is what the `regen` lane may repair; every other
  // failure keeps it skipped. ci.yml reads the file, never this console output.
  const failureClass = classifyVerifyFailures(failed)
  writeFailureClass({ logDir, className: failureClass })
  if (failureClass === FAILURE_CLASS.drift) console.log(`\n${driftSummary()}`)
  if (failureClass === FAILURE_CLASS.mustCommitStale) console.log(`\n${staleArtifactSummary()}`)
  console.log(failureClassLine(failureClass))
  if (ok) console.log('\n✅ [cogNNitive Verify] All deterministic pre-checks passed.')
  return ok
}

/**
 * Parses `--only=<substring>` / `--only <substring>` from argv.
 * @param {string[]} argv
 * @returns {string|undefined}
 */
function parseOnly(argv) {
  const eq = argv.find((a) => a.startsWith('--only='))
  if (eq) return eq.slice('--only='.length)
  const i = argv.indexOf('--only')
  return i !== -1 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined
}

/** Parses `--exclude=<substring>` / `--exclude <substring>`: the complement of `--only`. */
function parseExclude(argv) {
  const eq = argv.find((a) => a.startsWith('--exclude='))
  if (eq) return eq.slice('--exclude='.length)
  const i = argv.indexOf('--exclude')
  return i !== -1 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined
}

/**
 * Hidden re-entry mode: runs only the docs-derived-facts drift guard as a child
 * step of the worker pool, so the batched `git cat-file --batch` scan is parallel.
 * @param {string[]} argv
 */
function runDocsFactsCheck(argv) {
  const rootFlag = argv.find((a) => a.startsWith('--root='))
  const rootIdx = argv.indexOf('--root')
  const root =
    (rootFlag && rootFlag.slice('--root='.length)) ||
    (rootIdx !== -1 && argv[rootIdx + 1]) ||
    path.join(__dirname, '..')
  const res = checkDocsFactsDriftAtRef(root, 'HEAD', {
    workspace: process.env.NN_PR_DERIVED_IN_WORKSPACE === '1',
  })
  if (!res.ok) {
    process.stderr.write(res.failures.map((f) => `  - ${f}`).join('\n') + '\n')
    return 1
  }
  process.stdout.write('no drift detected against HEAD.\n')
  return 0
}

if (require.main === module) {
  // The primary checkout is read-only (integration and release only), and this runner
  // builds and rewrites the tree. The guard lives below every harness, so the rule holds
  // under OpenCode too, which reads neither PreToolUse hook config. GitHub Actions steps
  // aside inside the guard: a CI runner's only checkout IS a primary checkout.
  try {
    execFileSync(process.execPath, [path.join(__dirname, 'guard-primary-checkout.mjs'), 'verify'], {
      stdio: 'inherit',
    })
  } catch {
    process.exit(1)
  }
  if (process.argv.includes('--check-docs-facts-drift')) {
    process.exit(runDocsFactsCheck(process.argv.slice(2)))
  }
  Promise.resolve()
    .then(() =>
      runVerification({
        release: process.argv.includes('--release'),
        fast: process.argv.includes('--fast'),
        verbose: process.argv.includes('--verbose'),
        only: parseOnly(process.argv),
        exclude: parseExclude(process.argv),
      }),
    )
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch((err) => {
      console.error(err.message)
      process.exit(1)
    })
}

module.exports = {
  checkBlueprintInventory,
  runVerification,
  buildSteps,
  filterSteps,
  excludeSteps,
  SLOW_SUITES,
  SERIAL_SUITES,
  resolveJobs,
  runSteps,
  childEnv,
  extractDeclaredBlueprints,
  checkHandTypedFactsAtRef,
  checkDocsFactsDriftAtRef,
}
