#!/usr/bin/env node

/**
 * skills/nn-update/scripts/migrate-domain.test.js
 *
 * Test suite for migrate-domain.js: the retired in-place flows are rejected, while
 * --freeze-slugs and --import-as-source keep working.
 */

const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawnSync } = require('node:child_process')

const SCRIPT_DIR = __dirname
const MIGRATE_CLI = path.join(SCRIPT_DIR, 'migrate-domain.js')
const { freezeDomainSlugs, rewriteProcedureCalls } = require('./migrate-domain.js')

async function loadCore() {
  const { pathToFileURL } = require('node:url')
  return import(
    pathToFileURL(path.resolve(__dirname, '../../../iNNfo/packages/nn-core/dist/index.js')).href
  )
}

function runCli(args) {
  return spawnSync(process.execPath, [MIGRATE_CLI, ...args], { encoding: 'utf-8' })
}

function sha256File(file) {
  const content = fs.readFileSync(file)
  return crypto.createHash('sha256').update(content).digest('hex')
}

function populateLegacyDomain(dir) {
  fs.mkdirSync(path.join(dir, 'models'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'specs', 'templates', 'workspace'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'feedback'), { recursive: true })

  fs.writeFileSync(
    path.join(dir, 'workspace_NN.md'),
    '---\ntemplate_version: "0.1.0"\ntemplate_name: "workspace"\nmodels_dir: "models"\ntemplates_dir: "specs/templates"\nparent_spec:\n  name: "workspace"\n  url: "https://raw.githubusercontent.com/cognnitive/innfo/main/iNNfo/specs/templates/workspace/spec_NN.md"\n---\n# NN index\n\n* [[Workspace]]\n* [[Models]]\n\n# NN Workspace\n\n- Ref: path:: models/core_NN.md\n- Sources: fuentes:: ["models/core_NN.md"]\n- Link: [Core](./models/core_NN.md)\n- Wikilink: [[#Workspace]]\n\n## NN Models\n\n## NN Templates\n',
    'utf-8',
  )

  fs.writeFileSync(
    path.join(dir, 'models', 'core_NN.md'),
    '---\nmodel_version: "0.1.0"\nblueprint_name: "custom_app"\n---\n# Custom App Heading\n\n- Field:: value\n- Related: fuentes:: ["models/core_NN.md"]\n',
    'utf-8',
  )

  fs.writeFileSync(
    path.join(dir, 'feedback', 'core_feedback_20260929-120000.json'),
    JSON.stringify(
      {
        source_model: 'core',
        source_model_version: '0.1.0',
        target_template: 'custom_app',
      },
      null,
      2,
    ),
    'utf-8',
  )
}

