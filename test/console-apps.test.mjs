import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { consoleDir } from './helpers/console-boot.mjs'
import { JSDOM } from 'jsdom'
import { fakeDir } from './helpers/fake-fs.mjs'

const nnApps = createRequire(import.meta.url)(join(consoleDir, 'nn-apps.js'))

const manifest = (over = {}) => ({
  id: 'file-lister',
  name: 'File lister',
  description: 'Lists files.',
  runtime: 'browser',
  codeHash: 'a'.repeat(64),
  permissions: [{ kind: 'read', folder: 'folder' }],
  config: { folder: { type: 'folder', default: 'sources' } },
  ...over,
})

describe('nnApps.folderSegments (resolver A path rule)', () => {
  it('accepts a relative path and normalises separators', () => {
    assert.deepEqual(nnApps.folderSegments('sources/import'), ['sources', 'import'])
    assert.deepEqual(nnApps.folderSegments('sources\\import/'), ['sources', 'import'])
    assert.deepEqual(nnApps.folderSegments('./sources'), ['sources'])
  })

  for (const bad of [
    '',
    '   ',
    '.',
    '..',
    '../outside',
    'a/../../b',
    'a/..',
    '/etc',
    '\\share',
    'C:\\Users',
    'c:/x',
    'a/b:stream',
    'a\u0000b',
    undefined,
    42,
  ]) {
    it(`rejects ${JSON.stringify(bad)}`, () => {
      assert.throws(
        () => nnApps.folderSegments(bad),
        (err) => err.code === 'invalid-path',
      )
    })
  }
})

describe('nnApps.resolveFolder', () => {
  it('walks the segments from the domain root', async () => {
    const root = fakeDir({ sources: { import: { 'a.md': 'x' } } })
    const dir = await nnApps.resolveFolder(root, 'sources/import')
    assert.equal(dir.name, 'import')
  })

  it('reports folder-not-found, never creating the folder', async () => {
    const root = fakeDir({ sources: {} })
    await assert.rejects(
      nnApps.resolveFolder(root, 'sources/missing'),
      (err) => err.code === 'folder-not-found',
    )
    assert.deepEqual(Object.keys(root._entries.sources), [])
  })

  it('rejects an escaping path before touching the handle', async () => {
    let touched = false
    const root = { getDirectoryHandle: async () => (touched = true) }
    await assert.rejects(
      nnApps.resolveFolder(root, '../secrets'),
      (err) => err.code === 'invalid-path',
    )
    assert.equal(touched, false)
  })
})

describe('permission scale', () => {
  it('orders read < modify < delete < execute', () => {
    assert.deepEqual(nnApps.PERMISSION_LEVELS, ['read', 'modify', 'delete', 'execute'])
  })

  it('takes the highest declared level, and execute always wins', () => {
    assert.equal(nnApps.highestLevel([{ kind: 'read', folder: 'a' }]), 'read')
    assert.equal(
      nnApps.highestLevel([
        { kind: 'delete', folder: 'a' },
        { kind: 'read', folder: 'a' },
      ]),
      'delete',
    )
    assert.equal(
      nnApps.highestLevel([
        { kind: 'execute', folder: 'a' },
        { kind: 'delete', folder: 'a' },
      ]),
      'execute',
    )
    assert.equal(nnApps.highestLevel([]), null)
  })

  it('describes each permission in plain language, naming the configured folder', () => {
    const lines = nnApps.permissionLines(manifest(), { folder: 'sources/import' })
    assert.equal(lines.length, 1)
    assert.equal(lines[0].level, 'read')
    assert.match(lines[0].text, /read/i)
    assert.match(lines[0].text, /sources\/import/)
  })

  it('canonicalises the permission set independently of order', () => {
    const a = nnApps.canonicalPermissions([
      { kind: 'read', folder: 'x' },
      { kind: 'modify', folder: 'y' },
    ])
    const b = nnApps.canonicalPermissions([
      { kind: 'modify', folder: 'y' },
      { kind: 'read', folder: 'x' },
    ])
    assert.equal(a, b)
    assert.notEqual(a, nnApps.canonicalPermissions([{ kind: 'read', folder: 'x' }]))
  })
})

