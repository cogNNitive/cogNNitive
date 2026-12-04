import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { consoleDir } from './helpers/console-boot.mjs'
import { fakeDir } from './helpers/fake-fs.mjs'

const nnApps = createRequire(import.meta.url)(join(consoleDir, 'nn-apps.js'))
const appDir = join(consoleDir, '..', 'apps-demo', 'apps', 'file-lister')
const manifest = {
  ...JSON.parse(readFileSync(join(appDir, 'app.json'), 'utf8')),
  codeHash: 'a'.repeat(64),
}
const viewCode = readFileSync(join(appDir, 'view.js'), 'utf8')

async function until(cond, ms = 2000) {
  const end = Date.now() + ms
  while (!cond() && Date.now() < end) await new Promise((r) => setTimeout(r, 5))
  assert.ok(cond(), 'condition met in time')
}

/** Mounts the demo view against the real `ctx.app` contract and a fake domaiNN folder. */
function mount({ root, permission = 'granted' }) {
  let def
  new Function('registerView', viewCode)((d) => (def = d))
  const dom = new JSDOM('<div id="panel"></div>')
  const doc = dom.window.document
  const services = nnApps.createServices({
    manifest,
    workspaceId: 'ws-1',
    writer: {
      restore: async () => root,
      connect: async () => {
        connected = true
        return { ok: true, handle: root }
      },
    },
    ensurePermission: async () => (root ? root._state.permission : permission),
  })
  let connected = false
  def.mount({ doc, container: doc.getElementById('panel'), app: services })
  const $ = (role) => doc.querySelector(`[data-role="${role}"]`)
  const ready = () => until(() => $('folder-select').value !== '')
  return { def, doc, $, ready, wasConnected: () => connected }
}

describe('file-lister demo app', () => {
  it('declares a console view with the fields a view needs', () => {
    let def
    new Function('registerView', viewCode)((d) => (def = d))
    assert.equal(def.kind, 'readonly')
    assert.equal(typeof def.mount, 'function')
    assert.ok(def.title && def.icon)
  })

  it('shows the configured folder, defaulting to the manifest value', async () => {
    const { $, ready } = mount({ root: fakeDir({ sources: {} }) })
    await until(() => $('folder').value === 'sources')
  })

  it('scans the folder recursively and lists name, size and last modified', async () => {
    const root = fakeDir({
      sources: { 'a.md': 'hello', import: { 'b.csv': 'x,y\n1,2\n' } },
    })
    const { $, ready } = mount({ root })
    await ready()
    $('scan').click()
    await until(() => $('results').querySelectorAll('tbody tr').length === 2)
    const rows = [...$('results').querySelectorAll('tbody tr')].map((tr) =>
      [...tr.children].map((td) => td.textContent),
    )
    assert.deepEqual(rows.map((r) => r[0]).sort(), ['a.md', 'import/b.csv'])
    const a = rows.find((r) => r[0] === 'a.md')
    assert.equal(a[1], '5 B')
    assert.match(a[2], /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)
    assert.match($('status').textContent, /2 files found/)
  })

  it('says so when the folder is empty', async () => {
    const { $, ready } = mount({ root: fakeDir({ sources: {} }) })
    await ready()
    $('scan').click()
    await until(() => /holds no files/.test($('status').textContent))
  })

  it('says exactly what to click when nothing is authorized', async () => {
    const { $ } = mount({ root: null })
    await until(() => /Nothing is authorized yet/.test($('status').textContent))
    assert.match($('status').textContent, /"Add folder…"/)
    assert.match($('status').textContent, /"Connect domaiNN folder"/)
    $('scan').click()
    await until(() => /Nothing is authorized yet/.test($('status').textContent))
    assert.equal($('folder-select').options.length, 0)
  })

  it('shows the permission-denied state', async () => {
    const { $, ready } = mount({ root: fakeDir({ sources: {} }, { permission: 'denied' }) })
    await ready()
    $('scan').click()
    await until(() => /was not granted/.test($('status').textContent))
    assert.equal($('results').textContent, '')
  })

  it('shows the folder-not-found state', async () => {
    const { $, ready } = mount({ root: fakeDir({}) })
    await ready()
    $('scan').click()
    await until(() => /Folder not found: sources/.test($('status').textContent))
  })

  it('refuses a configured path that escapes the domaiNN folder', async () => {
    const root = fakeDir({
      apps: { 'file-lister': { 'config.json': JSON.stringify({ folder: '../outside' }) } },
    })
    const { $, ready } = mount({ root })
    await ready()
    $('scan').click()
    await until(() => /relative to the domaiNN folder/.test($('status').textContent))
  })

  it('saves the folder to apps/file-lister/config.json', async () => {
    const root = fakeDir({ docs: {} })
    const { $, ready } = mount({ root })
    $('folder').value = 'docs'
    $('save').click()
    await until(() => /Saved/.test($('status').textContent))
    assert.deepEqual(JSON.parse(root._entries.apps['file-lister']['config.json']), {
      folder: 'docs',
    })
    await ready()
    $('scan').click()
    await until(() => /holds no files/.test($('status').textContent))
  })

  it('does not save an invalid folder', async () => {
    const root = fakeDir({})
    const { $, ready } = mount({ root })
    $('folder').value = '/etc'
    $('save').click()
    await until(() => /relative to the domaiNN folder/.test($('status').textContent))
    assert.deepEqual(root._entries, {})
  })
})
