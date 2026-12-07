#!/usr/bin/env node

/**
 * skills/nn-update/scripts/apply-update-plan.test.js
 *
 * Unit tests for apply-update-plan.js (distributed-storage S4b.2).
 * Plain node, matching the sibling skill tests.
 */

const fs = require('fs')
const os = require('os')
const path = require('path')
const assert = require('assert')
const {
  applyUpdatePlan,
  checkExtensionCompatibility,
  reconcileContent,
} = require('./apply-update-plan')
const upgrade = require('../../nn-preflight/scripts/lineage-audit')

const CATALOG = {
  blueprints: {
    TestLab: {
      name: 'TestLab',
      adopted: 'V_0-15-0',
      versions: [{ blueprint_version: 'V_0-14-1' }, { blueprint_version: 'V_0-15-0' }],
    },
  },
}

const URL_OLD = 'https://x/main/iNNfo/specs/bluepriNNts/TestLab/TestLab_V_0-14-1_NN.md'

/**
 * A domaiNN with `count` Videos of one Series, all pinned at `version`.
 * `dryRun` backups are written next to the temp dir, never inside the workspace.
 */
function buildDomain(count, version = 'V_0-14-1') {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'apply-plan-'))
  for (let i = 0; i < count; i++) {
    const slug = `v${String(i).padStart(2, '0')}`
    const dir = path.join(ws, 'series', 'villa', 'assets', slug)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(
      path.join(dir, `${slug}_TestLab_NN.md`),
      [
        '---',
        'level: 3',
        `title: "Video ${i}"`,
        'parent_spec:',
        `  name: "TestLab_${version}"`,
        `  url: "${URL_OLD.replace('V_0-14-1', version)}"`,
        '---',
        '',
        '# NN Video',
        '',
        `## NN Video: ${slug}`,
        '',
      ].join('\n'),
      'utf-8',
    )
  }
  return ws
}

const readAll = (ws) => {
  const out = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('_NN.md')) out.push([full, fs.readFileSync(full, 'utf-8')])
    }
  }
  walk(ws)
  return out
}

