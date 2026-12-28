  // ---- The connected domaiNN folder: panel and "Reload from disk" ---------------------

  // The console file a domaiNN's `regenerate_console` writes at the folder root.
  var CONSOLE_FILE = 'domaiNN_console.html'

  // Data slots a boot reads and a reload replaces together: swapping only the model would
  // pair new elements with the old schema, config and view facts.
  var RELOAD_SLOTS = ['nn-config', 'nn-schema', 'nn-model', 'nn-view-data']

  // The writer and handle store of the page's File System Access layer, or null.
  var folderStores = typeof WeakMap === 'function' ? new WeakMap() : null

  function domainFolderOf(win, store) {
    var fsa = win && win.nnFsa
    if (!fsa || typeof fsa.createWriter !== 'function') return null
    var backing = store || (folderStores && folderStores.get(win)) || null
    if (!backing && typeof fsa.createIndexedDbStore === 'function') {
      // One store (one IndexedDB connection) per page: the panel is mounted on every refresh.
      try {
        backing = fsa.createIndexedDbStore(null)
        if (folderStores) folderStores.set(win, backing)
      } catch {
        backing = null
      }
    }
    return { fsa: fsa, store: backing, writer: fsa.createWriter({ win: win, store: backing }) }
  }

  // What to tell the person when connecting the domaiNN folder did not work.
  function connectFailureMessage(reason, found, workspaceId) {
    if (reason === 'workspace-mismatch') {
      return (
        'That folder is another domaiNN (' +
        (found || 'no workspace_id') +
        '): pick the folder of ' +
        workspaceId +
        '.'
      )
    }
    return 'Could not connect the domaiNN folder (' + reason + ').'
  }

  var RELOAD_FAILURES = {
    'no-folder': 'No domaiNN folder is connected: connect it first.',
    'permission-denied':
      'The browser did not give access to the domaiNN folder. Use Re-authorize and confirm the prompt; your drafts are untouched.',
    'not-found':
      CONSOLE_FILE +
      ' is not in the connected folder. Ask your agent to regenerate the console; your drafts are untouched.',
    unreadable: CONSOLE_FILE + ' could not be read; your drafts are untouched.',
  }

  // The text of every executable script, in document order. Data slots (a non-JavaScript
  // type) and styles are not code, and a runtime-injected style must never count.
  function executableScriptsOf(root) {
    var out = []
    Array.prototype.forEach.call(root.querySelectorAll('script'), function (script) {
      var type = String(script.getAttribute('type') || '')
        .trim()
        .toLowerCase()
      if (type !== '' && !/javascript|module/.test(type)) return
      out.push(script.textContent || '')
    })
    return out
  }

  // Whether the file on disk carries different console code (bundle, views, app code) than
  // the page that is open: a reload swaps data only, so such a file must be reopened.
  function consoleCodeChanged(active, parsed) {
    var shell = exportedShells && exportedShells.get(active)
    var open = executableScriptsOf(shell || active.documentElement)
    var disk = executableScriptsOf(parsed)
    if (open.length !== disk.length) return true
    return open.some(function (text, index) {
      return text !== disk[index]
    })
  }

  // A note the panel keeps after a reload that found newer code, so the hint outlives the toast.
  var reloadNotes = typeof WeakMap === 'function' ? new WeakMap() : null

  /**
   * Replaces what this page shows with the console file on disk, without reopening it.
   *
   * Reads domaiNN_console.html from the connected folder, validates it completely, and
   * only then swaps every data slot the boot reads and boots again. Drafts survive
   * (localStorage, plus the nn-drafts slot written from the live store first); the active
   * tab, the search text and the selected element are kept as far as they still exist.
   * Newer console code (bundle, views, apps) is NOT loaded: that needs a reopen, and the
   * result says so (`codeChanged`). Every failure shows a toast and changes nothing.
   *
   * opts: { win, store } — injectable for tests.
   */
  function reloadFromDisk(doc, state, opts) {
    var o = opts || {}
    var active = doc || (typeof document !== 'undefined' ? document : null)
    var current = state || (active && active.__nnConsoleState) || activeState || {}
    var win = o.win || (active && active.defaultView) || null
    function fail(reason, message) {
      if (message) showToast(active, message, 'error')
      return { ok: false, reason: reason, message: message || '' }
    }
    if (!active) return Promise.resolve({ ok: false, reason: 'no-document', message: '' })
    if (!(current.meta && nonEmptyString(current.meta.workspaceId))) {
      return Promise.resolve(
        fail('no-workspace', 'This console carries no workspace id: it cannot be reloaded from a folder.'),
      )
    }
    var folder = win && typeof win.showDirectoryPicker === 'function' ? domainFolderOf(win, o.store) : null
    if (!folder) {
      return Promise.resolve(
        fail('fsa-unavailable', 'Reload from disk needs a browser with File System Access (Chrome or Edge).'),
      )
    }
    var workspaceId = String(current.meta.workspaceId)

    return folder.writer
      .readRootFile(workspaceId, CONSOLE_FILE)
      .then(function (read) {
        if (!read.ok) {
          return fail(read.reason, RELOAD_FAILURES[read.reason] || RELOAD_FAILURES.unreadable)
        }
        var Parser = win.DOMParser || (typeof DOMParser !== 'undefined' ? DOMParser : null)
        var parsed = Parser ? new Parser().parseFromString(read.text, 'text/html') : null
        if (!parsed || !parsed.getElementById('nn-model') || !parsed.getElementById('nn-config')) {
          return fail('unreadable', CONSOLE_FILE + ' is not a console file; your drafts are untouched.')
        }
        return decodeModelText(slotText(parsed, 'nn-model')).then(function (modelText) {
          var elementCount
          try {
            // Everything the boot parses is parsed here first: a bad file must fail now,
            // before the live page is touched.
            parseConfig(slotText(parsed, 'nn-config'))
            parseViewData(slotText(parsed, 'nn-view-data'))
            var slots = parseSlots(slotText(parsed, 'nn-schema'), modelText)
            var meta = isObject(slots.model.meta) ? slots.model.meta : {}
            if (nonEmptyString(meta.workspaceId) && String(meta.workspaceId) !== workspaceId) {
              return fail(
                'workspace-mismatch',
                CONSOLE_FILE + ' belongs to another domaiNN (' + meta.workspaceId + '); nothing changed.',
              )
            }
            elementCount = Array.isArray(slots.model.elements) ? slots.model.elements.length : 0
          } catch (err) {
            return fail(
              'unreadable',
              CONSOLE_FILE + ' could not be read (' + ((err && err.message) || err) + '); your drafts are untouched.',
            )
          }

          var codeChanged = consoleCodeChanged(active, parsed)
          var savedDrafts = parseDraftsSlot(slotText(active, 'nn-drafts'))
          var uiState = liveUiState(active, current, isObject(savedDrafts.uiState) ? savedDrafts.uiState : {})
          // The live drafts go into the slot the next boot seeds its store from, so a
          // browser without storage keeps them too and a cleared draft is never revived.
          writeDraftsSlot(
            active,
            JSON.stringify({ drafts: current.store ? current.store.drafts() : [], uiState: uiState }).replace(
              /</g,
              '\\u003c',
            ),
          )
          // What the page held before, so a failed boot can put it back.
          var previousModelText = decodedModels && decodedModels.has(active) ? decodedModels.get(active) : null
          var previousSlots = RELOAD_SLOTS.map(function (id) {
            var slot = active.getElementById(id)
            return { id: id, existed: !!slot, text: slot ? slot.textContent : '' }
          })
          RELOAD_SLOTS.forEach(function (id) {
            var text = slotText(parsed, id)
            var slot = active.getElementById(id)
            // The model keeps its own slot type; a data slot the open page lacks is created.
            if (slot) slot.textContent = text === '' ? '' : '\n' + text + '\n'
            else if (text !== '') writeJsonSlot(active, id, text)
          })

          var booted
          try {
            booted = boot(active, { modelText: modelText })
          } catch (err) {
            booted = { ok: false, error: err }
          }
          if (!booted || booted.ok === false) {
            var why = booted && booted.error && booted.error.message ? ' (' + booted.error.message + ')' : ''
            // Put the previous slots back and start the previous state again, so the page
            // is not left on new data with a broken boot.
            var restored = true
            try {
              previousSlots.forEach(function (prev) {
                var slot = active.getElementById(prev.id)
                if (prev.existed) {
                  if (slot) slot.textContent = prev.text
                  else writeJsonSlot(active, prev.id, prev.text)
                } else if (slot && slot.parentNode) {
                  slot.parentNode.removeChild(slot)
                }
              })
              var again = boot(active, previousModelText === null ? undefined : { modelText: previousModelText })
              if (!again || again.ok === false) restored = false
            } catch (restoreErr) {
              restored = false
            }
            return fail(
              'boot-failed',
              'The reloaded console could not start' +
                why +
                (restored
                  ? '. The previous version is back and your drafts are kept.'
                  : '. Your drafts are kept: reopen the file.'),
            )
          }
          if (reloadNotes) {
            if (codeChanged) {
              reloadNotes.set(
                active,
                'The file on disk carries newer console code. Reopen it to use that code.',
              )
            } else {
              reloadNotes.delete(active)
            }
          }
          showToast(
            active,
            'Reloaded from disk: ' +
              elementCount +
              ' elements.' +
              (codeChanged ? ' The file has newer console code: reopen it to use that.' : ''),
          )
          return { ok: true, elements: elementCount, codeChanged: codeChanged }
        })
      })
      .catch(function (err) {
        return fail('unreadable', 'Reload failed (' + ((err && err.message) || err) + '); your drafts are untouched.')
      })
  }

  function folderButton(active, label, role, onClick) {
    var button = active.createElement('button')
    button.type = 'button'
    button.className = 'btn btn-sm'
    button.setAttribute('data-role', role)
    button.textContent = label
    button.addEventListener('click', onClick)
    return button
  }

  // Remove the previous panel's listener when the actions are mounted again.
  var folderPanelOff = typeof WeakMap === 'function' ? new WeakMap() : null

  /**
   * The domaiNN folder panel: status, Connect, Re-authorize, Disconnect and Reload from
   * disk. It never prompts by itself; every button is a click. It repaints on the page's
   * domain-folder event, which an app panel announces too, so both always agree.
   *
   * opts: { win, store } — injectable for tests. Returns null when the console has no
   * workspace id (a scoped view), where there is no folder to show.
   */
  function buildFolderPanel(doc, state, opts) {
    var o = opts || {}
    var active = doc || (typeof document !== 'undefined' ? document : null)
    var current = state || (active && active.__nnConsoleState) || {}
    var win = o.win || (active && active.defaultView) || null
    if (!active || !(current.meta && nonEmptyString(current.meta.workspaceId))) return null
    var workspaceId = String(current.meta.workspaceId)
    var folder = win ? domainFolderOf(win, o.store) : null
    var canPick = !!(win && typeof win.showDirectoryPicker === 'function' && folder)

    var panel = active.createElement('div')
    panel.className = 'nn-folder-access'
    panel.setAttribute('data-nn', 'folder-access')
    var title = active.createElement('div')
    title.className = 'nn-folder-access-title'
    title.textContent = 'domaiNN folder'
    var status = active.createElement('div')
    status.className = 'nn-folder-access-status'
    var actions = active.createElement('div')
    actions.className = 'nn-folder-access-actions'
    var note = active.createElement('p')
    note.className = 'nn-folder-access-note'
    var msg = active.createElement('p')
    msg.className = 'nn-folder-access-msg'
    msg.setAttribute('role', 'status')
    ;[title, status, actions, note, msg].forEach(function (node) {
      panel.appendChild(node)
    })

    function say(text) {
      msg.textContent = text || ''
    }
    function changed() {
      if (folder && folder.fsa.announceDomainFolderChange) folder.fsa.announceDomainFolderChange(win)
      else repaint()
    }
    // Runs a click action; an unexpected failure shows in the panel and never throws.
    function act(work) {
      return Promise.resolve()
        .then(work)
        .catch(function (err) {
          say(String((err && err.message) || err))
        })
    }

    function repaint() {
      var describe = folder
        ? folder.fsa.describeDomainFolder(folder.writer, workspaceId)
        : Promise.resolve({ connected: false, name: '', permission: null })
      return describe.then(function (info) {
        status.textContent = info.connected ? 'Connected: ' + info.name : 'Not connected'
        status.setAttribute('data-connected', info.connected ? 'true' : 'false')
        actions.innerHTML = ''
        if (!canPick) {
          say('This browser cannot access folders (File System Access: Chrome or Edge).')
          return
        }
        if (!info.connected) {
          actions.appendChild(
            folderButton(active, 'Connect domaiNN folder', 'connect', function () {
              return act(function () {
                return folder.writer.connect(workspaceId).then(function (res) {
                  if (res && res.ok) {
                    say('')
                    return changed()
                  }
                  if (res && res.reason === 'aborted') return
                  say(connectFailureMessage(res && res.reason, res && res.found, workspaceId))
                })
              })
            }),
          )
        } else {
          if (info.permission !== 'granted') {
            note.textContent = 'The browser asks you to confirm access again.'
            actions.appendChild(
              folderButton(active, 'Re-authorize', 'reauthorize', function () {
                return act(function () {
                  return folder.writer.restore(workspaceId).then(function (handle) {
                    if (!handle) return changed()
                    return folder.fsa.ensurePermission(handle).then(function (permission) {
                      say(permission === 'granted' ? '' : 'Access was not granted.')
                      return changed()
                    })
                  })
                })
              }),
            )
          }
          var reload = folderButton(active, 'Reload from disk', 'reload', function () {
            return act(function () {
              return reloadFromDisk(active, active.__nnConsoleState || current, { win: win, store: folder.store })
            })
          })
          reload.title = 'Re-read ' + CONSOLE_FILE + ' from the folder. Drafts are kept.'
          actions.appendChild(reload)
          actions.appendChild(
            folderButton(active, 'Disconnect', 'disconnect', function () {
              return act(function () {
                return folder.fsa.forgetDomainFolder(folder.store, workspaceId).then(function (res) {
                  say(
                    res && res.ok
                      ? 'Disconnected. Save to changes/ will ask for the folder again.'
                      : 'Could not disconnect the folder.',
                  )
                  return changed()
                })
              })
            }),
          )
        }
        if (info.connected && info.permission === 'granted') note.textContent = ''
        var stored = reloadNotes && reloadNotes.get(active)
        if (stored) note.textContent = stored
      })
    }

    repaint()
    if (folder && typeof folder.fsa.onDomainFolderChange === 'function') {
      var off = folder.fsa.onDomainFolderChange(win, function () {
        if (!active.contains(panel)) return off()
        repaint()
      })
      var previous = folderPanelOff && folderPanelOff.get(active)
      if (previous) previous()
      if (folderPanelOff) folderPanelOff.set(active, off)
    }
    return panel
  }

  function mountNavbarActions(doc, state) {
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return null
    // A console that does not declare the export need gets no export surface at all:
    // the header action IS the export.
    var config = parseConfig(slotText(active, 'nn-config'))
    if (!hasNeed(config, 'feedback-export')) return null
    var target = active.getElementById('nn-navbar-actions')
    if (!target) {
      // The artifact shell always carries a navbar; a shell without one still gets the
      // actions, in the banner the export surface already owns.
      var host =
        (active.querySelector && active.querySelector('.nn-navbar')) ||
        active.getElementById('nn-feedback-banner') ||
        active.body
      if (host) {
        target = active.createElement('div')
        target.id = 'nn-navbar-actions'
        target.className = 'nn-navbar-actions'
        host.appendChild(target)
      }
    }
    if (!target || !UI || typeof UI.TopBarActions !== 'function') return null
    var newElementButton = active.querySelector('[data-nn="new-element"]')
    if (newElementButton && newElementButton.parentNode === target)
      target.removeChild(newElementButton)
    target.innerHTML = ''
    var summary = pendingSummaryOf(state)
    var blocking = pendingBlockingProblem(state)
    var actionsEl = UI.TopBarActions(
      {
        draftsCount: summary.total,
        sendLabel: summary.label,
        menuItems: exportMenuItemsOf(summary, blocking, directSaveSupport(state, active.defaultView)),
      },
      {
        doc: active,
        beforeItems: function () {
          return buildReviewerMenuField(active)
        },
        onSelect: function (key) {
          if (key === 'save-to-changes') saveChangesToDomain(active, state)
          else if (key === 'send') sendPending(active, state)
          else if (key === 'copy-agent-prompt') copyAgentPrompt(active, state)
          else if (key === 'review') openExportModal(active, state)
          else if (key === 'copy-changeset') copyPendingChangeset(active, state, { identifier: getReviewerName() })
          else if (key === 'download-changeset')
            downloadPendingChangeset(active, state, { identifier: getReviewerName() })
        },
        onOpenModal: function () {
          return openExportModal(active, state, { startTab: 'send' })
        },
      },
    )
    var identity = buildNavbarIdentity(active)
    if (identity) target.appendChild(identity)
    if (actionsEl) {
      // Save Changes and the domaiNN folder are ONE section: saving needs a folder, and the
      // folder row only means something as the second half of the save. They are wrapped in
      // a single `nn-actions-menu-section` so the menu reads them as one block instead of two
      // sibling entries. The panel stays a sibling of the button (a button may not nest
      // interactive controls), inside the wrapper the layout carries the grouping.
      var menu = actionsEl.querySelector('.nn-navbar-actions-menu')
      var saveItem = menu ? menu.querySelector('[data-nn-menu="save-to-changes"]') : null
      var folderPanel = menu ? buildFolderPanel(active, state) : null
      if (folderPanel) {
        folderPanel.classList.add('nn-actions-menu-folder')
        var section = active.createElement('div')
        section.className = 'nn-actions-menu-section'
        section.setAttribute('data-nn', 'save-section')
        if (saveItem && saveItem.parentNode) {
          saveItem.parentNode.insertBefore(section, saveItem)
          section.appendChild(saveItem)
          section.appendChild(folderPanel)
        } else {
          section.appendChild(folderPanel)
          menu.insertBefore(section, menu.firstChild)
        }
      }
      target.appendChild(actionsEl)
    }
    var exportOptions = active.querySelector('#nn-feedback-modal .nn-export-more-actions')
    if (exportOptions) {
      var previousSection = exportOptions.querySelector('[data-nn="save-section"]')
      if (previousSection) {
        var previousSave = previousSection.querySelector('[data-nn-export-option="save-to-changes"]')
        if (previousSave) exportOptions.insertBefore(previousSave, previousSection)
        previousSection.remove()
      }
      var saveItem = exportOptions.querySelector('[data-nn-export-option="save-to-changes"]')
      var folderPanel = buildFolderPanel(active, state)
      if (folderPanel && saveItem) {
        folderPanel.classList.add('nn-actions-menu-folder')
        var section = active.createElement('div')
        section.className = 'nn-actions-menu-section'
        section.setAttribute('data-nn', 'save-section')
        exportOptions.insertBefore(section, saveItem)
        section.appendChild(saveItem)
        section.appendChild(folderPanel)
      }
    }
    // The one Changes entry keeps its id: it is the menu's read-only review link, not a
    // second export control beside the action.
    var reviewItem = target.querySelector('[data-nn-menu="review"]')
    if (reviewItem) {
      reviewItem.id = 'nn-feedback-open'
      reviewItem.setAttribute('data-nn-bound', '1')
    }
    // Keep creation actions in the application header; moving this button into the
    // export dialog makes it look like part of the send/review workflow.
    if (newElementButton && newElementButton.parentNode !== target) {
      var navbar = active.querySelector('.nn-navbar')
      if (navbar) navbar.appendChild(newElementButton)
    }
    applyUnsentSignal(active, summary.total)
    return target
  }

