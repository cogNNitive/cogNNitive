import { describe, it, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, mkdir, writeFile, readFile, readdir, cp, utimes } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import fsSync from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { consoleHtml, consoleBundle, consoleMembers } from './helpers/console-artifacts.mjs'
import { runExportConsole } from '../scripts/export-console.mjs'
import {
  checkConsoleFixtureFreshness,
  REGEN_COMMAND,
  withoutStamps,
} from '../scripts/lib/console-fixture-freshness.js'
import { CONSOLE_SIZE_BUDGET } from '../scripts/console-views.mjs'
import { JSDOM } from 'jsdom'
import { createRequire } from 'node:module'
import {
  CONSOLE_MODEL_SLOT_TYPE,
  decodedModelTextOf,
  openModelSheets,
  lendCompressionStreams,
  modelOf,
  pageBooted,
  rewriteModelText,
  slotTextOf,
  withDecodedModel,
} from './helpers/console-slots.mjs'

const execFileAsync = promisify(execFile)
const here = dirname(fileURLToPath(import.meta.url))
// The browser builds the `Change` units from the embedded ledger at decode; a test reads
// them through that same expansion.
const nnUI = createRequire(import.meta.url)(
  join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console', 'ui-kit.js'),
)
const scriptPath = resolve(here, '..', 'scripts', 'export-console.mjs')