async function runTests() {
  console.log('Running migrate-domain.js unit tests...')
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'migrate-domain-test-'))

  try {
    // 1. Retired flags are rejected as unknown options and write nothing
    {
      const domainDir = path.join(tmpRoot, 'retired-flags-domain')
      fs.mkdirSync(domainDir, { recursive: true })
      populateLegacyDomain(domainDir)
      const before = fs.readdirSync(domainDir).sort()

      const retired = [
        ['--layout-only'],
        ['--apply', '--plan-hash', 'abc', '--yes'],
        ['--restore', path.join(tmpRoot, 'no-backup')],
        ['--migrate-references'],
        ['--migrate-references', '--apply'],
      ]
      for (const flags of retired) {
        const res = runCli(['--domain-dir', domainDir, ...flags])
        assert.notStrictEqual(res.status, 0, `${flags[0]} must exit non-zero`)
        assert.ok(
          `${res.stderr}${res.stdout}`.includes(`unknown option: ${flags[0]}`),
          `${flags[0]} reports "unknown option", got: ${res.stderr}`,
        )
      }
      assert.deepStrictEqual(
        fs.readdirSync(domainDir).sort(),
        before,
        'rejected flags wrote nothing',
      )

      const bare = runCli(['--domain-dir', domainDir])
      assert.notStrictEqual(bare.status, 0, 'no mode flag prints usage and exits non-zero')
      assert.ok(bare.stderr.includes('Usage:'), 'usage names the surviving modes')
      assert.ok(
        !/--layout-only|--restore|--plan-hash|--migrate-references/.test(bare.stderr),
        'usage names no retired flag',
      )
      console.log('✔ retired Flow A flags and --migrate-references are rejected as unknown options')
    }

    // 2. Import-as-source mode
    {
      const legacyDir = path.join(tmpRoot, 'source-legacy-domain')
      const newDomainDir = path.join(tmpRoot, 'imported-target-domain')
      fs.mkdirSync(legacyDir, { recursive: true })
      populateLegacyDomain(legacyDir)

      const initialLegacySha = sha256File(path.join(legacyDir, 'workspace_NN.md'))

      const res = runCli([
        '--domain-dir',
        legacyDir,
        '--import-as-source',
        '--new-domain-dir',
        newDomainDir,
      ])
      assert.strictEqual(res.status, 0, res.stderr)
      assert.ok(fs.existsSync(path.join(newDomainDir, 'domaiNN_NN.md')), 'new domaiNN created')
      const importedFile = path.join(
        newDomainDir,
        'sources',
        'import',
        'source-legacy-domain',
        'workspace_NN.md',
      )
      assert.ok(
        fs.existsSync(importedFile),
        'old tree copied under sources/import/<old-domain-folder>',
      )
      assert.strictEqual(
        initialLegacySha,
        sha256File(importedFile),
        'imported legacy domain is byte-identical',
      )
      assert.ok(
        !fs.existsSync(path.join(newDomainDir, 'sources', 'legacy')),
        'no sources/legacy directory',
      )
      console.log(
        '✔ --import-as-source imports the old tree under sources/import/<old-domain-folder> byte-identically',
      )

      // The new domain is exactly the init_domain scaffold (same plan), plus the import.
      const { planDomainScaffold, createFsSourceResolver, resolveCitation } = await loadCore()
      const plan = planDomainScaffold({ name: 'imported-target-domain' })
      for (const dir of plan.dirs) {
        assert.ok(fs.statSync(path.join(newDomainDir, dir)).isDirectory(), `scaffold folder ${dir}`)
      }
      for (const file of plan.files) {
        assert.strictEqual(
          fs.readFileSync(path.join(newDomainDir, file.path), 'utf-8'),
          file.content,
          `scaffold file ${file.path}`,
        )
      }
      assert.ok(fs.statSync(path.join(newDomainDir, 'changes')).isDirectory(), 'changes/ exists')
      assert.strictEqual(
        fs.readFileSync(path.join(newDomainDir, '.gitattributes'), 'utf-8'),
        '* -text\n',
      )
      assert.ok(
        !fs.readFileSync(path.join(newDomainDir, 'domaiNN_NN.md'), 'utf-8').includes('Legacy'),
        'no inline legacy manifest',
      )
      const leftovers = fs.readdirSync(newDomainDir).filter((f) => f.endsWith('.tmp'))
      assert.deepStrictEqual(leftovers, [], 'no staging files left behind')

      // A sources:: citation into the import resolves like any citation.
      const citation = 'sources/import/source-legacy-domain/workspace_NN.md'
      const resolved = resolveCitation(
        citation,
        'sources',
        createFsSourceResolver(newDomainDir),
        path.join(newDomainDir, 'changes', 'x_changes_NN.md'),
      )
      assert.strictEqual(resolved.exists, true, 'citation into the import resolves')
      console.log(
        '✔ --import-as-source reuses the init_domain scaffold and citations into the import resolve',
      )
    }

    // 2b. A new domain directory inside the old one is refused before anything is written
    {
      const legacyDir = path.join(tmpRoot, 'nested-legacy-domain')
      fs.mkdirSync(legacyDir, { recursive: true })
      populateLegacyDomain(legacyDir)
      const before = fs.readdirSync(legacyDir).sort()
      for (const target of [path.join(legacyDir, 'new-domain'), legacyDir]) {
        const res = spawnSync(
          process.execPath,
          [
            MIGRATE_CLI,
            '--domain-dir',
            legacyDir,
            '--import-as-source',
            '--new-domain-dir',
            target,
          ],
          { encoding: 'utf-8', timeout: 30000 },
        )
        assert.notStrictEqual(res.status, 0, `a target inside the old domain is refused: ${target}`)
        assert.ok(/inside the old domain/.test(res.stderr), `names the reason, got: ${res.stderr}`)
      }
      assert.deepStrictEqual(
        fs.readdirSync(legacyDir).sort(),
        before,
        'the old domain is untouched',
      )
      console.log('✔ --import-as-source refuses a new domain directory inside the old one')
    }

    // 2c. The import copies every file except .git and node_modules, byte-identically
    {
      const legacyDir = path.join(tmpRoot, 'full-copy-domain')
      const newDomainDir = path.join(tmpRoot, 'full-copy-target')
      fs.mkdirSync(legacyDir, { recursive: true })
      populateLegacyDomain(legacyDir)
      for (const rel of [
        'dist/out.js',
        'coverage/lcov.info',
        'backups/old_NN.md',
        '.git/HEAD',
        'node_modules/x/index.js',
      ]) {
        fs.mkdirSync(path.dirname(path.join(legacyDir, rel)), { recursive: true })
        fs.writeFileSync(path.join(legacyDir, rel), `${rel}\n`, 'utf-8')
      }
      const res = runCli([
        '--domain-dir',
        legacyDir,
        '--import-as-source',
        '--new-domain-dir',
        newDomainDir,
      ])
      assert.strictEqual(res.status, 0, res.stderr)
      const imported = path.join(newDomainDir, 'sources', 'import', 'full-copy-domain')
      for (const rel of ['dist/out.js', 'coverage/lcov.info', 'backups/old_NN.md']) {
        assert.strictEqual(
          sha256File(path.join(imported, rel)),
          sha256File(path.join(legacyDir, rel)),
          `${rel} is copied byte-identically`,
        )
      }
      assert.ok(!fs.existsSync(path.join(imported, '.git')), '.git is not copied')
      assert.ok(!fs.existsSync(path.join(imported, 'node_modules')), 'node_modules is not copied')
      console.log('✔ --import-as-source copies everything except .git and node_modules')
    }

    // 3. freezeDomainSlugs scans and freezes unfrozen Level-3 models
    {
      const freezeDir = path.join(tmpRoot, 'domain-freeze')
      const kDir = path.join(freezeDir, 'kNNowledge')
      fs.mkdirSync(kDir, { recursive: true })

      const modelPath = path.join(kDir, 'product_V_0-1-0_NN.md')
      fs.writeFileSync(
        modelPath,
        `---
spec_version: "V_0-4-0"
level: 3
title: "Product"
parent_spec:
  name: "business"
  url: "https://example.com/business.md"
knowledge_version: "V_0-1-0"
---

# NN Item

## NN Item: Widget One
field:: value

## NN Item: Widget Two
field:: other
`,
        'utf8',
      )

      // Dry run via function
      const dryResult = await freezeDomainSlugs(freezeDir, { dryRun: true })
      assert.strictEqual(dryResult.scanned, 1)
      assert.strictEqual(dryResult.modified, 1)
      assert.strictEqual(dryResult.frozenModels[0].frozenCount, 2)
      // verify file not modified yet
      assert.ok(!fs.readFileSync(modelPath, 'utf8').includes('slug::'))

      // Apply via function
      const applyResult = await freezeDomainSlugs(freezeDir, { dryRun: false })
      assert.strictEqual(applyResult.modified, 1)
      const updatedContent = fs.readFileSync(modelPath, 'utf8')
      assert.ok(updatedContent.includes('slug:: widget-one'))
      assert.ok(updatedContent.includes('slug:: widget-two'))

      // Second run is a noop
      const noopResult = await freezeDomainSlugs(freezeDir, { dryRun: false })
      assert.strictEqual(noopResult.modified, 0)

      // Test CLI flag --freeze-slugs
      const cliRes = runCli(['--domain-dir', freezeDir, '--freeze-slugs', '--json'])
      assert.strictEqual(cliRes.status, 0)
      const cliJson = JSON.parse(cliRes.stdout)
      assert.strictEqual(cliJson.scanned, 1)
      assert.strictEqual(cliJson.modified, 0) // already frozen

      console.log(
        '✔ freezeDomainSlugs routine scans Level-3 models and freezes all unfrozen slugs in place',
      )
    }

    // 4. rewriteProcedureCalls names each called procedure by its Procedure slug (#1502)
    {
      const dir = path.join(tmpRoot, 'domain-calls')
      const k = path.join(dir, 'kNNowledge')
      const pkg = path.join(dir, 'specs', 'bluepriNNts', 'procedures', 'procedures')
      fs.mkdirSync(k, { recursive: true })
      fs.mkdirSync(pkg, { recursive: true })
      const caller = path.join(k, 'master_procedures_NN.md')
      const callerText = [
        '# NN Procedure',
        '## NN Procedure: Master',
        'slug:: master',
        '',
        '### NN Step: Plan',
        'slug:: plan',
        'call:: planning_procedures_NN.md',
        'next:: @gone',
        '',
        '### NN Step: Gone',
        'slug:: gone',
        'call:: missing_procedures_NN.md',
        '',
        '### NN Step: Slot',
        'slug:: slot',
        'call:: {post_step}',
        '',
      ].join('\n')
      fs.writeFileSync(caller, callerText)
      fs.writeFileSync(
        path.join(k, 'planning_procedures_NN.md'),
        '# NN Procedure\n## NN Procedure: Planning\nslug:: pmbok-planning\n\n### NN Step: A\nslug:: a\n',
      )
      // A hydrated package is refreshed by hydration, never by this rewrite.
      const packaged = path.join(pkg, 'x_procedures_NN.md')
      fs.writeFileSync(packaged, 'call:: planning_procedures_NN.md\n')

      const dry = await rewriteProcedureCalls(dir, { dryRun: true })
      assert.deepStrictEqual(dry.rewritten, [
        {
          file: 'kNNowledge/master_procedures_NN.md',
          calls: [{ from: 'planning_procedures_NN.md', to: 'pmbok-planning' }],
        },
      ])
      assert.deepStrictEqual(dry.unresolved, [
        {
          file: 'kNNowledge/master_procedures_NN.md',
          call: 'missing_procedures_NN.md',
          reason: 'missing',
        },
      ])
      assert.strictEqual(fs.readFileSync(caller, 'utf8'), callerText, 'a dry run writes nothing')

      await rewriteProcedureCalls(dir, { dryRun: false })
      assert.strictEqual(
        fs.readFileSync(caller, 'utf8'),
        callerText.replace('call:: planning_procedures_NN.md', 'call:: pmbok-planning'),
        'only the resolved call line changes',
      )
      assert.strictEqual(fs.readFileSync(packaged, 'utf8'), 'call:: planning_procedures_NN.md\n')
      assert.deepStrictEqual((await rewriteProcedureCalls(dir, { dryRun: false })).rewritten, [])

      const cli = runCli(['--domain-dir', dir, '--procedure-calls', '--json'])
      assert.strictEqual(cli.status, 0, cli.stderr)
      assert.strictEqual(JSON.parse(cli.stdout).unresolved.length, 1)
      // A slug two documents of the folder share is ambiguous: reported, never written.
      fs.writeFileSync(
        path.join(k, 'planning_copy_procedures_NN.md'),
        '# NN Procedure\n## NN Procedure: Copy\nslug:: pmbok-planning\n',
      )
      const callerTwo = path.join(k, 'other_procedures_NN.md')
      fs.writeFileSync(callerTwo, 'call:: planning_procedures_NN.md\n')
      const ambiguous = await rewriteProcedureCalls(dir, { dryRun: false })
      assert.deepStrictEqual(ambiguous.rewritten, [])
      assert.deepStrictEqual(ambiguous.unresolved, [
        {
          file: 'kNNowledge/master_procedures_NN.md',
          call: 'missing_procedures_NN.md',
          reason: 'missing',
        },
        {
          file: 'kNNowledge/other_procedures_NN.md',
          call: 'planning_procedures_NN.md',
          reason: 'ambiguous',
          slug: 'pmbok-planning',
        },
      ])
      assert.strictEqual(fs.readFileSync(callerTwo, 'utf8'), 'call:: planning_procedures_NN.md\n')
      console.log('✔ rewriteProcedureCalls names each called procedure by its Procedure slug')
    }

    // 4-bis. rewriteProcedureSteps rewrites Work -> Step and work-* -> step-* (#1535)
    {
      const { rewriteProcedureSteps } = require('./migrate-domain.js')
      const dir = path.join(tmpRoot, 'domain-steps')
      const k = path.join(dir, 'kNNowledge')
      const pkg = path.join(dir, 'specs', 'bluepriNNts', 'procedures', 'procedures')
      fs.mkdirSync(k, { recursive: true })
      fs.mkdirSync(pkg, { recursive: true })
      const procFile = path.join(k, 'review_procedures_NN.md')
      const legacyText = [
        '---',
        'parent_spec: procedures',
        '---',
        '# NN Procedure',
        '## NN Procedure: Review',
        'slug:: review',
        '',
        '# NN Work',
        '### NN Work: Draft',
        'slug:: draft',
        '',
        '# NN matrices: work-roles, work-tools, work-artifacts',
        '## work-roles matrix',
        '',
        '## work-tools matrix',
        '',
        '## work-artifacts matrix',
        '',
      ].join('\n')
      fs.writeFileSync(procFile, legacyText)
      const pkgProc = path.join(pkg, 'shipped_procedures_NN.md')
      fs.writeFileSync(pkgProc, '### NN Work: Keep\nslug:: keep\n')

      const dry = await rewriteProcedureSteps(dir, { dryRun: true })
      assert.strictEqual(dry.scanned, 1)
      assert.strictEqual(dry.rewritten.length, 1)
      assert.strictEqual(fs.readFileSync(procFile, 'utf8'), legacyText, 'dryRun must not write')

      const cliDry = runCli(['--domain-dir', dir, '--procedure-steps', '--json'])
      assert.strictEqual(cliDry.status, 0, cliDry.stderr)
      assert.strictEqual(JSON.parse(cliDry.stdout).rewritten.length, 1)
      assert.strictEqual(fs.readFileSync(procFile, 'utf8'), legacyText, 'CLI dryRun must not write')

      const cliApply = runCli(['--domain-dir', dir, '--procedure-steps', '--apply', '--json'])
      assert.strictEqual(cliApply.status, 0, cliApply.stderr)
      const updated = fs.readFileSync(procFile, 'utf8')
      assert.ok(updated.includes('# NN Step\n'), 'replaces # NN Work header')
      assert.ok(updated.includes('### NN Step: Draft'), 'replaces ### NN Work: heading')
      assert.ok(
        updated.includes('# NN matrices: step-roles, step-tools, step-artifacts'),
        'replaces matrix declaration list',
      )
      assert.ok(updated.includes('## step-roles matrix'), 'replaces work-roles matrix')
      assert.ok(updated.includes('## step-tools matrix'), 'replaces work-tools matrix')
      assert.ok(updated.includes('## step-artifacts matrix'), 'replaces work-artifacts matrix')
      assert.ok(!/\bWork\b/.test(updated), 'no stray Work token left')
      assert.strictEqual(fs.readFileSync(pkgProc, 'utf8'), '### NN Work: Keep\nslug:: keep\n')
      assert.strictEqual((await rewriteProcedureSteps(dir, { dryRun: false })).rewritten.length, 0)
      console.log('✔ rewriteProcedureSteps rewrites Work and work-* matrices cleanly')
    }

    // 4. ESM host: skill scripts must still load as CommonJS when the consuming
    //     domaiNN declares "type": "module" in its .agents/package.json (backlog #23).
    {
      const hostDir = path.join(tmpRoot, 'esm-host')
      const agentsDir = path.join(hostDir, '.agents')
      const skillDest = path.join(agentsDir, 'skills', 'nn-update')
      fs.mkdirSync(agentsDir, { recursive: true })
      fs.writeFileSync(
        path.join(agentsDir, 'package.json'),
        JSON.stringify({ type: 'module' }),
        'utf-8',
      )
      fs.cpSync(path.resolve(SCRIPT_DIR, '..'), skillDest, { recursive: true })

      const res = spawnSync(
        process.execPath,
        [path.join(skillDest, 'scripts', 'migrate-domain.js'), '--domain-dir', hostDir],
        { encoding: 'utf-8' },
      )
      const output = `${res.stdout || ''}\n${res.stderr || ''}`
      assert.ok(
        !/require is not defined|ERR_REQUIRE_ESM|Cannot use import statement/.test(output),
        `nn-update scripts must run as CommonJS inside a "type":"module" domaiNN, got: ${output.trim()}`,
      )
      console.log('✔ nn-update scripts run as CommonJS inside a "type":"module" domaiNN')
    }

    // 5. Shipped layout: the skill dir copied outside the repo has no iNNfo/ tree, so
    //     --freeze-slugs must work from its own bundled core.
    {
      const installed = path.join(tmpRoot, 'installed', '.agents', 'skills', 'nn-update')
      fs.cpSync(path.resolve(SCRIPT_DIR, '..'), installed, { recursive: true })
      const domainDir = path.join(tmpRoot, 'standalone-domain')
      fs.mkdirSync(path.join(domainDir, 'kNNowledge'), { recursive: true })
      fs.writeFileSync(
        path.join(domainDir, 'kNNowledge', 'product_V_0-1-0_NN.md'),
        '---\nspec_version: "V_0-4-0"\nlevel: 3\ntitle: "Product"\nparent_spec:\n  name: "business"\n  url: "https://example.com/business.md"\nknowledge_version: "V_0-1-0"\n---\n\n# NN Item\n\n## NN Item: Widget One\nfield:: value\n',
        'utf8',
      )
      const res = spawnSync(
        process.execPath,
        [
          path.join(installed, 'scripts', 'migrate-domain.js'),
          '--domain-dir',
          domainDir,
          '--freeze-slugs',
          '--json',
        ],
        { encoding: 'utf-8' },
      )
      assert.strictEqual(
        res.status,
        0,
        `freeze-slugs from an installed skill dir failed: ${res.stderr}`,
      )
      assert.strictEqual(JSON.parse(res.stdout).modified, 1)
      console.log('✔ --freeze-slugs runs from an installed skill dir without the iNNfo/ tree')
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }

  console.log('All migrate-domain unit tests passed successfully!\n')
}

runTests().catch((err) => {
  console.error('Test failure:', err)
  process.exit(1)
})
