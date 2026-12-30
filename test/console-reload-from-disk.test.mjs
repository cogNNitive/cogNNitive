/**
 * test/console-reload-from-disk.test.mjs
 *
 * "Reload from disk" re-reads domaiNN_console.html from the connected domaiNN folder and
 * restarts the console on it without reopening the page; the folder panel in the Send menu
 * shows, connects, re-authorizes and disconnects that folder. Directories, the handle store
 * and the picker are fakes; the console runtime, nn-fsa and nn-apps are real.
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'

import { nnConsole, consoleDir, bootConsole, addCommentDraft } from './helpers/console-boot.mjs'
import { modelSlotMarkup } from './helpers/console-slots.mjs'
import { fakeDir } from './helpers/fake-fs.mjs'

const require = createRequire(import.meta.url)
const nnFsa = require(join(consoleDir, 'nn-fsa.js'))
const nnApps = require(join(consoleDir, 'nn-apps.js'))

const tick = () => new Promise((resolve) => setTimeout(resolve, 10))
const SCHEMA = { concepts: [{ name: 'Fleet' }] }

const modelOf = (names) => ({
  meta: { title: 'Ghosts', modelId: 'ghosts', modelVersion: 'V_1-0-0', workspaceId: 'ws-1' },
  elements: names.map((name) => ({
    id: name.toLowerCase(),
    concept: 'Fleet',
    name,
    description: name + '.',
    fields: {},
    hash: '0123456789abcdef',
  })),
  matrices: [],
})

// The file `regenerate_console` writes: the data slots plus whatever `extra` adds.
const diskPage = ({ model, schema = SCHEMA, config, viewData, extra = '' }) =>
  `<!doctype html><html><head></head><body>
<script type="application/json" id="nn-config">${JSON.stringify(config || { needs: ['feedback-export'] })}</script>
<script type="application/json" id="nn-schema">${JSON.stringify(schema)}</script>
${modelSlotMarkup(model)}
${viewData ? `<script type="application/json" id="nn-view-data">${JSON.stringify(viewData)}</script>` : ''}
${extra}</body></html>`

const memoryStore = () => {
  const map = new Map()
  return {
    map,
    get: async (k) => map.get(k) || null,
    set: async (k, v) => void map.set(k, v),
    remove: async (k) => void map.delete(k),
  }
}

// A console booted on the "old" model with a connected folder whose disk holds `page`.
function setup({ page, handleOpts = {}, files, connected = true } = {}) {
  const store = memoryStore()
  const folder = fakeDir(files || (page === undefined ? {} : { 'domaiNN_console.html': page }), {
    name: 'my-domain',
    ...handleOpts,
  })
  if (connected) store.map.set('ws-1', folder)
  const picks = { next: folder, calls: 0 }
  const booted = bootConsole({
    model: modelOf(['Ecto-1']),
    schema: SCHEMA,
    before(document) {
      const win = document.defaultView
      win.nnFsa = { ...nnFsa, createIndexedDbStore: () => store }
      win.showDirectoryPicker = async () => {
        picks.calls += 1
        return picks.next
      }
    },
  })
  const document = booted.document
  return {
    ...booted,
    store,
    folder,
    picks,
    win: document.defaultView,
    state: () => document.__nnConsoleState,
    toast: () => document.querySelector('[data-nn="toast"]')?.textContent || '',
    slot: (id) => document.getElementById(id)?.textContent || '',
    reload: () => nnConsole.reloadFromDisk(document, document.__nnConsoleState),
  }
}

const elementIds = (s) => s.state().elements.map((e) => e.id)

describe('reloadFromDisk', () => {
  it('replaces every slot the boot reads and shows the new model', async () => {
    const newSchema = { concepts: [{ name: 'Fleet' }, { name: 'Gadget' }] }
    const s = setup({
      page: diskPage({
        model: modelOf(['Ecto-1', 'Ecto-2']),
        schema: newSchema,
        config: { needs: ['feedback-export'], marker: 'new-config' },
        viewData: { files: { total: 7 } },
      }),
    })
    assert.deepEqual(elementIds(s), ['ecto-1'])
    const result = await s.reload()
    assert.equal(result.ok, true)
    assert.equal(result.elements, 2)
    assert.deepEqual(elementIds(s), ['ecto-1', 'ecto-2'], 'the new element is in the state')
    assert.match(s.slot('nn-schema'), /Gadget/)
    assert.match(s.slot('nn-config'), /new-config/)
    assert.match(s.slot('nn-view-data'), /"total":7/)
    assert.match(s.toast(), /Reloaded from disk: 2 elements\./)
    assert.equal(result.codeChanged, false)
  })

  it('restores the previous slots and boots them again when the new boot throws', async () => {
    const s = setup({
      page: diskPage({
        model: modelOf(['Ecto-1', 'Ecto-2']),
        config: { needs: ['feedback-export'], marker: 'new-config' },
        viewData: { files: { total: 7 } },
      }),
    })
    addCommentDraft(s.document)
    const oldSchema = s.slot('nn-schema')
    const oldConfig = s.slot('nn-config')
    assert.equal(s.document.getElementById('nn-view-data'), null)
    // The boot of the new data throws once (the page's window refuses a listener); the
    // restore boot that follows must work.
    const win = s.win
    const add = win.addEventListener.bind(win)
    let armed = true
    win.addEventListener = (type, ...rest) => {
      if (armed && type === 'visibilitychange') {
        armed = false
        throw new Error('boom')
      }
      return add(type, ...rest)
    }
    const result = await s.reload()
    assert.equal(result.ok, false)
    assert.equal(result.reason, 'boot-failed')
    assert.equal(s.slot('nn-schema'), oldSchema)
    assert.equal(s.slot('nn-config'), oldConfig)
    assert.equal(
      s.document.getElementById('nn-view-data'),
      null,
      'a slot the page lacked is removed again',
    )
    assert.deepEqual(elementIds(s), ['ecto-1'], 'the previous model is live again')
    assert.equal(s.state().store.drafts().length, 1, 'the drafts are still there')
    assert.match(result.message, /previous|kept|restored/i)
  })

  it('keeps the pending drafts, in storage and in the nn-drafts slot', async () => {
    const s = setup({ page: diskPage({ model: modelOf(['Ecto-1', 'Ecto-2']) }) })
    addCommentDraft(s.document)
    const before = s.state().store.drafts()
    assert.equal(before.length, 1)
    const result = await s.reload()
    assert.equal(result.ok, true)
    const after = s.state().store.drafts()
    assert.deepEqual(
      after.map((d) => d.id),
      before.map((d) => d.id),
    )
    assert.match(s.slot('nn-drafts'), new RegExp(before[0].id))
    assert.match(s.document.querySelector('[data-nn="export-menu"]').textContent, /Copy 1 change/)
  })

  it('keeps the search text and the reviewer name', async () => {
    const s = setup({ page: diskPage({ model: modelOf(['Ecto-1', 'Ecto-2']) }) })
    nnConsole.setReviewerName('Egon')
    s.document.getElementById('nn-search').value = 'ecto'
    const result = await s.reload()
    assert.equal(result.ok, true)
    assert.equal(s.document.getElementById('nn-search').value, 'ecto')
    assert.equal(nnConsole.getReviewerName(), 'Egon')
  })

  it('says the file carries newer console code and does not load it', async () => {
    const s = setup({
      page: diskPage({
        model: modelOf(['Ecto-1']),
        extra: '<script>window.__newCode = true</script>',
      }),
    })
    const result = await s.reload()
    assert.equal(result.ok, true)
    assert.equal(result.codeChanged, true)
    assert.equal(s.win.__newCode, undefined, 'a reload swaps data, never code')
    assert.match(s.toast(), /newer console code: reopen it/)
    // The panel keeps the hint after the toast is gone.
    const panel = nnConsole.buildFolderPanel(s.document, s.state(), { win: s.win, store: s.store })
    await tick()
    assert.match(panel.textContent, /Reopen it to use that code/)
  })

  it('does not report new code when only the data changed', async () => {
    const s = setup({ page: diskPage({ model: modelOf(['Ecto-1', 'Ecto-2']) }) })
    assert.equal((await s.reload()).codeChanged, false)
  })

  describe('failures keep the page and the drafts as they were', () => {
    const assertUntouched = (s, drafts) => {
      assert.deepEqual(elementIds(s), ['ecto-1'])
      assert.equal(s.state().store.drafts().length, drafts)
      assert.doesNotMatch(s.slot('nn-schema'), /Gadget/)
    }

    it('no connected folder', async () => {
      const s = setup({ connected: false })
      addCommentDraft(s.document)
      const result = await s.reload()
      assert.equal(result.reason, 'no-folder')
      assert.match(s.toast(), /connect it first/)
      assertUntouched(s, 1)
    })

    it('the file is missing', async () => {
      const s = setup({ files: {} })
      addCommentDraft(s.document)
      const result = await s.reload()
      assert.equal(result.reason, 'not-found')
      assert.match(s.toast(), /domaiNN_console\.html is not in the connected folder/)
      assertUntouched(s, 1)
    })

    it('the browser refuses permission', async () => {
      const s = setup({
        page: diskPage({ model: modelOf(['Ecto-1']) }),
        handleOpts: { permission: 'prompt', requestResult: 'denied' },
      })
      addCommentDraft(s.document)
      const result = await s.reload()
      assert.equal(result.reason, 'permission-denied')
      assert.match(s.toast(), /did not give access/)
      assertUntouched(s, 1)
    })

    it('the file is not a console', async () => {
      const s = setup({ page: '<html><body>hello</body></html>' })
      addCommentDraft(s.document)
      const result = await s.reload()
      assert.equal(result.reason, 'unreadable')
      assert.match(s.toast(), /is not a console file/)
      assertUntouched(s, 1)
    })

    it('a slot is corrupt', async () => {
      const bad = diskPage({ model: modelOf(['Ecto-1', 'Ecto-2']) }).replace(
        /(id="nn-schema">)[^<]*/,
        '$1{nope',
      )
      const s = setup({ page: bad })
      addCommentDraft(s.document)
      const result = await s.reload()
      assert.equal(result.reason, 'unreadable')
      assert.match(s.toast(), /could not be read/)
      assertUntouched(s, 1)
    })

    it('the file cannot be read', async () => {
      const s = setup({ page: diskPage({ model: modelOf(['Ecto-1']) }) })
      s.folder.getFileHandle = async () => {
        throw Object.assign(new Error('locked'), { name: 'NotReadableError' })
      }
      addCommentDraft(s.document)
      const result = await s.reload()
      assert.equal(result.reason, 'unreadable')
      assert.match(s.toast(), /could not be read/)
      assertUntouched(s, 1)
    })

    it('the file belongs to another domaiNN', async () => {
      const other = modelOf(['Ecto-1', 'Ecto-2'])
      other.meta.workspaceId = 'ws-other'
      const s = setup({ page: diskPage({ model: other }) })
      addCommentDraft(s.document)
      const result = await s.reload()
      assert.equal(result.reason, 'workspace-mismatch')
      assert.match(s.toast(), /another domaiNN \(ws-other\)/)
      assertUntouched(s, 1)
    })
  })
})