/**
 * Runs the exporter. Env-sensitive cases stay real CLI subprocesses (they exercise
 * env-only wiring such as INNFO_CONSOLE_DIR); everything else runs in-process.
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

describe('Console Offline Contract & CLI Standalone Export', () => {
  let tempDir

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'nn-offline-test-'))
    await mkdir(join(tempDir, 'models'), { recursive: true })

    const modelContent = `---
title: "Offline Business Model"
model_version: "V_1-0-0"
level: 3
---

# NN Stakeholders
## NN Stakeholders: Enterprise
  slug:: enterprise
  budget:: "$100k"
  tagline:: "Mission critical"

  Leading enterprise tier offering.

# NN RevenueStream
## NN RevenueStream: Subscription
  slug:: subscription
  pricing:: "$50k/yr"

  Annual recurring subscription stream.
`
    await writeFile(join(tempDir, 'models', 'business_V_1-0-0_NN.md'), modelContent, 'utf-8')
  })

  afterEach(async () => {
    if (tempDir && existsSync(tempDir)) {
      await rm(tempDir, { recursive: true, force: true })
    }
  })

  const consoleSrc = resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')
  const ASSETS = [
    'artifact_shell.html',
    'nn-console.bundle.js',
    'console-payload.generated.cjs',
    'nn-ui.css',
  ]
  /**
   * A console asset folder holding the repo files (so a test can edit a copy of the
   * stylesheet), optionally dropping the current shell name or adding the legacy one.
   */
  const assetDir = async (name, { shell = true, legacy = null } = {}) => {
    const dir = join(tempDir, name)
    await mkdir(dir, { recursive: true })
    for (const file of ASSETS) {
      if (file === 'artifact_shell.html' && !shell) continue
      await writeFile(join(dir, file), await readFile(join(consoleSrc, file), 'utf-8'), 'utf-8')
    }
    if (legacy) await writeFile(join(dir, 'artifact_blueprint.html'), legacy, 'utf-8')
    return { INNFO_CONSOLE_DIR: dir }
  }

  it('exports a standalone single-file console with the bundle, CSS, slots and views inlined', async () => {
    const res = await runCli([tempDir, '--all'])
    assert.equal(res.code, 0)

    const htmlPath = consoleHtml(tempDir, 'business_V_1-0-0')
    assert.equal(existsSync(htmlPath), true, 'HTML artifact was generated')
    assert.equal(existsSync(consoleBundle(tempDir, 'business_V_1-0-0')), false, 'no sibling bundle')

    const htmlContent = await readFile(htmlPath, 'utf-8')
    assert.equal(
      /<script[^>]*\ssrc=/.test(htmlContent),
      false,
      'self-contained: no external script',
    )
    assert.ok(htmlContent.includes('single-file console runtime'), 'bundle inlined')
    assert.match(htmlContent, /<style>[\s\S]*--nn-bg[\s\S]*<\/style>/, 'css inlined')
    assert.match(htmlContent, /<script type="application\/json" id="nn-config">/)
    assert.match(htmlContent, /<script type="application\/json" id="nn-schema">/)
    assert.ok(
      htmlContent.includes(`<script type="${CONSOLE_MODEL_SLOT_TYPE}" id="nn-model">`),
      'compressed model slot',
    )
    assert.match(
      htmlContent,
      /<script type="application\/json" id="nn-drafts">\s*\{\}\s*<\/script>/,
      'empty drafts slot',
    )
    assert.match(htmlContent, /id="nn-tab-review"/)
  })

  it('hydrates Level 1 primitives and Review tab offline in JSDOM without remote network requests', async () => {
    await runCli([tempDir, '--all'])

    const htmlPath = consoleHtml(tempDir, 'business_V_1-0-0')
    const html = await readFile(htmlPath, 'utf-8')
    const bundleJs = await readFile(
      resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console', 'nn-console.bundle.js'),
      'utf-8',
    )

    // Hydrate in isolated JSDOM simulating offline file:// load
    const dom = new JSDOM(html, {
      url: 'http://localhost',
      runScripts: 'outside-only',
    })

    // Execute vendored bundle directly in DOM window
    const mm = () => ({
      matches: false,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })
    dom.window.matchMedia = mm
    dom.window.eval('var matchMedia = window.matchMedia;' + bundleJs)

    const doc = dom.window.document
    dom.window.nnConsole.boot(doc, { modelText: decodedModelTextOf(doc) })

    // Verify the navbar identity (single model -> the model title) and reviewer chip
    const titleEl = doc.getElementById('nn-domain-title')
    assert.ok(titleEl, 'navbar identity title rendered')
    assert.equal(titleEl.textContent, 'Offline Business Model')
    const banner = doc.getElementById('nn-feedback-banner') || doc.getElementById('nn-banner')
    assert.ok(banner)
    const reviewerChip = banner.querySelector('.nn-reviewer-chip')
    assert.ok(reviewerChip, 'Reviewer profile chip rendered in banner')
    assert.match(reviewerChip.textContent, /Reviewer/)

    // Verify unified ScopeFilterBar replaced the retired concept rail
    assert.equal(doc.getElementById('nn-rail'), null, '#nn-rail is retired')
    const scopeBar = doc.getElementById('nn-filter-scope')
    assert.ok(scopeBar, 'ScopeFilterBar mounted')
    const conceptItems = scopeBar.querySelectorAll('[data-scope-facet="concept"] .nn-facet-item')
    assert.ok(conceptItems.length >= 2, 'ScopeFilterBar rendered concept items')

    // Verify element cards
    const content = openModelSheets(doc)
    assert.ok(content)
    const cards = content.querySelectorAll('.nn-card')
    assert.ok(cards.length >= 2, 'Element cards rendered')

    // Verify tabs navigation
    const tabsNav = doc.getElementById('nn-view-tabs')
    assert.ok(tabsNav)
    const reviewTabBtn = tabsNav.querySelector('[data-tab="review"]')
    assert.equal(
      reviewTabBtn,
      null,
      'Review is reached from the floating review dock, not the tab strip',
    )
  })

  it('contains no fallbackBuildPayload symbol in export-console.mjs source', async () => {
    const src = await readFile(scriptPath, 'utf-8')
    assert.equal(
      src.includes('fallbackBuildPayload'),
      false,
      'fallbackBuildPayload must be completely removed',
    )
  })

  it('escapes < character in slot output without literal <', async () => {
    // Write a model with <script> or <tag> in field/content
    const xssModel = `---
title: "XSS Test Model"
model_version: "V_1-0-0"
level: 3
---

# NN Note
## NN Note: Security
  slug:: security
  note:: "</script><script>alert('xss')</script>"

  Dangerous note with <div>HTML content</div>.
`
    await writeFile(join(tempDir, 'models', 'xss_V_1-0-0_NN.md'), xssModel, 'utf-8')
    const res = await runCli([tempDir, 'xss_V_1-0-0'])
    assert.equal(res.code, 0)

    const htmlPath = consoleHtml(tempDir, 'xss_V_1-0-0')
    const htmlContent = await readFile(htmlPath, 'utf-8')

    // The nn-model slot holds base64 only, so no markup in the model can close it; the
    // decoded model keeps the markup verbatim as data.
    const slotBody = slotTextOf(htmlContent, 'nn-model')
    assert.ok(slotBody)
    assert.match(slotBody, /^[A-Za-z0-9+/=\s]+$/, 'the slot body is base64')
    assert.ok(
      JSON.stringify(modelOf(htmlContent)).includes('</script>'),
      'the decoded model keeps the markup as text',
    )
  })

  it('ignores any feedback-ledger.jsonl: a domain with one exports the same bytes', async () => {
    const stripStamp = (html) => html.replace(/"generated": "[^"]*"/g, '"generated": "<stamp>"')

    // Baseline export, no ledger anywhere.
    assert.equal((await runCli([tempDir, '--all'])).code, 0)
    const baseline = stripStamp(await readFile(consoleHtml(tempDir, 'business_V_1-0-0'), 'utf-8'))

    // A root ledger and a legacy-path decoy must change nothing.
    await writeFile(
      join(tempDir, 'feedback-ledger.jsonl'),
      JSON.stringify({
        v: 1,
        at: '2026-10-01T10:00:00Z',
        source: { kind: 'console-json', path: 'sources/import/feedback/f1.json', sha256: 'abc1' },
        item: 'fb-001',
        model_id: 'models/business_V_1-0-0_NN.md',
        element_id: 'stakeholders-enterprise',
        status: 'applied',
        by: 'lead',
      }) + '\n',
      'utf-8',
    )
    const legacyLedgerDir = join(tempDir, 'sources', 'import', 'feedback')
    await mkdir(legacyLedgerDir, { recursive: true })
    await writeFile(
      join(legacyLedgerDir, 'ledger.jsonl'),
      JSON.stringify({ v: 1, item: 'fb-999-decoy', status: 'rejected', by: 'decoy' }) + '\n',
      'utf-8',
    )

    assert.equal((await runCli([tempDir, '--all'])).code, 0)
    const withLedger = stripStamp(await readFile(consoleHtml(tempDir, 'business_V_1-0-0'), 'utf-8'))
    assert.equal(withLedger, baseline, 'a feedback-ledger.jsonl changes nothing')
    assert.equal(withLedger.includes('feedbackState'), false, 'no feedbackState is emitted')
    assert.equal(withLedger.includes('fb-001'), false, 'no ledger entry reaches the payload')
  })

  it('resolves citations to el.citations.sources map', async () => {
    // Write a source file
    const sourcesDir = join(tempDir, 'sources')
    await mkdir(sourcesDir, { recursive: true })
    await writeFile(
      join(sourcesDir, 'brief.md'),
      '# Project Brief\n\n## Overview\nEnterprise context\n',
      'utf8',
    )

    const citedModel = `---
title: "Cited Model"
model_version: "V_1-0-0"
level: 3
---

# NN Concept
## NN Concept: Enterprise Plan
  slug:: enterprise-plan
  sources:: "sources/brief.md#overview"

  Enterprise plan details.
`
    await writeFile(join(tempDir, 'models', 'cited_V_1-0-0_NN.md'), citedModel, 'utf-8')

    const res = await runCli([tempDir, 'cited_V_1-0-0'])
    assert.equal(res.code, 0)

    const htmlPath = consoleHtml(tempDir, 'cited_V_1-0-0')
    const htmlContent = withDecodedModel(await readFile(htmlPath, 'utf-8'))
    assert.ok(htmlContent.includes('citationsResolvedAt'))
    assert.ok(htmlContent.includes('sources/brief.md'))
  })

  it('fails loudly when mirror is missing in custom INNFO_CONSOLE_DIR', async () => {
    const emptyConsoleDir = await mkdtemp(join(tmpdir(), 'empty-console-dir-'))
    try {
      // Put only shell in emptyConsoleDir (no mirror)
      await writeFile(join(emptyConsoleDir, 'artifact_shell.html'), '<html></html>', 'utf-8')

      const res = await runCli([tempDir, '--all'], {
        env: { INNFO_CONSOLE_DIR: emptyConsoleDir },
      })
      assert.notEqual(res.code, 0, 'CLI should exit with non-zero when mirror missing')
      assert.ok(
        res.stderr.includes('console-payload.generated.cjs') ||
          res.stdout.includes('console-payload.generated.cjs'),
      )
    } finally {
      await rm(emptyConsoleDir, { recursive: true, force: true })
    }
  })

  it('succeeds in standalone environment with only shell, bundle, and mirror (R-EXP-02)', async () => {
    const standaloneDir = await mkdtemp(join(tmpdir(), 'standalone-console-dir-'))
    try {
      const repoConsoleDir = resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')
      const shellContent = await readFile(join(repoConsoleDir, 'artifact_shell.html'), 'utf-8')
      const bundleContent = await readFile(join(repoConsoleDir, 'nn-console.bundle.js'), 'utf-8')
      const mirrorContent = await readFile(
        join(repoConsoleDir, 'console-payload.generated.cjs'),
        'utf-8',
      )
      const cssContent = await readFile(join(repoConsoleDir, 'nn-ui.css'), 'utf-8')

      await writeFile(join(standaloneDir, 'artifact_shell.html'), shellContent, 'utf-8')
      await writeFile(join(standaloneDir, 'nn-console.bundle.js'), bundleContent, 'utf-8')
      await writeFile(join(standaloneDir, 'console-payload.generated.cjs'), mirrorContent, 'utf-8')
      await writeFile(join(standaloneDir, 'nn-ui.css'), cssContent, 'utf-8')

      const res = await runCli([tempDir, '--all'], {
        env: { INNFO_CONSOLE_DIR: standaloneDir },
      })
      assert.equal(res.code, 0, `Standalone export should exit with 0. stderr: ${res.stderr}`)

      const htmlPath = consoleHtml(tempDir, 'business_V_1-0-0')
      assert.equal(existsSync(htmlPath), true, 'Artifact produced in standalone mode')
    } finally {
      await rm(standaloneDir, { recursive: true, force: true })
    }
  })

  it('never lists a seeded sidecar or staging file as a model; a cogNNitive document is knowledge', async () => {
    const doc = (parent) =>
      `---\ntitle: "X"\nlevel: 3\nparent_spec:\n  name: "${parent}"\n---\n\n# NN Item\n`
    await mkdir(join(tempDir, 'sources', 'import'), { recursive: true })
    await mkdir(join(tempDir, 'staging'), { recursive: true })
    await writeFile(
      join(tempDir, 'sources', 'import', 'report.pdf_sidecar_NN.md'),
      doc('sidecar'),
      'utf-8',
    )
    await writeFile(
      join(tempDir, 'sources', 'import', 'prices.csv_sidecar_NN.md'),
      doc('business_V_0-2-0'),
      'utf-8',
    )
    await writeFile(
      join(tempDir, 'staging', 'Draft_business_NN.md'),
      doc('business_V_0-2-0'),
      'utf-8',
    )
    await writeFile(join(tempDir, 'Acme_cogNNitive_NN.md'), doc('cogNNitive'), 'utf-8')

    const res = await runCli([tempDir, '--list'])
    assert.equal(res.code, 0)
    assert.match(res.stdout, /models\/business_V_1-0-0_NN\.md/)
    assert.doesNotMatch(res.stdout, /sidecar/)
    assert.doesNotMatch(res.stdout, /staging/)
    // The record role is retired (S4b): the document is an ordinary model.
    assert.match(res.stdout, /Acme_cogNNitive_NN\.md/)
    assert.match(res.stdout, /\(2 models\)/)
  })

  it('prints stderr WARNING when parent_spec is not found at Tier 1', async () => {
    const modelWithParentSpec = `---
title: "Parent Spec Test Model"
model_version: "V_1-0-0"
parent_spec:
  name: "missing_blueprint_V_0-1-0"
level: 3
---

# NN Item
## NN Item: Example
  slug:: example
  name:: "Example"
`
    await writeFile(
      join(tempDir, 'models', 'parent_test_V_1-0-0_NN.md'),
      modelWithParentSpec,
      'utf-8',
    )
    const res = await runCli([tempDir, '--all'])
    assert.equal(res.code, 0)
    assert.ok(res.stderr.includes('WARNING: [export-console] Schema resolution for parent_spec'))
    assert.ok(res.stderr.includes('missing_blueprint_V_0-1-0'))
  })

  it('exports Master Domain Console domaiNN_console.html at workspace root with --domain (D14)', async () => {
    const res = await runCli([tempDir, '--domain'])
    assert.equal(res.code, 0)
    assert.match(res.stdout, /domaiNN_console\.html/)

    const domainPath = join(tempDir, 'domaiNN_console.html')
    const content = await readFile(domainPath, 'utf-8')
    assert.ok(content.includes('id="nn-model"'))
    assert.ok(content.includes('Domain'))
  })

  describe('--domain single-file console with views (S2c1)', () => {
    const PIPELINE = `registerView({
  title: 'Pipeline', icon: 'layout', order: 1, kind: 'readonly',
  mount(ctx) { ctx.container.textContent = 'pipeline mounted with ' + ctx.payload.model.elements.length + ' elements' },
})
`
    const METRICS_MODEL =
      '---\ntitle: "M"\nlevel: 3\nparent_spec:\n  name: "metrics_V_0-4-1"\n---\n\n# NN Item\n## NN Item: A\n  slug:: a\n  name:: "A"\n'
    const domainFile = () => join(tempDir, 'domaiNN_console.html')
    const addView = async (slug, code = PIPELINE, dir = join(tempDir, 'consoles', 'views')) => {
      await mkdir(dir, { recursive: true })
      await writeFile(join(dir, slug + '.js'), code, 'utf-8')
    }
    const metricsViews = () => join(tempDir, 'specs', 'bluepriNNts', 'metrics', 'assets')
    const rootFiles = async () =>
      (await readdir(tempDir, { withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name)
    const banner = async () => {
      const bundle = await readFile(
        resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console', 'nn-console.bundle.js'),
        'utf-8',
      )
      return bundle.match(/nn-console\.bundle\.js — single-file console runtime/)[0]
    }
    const stripStamp = (html) => html.replace(/"generated": "[^"]*"/g, '"generated": "<stamp>"')

    it('writes exactly one root file, overwrites it, and leaves old root bundle files alone', async () => {
      await writeFile(join(tempDir, 'nn-console.bundle.js'), '// old sibling', 'utf-8')
      await writeFile(join(tempDir, 'nn-ui.css'), '/* old css */', 'utf-8')
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const second = await runCli([tempDir, '--domain'])
      assert.equal(second.code, 0)
      assert.equal(
        second.stderr.match(/leftover from an earlier export/g)?.length,
        1,
        'warned once',
      )
      assert.match(second.stderr, /nn-console\.bundle\.js and nn-ui\.css/)
      assert.match(second.stderr, /not removed/)
      assert.deepEqual((await rootFiles()).sort(), [
        'domaiNN_console.html',
        'nn-console.bundle.js',
        'nn-ui.css',
      ])
      assert.equal(await readFile(join(tempDir, 'nn-console.bundle.js'), 'utf-8'), '// old sibling')
      assert.equal(await readFile(join(tempDir, 'nn-ui.css'), 'utf-8'), '/* old css */')
    })

    it('creates no sibling files on a fresh domain', async () => {
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      assert.deepEqual(await rootFiles(), ['domaiNN_console.html'])
    })

    it('does not warn about leftovers when there are none', async () => {
      const res = await runCli([tempDir, '--domain'])
      assert.equal(res.code, 0)
      assert.doesNotMatch(res.stderr, /leftover/)
    })

    it('inlines the bundle once, with no external script or stylesheet tags', async () => {
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const html = await readFile(domainFile(), 'utf-8')
      assert.equal(/<script[^>]*\ssrc=/.test(html), false, 'no script src')
      assert.equal(/<link[^>]*stylesheet/.test(html), false, 'no stylesheet link')
      assert.equal(html.split(await banner()).length - 1, 1, 'one bundle copy')
      assert.match(html, /<style>[\s\S]*--nn-bg[\s\S]*<\/style>/, 'css inlined')
    })

    it('lists every view in the header and tags its script', async () => {
      await addView('pipeline')
      await addView(
        'console-view-timeline',
        PIPELINE.replace('Pipeline', 'Timeline'),
        metricsViews(),
      )
      await writeFile(join(tempDir, 'models', 'm_V_1-0-0_NN.md'), METRICS_MODEL, 'utf-8')
      const res = await runCli([tempDir, '--domain'])
      assert.equal(res.code, 0, res.stderr)
      const html = await readFile(domainFile(), 'utf-8')
      const header = html.match(/<!-- nn-views[\s\S]*?-->/)[0]
      assert.match(
        header,
        /^pipeline domaiNN domaiNN:consoles\/views\/pipeline\.js sha256:[0-9a-f]{12}$/m,
      )
      assert.match(
        header,
        /^timeline bluepriNNt bluepriNNt:metrics\/assets\/console-view-timeline\.js sha256:[0-9a-f]{12}$/m,
      )
      assert.ok(
        html.includes(
          'data-nn-view="pipeline" data-nn-view-source="domaiNN:consoles/views/pipeline.js"',
        ),
      )
      assert.ok(html.includes('data-nn-view="timeline"'))
    })

    it('lists the metrics model in meta.models[] without a projection (view-derived)', async () => {
      const metricsModel = `---
title: "M"
level: 3
parent_spec:
  name: "metrics_V_0-4-1"
---

# NN Metrics
## NN Metrics: Revenue
slug:: revenue
metricValue:: <calculated>
metricFormula:: incidents x fee
metricType:: revenue
metricUnit:: USD
evolution:: [[Compound]]

# NN Variables
## NN Variables: Incidents
slug:: incidents
variableValue:: 20
variableType:: count
variableUnit:: incidents

# NN Evolution
## NN Evolution: Compound
slug:: compound
evolutionType:: compound
evolutionFactor:: 5

# NN Scenario
## NN Scenario: Year 1
slug:: year-1
scenarioMonths:: 12
`
      const bpAssetsDir = join(tempDir, 'specs', 'bluepriNNts', 'metrics', 'assets')
      await mkdir(bpAssetsDir, { recursive: true })
      await writeFile(
        join(bpAssetsDir, 'console-view-timeline.js'),
        `registerView({
          title: 'Timeline',
          icon: 'layout',
          order: 10,
          kind: 'readonly',
          mount(ctx) {
            const tbl = ctx.container.ownerDocument.createElement('table')
            tbl.className = 'nn-timeline-table'
            ctx.container.appendChild(tbl)
          },
        })\n`,
        'utf-8',
      )
      await writeFile(join(tempDir, 'models', 'm_V_1-0-0_NN.md'), metricsModel, 'utf-8')
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const html = await readFile(domainFile(), 'utf-8')
      const slot = modelOf(html)
      const summary = slot.meta.models.find((s) => s.blueprint === 'metrics')
      assert.ok(summary, JSON.stringify(slot.meta.models))
      assert.equal(
        summary.projection,
        undefined,
        'projection is view-derived, not exporter-derived',
      )
      assert.match(summary.sha256, /^[0-9a-f]{64}$/, 'meta.models entry carries the model sha256')
    })

    it('mounts the discovered timeline view as a tab, with no canonical/studio tabs and no global ids', async () => {
      const metricsModel = `---
title: "M"
level: 3
parent_spec:
  name: "metrics_V_0-4-1"
---

# NN Metrics
## NN Metrics: Revenue
slug:: revenue
metricValue:: <calculated>
metricFormula:: incidents x fee
metricType:: revenue
metricUnit:: USD
evolution:: [[Compound]]

# NN Variables
## NN Variables: Incidents
slug:: incidents
variableValue:: 20
variableType:: count
variableUnit:: incidents

# NN Evolution
## NN Evolution: Compound
slug:: compound
evolutionType:: compound
evolutionFactor:: 5

# NN Scenario
## NN Scenario: Year 1
slug:: year-1
scenarioMonths:: 12
`
      const bpAssetsDir = join(tempDir, 'specs', 'bluepriNNts', 'metrics', 'assets')
      await mkdir(bpAssetsDir, { recursive: true })
      await writeFile(
        join(bpAssetsDir, 'console-view-timeline.js'),
        `registerView({
          title: 'Timeline',
          icon: 'layout',
          order: 10,
          kind: 'readonly',
          mount(ctx) {
            const tbl = ctx.container.ownerDocument.createElement('table')
            tbl.className = 'nn-timeline-table'
            ctx.container.appendChild(tbl)
          },
        })\n`,
        'utf-8',
      )
      await writeFile(join(tempDir, 'models', 'm_V_1-0-0_NN.md'), metricsModel, 'utf-8')
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const dom = new JSDOM(await readFile(domainFile(), 'utf-8'), {
        url: 'http://localhost',
        runScripts: 'dangerously',
        beforeParse(w) {
          lendCompressionStreams(w)
          w.matchMedia = () => ({
            matches: false,
            addListener() {},
            removeListener() {},
            addEventListener() {},
            removeEventListener() {},
            dispatchEvent: () => false,
          })
        },
      })
      await pageBooted(dom)
      const doc = dom.window.document
      const tabs = [...doc.querySelectorAll('#nn-view-tabs [data-tab]')].map((b) => b.dataset.tab)
      assert.ok(tabs.includes('timeline'), JSON.stringify(tabs))
      assert.equal(tabs.includes('canonical'), false)
      assert.equal(tabs.includes('studio'), false)
      assert.equal(
        tabs.includes('review'),
        false,
        'Changes lives in the review dock, not the tab strip',
      )
      doc.querySelector('#nn-view-tabs [data-tab="timeline"]').click()
      const panel = doc.getElementById('nn-tab-timeline')
      assert.ok(
        panel.querySelector('.nn-timeline-table'),
        'timeline grid rendered into its own panel',
      )
      assert.equal(doc.getElementById('nn-timeline-grid'), null, 'no global timeline host id')
    })

    it('boots under jsdom, registers each view with id == slug and opens the Domain tab', async () => {
      await addView('pipeline')
      await addView('other', PIPELINE.replace('order: 1', 'order: 2').replace('Pipeline', 'Other'))
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const dom = new JSDOM(await readFile(domainFile(), 'utf-8'), {
        url: 'http://localhost',
        runScripts: 'dangerously',
        beforeParse(w) {
          lendCompressionStreams(w)
          w.matchMedia = () => ({
            matches: false,
            addListener() {},
            removeListener() {},
            addEventListener() {},
            removeEventListener() {},
            dispatchEvent: () => false,
          })
        },
      })
      await pageBooted(dom)
      const doc = dom.window.document
      const tabs = [...doc.querySelectorAll('#nn-view-tabs [data-tab]')].map((b) => b.dataset.tab)
      assert.ok(
        tabs.indexOf('pipeline') >= 0 && tabs.indexOf('other') > tabs.indexOf('pipeline'),
        'tabs come from the registry, ordered',
      )
      assert.ok(
        tabs.indexOf('explorer') < tabs.indexOf('pipeline'),
        'core tabs precede domain custom tabs',
      )
      assert.equal(doc.getElementById('nn-view-errors'), null, 'no registration errors')
      // The whole-domaiNN console lands on Domain (maintainer decision, 2026-11-24).
      assert.equal(doc.querySelector('#nn-view-tabs .nn-view-tab.active').dataset.tab, 'domain')
      doc.querySelector('#nn-view-tabs [data-tab="pipeline"]').click()
      assert.match(
        doc.getElementById('nn-tab-pipeline').textContent,
        /pipeline mounted with 2 elements/,
      )
    })

    it('fails before writing when a view is not a classic script', async () => {
      await addView('esm', "import x from './x.js'\n")
      const res = await runCli([tempDir, '--domain'])
      assert.notEqual(res.code, 0)
      assert.match(res.stderr, /domaiNN:consoles\/views\/esm\.js.*ES module syntax/)
      assert.equal(existsSync(domainFile()), false)
      assert.equal(
        existsSync(join(tempDir, 'artifacts')),
        false,
        'no per-model console is written either',
      )
    })

    it('fails naming both sources when a bluepriNNt and a domaiNN view share an id', async () => {
      await addView('timeline')
      await addView('console-view-timeline', PIPELINE, metricsViews())
      await writeFile(join(tempDir, 'models', 'm_V_1-0-0_NN.md'), METRICS_MODEL, 'utf-8')
      const res = await runCli([tempDir, '--domain'])
      assert.notEqual(res.code, 0)
      assert.match(res.stderr, /duplicate view id "timeline"/)
      assert.ok(res.stderr.includes('bluepriNNt:metrics/assets/console-view-timeline.js'))
      assert.ok(res.stderr.includes('domaiNN:consoles/views/timeline.js'))
      assert.equal(existsSync(domainFile()), false)
    })

    describe('validates everything before the first write', () => {
      const consoleSrc = resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')
      const ASSETS = [
        'artifact_shell.html',
        'nn-console.bundle.js',
        'console-payload.generated.cjs',
        'nn-ui.css',
      ]
      const assetsWith = async (name, { shell = (s) => s, omit = [] } = {}) => {
        const dir = join(tempDir, name)
        await mkdir(dir, { recursive: true })
        for (const file of ASSETS.filter((f) => !omit.includes(f))) {
          const text = await readFile(join(consoleSrc, file), 'utf-8')
          await writeFile(
            join(dir, file),
            file === 'artifact_shell.html' ? shell(text) : text,
            'utf-8',
          )
        }
        return { INNFO_CONSOLE_DIR: dir }
      }
      const untouched = async () => {
        assert.equal(existsSync(domainFile()), false, 'no domain file')
        assert.equal(existsSync(join(tempDir, 'artifacts')), false, 'no artifacts dir')
      }

      it('rejects a shell without the stylesheet link', async () => {
        const env = await assetsWith('no-css', {
          shell: (s) => s.replace(/<link rel="stylesheet" href="\.\/nn-ui\.css" ?\/>/, ''),
        })
        const res = await runCli([tempDir, '--domain'], { env })
        assert.notEqual(res.code, 0)
        assert.match(res.stderr, /stylesheet link/)
        await untouched()
      })

      it('rejects a shell without the viewport meta', async () => {
        const env = await assetsWith('no-meta', {
          shell: (s) => s.replace(/<meta name="viewport"[^>]*>/, ''),
        })
        const res = await runCli([tempDir, '--domain'], { env })
        assert.notEqual(res.code, 0)
        assert.match(res.stderr, /viewport meta/)
        await untouched()
      })

      it('rejects a shell without the nn:console-shell block', async () => {
        const env = await assetsWith('no-block', {
          shell: (s) => s.replace('<!-- nn:console-shell:end -->', ''),
        })
        const res = await runCli([tempDir, '--domain'], { env })
        assert.notEqual(res.code, 0)
        assert.match(res.stderr, /bundle script tags/)
        await untouched()
      })

      it('rejects a missing bundle', async () => {
        const env = await assetsWith('no-bundle', { omit: ['nn-console.bundle.js'] })
        const res = await runCli([tempDir, '--domain'], { env })
        assert.notEqual(res.code, 0)
        await untouched()
      })

      it('rejects a missing stylesheet file', async () => {
        const env = await assetsWith('no-css-file', { omit: ['nn-ui.css'] })
        const res = await runCli([tempDir, '--domain'], { env })
        assert.notEqual(res.code, 0)
        assert.match(res.stderr, /nn-ui\.css/)
        await untouched()
      })

      it('rejects a view that cannot be embedded', async () => {
        await addView('bad', 'var script = 3; var r = 1 <script >2\nregisterView({})\n')
        const res = await runCli([tempDir, '--domain'])
        assert.notEqual(res.code, 0)
        assert.match(res.stderr, /cannot be embedded/)
        await untouched()
      })
    })

    it('produces identical bytes for identical input apart from the generated stamp', async () => {
      await addView('pipeline')
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const first = await readFile(domainFile(), 'utf-8')
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const second = await readFile(domainFile(), 'utf-8')
      assert.equal(stripStamp(second), stripStamp(first))
      assert.ok(
        withDecodedModel(first).includes('"generated"'),
        'the stamp convention is still present',
      )
    })
  })

  describe('console asset resolution (d13)', () => {
    const consoleSrc = resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')
    const marked = async () =>
      (await readFile(join(consoleSrc, 'artifact_shell.html'), 'utf-8')).replace(
        '<title>',
        '<title>LEGACY-SHELL ',
      )

    it('prefers artifact_shell.html over the legacy artifact_blueprint.html copy', async () => {
      const env = await assetDir('both-shell-names', { legacy: await marked() })
      const res = await runCli([tempDir, '--domain'], { env })
      assert.equal(res.code, 0, res.stderr)
      const html = await readFile(join(tempDir, 'domaiNN_console.html'), 'utf-8')
      assert.doesNotMatch(html, /LEGACY-SHELL/, 'the current shell name wins')
    })

    it('falls back to artifact_blueprint.html when the current shell name is absent', async () => {
      const env = await assetDir('legacy-shell-only', { shell: false, legacy: await marked() })
      const res = await runCli([tempDir, '--domain'], { env })
      assert.equal(res.code, 0, res.stderr)
      const html = await readFile(join(tempDir, 'domaiNN_console.html'), 'utf-8')
      assert.match(html, /LEGACY-SHELL/, 'the legacy name is the fallback')
    })

    it('still reads a console whose model island uses the legacy innfo-model id', async () => {
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const file = join(tempDir, 'domaiNN_console.html')
      const html = await readFile(file, 'utf-8')
      assert.match(html, /id="nn-model"/)
      await writeFile(file, html.replace('id="nn-model"', 'id="innfo-model"'), 'utf-8')

      const res = await runCli([tempDir, '--status'])
      assert.equal(res.code, 0)
      assert.match(res.stdout, /Domain console: .* \[fresh\]/, 'the legacy island id is still read')
    })
  })

  describe('the console payload carries each model lifecycle as declared (lifecycle-field)', () => {
    /**
     * A view that hides finished work needs to know WHICH field carries a model's life and
     * whether the value it holds can move again. That is the bluepriNNt's declaration, not a
     * name spelled in this exporter: the coNNtent Video calls it status, a Procedure
     * Execution calls it state.
     */
    const SPEC = [
      '---',
      'title: "Runs"',
      'knowledge_version: "V_0-1-0"',
      '---',
      '',
      '# NN Concept Definition',
      '',
      '## NN Concept Definition: Run',
      'type:: list',
      'color:: blue',
      'storage:: distributed',
      'placement:: "runs/{slug}/"',
      '',
      '# NN Field Definition',
      '',
      '## NN Field Definition: state',
      'concept:: Run',
      'type:: select',
      'options:: [open, completed]',
      'transitions:: {"": ["open"], "open": ["completed"], "completed": []}',
      'description:: The stored lifecycle of the run.',
      '',
    ].join('\n')
    const RUN = (slug, state) =>
      [
        '---',
        'title: "' + slug + '"',
        'knowledge_version: "V_1-0-0"',
        'level: 3',
        'parent_spec:',
        '  name: Run_V_0-1-0',
        '  url: specs/bluepriNNts/run/spec_NN.md',
        '---',
        '',
        '# NN Run',
        '',
        '## NN Run: ' + slug,
        '  slug:: ' + slug,
        '  state:: ' + state,
        '',
      ].join('\n')

    const modelSlot = async () =>
      modelOf(await readFile(join(tempDir, 'domaiNN_console.html'), 'utf-8'))

    it('reports the declared lifecycle field, its value and the derived terminality', async () => {
      await mkdir(join(tempDir, 'specs', 'bluepriNNts', 'run'), { recursive: true })
      await writeFile(join(tempDir, 'specs', 'bluepriNNts', 'run', 'spec_NN.md'), SPEC, 'utf-8')
      for (const [slug, state] of [
        ['done-run', 'completed'],
        ['live-run', 'open'],
      ]) {
        await mkdir(join(tempDir, 'runs', slug), { recursive: true })
        await writeFile(join(tempDir, 'runs', slug, slug + '_run_NN.md'), RUN(slug, state), 'utf-8')
      }

      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const models = (await modelSlot()).meta.models
      const byId = (id) => models.find((m) => m.id === id)

      assert.deepEqual(byId('done-run').lifecycle, {
        field: 'state',
        value: 'completed',
        terminal: true,
      })
      assert.deepEqual(byId('live-run').lifecycle, {
        field: 'state',
        value: 'open',
        terminal: false,
      })
    })
  })

  describe('model identity in the console payload (d06)', () => {
    const DUP = (title, slug) =>
      `---\ntitle: "${title}"\nknowledge_version: "V_1-0-0"\nlevel: 3\n---\n\n# NN Item\n## NN Item: ${slug}\n  slug:: ${slug}\n`
    const modelSlot = async () =>
      modelOf(await readFile(join(tempDir, 'domaiNN_console.html'), 'utf-8'))

    it('keeps two same-named models in different folders distinct and both fresh', async () => {
      await mkdir(join(tempDir, 'a'), { recursive: true })
      await mkdir(join(tempDir, 'b'), { recursive: true })
      await writeFile(join(tempDir, 'a', 'dup_V_1-0-0_NN.md'), DUP('Dup A', 'alpha'), 'utf-8')
      await writeFile(join(tempDir, 'b', 'dup_V_1-0-0_NN.md'), DUP('Dup B', 'beta'), 'utf-8')

      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const slot = await modelSlot()
      const listed = slot.meta.models.map((m) => m.filePath).sort()
      assert.deepEqual(
        listed.filter((p) => p.endsWith('dup_V_1-0-0_NN.md')),
        ['a/dup_V_1-0-0_NN.md', 'b/dup_V_1-0-0_NN.md'],
        'each model is identified by its repository-relative path',
      )
      assert.deepEqual(
        [...new Set(slot.elements.map((el) => el.modelFile))]
          .filter((p) => p.endsWith('dup_V_1-0-0_NN.md'))
          .sort(),
        ['a/dup_V_1-0-0_NN.md', 'b/dup_V_1-0-0_NN.md'],
        'each element names its model by the same path',
      )

      const status = await runCli([tempDir, '--status'])
      assert.match(status.stdout, /a\/dup_V_1-0-0_NN\.md \[fresh\]/)
      assert.match(status.stdout, /b\/dup_V_1-0-0_NN\.md \[fresh\]/)

      const stale = await runCli([tempDir, '--stale'])
      assert.equal(stale.code, 0, stale.stderr)
      assert.match(
        stale.stdout,
        /All models are fresh/,
        'nothing is stale when only the names collide',
      )
    })

    it('still resolves a console whose entry carries the bare file name', async () => {
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const file = join(tempDir, 'domaiNN_console.html')
      const html = await readFile(file, 'utf-8')
      assert.ok(
        withDecodedModel(html).includes('"filePath":"models/business_V_1-0-0_NN.md"'),
        'the payload names the model by path',
      )

      // A console exported before the change (or a hand-written fixture) carries the bare name.
      const legacy = rewriteModelText(html, (json) =>
        json.replace(
          '"filePath":"models/business_V_1-0-0_NN.md"',
          '"filePath":"business_V_1-0-0_NN.md"',
        ),
      )
      assert.notEqual(legacy, html, 'the entry was rewritten to the bare file name')
      await writeFile(file, legacy, 'utf-8')

      const status = await runCli([tempDir, '--status'])
      assert.equal(status.code, 0)
      assert.match(
        status.stdout,
        /models\/business_V_1-0-0_NN\.md \[fresh\]/,
        'the basename form still resolves',
      )
      assert.match(status.stdout, /Domain console: .* \[fresh\]/)
    })
  })

  describe('domain console freshness (d05)', () => {
    const PIPELINE = (marker) => `registerView({

  title: 'Pipeline', icon: 'layout', order: 1, kind: 'readonly',
  mount(ctx) { ctx.container.textContent = '${marker}' },
})
`
    const domainFile = () => join(tempDir, 'domaiNN_console.html')
    const addView = async (code) => {
      await mkdir(join(tempDir, 'consoles', 'views'), { recursive: true })
      await writeFile(join(tempDir, 'consoles', 'views', 'pipeline.js'), code, 'utf-8')
    }

    it('re-exports the console with --stale when only a view script changed', async () => {
      await addView(PIPELINE('pipeline v1'))
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      assert.match((await runCli([tempDir, '--status'])).stdout, /Domain console: .* \[fresh\]/)

      await addView(PIPELINE('pipeline v2'))
      const res = await runCli([tempDir, '--stale'])
      assert.equal(res.code, 0, res.stderr)
      assert.doesNotMatch(res.stdout, /All models are fresh/)
      assert.match(res.stdout, /Exported 1 console artifact\(s\)/)
      assert.match(
        await readFile(domainFile(), 'utf-8'),
        /pipeline v2/,
        'the console was rewritten',
      )
    })

    it('re-exports the console with --stale when only the stylesheet changed', async () => {
      const env = await assetDir('stale-css')
      assert.equal((await runCli([tempDir, '--domain'], { env })).code, 0)
      assert.match(
        (await runCli([tempDir, '--status'], { env })).stdout,
        /Domain console: .* \[fresh\]/,
      )

      const cssPath = join(tempDir, 'stale-css', 'nn-ui.css')
      await writeFile(
        cssPath,
        `${await readFile(cssPath, 'utf-8')}\n.nn-mark-43 { color: #123456; }\n`,
        'utf-8',
      )
      const res = await runCli([tempDir, '--stale'], { env })
      assert.equal(res.code, 0, res.stderr)
      assert.doesNotMatch(res.stdout, /All models are fresh/)
      assert.match(res.stdout, /Exported 1 console artifact\(s\)/)
      assert.match(await readFile(domainFile(), 'utf-8'), /nn-mark-43/, 'the new CSS is inlined')
    })

    it('keeps an unchanged console fresh and exports nothing with --stale', async () => {
      await addView(PIPELINE('pipeline v1'))
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const res = await runCli([tempDir, '--stale'])
      assert.equal(res.code, 0, res.stderr)
      assert.match(res.stdout, /All models are fresh/)
      assert.doesNotMatch(res.stdout, /Exported 1 console artifact/)
    })

    // A changeset document is a `changeset`, never a model. The exporter still adds one
    // synthetic `<changes>` summary entry to `meta.models` for the console's Changes view,
    // and the freshness comparison counts models: that entry must not read as an extra
    // model, or a domain with changesets is stale forever.
    const CHANGESET = `---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://example.test/changes/spec_NN.md"\nblueprint_version: "V_0-2-0"\nstatus: applied\ntitle: "C"\n---\n\n# NN Change\n\n## NN Change: c-01\nop:: comment\ntarget:: Business Model@enterprise&tagline\nnotes:: "note"\n`
    const addChangeset = async (body = CHANGESET) => {
      await mkdir(join(tempDir, 'changes'), { recursive: true })
      await writeFile(join(tempDir, 'changes', 'c1_changes_NN.md'), body, 'utf-8')
    }

    it('keeps a console exported with changesets fresh, on export and on re-export', async () => {
      await addChangeset()
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      assert.match((await runCli([tempDir, '--status'])).stdout, /Domain console: .* \[fresh\]/)

      const again = await runCli([tempDir, '--stale'])
      assert.equal(again.code, 0, again.stderr)
      assert.match(again.stdout, /All models are fresh/, 'a re-export has nothing left to do')
      assert.doesNotMatch(again.stdout, /Exported 1 console artifact/)
      assert.match((await runCli([tempDir, '--status'])).stdout, /Domain console: .* \[fresh\]/)
    })

    it('still reads a real model edit beside the changesets as stale', async () => {
      await addChangeset()
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const modelPath = join(tempDir, 'models', 'business_V_1-0-0_NN.md')
      await writeFile(
        modelPath,
        `${await readFile(modelPath, 'utf-8')}\n  extra:: value\n`,
        'utf-8',
      )

      assert.match(
        (await runCli([tempDir, '--status'])).stdout,
        /models\/business_V_1-0-0_NN\.md \[stale\]/,
        'a changed model document is still compared',
      )
      const res = await runCli([tempDir, '--stale'])
      assert.match(res.stdout, /Exported 1 console artifact\(s\)/)
    })
  })

  describe('Changes collection in the domain payload', () => {
    const domainFile = () => join(tempDir, 'domaiNN_console.html')
    const modelSlot = async () => modelOf(await readFile(domainFile(), 'utf-8'))

    const changeset = (status, title) =>
      `---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://example.test/changes/spec_NN.md"\nblueprint_version: "V_0-2-0"\nstatus: ${status}\ntitle: "${title}"\n---\n\n# NN Change\n\n## NN Change: c-01\nop:: comment\ntarget:: Business Model@enterprise&tagline\nnotes:: "note"\nevidence:: sources/brief.md@## Overview\n`

    it('carries every changeset with evidence, and [] with no changes/', async () => {
      // No changes/ directory: the collection is empty.
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      assert.deepEqual((await modelSlot()).changes, [])

      await mkdir(join(tempDir, 'changes'), { recursive: true })
      await writeFile(
        join(tempDir, 'changes', 'a_reviewer_1_changes_NN.md'),
        changeset('proposed', 'A'),
        'utf-8',
      )
      await writeFile(
        join(tempDir, 'changes', 'b_reviewer_2_changes_NN.md'),
        changeset('applied', 'B'),
        'utf-8',
      )

      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const model = await modelSlot()
      assert.equal(model.changes.length, 2)
      const change = model.changes[0].changes[0]
      assert.equal(change.evidence, 'sources/brief.md@## Overview')
      // Never written into a model.
      const modelFile = await readFile(join(tempDir, 'models', 'business_V_1-0-0_NN.md'), 'utf-8')
      assert.doesNotMatch(modelFile, /evidence::/)
    })

    it('Change elements carry their changeset reviewer, origin and run', async () => {
      await mkdir(join(tempDir, 'changes'), { recursive: true })
      await writeFile(
        join(tempDir, 'changes', 'c1_changes_NN.md'),
        `---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://example.test/changes/spec_NN.md"\nblueprint_version: "V_0-2-0"\nstatus: applied\ntitle: "C"\nauthor: "agent"\nreviewer: "lucas"\norigin: "console"\nrun: "run-7@draft"\n---\n\n# NN Change\n\n## NN Change: c-01\nop:: comment\ntarget:: business@enterprise\nnotes:: "note"\n`,
        'utf-8',
      )
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const slot = await modelSlot()
      assert.equal(
        slot.elements.some((el) => el.concept === 'Change'),
        false,
        'the payload carries each change once, in the ledger',
      )
      const changeEl = nnUI
        .expandLedger(slot)
        .elements.find((el) => el.concept === 'Change' && String(el.location).includes('c-01'))
      assert.ok(changeEl, 'the changes collection embeds the Change element')
      assert.equal(changeEl.fields.reviewer, 'lucas')
      assert.equal(changeEl.fields.origin, 'console')
      assert.equal(changeEl.fields.run, 'run-7@draft')
      const record = slot.changes[0]
      assert.equal(record.reviewer, 'lucas')
      assert.equal(record.origin, 'console')
      assert.equal(record.run, 'run-7@draft')
    })

    it('an add_model Change element carries its blueprint_name', async () => {
      await mkdir(join(tempDir, 'changes'), { recursive: true })
      await writeFile(
        join(tempDir, 'changes', 'c2_changes_NN.md'),
        `---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://example.test/changes/spec_NN.md"\nblueprint_version: "V_0-2-0"\nstatus: proposed\ntitle: "C"\nauthor: "agent"\n---\n\n# NN Change\n\n## NN Change: c-02\nop:: add_model\ntarget:: innovation_2026\nblueprint_name:: innovation\nblueprint_url:: "https://example.test/innovation/spec_NN.md"\n`,
        'utf-8',
      )
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const slot = nnUI.expandLedger(await modelSlot())
      const changeEl = slot.elements.find(
        (el) => el.concept === 'Change' && String(el.location).includes('c-02'),
      )
      assert.ok(changeEl, 'the changes collection embeds the Change element')
      assert.equal(changeEl.fields.blueprint_name, 'innovation')
    })
  })

  describe('D14 remainder: every model, history, source index, embed threshold, size budget', () => {
    const domainFile = () => join(tempDir, 'domaiNN_console.html')
    const modelSlot = async () => modelOf(await readFile(domainFile(), 'utf-8'))

    it('embeds every model of the domaiNN in the domain payload', async () => {
      await writeFile(
        join(tempDir, 'models', 'second_V_1-0-0_NN.md'),
        `---\ntitle: "Second Model"\nknowledge_version: "V_1-0-0"\nlevel: 3\n---\n\n# NN Widget\n## NN Widget: Gauge\n  slug:: gauge\n\n  A widget.\n`,
        'utf-8',
      )
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const slot = await modelSlot()
      assert.deepEqual(
        slot.meta.models.map((m) => m.filePath).sort(),
        ['models/business_V_1-0-0_NN.md', 'models/second_V_1-0-0_NN.md'],
        'every model is listed in meta.models',
      )
      const concepts = new Set(slot.elements.map((el) => el.concept))
      assert.ok(concepts.has('Stakeholders'), 'first model elements are embedded')
      assert.ok(concepts.has('Widget'), 'second model elements are embedded')
    })

    it('surfaces the Sources, Artifacts and Procedures catalogs as console models, but never the entrypoint or changesets', async () => {
      // The allowlisted core catalogs are role `catalog`; the exporter opts them in.
      await writeFile(
        join(tempDir, 'sources_NN.md'),
        `---\ntitle: "Sources Catalog"\nlevel: 3\nparent_spec:\n  name: "sources"\n---\n\n# NN Source\n## NN Source: Report\n  slug:: report\n  format:: md\n`,
        'utf-8',
      )
      await writeFile(
        join(tempDir, 'artifacts_NN.md'),
        `---\ntitle: "Artifacts Catalog"\nlevel: 3\nparent_spec:\n  name: "artifacts"\n---\n\n# NN Artifact\n## NN Artifact: Report\n  slug:: report\n  format:: model\n`,
        'utf-8',
      )
      await writeFile(
        join(tempDir, 'procedures_NN.md'),
        `---\ntitle: "Procedures Catalog"\nlevel: 3\nparent_spec:\n  name: "procedures"\n---\n\n# NN Procedure\n## NN Procedure: Run\n  slug:: run\n`,
        'utf-8',
      )
      // The entrypoint carries structural, unslugged elements: it must stay excluded,
      // or the frozen-slug gate would reject the whole export.
      await writeFile(
        join(tempDir, 'domaiNN_NN.md'),
        `---\ntitle: "Domain"\nlevel: 3\nparent_spec:\n  name: "workspace"\n---\n\n# NN Workspace\n## NN Workspace: My Domain\nknowledge_dir:: kNNowledge/\n`,
        'utf-8',
      )
      // Changesets are role `changeset` (a collection, never a model): they must stay
      // out of the model set, and their presence must not break the export.
      await mkdir(join(tempDir, 'changes'), { recursive: true })
      await writeFile(
        join(tempDir, 'changes', 'c1_changes_NN.md'),
        `---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://example.test/changes/spec_NN.md"\nblueprint_version: "V_0-2-0"\nstatus: applied\ntitle: "C"\n---\n\n# NN Change\n\n## NN Change: c-01\nop:: comment\ntarget:: business@enterprise\nnotes:: "a note"\n`,
        'utf-8',
      )

      const res = await runCli([tempDir, '--domain'])
      assert.equal(res.code, 0, res.stderr)
      const slot = await modelSlot()
      assert.deepEqual(
        slot.meta.models.map((m) => m.filePath).sort(),
        [
          '<changes>',
          'artifacts_NN.md',
          'models/business_V_1-0-0_NN.md',
          'procedures_NN.md',
          'sources_NN.md',
        ],
        'the allowlisted catalogs join the model set; the changes collection is a model while the entrypoint and the changeset document stay out',
      )
      assert.ok(
        slot.elements.some((el) => el.concept === 'Source' && el.modelId === 'sources'),
        'the Sources catalog elements are embedded as a model',
      )
      assert.ok(
        slot.elements.some((el) => el.concept === 'Artifact' && el.modelId === 'artifacts'),
        'the Artifacts catalog elements are embedded as a model',
      )
      assert.ok(
        slot.elements.some((el) => el.concept === 'Procedure' && el.modelId === 'procedures'),
        'the Procedures catalog elements are embedded as a model',
      )
    })

    it('embeds refs into the sorted ledger, not history', async () => {
      const model = (title, slug) =>
        `---\ntitle: "${title}"\nknowledge_version: "V_1-0-0"\nlevel: 3\n---\n\n# NN Widget\n## NN Widget: Gauge\n  slug:: ${slug}\n\n  A widget.\n`
      await writeFile(
        join(tempDir, 'models', 'second_V_1-0-0_NN.md'),
        model('Second', 'gauge'),
        'utf-8',
      )
      await writeFile(
        join(tempDir, 'models', 'third_V_1-0-0_NN.md'),
        model('Third', 'gauge'),
        'utf-8',
      )
      await mkdir(join(tempDir, 'changes'), { recursive: true })
      const changeset = (stamp, ...changes) =>
        `---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://example.test/changes/spec_NN.md"\nblueprint_version: "V_0-2-0"\nstatus: applied\ntitle: "C"\n---\n\n# NN Change\n\n${changes
          .map(
            ([id, target]) =>
              `## NN Change: ${id}\nop:: comment\ntarget:: ${target}\nnotes:: "a note"\nauthor:: OpenCode\n`,
          )
          .join('\n')}`
      // Written oldest first; the payload ledger is newest first, so the refs must
      // follow the sorted order, not the load order.
      await writeFile(
        join(tempDir, 'changes', 'c1_20260101T000000Z_changes_NN.md'),
        changeset('1', ['c-01', 'business@enterprise'], ['c-02', 'second@gauge']),
        'utf-8',
      )
      await writeFile(
        join(tempDir, 'changes', 'c2_20260102T000000Z_changes_NN.md'),
        changeset('2', ['c-03', 'third@gauge'], ['c-04', 'business@enterprise']),
        'utf-8',
      )
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const slot = await modelSlot()
      const withRefs = slot.elements.filter((e) => Array.isArray(e.changeRefs))
      assert.ok(withRefs.length >= 3, 'the elements the changes name carry refs')
      for (const el of slot.elements) {
        assert.equal(el.history, undefined, `${el.slug}: no baked history`)
        assert.equal(el.historyTotal, undefined, `${el.slug}: no historyTotal`)
      }
      const targetOf = (el, [i, j]) => slot.changes[i].changes[j].target
      for (const el of withRefs) {
        for (const ref of el.changeRefs) {
          const target = targetOf(el, ref)
          assert.ok(
            target.endsWith(`@${el.slug}`) &&
              String(el.modelId).startsWith(target.slice(0, target.indexOf('@'))),
            `${el.modelId}/${el.slug}: ref ${ref} points at ${target}`,
          )
        }
      }
      const enterprise = slot.elements.find((e) => e.slug === 'enterprise')
      assert.equal(enterprise.changeRefs.length, 2)
      assert.equal(slot.changes[0].path > slot.changes[1].path, true, 'the ledger is newest first')
      assert.equal(
        Object.prototype.hasOwnProperty.call(enterprise, 'provenance'),
        false,
        'no per-element provenance map ships: the console has no reader for it',
      )
    })

    it('embeds the per-element source index and the model file-level source', async () => {
      await mkdir(join(tempDir, 'sources'), { recursive: true })
      await writeFile(
        join(tempDir, 'sources', 'brief.md'),
        '# Brief\n\n## Overview\nEnterprise context\n',
        'utf8',
      )
      await writeFile(
        join(tempDir, 'models', 'cited_V_1-0-0_NN.md'),
        `---\ntitle: "Cited"\nknowledge_version: "V_1-0-0"\nlevel: 3\n---\n\n# NN Concept\n## NN Concept: Enterprise Plan\n  slug:: enterprise-plan\n  sources:: "sources/brief.md#overview"\n\n  Details.\n`,
        'utf-8',
      )
      assert.equal((await runCli([tempDir, '--domain'])).code, 0)
      const slot = await modelSlot()
      const el = slot.elements.find((e) => e.slug === 'enterprise-plan')
      assert.ok(
        el && el.citations && Array.isArray(el.citations.sources),
        'source index embedded on the element',
      )
      assert.equal(el.citations.sources[0].path, 'sources/brief.md')
      assert.equal(el.citations.sources[0].exists, true)
      assert.equal('excerpt' in el.citations.sources[0], false, 'no source content ships')
      const cited = slot.meta.models.find((m) => m.filePath === 'models/cited_V_1-0-0_NN.md')
      assert.deepEqual(
        cited.sources,
        ['kNNowledge/cited_V_1-0-0_NN.md'],
        'the model file-level source is embedded',
      )
    })

    it('the export reads no cited source: citations are path, anchor and existence', async () => {
      await mkdir(join(tempDir, 'sources'), { recursive: true })
      const SECRET = 'ROW-BODY-MARKER-4242'
      const csv = join(tempDir, 'sources', 'data.csv')
      await writeFile(csv, `id,note\nrow-1,${SECRET}\n`, 'utf8')
      await writeFile(
        join(tempDir, 'models', 'csvref_V_1-0-0_NN.md'),
        `---\ntitle: "CsvRef"\nknowledge_version: "V_1-0-0"\nlevel: 3\n---\n\n# NN Concept\n## NN Concept: Big\n  slug:: big\n  sources:: "sources/data.csv@row-1"\n`,
        'utf-8',
      )
      await mkdir(join(tempDir, 'changes'), { recursive: true })
      await writeFile(
        join(tempDir, 'changes', 'a_reviewer_1_changes_NN.md'),
        `---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://example.test/changes/spec_NN.md"\nblueprint_version: "V_0-2-0"\nstatus: applied\ntitle: "A"\n---\n\n# NN Change\n\n## NN Change: c-01\nop:: comment\ntarget:: Business Model@enterprise&tagline\nnotes:: "note"\nevidence:: sources/data.csv@row-1\n`,
        'utf-8',
      )
      const readPaths = []
      const realRead = fsSync.readFileSync
      fsSync.readFileSync = function (path, ...rest) {
        readPaths.push({ path: String(path), stack: new Error('read').stack })
        return realRead.call(this, path, ...rest)
      }
      let res
      try {
        res = await runCli([tempDir, '--domain'])
      } finally {
        fsSync.readFileSync = realRead
      }
      assert.equal(res.code, 0, res.stderr)
      // The Files inventory (readLineageSnapshot) reads every file under sources/ for its
      // own view; that is not a citation path and is out of this requirement.
      assert.deepEqual(
        readPaths
          .filter((r) => r.path.replace(/\\/g, '/').endsWith('sources/data.csv'))
          .filter((r) => !r.stack.includes('readLineageSnapshot'))
          .map((r) => r.stack),
        [],
        'no citation path reads the cited CSV',
      )
      const raw = await readFile(domainFile(), 'utf-8')
      const slot = modelOf(raw)
      // The change evidence ships as its ledger cell only: the browser turns it into a link.
      assert.equal(slot.changes[0].changes[0].evidence, 'sources/data.csv@row-1')
      const cites = [slot.elements.find((e) => e.slug === 'big').citations.sources[0]]
      for (const cite of cites) {
        assert.equal(JSON.stringify(cite).includes(SECRET), false, 'no cell of the source ships')
        assert.equal(cite.path, 'sources/data.csv')
        assert.equal(cite.anchor, 'row-1')
        assert.equal(cite.exists, true)
        for (const key of ['excerpt', 'truncated', 'sha256', 'version'])
          assert.equal(key in cite, false, `no ${key}`)
      }
    })

    it('fails an oversized export through the size budget and writes no artifact', async () => {
      const viewsDir = join(tempDir, 'consoles', 'views')
      await mkdir(viewsDir, { recursive: true })
      await writeFile(
        join(viewsDir, 'huge.js'),
        `/* ${'x'.repeat(CONSOLE_SIZE_BUDGET.failBytes + 1_000_000)} */\n`,
        'utf-8',
      )
      const res = await runCli([tempDir, '--domain'])
      assert.notEqual(res.code, 0, 'an oversized export must fail')
      assert.match(res.stderr, new RegExp(`larger than ${CONSOLE_SIZE_BUDGET.failBytes} B`))
      assert.equal(existsSync(domainFile()), false, 'no artifact is written on budget failure')
    })
  })
})