describe('nnApps.consentDecision', () => {
  const m = manifest()
  const approved = nnApps.consentRecord(m)

  it('asks when nothing was approved yet', () => {
    assert.deepEqual(nnApps.consentDecision(null, m), { ask: true, codeChanged: false })
  })

  it('does not ask again when permissions and code are unchanged', () => {
    assert.deepEqual(nnApps.consentDecision(approved, m), { ask: false, codeChanged: false })
  })

  it('asks again when the permission set changes', () => {
    const wider = manifest({
      permissions: [
        { kind: 'read', folder: 'folder' },
        { kind: 'delete', folder: 'folder' },
      ],
    })
    assert.equal(nnApps.consentDecision(approved, wider).ask, true)
  })

  it('only flags an info line when just the code changed', () => {
    const newCode = manifest({ codeHash: 'b'.repeat(64) })
    assert.deepEqual(nnApps.consentDecision(approved, newCode), { ask: false, codeChanged: true })
  })

  it('treats a corrupt record as not approved', () => {
    assert.equal(nnApps.consentDecision({ permissions: 3 }, m).ask, true)
  })
})

describe('nnApps.createConsentStore', () => {
  const storage = () => {
    const data = new Map()
    return {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
      data,
    }
  }

  it('keys a record by workspace and app, and reads it back', () => {
    const s = storage()
    const store = nnApps.createConsentStore(s)
    const record = nnApps.consentRecord(manifest())
    store.set('ws-1', 'file-lister', record)
    assert.deepEqual(store.get('ws-1', 'file-lister'), record)
    assert.equal(store.get('ws-2', 'file-lister'), null)
    assert.equal(store.get('ws-1', 'other'), null)
    assert.ok([...s.data.keys()].every((k) => k.includes('ws-1')))
  })

  it('degrades to "never approved" when storage throws or holds garbage', () => {
    const broken = {
      getItem() {
        throw new Error('blocked')
      },
      setItem() {
        throw new Error('blocked')
      },
    }
    const store = nnApps.createConsentStore(broken)
    assert.equal(store.get('w', 'a'), null)
    assert.doesNotThrow(() => store.set('w', 'a', nnApps.consentRecord(manifest())))
    const junk = storage()
    junk.setItem(nnApps.consentKey('w', 'a'), '{not json')
    assert.equal(nnApps.createConsentStore(junk).get('w', 'a'), null)
  })
})

describe('app config in the domain folder', () => {
  const m = manifest()

  it('falls back to the manifest defaults when no config.json exists', async () => {
    const root = fakeDir({})
    assert.deepEqual(await nnApps.readConfig(root, m), { folder: 'sources' })
  })

  it('merges the stored values over the defaults, ignoring unknown keys', async () => {
    const root = fakeDir({
      apps: { 'file-lister': { 'config.json': JSON.stringify({ folder: 'docs', stray: 'x' }) } },
    })
    assert.deepEqual(await nnApps.readConfig(root, m), { folder: 'docs' })
  })

  it('falls back to defaults on unreadable JSON', async () => {
    const root = fakeDir({ apps: { 'file-lister': { 'config.json': '{nope' } } })
    assert.deepEqual(await nnApps.readConfig(root, m), { folder: 'sources' })
  })

  it('writes apps/<id>/config.json relative to the domain root', async () => {
    const root = fakeDir({})
    await nnApps.writeConfig(root, m, { folder: 'sources/import' })
    const written = JSON.parse(root._entries.apps['file-lister']['config.json'])
    assert.deepEqual(written, { folder: 'sources/import' })
  })

  it('refuses to save an escaping folder value, writing nothing', async () => {
    const root = fakeDir({})
    await assert.rejects(
      nnApps.writeConfig(root, m, { folder: '../out' }),
      (err) => err.code === 'invalid-path',
    )
    assert.deepEqual(root._entries, {})
  })

  it('does not write keys the manifest never declared', async () => {
    const root = fakeDir({})
    await nnApps.writeConfig(root, m, { folder: 'docs', extra: 'x' })
    assert.deepEqual(JSON.parse(root._entries.apps['file-lister']['config.json']), {
      folder: 'docs',
    })
  })
})

