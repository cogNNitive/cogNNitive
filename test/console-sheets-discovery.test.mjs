import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { discoverViews, discoverSheets, wrapSheet } from '../scripts/console-views.mjs'

const SHEET = (id, concept) =>
  `registerSheet({ id: ${JSON.stringify(id)}, title: 'T', unit: 'element', ` +
  `concept: ${JSON.stringify(concept)}, order: 1, mount: function () {} })\n`

async function makeDomain(files) {
  const root = await mkdtemp(join(tmpdir(), 'sheets-'))
  const assets = join(root, 'specs', 'bluepriNNts', 'coNNtent', 'assets')
  await mkdir(assets, { recursive: true })
  for (const [name, body] of Object.entries(files)) await writeFile(join(assets, name), body)
  return root
}

describe('sheet discovery (exporter side)', () => {
  it('finds console-sheet-<slug>.js in a bluepriNNt assets folder', async () => {
    const root = await makeDomain({ 'console-sheet-scene.js': SHEET('scene', 'Scene') })
    try {
      const views = await discoverViews({
        domainRoot: root,
        specNames: ['coNNtent'],
        packagesDir: join(root, 'pkgs'),
      })
      const sheets = await discoverSheets({
        domainRoot: root,
        specNames: ['coNNtent'],
        packagesDir: join(root, 'pkgs'),
        views,
      })
      assert.deepEqual(
        sheets.map((s) => [s.id, s.origin, s.source]),
        [['scene', 'bluepriNNt', 'bluepriNNt:coNNtent/assets/console-sheet-scene.js']],
      )
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('drops a sheet whose id a view already took', async () => {
    const root = await makeDomain({
      'console-view-clash.js':
        "registerView({ title: 'T', icon: 'list', order: 1, kind: 'readonly', mount: function () {} })\n",
      'console-sheet-clash.js': SHEET('clash', 'Scene'),
    })
    try {
      const views = await discoverViews({
        domainRoot: root,
        specNames: ['coNNtent'],
        packagesDir: join(root, 'pkgs'),
      })
      const sheets = await discoverSheets({
        domainRoot: root,
        specNames: ['coNNtent'],
        packagesDir: join(root, 'pkgs'),
        views,
      })
      assert.deepEqual(sheets, [])
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('emits a script that binds sheetRegistrar, not viewRegistrar', async () => {
    const root = await makeDomain({ 'console-sheet-scene.js': SHEET('scene', 'Scene') })
    try {
      const views = await discoverViews({
        domainRoot: root,
        specNames: ['coNNtent'],
        packagesDir: join(root, 'pkgs'),
      })
      const [sheet] = await discoverSheets({
        domainRoot: root,
        specNames: ['coNNtent'],
        packagesDir: join(root, 'pkgs'),
        views,
      })
      const html = wrapSheet(sheet)
      assert.match(html, /data-nn-sheet="scene"/)
      assert.match(
        html,
        /nnConsole\.sheetRegistrar\("scene", "bluepriNNt:coNNtent\/assets\/console-sheet-scene\.js"\)/,
      )
      assert.doesNotMatch(html, /viewRegistrar/)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