describe('domain console schema slot carries marker and matrix definitions (S3b P1-11)', () => {
  let root
  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-matrix-defs-'))
    const dir = join(root, 'specs', 'bluepriNNts', 'journey')
    await mkdir(dir, { recursive: true })
    await writeFile(
      join(dir, 'spec_NN.md'),
      `---
level: 2
spec_version: V_0-1-0
title: "Journey"
---

# NN Concept Definition
## NN Concept Definition: Step
type:: text

# NN Marker Definition
## NN Marker Definition: Active
widget:: boolean

# NN Matrix Definition
## NN Matrix Definition: Journey map
source:: Step
target:: Step
values:: [Max, High, Low]
widget:: set
`,
      'utf-8',
    )
    await mkdir(join(root, 'models'), { recursive: true })
    await writeFile(
      join(root, 'models', 'j_journey_V_1-0-0_NN.md'),
      `---
title: "journey"
model_version: "V_1-0-0"
level: 3
parent_spec:
  name: "journey_V_0-1-0"
---

# NN Step
## NN Step: A
  slug:: a
`,
      'utf-8',
    )
  })
  after(() => rm(root, { recursive: true, force: true }))

  it('exports markers and matrices with widgetType and values in the domain nn-schema slot', async () => {
    const res = await runCli([root, '--domain'])
    assert.equal(res.code, 0, res.stderr)
    const html = await readFile(join(root, 'domaiNN_console.html'), 'utf-8')
    const m = html.match(/<script type="application\/json" id="nn-schema">([\s\S]*?)<\/script>/)
    const schema = JSON.parse(m[1])
    assert.deepEqual(
      schema.matrices.map((x) => [x.name, x.widgetType, x.values]),
      [['Journey map', 'set', ['Max', 'High', 'Low']]],
    )
    assert.deepEqual(schema.markers?.map((x) => [x.name, x.widgetType]) ?? [], [])
  })
})

