#!/usr/bin/env node

/**
 * skills/nn-preflight/scripts/lineage-audit.test.js
 *
 * Unit tests for lineage-audit.js. Zero external test framework dependencies
 * (runs with plain node), matching preflight-check.test.js.
 */

const fs = require('fs')
const os = require('os')
const path = require('path')
const assert = require('assert')
const { spawn } = require('child_process')
const {
  gapKind,
  compareVersions,
  parsePinnedUrl,
  discoverModels,
  scanWorkspaceUpgrades,
  planUpgrade,
  isPlanFresh,
  describePlan,
} = require('./lineage-audit')

const script = path.join(__dirname, 'lineage-audit.js')

function runScriptAsync(args) {
  return new Promise((resolve) => {
    const child = spawn('node', [script, ...args])
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (c) => {
      stdout += c
    })
    child.stderr.on('data', (c) => {
      stderr += c
    })
    child.on('close', (status) => resolve({ status, stdout, stderr }))
  })
}

const CATALOG = {
  blueprints: {
    business: {
      name: 'business',
      adopted: 'V_0-2-0',
      versions: [{ blueprint_version: 'V_0-1-0' }, { blueprint_version: 'V_0-2-0' }],
    },
  },
}

function buildWorkspace() {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'upgrade-ws-'))
  fs.mkdirSync(path.join(ws, 'models'), { recursive: true })
  fs.mkdirSync(path.join(ws, 'sources', 'import'), { recursive: true })
  fs.mkdirSync(path.join(ws, 'node_modules', 'pkg'), { recursive: true })
  const model = (file, url) => {
    fs.writeFileSync(
      path.join(ws, file),
      `---\nlevel: 3\nparent_spec:\n  name: "x"\n  url: "${url}"\nknowledge_version: "V_0-1-0"\n---\n# NN x\n`,
      'utf-8',
    )
  }
  model(
    'models/Old_V_0-1-0_business_NN.md',
    'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/business/business_V_0-1-0_NN.md',
  )
  model(
    'models/Current_V_0-2-0_business_NN.md',
    'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/business/business_V_0-2-0_NN.md',
  )
  model(
    'models/Ahead_V_0-3-0_business_NN.md',
    'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/business/business_V_0-3-0_NN.md',
  )
  model(
    'models/Custom_V_0-1-0_my_spec_NN.md',
    'https://raw.githubusercontent.com/user/repo/main/specs/Custom_V_0-1-0_my_spec_NN.md',
  )
  // Non-model files that must be ignored:
  fs.writeFileSync(path.join(ws, 'models', 'index.md'), '# nope')
  fs.writeFileSync(
    path.join(ws, 'node_modules', 'pkg', 'X_V_0-1-0_business_NN.md'),
    '---\nlevel: 3\nparent_spec:\n  name: "x"\n  url: "https://x/business_V_0-1-0_NN.md"\n---\n',
  )
  fs.writeFileSync(
    path.join(ws, 'sources', 'import', 'Y_V_0-1-0_business_NN.md'),
    '---\nlevel: 3\nparent_spec:\n  name: "x"\n  url: "https://x/business_V_0-1-0_NN.md"\n---\n',
  )
  fs.mkdirSync(path.join(ws, 'changes'), { recursive: true })
  fs.writeFileSync(
    path.join(ws, 'changes', '20261019_change_NN.md'),
    '---\nlevel: 3\nparent_spec:\n  name: "changes"\n  url: "https://x/changes_spec_NN.md"\n---\n',
  )
  return ws
}

