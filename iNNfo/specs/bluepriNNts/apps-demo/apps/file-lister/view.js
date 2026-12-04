/**
 * File lister: the demo app. It only ever touches files through `ctx.app`: `folders()` lists
 * what the user authorized (folders inside the domaiNN folder, or folders picked from the
 * disk) and `folder(id)` hands back a read-only directory handle for one of them. It knows
 * nothing about where a handle comes from.
 */
registerView({
  title: 'File lister',
  icon: 'folder',
  order: 900,
  kind: 'readonly',
  mount(ctx) {
    var doc = ctx.doc
    var app = ctx.app
    var MAX_FILES = 500

    var EMPTY =
      'Nothing is authorized yet. Click "Add folder…" to choose any folder, or "Connect domaiNN folder" to use a folder inside this domaiNN.'
    var MESSAGES = {
      'no-folder':
        'No domaiNN folder is connected. Click "Connect domaiNN folder" in Authorized access, then scan again.',
      'permission-denied':
        'Access was not granted. Press Scan and allow access when the browser asks, or use "Re-authorize" in Authorized access.',
      'invalid-path':
        'The folder must be a path relative to the domaiNN folder: no "..", no absolute or drive paths.',
      'not-authorized': 'That folder is not in the list of authorized folders.',
      revoked: 'Access to this app was revoked. Approve it again to continue.',
    }

    function el(tag, className, text) {
      var node = doc.createElement(tag)
      if (className) node.className = className
      if (text !== undefined) node.textContent = text
      return node
    }

    function describe(err) {
      if (err && err.code === 'folder-not-found') return err.message
      if (err && MESSAGES[err.code]) return MESSAGES[err.code]
      return 'Something went wrong: ' + String(err && err.message ? err.message : err)
    }

    function formatSize(bytes) {
      if (bytes < 1024) return bytes + ' B'
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
      return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
    }

    function formatDate(ms) {
      return new Date(ms).toISOString().slice(0, 16).replace('T', ' ')
    }

    var root = el('div', 'p-4 flex flex-col gap-3')
    root.appendChild(el('h2', 'text-lg font-semibold', 'File lister (experimental app)'))

    var pick = el('div', 'flex flex-wrap items-end gap-2')
    var selectLabel = el('label', 'flex flex-col text-sm gap-1', 'Authorized folder to scan')
    var select = el('select', 'select select-bordered select-sm')
    select.setAttribute('data-role', 'folder-select')
    selectLabel.appendChild(select)
    var scan = el('button', 'btn btn-primary btn-sm', 'Scan')
    scan.setAttribute('type', 'button')
    scan.setAttribute('data-role', 'scan')
    ;[selectLabel, scan].forEach(function (node) {
      pick.appendChild(node)
    })
    root.appendChild(pick)

    var form = el('div', 'flex flex-wrap items-end gap-2')
    var label = el('label', 'flex flex-col text-sm gap-1', 'Folder inside the domaiNN folder (config "folder")')
    var input = el('input', 'input input-bordered input-sm')
    input.setAttribute('type', 'text')
    input.setAttribute('data-role', 'folder')
    label.appendChild(input)
    var save = el('button', 'btn btn-sm', 'Save')
    save.setAttribute('type', 'button')
    save.setAttribute('data-role', 'save')
    ;[label, save].forEach(function (node) {
      form.appendChild(node)
    })
    root.appendChild(form)

    var status = el('p', 'text-sm')
    status.setAttribute('data-role', 'status')
    status.setAttribute('aria-live', 'polite')
    root.appendChild(status)
    var results = el('div', 'overflow-x-auto')
    results.setAttribute('data-role', 'results')
    root.appendChild(results)
    ctx.container.appendChild(root)

    function setStatus(text, isError) {
      status.textContent = text
      status.className = 'text-sm' + (isError ? ' text-error' : '')
    }

    function fail(err) {
      setStatus(describe(err), true)
      results.textContent = ''
    }

    function optionLabel(entry) {
      return (
        entry.label + ' (' + entry.level + (entry.status === 'needs-authorization' ? ', needs re-authorization' : '') + ')'
      )
    }

    // Lists what can be scanned now: a domaiNN-relative folder needs the domaiNN folder.
    function refreshFolders() {
      return app.folders().then(function (entries) {
        var usable = entries.filter(function (entry) {
          return entry.status !== 'not-connected'
        })
        var keep = select.value
        select.textContent = ''
        usable.forEach(function (entry) {
          var option = el('option', '', optionLabel(entry))
          option.value = entry.id
          select.appendChild(option)
        })
        if (usable.some(function (entry) { return entry.id === keep })) select.value = keep
        if (usable.length === 0) {
          setStatus(EMPTY, false)
        } else if (status.textContent === EMPTY) {
          setStatus('', false)
        }
      })
    }

    app.config().then(function (config) {
      input.value = config.folder
    })

    refreshFolders()
    app.onFoldersChanged(refreshFolders)

    save.addEventListener('click', function () {
      app.saveConfig({ folder: input.value }).then(function () {
        setStatus('Saved to apps/' + app.id + '/config.json.', false)
      }, fail)
    })

    async function walk(dir, prefix, found) {
      for await (var entry of dir.entries()) {
        var name = entry[0]
        var handle = entry[1]
        if (found.length >= MAX_FILES) return
        if (handle.kind === 'directory') {
          await walk(handle, prefix + name + '/', found)
        } else {
          var file = await handle.getFile()
          found.push({ path: prefix + name, size: file.size, modified: file.lastModified })
        }
      }
    }

    function render(found) {
      results.textContent = ''
      if (found.length === 0) return
      var table = el('table', 'table table-sm')
      var head = el('tr')
      ;['Name', 'Size', 'Last modified'].forEach(function (title) {
        head.appendChild(el('th', '', title))
      })
      table.appendChild(el('thead')).appendChild(head)
      var body = el('tbody')
      found.forEach(function (file) {
        var row = el('tr')
        row.appendChild(el('td', '', file.path))
        row.appendChild(el('td', '', formatSize(file.size)))
        row.appendChild(el('td', '', formatDate(file.modified)))
        body.appendChild(row)
      })
      table.appendChild(body)
      results.appendChild(table)
    }

    scan.addEventListener('click', async function () {
      setStatus('Scanning...', false)
      results.textContent = ''
      try {
        if (!select.value) return setStatus(EMPTY, false)
        var dir = await app.folder(select.value)
        var found = []
        await walk(dir, '', found)
        render(found)
        setStatus(
          found.length === 0
            ? 'The folder holds no files.'
            : found.length + ' file' + (found.length === 1 ? '' : 's') + ' found' +
                (found.length >= MAX_FILES ? ' (stopped at ' + MAX_FILES + ')' : '') + '.',
          false,
        )
      } catch (err) {
        fail(err)
      }
    })

    return {}
  },
})