describe('domain console schema slot reports shadowed procedures (L2.5.3, no silent drop)', () => {
  let root
  const blueprint = (title, procs) => `---
level: 2
spec_version: V_0-1-0
title: "${title}"
procedures:
${procs.map((p) => `  - id: ${p.id}\n    name: "${p.name}"\n    path: ${p.path}`).join('\n')}
---

# NN Concept Definition
## NN Concept Definition: Item
type:: text
`
  const model = (parent, title) => `---
title: "${title}"
model_version: "V_1-0-0"
level: 3
parent_spec:
  name: "${parent}"
---

# NN Item
## NN Item: A
  slug:: a
`

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-shadowed-procs-'))
    const specs = join(root, 'specs', 'bluepriNNts')
    for (const [name, procs] of [
      [
        'alpha',
        [
          { id: 'check', name: 'Alpha check', path: 'procedures/check_alpha_NN.md' },
          { id: 'only-alpha', name: 'Only alpha', path: 'procedures/only_alpha_NN.md' },
        ],
      ],
      ['beta', [{ id: 'check', name: 'Beta check', path: 'procedures/check_beta_NN.md' }]],
    ]) {
      await mkdir(join(specs, name), { recursive: true })
      await writeFile(join(specs, name, 'spec_NN.md'), blueprint(name, procs), 'utf-8')
    }
    await mkdir(join(root, 'models'), { recursive: true })
    await writeFile(
      join(root, 'models', 'a1_alpha_V_1-0-0_NN.md'),
      model('alpha_V_0-1-0', 'A1'),
      'utf-8',
    )
    await writeFile(
      join(root, 'models', 'a2_alpha_V_1-0-0_NN.md'),
      model('alpha_V_0-1-0', 'A2'),
      'utf-8',
    )
    await writeFile(
      join(root, 'models', 'b1_beta_V_1-0-0_NN.md'),
      model('beta_V_0-1-0', 'B1'),
      'utf-8',
    )
  })
  after(() => rm(root, { recursive: true, force: true }))

  it('carries both same-id procedures, the loser marked shadowed by the winner source', async () => {
    const res = await runCli([root, '--domain'])
    assert.equal(res.code, 0, res.stderr)
    const html = await readFile(join(root, 'domaiNN_console.html'), 'utf-8')
    const m = html.match(/<script type="application\/json" id="nn-schema">([\s\S]*?)<\/script>/)
    const procs = JSON.parse(m[1]).procedures
    const checks = procs.filter((p) => p.id === 'check')
    assert.equal(checks.length, 2, 'both same-id procedures are carried')
    const winner = checks.find((p) => p.status === 'selected')
    const loser = checks.find((p) => p.status === 'shadowed')
    assert.equal(winner.path, 'procedures/check_alpha_NN.md')
    assert.equal(loser.path, 'procedures/check_beta_NN.md')
    assert.equal(loser.shadowed_by, 'alpha_V_0-1-0')
  })

  it('does not report a procedure repeated by several models of the same blueprint as shadowed', async () => {
    const res = await runCli([root, '--domain'])
    assert.equal(res.code, 0, res.stderr)
    const html = await readFile(join(root, 'domaiNN_console.html'), 'utf-8')
    const procs = JSON.parse(
      html.match(/<script type="application\/json" id="nn-schema">([\s\S]*?)<\/script>/)[1],
    ).procedures
    const only = procs.filter((p) => p.id === 'only-alpha')
    assert.deepEqual(
      only.map((p) => p.status),
      ['selected'],
    )
    assert.equal(procs.filter((p) => p.status === 'selected').length, 2)
    assert.equal(procs.length, 3)
  })
})

