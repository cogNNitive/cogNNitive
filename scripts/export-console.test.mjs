import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, mkdir, writeFile, readFile, copyFile, readdir, cp } from 'node:fs/promises'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname, basename, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'
import { consoleHtml, consoleBundle, consoleMembers } from '../test/helpers/console-artifacts.mjs'
import {
  runExportConsole,
  writeConsole,
  decodeConsoleModelText,
  writeFileAtomic,
  attachProcedureSlotBindings,
} from './export-console.mjs'
import { createHash } from 'node:crypto'
import { withDecodedModel } from './lib/console-fixture-freshness.js'
import { createRequire } from 'node:module'

/**
 * The nn-model slot of an exported page as `[whole, jsonText]` (the shape of a regex
 * match), with its compressed (deflate-raw + base64) body decoded; null when absent.
 */
function modelSlotMatch(html) {
  const m = /<script type="[^"]*" id="nn-model">([\s\S]*?)<\/script>/.exec(html)
  return m ? [m[0], decodeConsoleModelText(m[1])] : null
}

const execFileAsync = promisify(execFile)
const here = dirname(fileURLToPath(import.meta.url))
// The browser builds the `Change` units from the embedded ledger at decode; a test reads
// them through that same expansion.
const nnUI = createRequire(import.meta.url)(
  join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console', 'ui-kit.js'),
)
const scriptPath = resolve(here, 'export-console.mjs')

function computeHash(str) {
  return createHash('sha256').update(str, 'utf8').digest('hex')
}

/**
 * Runs the exporter. Env-sensitive cases stay real CLI subprocesses (they exercise
 * env-only wiring); everything else runs in-process via the programmatic API.
 */
async function runCli(args, opts = {}) {
  if (opts.env || opts.subprocess) {
    try {
      const { stdout, stderr } = await execFileAsync(
        process.execPath,
        [scriptPath, ...args, '--no-open'],
        {
          cwd: opts.cwd || process.cwd(),
          env: { ...process.env, ...opts.env },
        },
      )
      return { code: 0, stdout, stderr }
    } catch (err) {
      return {
        code: err.code ?? (err.status || 1),
        stdout: err.stdout ?? '',
        stderr: err.stderr ?? '',
      }
    }
  }
  const res = await runExportConsole([...args, '--no-open'], { open: false })
  return { code: res.exitCode, stdout: res.stdout, stderr: res.stderr }
}

/** The sibling modules `export-console.mjs` imports, which an install places beside it. */
async function copyExporterModules(dir) {
  for (const name of readdirSync(here)) {
    if (/^console-export-.*\.mjs$/.test(name)) await copyFile(resolve(here, name), join(dir, name))
  }
}

