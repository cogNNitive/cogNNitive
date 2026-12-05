import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { consoleDir } from './helpers/console-boot.mjs'
import { JSDOM } from 'jsdom'
import { fakeDir } from './helpers/fake-fs.mjs'

const nnApps = createRequire(import.meta.url)(join(consoleDir, 'nn-apps.js'))

const manifest = (over = {}) => ({
  id: 'sample-app',
  name: 'Sample app',
  description: 'Lists files.',
  runtime: 'browser',
  codeHash: 'a'.repeat(64),
  permissions: [{ kind: 'read', folder: 'folder' }],
  config: {
    folder: { type: 'folder', default: 'sources' },
    label: { type: 'string', default: 'Sample' },
  },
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

describe('reserved folder paths', () => {
  for (const reserved of [
    '.cognnitive',
    '.cognnitive/changes',
    './.COGNNITIVE/x',
    'a/../.cognnitive',
  ]) {
    it(`refuses ${JSON.stringify(reserved)} as a folder value`, () => {
      assert.throws(
        () => nnApps.folderSegments(reserved),
        (err) => err.code === 'invalid-path' || err.code === 'reserved-path',
      )
    })
  }

  it('does not refuse a folder that merely contains the name deeper down', () => {
    assert.deepEqual(nnApps.folderSegments('docs/.cognnitive-notes'), ['docs', '.cognnitive-notes'])
  })

  it('never hands out .cognnitive, even as a manifest default', async () => {
    const root = fakeDir({ '.cognnitive': { 'console-secret': 's' } })
    const m = manifest({ config: { folder: { type: 'folder', default: '.cognnitive' } } })
    const services = nnApps.createServices({
      manifest: m,
      workspaceId: 'ws-1',
      writer: { restore: async () => root },
      ensurePermission: async () => 'granted',
    })
    await assert.rejects(services.folder('folder'), (e) => e.code === 'reserved-path')
    await assert.rejects(
      nnApps.writeConfig(root, manifest(), { folder: '.cognnitive/changes' }),
      (e) => e.code === 'reserved-path',
    )
  })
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
  it('orders read < modify < delete, with no execute level', () => {
    assert.deepEqual(nnApps.PERMISSION_LEVELS, ['read', 'modify', 'delete'])
  })

  it('takes the highest declared level', () => {
    assert.equal(nnApps.highestLevel([{ kind: 'read', folder: 'a' }]), 'read')
    assert.equal(
      nnApps.highestLevel([
        { kind: 'delete', folder: 'a' },
        { kind: 'read', folder: 'a' },
      ]),
      'delete',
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

  it('asks again when just the code changed, and says so', () => {
    const newCode = manifest({ codeHash: 'b'.repeat(64) })
    assert.deepEqual(nnApps.consentDecision(approved, newCode), { ask: true, codeChanged: true })
  })

  it('asks again when an approved folder value is now different', () => {
    const withFolders = nnApps.consentRecord(m, { folder: 'sources' })
    assert.equal(nnApps.consentDecision(withFolders, m, { folder: 'sources' }).ask, false)
    assert.equal(nnApps.consentDecision(withFolders, m, { folder: 'docs' }).ask, true)
    assert.equal(
      nnApps.consentDecision(approved, m, { folder: 'sources' }).ask,
      true,
      'no folders recorded',
    )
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
    store.set('ws-1', 'sample-app', record)
    assert.deepEqual(store.get('ws-1', 'sample-app'), record)
    assert.equal(store.get('ws-2', 'sample-app'), null)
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
    assert.deepEqual(await nnApps.readConfig(root, m), { folder: 'sources', label: 'Sample' })
  })

  it('merges the stored values over the defaults, ignoring unknown keys', async () => {
    const root = fakeDir({
      apps: { 'sample-app': { 'config.json': JSON.stringify({ folder: 'docs', stray: 'x' }) } },
    })
    assert.deepEqual(await nnApps.readConfig(root, m), { folder: 'docs', label: 'Sample' })
  })

  it('falls back to defaults on unreadable JSON', async () => {
    const root = fakeDir({ apps: { 'sample-app': { 'config.json': '{nope' } } })
    assert.deepEqual(await nnApps.readConfig(root, m), { folder: 'sources', label: 'Sample' })
  })

  it('writes apps/<id>/config.json relative to the domain root', async () => {
    const root = fakeDir({})
    await nnApps.writeConfig(root, m, { folder: 'sources/import' })
    const written = JSON.parse(root._entries.apps['sample-app']['config.json'])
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
    assert.deepEqual(JSON.parse(root._entries.apps['sample-app']['config.json']), {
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
      apps: { 'sample-app': { 'config.json': JSON.stringify({ folder: 'docs' }) } },
    })
    assert.equal((await make(root).folder('folder')).name, 'docs')
  })

  it('refuses a folder key the app did not declare', async () => {
    const root = fakeDir({ sources: {} })
    await assert.rejects(make(root).folder('other'), (err) => err.code === 'not-authorized')
  })

  it('reports no-folder when no domain folder is connected', async () => {
    const services = nnApps.createServices({
      manifest: m,
      workspaceId: 'ws-1',
      writer: { restore: async () => null },
      ensurePermission: async () => 'granted',
    })
    await assert.rejects(services.folder('folder'), (err) => err.code === 'no-folder')
    assert.deepEqual(await services.config(), { folder: 'sources', label: 'Sample' })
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

  const levelServices = (kind, root) =>
    nnApps.createServices({
      manifest: manifest({ permissions: [{ kind, folder: 'folder' }] }),
      workspaceId: 'ws-1',
      writer: { restore: async () => root },
      ensurePermission: async () => 'granted',
    })

  it('a modify declaration can create and change files', async () => {
    const root = fakeDir({ sources: {} })
    const dir = await levelServices('modify', root).folder('folder')
    const file = await dir.getFileHandle('x.txt', { create: true })
    const writable = await file.createWritable()
    await writable.write('hi')
    await writable.close()
    assert.equal(root._entries.sources['x.txt'], 'hi')
  })

  it('a modify declaration cannot remove entries, nested handles included', async () => {
    const root = fakeDir({ sources: { 'a.md': 'x', sub: { 'b.md': 'y', deep: { 'c.md': 'z' } } } })
    const dir = await levelServices('modify', root).folder('folder')
    await assert.rejects(dir.removeEntry('a.md'), (e) => e.code === 'not-authorized')
    const sub = await dir.getDirectoryHandle('sub')
    await assert.rejects(sub.removeEntry('b.md'), (e) => e.code === 'not-authorized')
    const deep = await sub.getDirectoryHandle('deep')
    await assert.rejects(
      deep.removeEntry('c.md', { recursive: true }),
      (e) => e.code === 'not-authorized',
    )
    for await (const [name, handle] of dir.entries()) {
      if (name === 'sub')
        await assert.rejects(handle.removeEntry('b.md'), (e) => e.code === 'not-authorized')
    }
    for await (const handle of sub.values()) {
      if (handle.kind === 'directory') {
        await assert.rejects(handle.removeEntry('c.md'), (e) => e.code === 'not-authorized')
      }
    }
    assert.deepEqual(Object.keys(root._entries.sources).sort(), ['a.md', 'sub'])
    assert.deepEqual(Object.keys(root._entries.sources.sub.deep), ['c.md'])
  })

  it('a delete declaration can remove entries', async () => {
    const root = fakeDir({ sources: { 'a.md': 'x' } })
    const dir = await levelServices('delete', root).folder('folder')
    await dir.removeEntry('a.md')
    assert.deepEqual(Object.keys(root._entries.sources), [])
  })

  it('saveConfig persists a non-folder key through the connected handle', async () => {
    const root = fakeDir({})
    const services = make(root)
    await services.saveConfig({ label: 'Mine' })
    assert.deepEqual(await services.config(), { folder: 'sources', label: 'Mine' })
  })

  it('saveConfig cannot change a folder key: the console alone widens a folder', async () => {
    const root = fakeDir({ docs: {}, '.cognnitive': { 'console-secret': 's' } })
    const services = make(root)
    for (const value of ['docs', '.cognnitive', '/abs']) {
      await assert.rejects(
        services.saveConfig({ folder: value }),
        (e) => e.code === 'folder-not-writable',
      )
    }
    assert.equal(root._entries.apps, undefined, 'nothing was written')
    assert.equal(await services.folder('folder').catch((e) => e.code), 'folder-not-found')
  })

  it('saveConfig keeps the current folder value when it only changes other keys', async () => {
    const root = fakeDir({
      docs: {},
      apps: { 'sample-app': { 'config.json': JSON.stringify({ folder: 'docs' }) } },
    })
    const services = make(root)
    await services.saveConfig({ folder: 'docs', label: 'Mine' })
    assert.deepEqual(await services.config(), { folder: 'docs', label: 'Mine' })
    await services.saveConfig({ label: 'Other' })
    assert.deepEqual(await services.config(), { folder: 'docs', label: 'Other' })
  })

  it('saveConfig reports no-folder when nothing is connected', async () => {
    const services = nnApps.createServices({
      manifest: m,
      workspaceId: 'ws-1',
      writer: { restore: async () => null },
      ensurePermission: async () => 'granted',
    })
    await assert.rejects(services.saveConfig({ label: 'x' }), (e) => e.code === 'no-folder')
  })
})

describe('nnApps.registrar (consent before the view mounts)', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5))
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

  it('names the highest level of the declared permissions', () => {
    const { open } = setup()
    const { container } = open(
      manifest({
        permissions: [
          { kind: 'read', folder: 'folder' },
          { kind: 'delete', folder: 'folder' },
        ],
      }),
    )
    assert.match(container.textContent, /Highest permission level: delete/)
    assert.match(container.textContent, /Delete files in/)
  })

  it('mounts with ctx.app after approval, and remembers the approval', async () => {
    const { open, mounted } = setup()
    const first = open(manifest())
    first.container.querySelector('button').click()
    assert.equal(mounted.length, 1)
    assert.equal(typeof mounted[0].app.folder, 'function')
    assert.match(first.container.textContent, /APP-BODY/)
    assert.doesNotMatch(first.container.textContent, /not part of the Cognitive core/)
    const second = open(manifest())
    await settle()
    assert.equal(mounted.length, 2, 'second visit mounts without asking')
    assert.doesNotMatch(second.container.textContent, /not part of the Cognitive core/)
  })

  it('asks again when the permission set changes', async () => {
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
    await settle()
    assert.equal(mounted.length, 1)
    assert.match(wider.container.textContent, /not part of the Cognitive core/)
  })

  it('asks again when only the code changed, and says the code changed', async () => {
    const { open, mounted } = setup()
    open(manifest()).container.querySelector('button').click()
    const changed = open(manifest({ codeHash: 'c'.repeat(64) }))
    await settle()
    assert.equal(mounted.length, 1, 'the new code is not mounted before approval')
    assert.match(changed.container.textContent, /not part of the Cognitive core/)
    assert.match(changed.container.textContent, /code of "Sample app" changed/)
    changed.container.querySelector('button').click()
    assert.equal(mounted.length, 2)
    const again = open(manifest({ codeHash: 'c'.repeat(64) }))
    await settle()
    assert.equal(mounted.length, 3, 'approved code version mounts without asking')
    assert.doesNotMatch(again.container.textContent, /not part of the Cognitive core/)
  })

  it('does not run the app code before approval, only after it', () => {
    const dom = new JSDOM('<div></div>', { url: 'http://localhost' })
    const doc = dom.window.document
    let ran = 0
    const def = nnApps.registrar(
      manifest(),
      (d) => d,
      (registerView) => {
        ran++
        registerView({
          title: 'App',
          icon: 'folder',
          order: 1,
          kind: 'readonly',
          mount(ctx) {
            ctx.container.appendChild(doc.createTextNode('APP-BODY'))
            return {}
          },
        })
      },
    )
    assert.equal(typeof def.mount, 'function', 'the view is registered at boot')
    assert.equal(ran, 0, 'registering does not run the app')
    const container = doc.createElement('div')
    def.mount({ doc, container, payload: { meta: { workspaceId: 'ws-1' } } })
    assert.equal(ran, 0, 'the consent notice does not run the app')
    assert.doesNotMatch(container.textContent, /APP-BODY/)
    container.querySelector('button').click()
    assert.equal(ran, 1)
    assert.match(container.textContent, /APP-BODY/)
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

describe('nnApps.folderEntries', () => {
  it('shows the connected folder name plus the configured relative path', () => {
    const [entry] = nnApps.folderEntries(
      manifest(),
      { folder: 'sources/import' },
      'sample-domain',
      [],
    )
    assert.deepEqual(
      { id: entry.id, kind: entry.kind, level: entry.level, config: entry.config },
      { id: 'folder', kind: 'domain', level: 'read', config: 'folder' },
    )
    assert.equal(entry.label, 'sample-domain / sources / import')
  })

  it('says where the folder will resolve while none is connected', () => {
    const [entry] = nnApps.folderEntries(manifest(), { folder: 'sources' }, null, [])
    assert.match(entry.label, /domaiNN folder not connected yet; will resolve to sources inside it/)
  })

  it('flags a folder value the resolver would reject', () => {
    const [entry] = nnApps.folderEntries(manifest(), { folder: '../x' }, 'd', [])
    assert.match(entry.label, /invalid path "\.\.\/x"/)
  })

  it('lists a picked folder at the level of the key it was picked for', () => {
    const two = manifest({
      permissions: [
        { kind: 'read', folder: 'inbox' },
        { kind: 'modify', folder: 'out' },
      ],
      config: { inbox: { type: 'folder', default: 'a' }, out: { type: 'folder', default: 'b' } },
    })
    const entries = nnApps.folderEntries(two, { inbox: 'a', out: 'b' }, 'd', [
      { id: 'picked:in', name: 'in', mode: 'read', key: 'inbox' },
      { id: 'picked:out', name: 'out', mode: 'readwrite', key: 'out' },
    ])
    assert.deepEqual(
      entries.filter((e) => e.kind === 'picked').map((e) => [e.id, e.level]),
      [
        ['picked:in', 'read'],
        ['picked:out', 'modify'],
      ],
    )
  })

  it('lists picked folders at the highest level declared for their key', () => {
    const wide = manifest({
      permissions: [
        { kind: 'read', folder: 'folder' },
        { kind: 'modify', folder: 'folder' },
      ],
    })
    const entries = nnApps.folderEntries(wide, { folder: 'x' }, 'd', [
      { id: 'picked:photos', name: 'photos', mode: 'readwrite', key: 'folder' },
    ])
    assert.equal(
      entries.length,
      2,
      'one domain entry per config key, however many permissions use it',
    )
    assert.deepEqual(
      {
        id: entries[1].id,
        kind: entries[1].kind,
        level: entries[1].level,
        label: entries[1].label,
      },
      { id: 'picked:photos', kind: 'picked', level: 'modify', label: 'photos' },
    )
  })
})

/** A stand-in for the console's IndexedDB handle store. */
const memoryStore = () => {
  const map = new Map()
  return {
    map,
    get: async (k) => map.get(k),
    set: async (k, v) => void map.set(k, v),
    remove: async (k) => void map.delete(k),
  }
}

describe('nnApps.createGrantStore (resolver B memory)', () => {
  it('adds, lists, reads and removes a picked folder', async () => {
    const grants = nnApps.createGrantStore(memoryStore(), 'ws-1', 'sample-app')
    const photos = fakeDir({}, { name: 'My Photos' })
    const entry = await grants.add(photos, 'read')
    assert.deepEqual(entry, { id: 'picked:my-photos', name: 'My Photos', mode: 'read' })
    assert.deepEqual(await grants.list(), [entry])
    assert.equal(await grants.get(entry.id), photos)
    await grants.remove(entry.id)
    assert.deepEqual(await grants.list(), [])
    assert.equal(await grants.get(entry.id), null)
  })

  it('numbers two different folders with the same name, and reuses the grant for the same folder', async () => {
    const grants = nnApps.createGrantStore(memoryStore(), 'ws-1', 'sample-app')
    const first = fakeDir({}, { name: 'docs' })
    const second = fakeDir({}, { name: 'docs' })
    assert.equal((await grants.add(first, 'read')).id, 'picked:docs')
    assert.equal((await grants.add(second, 'read')).id, 'picked:docs-2')
    assert.equal((await grants.add(first, 'readwrite')).id, 'picked:docs')
    assert.equal((await grants.list()).length, 2)
    assert.equal((await grants.find('picked:docs')).mode, 'readwrite')
  })

  it('keys grants by workspace and app, and clear forgets only this app', async () => {
    const store = memoryStore()
    const mine = nnApps.createGrantStore(store, 'ws-1', 'sample-app')
    const other = nnApps.createGrantStore(store, 'ws-1', 'other-app')
    await mine.add(fakeDir({}, { name: 'a' }), 'read')
    await other.add(fakeDir({}, { name: 'b' }), 'read')
    await mine.clear()
    assert.deepEqual(await mine.list(), [])
    assert.equal((await other.list()).length, 1)
    assert.ok([...store.map.keys()].every((k) => k.startsWith('app-grant:ws-1:')))
  })

  it('lists nothing when the store is unusable', async () => {
    const broken = {
      get: async () => {
        throw new Error('no idb')
      },
    }
    assert.deepEqual(await nnApps.createGrantStore(broken, 'ws-1', 'a').list(), [])
  })
})

describe('resolver B through ctx.app.folder', () => {
  const setup = async (over = {}, pickedOpts = {}) => {
    const root = fakeDir({ docs: {} }, { name: 'sample-domain' })
    const grants = nnApps.createGrantStore(memoryStore(), 'ws-1', 'sample-app')
    const picked = fakeDir({ 'a.txt': 'hello' }, { name: 'photos', ...pickedOpts })
    const entry = await grants.add(picked, over.mode || 'read', 'folder')
    const services = nnApps.createServices({
      manifest: over.manifest || manifest(),
      workspaceId: 'ws-1',
      writer: { restore: async () => root, connect: async () => ({ ok: true, handle: root }) },
      ensurePermission: async (h) => h.queryPermission(),
      grants,
    })
    return { root, grants, picked, entry, services }
  }

  it('resolves a picked folder to its handle, read-only for a read declaration', async () => {
    const { services, entry } = await setup()
    const dir = await services.folder(entry.id)
    assert.ok(await dir.getFileHandle('a.txt'))
    assert.equal(dir.createWritable, undefined)
    await assert.rejects(dir.getFileHandle('new.txt', { create: true }), /not found/)
  })

  it('gives the real handle when the app declared modify', async () => {
    const { services, entry } = await setup({
      mode: 'readwrite',
      manifest: manifest({ permissions: [{ kind: 'modify', folder: 'folder' }] }),
    })
    const dir = await services.folder(entry.id)
    assert.ok(await dir.getFileHandle('new.txt', { create: true }))
  })

  it('a picked folder gets the level of the key it was picked for, not the highest of all keys', async () => {
    const two = manifest({
      permissions: [
        { kind: 'read', folder: 'inbox' },
        { kind: 'delete', folder: 'out' },
      ],
      config: { inbox: { type: 'folder', default: 'a' }, out: { type: 'folder', default: 'b' } },
    })
    const root = fakeDir({})
    const grants = nnApps.createGrantStore(memoryStore(), 'ws-1', 'sample-app')
    const readPick = fakeDir({ 'a.txt': 'x' }, { name: 'r' })
    const deletePick = fakeDir({ 'a.txt': 'x' }, { name: 'd' })
    const readEntry = await grants.add(readPick, 'read', 'inbox')
    const deleteEntry = await grants.add(deletePick, 'readwrite', 'out')
    const services = nnApps.createServices({
      manifest: two,
      workspaceId: 'ws-1',
      writer: { restore: async () => root },
      ensurePermission: async (h) => h.queryPermission(),
      grants,
    })
    const readDir = await services.folder(readEntry.id)
    assert.equal(readDir.removeEntry, undefined)
    assert.equal(readDir.createWritable, undefined)
    const deleteDir = await services.folder(deleteEntry.id)
    await deleteDir.removeEntry('a.txt')
    assert.deepEqual(Object.keys(deletePick._entries), [])
  })

  it('a picked folder of a modify key cannot be used to remove entries', async () => {
    const { services, entry, picked } = await setup({
      mode: 'readwrite',
      manifest: manifest({ permissions: [{ kind: 'modify', folder: 'folder' }] }),
    })
    const dir = await services.folder(entry.id)
    await assert.rejects(dir.removeEntry('a.txt'), (e) => e.code === 'not-authorized')
    assert.deepEqual(Object.keys(picked._entries), ['a.txt'])
  })

  it('rejects anything outside the authorized list', async () => {
    const { services, grants, entry } = await setup()
    await assert.rejects(services.folder('picked:nope'), (e) => e.code === 'not-authorized')
    await assert.rejects(services.folder('docs'), (e) => e.code === 'not-authorized')
    await grants.remove(entry.id)
    await assert.rejects(services.folder(entry.id), (e) => e.code === 'not-authorized')
  })

  it('refuses picked folders for an app with no folder permission', async () => {
    const { services, entry } = await setup({ manifest: manifest({ permissions: [] }) })
    await assert.rejects(services.folder(entry.id), (e) => e.code === 'not-authorized')
  })

  it('still resolves the domaiNN-relative folder (resolver A) by its config key', async () => {
    const { services } = await setup()
    assert.ok(
      await services.folder('folder').catch((e) => e.code),
      'resolver A answers (here: folder-not-found)',
    )
    await assert.rejects(services.folder('folder'), (e) => e.code === 'folder-not-found')
  })

  it('asks the browser again from a click when a stored handle needs re-confirmation', async () => {
    const { services, entry } = await setup({}, { permission: 'prompt', requestResult: 'granted' })
    assert.ok(await services.folder(entry.id))
  })

  it('reports permission-denied when the user refuses the re-confirmation', async () => {
    const { services, entry } = await setup({}, { permission: 'prompt', requestResult: 'denied' })
    await assert.rejects(services.folder(entry.id), (e) => e.code === 'permission-denied')
  })

  it('lists the folders with their state, without prompting', async () => {
    const { services, entry } = await setup({}, { permission: 'prompt', requestResult: 'granted' })
    const list = await services.folders()
    assert.deepEqual(
      list.map((e) => [e.id, e.kind, e.level, e.status]),
      [
        ['folder', 'domain', 'read', 'ready'],
        [entry.id, 'picked', 'read', 'needs-authorization'],
      ],
    )
  })

  it('tells subscribers when the folders change', async () => {
    const { services } = await setup()
    let calls = 0
    const stop = services.onFoldersChanged(() => calls++)
    await services.saveConfig({ label: 'a' })
    assert.equal(calls, 1)
    stop()
    await services.saveConfig({ label: 'b' })
    assert.equal(calls, 1)
  })
})

describe('access panel and revoke access', () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 5))
  const KEY = 'nn-app-consent:ws-1:sample-app'

  // A window with a stand-in nnFsa: `state.handle` is what the console has connected and
  // `state.pick` what showDirectoryPicker will return.
  const setup = (state, m = manifest()) => {
    const dom = new JSDOM('<div></div>', { url: 'http://localhost' })
    const win = dom.window
    const doc = win.document
    const store = memoryStore()
    state.store = store
    state.pickerCalls = []
    win.showDirectoryPicker = async (opts) => {
      state.pickerCalls.push(opts)
      if (state.abort) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
      return state.pick
    }
    win.nnFsa = {
      createIndexedDbStore: () => store,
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
      m,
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
    // Mounts the view again in a fresh container, as a later visit does.
    const open = () => {
      const fresh = doc.createElement('div')
      doc.body.appendChild(fresh)
      def.mount({ doc, container: fresh, payload: { meta: { workspaceId: 'ws-1' } } })
      return fresh
    }
    const container = open()
    const approve = async () => {
      container.querySelector('.nn-app-consent button').click()
      await tick()
    }
    const click = async (role, within = container) => {
      within.querySelector(`[data-role="${role}"]`).click()
      await tick()
    }
    const panel = () => container.querySelector('.nn-app-access')
    return { win, container, mounted, approve, click, panel, open }
  }

  it('shows the connected domaiNN folder and the folder it resolves to', async () => {
    const root = fakeDir(
      { apps: { 'sample-app': { 'config.json': '{"folder":"sources/import"}' } } },
      { name: 'sample-domain' },
    )
    const { approve, panel, container } = setup({ handle: root })
    await approve()
    assert.match(panel().textContent, /Authorized access/)
    assert.match(
      panel().querySelector('.nn-app-access-domain').textContent,
      /Connected: sample-domain/,
    )
    assert.equal(panel().querySelector('[data-role="connect"]'), null)
    assert.match(
      panel().querySelector('.nn-app-access-folders').textContent,
      /sample-domain \/ sources \/ import \(config "folder"\)/,
    )
    assert.equal(
      panel().querySelector('.nn-app-access-folders .nn-app-access-level').textContent,
      'read',
    )
    assert.match(panel().textContent, /does not reveal the full disk path/)
    assert.ok(container.querySelector('.nn-app-body'), 'the panel sits above the app body')
  })

  it('says Not connected, offers Connect and Add folder without any failed scan, and updates on connect', async () => {
    const state = { handle: null, next: fakeDir({}, { name: 'sample-domain' }) }
    const { approve, click, panel } = setup(state)
    await approve()
    assert.match(panel().querySelector('.nn-app-access-domain').textContent, /Not connected/)
    assert.match(
      panel().textContent,
      /domaiNN folder not connected yet; will resolve to sources inside it/,
    )
    assert.ok(panel().querySelector('[data-role="add-folder"]'))
    await click('connect', panel())
    assert.match(
      panel().querySelector('.nn-app-access-domain').textContent,
      /Connected: sample-domain/,
    )
    assert.equal(panel().querySelector('[data-role="connect"]'), null)
    assert.match(panel().textContent, /sample-domain \/ sources/)
  })

  it('updates when the config folder is saved', async () => {
    const root = fakeDir({}, { name: 'sample-domain' })
    const { mounted, approve, panel } = setup({ handle: root })
    await approve()
    await mounted[0].app.saveConfig({ label: 'Mine' })
    await tick()
    assert.match(panel().textContent, /sample-domain \/ sources/)
  })

  it('shows the live folder value in the consent notice, not the manifest default', async () => {
    const root = fakeDir(
      { apps: { 'sample-app': { 'config.json': '{"folder":"docs"}' } }, docs: {} },
      { name: 'sample-domain' },
    )
    const { container } = setup({ handle: root })
    await tick()
    assert.match(container.querySelector('.nn-app-consent-list').textContent, /currently docs/)
  })

  it('asks again when config.json changes an approved folder value outside the console', async () => {
    const root = fakeDir({ docs: {}, sources: {} }, { name: 'sample-domain' })
    const { approve, mounted, open } = setup({ handle: root })
    await approve()
    assert.equal(mounted.length, 1)
    root._entries.apps = { 'sample-app': { 'config.json': '{"folder":"docs"}' } }
    const fresh = open()
    await tick()
    assert.equal(mounted.length, 1, 'not mounted before a new approval')
    assert.match(fresh.textContent, /not part of the Cognitive core/)
    assert.match(fresh.querySelector('.nn-app-consent-list').textContent, /currently docs/)
    fresh.querySelector('.nn-app-consent button').click()
    await tick()
    assert.equal(mounted.length, 2)
    const again = open()
    await tick()
    assert.equal(mounted.length, 3, 'the new value is approved now')
    assert.doesNotMatch(again.textContent, /not part of the Cognitive core/)
  })

  it('mounts without asking again when the approved folder values are unchanged', async () => {
    const root = fakeDir({ sources: {} }, { name: 'sample-domain' })
    const { approve, mounted, open } = setup({ handle: root })
    await approve()
    open()
    await tick()
    assert.equal(mounted.length, 2)
  })

  it('a running app cannot use a folder value changed after its approval', async () => {
    const root = fakeDir({ docs: {}, sources: {} }, { name: 'sample-domain' })
    const { approve, mounted } = setup({ handle: root })
    await approve()
    assert.ok(await mounted[0].app.folder('folder'))
    root._entries.apps = { 'sample-app': { 'config.json': '{"folder":"docs"}' } }
    await assert.rejects(mounted[0].app.folder('folder'), (e) => e.code === 'consent-required')
  })

  it('the app cannot widen its own folder through saveConfig', async () => {
    const root = fakeDir({ docs: {}, sources: {} }, { name: 'sample-domain' })
    const { approve, mounted } = setup({ handle: root })
    await approve()
    await assert.rejects(
      mounted[0].app.saveConfig({ folder: '.cognnitive' }),
      (e) => e.code === 'folder-not-writable',
    )
    assert.equal(root._entries.apps, undefined)
  })

  it('adds a picked folder (read mode for a read declaration), lists it, and the app can use it', async () => {
    const picked = fakeDir({ 'a.txt': 'x' }, { name: 'photos' })
    const state = { handle: null, pick: picked }
    const { approve, click, panel, mounted } = setup(state)
    await approve()
    await click('add-folder', panel())
    assert.deepEqual(state.pickerCalls, [{ mode: 'read' }])
    const item = panel().querySelector('[data-folder-id="picked:photos"]')
    assert.match(item.textContent, /photos/)
    assert.equal(item.querySelector('.nn-app-access-level').textContent, 'read')
    assert.ok(item.querySelector('[data-role="remove"]'))
    const dir = await mounted[0].app.folder('picked:photos')
    assert.ok(await dir.getFileHandle('a.txt'))
  })

  it('picks a folder for one key, at that key level', async () => {
    const two = manifest({
      permissions: [
        { kind: 'read', folder: 'inbox' },
        { kind: 'modify', folder: 'out' },
      ],
      config: { inbox: { type: 'folder', default: 'a' }, out: { type: 'folder', default: 'b' } },
    })
    const state = { handle: null, pick: fakeDir({}, { name: 'work' }) }
    const { approve, click, panel } = setup(state, two)
    await approve()
    panel().querySelector('[data-role="add-folder"][data-key="inbox"]').click()
    await tick()
    assert.deepEqual(state.pickerCalls, [{ mode: 'read' }])
    state.pick = fakeDir({}, { name: 'other' })
    panel().querySelector('[data-role="add-folder"][data-key="out"]').click()
    await tick()
    assert.deepEqual(state.pickerCalls[1], { mode: 'readwrite' })
    const entries = state.store.map.get('app-grant:ws-1:sample-app:index')
    assert.deepEqual(
      entries.map((e) => [e.key, e.mode]),
      [
        ['inbox', 'read'],
        ['out', 'readwrite'],
      ],
    )
  })

  it('asks for readwrite only when the declared level needs it', async () => {
    const state = { handle: null, pick: fakeDir({}, { name: 'work' }) }
    const { approve, click, panel } = setup(
      state,
      manifest({ permissions: [{ kind: 'modify', folder: 'folder' }] }),
    )
    await approve()
    await click('add-folder', panel())
    assert.deepEqual(state.pickerCalls, [{ mode: 'readwrite' }])
  })

  it('does nothing when the picker is cancelled', async () => {
    const state = { handle: null, abort: true }
    const { approve, click, panel } = setup(state)
    await approve()
    await click('add-folder', panel())
    assert.equal(panel().querySelector('[data-folder-id^="picked:"]'), null)
    assert.equal(panel().querySelector('.nn-app-access-msg').textContent, '')
  })

  it('has no Add folder button for an app without a folder permission', async () => {
    const { approve, panel } = setup({ handle: null }, manifest({ permissions: [], config: {} }))
    await approve()
    assert.equal(panel().querySelector('[data-role="add-folder"]'), null)
  })

  it('removes one grant and keeps the others', async () => {
    const state = { handle: null, pick: fakeDir({}, { name: 'one' }) }
    const { approve, click, panel, mounted } = setup(state)
    await approve()
    await click('add-folder', panel())
    state.pick = fakeDir({}, { name: 'two' })
    await click('add-folder', panel())
    await click('remove', panel().querySelector('[data-folder-id="picked:one"]'))
    assert.equal(panel().querySelector('[data-folder-id="picked:one"]'), null)
    assert.ok(panel().querySelector('[data-folder-id="picked:two"]'))
    await assert.rejects(mounted[0].app.folder('picked:one'), (e) => e.code === 'not-authorized')
  })

  it('shows Re-authorize next to a stored folder the browser wants confirmed again', async () => {
    const state = { handle: null, pick: fakeDir({}, { name: 'photos' }) }
    const { approve, click, panel } = setup(state)
    await approve()
    await click('add-folder', panel())
    state.pick._state.permission = 'prompt'
    state.pick._state.requestResult = 'granted'
    const entry = state.store.map.get('app-grant:ws-1:sample-app:index')[0]
    assert.equal(entry.id, 'picked:photos')
    // The panel only redraws on a change; a connect/save/add does that.
    state.pick = fakeDir({}, { name: 'other' })
    await click('add-folder', panel())
    const item = panel().querySelector('[data-folder-id="picked:photos"]')
    assert.ok(item.querySelector('[data-role="reauthorize"]'))
    await click('reauthorize', item)
    assert.equal(
      panel().querySelector('[data-folder-id="picked:photos"] [data-role="reauthorize"]'),
      null,
    )
  })

  it('revoke clears the stored consent, shows the notice, and the app cannot use anything', async () => {
    const root = fakeDir({}, { name: 'sample-domain' })
    const state = { handle: root, pick: fakeDir({}, { name: 'photos' }) }
    const { win, container, mounted, approve, click, panel } = setup(state)
    await approve()
    await click('add-folder', panel())
    assert.ok(win.localStorage.getItem(KEY))
    const revoke = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Revoke access',
    )
    assert.doesNotMatch(revoke.className, /error|danger/, 'calm outline button, not red')
    revoke.click()
    await tick()
    assert.equal(win.localStorage.getItem(KEY), null)
    assert.match(container.textContent, /not part of the Cognitive core/)
    assert.doesNotMatch(container.textContent, /APP-BODY|Authorized access/)
    assert.equal(mounted.length, 1)
    await assert.rejects(mounted[0].app.folder('folder'), (e) => e.code === 'revoked')
    await assert.rejects(mounted[0].app.folder('picked:photos'), (e) => e.code === 'revoked')
    assert.deepEqual(await mounted[0].app.connect(), { ok: false, reason: 'revoked' })
  })

  it('revoke forgets every folder grant but keeps the domaiNN handle and config.json, and re-approval starts clean', async () => {
    const root = fakeDir(
      { apps: { 'sample-app': { 'config.json': '{"folder":"docs"}' } }, docs: { 'a.txt': 'x' } },
      { name: 'sample-domain' },
    )
    const state = { handle: root, pick: fakeDir({}, { name: 'photos' }) }
    const { container, mounted, approve, click, panel } = setup(state)
    await approve()
    await click('add-folder', panel())
    assert.ok(state.store.map.get('app-grant:ws-1:sample-app:index'))
    state.store.map.set('some-workspace-id', root) // the "Save changes" handle lives in the same store
    ;[...container.querySelectorAll('button')]
      .find((b) => b.textContent === 'Revoke access')
      .click()
    await tick()
    assert.equal(state.handle, root, 'the handle the console restores is unchanged')
    assert.equal(state.store.map.get('some-workspace-id'), root)
    assert.equal(root._entries.apps['sample-app']['config.json'], '{"folder":"docs"}')
    assert.deepEqual(
      [...state.store.map.keys()].filter((k) => k.startsWith('app-grant:')),
      [],
    )
    await approve()
    assert.equal(mounted.length, 2)
    assert.match(container.textContent, /APP-BODY/)
    assert.equal(
      panel().querySelector('[data-folder-id^="picked:"]'),
      null,
      'no folder survives a revoke',
    )
    assert.ok(await mounted[1].app.folder('folder'), 'the config-based folder works again')
  })
  it('the old instance stays dead after revoke and re-approval (fresh state per start)', async () => {
    const root = fakeDir({ docs: { 'a.txt': 'x' } }, { name: 'sample-domain' })
    const state = { handle: root, pick: fakeDir({}, { name: 'photos' }) }
    const { container, mounted, approve, panel } = setup(state)
    await approve()
    ;[...container.querySelectorAll('button')]
      .find((b) => b.textContent === 'Revoke access')
      .click()
    await tick()
    await approve()
    assert.equal(mounted.length, 2)
    await assert.rejects(mounted[0].app.folder('folder'), (e) => e.code === 'revoked')
    await assert.rejects(mounted[0].app.saveConfig({ label: 'x' }), (e) => e.code === 'revoked')
    assert.deepEqual(await mounted[0].app.connect(), { ok: false, reason: 'revoked' })
    assert.ok(panel(), 'the new instance has its panel')
    assert.equal(
      (await mounted[1].app.saveConfig({ label: 'x' }).catch((e) => e.code)) === 'revoked',
      false,
      'the new instance works',
    )
  })

  it('reports a failing grant clear to the user instead of swallowing it', async () => {
    const root = fakeDir({}, { name: 'sample-domain' })
    const state = { handle: root, pick: fakeDir({}, { name: 'photos' }) }
    const { container, approve, click, panel } = setup(state)
    await approve()
    await click('add-folder', panel())
    state.store.remove = async () => {
      throw new Error('disk on fire')
    }
    ;[...container.querySelectorAll('button')]
      .find((b) => b.textContent === 'Revoke access')
      .click()
    await tick()
    assert.match(container.textContent, /could not (forget|remove|clear)[^]*disk on fire/i)
  })
})