describe('CLI argument surface (d09)', () => {
  let root

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-cli-args-'))
    await mkdir(join(root, 'models'), { recursive: true })
    await writeFile(
      join(root, 'models', 'business_V_1-0-0_NN.md'),
      `---
title: "Business"
model_version: "V_1-0-0"
level: 3
---

# NN Stakeholder
## NN Stakeholder: Enterprise
  slug:: enterprise
`,
      'utf-8',
    )
  })

  after(async () => {
    await rm(root, { recursive: true, force: true })
  })

  const nothingWritten = () => {
    assert.equal(existsSync(join(root, 'domaiNN_console.html')), false)
    assert.equal(existsSync(join(root, 'artifacts')), false)
  }

  it('refuses an unrecognised flag, names it and lists the flags the CLI accepts', async () => {
    for (const argv of [[root, '--no-opne'], ['--no-opne']]) {
      const res = await runCli(argv, { subprocess: true })
      assert.equal(res.code, 2, res.stdout + res.stderr)
      assert.match(res.stderr, /--no-opne/, 'the message names the flag')
      for (const flag of [
        '--domain',
        '--view',
        '--new-view',
        '--filter',
        '--all',
        '--stale',
        '--status',
        '--list',
        '--tree',
        '--no-open',
      ]) {
        assert.ok(res.stderr.includes(flag), `the message lists ${flag}`)
      }
      assert.equal(res.stdout, '')
      nothingWritten()
    }
  })

  it('refuses a flag whose value is missing, naming the flag', async () => {
    for (const flag of [
      '--filter',
      '--template',
      '--blueprint',
      '--title',
      '--new-view',
      '--view',
    ]) {
      const res = await runCli([root, flag], { subprocess: true })
      assert.equal(res.code, 2, `${flag}: ${res.stdout}${res.stderr}`)
      assert.ok(res.stderr.includes(flag), `${flag}: the message names the flag`)
      assert.equal(res.stdout, '')
      nothingWritten()
    }
  })

  it('still reads a bare positional as a model name and a known flag as a flag', async () => {
    const listed = await runCli([root, '--list'], { subprocess: true })
    assert.equal(listed.code, 0, listed.stderr)
    assert.match(listed.stdout, /business_V_1-0-0_NN\.md/)

    const scoped = await runCli([root, 'business'], { subprocess: true })
    assert.equal(scoped.code, 0, scoped.stderr)
    assert.match(scoped.stdout, /Exported 1 console artifact\(s\)/)
    assert.equal(
      existsSync(join(root, 'domaiNN_console.html')),
      false,
      'a model scope writes no domain file',
    )
  })
})

/**
 * `writeConsole` shares one delivery rule and one return contract with the MCP, so
 * these tests drive the writer directly: what a delivery export drops, when a frozen
 * delivery is refused, and which fields a return may carry.
 */
