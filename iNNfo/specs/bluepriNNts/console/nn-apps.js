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
 * The folder contract is the seam: the app asks for a folder by config key (or a picked
 * folder id) and does not know where the handle comes from. Both resolvers are implemented:
 * resolver A reads the key's value as a path relative to the connected domaiNN folder;
 * resolver B resolves a folder the user picked in the access panel and the console remembers
 * (grant store in IndexedDB). The access panel lists and re-authorizes folders, and "Revoke
 * access" forgets the approval and every folder grant; each start gets a fresh instance, so a
 * revoked `ctx.app` stays dead even after the user approves again.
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

  function folderPermissions(manifest) {
    return (manifest.permissions || []).filter(function (p) {
      return p && p.folder
    })
  }

  /** A folder name as a key part: lowercase alphanumerics and hyphens. */
  function slugName(name) {
    return (
      String(name == null ? '' : name)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'folder'
    )
  }

  /**
   * The folders an app may reach, as the access panel lists them. Kind `domain` is resolver A:
   * a config key whose value is a path inside the connected domaiNN folder. Kind `picked` is
   * resolver B: a folder the user added, at the highest folder level the app declared.
   * A browser exposes a handle's name, never its disk path, so a folder is shown as a name
   * (`domainName` is null while no domaiNN folder is connected). `grants` is the stored list.
   */
  function folderEntries(manifest, values, domainName, grants) {
    var entries = []
    var byKey = {}
    folderPermissions(manifest).forEach(function (p) {
      if (byKey[p.folder]) {
        if (levelRank(p.kind) > levelRank(byKey[p.folder].level)) byKey[p.folder].level = p.kind
        return
      }
      var value = values && values[p.folder]
      var label
      try {
        var segments = folderSegments(value)
        label = domainName
          ? [domainName].concat(segments).join(' / ')
          : 'domaiNN folder not connected yet; will resolve to ' + segments.join('/') + ' inside it'
      } catch (err) {
        label = 'invalid path ' + JSON.stringify(value)
      }
      byKey[p.folder] = { id: p.folder, kind: 'domain', level: p.kind, label: label, config: p.folder }
      entries.push(byKey[p.folder])
    })
    var level = highestLevel(folderPermissions(manifest))
    var stored = grants || []
    stored.forEach(function (grant) {
      entries.push({ id: grant.id, kind: 'picked', level: level, label: grant.name })
    })
    return entries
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
   * Resolver B's memory: the folders a user picked for one app, in the console's IndexedDB
   * store (the one behind "Save changes"; `store` has get/set/remove). Handles live under
   * `app-grant:<workspace>:<app>:<id>` and an index of `{ id, name, mode }` under
   * `...:index`, so an app's grants can be listed and forgotten without touching any other
   * key. The id is `picked:<slug of the folder name>`, numbered when two folders share a name.
   */
  function createGrantStore(store, workspaceId, appId) {
    var prefix = 'app-grant:' + String(workspaceId || 'no-workspace') + ':' + String(appId)
    var indexKey = prefix + ':index'
    var handleKey = function (id) {
      return prefix + ':' + id
    }

    async function list() {
      try {
        return (await store.get(indexKey)) || []
      } catch (err) {
        return []
      }
    }

    async function find(id) {
      var entries = await list()
      return (
        entries.filter(function (entry) {
          return entry.id === id
        })[0] || null
      )
    }

    return {
      list: list,
      find: find,
      get: async function (id) {
        return (await find(id)) ? (await store.get(handleKey(id))) || null : null
      },
      add: async function (handle, mode) {
        var entries = await list()
        var taken = {}
        for (var i = 0; i < entries.length; i++) {
          var known = await store.get(handleKey(entries[i].id))
          if (known && typeof known.isSameEntry === 'function' && (await known.isSameEntry(handle))) {
            entries[i].mode = mode
            await store.set(handleKey(entries[i].id), handle)
            await store.set(indexKey, entries)
            return entries[i]
          }
          taken[entries[i].id] = true
        }
        var base = 'picked:' + slugName(handle.name)
        var id = base
        for (var n = 2; taken[id]; n++) id = base + '-' + n
        var entry = { id: id, name: String(handle.name || id), mode: mode }
        await store.set(handleKey(id), handle)
        entries.push(entry)
        await store.set(indexKey, entries)
        return entry
      },
      remove: async function (id) {
        var entries = await list()
        await store.remove(handleKey(id))
        await store.set(
          indexKey,
          entries.filter(function (entry) {
            return entry.id !== id
          }),
        )
      },
      clear: async function () {
        var entries = await list()
        for (var i = 0; i < entries.length; i++) await store.remove(handleKey(entries[i].id))
        await store.remove(indexKey)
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

  async function permissionState(handle, mode) {
    if (!handle || typeof handle.queryPermission !== 'function') return 'granted'
    try {
      return await handle.queryPermission({ mode: mode })
    } catch (err) {
      return 'denied'
    }
  }

  /**
   * Everything an app, and the access panel, can do with folders. `writer` is the nnFsa
   * writer (restore/connect) and `ensurePermission` the nnFsa permission prompt; `grants` is
   * the picked-folder store (null when the browser has no storage for it). All injected.
   */
  function createAccess(options) {
    var manifest = options.manifest
    var workspaceId = options.workspaceId
    var writer = options.writer
    var ensurePermission = options.ensurePermission
    var grants = options.grants || null
    // `state.active` is flipped by the console, never by the app: false after a revoke.
    var state = options.state || { active: true }
    var onChange = options.onChange || function () {}
    // Tells the other panels of the page that the domaiNN folder changed (connected or
    // re-authorized here). It is never called from notify: that would loop.
    var announce = options.announce || function () {}
    var listeners = []

    function notify() {
      listeners.slice().forEach(function (listener) {
        try {
          listener()
        } catch (err) {
          /* one broken subscriber must not stop the others */
        }
      })
      onChange()
    }

    function active() {
      if (!state.active) throw fail('revoked', 'Access to this app was revoked.')
    }

    // The connected domaiNN folder, or null. Never prompts, never throws.
    async function domainHandle() {
      try {
        return workspaceId ? await writer.restore(workspaceId) : null
      } catch (err) {
        return null
      }
    }

    async function connected() {
      active()
      var handle = await domainHandle()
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

    // Quiet: never prompts, falls back to the defaults.
    async function config() {
      try {
        var handle = await connected()
        if ((await permissionState(handle, 'readwrite')) !== 'granted') return defaults(manifest)
        return await readConfig(handle, manifest)
      } catch (err) {
        return defaults(manifest)
      }
    }

    async function connect() {
      if (!state.active) return { ok: false, reason: 'revoked' }
      var result = await writer.connect(workspaceId)
      if (result && result.ok) {
        notify()
        announce()
      }
      return result
    }

    async function saveConfig(values) {
      var handle = await granted()
      var written = await writeConfig(handle, manifest, values)
      notify()
      return written
    }

    function pickedMode() {
      return levelRank(highestLevel(folderPermissions(manifest))) >= levelRank('modify') ? 'readwrite' : 'read'
    }

    /** The authorized folders with their state: not-connected, needs-authorization or ready. */
    async function folders() {
      if (!state.active) return []
      var handle = await domainHandle()
      var stored = grants ? await grants.list() : []
      var entries = folderEntries(manifest, await config(), handle && handle.name ? handle.name : null, stored)
      for (var i = 0; i < entries.length; i++) {
        var entry = entries[i]
        if (entry.kind === 'domain') {
          entry.status = !handle
            ? 'not-connected'
            : (await permissionState(handle, 'readwrite')) === 'granted'
              ? 'ready'
              : 'needs-authorization'
        } else {
          var picked = await grants.get(entry.id)
          var mode = stored.filter(function (g) { return g.id === entry.id })[0].mode
          entry.status = picked && (await permissionState(picked, mode)) === 'granted' ? 'ready' : 'needs-authorization'
        }
      }
      return entries
    }

    function isPicked(id) {
      return typeof id === 'string' && id.indexOf('picked:') === 0
    }

    /** Resolves a folder id (a declared config key, or a picked id) to a directory handle. */
    async function folder(id) {
      active()
      if (isPicked(id)) {
        var entry = grants ? await grants.find(id) : null
        if (!entry || folderPermissions(manifest).length === 0) throw notAuthorized(id)
        var picked = await grants.get(id)
        if (!picked) throw notAuthorized(id)
        var permission = await permissionState(picked, entry.mode)
        if (permission !== 'granted' && typeof picked.requestPermission === 'function') {
          permission = await picked.requestPermission({ mode: entry.mode })
        }
        if (permission !== 'granted') {
          throw fail('permission-denied', 'Access to the folder "' + entry.name + '" was not granted.')
        }
        return levelRank(highestLevel(folderPermissions(manifest))) >= levelRank('modify') ? picked : readOnlyDir(picked)
      }
      var declared = folderPermissions(manifest).filter(function (p) {
        return p.folder === id
      })
      if (declared.length === 0) throw notAuthorized(id)
      var handle = await granted()
      var values = await readConfig(handle, manifest)
      var dir = await resolveFolder(handle, values[id])
      return levelRank(highestLevel(declared)) >= levelRank('modify') ? dir : readOnlyDir(dir)
    }

    // Asks the browser again for a stored folder (a picked id, or the domaiNN folder when
    // `id` is omitted). Needs a user gesture.
    async function reauthorize(id) {
      active()
      var handle
      var mode = 'readwrite'
      if (id === undefined) {
        handle = await connected()
      } else {
        var entry = grants ? await grants.find(id) : null
        if (!entry) throw notAuthorized(id)
        handle = await grants.get(id)
        mode = entry.mode
      }
      var permission = await permissionState(handle, mode)
      if (permission !== 'granted' && typeof handle.requestPermission === 'function') {
        permission = await handle.requestPermission({ mode: mode })
      }
      notify()
      if (id === undefined) announce()
      return permission
    }

    return {
      id: manifest.id,
      grants: grants,
      pickedMode: pickedMode,
      domainHandle: domainHandle,
      connect: connect,
      config: config,
      saveConfig: saveConfig,
      folders: folders,
      folder: folder,
      reauthorize: reauthorize,
      notify: notify,
      subscribe: function (listener) {
        listeners.push(listener)
        return function () {
          listeners = listeners.filter(function (l) {
            return l !== listener
          })
        }
      },
      permissionState: permissionState,
    }
  }

  function notAuthorized(id) {
    return fail('not-authorized', 'The folder ' + JSON.stringify(String(id)) + ' is not one of the authorized folders of this app.')
  }

  /** `ctx.app` for one app: what the view may call. The panel-only parts stay in the access. */
  function createServices(options) {
    var access = options.access || createAccess(options)
    return {
      id: access.id,
      connect: access.connect,
      config: access.config,
      saveConfig: access.saveConfig,
      folders: access.folders,
      folder: access.folder,
      onFoldersChanged: access.subscribe,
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
    var idbStore = fsa ? fsa.createIndexedDbStore(null) : null
    var writer = fsa
      ? fsa.createWriter({ win: win, store: idbStore })
      : {
          restore: async function () {
            return null
          },
          connect: async function () {
            return { ok: false, reason: 'fsa-unavailable' }
          },
        }
    var panel = null
    // Repaints this panel when the console's own folder panel (or another app's) changed the
    // domaiNN folder; stops once this panel left the page (a reload mounts a new one).
    var offFolder = null
    var state = null
    var access = null
    var services = null

    // Every start gets its own state, access and services: a revoke kills the instance it
    // ended for good, so a later re-approval can never revive the old ctx.app.
    function newInstance() {
      state = { active: true }
      access = createAccess({
        manifest: manifest,
        workspaceId: workspaceId,
        writer: writer,
        ensurePermission: fsa ? fsa.ensurePermission : async function () { return 'denied' },
        grants: idbStore ? createGrantStore(idbStore, workspaceId, manifest.id) : null,
        state: state,
        onChange: function () {
          refreshPanel()
        },
        announce: function () {
          if (fsa && typeof fsa.announceDomainFolderChange === 'function') {
            fsa.announceDomainFolderChange(win)
          }
        },
      })
      services = createServices({ access: access })
    }
    newInstance()
    var storage = storageOf(win)
    var store = storage
      ? createConsentStore(storage)
      : { get: function () { return null }, set: function () {}, remove: function () {} }
    var decision = consentDecision(store.get(workspaceId, manifest.id), manifest)
    var api = {}

    function button(label, handler, role) {
      var node = el(doc, 'button', 'btn btn-sm', label)
      node.setAttribute('type', 'button')
      node.setAttribute('data-role', role)
      node.addEventListener('click', handler)
      return node
    }

    function say(text) {
      if (panel) panel.querySelector('.nn-app-access-msg').textContent = text
    }

    // Runs a panel action; an unexpected failure is shown in the panel, never thrown.
    function act(work) {
      return Promise.resolve()
        .then(work)
        .catch(function (err) {
          say(String(err && err.message ? err.message : err))
        })
    }

    function pickFolder() {
      if (!win || typeof win.showDirectoryPicker !== 'function') {
        return say('This browser cannot pick folders (the File System Access API is unavailable).')
      }
      if (!access.grants) return say('This browser cannot remember a folder (no IndexedDB).')
      var mode = access.pickedMode()
      return act(async function () {
        var handle
        try {
          handle = await win.showDirectoryPicker({ mode: mode })
        } catch (err) {
          if (err && err.name === 'AbortError') return
          throw err
        }
        await access.grants.add(handle, mode)
        say('')
        access.notify()
      })
    }

    /** Re-reads the connected folder, the saved config and the grants, then redraws. */
    async function refreshPanel() {
      var target = panel
      if (!target) return
      var domain = await access.domainHandle()
      var domainStatus = domain ? await access.permissionState(domain, 'readwrite') : null
      var values = await access.config()
      var entries = await access.folders()
      if (panel !== target) return

      var declared = target.querySelector('.nn-app-access-declared')
      declared.innerHTML = ''
      permissionLines(manifest, values).forEach(function (line) {
        var item = el(doc, 'li')
        item.appendChild(el(doc, 'strong', 'nn-app-access-level', line.level))
        item.appendChild(doc.createTextNode(' ' + line.text))
        declared.appendChild(item)
      })

      var row = target.querySelector('.nn-app-access-domain')
      row.innerHTML = ''
      row.appendChild(el(doc, 'strong', '', 'domaiNN folder'))
      row.appendChild(
        el(doc, 'span', 'nn-app-access-state', domain ? 'Connected: ' + (domain.name || '') : 'Not connected'),
      )
      if (!domain) {
        row.appendChild(
          button('Connect domaiNN folder', function () {
            act(async function () {
              var result = await access.connect()
              say(result && result.ok ? '' : 'Could not connect the folder (' + ((result && result.reason) || 'unknown') + ').')
            })
          }, 'connect'),
        )
      } else if (domainStatus !== 'granted') {
        row.appendChild(
          button('Re-authorize', function () {
            act(function () {
              return access.reauthorize()
            })
          }, 'reauthorize-domain'),
        )
      }

      var list = target.querySelector('.nn-app-access-folders')
      if (!list) return
      list.innerHTML = ''
      if (entries.length === 0) {
        list.appendChild(el(doc, 'li', 'nn-app-access-empty', 'No folders authorized yet.'))
      }
      entries.forEach(function (entry) {
        var item = el(doc, 'li')
        item.setAttribute('data-folder-id', entry.id)
        item.appendChild(el(doc, 'strong', 'nn-app-access-level', entry.level))
        item.appendChild(
          el(doc, 'span', 'nn-app-access-name', entry.label + (entry.config ? ' (config "' + entry.config + '")' : '')),
        )
        if (entry.kind === 'picked' && entry.status !== 'ready') {
          item.appendChild(
            button('Re-authorize', function () {
              act(function () {
                return access.reauthorize(entry.id)
              })
            }, 'reauthorize'),
          )
        }
        if (entry.kind === 'picked') {
          item.appendChild(
            button('Remove', function () {
              act(async function () {
                await access.grants.remove(entry.id)
                access.notify()
              })
            }, 'remove'),
          )
        }
        list.appendChild(item)
      })
    }

    function renderPanel() {
      var box = el(doc, 'section', 'nn-app-access')
      box.appendChild(el(doc, 'h4', 'nn-app-access-title', 'Authorized access'))
      box.appendChild(el(doc, 'ul', 'nn-app-access-declared'))
      box.appendChild(el(doc, 'div', 'nn-app-access-domain'))
      if (folderPermissions(manifest).length > 0) {
        box.appendChild(el(doc, 'h5', 'nn-app-access-subtitle', 'Authorized folders'))
        box.appendChild(el(doc, 'ul', 'nn-app-access-folders'))
        box.appendChild(button('Add folder…', pickFolder, 'add-folder'))
      }
      box.appendChild(el(doc, 'p', 'nn-app-access-msg'))
      box.lastChild.setAttribute('aria-live', 'polite')
      box.appendChild(
        el(
          doc,
          'p',
          'nn-app-access-note',
          'The browser does not reveal the full disk path of a folder, only its name; locations are shown by folder name.',
        ),
      )
      var revokeButton = el(doc, 'button', 'btn btn-outline btn-sm', 'Revoke access')
      revokeButton.setAttribute('type', 'button')
      revokeButton.addEventListener('click', revoke)
      box.appendChild(revokeButton)
      return box
    }

    // Forgets the approval and every folder grant of this app (not the connected domaiNN
    // folder, not config.json) and asks again.
    async function revoke() {
      var dead = access
      state.active = false
      panel = null
      if (offFolder) offFolder()
      offFolder = null
      store.remove(workspaceId, manifest.id)
      var failure = null
      if (dead.grants) {
        try {
          await dead.grants.clear()
        } catch (err) {
          failure = err
        }
      }
      // Drop the dead instance; the next start builds a fresh one.
      access = null
      services = null
      decision = { ask: true, codeChanged: false }
      show()
      if (failure) {
        ctx.container.appendChild(
          el(
            doc,
            'p',
            'nn-app-error text-xs',
            'Access was revoked, but the app could not forget its remembered folders: ' +
              String(failure && failure.message ? failure.message : failure) +
              '. They may still be listed after you approve again.',
          ),
        )
      }
    }

    function start() {
      newInstance()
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
      if (offFolder) offFolder()
      offFolder =
        fsa && typeof fsa.onDomainFolderChange === 'function'
          ? fsa.onDomainFolderChange(win, function () {
              if (panel && !doc.contains(panel)) return offFolder()
              refreshPanel()
            })
          : null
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
    folderEntries: folderEntries,
    slugName: slugName,
    createGrantStore: createGrantStore,
    createAccess: createAccess,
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
