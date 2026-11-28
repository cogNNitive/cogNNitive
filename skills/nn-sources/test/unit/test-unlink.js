const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { unlinkSource } = require('../../scripts/lib/unlink')

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'nn-unlink-'))
}

function put(root, rel, text = 'x\n') {
  const abs = path.join(root, rel)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, text, 'utf8')
}

const exists = (root, rel) => fs.existsSync(path.join(root, rel))

/** A domaiNN with short and long stems, a family, sidecars and assets. */
function fixture() {
  const root = tmp()
  for (const rel of [
    'sources/import/a.md',
    'sources/import/a.md_sidecar_NN.md',
    'sources/import/a_20261128T000000Z.md',
    'sources/import/a_20261128T000000Z.md_sidecar_NN.md',
    'sources/import/ab.md',
    'sources/import/ab.md_sidecar_NN.md',
    'sources/import/sub/a.md',
    'sources/import/sub/a.md_sidecar_NN.md',
    'sources/import/report.pdf',
    'sources/import/report.pdf_sidecar_NN.md',
    'sources/conversations/a/notes.md',
    'assets/a.png',
    'assets/banner.png',
  ]) {
    put(root, rel)
  }
  return root
}

async function run() {
  let passed = 0
  let failed = 0

  function it(desc, fn) {
    const root = fixture()
    try {
      fn(root)
      console.log(`  PASS: ${desc}`)
      passed++
    } catch (err) {
      console.error(`  FAIL: ${desc}`)
      console.error(err)
      failed++
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  }

  console.log('\n--- test-unlink ---')

  it('--unlink .md deletes nothing and is refused', (root) => {
    const res = unlinkSource(root, '.md', { yes: true })
    assert.deepStrictEqual(res.deleted, [])
    assert.ok(res.error, 'an empty stem is refused with a message')
    assert.ok(exists(root, 'assets/banner.png'), 'assets/ is untouched')
    assert.ok(exists(root, 'sources/import/a.md'))
  })

  it('an empty target is refused', (root) => {
    for (const target of ['', '   ', undefined, true]) {
      const res = unlinkSource(root, target, { yes: true })
      assert.deepStrictEqual(res.deleted, [])
      assert.ok(res.error, `target ${JSON.stringify(target)} is refused`)
    }
  })

  it('the exact path of a short stem deletes only that source, its sidecar and its family members', (root) => {
    const res = unlinkSource(root, 'sources/import/a.md', { yes: true })
    assert.strictEqual(res.error, undefined, res.error)
    assert.deepStrictEqual(res.deleted.slice().sort(), [
      'sources/import/a.md',
      'sources/import/a.md_sidecar_NN.md',
      'sources/import/a_20261128T000000Z.md',
      'sources/import/a_20261128T000000Z.md_sidecar_NN.md',
    ])
    for (const kept of [
      'sources/import/ab.md',
      'sources/import/ab.md_sidecar_NN.md',
      'sources/import/sub/a.md',
      'sources/import/sub/a.md_sidecar_NN.md',
      'sources/conversations/a/notes.md',
      'assets/a.png',
    ]) {
      assert.ok(exists(root, kept), `${kept} survives`)
    }
  })

  it('without --yes it is a dry run that lists what would be deleted', (root) => {
    const res = unlinkSource(root, 'sources/import/report.pdf', {})
    assert.deepStrictEqual(res.deleted, [])
    assert.deepStrictEqual(res.matches, [
      'sources/import/report.pdf',
      'sources/import/report.pdf_sidecar_NN.md',
    ])
    assert.ok(exists(root, 'sources/import/report.pdf'))
    assert.ok(exists(root, 'sources/import/report.pdf_sidecar_NN.md'))
  })

  it('the exact delete removes the sidecar', (root) => {
    const res = unlinkSource(root, 'sources/import/report.pdf', { yes: true })
    assert.deepStrictEqual(res.deleted, [
      'sources/import/report.pdf',
      'sources/import/report.pdf_sidecar_NN.md',
    ])
    assert.ok(!exists(root, 'sources/import/report.pdf'))
    assert.ok(!exists(root, 'sources/import/report.pdf_sidecar_NN.md'))
  })

  it('a source id that matches exactly one family is accepted', (root) => {
    const res = unlinkSource(root, 'report.pdf', { yes: true })
    assert.strictEqual(res.error, undefined, res.error)
    assert.deepStrictEqual(res.deleted, [
      'sources/import/report.pdf',
      'sources/import/report.pdf_sidecar_NN.md',
    ])
  })

  it('an ambiguous source id is refused and deletes nothing', (root) => {
    const res = unlinkSource(root, 'a.md', { yes: true })
    assert.deepStrictEqual(res.deleted, [])
    assert.ok(/ambiguous/i.test(res.error || ''), res.error)
    assert.ok(exists(root, 'sources/import/a.md') && exists(root, 'sources/import/sub/a.md'))
  })

  it('a directory named like the stem is never removed', (root) => {
    const res = unlinkSource(root, 'sources/conversations/a', { yes: true })
    assert.deepStrictEqual(res.deleted, [])
    assert.ok(res.error)
    assert.ok(exists(root, 'sources/conversations/a/notes.md'))
  })

  it('a path outside sources/import or sources/conversations is refused', (root) => {
    for (const target of ['assets/a.png', 'sources/import/../../assets/a.png', '../x.md']) {
      const res = unlinkSource(root, target, { yes: true })
      assert.deepStrictEqual(res.deleted, [], target)
      assert.ok(res.error, target)
    }
    assert.ok(exists(root, 'assets/a.png'))
  })

  return { passed, failed }
}

module.exports = { run }