describe('writeConsole: delivery guard and return contract', () => {
  let root
  const MODEL_ID = 'business_V_1-0-0'

  // The operating data a delivery page must never show: one element of a cost concept,
  // and budget, cost, ledger and prompt fields on an element that stays.
  const MODEL = `---
title: "Delivery Business Model"
model_version: "V_1-0-0"
level: 3
---

# NN Stakeholders
## NN Stakeholders: Enterprise
  slug:: enterprise
  name:: "Enterprise"
  budget:: "$100k"
  cost:: "42 USD"
  image_prompt:: "a lighthouse at dusk"
  ledger:: "L-77"

  Leading enterprise tier.

# NN Cost
## NN Cost: Vendor Spend
  slug:: vendor-spend
  name:: "Vendor Spend"

# NN RevenueStream
## NN RevenueStream: Subscription
  slug:: subscription
  name:: "Subscription"
  pricing:: "$50k/yr"
`

  // A domain view, so a lone-view export has a view to select, plus a data module whose
  // facts exercise the recursive `viewData` half of the strip.
  const PROBE_VIEW = `registerView({ title: 'Probe', icon: 'layout', order: 1, mount(ctx) { ctx.container.textContent = 'probe' } })\n`
  const PROBE_VIEW_DATA = `export function collect() {
  return {
    keep: 'kept',
    cost: 'SENTINEL-COST',
    nested: { budget: 'SENTINEL-BUDGET', ledger: 'SENTINEL-LEDGER', image_prompt: 'SENTINEL-PROMPT' },
  }
}
`

  const LEAK_FIELD =
    /^(cost|costs|budget|budgets|spend|ledger|prompt|image_prompt|prompts|negative_prompt)$/i
  const LEAK_VALUE = ['$100k', '42 USD', 'a lighthouse at dusk', 'L-77']
  const VIEW_DATA_LEAK = ['SENTINEL-COST', 'SENTINEL-BUDGET', 'SENTINEL-LEDGER', 'SENTINEL-PROMPT']
  const slot = (html, id) => (id === 'nn-model' ? modelOf(html) : JSON.parse(slotTextOf(html, id)))
  const leakyFieldNames = (model) =>
    model.elements.flatMap((el) => Object.keys(el.fields || {})).filter((k) => LEAK_FIELD.test(k))

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-writeconsole-'))
    await mkdir(join(root, 'models'), { recursive: true })
    await writeFile(join(root, 'models', `${MODEL_ID}_NN.md`), MODEL, 'utf-8')
    await mkdir(join(root, 'consoles', 'views'), { recursive: true })
    await writeFile(join(root, 'consoles', 'views', 'probe.js'), PROBE_VIEW, 'utf-8')
    await writeFile(join(root, 'consoles', 'views', 'probe.data.mjs'), PROBE_VIEW_DATA, 'utf-8')
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  /** Cost, budget, ledger and prompt are gone from the page and from its payload. */
  const assertOperatingDataDropped = (html) => {
    const model = slot(html, 'nn-model')
    assert.deepEqual(leakyFieldNames(model), [], 'no cost, budget, ledger or prompt field survives')
    assert.deepEqual(
      model.elements.map((el) => el.concept).filter((c) => /cost|budget|ledger|spend/i.test(c)),
      [],
      'the cost concept element is dropped',
    )
    const { probe } = slot(html, 'nn-view-data')
    assert.deepEqual(
      Object.keys(probe).sort(),
      ['keep', 'nested'],
      'the facts that are not operating data stay',
    )
    assert.deepEqual(probe.nested, {}, 'the nested operating data is dropped')
    for (const value of [...LEAK_VALUE, ...VIEW_DATA_LEAK]) {
      assert.equal(withDecodedModel(html).includes(value), false, `${value} is not in the page`)
    }
  }

  it('drops cost, budget, ledger and prompt for a delivery scope object', async () => {
    const { writeConsole } = await import('../scripts/export-console.mjs')
    const plain = await writeConsole({ rootDir: root, scope: { models: [MODEL_ID] }, open: false })
    const plainHtml = await readFile(plain.path, 'utf-8')
    // The fixture really carries the data: the same export without a delivery scope keeps it.
    assert.deepEqual(leakyFieldNames(slot(plainHtml, 'nn-model')).sort(), [
      'budget',
      'cost',
      'image_prompt',
      'ledger',
    ])
    for (const value of [...LEAK_VALUE, ...VIEW_DATA_LEAK]) {
      assert.equal(
        withDecodedModel(plainHtml).includes(value),
        true,
        `${value} is exported when nothing marks the page a delivery`,
      )
    }

    const delivery = await writeConsole({
      rootDir: root,
      scope: { delivery: { series: 's', episode: 'e', version: 1 }, models: [MODEL_ID] },
      open: false,
    })
    assert.equal(delivery.relativePath, 'series/s/episodes/e/deliveries/v1/e_delivery.html')
    assert.equal(delivery.status, 'written')
    assertOperatingDataDropped(await readFile(delivery.path, 'utf-8'))
  })

  it('drops the same data for another view whose write is staged', async () => {
    const { writeConsole } = await import('../scripts/export-console.mjs')
    const staging = join(root, 'staging_tmp')
    await mkdir(staging, { recursive: true })

    const res = await writeConsole({
      rootDir: root,
      stagingDir: staging,
      scope: { view: 'probe', model: MODEL_ID },
      open: false,
    })
    assert.equal(res.status, 'written')
    assert.equal(
      res.path,
      join(staging, `${MODEL_ID}_console.html`),
      'the staged copy is the file that was written',
    )
    assertOperatingDataDropped(await readFile(res.path, 'utf-8'))
  })

  // A delivery is immutable. Both write shapes — staged and straight to the final path —
  // apply that one rule, and a refused write renders nothing, so it logs nothing.
  const frozenDelivery = async () => {
    const finalDir = join(root, 'deliveries', 'v1')
    await mkdir(finalDir, { recursive: true })
    const finalPath = join(finalDir, 'probe_delivery.html')
    await writeFile(finalPath, 'existing', 'utf8')
    return finalPath
  }

  it('refuses a staged delivery over an existing final file before rendering it', async () => {
    const { writeConsole } = await import('../scripts/export-console.mjs')
    const finalPath = await frozenDelivery()
    const staging = join(root, 'staging_tmp')
    await mkdir(staging, { recursive: true })
    const logged = []

    const res = await writeConsole({
      rootDir: root,
      stagingDir: staging,
      scope: { models: [MODEL_ID], readOnly: true, outFile: 'deliveries/v1/probe_delivery.html' },
      open: false,
      log: (line) => logged.push(line),
    })

    assert.equal(res.status, 'error')
    assert.match(res.error, /already exists/i)
    assert.deepEqual(logged, [], 'a refused write does not render the page first')
    assert.equal(await readFile(finalPath, 'utf8'), 'existing', 'the frozen page is untouched')
    assert.deepEqual(await readdir(staging), [], 'nothing is staged')
  })

  it('applies the same rule to a delivery written straight to its final path', async () => {
    const { writeConsole } = await import('../scripts/export-console.mjs')
    const finalPath = await frozenDelivery()
    const logged = []

    const res = await writeConsole({
      rootDir: root,
      scope: { models: [MODEL_ID], readOnly: true, outFile: 'deliveries/v1/probe_delivery.html' },
      open: false,
      log: (line) => logged.push(line),
    })

    assert.equal(res.status, 'error')
    assert.match(res.error, /already exists/i)
    assert.deepEqual(logged, [], 'a refused write does not render the page first')
    assert.equal(await readFile(finalPath, 'utf8'), 'existing', 'the frozen page is untouched')
  })

  // The JSDoc is the writer's contract with every caller, so this test reads it: a field
  // a return carries has to be documented there, and a field documented there has to be
  // reachable from some return.
  it('returns exactly the fields its JSDoc documents, on every path', async () => {
    const { writeConsole } = await import('../scripts/export-console.mjs')
    const source = await readFile(scriptPath, 'utf-8')
    const promise = source.indexOf('The single console writer')
    const doc = source.slice(
      source.lastIndexOf('/**', promise),
      source.indexOf('export async function writeConsole'),
    )
    const documentedText = doc.match(/Resolves to \{([\s\S]*?)\}/)
    assert.ok(documentedText, 'the JSDoc still says what a return carries')
    const documented = documentedText[1]
      .split(',')
      .map((part) => part.trim().replace(/^\*+/, '').trim().split(/[\s(]/)[0].replace(/\?$/, ''))
      .filter((name) => /^[a-zA-Z]\w*$/.test(name))

    const kept = {
      written: await writeConsole({ rootDir: root, scope: { models: [MODEL_ID] }, open: false }),
      unchanged: await writeConsole({ rootDir: root, scope: { models: [MODEL_ID] }, open: false }),
      opened: await writeConsole({
        rootDir: root,
        open: true,
        openCooldownMinutes: 10,
        launcher: async () => {},
      }),
      alreadyOpen: await writeConsole({
        rootDir: root,
        open: true,
        openCooldownMinutes: 10,
        launcher: async () => {},
      }),
      openError: await writeConsole({
        rootDir: root,
        scope: { models: [MODEL_ID], outFile: 'probe-open.html' },
        open: true,
        platform: 'sunos',
      }),
    }
    await frozenDelivery()
    kept.error = await writeConsole({
      rootDir: root,
      scope: { models: [MODEL_ID], readOnly: true, outFile: 'deliveries/v1/probe_delivery.html' },
      open: false,
    })

    // Every path returned what it claims to have done.
    assert.deepEqual(
      Object.fromEntries(Object.entries(kept).map(([path, res]) => [path, res.status])),
      {
        written: 'written',
        unchanged: 'unchanged',
        opened: 'written',
        alreadyOpen: 'unchanged',
        openError: 'written',
        error: 'error',
      },
    )
    assert.equal(kept.opened.opened, true)
    assert.equal(kept.alreadyOpen.alreadyOpen, true)
    assert.match(kept.openError.openError, /not supported/)

    const observed = new Set(Object.values(kept).flatMap((res) => Object.keys(res)))
    assert.deepEqual([...observed].sort(), [...new Set(documented)].sort())
  })
})

/**
 * The export prints through one writer. `runExportConsole` gets a buffered one, so a
 * programmatic caller collects exactly the lines the export produces while the module
 * never swaps `console` or `process.stdout`/`process.stderr` out from under its host
 * (backlog console-builder-d08-output-capture).
 */
describe('programmatic export output capture (D8)', () => {
  let root

  const MODEL = `---
title: "Output Capture Model"
model_version: "V_1-0-0"
level: 3
---

# NN Stakeholder
## NN Stakeholder: Enterprise
  slug:: enterprise
`

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-out-capture-test-'))
    await mkdir(join(root, 'models'), { recursive: true })
    await writeFile(join(root, 'models', 'business_V_1-0-0_NN.md'), MODEL, 'utf-8')
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  /** What every global the capture used to swap is bound to right now. */
  const writers = () => ({
    'console.log': console.log,
    'console.error': console.error,
    'console.warn': console.warn,
    'process.stdout.write': process.stdout.write,
    'process.stderr.write': process.stderr.write,
  })

  it('captures the export through a writer and never swaps the process globals', async () => {
    const original = writers()
    let during = null
    const res = await runExportConsole([root, '--domain'], {
      open: true,
      launcher: async () => {
        // Runs inside the export, right after the console was written: the moment a
        // global swap would be observable.
        during = writers()
      },
    })

    assert.equal(res.exitCode, 0, res.stderr)
    assert.ok(during, 'the injection point ran during the export')
    assert.deepEqual(
      during,
      original,
      'no console or process writer is replaced while the export runs',
    )
    assert.deepEqual(writers(), original, 'and none outlives it')
    assert.match(res.stdout, /✔ domaiNN_console\.html/)
    assert.match(
      res.stdout.trimEnd(),
      /Exported 1 console artifact\(s\)\.$/,
      'the trailing summary line is captured last',
    )
  })

  it('keeps the export WARNING lines in the captured stderr', async () => {
    await writeFile(join(root, 'nn-console.bundle.js'), '// leftover', 'utf-8')
    await writeFile(join(root, 'nn-ui.css'), '/* leftover */', 'utf-8')
    const original = writers()
    const res = await runExportConsole([root, '--domain', '--no-open'], { open: false })

    assert.equal(res.exitCode, 0, res.stderr)
    assert.match(
      res.stderr,
      /^WARNING: \[export-console\] nn-console\.bundle\.js and nn-ui\.css .*leftover/m,
    )
    assert.doesNotMatch(
      res.stdout,
      /WARNING: \[export-console\]/,
      'warnings never reach the stdout half',
    )
    assert.deepEqual(writers(), original)
  })
})

describe('domain console identity is checkout-independent (b18 console-domain-id-path-hash)', () => {
  let root

  /** The committed TestLab fixture: the domain every export here reproduces. */
  const fixtureDomain = resolve(here, '..', 'test', 'fixtures', 'testlab')

  /**
   * The fields that move on every export or checkout: the export wall clock, the citation
   * resolution stamp, and each swept file's modification time (a git checkout stamps every
   * file at clone time, and only some platforms' copy APIs carry mtimes, so a copy is not a
   * reproducible input for it). Everything else in the artifact must be reproducible.
   */
  const withoutWallClock = (html) => withoutStamps(html)

  /** `meta.domainId` of an exported console. */
  const domainIdOf = (html) => {
    assert.ok(slotTextOf(html, 'nn-model'), 'the page carries the model island')
    return modelOf(html).meta.domainId
  }

  /** The `nn-schema` slot of an exported console. */
  const schemaOf = (html) => {
    const island = html.match(
      /<script type="application\/json" id="nn-schema">([\s\S]*?)<\/script>/,
    )
    assert.ok(island, 'the page carries the schema island')
    return JSON.parse(island[1])
  }

  /**
   * A copy of the fixture domain at `test/fixtures/testlab` inside `projectDir`. The
   * `.git` entry is what makes the copy a project root: without one the folder is not
   * inside any project, which is a different (last-resort) identity branch.
   */
  const seedProject = async (projectDir) => {
    await mkdir(join(projectDir, '.git'), { recursive: true })
    const domain = join(projectDir, 'test', 'fixtures', 'testlab')
    await cp(fixtureDomain, domain, {
      recursive: true,
      // A build output: the export writes it and never reads it as domain content.
      filter: (src) => basename(src) !== 'domaiNN_console.html',
    })
    return domain
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-domain-id-test-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('exports byte-identical consoles from two differently named checkouts', async () => {
    const domains = []
    for (const name of ['checkout-a', 'checkout-b']) {
      domains.push(await seedProject(join(root, name)))
    }

    for (const domain of domains) {
      const res = await runCli([domain, '--domain', '--no-origin'])
      assert.equal(res.code, 0, res.stderr)
    }

    const [a, b] = await Promise.all(
      domains.map((domain) => readFile(join(domain, 'domaiNN_console.html'), 'utf-8')),
    )
    const idA = domainIdOf(a)
    assert.equal(idA, domainIdOf(b), 'the draft-store key follows the project-relative path')
    assert.match(idA, /^testlab-[0-9a-f]{8}$/, 'the id keeps its `<name>-<short hash>` shape')
    assert.equal(
      withoutWallClock(a),
      withoutWallClock(b),
      'nothing but the wall-clock fields depends on the checkout directory name',
    )
  })

  it('keeps two same-named domains of one project apart by their relative path', async () => {
    const model = `---
title: "Relative Path Model"
knowledge_version: "V_0-1-0"
level: 3
---

# NN Stakeholders
## NN Stakeholders: Enterprise
slug:: enterprise
`
    const domains = []
    for (const [project, domainRel] of [
      ['project-one', 'kNNowledge/testlab'],
      ['project-two', 'test/fixtures/testlab'],
    ]) {
      const domain = join(root, project, domainRel)
      await mkdir(join(root, project, '.git'), { recursive: true })
      await mkdir(domain, { recursive: true })
      await writeFile(join(domain, 'model_V_0-1-0_NN.md'), model, 'utf-8')
      domains.push(domain)
    }

    const ids = []
    for (const domain of domains) {
      const res = await runCli([domain, '--domain', '--no-origin'])
      assert.equal(res.code, 0, res.stderr)
      ids.push(domainIdOf(await readFile(join(domain, 'domaiNN_console.html'), 'utf-8')))
    }
    assert.match(ids[0], /^testlab-[0-9a-f]{8}$/)
    assert.match(ids[1], /^testlab-[0-9a-f]{8}$/)
    assert.notEqual(ids[0], ids[1], 'same name, different project-relative path: two draft stores')
  })

  it('derives the same id and the same bytes when only the file mtimes differ', async () => {
    // What a git checkout and a `fs.cp` copy on Linux produce: the same content stamped at
    // a different instant. Identity must not move with it.
    const model = `---
title: "Mtime Model"
knowledge_version: "V_0-1-0"
level: 3
---

# NN Stakeholders
## NN Stakeholders: Enterprise
slug:: enterprise
`
    const domains = []
    for (const project of ['project-a', 'project-b']) {
      const domain = join(root, project, 'test', 'fixtures', 'testlab')
      await mkdir(join(root, project, '.git'), { recursive: true })
      await mkdir(join(domain, 'sources', 'import'), { recursive: true })
      await writeFile(join(domain, 'model_V_0-1-0_NN.md'), model, 'utf-8')
      await writeFile(join(domain, 'sources', 'import', 'note.md'), '# note\n', 'utf-8')
      domains.push(domain)
    }
    const later = new Date(Date.now() + 60_000)
    await utimes(join(domains[1], 'sources', 'import', 'note.md'), later, later)

    const htmls = []
    for (const domain of domains) {
      const res = await runCli([domain, '--domain', '--no-origin'])
      assert.equal(res.code, 0, res.stderr)
      htmls.push(await readFile(join(domain, 'domaiNN_console.html'), 'utf-8'))
    }

    const [a, b] = htmls
    assert.notEqual(
      withDecodedModel(a).match(/"mtime":"([^"]*)"/)[1],
      withDecodedModel(b).match(/"mtime":"([^"]*)"/)[1],
      'the two exports really do carry different file mtimes',
    )
    assert.equal(domainIdOf(a), domainIdOf(b), 'the id follows the path, never the mtimes')
    assert.equal(withoutWallClock(a), withoutWallClock(b), 'and the artifact reproduces')
  })

  it("resolves blueprints from the repository, not from the machine's install", async () => {
    // `parent_spec: procedures_V_0-4-0` is a library blueprint: it is in this repository, and
    // it also happens to be installed under `~/.agents/bluepriNNts` on a developer machine.
    // The library tier defaults to that home install, so the same commit exported a full
    // Procedure/Work schema where the package was installed and a derived one on CI, ~11 KB
    // apart in the schema slot (the b18 CI failure).
    const domain = join(root, 'project', 'domains', 'library')
    const emptyLibrary = join(root, 'no-library')
    await mkdir(join(root, 'project', '.git'), { recursive: true })
    await mkdir(domain, { recursive: true })
    await mkdir(emptyLibrary, { recursive: true })
    await writeFile(
      join(domain, 'procedure_runner_V_0-1-0_NN.md'),
      `---
title: "Procedure Runner"
knowledge_version: "V_0-1-0"
level: 3
parent_spec:
  name: "procedures_V_0-4-0"
---

# NN Step
## NN Step: Intake
slug:: intake
`,
      'utf-8',
    )

    const res = await runCli([domain, '--domain'], { env: { INNFO_GLOBAL_DIR: emptyLibrary } })
    assert.equal(res.code, 0, res.stderr)

    const schema = schemaOf(await readFile(join(domain, 'domaiNN_console.html'), 'utf-8'))
    const work = schema.concepts.find((c) => c.name === 'Step')
    assert.ok(work, 'the repository blueprint supplied the Step concept')
    assert.ok(
      Array.isArray(work.fields) &&
        work.fields.some((f) => f.declaredBy?.family === 'procedures-blueprint'),
      `Step carries the blueprint's own fields: ${JSON.stringify(work).slice(0, 200)}`,
    )
    assert.deepEqual(
      schema.procedures.map((p) => p.id),
      // The guide first, then every procedure the package's procedures/ folder ships (#1601).
      ['procedures-usage', 'design-a-procedure', 'document-sop', 'improve-procedure-from-runs'],
      "the blueprint's own procedure list survives an empty home install",
    )
  })
})

