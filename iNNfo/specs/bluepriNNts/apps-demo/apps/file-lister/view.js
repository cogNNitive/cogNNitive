/**
 * File lister: the demo app. It only ever touches files through `ctx.app.folder("folder")`,
 * which hands it a read-only directory handle for the configured folder (a path relative to
 * the domaiNN folder). It knows nothing about where that handle comes from.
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

    var MESSAGES = {
      'no-folder':
        'No domaiNN folder is connected. Connect the folder of this domaiNN, then scan again.',
      'permission-denied':
        'Access to the domaiNN folder was not granted. Press Scan and allow access when the browser asks.',
      'invalid-path':
        'The folder must be a path relative to the domaiNN folder: no "..", no absolute or drive paths.',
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

    var form = el('div', 'flex flex-wrap items-end gap-2')
    var label = el('label', 'flex flex-col text-sm gap-1', 'Folder (relative to the domaiNN folder)')
    var input = el('input', 'input input-bordered input-sm')
    input.setAttribute('type', 'text')
    input.setAttribute('data-role', 'folder')
    label.appendChild(input)
    var save = el('button', 'btn btn-sm', 'Save')
    save.setAttribute('type', 'button')
    save.setAttribute('data-role', 'save')
    var scan = el('button', 'btn btn-primary btn-sm', 'Scan')
    scan.setAttribute('type', 'button')
    scan.setAttribute('data-role', 'scan')
    var connect = el('button', 'btn btn-sm', 'Connect domaiNN folder')
    connect.setAttribute('type', 'button')
    connect.setAttribute('data-role', 'connect')
    connect.hidden = true
    ;[label, save, scan, connect].forEach(function (node) {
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
      connect.hidden = !(err && err.code === 'no-folder')
      results.textContent = ''
    }

    app.config().then(function (config) {
      input.value = config.folder
    })

    save.addEventListener('click', function () {
      app.saveConfig({ folder: input.value }).then(function () {
        connect.hidden = true
        setStatus('Saved to apps/' + app.id + '/config.json.', false)
      }, fail)
    })

    connect.addEventListener('click', function () {
      app.connect().then(function (result) {
        if (result && result.ok) {
          connect.hidden = true
          setStatus('Connected. Press Scan.', false)
        } else {
          setStatus('Could not connect the folder (' + ((result && result.reason) || 'unknown') + ').', true)
        }
      })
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
        var dir = await app.folder('folder')
        var found = []
        await walk(dir, '', found)
        connect.hidden = true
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