describe('export-console CLI test suite', () => {
  let tempDir

  it('ignores *_NN.md notes with no frontmatter instead of crashing the domain export', async () => {
    await writeFile(
      join(tempDir, 'models', 'handoff_NN.md'),
      '# Handoff\n\nPlain notes without a model header.\n',
    )
    const result = await runCli([tempDir, '--domain'])
    assert.equal(result.code, 0, result.stderr)
  })

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'nn-export-test-'))
    // Create models directory with fixtures
    await mkdir(join(tempDir, 'models'), { recursive: true })
    await mkdir(join(tempDir, 'subdomains'), { recursive: true })

    const modelA = `---
title: "Business Model"
knowledge_version: "V_0-2-5"
level: 3
---

# NN Market
## NN Stakeholders: Enterprise Customer
  slug:: enterprise-customer
  budget:: "$50k"
  tagline:: "They REJECTED $1M. Today They're Bankrupt"

  Primary enterprise segment with annual subscription.
`
    const modelB = `---
title: "Procedures Model"
knowledge_version: "V_0-1-0"
level: 3
---

# NN Procedures
## NN Procedure: Onboarding
  slug:: onboarding
  duration:: "2 weeks"

  Standard customer onboarding procedure.
`
    const modelC = `---
title: "Metrics Model"
knowledge_version: "V_0-1-0"
level: 3
---

# NN Metrics
## NN Metric: ARR
  slug:: arr
  target:: "1M"

  Annual recurring revenue target.
`

    await writeFile(join(tempDir, 'models', 'business_V_0-2-5_NN.md'), modelA, 'utf-8')
    await writeFile(join(tempDir, 'models', 'procedures_V_0-1-0_NN.md'), modelB, 'utf-8')
    await writeFile(join(tempDir, 'subdomains', 'metrics_V_0-1-0_NN.md'), modelC, 'utf-8')
  })

  afterEach(async () => {
    if (tempDir && existsSync(tempDir)) {
      await rm(tempDir, { recursive: true, force: true })
    }
  })

  describe('programmatic runExportConsole API', () => {
    it('returns { exitCode, stdout, stderr, writtenFiles } without exiting the host process', async () => {
      const res = await runExportConsole([tempDir, '--all', '--no-open'], { open: false })
      assert.equal(res.exitCode, 0, res.stderr)
      assert.equal(typeof res.stdout, 'string')
      assert.equal(typeof res.stderr, 'string')
      assert.ok(Array.isArray(res.writtenFiles))
      assert.ok(res.writtenFiles.length >= 1, 'a successful export reports its written file(s)')
      assert.ok(
        res.writtenFiles.every((f) => existsSync(f)),
        'each writtenFiles entry exists on disk',
      )
    })

    it('reports invalid flags with a non-zero exit code instead of terminating', async () => {
      const res = await runExportConsole(['--domain', '--all'])
      assert.notEqual(res.exitCode, 0)
      assert.match(res.stderr, /Usage:|mutually|--domain/)
    })

    it('returns writtenFiles=[] for read-only commands', async () => {
      const res = await runExportConsole([tempDir, '--list', '--no-open'], { open: false })
      assert.equal(res.exitCode, 0, res.stderr)
      assert.deepEqual(res.writtenFiles, [])
    })
  })

  describe('Phase 1: Argument Parsing and Usage', () => {
    it('exits with code 2 when workspaceRoot is omitted', async () => {
      const res = await runCli([])
      assert.equal(res.code, 2)
      assert.match(res.stderr, /Usage:/)
    })

    it('CLI subprocess smoke: --list exits 0 through the real entry point', async () => {
      const res = await runCli([tempDir, '--list'], { subprocess: true })
      assert.equal(res.code, 0)
      assert.match(res.stdout, /\(3 models\)/)
    })

    it('CLI subprocess smoke: omitting the workspace root exits 2', async () => {
      const res = await runCli([], { subprocess: true })
      assert.equal(res.code, 2)
      assert.match(res.stderr, /Usage:/)
    })

    it('lists all Level 3 models with --list and does not create artifacts folder', async () => {
      const res = await runCli([tempDir, '--list'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /business_V_0-2-5_NN\.md/)
      assert.match(res.stdout, /procedures_V_0-1-0_NN\.md/)
      assert.match(res.stdout, /metrics_V_0-1-0_NN\.md/)
      assert.match(res.stdout, /\(3 models\)/)
      assert.equal(existsSync(join(tempDir, 'artifacts')), false)
    })

    it('lists every procedure document, wherever the domaiNN keeps it', async () => {
      await writeFile(
        join(tempDir, 'models', 'Workflows_procedures_NN.md'),
        `---
level: 3
parent_spec:
  name: "procedures_V_0-8-0"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Workflows"
---

# NN Procedure

## NN Procedure: Workflows
category:: transformation
summary:: Runs the import.

### NN Step: Step One
step_type:: task
Do the thing.
`,
        'utf-8',
      )
      await mkdir(join(tempDir, 'procedures'), { recursive: true })
      // A procedure document under procedures/ holds its own header: it is its own entry.
      await writeFile(
        join(tempDir, 'procedures', 'import_audio_procedures_NN.md'),
        `---
level: 3
parent_spec:
  name: "procedures_V_0-8-0"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Audio import"
---

# NN Procedure

## NN Procedure: Audio Import
summary:: Imports and transcribes audio.

### NN Step: Transcribe
step_type:: task
Transcribe it.
`,
        'utf-8',
      )
      const res = await runCli([tempDir, '--list'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /Workflows_procedures_NN\.md/)
      assert.match(res.stdout, /import_audio_procedures_NN\.md/)
      assert.match(res.stdout, /\(5 models\)/)
    })

    it('exits with code 1 when no models match filter and not in read-only mode', async () => {
      const res = await runCli([tempDir, 'nonexistent_pattern'])
      assert.equal(res.code, 1)
      assert.match(res.stderr, /No models selected/i)
    })
  })

  describe('Phase 2: SHA-256 Hashing, Metadata Injection & Status Engine', () => {
    it('injects meta.sha256 matching source model content into compiled HTML', async () => {
      const res = await runCli([tempDir, 'business'])
      assert.equal(res.code, 0)

      const htmlPath = consoleHtml(tempDir, 'business_V_0-2-5')
      assert.equal(existsSync(htmlPath), true)

      const htmlContent = await readFile(htmlPath, 'utf-8')
      const sourceContent = await readFile(
        join(tempDir, 'models', 'business_V_0-2-5_NN.md'),
        'utf-8',
      )
      const expectedHash = computeHash(sourceContent)

      const jsonMatch = modelSlotMatch(htmlContent)
      assert.ok(jsonMatch, 'nn-model script slot exists in HTML')

      const modelJson = JSON.parse(jsonMatch[1])
      assert.equal(modelJson.meta.models[0].filePath, 'models/business_V_0-2-5_NN.md')
      assert.equal(modelJson.meta.models[0].sha256, expectedHash)
      assert.equal(modelJson.meta.models[0].version, 'V_0-2-5')
      assert.deepEqual(modelJson.meta.consoleScope.models, ['business_V_0-2-5'])
      // The domain meta carries the shipped changes bluepriNNt version, so console exports stamp it.
      const changesSpec = await readFile(
        join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'changes', 'spec_NN.md'),
        'utf-8',
      )
      const shipped = changesSpec.match(/^blueprint_version:\s*"(V_[0-9-]+)"/m)
      assert.ok(shipped, 'changes spec declares blueprint_version')
      assert.equal(modelJson.meta.changesBlueprintVersion, shipped[1])
      assert.ok(modelJson.meta.consoleScope.label)
    })

    it('emits embedded model JSON verbatim when fields contain $-sequences', async () => {
      const res = await runCli([tempDir, 'business'])
      assert.equal(res.code, 0)

      const htmlPath = consoleHtml(tempDir, 'business_V_0-2-5')
      const htmlContent = await readFile(htmlPath, 'utf-8')
      const jsonMatch = modelSlotMatch(htmlContent)
      assert.ok(jsonMatch, 'nn-model script slot exists in HTML')

      const modelJson = JSON.parse(jsonMatch[1])
      const element = modelJson.elements.find((e) => e.fields.tagline)
      assert.ok(element, 'fixture element with $-sequence survived injection')
      assert.equal(element.fields.tagline, "They REJECTED $1M. Today They're Bankrupt")
    })

    it('embeds changeset lineage (element.history) from changes/*_changes_NN.md', async () => {
      await mkdir(join(tempDir, 'changes'), { recursive: true })
      await writeFile(
        join(tempDir, 'changes', 'business_reviewer_20260101T000000Z_changes_NN.md'),
        `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"
blueprint_version: "V_0-1-0"
status: applied
title: "Review"
author: "reviewer"
applied_at: "2026-01-01T00:00:00.000Z"
---

# NN index

* [[Change]]

# NN Change

## NN Change: fb-001
op:: comment
target:: Business Model@Enterprise Customer&tagline
notes:: "Please review the tagline"
`,
        'utf-8',
      )

      const res = await runCli([tempDir, 'business'])
      assert.equal(res.code, 0)
      const htmlContent = await readFile(consoleHtml(tempDir, 'business_V_0-2-5'), 'utf-8')
      const jsonMatch = modelSlotMatch(htmlContent)
      assert.ok(jsonMatch, 'nn-model slot exists')
      const modelJson = JSON.parse(jsonMatch[1])
      const element = modelJson.elements.find((e) => e.name === 'Enterprise Customer')
      assert.ok(element, 'fixture element exists')
      assert.deepEqual(element.changeRefs, [[0, 0]], 'the element points into the ledger')
      const entry = modelJson.changes[0].changes[0]
      assert.equal(entry.id, 'fb-001')
      assert.equal(entry.op, 'comment')
      assert.equal(modelJson.changes[0].author, 'reviewer')
      assert.equal(entry.notes, 'Please review the tagline')
    })

    it('reports status tags correctly with --status in read-only mode', async () => {
      // Initially all are uncompiled
      let res = await runCli([tempDir, '--status'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /business_V_0-2-5_NN\.md\s+\[uncompiled\]/)
      assert.match(res.stdout, /procedures_V_0-1-0_NN\.md\s+\[uncompiled\]/)
      assert.match(res.stdout, /metrics_V_0-1-0_NN\.md\s+\[uncompiled\]/)
      assert.equal(
        existsSync(join(tempDir, 'artifacts')),
        false,
        'Status check must not create artifacts dir',
      )

      // Compile business model
      const compileRes = await runCli([tempDir, 'business'])
      assert.equal(compileRes.code, 0)

      // Now business is fresh, others uncompiled
      res = await runCli([tempDir, '--status'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /business_V_0-2-5_NN\.md\s+\[fresh\]/)
      assert.match(res.stdout, /procedures_V_0-1-0_NN\.md\s+\[uncompiled\]/)

      // Modify business model without updating version -> stale
      const currentContent = await readFile(
        join(tempDir, 'models', 'business_V_0-2-5_NN.md'),
        'utf-8',
      )
      await writeFile(
        join(tempDir, 'models', 'business_V_0-2-5_NN.md'),
        currentContent + '\n## NN Stakeholders: Partner\n  slug:: partner\n  budget:: "$10k"\n',
        'utf-8',
      )

      res = await runCli([tempDir, '--status'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /business_V_0-2-5_NN\.md\s+\[stale\]/)

      // Bump version in model frontmatter without recompiling -> version_mismatch
      const modifiedContent = await readFile(
        join(tempDir, 'models', 'business_V_0-2-5_NN.md'),
        'utf-8',
      )
      const bumpedContent = modifiedContent.replace(
        'knowledge_version: "V_0-2-5"',
        'knowledge_version: "V_0-3-0"',
      )
      await writeFile(join(tempDir, 'models', 'business_V_0-2-5_NN.md'), bumpedContent, 'utf-8')

      res = await runCli([tempDir, '--status'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /business_V_0-2-5_NN\.md\s+\[version_mismatch\]/)
    })
  })

  describe('Phase 3: Tree Hierarchy Visualization & Selective Export', () => {
    it('renders hierarchical directory tree with --tree in read-only mode', async () => {
      const res = await runCli([tempDir, '--tree'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /models\//)
      assert.match(res.stdout, /subdomains\//)
      assert.match(res.stdout, /business_V_0-2-5_NN\.md/)
      assert.match(res.stdout, /\[uncompiled\]/)
      assert.equal(existsSync(join(tempDir, 'artifacts')), false)
    })

    it('exports one scoped console over every model with --all', async () => {
      const res = await runCli([tempDir, '--all'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /Exported 1 console artifact\(s\)/)

      const families = await readdir(join(tempDir, 'artifacts'))
      assert.deepEqual(families.length, 1, 'a single scoped console family')
      assert.match(families[0], /^business_V_0-2-5-plus2-[0-9a-f]{6}_console$/)
      const members = await readdir(join(tempDir, 'artifacts', families[0]))
      assert.equal(members.length, 1)
      const html = await readFile(join(tempDir, 'artifacts', families[0], members[0]), 'utf-8')
      const model = JSON.parse(modelSlotMatch(html)[1])
      assert.equal(model.meta.consoleScope.models.length, 3)
      assert.deepEqual(model.meta.models.map((m) => m.filePath).sort(), [
        'models/business_V_0-2-5_NN.md',
        'models/procedures_V_0-1-0_NN.md',
        'subdomains/metrics_V_0-1-0_NN.md',
      ])
    })

    it('exports only stale or uncompiled models with --stale', async () => {
      // Compile all models first
      await runCli([tempDir, '--all'])

      // Running --stale now should do nothing because all are fresh
      let res = await runCli([tempDir, '--stale'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /fresh|nothing to export/i)

      // Modify procedures model
      const procFile = join(tempDir, 'models', 'procedures_V_0-1-0_NN.md')
      const content = await readFile(procFile, 'utf-8')
      await writeFile(
        procFile,
        content + '\n## NN Procedure: Offboarding\n  slug:: offboarding\n',
        'utf-8',
      )

      // Now --stale should compile only procedures
      res = await runCli([tempDir, '--stale'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /procedures_V_0-1-0_console(?:_\d{8}T\d{6}Z(?:-\d+)?)?\.html/)
      assert.doesNotMatch(res.stdout, /business_V_0-2-5_console(?:_\d{8}T\d{6}Z(?:-\d+)?)?\.html/)
      assert.match(res.stdout, /Exported 1 console artifact\(s\)/)
    })

    it('filters models by pattern with --filter', async () => {
      const res = await runCli([tempDir, '--filter', 'metrics'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /metrics_V_0-1-0_console(?:_\d{8}T\d{6}Z(?:-\d+)?)?\.html/)
      assert.doesNotMatch(res.stdout, /business_V_0-2-5_console(?:_\d{8}T\d{6}Z(?:-\d+)?)?\.html/)
      assert.doesNotMatch(res.stdout, /procedures_V_0-1-0_console(?:_\d{8}T\d{6}Z(?:-\d+)?)?\.html/)
      assert.match(res.stdout, /Exported 1 console artifact\(s\)/)
    })
  })

  describe('Phase 4: Standalone exporter & CDN pin', () => {
    it('pins the runtime CDN to the vendored bundle version banner', async () => {
      const res = await runCli([tempDir, 'business'])
      assert.equal(res.code, 0)

      const htmlPath = consoleHtml(tempDir, 'business_V_0-2-5')
      const htmlContent = await readFile(htmlPath, 'utf-8')
      const configMatch = htmlContent.match(
        /<script type="application\/json" id="nn-config">([\s\S]*?)<\/script>/,
      )
      assert.ok(configMatch, 'nn-config slot exists in HTML')
      const config = JSON.parse(configMatch[1])

      const bundle = await readFile(
        resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console', 'nn-console.bundle.js'),
        'utf-8',
      )
      const version = bundle.match(/\bVersion (\d+\.\d+\.\d+)\./)[1]
      assert.equal(
        config.runtime.cdn,
        `https://cdn.jsdelivr.net/gh/cogNNitive/cogNNitive@nn-console-v${version}/iNNfo/specs/bluepriNNts/console/nn-console.bundle.js`,
      )
    })

    it('normalizes every console CDN ref in the output to the vendored bundle version', async () => {
      const res = await runCli([tempDir, 'business'])
      assert.equal(res.code, 0)

      const htmlPath = consoleHtml(tempDir, 'business_V_0-2-5')
      const htmlContent = await readFile(htmlPath, 'utf-8')

      const bundle = await readFile(
        resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console', 'nn-console.bundle.js'),
        'utf-8',
      )
      const version = bundle.match(/\bVersion (\d+\.\d+\.\d+)\./)[1]

      const refs = [...htmlContent.matchAll(/@nn-console-v(\d+\.\d+\.\d+)/g)].map((m) => m[1])
      assert.ok(refs.length > 0, 'console CDN ref(s) present in output')
      assert.deepEqual(
        [...new Set(refs)],
        [version],
        'every console CDN ref must match the vendored bundle version',
      )
    })

    it('runs standalone next to the console assets without scripts/lib or manifest', async () => {
      const repoRoot = resolve(here, '..')
      const toolsDir = join(tempDir, 'tools')
      const consoleDir = join(tempDir, 'iNNfo', 'specs', 'bluepriNNts', 'console')
      await mkdir(toolsDir, { recursive: true })
      await mkdir(consoleDir, { recursive: true })
      await copyFile(resolve(here, 'export-console.mjs'), join(toolsDir, 'export-console.mjs'))
      await copyFile(resolve(here, 'console-views.mjs'), join(toolsDir, 'console-views.mjs'))
      await copyExporterModules(toolsDir)
      for (const name of [
        'artifact_shell.html',
        'nn-console.bundle.js',
        'console-payload.generated.cjs',
        'nn-ui.css',
      ]) {
        await copyFile(
          join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console', name),
          join(consoleDir, name),
        )
      }
      assert.equal(existsSync(join(tempDir, 'manifest')), false)

      const { stdout } = await execFileAsync(
        process.execPath,
        [join(toolsDir, 'export-console.mjs'), tempDir, 'business', '--no-open'],
        { cwd: tempDir },
      )
      assert.match(stdout, /business_V_0-2-5_console(?:_\d{8}T\d{6}Z(?:-\d+)?)?\.html/)
      assert.equal(existsSync(consoleHtml(tempDir, 'business_V_0-2-5')), true)
    })

    it('resolves console assets from $INNFO_CONSOLE_DIR when no repo tree is present', async () => {
      const repoRoot = resolve(here, '..')
      const assetsDir = join(tempDir, 'installed-console')
      const toolsDir = join(tempDir, 'elsewhere', 'tools')
      await mkdir(assetsDir, { recursive: true })
      await mkdir(toolsDir, { recursive: true })
      await copyFile(resolve(here, 'export-console.mjs'), join(toolsDir, 'export-console.mjs'))
      await copyFile(resolve(here, 'console-views.mjs'), join(toolsDir, 'console-views.mjs'))
      await copyExporterModules(toolsDir)
      for (const name of [
        'artifact_shell.html',
        'nn-console.bundle.js',
        'console-payload.generated.cjs',
        'nn-ui.css',
      ]) {
        await copyFile(
          join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console', name),
          join(assetsDir, name),
        )
      }

      const { stdout } = await execFileAsync(
        process.execPath,
        [join(toolsDir, 'export-console.mjs'), tempDir, 'business', '--no-open'],
        { cwd: tempDir, env: { ...process.env, INNFO_CONSOLE_DIR: assetsDir } },
      )
      assert.match(stdout, /business_V_0-2-5_console(?:_\d{8}T\d{6}Z(?:-\d+)?)?\.html/)
      assert.equal(existsSync(consoleHtml(tempDir, 'business_V_0-2-5')), true)
    })
  })

  describe('distributed exporter set', () => {
    // The installer places every manifest console_assets file flat, by basename, in one
    // folder (skills-commands installConsoleAssetAtCommit). Rebuild exactly that.
    const manifestConsoleFiles = () => {
      const yaml = readFileSync(resolve(here, '..', 'manifest', 'source.yaml'), 'utf-8')
      const block = yaml.split('\nconsole_assets:\n')[1].split(/\n\S/)[0]
      return [...block.matchAll(/^\s+file:\s*(\S+)\s*$/gm)].map((m) => m[1])
    }
    const install = async (dir, { skip = [] } = {}) => {
      await mkdir(dir, { recursive: true })
      for (const rel of manifestConsoleFiles()) {
        if (skip.includes(basename(rel))) continue
        await copyFile(resolve(here, '..', rel), join(dir, basename(rel)))
      }
    }
    const runInstalled = (dir, args, env = {}) =>
      execFileAsync(
        process.execPath,
        [join(dir, 'export-console.mjs'), tempDir, ...args, '--no-open'],
        {
          cwd: tempDir,
          env: { ...process.env, INNFO_CONSOLE_DIR: dir, ...env },
        },
      )
    const VIEW = (title) =>
      `registerView({ title: '${title}', icon: 'layout', order: 1, kind: 'readonly', mount() {} })\n`
    const METRICS_MODEL =
      '---\ntitle: "M"\nlevel: 3\nparent_spec:\n  name: "metrics_V_0-4-1"\n---\n\n# NN Item\n## NN Item: A\n  slug:: a\n  name:: "A"\n'
    const putView = async (dir, slug, title) => {
      await mkdir(dir, { recursive: true })
      await writeFile(join(dir, slug + '.js'), VIEW(title), 'utf-8')
    }
    const viewsOf = (packagesRoot) => join(packagesRoot, 'metrics', 'assets')
    const setUpViews = async (packagesRoot) => {
      await writeFile(join(tempDir, 'models', 'm_V_1-0-0_NN.md'), METRICS_MODEL, 'utf-8')
      await putView(join(tempDir, 'consoles', 'views'), 'pipeline', 'Pipeline')
      if (packagesRoot) await putView(viewsOf(packagesRoot), 'console-view-timeline', 'Timeline')
    }
    const domainHtml = () => readFile(join(tempDir, 'domaiNN_console.html'), 'utf-8')
    const assertWholeConsole = async (html) => {
      const bundle = await readFile(
        resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console', 'nn-console.bundle.js'),
        'utf-8',
      )
      const banner = bundle.match(/nn-console\.bundle\.js — single-file console runtime/)[0]
      assert.equal(html.split(banner).length - 1, 1, 'bundle inlined once')
      assert.match(html, /<style>[\s\S]*--nn-bg[\s\S]*<\/style>/, 'css inlined')
      assert.ok(
        html.includes(
          'data-nn-view="pipeline" data-nn-view-source="domaiNN:consoles/views/pipeline.js"',
        ),
        'domain view present',
      )
    }
    const failure = async (promise) => {
      try {
        await promise
      } catch (err) {
        return err
      }
      assert.fail('expected the exporter to exit non-zero')
    }

    it('lists the exporter, its view lib and the assets --domain reads in the manifest', () => {
      const names = manifestConsoleFiles().map((f) => basename(f))
      for (const need of [
        'export-console.mjs',
        'console-views.mjs',
        'nn-ui.css',
        'console-payload.generated.cjs',
        'nn-console.bundle.js',
        'artifact_shell.html',
      ]) {
        assert.ok(names.includes(need), need + ' must be a console_assets entry')
      }
    })

    it('runs --domain from an installed set alone, with no repo tree around it', async () => {
      const dir = join(tempDir, 'installed')
      await install(dir)
      const emptyHome = join(tempDir, 'empty-home')
      await mkdir(emptyHome)
      const { stdout } = await runInstalled(dir, ['--domain'], {
        HOME: emptyHome,
        USERPROFILE: emptyHome,
      })
      assert.match(stdout, /domaiNN_console\.html/)
      const html = await readFile(join(tempDir, 'domaiNN_console.html'), 'utf-8')
      assert.equal(/<script[^>]*\ssrc=/.test(html), false, 'self-contained')
      const meta = JSON.parse(modelSlotMatch(html)[1]).meta
      assert.ok(meta.preflight.items.some((item) => item.status === 'unavailable'))
    })

    it('inlines the bundle, the CSS and a domain-local view from an installed set', async () => {
      const dir = join(tempDir, 'installed')
      await install(dir)
      await setUpViews(null)
      await runInstalled(dir, ['--domain'], { INNFO_BLUEPRINTS_DIR: join(tempDir, 'no-packages') })
      await assertWholeConsole(await domainHtml())
    })

    it('resolves bluepriNNt views from INNFO_BLUEPRINTS_DIR for an installed set', async () => {
      const dir = join(tempDir, 'installed')
      const packages = join(tempDir, 'packages')
      await install(dir)
      await setUpViews(packages)
      const { stderr } = await runInstalled(dir, ['--domain'], { INNFO_BLUEPRINTS_DIR: packages })
      const html = await domainHtml()
      await assertWholeConsole(html)
      assert.ok(
        html.includes(
          'data-nn-view="timeline" data-nn-view-source="bluepriNNt:metrics/assets/console-view-timeline.js"',
        ),
      )
      assert.doesNotMatch(stderr, /no bluepriNNt package/)
    })

    it('looks for installed bluepriNNt packages in ~/.agents/bluepriNNts by default', async () => {
      const dir = join(tempDir, 'installed')
      const home = join(tempDir, 'home')
      await install(dir)
      await setUpViews(join(home, '.agents', 'bluepriNNts'))
      await runInstalled(dir, ['--domain'], {
        HOME: home,
        USERPROFILE: home,
        INNFO_BLUEPRINTS_DIR: '',
      })
      assert.ok((await domainHtml()).includes('data-nn-view="timeline"'))
    })

    it('warns on stderr, and still exports, when the bluepriNNt package cannot be found', async () => {
      const dir = join(tempDir, 'installed')
      await install(dir)
      await setUpViews(null)
      const packages = join(tempDir, 'empty-packages')
      const { stderr } = await runInstalled(dir, ['--domain'], { INNFO_BLUEPRINTS_DIR: packages })
      assert.match(
        stderr,
        /WARNING: \[export-console\] no bluepriNNt package for "metrics_V_0-4-1"/,
      )
      assert.ok(stderr.includes(join(packages, 'metrics')))
      await assertWholeConsole(await domainHtml())
    })

    it('fails with a clear message when the view lib is not next to the exporter', async () => {
      const dir = join(tempDir, 'installed')
      await install(dir, { skip: ['console-views.mjs'] })
      const err = await failure(runInstalled(dir, ['--domain']))
      assert.notEqual(err.code, 0)
      assert.match(err.stderr, /console-views\.mjs must sit next to this script/)
      assert.equal(existsSync(join(tempDir, 'domaiNN_console.html')), false)
    })

    it('does not turn a missing module inside the lib into the "lib absent" message', async () => {
      const dir = join(tempDir, 'installed')
      await install(dir)
      const lib = join(dir, 'console-views.mjs')
      await writeFile(lib, "import './not-there.mjs'\n" + (await readFile(lib, 'utf-8')), 'utf-8')
      const err = await failure(runInstalled(dir, ['--domain']))
      assert.match(err.stderr, /not-there\.mjs/)
      assert.doesNotMatch(err.stderr, /next to this script/)
    })

    it('exports a scoped console over one model from an installed set', async () => {
      const dir = join(tempDir, 'installed')
      await install(dir)
      await runInstalled(dir, ['business'])
      const html = await readFile(consoleHtml(tempDir, 'business_V_0-2-5'), 'utf-8')
      const model = JSON.parse(modelSlotMatch(html)[1])
      assert.deepEqual(model.meta.consoleScope.models, ['business_V_0-2-5'])
    })
  })

  describe('Phase 6: Write-once exports', () => {
    const sha = async (file) => computeHash(await readFile(file, 'utf-8'))
    const tree = async (root) => {
      const out = []
      const walk = async (dir) => {
        for (const e of await readdir(dir, { withFileTypes: true })) {
          const p = join(dir, e.name)
          if (e.isDirectory()) await walk(p)
          else out.push(`${relative(root, p).replace(/\\/g, '/')}:${await sha(p)}`)
        }
      }
      await walk(join(root, 'artifacts'))
      return out.sort()
    }

    it('writes nothing new when run twice on unchanged input', async () => {
      assert.equal((await runCli([tempDir, '--all'])).code, 0)
      const first = await tree(tempDir)
      const again = await runCli([tempDir, '--all'])
      assert.equal(again.code, 0)
      assert.match(again.stdout, /Exported 0 console artifact\(s\)/)
      assert.deepEqual(await tree(tempDir), first)
      const families = await readdir(join(tempDir, 'artifacts'))
      assert.equal(families.length, 1)
      assert.equal((await readdir(join(tempDir, 'artifacts', families[0]))).length, 1)
    })

    it('overwrites the stable console for a changed model and writes no stamped file', async () => {
      await runCli([tempDir, 'business'])
      // Compile the rest so only the edited model is stale afterwards.
      await runCli([tempDir, '--all'])
      const stable = join(
        tempDir,
        'artifacts',
        'business_V_0-2-5_console',
        'business_V_0-2-5_console.html',
      )
      assert.equal(existsSync(stable), true)
      const before = await sha(stable)

      const file = join(tempDir, 'models', 'business_V_0-2-5_NN.md')
      await writeFile(
        file,
        (await readFile(file, 'utf-8')) +
          '\n## NN Stakeholders: Partner\n  slug:: partner\n  budget:: "$10k"\n',
        'utf-8',
      )
      const res = await runCli([tempDir, '--stale'])
      assert.equal(res.code, 0)

      assert.notEqual(await sha(stable), before, 'the stable file now holds the new console')
      const members = consoleMembers(tempDir, 'business_V_0-2-5')
      assert.deepEqual(
        members.map((m) => basename(m)),
        ['business_V_0-2-5_console.html'],
      )
      const dirFiles = await readdir(join(tempDir, 'artifacts', 'business_V_0-2-5_console'))
      assert.deepEqual(
        dirFiles,
        ['business_V_0-2-5_console.html'],
        'no stamped console, bundle or tmp file',
      )
      const html = await readFile(stable, 'utf-8')
      const meta = JSON.parse(modelSlotMatch(html)[1]).meta
      assert.equal(meta.models[0].sha256, computeHash(await readFile(file, 'utf-8')))
    })

    it('embeds per-model meta.sources from the core payload builder', async () => {
      await runCli([tempDir, 'business'])
      const html = await readFile(consoleHtml(tempDir, 'business_V_0-2-5'), 'utf-8')
      const meta = JSON.parse(modelSlotMatch(html)[1]).meta
      const sources = meta.models[0].sources
      assert.ok(Array.isArray(sources) && sources.length > 0)
      assert.ok(sources[0].endsWith('business_V_0-2-5_NN.md'))
    })

    it('inlines the bundle instead of vendoring a sibling file', async () => {
      await runCli([tempDir, 'business'])
      const html = await readFile(consoleHtml(tempDir, 'business_V_0-2-5'), 'utf-8')
      assert.equal(existsSync(consoleBundle(tempDir, 'business_V_0-2-5')), false)
      assert.ok(html.includes('single-file console runtime'), 'bundle inlined into the HTML')
      assert.equal(/<script[^>]*\ssrc=/.test(html), false, 'no external script tag')
    })
  })

  describe('Phase 6b: shared writeConsole, opening and domain freshness', () => {
    const load = async () => import(pathToFileURL(scriptPath).href)
    const sha = async (file) => computeHash(await readFile(file, 'utf-8'))
    const failingLauncher = () => {
      throw new Error('a test must never open a browser')
    }

    it('embeds a local diagnostics snapshot and refreshes it on export', async () => {
      await mkdir(join(tempDir, 'sources', 'import'), { recursive: true })
      const source = join(tempDir, 'sources', 'import', 'unprocessed.txt')
      await writeFile(source, 'unprocessed')
      const first = await writeConsole({ rootDir: tempDir, open: false })
      const meta = JSON.parse(modelSlotMatch(await readFile(first.path, 'utf8'))[1]).meta
      assert.equal(meta.preflight.scope, 'local-snapshot')
      assert.ok(meta.preflight.items.some((item) => item.status === 'unnormalized'))
      assert.equal(await readFile(source, 'utf8'), 'unprocessed')
      await rm(source)
      const second = await writeConsole({ rootDir: tempDir, open: false })
      const next = JSON.parse(modelSlotMatch(await readFile(second.path, 'utf8'))[1]).meta
      assert.ok(!next.preflight.items.some((item) => item.status === 'unnormalized'))
    })

    it('does not expose local diagnostics in delivery output', async () => {
      await mkdir(join(tempDir, 'sources', 'import'), { recursive: true })
      await writeFile(join(tempDir, 'sources', 'import', 'private.txt'), 'private')
      const result = await writeConsole({
        rootDir: tempDir,
        scope: 'domain',
        stagingDir: join(tempDir, 'staging'),
        open: false,
      })
      const meta = JSON.parse(modelSlotMatch(await readFile(result.path, 'utf8'))[1]).meta
      assert.equal(meta.preflight, undefined)
    })

    it('importing the module has no side effect and exposes writeConsole', async () => {
      const mod = await load()
      assert.equal(typeof mod.writeConsole, 'function')
      assert.equal(typeof mod.openCommandFor, 'function')
      assert.equal(existsSync(join(tempDir, 'artifacts')), false)
    })

    it('writes exactly the path consoleOutputPath reports, then reports unchanged', async () => {
      const { writeConsole } = await load()
      const scope = { model: 'business_V_0-2-5' }
      const first = await writeConsole({
        rootDir: tempDir,
        scope,
        open: false,
        launcher: failingLauncher,
      })
      assert.equal(first.status, 'written')
      assert.equal(
        first.relativePath,
        'artifacts/business_V_0-2-5_console/business_V_0-2-5_console.html',
      )
      assert.equal(existsSync(first.path), true)
      assert.equal(first.opened, false)
      const [versions] = Object.values(first.knowledgeVersions)
      assert.equal(versions.knowledge_version, 'V_0-2-5')
      assert.equal(versions.sha256.length, 64)

      const before = await sha(first.path)
      const second = await writeConsole({ rootDir: tempDir, scope, open: false })
      assert.equal(second.status, 'unchanged')
      assert.equal(await sha(second.path), before)
    })

    it('writes the domain console at the domain root', async () => {
      const { writeConsole } = await load()
      const res = await writeConsole({ rootDir: tempDir, open: false })
      assert.equal(res.relativePath, 'domaiNN_console.html')
      assert.equal(res.path, join(tempDir, 'domaiNN_console.html'))
      assert.equal(existsSync(join(tempDir, 'domaiNN_console.html.tmp')), false)
    })

    it('rejects an unknown model scope with a stable code', async () => {
      const { writeConsole } = await load()
      await assert.rejects(
        () => writeConsole({ rootDir: tempDir, scope: { model: 'nope' }, open: false }),
        (err) => /** @type {{ code?: string }} */ (err).code === 'MODEL_NOT_FOUND',
      )
    })

    it('a scope object selects models, marks read-only and pins outFile', async () => {
      const { writeConsole } = await load()
      const res = await writeConsole({
        rootDir: tempDir,
        scope: {
          models: ['business_V_0-2-5'],
          readOnly: true,
          outFile: 'deliveries/v1/probe_delivery.html',
        },
        open: false,
      })
      assert.equal(res.relativePath, 'deliveries/v1/probe_delivery.html')
      assert.equal(existsSync(res.path), true)
      const html = withDecodedModel(await readFile(res.path, 'utf-8'))
      assert.match(html, /"readOnly":true/)
      assert.match(html, /"models":\["business_V_0-2-5"\]/)
    })

    it('writes into staging directory while relativePath is the final delivery path', async () => {
      const { writeConsole } = await load()
      const stagingDir = join(tempDir, 'staging_tmp')
      await mkdir(stagingDir, { recursive: true })
      const res = await writeConsole({
        rootDir: tempDir,
        stagingDir,
        scope: {
          models: ['business_V_0-2-5'],
          readOnly: true,
          outFile: 'deliveries/v1/probe_delivery.html',
        },
        open: false,
      })
      assert.equal(res.status, 'written')
      assert.equal(res.relativePath, 'deliveries/v1/probe_delivery.html')
      assert.equal(res.path, join(stagingDir, 'probe_delivery.html'))
      assert.equal(existsSync(res.path), true)
    })

    it('refuses to replace an existing delivery console', async () => {
      const { writeConsole } = await load()
      const finalDir = join(tempDir, 'deliveries', 'v1')
      await mkdir(finalDir, { recursive: true })
      await writeFile(join(finalDir, 'probe_delivery.html'), 'existing', 'utf8')
      const res = await writeConsole({
        rootDir: tempDir,
        scope: {
          models: ['business_V_0-2-5'],
          readOnly: true,
          outFile: 'deliveries/v1/probe_delivery.html',
        },
        open: false,
      })
      assert.equal(res.status, 'error')
      assert.match(res.error, /already exists/i)
      assert.equal(await readFile(join(finalDir, 'probe_delivery.html'), 'utf8'), 'existing')
    })

    it('an outFile outside the domain is refused', async () => {
      const { writeConsole } = await load()
      await assert.rejects(
        () =>
          writeConsole({
            rootDir: tempDir,
            scope: { models: ['business_V_0-2-5'], outFile: '../escape.html' },
            open: false,
          }),
        (err) => /** @type {{ code?: string }} */ (err).code === 'OUTFILE_INVALID',
      )
    })

    it('open: false never calls the launcher', async () => {
      const { writeConsole } = await load()
      const calls = []
      const res = await writeConsole({
        rootDir: tempDir,
        open: false,
        launcher: (...a) => calls.push(a),
      })
      assert.deepEqual(calls, [])
      assert.equal(res.opened, false)
      assert.equal(res.openError, undefined)
    })

    it('a throwing launcher yields opened: false + openError with the file written', async () => {
      const { writeConsole } = await load()
      const res = await writeConsole({
        rootDir: tempDir,
        open: true,
        launcher: () => {
          throw new Error('no browser here')
        },
      })
      assert.equal(res.status, 'written')
      assert.equal(existsSync(res.path), true)
      assert.equal(res.opened, false)
      assert.match(res.openError, /no browser here/)
    })

    it('hands the platform opener the absolute console path', async () => {
      const { writeConsole } = await load()
      for (const [platform, command, lead] of [
        ['darwin', 'open', []],
        ['linux', 'xdg-open', []],
        ['win32', 'rundll32', ['url.dll,FileProtocolHandler']],
      ]) {
        const calls = []
        const res = await writeConsole({
          rootDir: tempDir,
          open: true,
          openCooldownMinutes: 0,
          platform,
          launcher: (c, a) => calls.push([c, a]),
        })
        assert.equal(res.opened, true)
        assert.deepEqual(calls, [[command, [...lead, res.path]]])
      }
    })

    it('opens one tab per console inside the coalescing window and reports alreadyOpen after that', async () => {
      const { writeConsole } = await load()
      const calls = []
      const launcher = (c, a) => calls.push([c, a])
      const first = await writeConsole({ rootDir: tempDir, open: true, launcher })
      assert.equal(first.opened, true)
      assert.equal(first.alreadyOpen, undefined)
      const second = await writeConsole({ rootDir: tempDir, open: true, launcher })
      // The console is rewritten in place, so the tab already showing it only needs a
      // reload; a second launch would add another heavyweight copy of the same document.
      assert.equal(second.opened, false)
      assert.equal(second.alreadyOpen, true)
      assert.equal(calls.length, 1)
    })

    it('openCooldownMinutes: 0 disables the coalescing', async () => {
      const { writeConsole } = await load()
      const calls = []
      const launcher = (c, a) => calls.push([c, a])
      await writeConsole({ rootDir: tempDir, open: true, openCooldownMinutes: 0, launcher })
      const again = await writeConsole({
        rootDir: tempDir,
        open: true,
        openCooldownMinutes: 0,
        launcher,
      })
      assert.equal(again.opened, true)
      assert.equal(calls.length, 2)
    })

    it('a different console path is not suppressed by another console marker', async () => {
      const { writeConsole } = await load()
      const calls = []
      const launcher = (c, a) => calls.push([c, a])
      await writeConsole({ rootDir: tempDir, open: true, launcher })
      const other = await mkdtemp(join(tmpdir(), 'nn-console-other-'))
      await cp(tempDir, other, { recursive: true })
      const res = await writeConsole({ rootDir: other, open: true, launcher })
      assert.equal(res.opened, true)
      assert.equal(calls.length, 2)
    })

    it('refuses to open a win32 path containing shell-significant characters', async () => {
      const { writeConsole } = await load()
      const risky = await mkdtemp(join(tmpdir(), 'nn-export-amp&'))
      try {
        await cp(tempDir, risky, { recursive: true })
        const calls = []
        const res = await writeConsole({
          rootDir: risky,
          open: true,
          platform: 'win32',
          launcher: (c, a) => calls.push([c, a]),
        })
        assert.equal(res.opened, false)
        assert.match(res.openError, /shell-significant/)
        assert.deepEqual(calls, [])
      } finally {
        await rm(risky, { recursive: true, force: true })
      }
    })

    it('reports an unsupported platform as not opened without throwing', async () => {
      const { writeConsole } = await load()
      const res = await writeConsole({
        rootDir: tempDir,
        open: true,
        platform: 'plan9',
        launcher: failingLauncher,
      })
      assert.equal(res.opened, false)
      assert.match(res.openError, /not supported/)
    })

    it('--status reports the domain console fresh, then stale after a model change', async () => {
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const fresh = await runCli([tempDir, '--status'])
      assert.match(fresh.stdout, /domaiNN_console[.]html \[fresh\]/)

      const file = join(tempDir, 'models', 'business_V_0-2-5_NN.md')
      await writeFile(
        file,
        (await readFile(file, 'utf-8')) + '\n## NN Stakeholders: Late\n  slug:: late\n',
        'utf-8',
      )
      const stale = await runCli([tempDir, '--status'])
      assert.match(stale.stdout, /domaiNN_console[.]html \[stale\]/)
    })

    const statusChangeset = (id, status) => `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"
blueprint_version: "V_0-1-0"
status: ${status}
title: "Review ${id}"
author: "reviewer"
---

# NN index

* [[Change]]

# NN Change

## NN Change: ${id}
op:: comment
target:: Business Model@Enterprise Customer&tagline
notes:: "Please review the tagline"
`

    it('--status reports the domain console stale after a changeset that touches no model (#749)', async () => {
      await mkdir(join(tempDir, 'changes'), { recursive: true })
      await writeFile(
        join(tempDir, 'changes', 'business_reviewer_20260101T000000Z_changes_NN.md'),
        statusChangeset('fb-001', 'applied'),
        'utf-8',
      )
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      assert.match((await runCli([tempDir, '--status'])).stdout, /domaiNN_console[.]html \[fresh\]/)

      await writeFile(
        join(tempDir, 'changes', 'business_reviewer_20260102T000000Z_changes_NN.md'),
        statusChangeset('fb-002', 'proposed'),
        'utf-8',
      )
      const stale = await runCli([tempDir, '--status'])
      assert.match(stale.stdout, /domaiNN_console[.]html \[stale\]/)
      assert.match(
        stale.stdout,
        /business_V_0-2-5_NN[.]md \[fresh\]/,
        'the models themselves did not change',
      )
    })

    it('--status with changesets stays fresh after export and goes stale after a model change', async () => {
      await mkdir(join(tempDir, 'changes'), { recursive: true })
      await writeFile(
        join(tempDir, 'changes', 'business_reviewer_20260101T000000Z_changes_NN.md'),
        statusChangeset('fb-001', 'applied'),
        'utf-8',
      )
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      assert.match((await runCli([tempDir, '--status'])).stdout, /domaiNN_console[.]html \[fresh\]/)

      const file = join(tempDir, 'models', 'business_V_0-2-5_NN.md')
      await writeFile(
        file,
        (await readFile(file, 'utf-8')) + '\n## NN Stakeholders: Late\n  slug:: late\n',
        'utf-8',
      )
      assert.match((await runCli([tempDir, '--status'])).stdout, /domaiNN_console[.]html \[stale\]/)
    })

    it('--status reports an absent domain console as uncompiled', async () => {
      const res = await runCli([tempDir, '--status'])
      assert.match(res.stdout, /domaiNN_console[.]html \[uncompiled\]/)
    })

    it('--status and --tree read the stable per-model console', async () => {
      assert.equal((await runCli([tempDir, 'business'])).code, 0)
      const status = await runCli([tempDir, '--status'])
      assert.match(status.stdout, /business_V_0-2-5_NN[.]md \[fresh\]/)
      const tree = await runCli([tempDir, '--tree'])
      assert.equal(tree.code, 0)
      assert.match(
        tree.stdout,
        /artifacts[/]business_V_0-2-5_console[/]business_V_0-2-5_console[.]html/,
      )
    })
  })

  describe('Phase 7: domain identity', () => {
    const LINKED = (extra = '') => `---
title: "Linked"
knowledge_version: "V_0-1-0"
level: 3
---

# NN Item
## NN Item: Alpha
  slug:: alpha
  related:: [[Beta]]${extra}

## NN Item: Beta
  slug:: beta
  note:: "b"
`
    const exportDomain = async () => {
      const res = await runCli([tempDir, '--domain'])
      assert.equal(res.code, 0, res.stderr)
      const html = await readFile(join(tempDir, 'domaiNN_console.html'), 'utf-8')
      return JSON.parse(modelSlotMatch(html)[1])
    }

    it('qualifies element ids with the model id and remaps relations to them', async () => {
      await writeFile(join(tempDir, 'models', 'linked_V_0-1-0_NN.md'), LINKED(), 'utf-8')
      const model = await exportDomain()
      const ids = model.elements.map((e) => e.id)
      assert.equal(new Set(ids).size, ids.length, 'ids are unique across the domain')
      for (const e of model.elements) assert.ok(e.id.startsWith(`${e.modelId}@`), e.id)

      const alpha = model.elements.find((e) => e.name === 'Alpha')
      const beta = model.elements.find((e) => e.name === 'Beta')
      assert.ok(alpha.slug && beta.slug, 'elements carry the engine slug')
      assert.equal(alpha.relations[0].target, beta.id)
    })

    it('emits no fake domain version and keeps the draft store key stable', async () => {
      const file = join(tempDir, 'models', 'linked_V_0-1-0_NN.md')
      await writeFile(file, LINKED(), 'utf-8')
      const first = (await exportDomain()).meta
      assert.equal(first.modelVersion, undefined, 'no fabricated domain version')
      assert.ok(Array.isArray(first.models), 'models[] carries the real per-model meta')
      const linked = first.models.find((m) => m.filePath === 'models/linked_V_0-1-0_NN.md')
      assert.ok(linked, 'models[] carries the exported model')
      assert.equal(linked.version, 'V_0-1-0')
      assert.match(linked.sha256, /^[0-9a-f]{64}$/)

      await writeFile(file, LINKED('\n  extra:: "changed"'), 'utf-8')
      const edited = (await exportDomain()).meta
      assert.equal(edited.domainId, first.domainId, 'drafts must survive an edit')
      assert.match(edited.domainId, /-[0-9a-f]{8}$/)
    })
  })

  describe('Phase 5: Matrix serialization', () => {
    // Two ordinary `# NN matrices:` tables plus one special `item-markers matrix`
    // (which the parser folds into model-level markers, not a matrix).
    const matrixModel = `---
title: "Matrix Model"
knowledge_version: "V_0-1-0"
level: 3
---

# NN Metrics
## NN Metrics: Payback capex
slug:: payback-capex
metricValue:: 56

# NN matrices: metrics-dependencies matrix
| Metrics \\ Metrics | Flujo acumulado | Payback capex |
| :--- | :---: | :---: |
| Flujo acumulado | - | DependsOn |
| Payback capex | DependsOn | - |

# NN matrices: scenario matrix
| Scenario \\ Metric | Base | Stress |
| :--- | :---: | :---: |
| Base-Balance | 1 | - |
| Stress-Balance | - | 1 |
`

    beforeEach(async () => {
      await writeFile(join(tempDir, 'models', 'matrix_V_0-1-0_NN.md'), matrixModel, 'utf-8')
    })

    it('serializes ordinary `# NN matrices:` sections into model.matrices for the viewer', async () => {
      const res = await runCli([tempDir, 'matrix_V_0-1-0'])
      assert.equal(res.code, 0)

      const htmlPath = consoleHtml(tempDir, 'matrix_V_0-1-0')
      const htmlContent = await readFile(htmlPath, 'utf-8')
      const modelJson = JSON.parse(modelSlotMatch(htmlContent)[1])

      assert.equal(modelJson.matrices.length, 2, 'both ordinary matrices serialized')
      const deps = modelJson.matrices.find((m) => m.name === 'metrics-dependencies matrix')
      assert.ok(deps, 'metrics-dependencies matrix present')
      assert.deepEqual(deps.rows, ['Flujo acumulado', 'Payback capex'])
      assert.deepEqual(deps.cols, ['Flujo acumulado', 'Payback capex'])
      assert.equal(deps.cells['Payback capex']['Flujo acumulado'], 'DependsOn')

      const scenario = modelJson.matrices.find((m) => m.name === 'scenario matrix')
      assert.ok(scenario, 'scenario matrix present')
      assert.deepEqual(scenario.rows, ['Base-Balance', 'Stress-Balance'])
      assert.deepEqual(scenario.cols, ['Base', 'Stress'])
      assert.equal(scenario.cells['Base-Balance']['Base'], '1')
    })
  })

  describe('Phase 8: Declared field definitions in schema slot and element inheritance', () => {
    it('aggregates declared field definitions in nn-schema slot and element fields in nn-model slot', async () => {
      const docWithTags = `---
title: "Goals Model"
knowledge_version: "V_1-0-0"
level: 3
parent_spec:
  name: "projects_V_0-3-1"
---

# NN Projects
tags:: [core]

## NN Projects: Alpha
slug:: alpha
tags:: [ai]
health:: critical
`
      await writeFile(join(tempDir, 'models', 'goals_V_1-0-0_NN.md'), docWithTags, 'utf-8')

      const res = await runCli([tempDir, '--domain'])
      assert.equal(res.code, 0)

      const html = await readFile(join(tempDir, 'domaiNN_console.html'), 'utf-8')
      const schemaMatch = html.match(
        /<script type="application\/json" id="nn-schema">([\s\S]*?)<\/script>/,
      )
      assert.ok(schemaMatch, 'nn-schema script tag found')
      const schemaJson = JSON.parse(schemaMatch[1])
      assert.ok(Array.isArray(schemaJson.fields), 'schema.fields is an array')

      const modelMatch = modelSlotMatch(html)
      assert.ok(modelMatch, 'nn-model script tag found')
      const modelJson = JSON.parse(modelMatch[1])
      assert.ok(Array.isArray(modelJson.elements), 'model.elements is an array')

      const alpha = modelJson.elements.find((e) => e.name === 'Alpha' || e.id?.endsWith('alpha'))
      assert.ok(alpha, 'element Alpha found in model')
      assert.deepEqual(alpha.fields.tags, ['ai'], 'own tags in fields.tags')
      assert.equal(alpha.fields.health, 'critical', 'own health in fields.health')
    })
  })

  describe('batch b10g2: export-console hygiene', () => {
    /** The fixture models as `writeConsole` sees them, in the order given. */
    const modelsIn = async (rels) => {
      const models = []
      for (const rel of rels) {
        const filePath = join(tempDir, ...rel.split('/'))
        const content = await readFile(filePath, 'utf-8')
        const title = content.match(/^title:\s*"([^"]*)"/m)?.[1] ?? ''
        const version = content.match(/^knowledge_version:\s*"([^"]*)"/m)?.[1] ?? ''
        models.push({
          filePath,
          name: basename(filePath).replace(/\.md$/, '').replace(/_NN$/, ''),
          content,
          fm: { title, knowledge_version: version },
        })
      }
      return models
    }
    const SORTED = [
      'models/business_V_0-2-5_NN.md',
      'models/procedures_V_0-1-0_NN.md',
      'subdomains/metrics_V_0-1-0_NN.md',
    ]
    const exportSelection = (models) =>
      writeConsole({
        rootDir: tempDir,
        // The same three models named by stem, whatever order they arrive in.
        scope: { models: ['business_V_0-2-5', 'procedures_V_0-1-0', 'metrics_V_0-1-0'] },
        models,
        open: false,
      })

    it('keeps the scope key stable when the model list is reordered (d14)', async () => {
      const first = await exportSelection(await modelsIn(SORTED))
      const reversed = await exportSelection(await modelsIn([...SORTED].reverse()))

      assert.equal(
        reversed.relativePath,
        first.relativePath,
        'the same models must land in one scope family whatever order they are listed in',
      )
      assert.match(first.relativePath, /^artifacts\/business_V_0-2-5-plus2-[0-9a-f]{6}_console\//)
    })

    const CHANGESET_FRONTMATTER = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://example.test/changes/spec_NN.md"
blueprint_version: "V_0-1-0"
status: applied
title: "Review"
author: "reviewer"
applied_at: "2026-01-01T00:00:00.000Z"
---

# NN Change
`
    const changeBlock = (id, target) =>
      `\n## NN Change: ${id}\nop:: comment\ntarget:: ${target}\nnotes:: "n"\n`
    const CHANGESET = (id, target) => CHANGESET_FRONTMATTER + changeBlock(id, target)
    const writeChangeset = async (name, body) => {
      await mkdir(join(tempDir, 'changes'), { recursive: true })
      await writeFile(join(tempDir, 'changes', name), body, 'utf-8')
    }
    const exportDomainSlot = async () => {
      const res = await runCli([tempDir, '--domain'])
      assert.equal(res.code, 0, res.stderr)
      const html = await readFile(join(tempDir, 'domaiNN_console.html'), 'utf-8')
      return JSON.parse(modelSlotMatch(html)[1])
    }

    it('orders changesets by code unit, exactly like the views lib (d16)', async () => {
      const paths = [
        'changes/Business_reviewer_20260101T000000Z_changes_NN.md',
        'changes/audit_reviewer_20260101T000000Z_changes_NN.md',
      ]
      const change = 'business_V_0-2-5@Enterprise Customer'
      await writeChangeset(
        'Business_reviewer_20260101T000000Z_changes_NN.md',
        CHANGESET('c-b', change),
      )
      await writeChangeset(
        'audit_reviewer_20260101T000000Z_changes_NN.md',
        CHANGESET('c-a', change),
      )

      const slot = await exportDomainSlot()
      const { compareCodeUnits } = await import('./console-views.mjs')
      assert.equal(typeof compareCodeUnits, 'function', 'the views lib owns the one comparator')
      // Code unit, newest first: 'a' (0x61) sorts after 'B' (0x42), so `audit…` leads.
      assert.deepEqual(
        slot.changes.map((c) => c.path),
        [
          'changes/audit_reviewer_20260101T000000Z_changes_NN.md',
          'changes/Business_reviewer_20260101T000000Z_changes_NN.md',
        ],
      )
      assert.deepEqual(
        slot.changes.map((c) => c.path),
        paths.slice().sort((a, b) => compareCodeUnits(b, a)),
      )
    })

    it('lists model paths by code unit, not by locale (d16)', async () => {
      const model = (title) =>
        `---\ntitle: "${title}"\nknowledge_version: "V_1-0-0"\nlevel: 3\n---\n\n# NN Item\n## NN Item: A\n  slug:: a\n`
      await writeFile(join(tempDir, 'models', 'Zeta_V_1-0-0_NN.md'), model('Zeta'), 'utf-8')
      await writeFile(join(tempDir, 'models', 'alpha_V_1-0-0_NN.md'), model('alpha'), 'utf-8')

      const res = await runCli([tempDir, '--list'])
      assert.equal(res.code, 0, res.stderr)
      const listed = res.stdout
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.endsWith('_NN.md'))
      // 'Z' (0x5A) sorts before 'a' (0x61) by code unit; a locale collator would flip them.
      assert.deepEqual(listed.slice(0, 2), [
        'models/Zeta_V_1-0-0_NN.md',
        'models/alpha_V_1-0-0_NN.md',
      ])
    })

    it('leaves no localeCompare in the exporter or the views lib (d16)', async () => {
      const modules = readdirSync(here).filter((n) => /^console-export-.*\.mjs$/.test(n))
      for (const name of ['export-console.mjs', 'console-views.mjs', ...modules]) {
        const source = readFileSync(join(here, name), 'utf-8')
        assert.doesNotMatch(
          source,
          /\.localeCompare\(/,
          `${name} must order by code unit, not by locale`,
        )
      }
    })

    it('renders one tree shape for a root model and a nested model (d17)', async () => {
      const treeRoot = join(tempDir, 'tree')
      await mkdir(join(treeRoot, 'sub'), { recursive: true })
      const model = (title) =>
        `---\ntitle: "${title}"\nknowledge_version: "V_1-0-0"\nlevel: 3\n---\n\n# NN Item\n## NN Item: A\n  slug:: a\n`
      await writeFile(join(treeRoot, 'alpha_V_1-0-0_NN.md'), model('Alpha'), 'utf-8')
      await writeFile(join(treeRoot, 'zeta_V_1-0-0_NN.md'), model('Zeta'), 'utf-8')
      await writeFile(join(treeRoot, 'sub', 'inner_V_1-0-0_NN.md'), model('Inner'), 'utf-8')

      const res = await runCli([treeRoot, '--tree'])
      assert.equal(res.code, 0, res.stderr)
      // Byte-exact: the root group prints no directory line and no indent, and every
      // other group prints its own line and indents its children — one shape, no branch.
      assert.equal(
        res.stdout,
        [
          'Workspace: . (3 Level-3 models)',
          '├── alpha_V_1-0-0_NN.md [uncompiled]',
          '│   └── domaiNN_console.html',
          '└── zeta_V_1-0-0_NN.md [uncompiled]',
          '    └── domaiNN_console.html',
          '└── sub/',
          '    └── inner_V_1-0-0_NN.md [uncompiled]',
          '        └── domaiNN_console.html',
          '',
        ].join('\n'),
      )
    })

    it('counts a model once per change, whichever spelling names it (d19)', async () => {
      const model = (title) =>
        `---\ntitle: "${title}"\nknowledge_version: "V_1-0-0"\nlevel: 3\n---\n\n# NN Item\n## NN Item: A\n  slug:: a\n`
      await writeFile(join(tempDir, 'models', 'sales_V_1-0-0_NN.md'), model('Sales'), 'utf-8')
      // A title that is also the stem: the same model under one spelling twice.
      await writeFile(
        join(tempDir, 'models', 'inventory_V_1-0-0_NN.md'),
        model('inventory_V_1-0-0'),
        'utf-8',
      )

      // The id the payload reports for the model is the third spelling a change may use.
      const before = await exportDomainSlot()
      const id = before.meta.models.find((m) => m.filePath === 'models/sales_V_1-0-0_NN.md')?.id
      assert.ok(id, 'the payload reports a model id')

      // One changeset naming the model by its stem, its title and its id: three changes.
      await writeChangeset(
        'sales_reviewer_20260101T000000Z_changes_NN.md',
        CHANGESET_FRONTMATTER +
          ['sales_V_1-0-0@A', 'Sales@A', `${id}@A`]
            .map((target, i) => changeBlock(`s-${i}`, target))
            .join(''),
      )
      // A model whose title equals its stem, named twice by that one spelling.
      await writeChangeset(
        'inventory_reviewer_20260101T000000Z_changes_NN.md',
        CHANGESET_FRONTMATTER +
          ['inventory_V_1-0-0@A', 'inventory_V_1-0-0@A']
            .map((target, i) => changeBlock(`i-${i}`, target))
            .join(''),
      )

      const slot = await exportDomainSlot()
      const countOf = (filePath) =>
        slot.meta.models.find((m) => m.filePath === filePath)?.changeCount
      assert.equal(
        countOf('models/sales_V_1-0-0_NN.md'),
        3,
        'one count per change, not one per alias',
      )
      assert.equal(
        countOf('models/inventory_V_1-0-0_NN.md'),
        2,
        'the shared title/stem counts once per change',
      )
    })

    it('leaves the page theme to the shell, not to a post-inline patch (d20)', async () => {
      const res = await runCli([tempDir, '--domain'])
      assert.equal(res.code, 0, res.stderr)
      const html = await readFile(join(tempDir, 'domaiNN_console.html'), 'utf-8')
      const opening = html.match(/<html\b[^>]*>/i)
      assert.ok(opening, 'the page starts with one html tag')
      assert.match(opening[0], /\bdata-theme="light"/, 'the shell ships the theme attribute')
      assert.equal(
        html.split('<html lang="en" data-theme="light">').length - 1,
        1,
        'the attribute is the shell’s, not a second one patched in after inlining',
      )
      // The inlined stylesheet always contains the literal, which is why a document-wide
      // `includes('data-theme=')` guard could never fire with the shipped assets.
      assert.match(html, /\[data-theme=/, 'the inlined stylesheet carries the dark selectors')
    })
  })
})

describe('console size budget', () => {
  it('stripConsoleCitations drops the resolved citations and counts the elements', async () => {
    const { stripConsoleCitations } = await import('./console-views.mjs')
    const payload = {
      model: {
        elements: [{ id: 'a', citations: { refs: [] } }, { id: 'b' }, { id: 'c', citations: {} }],
      },
    }

    assert.equal(stripConsoleCitations(payload), 2)
    assert.equal(payload.model.elements[0].citations, undefined)
    assert.equal(payload.model.elements[1].citations, undefined)
  })

  it('stripConsoleCitations tolerates a payload without elements', async () => {
    const { stripConsoleCitations } = await import('./console-views.mjs')
    assert.equal(stripConsoleCitations({}), 0)
    assert.equal(stripConsoleCitations(null), 0)
  })
})

describe('change history embedding and omission', () => {
  const MODEL = `---
title: "Business"
knowledge_version: "V_1-0-0"
level: 3
---

# NN Stakeholders
## NN Stakeholders: Enterprise
  slug:: enterprise

  Enterprise tier.
`
  const changeBlock = (n) => `
## NN Change: c-${String(n).padStart(5, '0')}
op:: comment
target:: business@enterprise
notes:: "note ${n}"
`
  const changeset = (count) =>
    `---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://example.test/changes/spec_NN.md"\nblueprint_version: "V_0-2-0"\nstatus: applied\ntitle: "C"\n---\n\n# NN Change\n` +
    Array.from({ length: count }, (_, i) => changeBlock(i + 1)).join('')

  let root
  const domainFile = () => join(root, 'domaiNN_console.html')
  const exportDomain = async (extraArgs = []) => {
    const res = await runCli([root, '--domain', ...extraArgs])
    assert.equal(res.code, 0, res.stderr)
    const html = await readFile(domainFile(), 'utf-8')
    return { html, slot: JSON.parse(modelSlotMatch(html)[1]) }
  }
  const seed = async (count) => {
    await mkdir(join(root, 'models'), { recursive: true })
    await mkdir(join(root, 'changes'), { recursive: true })
    await writeFile(join(root, 'models', 'business_V_1-0-0_NN.md'), MODEL, 'utf-8')
    await writeFile(join(root, 'changes', 'c1_changes_NN.md'), changeset(count), 'utf-8')
  }
  const assertOmitted = ({ html, slot }, count) => {
    assert.deepEqual(slot.changes, [], 'no changeset is embedded')
    assert.equal(slot.meta.changesOmitted.count, count)
    assert.ok(slot.meta.changesOmitted.bytes > 0)
    assert.equal(
      slot.meta.models.some((m) => m.filePath === '<changes>'),
      false,
      'no materialized Changes model',
    )
    assert.equal(
      slot.elements.some((e) => e.modelId === 'changes'),
      false,
      'no materialized Change elements',
    )
    const enterprise = slot.elements.find((e) => e.slug === 'enterprise')
    assert.ok(enterprise, 'the model element itself is still embedded')
    assert.ok(!enterprise.history || enterprise.history.length === 0, 'no per-element history')
    assert.ok(!enterprise.provenance, 'no per-element provenance')
    assert.match(html, /id="nn-changes-omitted"/, 'the notice banner is injected')
    assert.match(html, /id="nn-copy-changes-prompt"/)
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-changes-omit-'))
  })
  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('embeds the full history under the thresholds and records no omission', async () => {
    await seed(3)
    const { html, slot } = await exportDomain()
    assert.equal(slot.meta.changesOmitted, undefined)
    assert.equal(slot.changes.length, 1)
    assert.equal(slot.changes[0].changes.length, 3)
    assert.ok(
      slot.meta.models.some((m) => m.filePath === '<changes>'),
      'the Changes model is materialized',
    )
    assert.equal(
      slot.elements.some((e) => e.modelId === 'changes'),
      false,
      'each change ships once, in the ledger',
    )
    assert.equal(slot.elements.find((e) => e.slug === 'enterprise').changeRefs.length, 3)
    const decoded = nnUI.expandLedger(slot)
    const units = decoded.elements.filter((e) => e.modelId === 'changes')
    assert.equal(units.length, 3)
    assert.ok(units.every((e) => e.blueprint === 'changes'))
    assert.equal(
      units[0].scope,
      slot.meta.models.find((m) => m.id === 'changes').structure ? 'structure' : 'content',
    )
    assert.doesNotMatch(html, /nn-changes-omitted/)
  })

  it('a set_fields Change record lists each field, never the raw JSON payload', async () => {
    await seed(0)
    const cs =
      `---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://example.test/changes/spec_NN.md"\nblueprint_version: "V_0-9-0"\nstatus: applied\ntitle: "C"\n---\n\n# NN Change\n` +
      `\n## NN Change: c-01\nop:: set_fields\ntarget:: business@enterprise\nfrom:: {"tier":"basic"}\nto:: {"tier":"gold","owner":"Ana"}\nevidence:: decision\n`
    await writeFile(join(root, 'changes', 'c1_changes_NN.md'), cs, 'utf-8')
    const { slot } = await exportDomain()
    const record = nnUI
      .expandLedger(slot)
      .elements.find((e) => e.modelId === 'changes' && e.fields.op === 'set_fields')
    assert.ok(record, 'the set_fields change is materialized')
    assert.equal(record.fields.to, undefined, 'no raw JSON to field')
    assert.equal(record.fields.from, undefined, 'no raw JSON from field')
    assert.equal(record.fields['to.tier'], 'gold')
    assert.equal(record.fields['to.owner'], 'Ana')
    assert.equal(record.fields['from.tier'], 'basic')
  })

  // Three changes of ~7 MB of notes each: over the 20 MB byte limit with few files.
  const seedHuge = async () => {
    await seed(0)
    const big = 'x'.repeat(7 * 1024 * 1024)
    const blocks = [1, 2, 3]
      .map(
        (n) =>
          `\n## NN Change: c-${n}\nop:: comment\ntarget:: business@enterprise\nnotes:: "${big}${n}"\n`,
      )
      .join('')
    await writeFile(join(root, 'changes', 'c1_changes_NN.md'), changeset(0) + blocks, 'utf-8')
  }

  it('embeds a ledger of 20,000 small changes: only bytes omit, never a count', async () => {
    await seed(20000)
    const { slot } = await exportDomain()
    assert.equal(slot.meta.changesOmitted, undefined)
    assert.equal(slot.changes[0].changes.length, 20000)
  })

  it('omits a ledger over 20 MB and injects the banner', async () => {
    await seedHuge()
    const out = await exportDomain()
    assertOmitted(out, 3)
    assert.ok(out.slot.meta.changesOmitted.bytes > 20 * 1024 * 1024)
  })

  it('--no-changes is an unknown option: the command fails and writes no console', async () => {
    await seed(3)
    const res = await runCli([root, '--domain', '--no-changes'])
    assert.notEqual(res.code, 0)
    assert.match(res.stderr, /--no-changes/)
    assert.equal(existsSync(domainFile()), false)
  })

  it('writeConsole({ changes: false }) no longer omits the ledger', async () => {
    await seed(2)
    const { writeConsole } = await import('./export-console.mjs')
    await writeConsole({ rootDir: root, open: false, changes: false })
    const html = await readFile(domainFile(), 'utf-8')
    const slot = JSON.parse(modelSlotMatch(html)[1])
    assert.equal(slot.meta.changesOmitted, undefined)
    assert.equal(slot.changes[0].changes.length, 2)
  })

  it('allows the banner inline script through the page CSP', async () => {
    await seedHuge()
    const { html } = await exportDomain()
    const csp = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/i)
    assert.ok(csp, 'the page declares a CSP')
    const banner = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find((m) =>
      m[1].includes('nn-copy-changes-prompt'),
    )
    assert.ok(banner, 'the banner script is present')
    const hash = `'sha256-${createHash('sha256').update(banner[1].replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`
    assert.ok(csp[1].includes(hash), 'the banner script hash is in script-src')
  })
})

/**
 * Issue #587: a model written as a raw file and registered through
 * `sync_domain_manifest` is created outside every changeset, so its elements
 * carry no history and the console Changes tab opens empty. The export names it
 * on its warning channel instead of letting it pass for a recorded model.
 */
describe('a model created outside a changeset (recordless model guard)', () => {
  const ORPHAN = `---
spec_version: "V_0-4-0"
level: 3
title: "Handmade"
parent_spec:
  name: handmade_V_0-1-0
  url: "https://example.test/handmade/handmade_V_0-1-0_NN.md"
---

# NN Goal
## NN Goal: Grow
slug:: grow
owner:: Ana
`
  // Exactly what `sync_domain_manifest` (nn-core `reconcileManifest`) appends for a
  // discovered model: the tool-owned entry block, no changeset behind it.
  const MANIFEST = `---
level: 3
title: "Handmade Domain"
---

# NN kNNowledge

## NN kNNowledge: Handmade
<!-- nn:auto -->
path:: kNNowledge/handmade_handmade_NN.md
blueprint:: [[handmade_V_0-1-0]]
status:: active
`
  const ORPHAN_REL = 'kNNowledge/handmade_handmade_NN.md'

  let root
  const domainFile = () => join(root, 'domaiNN_console.html')
  const exportDomain = async () => {
    const res = await runExportConsole([root, '--domain', '--no-open'], { open: false })
    // The model slot is compressed: the page is read with it decoded.
    const html = existsSync(domainFile())
      ? withDecodedModel(await readFile(domainFile(), 'utf-8'))
      : ''
    return { ...res, html }
  }
  const seed = async () => {
    await mkdir(join(root, 'kNNowledge'), { recursive: true })
    await writeFile(join(root, ORPHAN_REL), ORPHAN, 'utf-8')
    await writeFile(join(root, 'domaiNN_NN.md'), MANIFEST, 'utf-8')
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-orphan-guard-'))
  })

  afterEach(async () => {
    if (root && existsSync(root)) await rm(root, { recursive: true, force: true })
  })

  it('warns with the model path, keeps exporting and still carries the model', async () => {
    await seed()

    const res = await exportDomain()

    assert.equal(res.exitCode, 0, res.stderr)
    assert.match(res.stderr, /MODEL_WITHOUT_RECORD/)
    assert.match(res.stderr, /handmade_handmade/)
    assert.ok(res.stderr.includes(ORPHAN_REL), 'the warning names the path of the orphan model')
    // The guard reports; it never lets the model vanish from the payload.
    assert.ok(res.html.length > 0, 'the console was written')
    assert.match(res.html, /handmade_handmade/)
  })

  it('says nothing once an applied add_model change records the model', async () => {
    await seed()
    await mkdir(join(root, 'changes'), { recursive: true })
    await writeFile(
      join(root, 'changes', 'handmade_20260101T000000Z_changes_NN.md'),
      `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://example.test/changes/spec_NN.md"
blueprint_version: "V_0-2-0"
status: applied
applied_at: 2026-01-01T00:00:00.000Z
title: "Handmade"
---

# NN Change

## NN Change: c-01
op:: add_model
target:: handmade_handmade
blueprint_name:: handmade_V_0-1-0
blueprint_url:: "https://example.test/handmade/handmade_V_0-1-0_NN.md"
evidence:: decision
`,
      'utf-8',
    )

    const res = await exportDomain()

    assert.equal(res.exitCode, 0, res.stderr)
    assert.doesNotMatch(res.stderr, /MODEL_WITHOUT_RECORD/)
    assert.match(res.html, /handmade_handmade/)
  })
})

/**
 * A domaiNN carries its own procedures at its root (\`procedures/*_procedures_NN.md\`), and
 * they outrank the bluepriNNt's floor. The export read only the catalog each model's
 * \`parent_spec\` ships, so a domain whose models pin foreign bluepriNNts listed their
 * procedures and never its own.
 */
describe("the procedure catalog carries the domain's own procedures", () => {
  const DOMAIN_IDS = ['capture-messages', 'ingest-resources']
  const DOMAIN_PROC = (title) => `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.test/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "${title}"
---

# NN Procedure
## NN Procedure: ${title}
slug:: ${title.toLowerCase().replace(/\s+/g, '-')}

# NN Step
## NN Step: Do the work
slug:: do-the-work
`
  const MODEL = `---
spec_version: "V_0-4-0"
level: 3
title: "Notes"
parent_spec:
  name: "notes_V_0-1-0"
  url: "https://example.test/notes/notes_NN.md"
knowledge_version: "V_0-1-0"
---

# NN index
* [[Note]]
# NN Note
## NN Note: One
slug:: one
`
  const MANIFEST = `---
level: 3
title: "Proc Domain"
---

# NN kNNowledge

## NN kNNowledge: Notes
<!-- nn:auto -->
path:: kNNowledge/notes_notes_NN.md
blueprint:: [[notes_V_0-1-0]]
status:: active
`

  let root
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-domain-procedures-'))
    await mkdir(join(root, 'kNNowledge'), { recursive: true })
    await mkdir(join(root, 'procedures'), { recursive: true })
    await writeFile(join(root, 'kNNowledge', 'notes_notes_NN.md'), MODEL, 'utf-8')
    await writeFile(join(root, 'domaiNN_NN.md'), MANIFEST, 'utf-8')
    await cp(
      resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'procedures'),
      join(root, 'specs', 'bluepriNNts', 'procedures'),
      {
        recursive: true,
      },
    )
    // The names the bug report measured: the deliverable's stem plus \`_procedures\`.
    for (const title of ['Capture Messages', 'Ingest Resources']) {
      await writeFile(
        join(root, 'procedures', `${title.toLowerCase().replace(/\s+/g, '_')}_procedures_NN.md`),
        DOMAIN_PROC(title),
        'utf-8',
      )
    }
  })
  afterEach(async () => {
    if (root && existsSync(root)) await rm(root, { recursive: true, force: true })
  })

  it('lists them beside the model catalog, selected from the domain root', async () => {
    const res = await runExportConsole([root, '--domain', '--no-open'], { open: false })
    assert.equal(res.exitCode, 0, res.stderr)
    const html = withDecodedModel(await readFile(join(root, 'domaiNN_console.html'), 'utf-8'))
    const schema = JSON.parse(
      /<script type="application\/json" id="nn-schema">([\s\S]*?)<\/script>/.exec(html)[1],
    )
    const listed = schema.procedures.map((p) => p.id)
    assert.ok(listed.includes('capture-messages'), 'the domain procedure is listed')
    assert.ok(listed.includes('ingest-resources'), 'every one of them, not just the first')
    // They are scoped entries, not a package catalog: the root is the scope named "".
    const own = schema.procedures.filter((p) => DOMAIN_IDS.includes(p.id))
    assert.equal(own.length, DOMAIN_IDS.length, 'one selected entry per domain procedure')
    for (const entry of own) {
      assert.equal(entry.status, 'selected')
      assert.equal(entry.source_kind, 'scope', entry.id + ' comes from a scope, not a package')
      assert.equal(entry.source, '', 'the domain root is the scope named ""')
      assert.match(entry.doc, /^procedures\/.+_procedures_NN\.md$/)
    }
    // The model's own blueprint still contributes its catalog: the domain adds, never replaces.
    assert.ok(schema.procedures.some((p) => p.source_kind === 'package' || p.def))
  })
})

/**
 * Blueprint procedures reach the Procedures view through the model's parent_spec catalog
 * (schema.procedures) even when the blueprint package is hydrated. They still need their
 * definition graph in model.procedureGraphs so a click opens the Procedure sheet instead of
 * a dead-end summary card.
 */
describe('blueprint catalog procedures carry their graph into the export', () => {
  const PLAN_DOC = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.test/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Plan an Episode"
---

# NN Procedure
## NN Procedure: Plan an Episode
slug:: plan-an-episode
summary:: Turns an idea into a sealed scene draft.

# NN Step
### NN Step: State the idea
slug:: state-the-idea
step_type:: task
executor:: human
Write the idea.`
  const SPEC = `---
spec_version: "V_0-5-0"
level: 2
blueprint_name: "coNNtent"
blueprint_version: "V_0-38-0"
title: "coNNtent App"
procedures:
  - id: "plan-an-episode"
    name: "Plan an Episode"
    path: "procedures/plan_an_episode_procedures_NN.md"
---
# NN Concept Definition
## NN Concept Definition: Note
type:: text
`
  const MODEL = `---
level: 3
title: "Series"
parent_spec:
  name: "coNNtent"
  url: "https://example.test/coNNtent/spec_NN.md"
knowledge_version: "V_0-1-0"
---
# NN Series
## NN Series: Demo
slug:: demo
`
  const MANIFEST = `---
level: 3
title: "Procedural Domain"
---
# NN kNNowledge
`

  let root
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-blueprint-proc-graph-'))
    const pkg = join(root, 'specs', 'bluepriNNts', 'coNNtent')
    await mkdir(join(pkg, 'procedures'), { recursive: true })
    await mkdir(join(root, 'kNNowledge'), { recursive: true })
    await writeFile(join(pkg, 'spec_NN.md'), SPEC, 'utf-8')
    await writeFile(join(pkg, 'procedures', 'plan_an_episode_procedures_NN.md'), PLAN_DOC, 'utf-8')
    await writeFile(join(root, 'kNNowledge', 'plan_models_NN.md'), MODEL, 'utf-8')
    await writeFile(join(root, 'domaiNN_NN.md'), MANIFEST, 'utf-8')
  })
  afterEach(async () => {
    if (root && existsSync(root)) await rm(root, { recursive: true, force: true })
  })

  it('adds a blueprint-addressed procedure graph for the catalog procedure', async () => {
    const res = await runExportConsole([root, '--domain', '--no-open'], { open: false })
    assert.equal(res.exitCode, 0, res.stderr)
    const html = await readFile(join(root, 'domaiNN_console.html'), 'utf-8')
    const schema = JSON.parse(
      /<script type="application\/json" id="nn-schema">([\s\S]*?)<\/script>/.exec(html)[1],
    )
    const listed = schema.procedures.find((p) => p.id === 'plan-an-episode')
    assert.ok(listed, 'the model catalog lists the blueprint procedure')
    const model = JSON.parse(modelSlotMatch(html)[1])
    const entry = (model.procedureGraphs || []).find(
      (e) => e.file === 'bluepriNNt:coNNtent/procedures/plan_an_episode_procedures_NN.md',
    )
    assert.ok(entry, 'the export carries the blueprint procedure graph')
    assert.equal(entry.title, 'Plan an Episode')
    assert.ok(entry.graph && entry.graph.steps['state-the-idea'], 'the document steps are parsed')
    assert.deepEqual(entry.origin, {
      kind: 'blueprint',
      blueprint: 'coNNtent',
      installed: true,
    })
  })
})

describe('Decision D23: writeFileAtomic bounded retry on Windows rename locks', () => {
  let tmpDir

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'nn-atomic-'))
  })

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {})
  })

  it('writes content atomically to the destination file', async () => {
    const target = join(tmpDir, 'test.html')
    await writeFileAtomic(target, '<h1>Hello</h1>')
    const content = await readFile(target, 'utf-8')
    assert.equal(content, '<h1>Hello</h1>')
  })

  it('retries on transient EPERM/EBUSY/EACCES locks and succeeds', async () => {
    const target = join(tmpDir, 'test-retry.html')
    let attempts = 0
    const sleepCalls = []
    const customRename = async (src, dst) => {
      attempts++
      if (attempts < 3) {
        throw Object.assign(new Error('File locked'), { code: 'EPERM' })
      }
      const { rename } = await import('node:fs/promises')
      return rename(src, dst)
    }

    await writeFileAtomic(target, '<p>Retry success</p>', {
      rename: customRename,
      sleep: async (ms) => {
        sleepCalls.push(ms)
      },
    })

    assert.equal(attempts, 3)
    assert.deepEqual(sleepCalls, [25, 50])
    const content = await readFile(target, 'utf-8')
    assert.equal(content, '<p>Retry success</p>')
  })

  it('cleans up temp file and throws when retry limit is exhausted', async () => {
    const target = join(tmpDir, 'test-fail.html')
    let attempts = 0
    const customRename = async () => {
      attempts++
      throw Object.assign(new Error('Permanent lock'), { code: 'EBUSY' })
    }

    await assert.rejects(
      async () => {
        await writeFileAtomic(target, '<p>Never written</p>', {
          maxRetries: 3,
          rename: customRename,
          sleep: async () => {},
        })
      },
      { code: 'EBUSY' },
    )

    assert.equal(attempts, 4)
    assert.equal(existsSync(target), false)
    const files = await readdir(tmpDir)
    assert.equal(files.length, 0, 'temp files must be cleaned up on failure')
  })

  it('cleans up temp file immediately and throws without retry on non-lock errors', async () => {
    const target = join(tmpDir, 'test-nonlock.html')
    let attempts = 0
    const customRename = async () => {
      attempts++
      throw Object.assign(new Error('No space left on device'), { code: 'ENOSPC' })
    }

    await assert.rejects(
      async () => {
        await writeFileAtomic(target, '<p>No space</p>', {
          maxRetries: 5,
          rename: customRename,
          sleep: async () => {},
        })
      },
      { code: 'ENOSPC' },
    )

    assert.equal(attempts, 1)
    const files = await readdir(tmpDir)
    assert.equal(files.length, 0, 'temp files must be cleaned up on non-lock error')
  })
})

describe('procedure slot bindings follow the definition that runs', () => {
  // The chain resolves one definition per procedure id. A catalog entry another blueprint
  // shadows shares that id but never runs, so it keeps its own declarations and must not
  // carry the bindings the chain resolved for the winner.
  it('binds the selected entry and leaves the shadowed one with its own declarations', async () => {
    const { bindSlotEntries } = await import('@cognnitive/nn-core')
    const entries = [
      { id: 'triage', path: 'a/triage.md', status: 'selected', slots: [{ name: 'queue' }] },
      {
        id: 'triage',
        path: 'b/triage.md',
        status: 'shadowed',
        shadowed_by: 'a',
        slots: [{ name: 'queue' }],
      },
    ]
    const helper = {
      findScopeChain: () => ({ ok: true, chain: ['root'] }),
      loadChain: () => ({ ok: true, loaded: {} }),
      resolveProcedures: () => ({
        procedures: [
          {
            def: { id: 'triage', slots: [{ name: 'queue' }] },
            bindings: { queue: { value: 'ops' } },
          },
        ],
      }),
      bindSlotEntries,
    }
    const [selected, shadowed] = attachProcedureSlotBindings({ root: '.', entries, helper })
    assert.equal(selected.slots[0].binding, 'ops', 'the selected entry carries its binding')
    assert.equal(
      shadowed.slots[0].binding,
      undefined,
      'a shadowed entry never shows the winner binding',
    )
  })
})

describe('console copy identity (the nn-origin slot)', () => {
  let root
  const gitEnv = () => {
    const env = { ...process.env }
    for (const k of Object.keys(env)) if (k.startsWith('GIT_')) delete env[k]
    return env
  }
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...args], {
      cwd,
      env: gitEnv(),
      encoding: 'utf8',
    }).trim()
  const originOf = (html) => {
    const m = /<script type="application\/json" id="nn-origin">([\s\S]*?)<\/script>/.exec(html)
    return m ? JSON.parse(m[1]) : null
  }
  const posix = (p) => resolve(p).split('\\').join('/')

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-origin-test-'))
    await mkdir(join(root, 'models'), { recursive: true })
    await writeFile(
      join(root, 'models', 'business_V_0-2-5_NN.md'),
      `---\ntitle: "Business Model"\nknowledge_version: "V_0-2-5"\nlevel: 3\n---\n\n# NN Market\n## NN Stakeholders: Enterprise Customer\n  slug:: enterprise-customer\n\n  Primary segment.\n`,
    )
  })
  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('stamps a primary checkout with its root, branch, short HEAD and dirty count', async () => {
    git(root, 'init', '-q', '-b', 'main')
    git(root, 'add', '-A')
    git(root, 'commit', '-q', '-m', 'seed')
    const res = await writeConsole({ rootDir: root, open: false })
    const origin = originOf(await readFile(res.path, 'utf8'))
    assert.equal(origin.root, posix(root))
    assert.equal(origin.worktree, 'primary')
    assert.equal(origin.branch, 'main')
    assert.equal(origin.head, git(root, 'rev-parse', '--short=7', 'HEAD'))
    assert.equal(origin.head.length, 7)
    assert.equal(typeof origin.dirty, 'number')
    assert.deepEqual(res.origin, origin, 'the result carries the origin the console holds')
  })

  it('counts uncommitted paths under the domain root', async () => {
    git(root, 'init', '-q', '-b', 'main')
    git(root, 'add', '-A')
    git(root, 'commit', '-q', '-m', 'seed')
    const first = await writeConsole({ rootDir: root, open: false })
    git(root, 'add', '-A')
    git(root, 'commit', '-q', '-m', 'console')
    await rm(first.path)
    await writeFile(join(root, 'a.txt'), 'a')
    await writeFile(join(root, 'b.txt'), 'b')
    const second = await writeConsole({ rootDir: root, open: false })
    assert.equal(originOf(await readFile(second.path, 'utf8')).dirty, 3)
  })

  it('names a linked worktree and a detached HEAD', async () => {
    git(root, 'init', '-q', '-b', 'main')
    git(root, 'add', '-A')
    git(root, 'commit', '-q', '-m', 'seed')
    const linked = `${root}-linked`
    try {
      git(root, 'worktree', 'add', '-q', '-b', 'session/x', linked)
      const res = await writeConsole({ rootDir: linked, open: false })
      const origin = originOf(await readFile(res.path, 'utf8'))
      assert.equal(origin.root, posix(linked))
      assert.equal(origin.worktree, 'linked')
      assert.equal(origin.branch, 'session/x')
      git(linked, 'checkout', '-q', '--detach')
      await rm(res.path)
      const detached = await writeConsole({ rootDir: linked, open: false })
      assert.equal(originOf(await readFile(detached.path, 'utf8')).branch, null)
    } finally {
      await rm(linked, { recursive: true, force: true })
    }
  })

  it('keeps the root and nulls the git fields outside a git repo', async () => {
    const res = await writeConsole({ rootDir: root, open: false })
    assert.deepEqual(originOf(await readFile(res.path, 'utf8')), {
      root: posix(root),
      worktree: null,
      branch: null,
      head: null,
      dirty: null,
    })
  })

  it('writes no slot with --no-origin, origin: false, --view or a model-scoped export', async () => {
    const cli = await runExportConsole([root, '--domain', '--no-origin', '--no-open'], {
      open: false,
    })
    assert.equal(cli.exitCode, 0, cli.stderr)
    assert.equal(originOf(await readFile(join(root, 'domaiNN_console.html'), 'utf8')), null)

    const api = await writeConsole({ rootDir: root, open: false, origin: false })
    assert.equal(originOf(await readFile(api.path, 'utf8')), null)
    assert.equal(api.origin, null)

    const made = await runExportConsole([root, '--new-view', 'alpha', '--no-open'], { open: false })
    assert.equal(made.exitCode, 0, made.stderr)
    const view = await runExportConsole([root, '--view', 'alpha', '--no-open'], { open: false })
    assert.equal(view.exitCode, 0, view.stderr)
    assert.ok(view.writtenFiles.length > 0, 'the view export wrote a file')
    for (const file of view.writtenFiles) {
      assert.equal(originOf(await readFile(file, 'utf8')), null, file)
    }

    const scoped = await writeConsole({
      rootDir: root,
      scope: { model: 'business_V_0-2-5' },
      open: false,
    })
    assert.equal(originOf(await readFile(scoped.path, 'utf8')), null)
  })

  it('rewrites a stamped console when the opt-in is withdrawn', async () => {
    await writeConsole({ rootDir: root, open: false })
    const again = await writeConsole({ rootDir: root, open: false, origin: false })
    assert.equal(again.status, 'written', 'a stamped console without the opt-in is rewritten')
    assert.equal(originOf(await readFile(again.path, 'utf8')), null)
  })

  it('reports unchanged after only a new commit, and rewrites when the root differs', async () => {
    git(root, 'init', '-q', '-b', 'main')
    git(root, 'add', '-A')
    git(root, 'commit', '-q', '-m', 'seed')
    const first = await writeConsole({ rootDir: root, open: false })
    const before = readFileSync(first.path, 'utf8')

    git(root, 'commit', '-q', '--allow-empty', '-m', 'only a commit')
    const second = await writeConsole({ rootDir: root, open: false })
    assert.equal(second.status, 'unchanged')
    assert.equal(readFileSync(second.path, 'utf8'), before, 'the stamp keeps the exporting HEAD')
    assert.equal(second.origin.head, originOf(before).head)

    const moved = before.replace(
      /("root":")[^"]*(")/,
      (_m, a, b) => `${a}${posix(root)}-elsewhere${b}`,
    )
    await writeFile(first.path, moved)
    const third = await writeConsole({ rootDir: root, open: false })
    assert.equal(third.status, 'written')
    assert.equal(originOf(readFileSync(third.path, 'utf8')).root, posix(root))
    assert.equal(
      originOf(readFileSync(third.path, 'utf8')).head,
      git(root, 'rev-parse', '--short=7', 'HEAD'),
    )
  })
})