describe('the domaiNN folder panel', () => {
  const panelOf = async (s) => {
    const panel = nnConsole.buildFolderPanel(s.document, s.state(), {
      win: s.win,
      store: s.store,
    })
    s.document.body.appendChild(panel)
    await tick()
    return panel
  }
  const roles = (panel) =>
    [...panel.querySelectorAll('[data-role]')].map((b) => b.getAttribute('data-role'))
  const status = (panel) => panel.querySelector('.nn-folder-access-status').textContent

  it('says Not connected and offers only Connect', async () => {
    const s = setup({ connected: false })
    const panel = await panelOf(s)
    assert.equal(status(panel), 'Not connected')
    assert.deepEqual(roles(panel), ['connect'])
  })

  it('connects through the picker and shows the folder name', async () => {
    const s = setup({ connected: false })
    // Connect checks the picked folder is this domaiNN.
    s.folder._entries['domaiNN_NN.md'] = '---\nworkspace_id: "ws-1"\n---\n'
    const panel = await panelOf(s)
    panel.querySelector('[data-role="connect"]').click()
    await tick()
    await tick()
    assert.equal(s.picks.calls, 1)
    assert.equal(status(panel), 'Connected: my-domain')
    assert.deepEqual(roles(panel), ['reload', 'disconnect'])
  })

  it('refuses a folder that is another domaiNN and says so', async () => {
    const s = setup({ connected: false })
    s.folder._entries['domaiNN_NN.md'] = '---\nworkspace_id: "ws-other"\n---\n'
    const panel = await panelOf(s)
    panel.querySelector('[data-role="connect"]').click()
    await tick()
    assert.equal(status(panel), 'Not connected')
    assert.match(
      panel.querySelector('.nn-folder-access-msg').textContent,
      /another domaiNN \(ws-other\)/,
    )
  })

  it('shows Connected, Reload and Disconnect when access is granted', async () => {
    const s = setup({ page: diskPage({ model: modelOf(['Ecto-1']) }) })
    const panel = await panelOf(s)
    assert.equal(status(panel), 'Connected: my-domain')
    assert.deepEqual(roles(panel), ['reload', 'disconnect'])
  })

  it('offers Re-authorize when the browser wants confirmation, and it asks once', async () => {
    const s = setup({
      page: diskPage({ model: modelOf(['Ecto-1']) }),
      handleOpts: { permission: 'prompt' },
    })
    const panel = await panelOf(s)
    assert.deepEqual(roles(panel), ['reauthorize', 'reload', 'disconnect'])
    assert.match(panel.textContent, /confirm access again/)
    panel.querySelector('[data-role="reauthorize"]').click()
    await tick()
    await tick()
    assert.deepEqual(roles(panel), ['reload', 'disconnect'], 'granted: the button goes away')
  })

  it('Reload from disk in the panel reloads the console', async () => {
    const s = setup({ page: diskPage({ model: modelOf(['Ecto-1', 'Ecto-2']) }) })
    const panel = await panelOf(s)
    panel.querySelector('[data-role="reload"]').click()
    await tick()
    await tick()
    assert.deepEqual(elementIds(s), ['ecto-1', 'ecto-2'])
  })

  it('Disconnect forgets only the domaiNN handle', async () => {
    const s = setup({ page: diskPage({ model: modelOf(['Ecto-1']) }) })
    const pickedFolder = fakeDir({}, { name: 'photos' })
    s.store.map.set('picked:ws-1:sample-app:photos', pickedFolder)
    const panel = await panelOf(s)
    panel.querySelector('[data-role="disconnect"]').click()
    await tick()
    await tick()
    assert.equal(s.store.map.has('ws-1'), false, 'the domaiNN handle is gone')
    assert.equal(s.store.map.get('picked:ws-1:sample-app:photos'), pickedFolder, 'app grants stay')
    assert.equal(status(panel), 'Not connected')
    assert.deepEqual(roles(panel), ['connect'])
  })

  it('after Disconnect, Save to changes asks for the folder again, as without one', async () => {
    const s = setup({ page: diskPage({ model: modelOf(['Ecto-1']) }) })
    const panel = await panelOf(s)
    panel.querySelector('[data-role="disconnect"]').click()
    await tick()
    await tick()
    assert.equal(await nnFsa.createWriter({ win: s.win, store: s.store }).restore('ws-1'), null)
    assert.equal((await nnConsole.reloadFromDisk(s.document, s.state())).reason, 'no-folder')
  })

  it('says why when the browser has no File System Access', async () => {
    const s = setup({ connected: false })
    delete s.win.showDirectoryPicker
    const panel = await panelOf(s)
    assert.equal(status(panel), 'Not connected')
    assert.deepEqual(roles(panel), [])
    assert.match(panel.textContent, /cannot access folders/)
  })

  it('has no panel in a console without a workspace id', () => {
    const s = setup({ connected: false })
    const scoped = { ...s.state(), meta: {} }
    assert.equal(nnConsole.buildFolderPanel(s.document, scoped, { win: s.win }), null)
  })

  it('sits in the copy dialog directly under Save Changes', async () => {
    const s = setup({ page: diskPage({ model: modelOf(['Ecto-1']) }) })
    await tick()
    const menu = s.document.querySelector('#nn-feedback-modal .nn-export-more-actions')
    assert.ok(menu, 'the copy options exist')
    const panel = menu.querySelector('.nn-folder-access')
    assert.ok(panel, 'the folder block is inside the menu')
    // One section, two halves: saving needs a folder, so the folder block follows Save.
    assert.equal(panel.previousElementSibling.dataset.nnExportOption, 'save-to-changes')
    assert.equal(s.document.querySelectorAll('.nn-folder-access').length, 1)
  })

  it('groups Save Changes and the folder block into one menu section', async () => {
    const s = setup({ page: diskPage({ model: modelOf(['Ecto-1']) }) })
    await tick()
    const menu = s.document.querySelector('#nn-feedback-modal .nn-export-more-actions')
    // The section is what makes them read as one thing: both live inside it, and no other
    // menu entry does. Without the wrapper the folder block is a sibling entry that looks
    // like a command of its own.
    const section = menu.querySelector('.nn-actions-menu-section')
    assert.ok(section, 'the save section exists')
    assert.equal(section.dataset.nn, 'save-section')
    assert.equal(
      section.querySelector('[data-nn-export-option="save-to-changes"]') !== null,
      true,
      'Save Changes is inside the section',
    )
    assert.equal(
      section.querySelector('.nn-folder-access') !== null,
      true,
      'the folder block is inside the same section',
    )
    assert.equal(
      menu.querySelectorAll('.nn-actions-menu-section .nn-export-btn').length,
      1,
      'no other menu entry joins the save section',
    )
    // The send modal opens with the two changeset actions (copy / download), then the
    // save section: one block with Save Changes and the folder panel together.
    const entries = [...menu.querySelectorAll('[data-nn-export-option]')]
    assert.equal(
      entries[0].getAttribute('data-nn-export-option'),
      'copy-changeset',
      'the changeset copy leads the entries',
    )
    assert.equal(entries[1].getAttribute('data-nn-export-option'), 'download-changeset')
    assert.equal(
      entries[2].getAttribute('data-nn-export-option'),
      'save-to-changes',
      'the save section follows the changeset actions',
    )
  })
})