describe('nnApps.createServices (what an app gets as ctx.app)', () => {
  const m = manifest()
  const make = (root, extra = {}) =>
    nnApps.createServices({
      manifest: m,
      workspaceId: 'ws-1',
      writer: {
        restore: async () => root,
        connect: async () => ({ ok: true, handle: root }),
      },
      ensurePermission: async (h) => h.queryPermission(),
      ...extra,
    })

  it('hands out the configured folder as a handle, the app never sees the path source', async () => {
    const root = fakeDir({ sources: { 'a.md': 'x' } })
    const dir = await make(root).folder('folder')
    assert.equal(dir.name, 'sources')
  })

  it('uses the saved config over the default', async () => {
    const root = fakeDir({
      docs: {},
      apps: { 'file-lister': { 'config.json': JSON.stringify({ folder: 'docs' }) } },
    })
    assert.equal((await make(root).folder('folder')).name, 'docs')
  })

  it('refuses a folder key the app did not declare', async () => {
    const root = fakeDir({ sources: {} })
    await assert.rejects(make(root).folder('other'), (err) => err.code === 'not-declared')
  })

  it('reports no-folder when no domain folder is connected', async () => {
    const services = nnApps.createServices({
      manifest: m,
      workspaceId: 'ws-1',
      writer: { restore: async () => null },
      ensurePermission: async () => 'granted',
    })
    await assert.rejects(services.folder('folder'), (err) => err.code === 'no-folder')
    assert.deepEqual(await services.config(), { folder: 'sources' })
  })

  it('reports permission-denied when the user refuses access', async () => {
    const root = fakeDir({ sources: {} }, { permission: 'denied' })
    await assert.rejects(make(root).folder('folder'), (err) => err.code === 'permission-denied')
  })

  it('reports folder-not-found for a missing configured folder', async () => {
    const root = fakeDir({})
    await assert.rejects(make(root).folder('folder'), (err) => err.code === 'folder-not-found')
  })

  it('a read-only declaration yields a handle that cannot write or delete', async () => {
    const root = fakeDir({ sources: { 'a.md': 'x', sub: { 'b.md': 'y' } } })
    const dir = await make(root).folder('folder')
    assert.equal(dir.removeEntry, undefined)
    assert.equal(typeof dir.getFileHandle, 'function')
    const file = await dir.getFileHandle('a.md')
    assert.equal(file.createWritable, undefined)
    assert.equal(await (await file.getFile()).text(), 'x')
    const names = []
    for await (const [name, handle] of dir.entries()) {
      names.push(name)
      if (handle.kind === 'file') assert.equal(handle.createWritable, undefined)
    }
    assert.deepEqual(names.sort(), ['a.md', 'sub'])
    const sub = await dir.getDirectoryHandle('sub')
    assert.equal(sub.removeEntry, undefined)
    // getDirectoryHandle never creates through the wrapper.
    await assert.rejects(
      dir.getDirectoryHandle('new', { create: true }),
      (e) => e.name === 'NotFoundError',
    )
  })

  it('a modify declaration gets the real handle', async () => {
    const writable = manifest({ permissions: [{ kind: 'modify', folder: 'folder' }] })
    const root = fakeDir({ sources: {} })
    const services = nnApps.createServices({
      manifest: writable,
      workspaceId: 'ws-1',
      writer: { restore: async () => root },
      ensurePermission: async () => 'granted',
    })
    const dir = await services.folder('folder')
    assert.ok(await dir.getFileHandle('x.txt', { create: true }))
  })

  it('saveConfig persists through the connected handle and validates first', async () => {
    const root = fakeDir({})
    const services = make(root)
    await services.saveConfig({ folder: 'docs' })
    assert.deepEqual(await services.config(), { folder: 'docs' })
    await assert.rejects(services.saveConfig({ folder: '/abs' }), (e) => e.code === 'invalid-path')
  })

  it('saveConfig reports no-folder when nothing is connected', async () => {
    const services = nnApps.createServices({
      manifest: m,
      workspaceId: 'ws-1',
      writer: { restore: async () => null },
      ensurePermission: async () => 'granted',
    })
    await assert.rejects(services.saveConfig({ folder: 'docs' }), (e) => e.code === 'no-folder')
  })
})

