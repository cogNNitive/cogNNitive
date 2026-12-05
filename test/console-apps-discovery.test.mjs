import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import {
  appManifestProblems,
  APP_PERMISSION_LEVELS,
  discoverViews,
  wrapView,
  viewsHeader,
} from '../scripts/console-views.mjs'
import { consoleDir } from './helpers/console-boot.mjs'

const nnApps = createRequire(import.meta.url)(join(consoleDir, 'nn-apps.js'))

const valid = (over = {}) => ({
  id: 'sample-app',
  name: 'Sample app',
  description: 'Lists the files of a folder.',
  runtime: 'browser',
  permissions: [{ kind: 'read', folder: 'folder' }],
  config: { folder: { type: 'folder', default: 'sources' } },
  ...over,
})

describe('app.json validation', () => {
  it('accepts a complete browser app', () => {
    assert.deepEqual(appManifestProblems(valid()), [])
  })

  it('keeps the permission scale in step with the browser lib', () => {
    assert.deepEqual(APP_PERMISSION_LEVELS, nnApps.PERMISSION_LEVELS)
  })

  it('rejects runtime "process" as not supported yet', () => {
    const problems = appManifestProblems(valid({ runtime: 'process' }))
    assert.equal(problems.length, 1)
    assert.match(problems[0], /runtime "process" is not supported yet/)
  })

  it('rejects any other runtime', () => {
    assert.match(appManifestProblems(valid({ runtime: 'deno' })).join('\n'), /runtime/)
    assert.match(appManifestProblems(valid({ runtime: undefined })).join('\n'), /runtime/)
  })

  it('rejects an unknown permission kind, naming the known ones', () => {
    const problems = appManifestProblems(
      valid({ permissions: [{ kind: 'admin', folder: 'folder' }] }),
    )
    assert.match(problems.join('\n'), /permissions\[0\]\.kind "admin"/)
    assert.match(problems.join('\n'), /known: read, modify, delete\)/)
  })

  it('rejects a folder permission that names no folder config key', () => {
    assert.match(
      appManifestProblems(valid({ permissions: [{ kind: 'read', folder: 'nope' }] })).join('\n'),
      /permissions\[0\]\.folder "nope"/,
    )
    assert.match(
      appManifestProblems(valid({ permissions: [{ kind: 'read' }] })).join('\n'),
      /permissions\[0\]\.folder/,
    )
    assert.match(
      appManifestProblems(
        valid({
          permissions: [{ kind: 'read', folder: 'label' }],
          config: { label: { type: 'string', default: 'x' } },
        }),
      ).join('\n'),
      /not a folder/,
    )
  })

  it('rejects the execute level with a clear message, folder or not', () => {
    for (const permissions of [[{ kind: 'execute' }], [{ kind: 'execute', folder: 'folder' }]]) {
      const text = appManifestProblems(valid({ permissions })).join('\n')
      assert.match(text, /permissions\[0\]\.kind "execute" is not supported/)
      assert.match(text, /read, modify, delete/)
    }
  })

  it('rejects a folder default that points into .cognnitive', () => {
    const config = { folder: { type: 'folder', default: '.cognnitive/x' } }
    assert.match(
      appManifestProblems(valid({ config })).join('\n'),
      /config\.folder\.default[^]*\.cognnitive/,
    )
  })

  it('rejects a bad id, missing text fields, unknown keys and a bad config schema', () => {
    const joined = appManifestProblems(
      valid({
        id: 'Bad Id',
        name: '',
        description: 3,
        extra: true,
        config: { folder: { type: 'number', default: 1 } },
      }),
    ).join('\n')
    assert.match(joined, /id/)
    assert.match(joined, /name/)
    assert.match(joined, /description/)
    assert.match(joined, /extra/)
    assert.match(joined, /config\.folder\.type/)
    assert.match(joined, /config\.folder\.default/)
  })

  it('rejects a non-object', () => {
    assert.equal(appManifestProblems(null).length, 1)
    assert.equal(appManifestProblems([]).length, 1)
  })
})