describe('the console panel and an app panel show one domaiNN folder', () => {
  const manifest = {
    id: 'sample-app',
    name: 'Sample app',
    codeHash: 'a'.repeat(64),
    permissions: [{ kind: 'read', folder: 'sources' }],
  }

  async function page() {
    const dom = new JSDOM('<div></div>', { url: 'http://localhost' })
    const win = dom.window
    const doc = win.document
    const store = memoryStore()
    const root = fakeDir(
      { 'domaiNN_NN.md': '---\nworkspace_id: "ws-1"\n---\n' },
      { name: 'sample-domain' },
    )
    win.nnFsa = { ...nnFsa, createIndexedDbStore: () => store }
    win.showDirectoryPicker = async () => root
    const def = nnApps.registrar(
      manifest,
      (d) => d,
    )({
      title: 'App',
      icon: 'folder',
      order: 1,
      kind: 'readonly',
      mount() {
        return {}
      },
    })
    const container = doc.createElement('div')
    doc.body.appendChild(container)
    const state = { meta: { workspaceId: 'ws-1' } }
    def.mount({ doc, container, payload: state })
    container.querySelector('.nn-app-consent button').click()
    await tick()
    const consolePanel = nnConsole.buildFolderPanel(doc, state, { win, store })
    doc.body.appendChild(consolePanel)
    await tick()
    return { win, store, root, container, consolePanel }
  }

  const appStatus = (p) => p.container.querySelector('.nn-app-access-domain').textContent
  const consoleStatus = (p) => p.consolePanel.querySelector('.nn-folder-access-status').textContent

  it('Connect in the console panel updates the app panel', async () => {
    const p = await page()
    assert.match(appStatus(p), /Not connected/)
    p.consolePanel.querySelector('[data-role="connect"]').click()
    await tick()
    await tick()
    assert.match(consoleStatus(p), /Connected: sample-domain/)
    assert.match(appStatus(p), /Connected: sample-domain/)
  })

  it('Disconnect in the console panel updates the app panel and keeps its picked folders', async () => {
    const p = await page()
    p.consolePanel.querySelector('[data-role="connect"]').click()
    await tick()
    await tick()
    const grants = nnApps.createGrantStore(p.store, 'ws-1', 'sample-app')
    await grants.add(fakeDir({}, { name: 'photos' }), 'read')
    p.consolePanel.querySelector('[data-role="disconnect"]').click()
    await tick()
    await tick()
    assert.match(appStatus(p), /Not connected/)
    assert.equal((await grants.list()).length, 1, 'the picked folder is still authorized')
  })

  it('Connect in the app panel updates the console panel', async () => {
    const p = await page()
    p.container.querySelector('[data-role="connect"]').click()
    await tick()
    await tick()
    assert.match(appStatus(p), /Connected: sample-domain/)
    assert.match(consoleStatus(p), /Connected: sample-domain/)
  })
})