describe('nnApps.registrar (consent before the view mounts)', () => {
  const setup = () => {
    const dom = new JSDOM('<div id="panel"></div>', { url: 'http://localhost' })
    const doc = dom.window.document
    const mounted = []
    // Stands in for nnConsole.viewRegistrar: hands back the definition it was given.
    const register = (def) => def
    const open = (m) => {
      const def = nnApps.registrar(
        m,
        register,
      )({
        title: 'App',
        icon: 'folder',
        order: 1,
        kind: 'readonly',
        mount(ctx) {
          mounted.push(ctx)
          ctx.container.appendChild(doc.createTextNode('APP-BODY'))
          return { onFilter() {} }
        },
      })
      const container = doc.createElement('div')
      doc.body.appendChild(container)
      const api = def.mount({ doc, container, payload: { meta: { workspaceId: 'ws-1' } } })
      return { container, api }
    }
    return { open, mounted, dom }
  }

  it('shows the notice first, listing permissions with their level, and mounts nothing', () => {
    const { open, mounted } = setup()
    const { container } = open(manifest())
    assert.equal(mounted.length, 0)
    const text = container.textContent
    assert.match(text, /not part of the Cognitive core/)
    assert.match(text, /you are responsible/)
    assert.equal(container.querySelector('.nn-app-consent-level').textContent, 'read')
    assert.equal(container.querySelector('.nn-app-consent-badge').textContent, 'read')
    assert.match(text, /Highest permission level: read/)
    assert.doesNotMatch(text, /APP-BODY/)
  })

  it('names execute as the highest level even when folder-scoped', () => {
    const { open } = setup()
    const { container } = open(
      manifest({
        permissions: [
          { kind: 'read', folder: 'folder' },
          { kind: 'execute', folder: 'folder' },
        ],
      }),
    )
    assert.match(container.textContent, /Highest permission level: execute/)
    assert.match(container.textContent, /Run scripts or commands/)
  })

  it('mounts with ctx.app after approval, and remembers the approval', () => {
    const { open, mounted } = setup()
    const first = open(manifest())
    first.container.querySelector('button').click()
    assert.equal(mounted.length, 1)
    assert.equal(typeof mounted[0].app.folder, 'function')
    assert.match(first.container.textContent, /APP-BODY/)
    assert.doesNotMatch(first.container.textContent, /not part of the Cognitive core/)
    const second = open(manifest())
    assert.equal(mounted.length, 2, 'second visit mounts without asking')
    assert.doesNotMatch(second.container.textContent, /not part of the Cognitive core/)
  })

  it('asks again when the permission set changes', () => {
    const { open, mounted } = setup()
    open(manifest()).container.querySelector('button').click()
    const wider = open(
      manifest({
        permissions: [
          { kind: 'read', folder: 'folder' },
          { kind: 'modify', folder: 'folder' },
        ],
      }),
    )
    assert.equal(mounted.length, 1)
    assert.match(wider.container.textContent, /not part of the Cognitive core/)
  })

  it('only shows an info line when just the code changed', () => {
    const { open, mounted } = setup()
    open(manifest()).container.querySelector('button').click()
    const changed = open(manifest({ codeHash: 'c'.repeat(64) }))
    assert.equal(mounted.length, 2)
    assert.match(changed.container.querySelector('.nn-app-info').textContent, /code .* changed/)
    assert.doesNotMatch(changed.container.textContent, /not part of the Cognitive core/)
    // The info line is shown once per code version.
    const again = open(manifest({ codeHash: 'c'.repeat(64) }))
    assert.equal(again.container.querySelector('.nn-app-info'), null)
  })

  it('passes the view definition through unchanged when it has no mount', () => {
    const { open } = setup()
    assert.throws(
      () =>
        nnApps.registrar(manifest(), (def) => {
          throw new Error(`rejected ${typeof def.mount}`)
        })({}),
      /rejected undefined/,
    )
    assert.ok(open)
  })
})

describe('nnApps.accessLines', () => {
  it('shows the connected folder name plus the configured relative path', () => {
    const [line] = nnApps.accessLines(manifest(), { folder: 'sources/import' }, 'apps-demo-domain')
    assert.equal(line.level, 'read')
    assert.equal(
      line.text,
      'Read the files in folder "folder": apps-demo-domain / sources / import',
    )
  })

  it('says where the folder will resolve while none is connected', () => {
    const [line] = nnApps.accessLines(manifest(), { folder: 'sources' }, null)
    assert.match(
      line.text,
      /folder "folder": domaiNN folder not connected yet; will resolve to sources inside it/,
    )
  })

  it('flags a folder value the resolver would reject', () => {
    const [line] = nnApps.accessLines(manifest(), { folder: '../x' }, 'd')
    assert.match(line.text, /invalid path "\.\.\/x"/)
  })
})

