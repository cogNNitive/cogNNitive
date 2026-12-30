  function downloadFallback(doc, htmlContent, filename, draftsCount) {
    if (doc && doc.createElement && typeof Blob !== 'undefined') {
      var blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' })
      var url =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(blob)
          : ''
      if (url) {
        var anchor = doc.createElement('a')
        anchor.href = url
        anchor.download = filename
        if (doc.body) doc.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        setTimeout(function () {
          URL.revokeObjectURL(url)
        }, 1000)
      }
    }
    showToast(doc, 'Sent: ' + filename + ' — attach it to your reply', 'success')
    return {
      ok: true,
      method: 'download',
      filename: filename,
      html: htmlContent,
      draftsCount: draftsCount,
    }
  }

  // The UI state a snapshot (and a reload) carries: what the person is looking at right now.
  // `savedUiState` is the fallback for a tab the live page cannot report.
  function liveUiState(active, state, savedUiState) {
    var saved = isObject(savedUiState) ? savedUiState : {}
    var searchEl = active.getElementById('nn-search')
    return {
      activeTab:
        state && state.tabs && typeof state.tabs.current === 'function'
          ? state.tabs.current()
          : saved.activeTab || 'navigator',
      searchQuery: searchEl ? searchEl.value : (state && state.activeSearchQuery) || '',
      reviewer: getReviewerName(),
      selectedElementId: (state && state.focusedElementId) || null,
      savedAt: new Date().toISOString(),
    }
  }

  // Writes a plain-JSON data slot, creating it right after the model slot when the page (an
  // older shell, or a console never saved) had none.
  function writeJsonSlot(active, id, text) {
    var slot = active.getElementById(id)
    if (!slot) {
      var anchor = active.getElementById('nn-model')
      if (!anchor || !anchor.parentNode) return false
      slot = active.createElement('script')
      slot.setAttribute('type', 'application/json')
      slot.id = id
      anchor.parentNode.insertBefore(slot, anchor.nextSibling)
    }
    slot.textContent = '\n' + text + '\n'
    return true
  }

  // The nn-drafts slot: plain JSON an agent reads directly.
  function writeDraftsSlot(active, json) {
    return writeJsonSlot(active, 'nn-drafts', json)
  }

  function saveSnapshot(doc, state, options) {
    var opts = options || {}
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return Promise.resolve({ ok: false, error: 'Document unavailable' })
    state = state || (active && active.__nnConsoleState) || activeState || {}

    // 1. Synchronize state into the slots: the model (compressed) into nn-model, the
    // drafts and UI state (plain JSON an agent reads directly) into nn-drafts. The model
    // always starts from the decoded payload, never from the compressed slot text.
    var modelSlot = active.getElementById('nn-model')
    if (!modelSlot) {
      return Promise.resolve({ ok: false, error: 'Element #nn-model not found' })
    }

    var currentModel
    var savedDrafts
    try {
      currentModel = JSON.parse(modelSlotText(active) || '{}')
      savedDrafts = parseDraftsSlot(slotText(active, 'nn-drafts'))
    } catch (err) {
      return Promise.resolve({ ok: false, error: (err && err.message) || String(err) })
    }
    if (!isObject(currentModel)) {
      return Promise.resolve({
        ok: false,
        error: 'nn-console: the nn-model slot must decode to a JSON object',
      })
    }
    var savedUiState = isObject(savedDrafts.uiState) ? savedDrafts.uiState : {}

    var drafts =
      state && state.store
        ? state.store.drafts()
        : Array.isArray(savedDrafts.drafts)
          ? savedDrafts.drafts
          : []
    currentModel.meta = Object.assign({}, currentModel.meta || {}, (state && state.meta) || {})
    if (state && Array.isArray(state.elements))
      currentModel.elements = state.elements.map(withoutRuntimeKeys)
    if (state && Array.isArray(state.matrices)) currentModel.matrices = state.matrices
    if (state && Array.isArray(state.changes)) currentModel.changes = state.changes

    var uiState = liveUiState(active, state, savedUiState)
    // Seal the pending set with this console's secret, so `import_console` can tell a saved
    // console's drafts from a slot edited outside it (UP-19).
    var snapshotIdentity = consoleIdentityOf(currentModel.meta)
    if (snapshotIdentity.secret) {
      uiState.consoleNonce = snapshotIdentity.nonce
      uiState.consoleSecret = snapshotIdentity.secret
      uiState.consoleSeal = hmacSha256Hex(
        snapshotIdentity.secret,
        consoleSnapshotPayload({
          nonce: snapshotIdentity.nonce,
          domainId: (currentModel.meta && currentModel.meta.domainId) || '',
          reviewer: uiState.reviewer || '',
          drafts: drafts,
        }),
      )
    }

    var modelJson = JSON.stringify(currentModel)
    var draftsJson = JSON.stringify({ drafts: drafts, uiState: uiState }).replace(/</g, '\\u003c')

    return encodeModelText(modelJson).then(
      function (encoded) {
        modelSlot.textContent = '\n' + encoded + '\n'
        if (decodedModels) decodedModels.set(active, modelJson)
        writeDraftsSlot(active, draftsJson)
        return writeSnapshot(active, state, opts, drafts)
      },
      function (err) {
        return { ok: false, error: (err && err.message) || String(err) }
      },
    )
  }

  /**
   * The ONE export action: everything pending leaves in a single file — the console
   * itself, with its pending model changes AND run requests inside it. `import_console`
   * already reads that one file for both, so no pending work ever needs a second path.
   * A pending set the agent would reject is never written: the review dialog opens with
   * the reason instead.
   */
  function sendPending(doc, state) {
    var active = doc || (typeof document !== 'undefined' ? document : null)
    var current = state || (active && active.__nnConsoleState) || activeState || {}
    // Nothing pending is nothing to send: the button is disabled, and the API refuses
    // the same call so a programmatic click can never write an empty-console file.
    if (pendingSummaryOf(current).total === 0) return { ok: false, reason: 'nothing-to-send' }
    var problem = pendingBlockingProblem(current)
    if (problem) {
      var modal =
        active && active.getElementById ? active.getElementById('nn-feedback-modal') : null
      if (modal) {
        openExportModal(active, current)
        renderErrors(active, [problem])
      } else if (active) {
        showToast(active, problem, 'error')
      }
      return { ok: false, errors: [problem] }
    }
    // The file must name who sent it, or import_console refuses it: ask once, keep the answer.
    if (active && getReviewerName() === DEFAULT_REVIEWER_NAME) {
      return askReviewerName(active).then(function (name) {
        return name ? saveSnapshot(active, current) : { ok: false, reason: 'cancelled' }
      })
    }
    return saveSnapshot(active, current)
  }

  /**
   * The drafts of a direct save, grouped by the changeset each one belongs to: one group per
   * model, plus one group for the run requests (a run start or a handoff), which belong to no
   * model at all. A run request is an ACTION, not a mutation, but it still travels to
   * `changes/` so the person can keep working without the agent in front of them; see
   * `RUN_REQUESTS_MODEL` for the name that group's changeset is filed under. One changeset
   * per model means a verdict on one episode never travels in another episode's file (UP-12).
   */
  function changeGroupsOf(state) {
    var drafts =
      state && state.store && typeof state.store.drafts === 'function' ? state.store.drafts() : []
    var order = []
    var byModel = {}
    drafts.forEach(function (d) {
      if (!d) return
      var model
      if (isPendingAction(d)) {
        model = RUN_REQUESTS_MODEL
      } else {
        // A verdict names its subject in `target` (model or model@element); every other draft
        // resolves through its element address.
        var target = d.kind === 'verdict' && nonEmptyString(d.target) ? oneLine(d.target) : ''
        model = target
          ? target.split('@')[0]
          : draftIdentity(d, state && state.modelId, state && state.elements).model
      }
      if (!byModel[model]) {
        byModel[model] = []
        order.push(model)
      }
      byModel[model].push(d)
    })
    return order.map(function (model) {
      return { model: model, drafts: byModel[model], runRequests: model === RUN_REQUESTS_MODEL }
    })
  }

  /** Whether this page can write into a domaiNN folder, and why not when it cannot. */
  function directSaveSupport(state, win) {
    var w = win || (typeof window !== 'undefined' ? window : null)
    if (!(state && state.meta && nonEmptyString(state.meta.workspaceId))) {
      return {
        available: false,
        reason: 'This console carries no workspace id (a scoped view): use Send instead.',
      }
    }
    if (!w || typeof w.showDirectoryPicker !== 'function' || !w.nnFsa) {
      return {
        available: false,
        reason: 'Needs a browser with File System Access (Chrome or Edge): use Send instead.',
      }
    }
    return { available: true, reason: '' }
  }

  function compactStampOf(date) {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  }

  // The two texts offered after a direct save: a phrase for the user's AI agent, and a note
  // for whoever administers the domaiNN when the user cannot reach an agent.
  function savedChangesTexts(files, workspaceId) {
    var where = files.join(', ')
    var domain = nonEmptyString(workspaceId) ? ' (domaiNN ' + workspaceId + ')' : ''
    return {
      agent: 'Apply the changeset' + (files.length > 1 ? 's ' : ' ') + where,
      admin: 'I have saved changes in ' + where + domain + '. They are pending to be applied.',
    }
  }

  // Stays on screen (unlike a toast) until dismissed: the user needs time to copy a text.
  function showSavedChangesNotice(doc, files, texts) {
    if (!doc || !doc.body || typeof doc.createElement !== 'function') return null
    var old = doc.querySelector('[data-nn="saved-changes"]')
    if (old && old.parentNode) old.parentNode.removeChild(old)
    var box = doc.createElement('div')
    box.setAttribute('data-nn', 'saved-changes')
    box.setAttribute('role', 'status')
    box.style.cssText =
      'position:fixed;right:16px;bottom:64px;z-index:10000;width:380px;max-width:calc(100vw - 32px);' +
      'padding:14px 16px;border-radius:6px;background:#171717;color:#ffffff;font-size:13px;' +
      'box-shadow:0 10px 30px rgba(0,0,0,.25);font-family:var(--nn-font, sans-serif);line-height:1.4;'
    function line(text, weight) {
      var p = doc.createElement('div')
      p.style.cssText = 'margin:0 0 8px;' + (weight ? 'font-weight:' + weight + ';' : '')
      p.textContent = text
      return p
    }
    function copyRow(label, key, text) {
      var row = doc.createElement('div')
      row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:0 0 6px;'
      var btn = doc.createElement('button')
      btn.type = 'button'
      btn.setAttribute('data-nn', key)
      btn.textContent = label
      btn.title = text
      btn.style.cssText =
        'flex:none;padding:4px 10px;border-radius:4px;border:1px solid #ffffff55;' +
        'background:transparent;color:#ffffff;font:inherit;cursor:pointer;'
      btn.addEventListener('click', function () {
        copyTextToClipboard(doc, text).then(function (ok) {
          showToast(doc, ok ? 'Copied!' : 'Copy failed. Select the text and copy manually.', ok ? 'success' : 'error')
        })
      })
      var preview = doc.createElement('span')
      preview.style.cssText = 'opacity:.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
      preview.textContent = text
      row.appendChild(btn)
      row.appendChild(preview)
      return row
    }
    box.appendChild(line('Changes saved in ' + files.join(', '), '600'))
    box.appendChild(line('Paste this to your AI agent, or send the second text to your administrator.'))
    box.appendChild(copyRow('Copy for agent', 'copy-agent-phrase', texts.agent))
    box.appendChild(copyRow('Copy for admin', 'copy-admin-text', texts.admin))
    var close = doc.createElement('button')
    close.type = 'button'
    close.setAttribute('data-nn', 'close')
    close.setAttribute('aria-label', 'Dismiss')
    close.textContent = '×'
    close.style.cssText =
      'position:absolute;top:6px;right:8px;background:none;border:0;color:#ffffff;font-size:18px;cursor:pointer;'
    close.addEventListener('click', function () {
      if (box.parentNode) box.parentNode.removeChild(box)
    })
    box.appendChild(close)
    doc.body.appendChild(box)
    return box
  }

  /**
   * Writes the pending model changes straight into the connected domaiNN's `changes/`
   * folder through nn-fsa, one sealed changeset per model, and drops the drafts it wrote.
   * The folder is asked for once (the handle is remembered per workspace) and must be the
   * domaiNN this console was exported from. Every group is composed before anything is
   * written, so a refused group writes nothing at all. Run starts and handoffs are written
   * too, in their own changeset under `RUN_REQUESTS_MODEL`, so a procedure can be advanced
   * with no agent in front of the person.
   * opts: { win, store, reviewer, now } — injectable for tests.
   */
  function saveChangesToDomain(doc, state, opts) {
    var o = opts || {}
    var active = doc || null
    var current = state || (active && active.__nnConsoleState) || activeState || {}
    var win =
      o.win || (active && active.defaultView) || (typeof window !== 'undefined' ? window : null)
    function fail(reason, message) {
      if (message) showToast(active, message, 'error')
      return Promise.resolve({ ok: false, reason: reason, message: message || '' })
    }

    var support = directSaveSupport(current, win)
    if (!support.available) {
      var unavailable =
        !current.meta || !nonEmptyString(current.meta.workspaceId) ? 'no-workspace' : 'fsa-unavailable'
      return fail(unavailable, support.reason)
    }
    var groups = changeGroupsOf(current)
    if (!groups.length) return fail('nothing-to-save', 'No model change is pending.')
    var problem = pendingBlockingProblem(current)
    if (problem) return fail('blocked', problem)

    var reviewer = nonEmptyString(o.reviewer) ? String(o.reviewer).trim() : getReviewerName()
    var composed = groups.map(function (g) {
      var scoped = Object.assign({}, current, {
        store: {
          drafts: function () {
            return g.drafts.slice()
          },
        },
      })
      // A run-request changeset is filed under its own model id, or the runner cannot tell
      // which procedure it asks for from the file name alone.
      if (g.runRequests) {
        scoped = Object.assign({}, scoped, {
          modelId: RUN_REQUESTS_MODEL,
          meta: Object.assign({}, current.meta, { modelId: RUN_REQUESTS_MODEL }),
        })
      }
      return composeChangesetExport(scoped, reviewer)
    })
    for (var i = 0; i < composed.length; i++) {
      if (!composed[i].ok) return fail('refused', (composed[i].errors || []).join(' '))
    }

    var store = o.store || null
    if (!store && typeof win.nnFsa.createIndexedDbStore === 'function') {
      try {
        store = win.nnFsa.createIndexedDbStore(null)
      } catch {
        store = null
      }
    }
    var writer = win.nnFsa.createWriter({ win: win, store: store })
    var workspaceId = String(current.meta.workspaceId)
    var base = (typeof o.now === 'function' ? o.now() : new Date()).getTime()

    return Promise.resolve(writer.restore(workspaceId))
      .then(function (handle) {
        return handle ? { ok: true } : writer.connect(workspaceId)
      })
      .then(function (connected) {
        if (!connected || !connected.ok) {
          var reason = (connected && connected.reason) || 'aborted'
          if (reason === 'aborted') return { ok: false, reason: reason }
          return fail(reason, connectFailureMessage(reason, connected && connected.found, workspaceId))
        }
        var written = []
        // Sequential: a failure stops the run, and only what was written is dropped.
        return groups
          .reduce(function (chain, g, index) {
            return chain.then(function (stop) {
              if (stop) return stop
              return writer
                .writeChangeset({
                  workspaceId: workspaceId,
                  reviewer: reviewer,
                  // One second apart: the file name carries the stamp, and wx never overwrites.
                  stamp: compactStampOf(new Date(base + index * 1000)),
                  text: composed[index].text,
                })
                .then(function (res) {
                  if (!res || !res.ok) return res || { ok: false, reason: 'write-failed' }
                  written.push({ model: g.model, filename: res.filename, drafts: g.drafts })
                  return null
                })
            })
          }, Promise.resolve(null))
          .then(function (stop) {
            var ids = []
            written.forEach(function (w) {
              w.drafts.forEach(function (d) {
                if (d && d.id) ids.push(d.id)
              })
            })
            if (ids.length && current.store && typeof current.store.clearDrafts === 'function') {
              current.store.clearDrafts(ids)
            }
            if (ids.length && typeof current.refreshUi === 'function') current.refreshUi()
            var files = written.map(function (w) {
              return 'changes/' + w.filename
            })
            if (stop) {
              var msg =
                'Saved ' +
                written.length +
                ' of ' +
                groups.length +
                ' changesets; the next one failed (' +
                (stop.reason || 'write-failed') +
                ').'
              showToast(active, msg, 'error')
              return { ok: false, reason: stop.reason || 'write-failed', files: files }
            }
            var texts = savedChangesTexts(files, workspaceId)
            showSavedChangesNotice(active, files, texts)
            return { ok: true, files: files, texts: texts }
          })
      })
  }

  // The `_concept*` decoration boot puts on each element (rail colour and slot) is
  // runtime-only: it is recomputed on every boot and never belongs in the saved model.
  function withoutRuntimeKeys(element) {
    if (!isObject(element)) return element
    var out = {}
    Object.keys(element).forEach(function (key) {
      if (key.indexOf('_concept') !== 0) out[key] = element[key]
    })
    return out
  }

  // The page as exported, captured once per document before the first boot renders into
  // it: a save writes this shell plus the current slots, never the rendered screen, which
  // the next boot rebuilds from nn-model anyway.
  var exportedShells = typeof WeakMap === 'function' ? new WeakMap() : null

  function captureExportedShell(active) {
    if (!exportedShells || !active || !active.documentElement) return
    if (exportedShells.has(active)) return
    exportedShells.set(active, active.documentElement.cloneNode(true))
  }

  // The data slots (non-executable scripts with an id) of the live document, written into
  // a copy of the exported shell; a slot the shell lacks (nn-drafts created by a save) goes
  // right after the slot that precedes it.
  function shellWithSlots(active) {
    var shell = exportedShells && exportedShells.get(active)
    if (!shell) return null
    var out = shell.cloneNode(true)
    out.removeAttribute('data-nn-console-booted')
    var previous = null
    Array.prototype.forEach.call(active.querySelectorAll('script[id][type]'), function (slot) {
      if (/javascript|module/i.test(slot.getAttribute('type') || '')) return
      var target = null
      Array.prototype.some.call(out.querySelectorAll('script[id]'), function (candidate) {
        if (candidate.id === slot.id) target = candidate
        return target !== null
      })
      if (target) {
        target.textContent = slot.textContent
      } else if (previous && previous.parentNode) {
        target = slot.cloneNode(true)
        previous.parentNode.insertBefore(target, previous.nextSibling)
      }
      if (target) previous = target
    })
    return out
  }

  // The file the console was opened from, when it was opened from disk. A `file:` page has
  // no writable handle for its own URL, but its NAME is what the save dialog must propose:
  // that is what makes the person overwrite this console instead of creating another one.
  function openedFileName(win) {
    var loc = win && win.location
    if (!loc || loc.protocol !== 'file:') return ''
    var path = String(loc.pathname || '')
    var name = path.slice(path.lastIndexOf('/') + 1)
    try {
      name = decodeURIComponent(name)
    } catch {
      /* a malformed escape keeps the raw name */
    }
    return /\.html?$/i.test(name) ? name : ''
  }

  // A separate database from the connected-folder handles: a snapshot is a file, never a
  // folder, and one entry exists per domaiNN and file name (nn-fsa `snapshotKey`).
  var SNAPSHOT_DB = 'nn-console-snapshot'

  function snapshotStore(win) {
    var api = win && win.nnFsa
    if (!api || typeof api.createIndexedDbStore !== 'function') return null
    try {
      return api.createIndexedDbStore(null, SNAPSHOT_DB)
    } catch {
      return null
    }
  }

  function consoleSnapshotKey(win, state, name) {
    var api = win && win.nnFsa
    if (!api || typeof api.snapshotKey !== 'function') return ''
    return api.snapshotKey({
      domainId: (state && state.meta && state.meta.domainId) || '',
      name: name,
    })
  }

  // The one save that asks: File System Access creates a handle only through a dialog. The
  // handle is remembered afterwards, so this runs at most once per console and file name.
  function writeThroughPicker(active, drafts, htmlContent, suggestedName, win, store, key) {
    return win
      .showSaveFilePicker({
        id: 'nn-console-snapshot',
        suggestedName: suggestedName,
        types: [
          {
            description: 'HTML Document',
            accept: { 'text/html': ['.html', '.htm'] },
          },
        ],
      })
      .then(
        function (handle) {
          return handle.createWritable().then(function (writable) {
            return writable.write(htmlContent).then(function () {
              return writable.close().then(function () {
                return rememberHandle(store, key, handle).then(function () {
                  showToast(
                    active,
                    'Sent: ' + (handle.name || suggestedName) + ' — attach it to your reply',
                    'success',
                  )
                  return {
                    ok: true,
                    method: 'file-system-access',
                    inPlace: true,
                    filename: handle.name || suggestedName,
                    html: htmlContent,
                    draftsCount: drafts.length,
                  }
                })
              })
            })
          })
        },
        function (err) {
          if (err && (err.name === 'AbortError' || err.code === 20)) {
            return { ok: false, aborted: true }
          }
          return downloadFallback(active, htmlContent, suggestedName, drafts.length)
        },
      )
  }

  function rememberHandle(store, key, handle) {
    if (!store || !key) return Promise.resolve()
    try {
      return Promise.resolve(store.set(key, handle)).then(
        function () {},
        function () {},
      )
    } catch {
      return Promise.resolve()
    }
  }

  // Serializes the exported shell with the (already synchronized) slots and writes it in
  // place through the File System Access API, or downloads it when that API is unavailable.
  // "In place" means the file this console was opened from: the first save picks it, its
  // handle is remembered, and every later save overwrites it with no dialog at all.
  function writeSnapshot(active, state, opts, drafts) {
    // 2. Serializes the document: the exported shell when boot captured one, else the
    // live document without its boot marker.
    var rootEl = active.documentElement
    var shell = shellWithSlots(active)
    var htmlContent
    if (shell) {
      htmlContent = '<!DOCTYPE html>\n' + shell.outerHTML
    } else {
      var hadBooted = rootEl ? rootEl.getAttribute('data-nn-console-booted') : null
      if (rootEl && hadBooted !== null) rootEl.removeAttribute('data-nn-console-booted')
      htmlContent = '<!DOCTYPE html>\n' + (rootEl ? rootEl.outerHTML : '')
      if (rootEl && hadBooted !== null) rootEl.setAttribute('data-nn-console-booted', hadBooted)
    }

    var win = (active && active.defaultView) || (typeof window !== 'undefined' ? window : null)

    // 3. The opened file's own name first: a title-derived name would create a second
    // console beside the one the person is looking at, which is the bug this avoids.
    var suggestedName =
      openedFileName(win) ||
      (opts && opts.suggestedName) ||
      (state && state.artifactName) ||
      (state && state.meta && state.meta.domainId ? state.meta.domainId + '_console.html' : '') ||
      (active.title ? slugify(active.title) + '.html' : '') ||
      'domaiNN_console.html'

    if (!suggestedName.endsWith('.html') && !suggestedName.endsWith('.htm')) {
      suggestedName += '.html'
    }

    var canUsePicker =
      win && typeof win.showSaveFilePicker === 'function' && opts.forceDownload !== true
    if (!canUsePicker) {
      return Promise.resolve(downloadFallback(active, htmlContent, suggestedName, drafts.length))
    }

    var store = snapshotStore(win)
    var key = consoleSnapshotKey(win, state, suggestedName)
    var fsa = win.nnFsa
    if (store && key && fsa && typeof fsa.saveToRememberedFile === 'function') {
      return fsa
        .saveToRememberedFile({ store: store, key: key, text: htmlContent })
        .then(function (saved) {
          if (!saved || !saved.ok) {
            return writeThroughPicker(active, drafts, htmlContent, suggestedName, win, store, key)
          }
          showToast(active, 'Saved in place: ' + (saved.filename || suggestedName), 'success')
          return {
            ok: true,
            method: 'file-system-access',
            inPlace: true,
            filename: saved.filename || suggestedName,
            html: htmlContent,
            draftsCount: drafts.length,
          }
        })
    }

    return writeThroughPicker(active, drafts, htmlContent, suggestedName, win, store, key)
  }

  /**
   * The one header control's menu, in the order a person needs it: send the file, copy
   * the prompt when a file cannot be attached, then read what will be sent. Each entry
   * carries its icon and the line that says what it produces, so the choice never rests
   * on an internal artifact name.
   */
  function menuIconSvg(name) {
    var svg = UI && typeof UI.icon === 'function' ? UI.icon(name, 14) : ''
    if (svg) return svg
    var icons =
      typeof nnIcons !== 'undefined' && nnIcons && typeof nnIcons.getSvg === 'function'
        ? nnIcons
        : null
    if (icons) return icons.getSvg(name, { size: 14 }) || ''
    return ''
  }

  function exportMenuItemsOf(summary, hasBlockingProblem, direct) {
    var pending = summary.total > 0
    var changes = summary.changes > 0
    var canWrite = Boolean(direct && direct.available)
    // A changeset names its author. Say so beside the item instead of refusing after the
    // click, which is where the person used to learn the field existed at all.
    var identifierProblem = reviewerIdentifierProblem()
    var items = [
      {
        key: 'copy-changeset',
        label: 'Copy changeset',
        icon: menuIconSvg('clipboard-copy'),
        help: !pending
          ? 'Nothing is pending: add a change or request a run first.'
          : hasBlockingProblem
            ? 'Blocked: a pending change would be rejected on apply. Review it first.'
            : 'Put the pending changeset .md (changes and run requests) on the clipboard to paste to your AI assistant.',
        disabled: !pending || Boolean(hasBlockingProblem) || Boolean(identifierProblem),
      },
      {
        key: 'download-changeset',
        label: 'Download changeset .md',
        icon: menuIconSvg('download'),
        help: !pending
          ? 'Nothing is pending: add a change or request a run first.'
          : hasBlockingProblem
            ? 'Blocked: a pending change would be rejected on apply. Review it first.'
            : 'Save the pending changeset .md as a file to attach or keep.',
        disabled: !pending || Boolean(hasBlockingProblem) || Boolean(identifierProblem),
      },
      {
        key: 'save-to-changes',
        label: 'Save Changes',
        icon: menuIconSvg('folder-check'),
        help: !canWrite
          ? (direct && direct.reason) || 'Direct save is not available here: use Send instead.'
          : identifierProblem
            ? identifierProblem
            : !changes
              ? 'No model change is pending.'
              : hasBlockingProblem
                ? 'Blocked: a pending change would be rejected on apply. Review it first.'
                : 'Write the changes straight into the domaiNN folder, one file per model: nothing to attach or paste.',
        disabled: !canWrite || !changes || Boolean(hasBlockingProblem) || Boolean(identifierProblem),
      },
      {
        key: 'send',
        label: 'Send',
        icon: menuIconSvg('upload'),
        help: !pending
          ? 'Nothing is pending: add a change or request a run first.'
          : hasBlockingProblem
            ? 'Blocked: a pending change would be rejected on apply. Review it first.'
            : 'Write this console, with ' +
              pendingSendLabel(summary.changes, summary.actions).replace(/^Send /, '') +
              ', as the one file the agent imports.',
        disabled: !pending || Boolean(hasBlockingProblem),
      },
      {
        key: 'copy-agent-prompt',
        label: 'Copy prompt',
        icon: menuIconSvg('sparkles'),
        help: 'Fallback for when you cannot attach a file: instructions plus the change document, for your agent.',
        disabled: false,
      },
      {
        key: 'review',
        label: 'Review what you copy · ' + summary.total,
        icon: menuIconSvg('review'),
        help: 'Read-only list of what will be copied, with per-item discard and the generated change document.',
        disabled: false,
      },
    ]
    return items
  }

