/**
 * scripts/lib/blueprint-layout.test.js
 *
 * S6: the old per-version layout `<name>/V_x-y-z/` becomes the current one, `<name>/spec_NN.md`,
 * without deleting anything the maintainer could still need.
 */

const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const { migrateBlueprintLayout, LEGACY_DIR } = require('./blueprint-layout.js')
const { recordProvenance } = require('./blueprint-provenance.js')

/** A `<root>/specs/bluepriNNts` tree, the shape a domaiNN keeps. */
function domain() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-layout-'))
  const blueprintsDir = path.join(root, 'specs', 'bluepriNNts')
  fs.mkdirSync(blueprintsDir, { recursive: true })
  return { root, blueprintsDir, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) }
}

function write(file, body = 'x') {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, body)
}

test('a per-version unit is flattened onto its highest version, older ones kept aside', () => {
  const d = domain()
  try {
    const unit = path.join(d.blueprintsDir, 'coNNtent')
    write(path.join(unit, 'V_0-32-6', 'spec_NN.md'), 'old')
    write(path.join(unit, 'V_0-35-0', 'spec_NN.md'), 'new')
    write(path.join(unit, 'V_0-35-0', 'procedures', 'p.md'), 'proc')

    const result = migrateBlueprintLayout(d.blueprintsDir)

    assert.deepStrictEqual(
      result.migrated.map((m) => [m.name, m.version]),
      [['coNNtent', 'V_0-35-0']],
    )
    assert.strictEqual(fs.readFileSync(path.join(unit, 'spec_NN.md'), 'utf8'), 'new')
    assert.strictEqual(fs.readFileSync(path.join(unit, 'procedures', 'p.md'), 'utf8'), 'proc')
    assert.ok(!fs.existsSync(path.join(unit, 'V_0-35-0')), 'the chosen version dir is emptied away')
    assert.ok(!fs.existsSync(path.join(unit, 'V_0-32-6')), 'no version dir stays inside the unit')
    // Nothing is deleted: the superseded version waits outside the unit.
    assert.strictEqual(
      fs.readFileSync(
        path.join(d.blueprintsDir, LEGACY_DIR, 'coNNtent', 'V_0-32-6', 'spec_NN.md'),
        'utf8',
      ),
      'old',
    )
  } finally {
    d.cleanup()
  }
})

test('a unit that is already flat, or that the lock manages, is left alone', () => {
  const d = domain()
  try {
    write(path.join(d.blueprintsDir, 'flat', 'spec_NN.md'), 'flat')
    write(path.join(d.blueprintsDir, 'flat', 'V_0-1-0', 'spec_NN.md'), 'both')
    write(path.join(d.blueprintsDir, 'locked', 'V_0-1-0', 'spec_NN.md'), 'locked')
    recordProvenance(d.blueprintsDir, 'locked', { version: 'V_0-1-0', digests: {} })

    const result = migrateBlueprintLayout(d.blueprintsDir)

    assert.deepStrictEqual(result.migrated, [])
    assert.deepStrictEqual(result.skipped.map((s) => s.name).sort(), ['flat', 'locked'])
    assert.ok(fs.existsSync(path.join(d.blueprintsDir, 'locked', 'V_0-1-0', 'spec_NN.md')))
    assert.ok(fs.existsSync(path.join(d.blueprintsDir, 'flat', 'V_0-1-0', 'spec_NN.md')))
  } finally {
    d.cleanup()
  }
})

test('defiNNition and iNNfo are ancestor specs, not blueprints: they move to specs/', () => {
  const d = domain()
  try {
    write(
      path.join(d.blueprintsDir, 'iNNfo', 'V_0-10-0', 'spec_NN.md'),
      '---\nspec_version: "V_0-10-0"\nlevel: 1\n---\n',
    )
    write(
      path.join(d.blueprintsDir, 'defiNNition', 'spec_NN.md'),
      '---\nspec_version: "V_0-1-0"\nlevel: 0\n---\n',
    )

    const result = migrateBlueprintLayout(d.blueprintsDir)

    const specs = path.join(d.root, 'specs')
    assert.ok(fs.existsSync(path.join(specs, 'iNNfo_V_0-10-0_NN.md')))
    assert.ok(fs.existsSync(path.join(specs, 'defiNNition_V_0-1-0_NN.md')))
    assert.ok(!fs.existsSync(path.join(d.blueprintsDir, 'iNNfo')))
    assert.ok(!fs.existsSync(path.join(d.blueprintsDir, 'defiNNition')))
    assert.deepStrictEqual(result.ancestors.map((a) => a.file).sort(), [
      'defiNNition_V_0-1-0_NN.md',
      'iNNfo_V_0-10-0_NN.md',
    ])
    assert.ok(fs.existsSync(path.join(d.blueprintsDir, LEGACY_DIR, 'iNNfo')))
  } finally {
    d.cleanup()
  }
})

test('a second run changes nothing, and a missing directory is not an error', () => {
  const d = domain()
  try {
    write(path.join(d.blueprintsDir, 'coNNtent', 'V_0-35-0', 'spec_NN.md'), 'new')
    migrateBlueprintLayout(d.blueprintsDir)
    const again = migrateBlueprintLayout(d.blueprintsDir)
    assert.deepStrictEqual([again.migrated, again.ancestors], [[], []])
    assert.deepStrictEqual(migrateBlueprintLayout(path.join(d.root, 'nowhere')).migrated, [])
  } finally {
    d.cleanup()
  }
})
