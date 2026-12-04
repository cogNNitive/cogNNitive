/**
 * Domain console: apps (experimental).
 *
 * An app is an independent unit of a blueprint package (`apps/<app-id>/app.json` +
 * `view.js`). Its UI is a console view, so it is registered through the same
 * `registerView` as any view; this module wraps that registration with
 *
 *   - a consent notice shown before the view first mounts (capability levels, not
 *     publisher identity; re-asked when the permission set changes),
 *   - `ctx.app`: the app's config (persisted in the domaiNN as `apps/<id>/config.json`)
 *     and `folder(key)`, which resolves a configured folder to a directory handle.
 *
 * The folder contract is the seam: the app asks for a folder by config key and does not
 * know where the handle comes from. Resolver A (implemented) reads the key's value as a
 * path relative to the connected domaiNN folder. A resolver B (the user picks any folder
 * and the handle is remembered) can slot in behind `folder()` later.
 *
 * `manifest` objects arrive already validated by the exporter (scripts/console-views.mjs,
 * which also stamps `codeHash`); nothing here fetches anything.
 *
 * No build step; the DOM, storage and FSA writer are injected so this stays testable.
 */
;(function (root) {
  'use strict'

  /** Weakest to strongest. `execute` is always the highest-impact level. */
  var PERMISSION_LEVELS = ['read', 'modify', 'delete', 'execute']

  var LEVEL_TEXT = {
    read: 'Read the files in',
    modify: 'Create and change files in',
    delete: 'Delete files in',
    execute: 'Run scripts or commands',
  }

  function fail(code, message) {
    var err = new Error(message)
    err.code = code
    return err
  }

  function levelRank(kind) {
    return PERMISSION_LEVELS.indexOf(kind)
  }

  function highestLevel(permissions) {
    var best = -1
    ;(permissions || []).forEach(function (p) {
      best = Math.max(best, levelRank(p && p.kind))
    })
    return best < 0 ? null : PERMISSION_LEVELS[best]
  }

  /**
   * One line of plain language per declared permission, with its level. `values` (the
   * effective config) names the folder the key currently points at.
   */
  function permissionLines(manifest, values) {
    return (manifest.permissions || []).map(function (p) {
      var text = LEVEL_TEXT[p.kind] || p.kind
      if (p.folder) {
        var current = values && typeof values[p.folder] === 'string' ? values[p.folder] : null
        text +=
          p.kind === 'execute'
            ? ', scoped to the folder'
            : ' the folder'
        text += ' "' + p.folder + '"' + (current !== null ? ' (currently ' + current + ')' : '')
      }
      return { level: p.kind, text: text }
    })
  }

  /**
   * What the app can reach right now, one line per declared permission. A browser exposes a
   * directory handle's name, never its disk path, so a folder is shown as the connected
   * domaiNN folder's name plus the configured relative path; `folderName` is null while no
   * folder is connected.
   */
  function accessLines(manifest, values, folderName) {
    return (manifest.permissions || []).map(function (p) {
      var text = LEVEL_TEXT[p.kind] || p.kind
      if (p.folder) {
        text += (p.kind === 'execute' ? ' in' : '') + ' folder "' + p.folder + '": '
        var value = values && values[p.folder]
        var segments
        try {
          segments = folderSegments(value)
        } catch (err) {
          return { level: p.kind, text: text + 'invalid path ' + JSON.stringify(value) }
        }
        text += folderName
          ? [folderName].concat(segments).join(' / ')
          : 'domaiNN folder not connected yet; will resolve to ' + segments.join('/') + ' inside it'
      }
      return { level: p.kind, text: text }
    })
  }

  /** The permission set as one order-independent string; consent is keyed on it. */
  function canonicalPermissions(permissions) {
    return (permissions || [])
      .map(function (p) {
        return p.kind + ':' + (p.folder || '')
      })
      .sort()
      .join('|')
  }

  /** What an approval remembers: the permission set and the code that was running. */
  function consentRecord(manifest) {
    return {
      permissions: canonicalPermissions(manifest.permissions),
      codeHash: String(manifest.codeHash || ''),
    }
  }

  /**
   * ask: the permission set is new or changed (or the record is unusable), so approval is
   * required. codeChanged: only the code differs, which gets an info line, not a new
   * approval.
   */
  function consentDecision(record, manifest) {
    var now = consentRecord(manifest)
    if (!record || typeof record.permissions !== 'string' || record.permissions !== now.permissions) {
      return { ask: true, codeChanged: false }
    }
    return { ask: false, codeChanged: record.codeHash !== now.codeHash }
  }

  function consentKey(workspaceId, appId) {
    return 'nn-app-consent:' + String(workspaceId || 'no-workspace') + ':' + String(appId)
  }

  /** Approvals live in browser storage; when it is blocked the app is simply asked every time. */
  function createConsentStore(storage) {
    return {
      get: function (workspaceId, appId) {
        try {
          var raw = storage.getItem(consentKey(workspaceId, appId))
          return raw ? JSON.parse(raw) : null
        } catch (err) {
          return null
        }
      },
      set: function (workspaceId, appId, record) {
        try {
          storage.setItem(consentKey(workspaceId, appId), JSON.stringify(record))
        } catch (err) {
          /* storage blocked: the next visit asks again */
        }
      },
      remove: function (workspaceId, appId) {
        try {
          storage.removeItem(consentKey(workspaceId, appId))
        } catch (err) {
          /* storage blocked: nothing was stored */
        }
      },
    }
  }

  /**
   * Resolver A. A folder value is a path relative to the domaiNN folder: no absolute or
   * drive path, no `..`, nothing that could leave the domain root. Returns the segments.
   */
  function folderSegments(value) {
    if (typeof value !== 'string') throw fail('invalid-path', 'The folder must be a text path.')
    if (/[\u0000-\u001f]/.test(value)) throw fail('invalid-path', 'The folder contains control characters.')
    var text = value.trim()
    if (/^[\\/]/.test(text) || /^[A-Za-z]:/.test(text)) {
      throw fail('invalid-path', 'The folder must be relative to the domaiNN folder.')
    }
    var segments = text.split(/[\\/]+/).filter(function (s) {
      return s !== '' && s !== '.'
    })
    if (segments.length === 0) throw fail('invalid-path', 'The folder is empty.')
    segments.forEach(function (s) {
      if (s === '..') throw fail('invalid-path', 'The folder must stay inside the domaiNN folder.')
      if (s.indexOf(':') >= 0) throw fail('invalid-path', 'The folder contains an invalid character.')
    })
    return segments
  }

  /** Walks `value` from the domaiNN folder handle; never creates anything. */
  async function resolveFolder(rootHandle, value) {
    var segments = folderSegments(value)
    var dir = rootHandle
    for (var i = 0; i < segments.length; i++) {
      try {
        dir = await dir.getDirectoryHandle(segments[i])
      } catch (err) {
        if (err && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
          throw fail('folder-not-found', 'Folder not found: ' + segments.slice(0, i + 1).join('/'))
        }
        throw err
      }
    }
    return dir
  }

  /** A directory handle that can only list and read: what a `read` declaration receives. */
  function readOnlyDir(dir) {
    function wrap(handle) {
      return handle.kind === 'directory' ? readOnlyDir(handle) : readOnlyFile(handle)
    }
    return {
      kind: 'directory',
      name: dir.name,
      getFileHandle: async function (name) {
        return readOnlyFile(await dir.getFileHandle(name))
      },
      getDirectoryHandle: async function (name) {
        return readOnlyDir(await dir.getDirectoryHandle(name))
      },
      keys: function () {
        return dir.keys()
      },
      values: async function* () {
        for await (var handle of dir.values()) yield wrap(handle)
      },
      entries: async function* () {
        for await (var handle of dir.values()) yield [handle.name, wrap(handle)]
      },
    }
  }

  function readOnlyFile(file) {
    return {
      kind: 'file',
      name: file.name,
      getFile: function () {
        return file.getFile()
      },
    }
  }

  function defaults(manifest) {
    var out = {}
    Object.keys(manifest.config || {}).forEach(function (key) {
      out[key] = manifest.config[key].default
    })
    return out
  }

  async function configFile(rootHandle, manifest, create) {
    var apps = await rootHandle.getDirectoryHandle('apps', { create: create })
    var dir = await apps.getDirectoryHandle(manifest.id, { create: create })
    return dir.getFileHandle('config.json', { create: create })
  }

  /** The effective config: the manifest defaults under whatever `config.json` holds. */
  async function readConfig(rootHandle, manifest) {
    var values = defaults(manifest)
    try {
      var file = await (await configFile(rootHandle, manifest, false)).getFile()
      var stored = JSON.parse(await file.text())
      Object.keys(values).forEach(function (key) {
        if (stored && typeof stored[key] === 'string') values[key] = stored[key]
      })
    } catch (err) {
      /* no file, or not JSON: the defaults stand */
    }
    return values
  }

  /** Writes `apps/<id>/config.json`; only declared keys, folders validated first. */
  async function writeConfig(rootHandle, manifest, values) {
    var out = {}
    Object.keys(manifest.config || {}).forEach(function (key) {
      var value = values && values[key]
      if (typeof value !== 'string') return
      if (manifest.config[key].type === 'folder') folderSegments(value)
      out[key] = value
    })
    var file = await configFile(rootHandle, manifest, true)
    var writable = await file.createWritable()
    await writable.write(JSON.stringify(out, null, 2) + '\n')
    await writable.close()
    return out
  }

  /**
   * `ctx.app` for one app. `writer` is the nnFsa writer (restore/connect) and
   * `ensurePermission` the nnFsa permission prompt; both are injected.
   */
  function createServices(options) {
    var manifest = options.manifest
    var workspaceId = options.workspaceId
    var writer = options.writer
    var ensurePermission = options.ensurePermission
    // `state.active` is flipped by the console, never by the app: false after a revoke.
    var state = options.state || { active: true }
    var onChange = options.onChange || function () {}

    async function connected() {
      if (!state.active) throw fail('revoked', 'Access to this app was revoked.')
      var handle = workspaceId ? await writer.restore(workspaceId) : null
      if (!handle) throw fail('no-folder', 'No domaiNN folder is connected.')
      return handle
    }

    // May prompt, so only call it from a click.
    async function granted() {
      var handle = await connected()
      if ((await ensurePermission(handle)) !== 'granted') {
        throw fail('permission-denied', 'Access to the domaiNN folder was not granted.')
      }
      return handle
    }

    return {
      id: manifest.id,
      connect: async function () {
        if (!state.active) return { ok: false, reason: 'revoked' }
        var result = await writer.connect(workspaceId)
        if (result && result.ok) onChange()
        return result
      },
      // Quiet: never prompts, falls back to the defaults.
      config: async function () {
        try {
          var handle = await connected()
          if (typeof handle.queryPermission === 'function' && (await handle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
            return defaults(manifest)
          }
          return await readConfig(handle, manifest)
        } catch (err) {
          return defaults(manifest)
        }
      },
      saveConfig: async function (values) {
        var handle = await granted()
        var written = await writeConfig(handle, manifest, values)
        onChange()
        return written
      },
      folder: async function (key) {
        var declared = (manifest.permissions || []).filter(function (p) {
          return p.folder === key
        })
        if (declared.length === 0) throw fail('not-declared', 'This app did not declare the folder "' + key + '".')
        var handle = await granted()
        var values = await readConfig(handle, manifest)
        var dir = await resolveFolder(handle, values[key])
        return levelRank(highestLevel(declared)) >= levelRank('modify') ? dir : readOnlyDir(dir)
      },
    }
  }

  function el(doc, tag, className, text) {
    var node = doc.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }

  function renderConsent(doc, host, manifest, onApprove) {
    var box = el(doc, 'div', 'nn-app-consent')
    box.setAttribute('role', 'alertdialog')
    box.appendChild(el(doc, 'h3', 'nn-app-consent-title', 'Enable the app "' + manifest.name + '"?'))
    box.appendChild(
      el(
        doc,
        'p',
        '',
        'This app is not part of the Cognitive core. It is code that ships with this domaiNN, it runs with full access to this page, and you are responsible for enabling it.',
      ),
    )
    box.appendChild(el(doc, 'p', '', 'It declares these permissions:'))
    var list = el(doc, 'ul', 'nn-app-consent-list')
    permissionLines(manifest, defaults(manifest)).forEach(function (line) {
      var item = el(doc, 'li')
      item.appendChild(el(doc, 'strong', 'nn-app-consent-level', line.level))
      item.appendChild(doc.createTextNode(' ' + line.text))
      list.appendChild(item)
    })
    box.appendChild(list)
    var level = highestLevel(manifest.permissions)
    var highest = el(doc, 'p', 'nn-app-consent-highest', 'Highest permission level: ')
    highest.appendChild(el(doc, 'strong', 'nn-app-consent-badge', level || 'none'))
    box.appendChild(highest)
    var button = el(doc, 'button', 'btn btn-primary btn-sm nn-app-consent-action', 'I understand, enable this app')
    button.setAttribute('type', 'button')
    button.addEventListener('click', onApprove)
    box.appendChild(button)
    host.appendChild(box)
  }

  function storageOf(win) {
    try {
      return win.localStorage
    } catch (err) {
      return null
    }
  }

  /** Mounts the app's view behind the consent notice. */
  function gate(manifest, mount, ctx) {
    var doc = ctx.doc
    var win = doc.defaultView
    var meta = (ctx.payload && ctx.payload.meta) || {}
    var workspaceId = meta.workspaceId
    var fsa = win && win.nnFsa
    var writer = fsa
      ? fsa.createWriter({ win: win, store: fsa.createIndexedDbStore(null) })
      : {
          restore: async function () {
            return null
          },
          connect: async function () {
            return { ok: false, reason: 'fsa-unavailable' }
          },
        }
    var state = { active: true }
    var panel = null
    var services = createServices({
      manifest: manifest,
      workspaceId: workspaceId,
      writer: writer,
      ensurePermission: fsa ? fsa.ensurePermission : async function () { return 'denied' },
      state: state,
      onChange: function () {
        refreshPanel()
      },
    })
    var storage = storageOf(win)
    var store = storage
      ? createConsentStore(storage)
      : { get: function () { return null }, set: function () {}, remove: function () {} }
    var decision = consentDecision(store.get(workspaceId, manifest.id), manifest)
    var api = {}

    /** Re-reads the connected folder and the saved config, then redraws the access list. */
    async function refreshPanel() {
      var target = panel
      if (!target) return
      var folder = null
      try {
        folder = workspaceId ? await writer.restore(workspaceId) : null
      } catch (err) {
        folder = null
      }
      var values = await services.config()
      if (panel !== target) return
      var list = target.querySelector('.nn-app-access-list')
      list.innerHTML = ''
      accessLines(manifest, values, folder && folder.name ? folder.name : null).forEach(function (line) {
        var item = el(doc, 'li')
        item.appendChild(el(doc, 'strong', 'nn-app-access-level', line.level))
        item.appendChild(doc.createTextNode(' ' + line.text))
        list.appendChild(item)
      })
    }

    function renderPanel() {
      var box = el(doc, 'section', 'nn-app-access')
      box.appendChild(el(doc, 'h4', 'nn-app-access-title', 'Authorized access'))
      box.appendChild(el(doc, 'ul', 'nn-app-access-list'))
      box.appendChild(
        el(
          doc,
          'p',
          'nn-app-access-note',
          'The browser does not reveal the full disk path of a folder, only its name; locations are shown inside the domaiNN folder.',
        ),
      )
      var revokeButton = el(doc, 'button', 'btn btn-outline btn-sm', 'Revoke access')
      revokeButton.setAttribute('type', 'button')
      revokeButton.addEventListener('click', revoke)
      box.appendChild(revokeButton)
      return box
    }

    // Forgets the approval (not the domaiNN folder, not config.json) and asks again.
    function revoke() {
      state.active = false
      panel = null
      store.remove(workspaceId, manifest.id)
      decision = { ask: true, codeChanged: false }
      show()
    }

    function start() {
      state.active = true
      ctx.container.innerHTML = ''
      if (decision.codeChanged) {
        ctx.container.appendChild(
          el(
            doc,
            'p',
            'nn-app-info text-xs opacity-70',
            'The code of "' + manifest.name + '" changed since you approved it (sha256 ' + String(manifest.codeHash).slice(0, 12) + '). Its permissions are unchanged.',
          ),
        )
      }
      panel = renderPanel()
      ctx.container.appendChild(panel)
      var inner = el(doc, 'div', 'nn-app-body')
      ctx.container.appendChild(inner)
      store.set(workspaceId, manifest.id, consentRecord(manifest))
      refreshPanel()
      var started = mount(Object.assign({}, ctx, { container: inner, app: services })) || {}
      Object.keys(started).forEach(function (key) {
        api[key] = started[key]
      })
    }

    function show() {
      if (decision.ask) {
        ctx.container.innerHTML = ''
        renderConsent(doc, ctx.container, manifest, start)
      } else {
        start()
      }
    }

    show()
    return api
  }

  /** Wraps a view registrar so the app's view mounts behind consent and gets `ctx.app`. */
  function registrar(manifest, baseRegistrar) {
    return function (def) {
      if (!def || typeof def.mount !== 'function') return baseRegistrar(def)
      var mount = def.mount
      return baseRegistrar(
        Object.assign({}, def, {
          mount: function (ctx) {
            return gate(manifest, mount, ctx)
          },
        }),
      )
    }
  }

  var api = {
    PERMISSION_LEVELS: PERMISSION_LEVELS,
    highestLevel: highestLevel,
    permissionLines: permissionLines,
    accessLines: accessLines,
    canonicalPermissions: canonicalPermissions,
    consentRecord: consentRecord,
    consentDecision: consentDecision,
    consentKey: consentKey,
    createConsentStore: createConsentStore,
    folderSegments: folderSegments,
    resolveFolder: resolveFolder,
    readConfig: readConfig,
    writeConfig: writeConfig,
    createServices: createServices,
    registrar: registrar,
  }

  if (typeof module === 'object' && module.exports) module.exports = api
  root.nnApps = api
})(typeof globalThis !== 'undefined' ? globalThis : this)