describe('app discovery', () => {
  let root
  let packagesDir
  const write = async (rel, text) => {
    await mkdir(join(root, rel, '..'), { recursive: true })
    await writeFile(join(root, rel), text)
  }
  const VIEW =
    "registerView({ title: 'Lister', icon: 'folder', order: 900, kind: 'readonly', mount() {} })"

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-apps-'))
    packagesDir = join(root, 'packages')
    await write('domain/domaiNN_NN.md', '---\nworkspace_id: ws\n---\n')
    // Installed copy under the domain, as hydrate_blueprint writes it.
    const pkg = 'domain/specs/bluepriNNts/sample-blueprint/V_0-1-0/apps/sample-app'
    await write(`${pkg}/app.json`, JSON.stringify(valid()))
    await write(`${pkg}/view.js`, VIEW)
    // A package in the packages dir for a model that references it.
    const other = 'packages/other-demo/apps/lister-two'
    await write(`${other}/app.json`, JSON.stringify(valid({ id: 'lister-two' })))
    await write(`${other}/view.js`, VIEW)
  })

  after(() => rm(root, { recursive: true, force: true }))

  it('finds an app of an installed blueprint package with no model yet', async () => {
    const views = await discoverViews({ domainRoot: join(root, 'domain'), packagesDir })
    const app = views.find((v) => v.id === 'sample-app')
    assert.ok(app, 'sample-app is discovered')
    assert.equal(app.origin, 'app')
    assert.equal(app.source, 'bluepriNNt:sample-blueprint/apps/sample-app/view.js')
    assert.equal(app.app.id, 'sample-app')
    assert.match(app.app.codeHash, /^[0-9a-f]{64}$/)
    assert.notEqual(app.app.codeHash, app.sha256, 'the page hash also covers app.json')
  })

  it('changes the page hash, not the code hash, when only app.json changes', async () => {
    const dir = 'hash/specs/bluepriNNts/sample-blueprint/V_0-1-0/apps/sample-app'
    await write(`${dir}/view.js`, VIEW)
    await write(`${dir}/app.json`, JSON.stringify(valid()))
    const before = (await discoverViews({ domainRoot: join(root, 'hash'), packagesDir })).find(
      (v) => v.id === 'sample-app',
    )
    await write(`${dir}/app.json`, JSON.stringify(valid({ permissions: [] })))
    const after = (await discoverViews({ domainRoot: join(root, 'hash'), packagesDir })).find(
      (v) => v.id === 'sample-app',
    )
    assert.notEqual(before.sha256, after.sha256)
    assert.equal(before.app.codeHash, after.app.codeHash)
  })

  it('prefers the copy installed in the domaiNN over the shared packages folder, even for an unversioned parent_spec', async () => {
    await write('pref/specs/bluepriNNts/other-demo/V_0-1-0/apps/lister-two/view.js', VIEW)
    await write(
      'pref/specs/bluepriNNts/other-demo/V_0-1-0/apps/lister-two/app.json',
      JSON.stringify(valid({ id: 'lister-two', name: 'Installed copy' })),
    )
    const views = await discoverViews({
      domainRoot: join(root, 'pref'),
      specNames: ['other-demo'],
      packagesDir,
    })
    assert.equal(views.find((v) => v.id === 'lister-two').app.name, 'Installed copy')
  })

  it('finds an app of a package a model references', async () => {
    const views = await discoverViews({
      domainRoot: join(root, 'domain'),
      specNames: ['other-demo_V_0-1-0'],
      packagesDir,
    })
    assert.ok(views.some((v) => v.id === 'lister-two'))
  })

  it('inlines an app view with the app registrar and lists it in the header', async () => {
    const views = await discoverViews({ domainRoot: join(root, 'domain'), packagesDir })
    const app = views.find((v) => v.id === 'sample-app')
    const script = wrapView(app)
    assert.match(script, /nnApps\.registrar\(/)
    assert.match(script, /nnConsole\.viewRegistrar\("sample-app"/)
    assert.match(script, /"codeHash":"[0-9a-f]{64}"/)
    assert.match(
      viewsHeader([app]),
      /^sample-app app bluepriNNt:sample-blueprint\/apps\/sample-app\/view\.js sha256:[0-9a-f]{12}$/m,
    )
  })

  it('does not run the app code when the page loads, only after the app is approved', async () => {
    const views = await discoverViews({ domainRoot: join(root, 'domain'), packagesDir })
    const found = views.find((v) => v.id === 'sample-app')
    const view = {
      ...found,
      code:
        'globalThis.__nnAppRan = (globalThis.__nnAppRan || 0) + 1\n' +
        "registerView({ title: 'X', icon: 'folder', order: 1, kind: 'readonly', mount(ctx) { ctx.container.textContent = 'BODY'; return {} } })",
    }
    const script = wrapView(view)
      .replace(/^<script[^>]*>\n/, '')
      .replace(/\n<\/script>$/, '')
    const registered = []
    const sandbox = {
      nnApps,
      nnConsole: { viewRegistrar: () => (def) => (registered.push(def), def.id) },
    }
    vm.runInNewContext(script, sandbox)
    assert.equal(registered.length, 1, 'the view is registered at boot')
    assert.equal(sandbox.__nnAppRan, undefined, 'the app code has not run at boot')
    const dom = new JSDOM('<div></div>', { url: 'http://localhost' })
    const doc = dom.window.document
    const container = doc.createElement('div')
    registered[0].mount({ doc, container, payload: { meta: { workspaceId: 'ws' } } })
    assert.equal(sandbox.__nnAppRan, undefined, 'the consent notice does not run it either')
    container.querySelector('button').click()
    assert.equal(sandbox.__nnAppRan, 1)
    assert.match(container.textContent, /BODY/)
  })

  it('rejects an app whose app.json is invalid, naming the file', async () => {
    await write(
      'bad/specs/bluepriNNts/apps-bad/V_0-1-0/apps/p/app.json',
      JSON.stringify(valid({ id: 'p', runtime: 'process' })),
    )
    await write('bad/specs/bluepriNNts/apps-bad/V_0-1-0/apps/p/view.js', VIEW)
    await assert.rejects(
      discoverViews({ domainRoot: join(root, 'bad'), packagesDir }),
      /apps\/p\/app\.json[\s\S]*not supported yet/,
    )
  })

  it('rejects an app folder whose name differs from its id', async () => {
    await write(
      'mismatch/specs/bluepriNNts/apps-x/V_0-1-0/apps/folder-name/app.json',
      JSON.stringify(valid({ id: 'other-id' })),
    )
    await write('mismatch/specs/bluepriNNts/apps-x/V_0-1-0/apps/folder-name/view.js', VIEW)
    await assert.rejects(
      discoverViews({ domainRoot: join(root, 'mismatch'), packagesDir }),
      /folder "folder-name" must match the app id "other-id"/,
    )
  })

  it('rejects an app with no view.js', async () => {
    await write(
      'noview/specs/bluepriNNts/apps-y/V_0-1-0/apps/sample-app/app.json',
      JSON.stringify(valid()),
    )
    await assert.rejects(
      discoverViews({ domainRoot: join(root, 'noview'), packagesDir }),
      /view\.js/,
    )
  })

  it('rejects a view.js that is an ES module', async () => {
    await write(
      'esm/specs/bluepriNNts/apps-z/V_0-1-0/apps/sample-app/app.json',
      JSON.stringify(valid()),
    )
    await write('esm/specs/bluepriNNts/apps-z/V_0-1-0/apps/sample-app/view.js', 'export default 1')
    await assert.rejects(discoverViews({ domainRoot: join(root, 'esm'), packagesDir }), /export/)
  })

  it('rejects an app id that clashes with a view id', async () => {
    await write('clash/consoles/views/sample-app.js', VIEW)
    await write(
      'clash/specs/bluepriNNts/sample-blueprint/V_0-1-0/apps/sample-app/app.json',
      JSON.stringify(valid()),
    )
    await write('clash/specs/bluepriNNts/sample-blueprint/V_0-1-0/apps/sample-app/view.js', VIEW)
    await assert.rejects(
      discoverViews({ domainRoot: join(root, 'clash'), packagesDir }),
      /duplicate view id "sample-app"/,
    )
  })

  it('ignores a package with no apps folder', async () => {
    await write('plain/specs/bluepriNNts/plain/V_0-1-0/spec_NN.md', '# x')
    const views = await discoverViews({ domainRoot: join(root, 'plain'), packagesDir })
    assert.deepEqual(views, [])
  })

  it('resolves the views and the apps of one blueprint from the same root', async () => {
    // parent_spec names V_0-9-0 but only V_0-10-0 is installed: views and apps must not
    // come from different versions (neither adopts the other version; both use the flat
    // package folder).
    const base = 'same/specs/bluepriNNts/foo'
    await write('same/domaiNN_NN.md', '---\nworkspace_id: ws\n---\n')
    await write(`${base}/V_0-10-0/assets/console-view-v10.js`, VIEW)
    await write(`${base}/V_0-10-0/apps/app-v10/app.json`, JSON.stringify(valid({ id: 'app-v10' })))
    await write(`${base}/V_0-10-0/apps/app-v10/view.js`, VIEW)
    await write(`${base}/assets/console-view-flat.js`, VIEW)
    await write(`${base}/apps/app-flat/app.json`, JSON.stringify(valid({ id: 'app-flat' })))
    await write(`${base}/apps/app-flat/view.js`, VIEW)
    const views = await discoverViews({
      domainRoot: join(root, 'same'),
      specNames: ['foo_V_0-9-0'],
      packagesDir,
    })
    const ids = views.map((v) => v.id).sort()
    assert.deepEqual(ids, ['app-flat', 'flat'])
  })
})