async function runTests() {
  console.log('Running lineage-audit unit tests...')

  // Test 1: gapKind + compareVersions
  {
    assert.strictEqual(
      gapKind('V_0-1-0', 'V_0-2-0'),
      'minor',
      '0.1 -> 0.2 is a minor gap (major digit unchanged)',
    )
    assert.strictEqual(gapKind('V_0-1-0', 'V_0-1-1'), 'patch')
    assert.strictEqual(gapKind('V_1-0-0', 'V_1-1-0'), 'minor')
    assert.strictEqual(gapKind('V_0-1-0', 'V_1-0-0'), 'major')
    assert.strictEqual(gapKind('V_0-2-0', 'V_0-2-0'), 'same')
    assert.strictEqual(compareVersions('V_0-2-0', 'V_0-1-0'), 1)
    assert.strictEqual(compareVersions('V_0-10-0', 'V_0-9-0'), 1, 'numeric, not lexical')
    assert.strictEqual(compareVersions('V_0-1-0', 'V_0-2-0'), -1)
    console.log('✔ gapKind/compareVersions classify SemVer gaps numerically')
  }

  // Test 2: parsePinnedUrl handles flat + package layouts
  {
    assert.deepStrictEqual(
      parsePinnedUrl('https://x/main/iNNfo/specs/bluepriNNts/business/business_V_0-2-0_NN.md'),
      { name: 'business', version: 'V_0-2-0' },
    )
    assert.deepStrictEqual(
      parsePinnedUrl('https://x/main/iNNfo/specs/bluepriNNts/workspace_V_0-3-0_spec_NN.md'),
      { name: 'workspace', version: 'V_0-3-0' },
    )
    assert.deepStrictEqual(
      parsePinnedUrl('https://x/main/iNNfo/specs/bluepriNNts/documentation/V_0-2-0/spec_NN.md'),
      { name: 'documentation', version: 'V_0-2-0' },
    )
    assert.strictEqual(parsePinnedUrl('https://x/specs/Custom_V_0-1-0_my_spec_NN.md'), null)
    assert.strictEqual(parsePinnedUrl('https://x/specs/workspace_spec_NN.md'), null)
    console.log('✔ parsePinnedUrl resolves flat, package, and non-canonical URLs')
  }

  // Test 3: discoverModels filters to level-3, skips noise dirs
  {
    const ws = buildWorkspace()
    try {
      const models = discoverModels(ws)
      const rels = models.map((m) => m.rel).sort()
      assert.strictEqual(models.length, 4, 'node_modules and sources must be skipped')
      assert.deepStrictEqual(rels, [
        'models/Ahead_V_0-3-0_business_NN.md',
        'models/Current_V_0-2-0_business_NN.md',
        'models/Custom_V_0-1-0_my_spec_NN.md',
        'models/Old_V_0-1-0_business_NN.md',
      ])
      console.log('✔ discoverModels finds only level-3 models outside noise dirs')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test 4: scanWorkspaceUpgrades classification
  {
    const ws = buildWorkspace()
    try {
      const result = scanWorkspaceUpgrades(ws, CATALOG)
      assert.strictEqual(result.summary.modelsScanned, 4)
      assert.strictEqual(result.summary.current, 1)
      assert.strictEqual(result.summary.upgradeAvailable, 1)
      assert.strictEqual(result.summary.ahead, 1)
      assert.strictEqual(result.summary.unlisted, 1)

      const byRel = Object.fromEntries(result.items.map((i) => [i.name, i]))
      const old = byRel['models/Old_V_0-1-0_business_NN.md']
      assert.strictEqual(old.status, 'upgrade-available')
      assert.strictEqual(old.kind, 'minor')
      assert.strictEqual(old.adopted, 'V_0-2-0')

      assert.strictEqual(byRel['models/Current_V_0-2-0_business_NN.md'].status, 'current')
      assert.strictEqual(byRel['models/Ahead_V_0-3-0_business_NN.md'].status, 'ahead')
      assert.strictEqual(byRel['models/Custom_V_0-1-0_my_spec_NN.md'].status, 'unlisted')
      console.log('✔ scanWorkspaceUpgrades classifies current/upgrade/ahead/unlisted')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test 4b: unversioned canonical blueprint URL resolves to catalog adopted version
  {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'upgrade-unversioned-'))
    try {
      fs.mkdirSync(path.join(ws, 'models'), { recursive: true })
      fs.writeFileSync(
        path.join(ws, 'models', 'Live_business_NN.md'),
        '---\nlevel: 3\nparent_spec:\n  name: "business"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/business/spec_NN.md"\nknowledge_version: "V_0-1-0"\n---\n# NN Live\n',
      )
      const result = scanWorkspaceUpgrades(ws, CATALOG)
      assert.strictEqual(result.summary.modelsScanned, 1)
      assert.strictEqual(result.summary.current, 1)
      assert.strictEqual(result.items[0].status, 'current')
      assert.strictEqual(result.items[0].pinned, 'V_0-2-0')
      assert.strictEqual(result.items[0].adopted, 'V_0-2-0')
      console.log('OK: unversioned canonical blueprint URLs resolve to adopted version')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test 5: unpinned model reported without a parent url
  {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'upgrade-unpinned-'))
    try {
      fs.mkdirSync(path.join(ws, 'models'), { recursive: true })
      fs.writeFileSync(
        path.join(ws, 'models', 'NoRef_V_0-1-0_business_NN.md'),
        '---\nlevel: 3\nknowledge_version: "V_0-1-0"\n---\n',
      )
      const result = scanWorkspaceUpgrades(ws, CATALOG)
      assert.strictEqual(result.summary.unpinned, 1)
      assert.strictEqual(result.items[0].status, 'unpinned')
      console.log('✔ unpinned models are reported, not classified')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test 5b: a seeded sidecar is never discovered as a model
  {
    const ws = buildWorkspace()
    try {
      fs.writeFileSync(
        path.join(ws, 'models', 'report.pdf_sidecar_NN.md'),
        '---\nlevel: 3\nparent_spec:\n  name: "sidecar"\n  url: "https://x/main/iNNfo/specs/bluepriNNts/sidecar/spec_NN.md"\n---\n',
      )
      const rels = discoverModels(ws).map((m) => m.rel)
      assert.strictEqual(rels.length, 4, 'sidecar must not be a model')
      assert.ok(!rels.some((r) => r.includes('_sidecar_')))
      console.log('✔ discoverModels never returns a sidecar')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test 6: CLI mode with --json
  {
    const ws = buildWorkspace()
    const catalogFile = path.join(os.tmpdir(), `catalog-${process.pid}.json`)
    fs.writeFileSync(catalogFile, JSON.stringify(CATALOG))
    try {
      const res = await runScriptAsync([
        '--workspace-dir',
        ws,
        '--catalog-file',
        catalogFile,
        '--json',
      ])
      assert.strictEqual(res.status, 0, res.stderr)
      const parsed = JSON.parse(res.stdout)
      assert.strictEqual(parsed.summary.upgradeAvailable, 1)
      console.log('✔ CLI emits a JSON classification report')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
      fs.rmSync(catalogFile, { force: true })
    }
  }

  // Test 7: one upgrade unit per bluepriNNt, with the member count (S4b)
  {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'upgrade-plan-'))
    try {
      // 24 Videos of one Series, all pinned at the same old version.
      for (let i = 0; i < 24; i++) {
        const dir = path.join(ws, 'series', 'villa', 'assets', `v${String(i).padStart(2, '0')}`)
        fs.mkdirSync(dir, { recursive: true })
        fs.writeFileSync(
          path.join(dir, `v${String(i).padStart(2, '0')}_TestLab_NN.md`),
          '---\nlevel: 3\nparent_spec:\n  name: "TestLab_V_0-14-1"\n  url: "https://x/main/iNNfo/specs/bluepriNNts/TestLab/TestLab_V_0-14-1_NN.md"\n---\n# NN Video\n',
          'utf-8',
        )
      }
      const catalog = {
        blueprints: {
          TestLab: {
            name: 'TestLab',
            adopted: 'V_0-15-0',
            versions: [{ blueprint_version: 'V_0-14-1' }, { blueprint_version: 'V_0-15-0' }],
          },
        },
      }
      const plan = planUpgrade(ws, catalog)
      assert.strictEqual(plan.units.length, 1, 'one bluepriNNt is one unit')
      assert.strictEqual(plan.units[0].blueprint, 'TestLab')
      assert.strictEqual(plan.units[0].count, 24, 'the unit carries every instance')
      assert.strictEqual(plan.units[0].members.length, 24)
      assert.strictEqual(plan.units[0].skew, false, 'a uniform pin is not a skew')
      assert.deepStrictEqual(plan.units[0].pinned, ['V_0-14-1'])

      // The consent text states the number of models the unit touches.
      const text = describePlan(plan)
      assert.ok(text.includes('24 model(s)'), text)
      assert.ok(text.includes('V_0-14-1 -> V_0-15-0'), text)
      console.log('✔ 24 instances plan as ONE unit of 24, and consent names the count')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test 8: planHash covers every member path and pin, so a changed workspace is stale
  {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'upgrade-hash-'))
    fs.mkdirSync(path.join(ws, 'models'), { recursive: true })
    try {
      const model = (name, version) =>
        fs.writeFileSync(
          path.join(ws, 'models', name),
          `---\nlevel: 3\nparent_spec:\n  name: "business_${version}"\n  url: "https://x/main/iNNfo/specs/bluepriNNts/business/business_${version}_NN.md"\n---\n`,
          'utf-8',
        )
      const catalog = CATALOG
      model('a_V_0-1-0_business_NN.md', 'V_0-1-0')
      const plan = planUpgrade(ws, catalog)
      assert.ok(isPlanFresh(plan, ws, catalog), 'an unchanged workspace keeps the plan valid')

      // A model added after planning invalidates it: the unit changed size.
      model('b_V_0-1-0_business_NN.md', 'V_0-1-0')
      assert.strictEqual(
        isPlanFresh(plan, ws, catalog),
        false,
        'a member added after planning aborts',
      )

      const replan = planUpgrade(ws, catalog)
      assert.strictEqual(replan.units[0].count, 2)
      assert.notStrictEqual(replan.planHash, plan.planHash)
      console.log('✔ planHash covers member paths and pins; a stale plan is detected')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test 9: a pre-existing skew is reported first and the group moves whole
  {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'upgrade-skew-'))
    fs.mkdirSync(path.join(ws, 'models'), { recursive: true })
    try {
      const model = (name, version) =>
        fs.writeFileSync(
          path.join(ws, 'models', name),
          `---\nlevel: 3\nparent_spec:\n  name: "business_${version}"\n  url: "https://x/main/iNNfo/specs/bluepriNNts/business/business_${version}_NN.md"\n---\n`,
          'utf-8',
        )
      model('a_V_0-1-0_business_NN.md', 'V_0-1-0')
      model('b_V_0-2-0_business_NN.md', 'V_0-2-0')

      const plan = planUpgrade(ws, CATALOG)
      assert.strictEqual(plan.units.length, 1, 'one bluepriNNt is still one unit')
      assert.strictEqual(plan.units[0].skew, true, 'two pins inside one unit is a skew')
      assert.deepStrictEqual(plan.units[0].pinned, ['V_0-1-0', 'V_0-2-0'])
      assert.strictEqual(
        plan.units[0].adopted,
        'V_0-2-0',
        'the whole group goes to the adopted version',
      )

      const text = describePlan(plan)
      assert.ok(text.startsWith('SKEW:'), 'the skew is reported before the upgrade line')
      assert.ok(text.includes('the whole group moves to V_0-2-0'), text)
      console.log('✔ a pre-existing skew is reported first and resolved by moving the whole group')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test: the plan classifies each model by its own blueprint_version, like the scan (#1578).
  {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'upgrade-pinned-'))
    fs.mkdirSync(path.join(ws, 'models'), { recursive: true })
    try {
      // The URL names the adopted version for the whole domain; only blueprint_version
      // says where each model really sits.
      const model = (name, blueprintVersion) =>
        fs.writeFileSync(
          path.join(ws, 'models', name),
          `---\nlevel: 3\nblueprint_version: "${blueprintVersion}"\nparent_spec:\n  name: "business"\n  url: "https://x/main/iNNfo/specs/bluepriNNts/business/business_V_0-2-0_NN.md"\n---\n`,
          'utf-8',
        )
      model('a_business_NN.md', 'V_0-1-0')
      model('b_business_NN.md', 'V_0-1-0')
      model('c_business_NN.md', 'V_0-1-0')

      const scan = scanWorkspaceUpgrades(ws, CATALOG)
      assert.strictEqual(scan.summary.upgradeAvailable, 3, JSON.stringify(scan.summary))
      const plan = planUpgrade(ws, CATALOG)
      assert.strictEqual(plan.units.length, 1, 'the scan sees upgrades, so the plan has a unit')
      assert.strictEqual(plan.units[0].blueprint, 'business')
      assert.strictEqual(plan.units[0].adopted, 'V_0-2-0')
      assert.deepStrictEqual(plan.units[0].pinned, ['V_0-1-0'])
      assert.deepStrictEqual(
        plan.units[0].members.map((m) => m.path),
        ['models/a_business_NN.md', 'models/b_business_NN.md', 'models/c_business_NN.md'],
        'every member is listed',
      )

      // A model already at the adopted version has nothing to plan.
      for (const f of ['a', 'b', 'c']) model(`${f}_business_NN.md`, 'V_0-2-0')
      assert.strictEqual(planUpgrade(ws, CATALOG).units.length, 0, 'adopted models yield no unit')
      console.log('✔ planUpgrade classifies by each model blueprint_version, like the scan')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test: the audit emits the canonical lineage key alongside the deprecated alias.
  {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'lineage-audit-'))
    try {
      fs.mkdirSync(path.join(ws, 'kNNowledge'), { recursive: true })
      fs.writeFileSync(
        path.join(ws, 'kNNowledge', 'a_business_NN.md'),
        '---\nlevel: 3\nparent_spec:\n  name: "business_V_0-1-0"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/business/business_V_0-1-0_NN.md"\nknowledge_version: "V_0-1-0"\n---\n# NN x\n',
        'utf-8',
      )
      const result = scanWorkspaceUpgrades(ws, CATALOG)
      const item = result.items.find((i) => i.status === 'upgrade-available')
      assert.ok(item, JSON.stringify(result.items))
      assert.strictEqual(item.updateStatus, 'update-available', 'canonical key')
      assert.strictEqual(item.status, 'upgrade-available', 'deprecated alias kept for one release')
      console.log('✔ the audit emits updateStatus and keeps the deprecated status alias')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // The reported defect (cogNNitive-web#34): every model in a domain shares one
  // parent_spec.url pointing at `main`, so classifying on the URL alone says `current`
  // for a domain that is several versions behind. blueprint_version is the pin the
  // engine enforces, so the audit must read it.
  await (async () => {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'lineage-pin-'))
    try {
      fs.mkdirSync(path.join(ws, 'models'), { recursive: true })
      const url =
        'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/business/spec_NN.md'
      const write = (file, pin) =>
        fs.writeFileSync(
          path.join(ws, 'models', file),
          '---\nlevel: 3\nparent_spec:\n  name: "business"\n  url: "' +
            url +
            '"\nblueprint_version: "' +
            pin +
            '"\nknowledge_version: "V_0-1-0"\n---\n# NN x\n',
          'utf-8',
        )
      write('Behind_business_NN.md', 'V_0-1-0')
      write('Current_business_NN.md', 'V_0-2-0')

      const result = scanWorkspaceUpgrades(ws, CATALOG)
      const behind = result.items.find((i) => i.name === 'models/Behind_business_NN.md')
      const current = result.items.find((i) => i.name === 'models/Current_business_NN.md')
      assert.ok(behind, JSON.stringify(result.items, null, 2))
      assert.strictEqual(
        behind.status,
        'upgrade-available',
        'a model pinned behind the catalog is not current',
      )
      assert.strictEqual(current.status, 'current')
      console.log('ok the audit reads blueprint_version, not the shared parent_spec.url')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  })()

  // S1: the domain lock is the adopted version. With no --catalog-file the audit plans from
  // the lock, and a lock record overrides the catalog's adopted version for the same name.
  await (async () => {
    const ws = buildWorkspace()
    try {
      const lockDir = path.join(ws, 'specs', 'bluepriNNts')
      fs.mkdirSync(lockDir, { recursive: true })
      fs.writeFileSync(
        path.join(lockDir, '.blueprint-lock.json'),
        JSON.stringify({
          format_version: 1,
          blueprints: { business: { version: 'V_0-2-0', digests: {} } },
        }),
      )

      const res = await runScriptAsync(['--workspace-dir', ws, '--json', '--plan'])
      assert.strictEqual(res.status, 0, res.stderr)
      const parsed = JSON.parse(res.stdout.slice(0, res.stdout.indexOf('\n{\n  "plan"')))
      assert.strictEqual(parsed.summary.upgradeAvailable, 1, 'the model pinned behind the lock')
      assert.strictEqual(parsed.summary.current, 1)

      const { loadCatalog } = require('./lineage-audit')
      const fromLock = loadCatalog(ws, null)
      assert.strictEqual(fromLock.blueprints.business.adopted, 'V_0-2-0')

      const stale = { blueprints: { business: { name: 'business', adopted: 'V_0-1-0' } } }
      assert.strictEqual(
        loadCatalog(ws, stale).blueprints.business.adopted,
        'V_0-2-0',
        'the lock record wins over the catalog adopted version',
      )
      assert.strictEqual(loadCatalog(path.join(ws, 'nowhere'), null), null, 'no lock, no catalog')
      console.log('✔ the audit plans from the domain lock when no catalog file is given')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  })()

  // Issue #1490: PMBOK shipped a stale Procedures view because the installed package was
  // republished under the SAME version. A version-only audit called it current, so the fix
  // and the console regeneration never happened. Test Lab, matching its package, stays quiet.
  await (async function contentStaleAcrossSameVersion() {
    console.log('▶ content stale across a same-version republication (issue #1490)')
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'lineage-content-'))
    const globalDir = path.join(scratch, 'global')
    const previousGlobal = process.env.INNFO_GLOBAL_DIR
    process.env.INNFO_GLOBAL_DIR = globalDir
    const VIEW = 'console-view-procedures.js'
    const NEW_VIEW = '/* Definition / Executions / Pending */\n'
    const OLD_VIEW = '/* stepper */\n'
    const loadCatalogFor = (ws) => require('./lineage-audit').loadCatalog(ws, null)

    /** One domaiNN: a level-3 model pinned to procedures V_0-9-0 plus its lock. */
    function buildDomain(name, lockedView) {
      const ws = path.join(scratch, name)
      fs.mkdirSync(path.join(ws, 'models'), { recursive: true })
      const blueprints = path.join(ws, 'specs', 'bluepriNNts')
      fs.mkdirSync(blueprints, { recursive: true })
      fs.writeFileSync(
        path.join(ws, 'models', 'pmbok_NN.md'),
        [
          '---',
          'level: 3',
          'blueprint_version: "V_0-9-0"',
          'parent_spec:',
          '  url: https://example.test/iNNfo/specs/bluepriNNts/procedures/spec_NN.md',
          '---',
          '',
          '# PMBOK',
          '',
        ].join('\n'),
      )
      const sha = (text) => require('crypto').createHash('sha256').update(text).digest('hex')
      fs.writeFileSync(
        path.join(blueprints, '.blueprint-lock.json'),
        JSON.stringify(
          {
            blueprints: {
              procedures: {
                version: 'V_0-9-0',
                digests: { 'spec_NN.md': sha('spec'), [VIEW]: sha(lockedView) },
              },
            },
          },
          null,
          2,
        ),
      )
      return ws
    }

    // The store holds the republished (newer) asset under the unchanged version.
    const pkg = path.join(globalDir, 'procedures', 'V_0-9-0')
    fs.mkdirSync(pkg, { recursive: true })
    fs.writeFileSync(path.join(pkg, 'spec_NN.md'), 'spec')
    fs.writeFileSync(path.join(pkg, VIEW), NEW_VIEW)

    try {
      // PMBOK-like: locked digests still describe the old stepper.
      const pmbok = buildDomain('pmbok', OLD_VIEW)
      const pmbokCatalog = loadCatalogFor(pmbok)
      const pmbokResult = scanWorkspaceUpgrades(pmbok, pmbokCatalog)
      const pmbokItem = pmbokResult.items[0]
      assert.strictEqual(pmbokItem.status, 'current', 'the version alone is still current')
      assert.strictEqual(pmbokItem.contentStale, true, 'the stale asset must be reported')
      assert.match(pmbokItem.contentDetail, new RegExp(VIEW), 'the differing file is named')
      assert.strictEqual(pmbokResult.summary.contentStale, 1)

      const pmbokPlan = planUpgrade(pmbok, pmbokCatalog)
      assert.strictEqual(pmbokPlan.units.length, 1, 'a stale asset is a unit to act on')
      assert.strictEqual(pmbokPlan.units[0].contentStale, true)
      assert.match(describePlan(pmbokPlan), /Content-stale/)

      // Test Lab-like: locked digests match the installed package.
      const testlab = buildDomain('testlab', NEW_VIEW)
      const testlabCatalog = loadCatalogFor(testlab)
      const testlabResult = scanWorkspaceUpgrades(testlab, testlabCatalog)
      assert.strictEqual(testlabResult.items[0].contentStale, undefined, 'fresh is not stale')
      assert.strictEqual(testlabResult.summary.contentStale, 0)
      assert.strictEqual(planUpgrade(testlab, testlabCatalog).units.length, 0, 'nothing to plan')

      // A member the copy never carries (samples/) is not a difference, and must not keep
      // reporting a freshly hydrated package as stale.
      fs.mkdirSync(path.join(pkg, 'samples'), { recursive: true })
      fs.writeFileSync(path.join(pkg, 'samples', 'Retired_procedures_NN.md'), 'sample')
      const withSamples = scanWorkspaceUpgrades(testlab, testlabCatalog)
      assert.strictEqual(
        withSamples.items[0].contentStale,
        undefined,
        'samples/ is excluded from the copy, so it is not drift',
      )
      console.log('✔ a same-version asset change is caught; a matching copy is not')
    } finally {
      if (previousGlobal === undefined) delete process.env.INNFO_GLOBAL_DIR
      else process.env.INNFO_GLOBAL_DIR = previousGlobal
      fs.rmSync(scratch, { recursive: true, force: true })
    }
  })()

  // Issue #1503: the profile install is flat (`<store>/procedures/blueprint.json`, no
  // `V_x-y-z/` folder). The content check matched the folder name against the locked
  // version, so a flat package was never compared and a stale copy passed silently.
  await (async function contentStaleOnFlatInstall() {
    console.log('▶ content stale on a flat (unversioned) install (issue #1503)')
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'lineage-flat-'))
    const globalDir = path.join(scratch, 'global')
    const previousGlobal = process.env.INNFO_GLOBAL_DIR
    process.env.INNFO_GLOBAL_DIR = globalDir
    const sha = (text) => require('crypto').createHash('sha256').update(text).digest('hex')
    const VIEW = 'assets/console-view-procedure.js'
    const manifest = (version) => JSON.stringify({ name: 'procedures', version })

    function buildDomain(name, lockedView) {
      const ws = path.join(scratch, name)
      fs.mkdirSync(path.join(ws, 'models'), { recursive: true })
      const blueprints = path.join(ws, 'specs', 'bluepriNNts')
      fs.mkdirSync(blueprints, { recursive: true })
      fs.writeFileSync(
        path.join(ws, 'models', 'pmbok_NN.md'),
        [
          '---',
          'level: 3',
          'blueprint_version: "V_0-9-0"',
          'parent_spec:',
          '  url: https://example.test/iNNfo/specs/bluepriNNts/procedures/spec_NN.md',
          '---',
          '',
          '# PMBOK',
          '',
        ].join('\n'),
      )
      fs.writeFileSync(
        path.join(blueprints, '.blueprint-lock.json'),
        JSON.stringify({
          blueprints: {
            procedures: {
              version: 'V_0-9-0',
              digests: {
                'blueprint.json': sha(manifest('V_0-9-0')),
                'spec_NN.md': sha('spec'),
                [VIEW]: sha(lockedView),
              },
            },
          },
        }),
      )
      return ws
    }

    const pkg = path.join(globalDir, 'procedures')
    fs.mkdirSync(path.join(pkg, 'assets'), { recursive: true })
    fs.writeFileSync(path.join(pkg, 'blueprint.json'), manifest('V_0-9-0'))
    fs.writeFileSync(path.join(pkg, 'spec_NN.md'), 'spec')
    fs.writeFileSync(path.join(pkg, VIEW), 'new view')

    try {
      const stale = buildDomain('stale', 'old view')
      const staleResult = scanWorkspaceUpgrades(
        stale,
        require('./lineage-audit').loadCatalog(stale, null),
      )
      assert.strictEqual(staleResult.items[0].contentStale, true, 'a flat package is compared')
      assert.match(staleResult.items[0].contentDetail, /console-view-procedure\.js/)

      const fresh = buildDomain('fresh', 'new view')
      const freshResult = scanWorkspaceUpgrades(
        fresh,
        require('./lineage-audit').loadCatalog(fresh, null),
      )
      assert.strictEqual(freshResult.items[0].contentStale, undefined, 'a matching copy is quiet')

      // A flat package at ANOTHER version is a version gap, not same-version drift.
      fs.writeFileSync(path.join(pkg, 'blueprint.json'), manifest('V_0-10-0'))
      const otherVersion = scanWorkspaceUpgrades(
        stale,
        require('./lineage-audit').loadCatalog(stale, null),
      )
      assert.strictEqual(
        otherVersion.items[0].contentStale,
        undefined,
        'a different installed version is not compared as content drift',
      )
      console.log('✔ a flat install is checked for same-version content drift')
    } finally {
      if (previousGlobal === undefined) delete process.env.INNFO_GLOBAL_DIR
      else process.env.INNFO_GLOBAL_DIR = previousGlobal
      fs.rmSync(scratch, { recursive: true, force: true })
    }
  })()

  console.log('All lineage-audit tests passed successfully!\n')
}

runTests().catch((err) => {
  console.error('Test failure:', err)
  process.exit(1)
})