describe('committed console fixture freshness gate (b18 console-fixture-regeneration-gate)', () => {
  let root

  const repoRoot = resolve(here, '..')
  /** The committed fixture: both the reference artifact and the tree the gate re-exports. */
  const fixtureDomain = resolve(repoRoot, 'test', 'fixtures', 'testlab')

  /** A domain in the layout the checker exports from: a project root with the fixture path. */
  const seedCheckout = async (projectDir, modelFile) => {
    await mkdir(join(projectDir, '.git'), { recursive: true })
    const domain = join(projectDir, 'test', 'fixtures', 'testlab')
    await mkdir(join(domain, 'kNNowledge'), { recursive: true })
    await writeFile(join(domain, 'kNNowledge', 'testlab_V_0-1-0_NN.md'), modelFile, 'utf-8')
    return domain
  }

  const MODEL = `---
title: "Fixture Freshness Model"
knowledge_version: "V_0-1-0"
level: 3
---

# NN Stakeholders
## NN Stakeholders: Enterprise
slug:: enterprise
`

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-fixture-freshness-test-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('passes on the committed fixture', () => {
    const { ok, message } = checkConsoleFixtureFreshness({ repoRoot })
    assert.equal(ok, true, message)
    assert.match(message, /console fixture is fresh/)
  })

  it('reproduces the artifact after a checkout stamps every file anew', async () => {
    // mtime is checkout metadata, never content: a clone and a copy carry different stamps
    // for the same files, and `fs.cp` only keeps them on platforms whose copy API carries
    // them. The gate must reproduce the artifact regardless, or it only ever passes on the
    // machine that wrote it (the b18 CI failure).
    const domain = join(root, 'checkout', 'test', 'fixtures', 'testlab')
    await mkdir(join(root, 'checkout', '.git'), { recursive: true })
    await cp(fixtureDomain, domain, { recursive: true })
    const restamped = new Date(Date.now() - 3 * 60 * 60 * 1000)
    for (const entry of await readdir(domain, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue
      const full = join(entry.parentPath ?? entry.path, entry.name)
      await utimes(full, restamped, restamped)
    }

    const res = checkConsoleFixtureFreshness({ repoRoot, fixtureDomain: domain })
    assert.equal(res.ok, true, res.message)
    assert.match(res.message, /console fixture is fresh/)
  })

  it('fails on a stale fixture, names the first difference and the command that fixes it', async () => {
    const domain = await seedCheckout(join(root, 'checkout'), MODEL)
    // The artifact a previous export left behind, and then the source moved on.
    const first = await runCli([domain, '--domain', '--no-origin'])
    assert.equal(first.code, 0, first.stderr)
    await writeFile(
      join(domain, 'kNNowledge', 'testlab_V_0-1-0_NN.md'),
      `${MODEL}\n# NN Stakeholders\n## NN Stakeholders: Startup\nslug:: startup\n`,
      'utf-8',
    )

    const stale = checkConsoleFixtureFreshness({ repoRoot, fixtureDomain: domain })
    assert.equal(stale.ok, false, 'a console its domain outgrew is stale')
    assert.match(stale.message, /is stale/, stale.message)
    assert.match(stale.message, /first difference at line \d+/)
    assert.ok(
      stale.message.includes(`    ${REGEN_COMMAND}`),
      `the message names the exact command: ${stale.message}`,
    )

    // Regenerating is what turns the check green, and nothing else.
    const regen = await runCli([domain, '--domain', '--no-origin'])
    assert.equal(regen.code, 0, regen.stderr)
    const fresh = checkConsoleFixtureFreshness({ repoRoot, fixtureDomain: domain })
    assert.equal(fresh.ok, true, fresh.message)
  })

  it('fails naming the command when the fixture console is missing', async () => {
    const domain = await seedCheckout(join(root, 'checkout'), MODEL)
    const res = checkConsoleFixtureFreshness({ repoRoot, fixtureDomain: domain })
    assert.equal(res.ok, false)
    assert.match(res.message, /is missing/)
    assert.ok(res.message.includes(REGEN_COMMAND))
  })

  it('fails naming the command when a fresh export cannot run', async () => {
    const domain = await seedCheckout(join(root, 'checkout'), MODEL)
    const seeded = await runCli([domain, '--domain', '--no-origin'])
    assert.equal(seeded.code, 0, seeded.stderr)

    const res = checkConsoleFixtureFreshness({
      repoRoot,
      fixtureDomain: domain,
      spawnExport: () => {
        throw Object.assign(new Error('export blew up'), { stderr: 'detail: missing assets' })
      },
    })
    assert.equal(res.ok, false)
    assert.match(res.message, /a fresh export of test\/(fixtures\/)?testlab failed/)
    assert.match(res.message, /detail: missing assets/)
    assert.ok(res.message.includes(`    ${REGEN_COMMAND}`))
  })
})

/**
 * A domain that keeps its procedures under `specs/bluepriNNts/<bp>/procedures/` -- the layout
 * every generated domaiNN uses -- and runs them. The console Procedures view folds each run
 * against its procedure graph, so the export must carry that document even though the engine
 * never walks a `specs` root. Before the fix it carried the run and not the procedure, so the
 * run state folded to null, the view reported `unknown`, and the panel apologised with
 * "The definition of ... is not in this export" for every run.
 */
const PROCEDURE_DOC = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.com/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Add Music Group"
---

# NN Procedure

## NN Procedure: Add Music Group
slug:: add-music-group
short_name:: Add a music group
summary:: Adds one music group to the domain.

### NN Step: Name the group
slug:: name-the-group
next:: @confirm-the-group
step_type:: decision
executor:: human
decision:: the name of the group

### NN Step: Confirm the group
slug:: confirm-the-group
step_type:: task
executor:: human
`

const RUN_DOC = `---
spec_version: "V_0-9-0"
spec_url: "https://example.com/iNNfo_V_0-9-0_NN.md"
knowledge_slug: "add-music-group-20261201t100000z"
level: 3
parent_spec:
  name: "runs"
  url: "https://example.com/runs/spec_NN.md"
knowledge_version: "V_0-7-4"
title: "add-music-group-20261201t100000z"
---

# NN Procedure Run
## NN Procedure Run: add-music-group-20261201t100000z
slug:: add-music-group-20261201t100000z
procedure:: specs/bluepriNNts/bands/procedures/add_music_group_procedures_NN.md
params:: "{}"
seq:: 1
status:: open
def_rev:: V_0-1-0

# NN Step Run

## NN Step Run: Name the group
slug:: name-the-group
status:: pending
attempt:: 0

## NN Step Run: Confirm the group
slug:: confirm-the-group
status:: pending
attempt:: 0
`

describe('a run whose procedure lives under specs/ keeps its graph and its folded state', () => {
  let root

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-proc-under-specs-'))
    await mkdir(join(root, '.git'), { recursive: true })
    const procedures = join(root, 'specs', 'bluepriNNts', 'bands', 'procedures')
    await mkdir(procedures, { recursive: true })
    await writeFile(join(procedures, 'add_music_group_procedures_NN.md'), PROCEDURE_DOC, 'utf-8')
    const runDir = join(root, 'runs', 'add-music-group-20261201t100000z')
    await mkdir(runDir, { recursive: true })
    await writeFile(join(runDir, 'add-music-group-20261201t100000z_runs_NN.md'), RUN_DOC, 'utf-8')
  })

  after(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('carries the procedure graph and folds the run against it', async () => {
    const res = await runCli([root, '--domain'])
    assert.equal(res.code, 0, res.stderr)
    const model = modelOf(await readFile(join(root, 'domaiNN_console.html'), 'utf-8'))
    const entry = (model.procedureGraphs || []).find((e) =>
      e.file.includes('add_music_group_procedures_NN.md'),
    )
    assert.ok(entry, 'the export carries the procedure the run points at')
    assert.ok(entry.graph, 'and its graph: the definition is not missing from the export')
    assert.equal(Object.keys(entry.graph.steps || {}).length, 2)
    assert.equal(entry.runs.length, 1)
    const run = entry.runs[0]
    assert.ok(run.state, 'the run is folded, so the view never reads a null state')
    assert.equal(run.state.currentStep, 'name-the-group')
  })
})

/**
 * The Runs tab of a procedure is a Navigator view filtered to `Procedure Run`, so a run's
 * columns must be fields of its element. `status` and `seq` are stored; the step the run is
 * on and the dates are derived at export. A run records no timestamp of its own: its history
 * is the change log of its model (`changes/*`, one `applied_at` per changeset), so the dates
 * come from there and never from file times, which would differ on every checkout.
 */
const CHANGES_HEAD = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://example.com/changes/spec_NN.md"
blueprint_version: "V_0-2-0"
status: applied
author: lucas
`

function changesetDoc(appliedAt, batch, changes) {
  const rows = changes
    .map(
      ([id, op, target, extra = '']) =>
        `## NN Change: ${id}\nop:: ${op}\ntarget:: ${target}\nauthor:: lucas\nstatus:: applied\n${extra}`,
    )
    .join('\n')
  return `${CHANGES_HEAD}applied_at: ${appliedAt}\nbatch: ${batch}\n---\n\n# NN index\n\n* [[Change]]\n\n# NN Change\n\n${rows}`
}

