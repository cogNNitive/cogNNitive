/**
 * skills/nn-preflight/scripts/provenance-link.test.js
 *
 * The CLI half of "one precedence rule, tested once". Two things are pinned here:
 *
 *   1. `scanWorkspaceLineage` accepts a provenance source and delegates the decision to
 *      `classifyAgainstCatalog` — it never decides a status itself;
 *   2. the lock reader resolves a model by its ORIGIN, across both locks, and reports a
 *      lock it cannot read instead of pretending nothing is installed.
 */

const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const { scanWorkspaceLineage } = require('./lineage-audit')
const { readLocks, lockCandidates, provenanceForModel } = /** @type {any} */ (
  require('./lib/provenance-link-repo.generated.cjs')
)

const CATALOG = {
  blueprints: {
    business: {
      name: 'business',
      adopted: 'V_0-2-0',
      versions: [{ blueprint_version: 'V_0-1-0' }, { blueprint_version: 'V_0-2-0' }],
    },
  },
}

const CANON =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts'
const PACKAGES = 'https://packages.example.com/reporting'

/** A workspace with `models/<name>_NN.md` declaring `parent_spec.url`. */
function workspace(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-prov-'))
  fs.mkdirSync(path.join(root, 'models'), { recursive: true })
  for (const [name, url] of Object.entries(files)) {
    fs.writeFileSync(
      path.join(root, 'models', `${name}_NN.md`),
      ['---', 'level: 3', 'parent_spec:', `  url: "${url}"`, '---', '', '# model', ''].join('\n'),
      'utf-8',
    )
  }
  return root
}

function writeLock(dir, blueprints) {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(
    path.join(dir, '.blueprint-lock.json'),
    JSON.stringify({ format_version: 1, blueprints }),
    'utf-8',
  )
}

function cleanup(root) {
  fs.rmSync(root, { recursive: true, force: true })
}

test('without a provenance source the scan is the catalog-only scan it always was', () => {
  const root = workspace({ 'A_V_0-1-0_business': `${CANON}/business/business_V_0-1-0_NN.md` })
  try {
    const scan = scanWorkspaceLineage(root, CATALOG)
    assert.strictEqual(scan.items[0].status, 'upgrade-available')
    // Explicitly passing nothing is the same answer, byte for byte.
    assert.deepStrictEqual(scanWorkspaceLineage(root, CATALOG, undefined), scan)
  } finally {
    cleanup(root)
  }
})

test('a provenance source that returns nothing keeps the catalog answer', () => {
  const root = workspace({ 'A_V_0-1-0_business': `${CANON}/business/business_V_0-1-0_NN.md` })
  try {
    const scan = scanWorkspaceLineage(root, CATALOG, () => undefined)
    assert.strictEqual(scan.items[0].status, 'upgrade-available')
    assert.strictEqual(scan.items[0].pinned, 'V_0-1-0')
  } finally {
    cleanup(root)
  }
})

test('a recorded unit is classified from its own origin, not as unlisted', () => {
  const root = workspace({ 'R_V_0-1-0_reporting': `${PACKAGES}/spec_NN.md` })
  try {
    // Before: the catalog does not carry `reporting`.
    assert.strictEqual(scanWorkspaceLineage(root, CATALOG).items[0].status, 'unlisted')

    const recorded = scanWorkspaceLineage(root, CATALOG, () => ({
      channel: 'third-party-a',
      thirdParty: true,
      installed: 'V_0-1-0',
      published: 'V_0-2-0',
    }))
    assert.strictEqual(recorded.items[0].status, 'upgrade-available')
    assert.strictEqual(recorded.items[0].pinned, 'V_0-1-0')
    assert.strictEqual(recorded.items[0].adopted, 'V_0-2-0')
  } finally {
    cleanup(root)
  }
})

test('the reader finds a workspace lock and a machine lock, most specific first', () => {
  const root = workspace({})
  const machine = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-prov-machine-'))
  try {
    const candidates = lockCandidates({ workspaceDir: root, blueprintsDir: machine })
    assert.deepStrictEqual(
      candidates.map((c) => c.label),
      ['workspace', 'machine'],
    )
    // A workspace bluepriNNts dir that IS the machine dir is read once, not twice.
    assert.deepStrictEqual(
      lockCandidates({
        workspaceDir: root,
        blueprintsDir: path.join(root, 'specs', 'bluepriNNts'),
      }).map((c) => c.label),
      ['workspace'],
    )
  } finally {
    cleanup(root)
    fs.rmSync(machine, { recursive: true, force: true })
  }
})

test('both locks are read and a unit in either resolves by origin', () => {
  const root = workspace({})
  const machine = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-prov-machine-'))
  try {
    writeLock(path.join(root, 'specs', 'bluepriNNts'), {})
    writeLock(machine, {
      reporting: { version: 'V_0-1-0', distribution_url: PACKAGES, digests: {} },
    })
    const locks = readLocks({ workspaceDir: root, blueprintsDir: machine })
    const link = provenanceForModel({
      parentUrl: `${PACKAGES}/spec_NN.md`,
      locks,
      channels: [{ name: 'official', distribution_url: CANON }],
    })
    assert.strictEqual(link.record?.name, 'reporting')
    assert.strictEqual(link.provenance?.installed, 'V_0-1-0')
    // No published version was fetched, so the record adds nothing the catalog cannot use.
    assert.strictEqual(link.provenance?.published, null)
    assert.strictEqual(link.thirdParty, true)
  } finally {
    cleanup(root)
    fs.rmSync(machine, { recursive: true, force: true })
  }
})

test('an unreadable lock is named, never treated as empty', () => {
  const root = workspace({})
  const machine = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-prov-machine-'))
  try {
    fs.mkdirSync(path.join(root, 'specs', 'bluepriNNts'), { recursive: true })
    fs.writeFileSync(
      path.join(root, 'specs', 'bluepriNNts', '.blueprint-lock.json'),
      '{not json',
      'utf-8',
    )
    const locks = readLocks({ workspaceDir: root, blueprintsDir: machine })
    assert.strictEqual(locks[0].ok, false)
    // The reason names the file and what went wrong; it is never just "empty".
    assert.match(String(locks[0].reason), /\.blueprint-lock\.json/)
    assert.match(String(locks[0].reason), /JSON/i)
    // The missing machine lock is simply empty.
    assert.strictEqual(locks[1].ok, true)
    assert.strictEqual(locks[1].byOrigin.size, 0)
  } finally {
    cleanup(root)
    fs.rmSync(machine, { recursive: true, force: true })
  }
})