function runTests() {
  console.log('Running apply-update-plan unit tests...')

  // Test 1: reconcileContent rewrites only the pin
  {
    const before = [
      '---',
      'level: 3',
      'title: "Video 0"',
      'parent_spec:',
      '  name: "TestLab_V_0-14-1"',
      `  url: "${URL_OLD}"`,
      '---',
      '',
      '## NN Video: v00',
      '',
    ].join('\n')
    const after = reconcileContent(before, 'TestLab', 'V_0-15-0')
    assert.ok(after.includes('name: "TestLab_V_0-15-0"'), after)
    assert.ok(after.includes('TestLab_V_0-15-0_NN.md'), after)
    assert.ok(after.includes('## NN Video: v00'), 'the body is untouched')
    assert.ok(after.includes('title: "Video 0"'), 'the title is untouched')
    console.log('✔ reconcileContent rewrites the pin and nothing else')
  }

  // Test 2: no consent, no writes
  {
    const ws = buildDomain(3)
    try {
      const plan = upgrade.planUpgrade(ws, CATALOG)
      const before = readAll(ws)
      const result = applyUpdatePlan({ workspaceDir: ws, catalog: CATALOG, plan })
      assert.strictEqual(result.ok, false)
      assert.strictEqual(result.code, 'CONSENT_REQUIRED')
      assert.strictEqual(result.models, 3, 'the refusal states the model count')
      assert.deepStrictEqual(readAll(ws), before, 'no file is written before consent')
      console.log('✔ nothing is written before consent, and consent names the count')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test 3: a stale plan aborts with no writes
  {
    const ws = buildDomain(3)
    try {
      const plan = upgrade.planUpgrade(ws, CATALOG)
      // A model added between planning and applying.
      const extra = path.join(ws, 'series', 'villa', 'assets', 'v99')
      fs.mkdirSync(extra, { recursive: true })
      fs.writeFileSync(
        path.join(extra, 'v99_TestLab_NN.md'),
        fs.readFileSync(
          path.join(ws, 'series', 'villa', 'assets', 'v00', 'v00_TestLab_NN.md'),
          'utf-8',
        ),
        'utf-8',
      )
      const result = applyUpdatePlan({
        workspaceDir: ws,
        catalog: CATALOG,
        plan,
        consent: true,
      })
      assert.strictEqual(result.ok, false)
      assert.strictEqual(result.code, 'PLAN_STALE')
      assert.ok(
        readAll(ws).every(([, content]) => content.includes('V_0-14-1')),
        'no write happened',
      )
      console.log('✔ a plan the workspace outgrew aborts before writing')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
    }
  }

  // Test 4: 24 instances repin together, and the mapping is asked ONCE
  {
    const ws = buildDomain(24)
    const backupTarget = path.join(os.tmpdir(), `apply-plan-backup-${process.pid}`)
    try {
      const plan = upgrade.planUpgrade(ws, CATALOG)
      assert.strictEqual(plan.units[0].count, 24)
      let asked = 0
      const result = applyUpdatePlan({
        workspaceDir: ws,
        catalog: CATALOG,
        plan,
        consent: true,
        backupTarget,
        concepts: ['Video'],
        onMapping: (concepts) => {
          asked++
          assert.deepStrictEqual(concepts, ['Video'])
          return { Video: 'Clip' }
        },
      })
      assert.strictEqual(result.ok, true, JSON.stringify(result))
      assert.strictEqual(result.written, 24)
      assert.strictEqual(asked, 1, 'one mapping question for the whole unit')
      const contents = readAll(ws)
      assert.strictEqual(contents.length, 24)
      assert.ok(
        contents.every(([, c]) => c.includes('TestLab_V_0-15-0')),
        'every pin moved',
      )
      assert.ok(
        contents.every(([, c]) => c.includes('## NN Clip:')),
        'the one answer reached all 24',
      )
      assert.ok(
        fs.existsSync(path.join(backupTarget, 'manifest.sha256')),
        'a backup precedes the writes',
      )
      console.log('✔ 24 instances repin as one unit and the mapping is asked once')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
      fs.rmSync(backupTarget, { recursive: true, force: true })
    }
  }

  // Test 5: all-or-none - one failing member restores all 24 and names it
  {
    const ws = buildDomain(24)
    const backupTarget = path.join(os.tmpdir(), `apply-plan-backup-fail-${process.pid}`)
    try {
      const plan = upgrade.planUpgrade(ws, CATALOG)
      const before = readAll(ws)
      const failingRel = 'series/villa/assets/v13/v13_TestLab_NN.md'
      const result = applyUpdatePlan({
        workspaceDir: ws,
        catalog: CATALOG,
        plan,
        consent: true,
        backupTarget,
        validate: (abs) => {
          if (abs.endsWith(path.join('v13', 'v13_TestLab_NN.md'))) return false
          return true
        },
      })
      assert.strictEqual(result.ok, false)
      assert.strictEqual(result.code, 'UNIT_REVALIDATION_FAILED')
      assert.strictEqual(result.rolledBack, 24, 'every member is restored, not just the unit')
      assert.strictEqual(result.failing.length, 1)
      assert.ok(result.failing[0].path.includes(failingRel), JSON.stringify(result.failing))
      assert.deepStrictEqual(
        readAll(ws),
        before,
        'the workspace is byte-identical after the rollback',
      )
      console.log('✔ one member failing re-validation restores all 24 and names the failing model')
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
      fs.rmSync(backupTarget, { recursive: true, force: true })
    }
  }

  // Test 6: Concept Extension rule 5 — differing upstream decade blocks with EXTENSION_FIELD_COLLISION
  // and two resolutions; identical upstream decade merges with EXTENSION_FIELD_REDUNDANT (info)
  {
    const ws = buildDomain(2)
    const backupTarget = path.join(os.tmpdir(), `apply-plan-backup-ext-${process.pid}`)
    try {
      const bandsV1 = [
        '---',
        'level: 2',
        'title: "Bands"',
        'blueprint_name: "bands"',
        'blueprint_version: "V_0-1-0"',
        '---',
        '',
        '# NN Concept Definition',
        '## NN Concept Definition: Band',
        'type:: list',
        '',
        '# NN Field Definition',
        '## NN Field Definition: name',
        'concept:: Band',
        'type:: string',
        '',
      ].join('\n')
      const rockBands = [
        '---',
        'level: 2',
        'title: "Rock Bands"',
        'blueprint_name: "rock-bands"',
        'blueprint_version: "V_0-1-0"',
        'includes:',
        '  - name: "bands"',
        '    url: "specs/bluepriNNts/bands/spec_NN.md"',
        '---',
        '',
        '# NN Concept Extension',
        '## NN Concept Extension: Band',
        'slug:: band',
        '',
        '# NN Field Definition',
        '## NN Field Definition: decade',
        'concept:: Band',
        'type:: number',
        '',
      ].join('\n')

      fs.mkdirSync(path.join(ws, 'specs', 'bluepriNNts', 'bands'), { recursive: true })
      fs.mkdirSync(path.join(ws, 'specs', 'bluepriNNts', 'rock-bands'), { recursive: true })
      fs.writeFileSync(path.join(ws, 'specs', 'bluepriNNts', 'bands', 'spec_NN.md'), bandsV1)
      fs.writeFileSync(path.join(ws, 'specs', 'bluepriNNts', 'rock-bands', 'spec_NN.md'), rockBands)

      // 6a: upstream adds differing `decade` (select vs number) -> ERROR with two resolutions
      const bandsV2Different =
        bandsV1 +
        '\n## NN Field Definition: decade\nconcept:: Band\ntype:: select\noptions:: [60s, 70s, 80s]\n'
      const plan = upgrade.planUpgrade(ws, CATALOG)
      const before = readAll(ws)
      const colResult = applyUpdatePlan({
        workspaceDir: ws,
        catalog: CATALOG,
        plan,
        consent: true,
        backupTarget,
        upstreamSpecs: { bands: bandsV2Different },
      })
      assert.strictEqual(colResult.ok, false)
      assert.strictEqual(colResult.code, 'EXTENSION_FIELD_COLLISION')
      assert.strictEqual(colResult.written, 0)
      assert.strictEqual(colResult.collisions.length, 1)
      const col = colResult.collisions[0]
      assert.ok(col.message.includes('decade'), col.message)
      assert.ok(col.message.includes('Bands'), col.message)
      assert.ok(col.message.includes('Rock Bands'), col.message)
      assert.strictEqual(col.meta.resolutions.length, 2)
      assert.deepStrictEqual(readAll(ws), before, 'collision aborts with zero writes')

      // 6b: upstream adds identical `decade` (number) -> merges, 0 errors, info EXTENSION_FIELD_REDUNDANT
      const bandsV2Identical =
        bandsV1 + '\n## NN Field Definition: decade\nconcept:: Band\ntype:: number\n'
      const redCheck = checkExtensionCompatibility(ws, { bands: bandsV2Identical })
      assert.strictEqual(redCheck.ok, true)
      assert.strictEqual(redCheck.collisions.length, 0)
      assert.strictEqual(redCheck.redundant.length, 1)
      assert.strictEqual(redCheck.redundant[0].severity, 'info')
      assert.strictEqual(redCheck.redundant[0].code, 'EXTENSION_FIELD_REDUNDANT')
      assert.ok(redCheck.redundant[0].message.includes('decade'))
      assert.ok(redCheck.redundant[0].message.includes('Rock Bands'))

      const dryResult = applyUpdatePlan({
        workspaceDir: ws,
        catalog: CATALOG,
        plan,
        consent: true,
        dryRun: true,
        upstreamSpecs: { bands: bandsV2Identical },
      })
      assert.strictEqual(dryResult.ok, true)
      assert.strictEqual(dryResult.redundant.length, 1)
      console.log(
        '✔ Concept Extension rule 5 reports EXTENSION_FIELD_COLLISION and EXTENSION_FIELD_REDUNDANT',
      )
    } finally {
      fs.rmSync(ws, { recursive: true, force: true })
      fs.rmSync(backupTarget, { recursive: true, force: true })
    }
  }

  console.log('All apply-upgrade-plan tests passed successfully!\n')
}

runTests()