describe('run elements carry the fields the filtered Runs view shows', () => {
  let root
  const RUN_ID = 'add-music-group-20261201t100000z'
  const T1 = '2026-12-01T10:00:05.000Z'
  const T2 = '2026-12-02T08:30:00.000Z'
  const RUN_WITH_ARTIFACT = `${RUN_DOC}
# NN Run Artifact

## NN Run Artifact: Brief
slug:: brief
kind:: file
status:: validated
rev:: 00
`

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-run-derived-fields-'))
    await mkdir(join(root, '.git'), { recursive: true })
    const procedures = join(root, 'specs', 'bluepriNNts', 'bands', 'procedures')
    await mkdir(procedures, { recursive: true })
    await writeFile(join(procedures, 'add_music_group_procedures_NN.md'), PROCEDURE_DOC, 'utf-8')
    const runDir = join(root, 'runs', RUN_ID)
    await mkdir(runDir, { recursive: true })
    await writeFile(join(runDir, `${RUN_ID}_runs_NN.md`), RUN_WITH_ARTIFACT, 'utf-8')
    const changes = join(root, 'changes')
    await mkdir(changes, { recursive: true })
    await writeFile(
      join(changes, 'ws_lucas_20261201T100005Z_changes_NN.md'),
      changesetDoc(T1, 'ws_lucas_20261201T100005Z_changes', [
        [
          'c1',
          'add_model',
          RUN_ID,
          `concept:: Procedure Run\nblueprint_name:: runs\nblueprint_url:: https://example.com/runs/spec_NN.md\nname:: ${RUN_ID}\nevidence:: decision\n`,
        ],
        ['c2', 'set_fields', `${RUN_ID}@${RUN_ID}`],
      ]),
      'utf-8',
    )
    await writeFile(
      join(changes, 'ws_lucas_20261202T083000Z_changes_NN.md'),
      changesetDoc(T2, 'ws_lucas_20261202T083000Z_changes', [
        ['c1', 'set_fields', `${RUN_ID}@name-the-group`],
        ['c2', 'set_fields', `${RUN_ID}@brief`],
      ]),
      'utf-8',
    )
  })

  after(async () => {
    await rm(root, { recursive: true, force: true })
  })

  async function exportedModel() {
    const res = await runCli([root, '--domain'])
    assert.equal(res.code, 0, res.stderr)
    return modelOf(await readFile(join(root, 'domaiNN_console.html'), 'utf-8'))
  }

  it('a Procedure Run gets current_step, started_at (its creation) and updated_at (its last change)', async () => {
    const model = await exportedModel()
    const run = (model.elements || []).find(
      (e) => e.concept === 'Procedure Run' && String(e.slug) === RUN_ID,
    )
    assert.ok(run, 'the run is an element of the payload')
    assert.equal(run.fields.status, 'open', 'stored fields stay as written')
    assert.equal(run.fields.current_step, 'Name the group')
    assert.equal(run.fields.started_at, T1)
    assert.equal(run.fields.updated_at, T2)
    assert.deepEqual(run.derivedFields, ['current_step', 'started_at', 'updated_at'])
    assert.equal('waiting_for' in run.fields, false, 'the per-person turn is not exported')
  })

  it('a Run Artifact gets the dates of its own changes, not of the whole run', async () => {
    const model = await exportedModel()
    const artifact = (model.elements || []).find(
      (e) => e.concept === 'Run Artifact' && String(e.slug) === 'brief',
    )
    assert.ok(artifact, 'the artifact row is an element of the payload')
    assert.equal(artifact.fields.started_at, T2)
    assert.equal(artifact.fields.updated_at, T2)
    assert.deepEqual(artifact.derivedFields, ['started_at', 'updated_at'])
    assert.equal('current_step' in artifact.fields, false)
  })

  it('a run with no ledger gets no dates instead of invented ones', async () => {
    const bare = await mkdtemp(join(tmpdir(), 'nn-run-no-ledger-'))
    try {
      await mkdir(join(bare, '.git'), { recursive: true })
      const procedures = join(bare, 'specs', 'bluepriNNts', 'bands', 'procedures')
      await mkdir(procedures, { recursive: true })
      await writeFile(join(procedures, 'add_music_group_procedures_NN.md'), PROCEDURE_DOC, 'utf-8')
      const runDir = join(bare, 'runs', RUN_ID)
      await mkdir(runDir, { recursive: true })
      await writeFile(join(runDir, `${RUN_ID}_runs_NN.md`), RUN_DOC, 'utf-8')
      const res = await runCli([bare, '--domain'])
      assert.equal(res.code, 0, res.stderr)
      const model = modelOf(await readFile(join(bare, 'domaiNN_console.html'), 'utf-8'))
      const run = (model.elements || []).find((e) => e.concept === 'Procedure Run')
      assert.ok(run)
      assert.equal(run.fields.current_step, 'Name the group')
      assert.equal('started_at' in run.fields, false)
      assert.equal('updated_at' in run.fields, false)
    } finally {
      await rm(bare, { recursive: true, force: true })
    }
  })
})

/**
 * An installed bluepriNNt package (one with an entry in `specs/bluepriNNts/.blueprint-lock.json`)
 * ships procedures for every domaiNN that installs it. They are not this domaiNN's procedures, so
 * the Procedures view must not list them as its own: a PMBOK domaiNN listed ten shared SOPs beside
 * its five. An owned bluepriNNt (no lock entry) keeps its procedures in the view, and a run of an
 * installed procedure still folds against its graph.
 */
const INSTALLED_DOC = PROCEDURE_DOC.replace(/Add Music Group/g, 'Document SOP')
  .replace(/add-music-group/g, 'document-sop')
  .replace('Add a music group', 'Document an SOP')

describe('installed bluepriNNt procedures are not listed as the domaiNN’s own', () => {
  let root

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-proc-installed-'))
    await mkdir(join(root, '.git'), { recursive: true })
    const blueprints = join(root, 'specs', 'bluepriNNts')
    const owned = join(blueprints, 'bands', 'procedures')
    const installed = join(blueprints, 'procedures', 'procedures')
    const unrun = join(blueprints, 'domaiNN', 'procedures')
    for (const dir of [owned, installed, unrun]) await mkdir(dir, { recursive: true })
    await writeFile(join(owned, 'add_music_group_procedures_NN.md'), PROCEDURE_DOC, 'utf-8')
    await writeFile(join(installed, 'document_sop_procedures_NN.md'), INSTALLED_DOC, 'utf-8')
    await writeFile(join(unrun, 'publish_procedures_NN.md'), INSTALLED_DOC, 'utf-8')
    await mkdir(join(root, 'kNNowledge'), { recursive: true })
    await writeFile(
      join(root, 'kNNowledge', 'closing_procedures_NN.md'),
      PROCEDURE_DOC.replace(/Add Music Group/g, 'Close the Project')
        .replace(/add-music-group/g, 'close-the-project')
        .replace('Add a music group', 'Close the project'),
      'utf-8',
    )
    await writeFile(
      join(blueprints, '.blueprint-lock.json'),
      JSON.stringify({
        format_version: 1,
        blueprints: { procedures: { version: 'V_0-9-0' }, domaiNN: { version: 'V_0-4-2' } },
      }),
      'utf-8',
    )
    const runId = 'document-sop-20261201t100000z'
    const runDir = join(root, 'runs', runId)
    await mkdir(runDir, { recursive: true })
    await writeFile(
      join(runDir, `${runId}_runs_NN.md`),
      RUN_DOC.replace(/add-music-group/g, 'document-sop').replace(
        'specs/bluepriNNts/bands/procedures/add_music_group_procedures_NN.md',
        'specs/bluepriNNts/procedures/procedures/document_sop_procedures_NN.md',
      ),
      'utf-8',
    )
  })

  after(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('lists the owned procedure, hides the unrun installed one, and folds the installed run', async () => {
    const res = await runCli([root, '--domain'])
    assert.equal(res.code, 0, res.stderr)
    const model = modelOf(await readFile(join(root, 'domaiNN_console.html'), 'utf-8'))
    const files = (model.procedureGraphs || []).map((e) => e.file)
    assert.ok(
      files.some((f) => f.includes('bands/procedures/add_music_group_procedures_NN.md')),
      'an owned bluepriNNt keeps its procedure in the view',
    )
    assert.ok(
      !files.some((f) => f.includes('domaiNN/procedures/publish_procedures_NN.md')),
      'an installed package procedure no run names is not listed as the domaiNN’s own',
    )
    const ran = (model.procedureGraphs || []).find((e) =>
      e.file.includes('procedures/procedures/document_sop_procedures_NN.md'),
    )
    assert.ok(ran?.graph, 'a run of an installed procedure still folds against its graph')
    assert.equal(ran.runs.length, 1)
  })

  it('names each procedure’s origin from its location and the lock, never from the domaiNN', async () => {
    const res = await runCli([root, '--domain'])
    assert.equal(res.code, 0, res.stderr)
    const model = modelOf(await readFile(join(root, 'domaiNN_console.html'), 'utf-8'))
    const originOf = (needle) =>
      (model.procedureGraphs || []).find((e) => e.file.includes(needle))?.origin
    assert.deepEqual(originOf('kNNowledge/closing_procedures_NN.md'), { kind: 'domain' })
    assert.deepEqual(originOf('bands/procedures/add_music_group_procedures_NN.md'), {
      kind: 'blueprint',
      blueprint: 'bands',
      installed: false,
    })
    assert.deepEqual(originOf('procedures/procedures/document_sop_procedures_NN.md'), {
      kind: 'blueprint',
      blueprint: 'procedures',
      installed: true,
      version: 'V_0-9-0',
    })
  })
})

/**
 * A hydrated package (`hydrate_blueprint` writes `specs/bluepriNNts/<bp>/` with no lock entry)
 * is the same case as an installed one: its procedures ship with the package, so the domaiNN
 * does not list them as its own. Before #1527 they were listed once through `isConsoleModel`
 * (procedure documents are exempt from the `specs` ignored-root rule) and once through the
 * scope chain, the second time as a bare `bluepriNNt:<bp>/procedures/...` path.
 */
describe('hydrated bluepriNNt procedures are not listed as the domaiNN’s own', () => {
  let root

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-proc-hydrated-'))
    await mkdir(join(root, '.git'), { recursive: true })
    const blueprints = join(root, 'specs', 'bluepriNNts')
    const owned = join(blueprints, 'bands', 'procedures')
    const hydrated = join(blueprints, 'coNNtent', 'procedures')
    for (const dir of [owned, hydrated]) await mkdir(dir, { recursive: true })
    // hydrate_blueprint leaves the package spec beside its procedures, with no lock entry.
    await writeFile(
      join(blueprints, 'coNNtent', 'spec_NN.md'),
      `---
level: 2
spec_version: V_0-1-0
title: "coNNtent"
procedures:
  - id: document-sop
    name: "Document an SOP"
    path: procedures/document_sop_procedures_NN.md
---

# NN Concept Definition
## NN Concept Definition: Item
type:: text
`,
      'utf-8',
    )
    await writeFile(join(owned, 'add_music_group_procedures_NN.md'), PROCEDURE_DOC, 'utf-8')
    await writeFile(join(hydrated, 'document_sop_procedures_NN.md'), INSTALLED_DOC, 'utf-8')
    // The lock records the shared packages only: coNNtent was hydrated, never installed.
    await writeFile(
      join(blueprints, '.blueprint-lock.json'),
      JSON.stringify({ format_version: 1, blueprints: { procedures: { version: 'V_0-9-0' } } }),
      'utf-8',
    )
  })

  after(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('keeps the hydrated package’s procedure out of the view and out of the catalog', async () => {
    const res = await runCli([root, '--domain'])
    assert.equal(res.code, 0, res.stderr)
    const html = await readFile(join(root, 'domaiNN_console.html'), 'utf-8')
    const model = modelOf(html)
    const files = (model.procedureGraphs || []).map((e) => e.file)
    assert.ok(
      files.some((f) => f.includes('bands/procedures/add_music_group_procedures_NN.md')),
      'the domaiNN keeps its own procedure',
    )
    assert.ok(
      !files.some((f) => f.includes('coNNtent/procedures/document_sop_procedures_NN.md')),
      'a hydrated package procedure is not listed as the domaiNN’s own',
    )
    const procs = JSON.parse(
      html.match(/<script type="application\/json" id="nn-schema">([\s\S]*?)<\/script>/)[1],
    ).procedures
    assert.ok(
      !procs.some((p) => String(p.path || '').startsWith('bluepriNNt:coNNtent/')),
      'no entry is read from the hydrated package scope',
    )
    assert.ok(
      !procs.some((p) => p.source_kind === 'package' && p.status === 'selected'),
      'no package scope contributes a selected entry',
    )
  })
})

describe('console workspace id: the id a domaiNN’s console can write back to', () => {
  let root

  const MODEL = `---
title: "Workspace Model"
level: 3
---

# NN Stakeholder
## NN Stakeholder: Enterprise
  slug:: enterprise
`

  /** A domaiNN manifest whose frontmatter is exactly \`lines\`. */
  const manifest = (...lines) =>
    ['---', 'level: 3', 'knowledge_version: "V_0-1-0"', ...lines, '---', '', '# NN index', ''].join(
      '\n',
    )

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-workspace-id-test-'))
    await mkdir(join(root, 'models'), { recursive: true })
    await writeFile(join(root, 'models', 'business_V_1-0-0_NN.md'), MODEL, 'utf-8')
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  /** The `workspaceId` the exported console carries in its model slot. */
  async function exportedWorkspaceId() {
    const res = await runExportConsole([root, '--domain'], { open: false })
    assert.equal(res.exitCode, 0, res.stderr)
    const html = await readFile(res.output || join(root, 'domaiNN_console.html'), 'utf-8')
    return modelOf(html).meta.workspaceId
  }

  it('uses the declared workspace_id verbatim', async () => {
    await writeFile(
      join(root, 'domaiNN_NN.md'),
      manifest('title: ACME Corp', 'workspace_id: acme-ws'),
      'utf-8',
    )
    assert.equal(await exportedWorkspaceId(), 'acme-ws')
  })

  it('derives one from the title when the manifest declares none', async () => {
    // A domaiNN predating the field, or one copied by hand: without an id the console
    // reads as a scoped view and silently loses direct save and Reload from disk.
    await writeFile(join(root, 'domaiNN_NN.md'), manifest('title: Aurora Corp'), 'utf-8')
    assert.equal(await exportedWorkspaceId(), 'aurora-corp')
  })

  it('derives a slug that matches what init_domain would record', async () => {
    // planDomainScaffold (nn-core) defaults `workspace_id` to slugify(title); the exporter
    // must land on the same name, or a domain created there exports a different identity.
    await writeFile(join(root, 'domaiNN_NN.md'), manifest('title: The Lab 2'), 'utf-8')
    assert.equal(await exportedWorkspaceId(), 'the-lab-2')
  })
})

describe('a run carries the caller its header holds (runs V_0-11-0)', () => {
  const CALLED = 'add-music-group-20261201t100000z'
  const CALLER = 'parent-1@start-child'
  let root

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-run-caller-'))
    await mkdir(join(root, '.git'), { recursive: true })
    const procedures = join(root, 'specs', 'bluepriNNts', 'bands', 'procedures')
    await mkdir(procedures, { recursive: true })
    await writeFile(join(procedures, 'add_music_group_procedures_NN.md'), PROCEDURE_DOC, 'utf-8')
    const write = async (id, doc) => {
      await mkdir(join(root, 'runs', id), { recursive: true })
      await writeFile(join(root, 'runs', id, `${id}_runs_NN.md`), doc, 'utf-8')
    }
    await write(CALLED, RUN_DOC.replace('params:: "{}"\n', `params:: "{}"\ncaller:: ${CALLER}\n`))
    await write('standalone-1', RUN_DOC.replaceAll(CALLED, 'standalone-1'))
  })

  after(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('puts the caller on the run of the payload and omits it on a run that has none', async () => {
    const res = await runCli([root, '--domain'])
    assert.equal(res.code, 0, res.stderr)
    const model = modelOf(await readFile(join(root, 'domaiNN_console.html'), 'utf-8'))
    const entry = (model.procedureGraphs || []).find((e) =>
      e.file.includes('add_music_group_procedures_NN.md'),
    )
    const byId = Object.fromEntries(entry.runs.map((r) => [r.id, r]))
    assert.equal(byId[CALLED].caller, CALLER)
    assert.equal(Object.hasOwn(byId['standalone-1'], 'caller'), false)
  })
})