describe('access panel and revoke access', () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
  const KEY = 'nn-app-consent:ws-1:file-lister'

  // A window with a stand-in nnFsa: `state.handle` is what the console has connected.
  const setup = (state) => {
    const dom = new JSDOM('<div></div>', { url: 'http://localhost' })
    const win = dom.window
    const doc = win.document
    win.nnFsa = {
      createIndexedDbStore: () => null,
      createWriter: () => ({
        restore: async () => state.handle,
        connect: async () => {
          state.handle = state.next
          return { ok: true, handle: state.handle }
        },
      }),
      ensurePermission: async (h) => h.queryPermission(),
    }
    const mounted = []
    const def = nnApps.registrar(
      manifest(),
      (d) => d,
    )({
      title: 'App',
      icon: 'folder',
      order: 1,
      kind: 'readonly',
      mount(ctx) {
        mounted.push(ctx)
        ctx.container.appendChild(doc.createTextNode('APP-BODY'))
        return {}
      },
    })
    const container = doc.createElement('div')
    doc.body.appendChild(container)
    def.mount({ doc, container, payload: { meta: { workspaceId: 'ws-1' } } })
    const approve = async () => {
      container.querySelector('.nn-app-consent button').click()
      await tick()
    }
    return { win, container, mounted, approve }
  }

  it('lists the folder under the connected domaiNN folder name', async () => {
    const root = fakeDir(
      { apps: { 'file-lister': { 'config.json': '{"folder":"sources/import"}' } } },
      { name: 'apps-demo-domain' },
    )
    const { container, approve } = setup({ handle: root })
    await approve()
    const panel = container.querySelector('.nn-app-access')
    assert.match(panel.textContent, /Authorized access/)
    assert.equal(panel.querySelector('.nn-app-access-level').textContent, 'read')
    assert.match(panel.textContent, /folder "folder": apps-demo-domain \/ sources \/ import/)
    assert.match(panel.textContent, /does not reveal the full disk path/)
    assert.ok(container.querySelector('.nn-app-body'), 'the panel sits above the app body')
  })

  it('says the folder is not connected yet, then updates when it gets connected', async () => {
    const state = { handle: null, next: fakeDir({}, { name: 'apps-demo-domain' }) }
    const { container, mounted, approve } = setup(state)
    await approve()
    assert.match(
      container.querySelector('.nn-app-access').textContent,
      /domaiNN folder not connected yet; will resolve to sources inside it/,
    )
    await mounted[0].app.connect()
    await tick()
    assert.match(
      container.querySelector('.nn-app-access').textContent,
      /apps-demo-domain \/ sources/,
    )
  })

  it('updates when the config folder is saved', async () => {
    const root = fakeDir({}, { name: 'apps-demo-domain' })
    const { container, mounted, approve } = setup({ handle: root })
    await approve()
    await mounted[0].app.saveConfig({ folder: 'docs' })
    await tick()
    assert.match(container.querySelector('.nn-app-access').textContent, /apps-demo-domain \/ docs/)
  })

  it('revoke clears the stored consent and shows the notice again, without mounting the app', async () => {
    const root = fakeDir({}, { name: 'apps-demo-domain' })
    const { win, container, mounted, approve } = setup({ handle: root })
    await approve()
    assert.ok(win.localStorage.getItem(KEY))
    const revoke = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Revoke access',
    )
    assert.doesNotMatch(revoke.className, /error|danger/, 'calm outline button, not red')
    revoke.click()
    assert.equal(win.localStorage.getItem(KEY), null)
    assert.match(container.textContent, /not part of the Cognitive core/)
    assert.doesNotMatch(container.textContent, /APP-BODY|Authorized access/)
    assert.equal(mounted.length, 1)
    await assert.rejects(mounted[0].app.folder('folder'), (e) => e.code === 'revoked')
    assert.deepEqual(await mounted[0].app.connect(), { ok: false, reason: 'revoked' })
  })

  it('revoke leaves the connected folder handle and config.json untouched, and re-approval works', async () => {
    const root = fakeDir(
      { apps: { 'file-lister': { 'config.json': '{"folder":"docs"}' } }, docs: { 'a.txt': 'x' } },
      { name: 'apps-demo-domain' },
    )
    const state = { handle: root }
    const { container, mounted, approve } = setup(state)
    await approve()
    ;[...container.querySelectorAll('button')]
      .find((b) => b.textContent === 'Revoke access')
      .click()
    assert.equal(state.handle, root, 'the handle the console restores is unchanged')
    assert.equal(root._entries.apps['file-lister']['config.json'], '{"folder":"docs"}')
    await approve()
    assert.equal(mounted.length, 2)
    assert.match(container.textContent, /APP-BODY/)
    assert.ok(await mounted[1].app.folder('folder'), 'usable again after re-approval')
  })
})
