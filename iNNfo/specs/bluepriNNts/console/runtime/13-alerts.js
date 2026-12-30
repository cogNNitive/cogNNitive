  // ---- Alerts: the one place for what is wrong in the domaiNN ---------------------
  // Diagnostics of the last export, lineage warnings, model placement and file integrity,
  // one row each: severity, message, the unit or file it is about, and what to do.

  function localAlertRows(meta) {
    var preflight = meta && meta.preflight
    var items = preflight && Array.isArray(preflight.items) ? preflight.items : []
    var occurrences = Object.create(null)
    return items.map(function (item) {
      var status = String((item && item.status) || 'unknown')
      var name = String((item && item.name) || '')
      var detail = String((item && item.detail) || '')
      var base = JSON.stringify([status, name])
      var occurrence = occurrences[base] || 0
      occurrences[base] = occurrence + 1
      return {
        status: status,
        name: name,
        detail: detail,
        id: JSON.stringify([status, name, occurrence]),
        fingerprint: JSON.stringify([status, name, detail]),
      }
    })
  }

  function queueLocalDiagnosticAck(doc, meta, row) {
    var st = (doc && doc.__nnConsoleState) || activeState
    if (!st || !st.store || typeof st.store.addDraft !== 'function') return
    var target = String((meta && (meta.modelId || meta.model || meta.domainId)) || '')
    if (!target) return
    st.store.addDraft({
      kind: 'domain_alert_ack',
      target: target,
      fingerprint: row.fingerprint,
      notes: 'Domain diagnostic acknowledgement: ' + encodeURIComponent(row.fingerprint),
    })
  }

  function draftsOfDocument(doc) {
    var st = (doc && doc.__nnConsoleState) || activeState
    return st && st.store && typeof st.store.drafts === 'function' ? st.store.drafts() : []
  }

  function queuedLocalDiagnosticAck(doc, row) {
    return draftsOfDocument(doc).some(function (draft) {
      return draft && draft.kind === 'domain_alert_ack' && draft.fingerprint === row.fingerprint
    })
  }

  function queuedAcceptDraftFor(doc, modelId) {
    var want = String(modelId || '')
    return (
      draftsOfDocument(doc).filter(function (d) {
        return d && d.kind === 'accept_warnings' && String(d.target || d.knowledge_id || '') === want
      })[0] || null
    )
  }

  function refreshAlertDrafts(doc, render) {
    var st = (doc && doc.__nnConsoleState) || activeState
    if (st && typeof st.onDraftsChanged === 'function') st.onDraftsChanged()
    var ctrl = st && st.controller
    if (ctrl && typeof ctrl.refresh === 'function') ctrl.refresh()
    if (typeof render === 'function') render()
  }

  function readAlertAcks(payload, rows) {
    var changesets = payload && Array.isArray(payload.changes) ? payload.changes : []
    var saved = Object.create(null)
    changesets.forEach(function (changeset) {
      var changes = changeset && Array.isArray(changeset.changes) ? changeset.changes : []
      changes.forEach(function (change) {
        if (
          !change ||
          change.op !== 'comment' ||
          String(change.status || (changeset && changeset.status) || '') !== 'applied'
        )
          return
        var notes = String(change.notes || '')
        var match = notes.match(/^Domain diagnostic acknowledgement: (.+)$/)
        if (match) {
          try {
            saved[decodeURIComponent(match[1])] = {
              changeId: change.id,
              acknowledgedAt: change.applied_at || (changeset && changeset.applied_at) || '',
            }
          } catch {
            // Ignore malformed historical comments.
          }
        }
      })
    })
    var current = Object.create(null)
    rows.forEach(function (row) {
      var ack = saved[row.fingerprint]
      if (ack) current[row.id] = ack
    })
    return current
  }

  var SEVERITY = {
    error: { label: 'Error', tone: 'error', rank: 0 },
    warning: { label: 'Warning', tone: 'warn', rank: 1 },
    info: { label: 'Note', tone: 'muted', rank: 2 },
  }

  function diagnosticSeverity(status) {
    var key = String(status || '').toLowerCase()
    if (/error|invalid|fail|block|missing/.test(key)) return 'error'
    if (/^(info|ok)$/.test(key)) return 'info'
    return 'warning'
  }

  /** What is wrong with one indexed file, in words; empty when nothing is. */
  function fileProblems(entry) {
    var out = []
    var sidecar = entry && entry.sidecar
    if (sidecar && sidecar.exists === false) out.push('No sidecar')
    else if (sidecar && sidecar.valid === false) out.push('Sidecar is not valid')
    else if (sidecar && sidecar.sha256Matches === false) out.push('Sidecar digest is stale')
    if (entry && entry.uncited) out.push('Not cited by any knowledge unit or change')
    return out
  }

  /**
   * The open and the settled alerts of this console. A row is
   * `{ key, severity, message, modelId | path, diagnostic | lineage, seen }`.
   */
  function alertsOf(meta, payload) {
    var open = []
    var settled = []
    var seenKeys = Object.create(null)
    function add(list, row) {
      var key = [row.severity, row.code, row.message, row.modelId || row.path || ''].join('\u0000')
      if (seenKeys[key]) return
      seenKeys[key] = true
      row.key = key
      list.push(row)
    }

    var files = payload && payload.files
    var inventory = files && Array.isArray(files.inventory) ? files.inventory : []
    // Files a diagnostic already reports a sidecar problem for.
    var diagnosed = Object.create(null)

    var local = localAlertRows(meta)
    var acks = readAlertAcks(payload, local)
    local.forEach(function (row) {
      var message = row.detail || row.name || row.status
      var path = inventory
        .map(function (entry) {
          return String((entry && entry.path) || '')
        })
        .filter(function (candidate) {
          return candidate && (row.name === candidate || row.detail.indexOf(candidate) !== -1)
        })[0]
      if (path && /sidecar/i.test(row.detail)) diagnosed[path] = true
      // The file is named by its link; a subject that is no indexed file stays beside the code.
      var code = [row.status, path || row.name === message ? '' : row.name]
        .filter(Boolean)
        .join(' · ')
      if (!acks[row.id]) {
        add(open, {
          severity: diagnosticSeverity(row.status),
          message: message,
          code: code,
          diagnostic: row,
          path: path,
        })
        return
      }
      var note = 'Acknowledged in changeset ' + String(acks[row.id].changeId || '')
      var at = new Date(acks[row.id].acknowledgedAt || '')
      if (!isNaN(at.getTime())) note += ' · ' + at.toLocaleString()
      add(settled, { severity: 'info', message: message, code: code, path: path, seen: note })
    })

    var lineage =
      meta && meta.lineageSummary && Array.isArray(meta.lineageSummary.models)
        ? meta.lineageSummary.models
        : []
    lineage.forEach(function (item) {
      if (!item) return
      var codes = Object.keys(item.codes || {})
        .sort()
        .map(function (code) {
          return code + ': ' + String(item.codes[code])
        })
        .join(' · ')
      var accepted = Number(item.acknowledged) > 0 ? item.acknowledged + ' accepted' : ''
      var total = Number(item.total) || 0
      var row = {
        severity: total ? 'warning' : 'info',
        message: [
          total ? plural(total, 'lineage warning') : 'Lineage warnings',
          codes,
          accepted,
          item.archived ? 'archived' : '',
        ]
          .filter(Boolean)
          .join(' · '),
        modelId: item.id,
        title: item.title,
      }
      // A ledger may name a document by its path: show the model it is.
      var named = summaryModels(meta).filter(function (m) {
        return modelKey(m.id) === modelKey(item.id)
      })[0]
      if (named) {
        row.modelId = named.id
        row.title = named.title
      }
      if (total) {
        row.lineage = item
        add(open, row)
      } else if (accepted) {
        row.seen = 'Accepted'
        add(settled, row)
      }
    })

    summaryModels(meta).forEach(function (m) {
      var storage = (m && m.storage) || {}
      if (storage.placement === 'PLACEMENT_MISMATCH')
        add(open, {
          severity: 'warning',
          message: 'PLACEMENT_MISMATCH: the document is outside the folder its concept declares',
          modelId: m.id,
          title: m.title,
        })
      if (storage.problem === 'mixed')
        add(open, {
          severity: 'warning',
          message: 'Mixed storage: distributed elements are held in this document',
          modelId: m.id,
          title: m.title,
        })
    })

    inventory.forEach(function (entry) {
      var problems = fileProblems(entry).filter(function (problem) {
        return !(diagnosed[entry.path] && /sidecar/i.test(problem))
      })
      if (!problems.length) return
      add(open, {
        severity: entry.uncited && problems.length === 1 ? 'info' : 'warning',
        message: problems.join(' · '),
        path: entry.path,
      })
    })

    open.sort(function (a, b) {
      return SEVERITY[a.severity].rank - SEVERITY[b.severity].rank
    })
    return { open: open, settled: settled }
  }

  /** The open alerts, less those already answered by a draft waiting to be sent. */
  function domainAlertActiveCount(doc, meta, payload) {
    return alertsOf(meta, payload).open.filter(function (row) {
      if (row.diagnostic) return !queuedLocalDiagnosticAck(doc, row.diagnostic)
      return !(row.lineage && queuedAcceptDraftFor(doc, row.lineage.id))
    }).length
  }

  function updateAlertBadge(doc, meta, payload) {
    var button = doc.querySelector('#nn-domain-subtabs .nn-tab[data-tab="alerts"]')
    if (!button) return
    var existing = button.querySelector('.nn-alert-badge')
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing)
    var count = domainAlertActiveCount(doc, meta, payload)
    if (count > 0) button.appendChild(el('span', 'nn-alert-badge nn-tab-count', String(count)))
  }

  function openAcceptWarningsModal(doc, meta, item, onQueued) {
    if (!doc || !doc.body || !item) return
    var st = (doc && doc.__nnConsoleState) || activeState
    if (!st || !st.store || typeof st.store.addDraft !== 'function') return
    var body = el('div', 'nn-dialog-pane')
    body.appendChild(
      el(
        'p',
        'text-sm opacity-80 mb-3',
        'Records an accept_warnings change for "' +
          item.id +
          '". Only existing counts are acknowledged; any growth re-surfaces as a live warning.',
      ),
    )
    var existing = queuedAcceptDraftFor(doc, item.id)
    var selected = {}
    var codeList = Object.keys((item && item.codes) || {})
    codeList.forEach(function (c) {
      selected[c] =
        existing && Array.isArray(existing.codes) ? existing.codes.indexOf(c) !== -1 : true
    })

    var codesWrap = el('div', 'nn-accept-codes mb-3')
    codeList.forEach(function (code) {
      var label = el('label', 'nn-accept-code-item flex items-center gap-2 mb-1')
      var cb = el('input')
      cb.setAttribute('type', 'checkbox')
      cb.setAttribute('value', code)
      cb.checked = !!selected[code]
      cb.addEventListener('change', function () {
        selected[code] = cb.checked
      })
      label.appendChild(cb)
      label.appendChild(doc.createTextNode(code + ' (' + String(item.codes[code] || 0) + ')'))
      codesWrap.appendChild(label)
    })
    body.appendChild(codesWrap)

    var reasonLabel = el('label', 'block text-sm font-semibold mb-1', 'Reason (notes)')
    reasonLabel.setAttribute('for', 'nn-accept-reason')
    body.appendChild(reasonLabel)
    var reasonInput = el('textarea', 'nn-accept-reason w-full')
    reasonInput.id = 'nn-accept-reason'
    reasonInput.setAttribute('rows', '3')
    reasonInput.setAttribute(
      'placeholder',
      'e.g. Imported historical model; content reviewed and accepted.',
    )
    reasonInput.value =
      (existing && (existing.notes || existing.comment)) ||
      'Reviewed lineage warnings in console; accepted at current snapshot.'
    body.appendChild(reasonInput)

    var errorEl = el('p', 'nn-accept-error text-sm mt-2')
    errorEl.style.color = '#b91c1c'
    errorEl.style.display = 'none'
    body.appendChild(errorEl)

    var cancelBtn = el('button', 'nn-btn btn btn-ghost btn-sm', 'Cancel')
    cancelBtn.setAttribute('type', 'button')
    var confirmBtn = el('button', 'nn-btn btn btn-primary btn-sm', 'Record acceptance')
    confirmBtn.setAttribute('type', 'button')
    confirmBtn.setAttribute('data-nn-action', 'confirm-accept-warnings')
    var dialog = openDialog(doc, 'nn-accept-warnings-modal', {
      title: 'Accept lineage warnings — ' + (item.title || item.id),
      className: 'nn-accept-warnings-modal',
      sticky: true,
      body: [body],
      footer: [cancelBtn, confirmBtn],
    })

    cancelBtn.addEventListener('click', function () {
      dialog.dismiss()
    })
    confirmBtn.addEventListener('click', function () {
      var chosen = codeList.filter(function (c) {
        return !!selected[c]
      })
      var notes = String(reasonInput.value || '').trim()
      if (chosen.length === 0 || !notes) {
        errorEl.textContent = chosen.length
          ? 'Enter a reason explaining the acceptance.'
          : 'Select at least one warning code.'
        errorEl.style.display = 'block'
        return
      }
      st.store.addDraft({
        kind: 'accept_warnings',
        target: item.id,
        knowledge_id: item.id,
        codes: chosen,
        notes: notes,
      })
      dialog.dismiss()
      refreshAlertDrafts(doc, onQueued)
    })
  }

  function mountAlerts(ctx) {
    var doc = ctx.doc
    var meta = (ctx.payload && ctx.payload.meta) || {}
    var payload = ctx.payload && ctx.payload.model
    var host = ctx.container

    function actionButton(label, onClick) {
      var button = el('button', 'nn-btn btn btn-xs btn-ghost', label)
      button.setAttribute('type', 'button')
      button.addEventListener('click', onClick)
      return button
    }

    function subjectOf(row) {
      var cell = el('span', 'nn-alert-subject')
      if (row.modelId) {
        cell.appendChild(
          UI.Ku('document', { model: row.modelId, label: row.title || row.modelId }, { doc: doc }),
        )
      } else if (row.path) {
        var link = el('a', 'nn-alert-file', row.path)
        link.setAttribute('href', '#files&path=' + encodeURIComponent(row.path))
        cell.appendChild(link)
      }
      return cell
    }

    function actionOf(row) {
      if (row.seen) return el('span', 'nn-alert-seen', row.seen)
      if (row.diagnostic) {
        var queued = queuedLocalDiagnosticAck(doc, row.diagnostic)
        var ack = actionButton(
          queued ? 'Acknowledgement queued' : 'Queue acknowledgement',
          function () {
            queueLocalDiagnosticAck(doc, meta, row.diagnostic)
            refreshAlertDrafts(doc, render)
          },
        )
        ack.disabled = queued
        return ack
      }
      if (row.lineage) {
        var accept = actionButton(
          queuedAcceptDraftFor(doc, row.lineage.id) ? 'Acceptance queued' : 'Accept warnings',
          function () {
            openAcceptWarningsModal(doc, meta, row.lineage, render)
          },
        )
        accept.setAttribute('data-nn-action', 'accept-warnings')
        return accept
      }
      if (row.path) {
        var open = el('a', 'nn-btn btn btn-xs btn-ghost', 'Open file')
        open.setAttribute('href', '#files&path=' + encodeURIComponent(row.path))
        return open
      }
      return actionButton('Show in Navigator', function () {
        revealInNavigator(doc, formatFacetToken('model', row.modelId))
      })
    }

    function rowList(rows) {
      var list = el('ul', 'nn-alerts-list')
      rows.forEach(function (row) {
        var li = el('li', 'nn-alert-item')
        var severity = SEVERITY[row.severity]
        li.appendChild(
          UI.StatusBadge(
            { status: row.severity, label: severity.label, tone: severity.tone },
            { doc: doc },
          ),
        )
        var text = el('div', 'nn-alert-body')
        text.appendChild(el('span', 'nn-alert-item-text', row.message))
        if (row.code) text.appendChild(el('span', 'nn-alert-code', row.code))
        text.appendChild(subjectOf(row))
        li.appendChild(text)
        li.appendChild(actionOf(row))
        list.appendChild(li)
      })
      return list
    }

    function render() {
      host.innerHTML = ''
      var alerts = alertsOf(meta, payload)
      var root = el('div', 'nn-domain-alerts')
      root.appendChild(el('h2', 'nn-summary-title', 'Alerts'))
      root.appendChild(
        el(
          'p',
          'nn-alerts-summary',
          plural(alerts.open.length, 'open alert') +
            ', as of the last export. Acknowledging or accepting one records a change to send.',
        ),
      )
      var unacknowledged = alerts.open.filter(function (row) {
        return row.diagnostic && !queuedLocalDiagnosticAck(doc, row.diagnostic)
      })
      if (unacknowledged.length > 1) {
        root.appendChild(
          actionButton('Queue all acknowledgements', function () {
            unacknowledged.forEach(function (row) {
              queueLocalDiagnosticAck(doc, meta, row.diagnostic)
            })
            refreshAlertDrafts(doc, render)
          }),
        )
      }
      root.appendChild(
        alerts.open.length
          ? rowList(alerts.open)
          : UI.EmptyState({ message: 'Nothing is wrong in this export.' }, { doc: doc }),
      )
      if (alerts.settled.length) {
        var details = el('details', 'nn-alerts-acknowledged')
        details.appendChild(
          el('summary', '', 'Acknowledged or accepted (' + alerts.settled.length + ')'),
        )
        details.appendChild(rowList(alerts.settled))
        root.appendChild(details)
      }
      host.appendChild(root)
      updateAlertBadge(doc, meta, payload)
    }

    render()
    return { onShow: render }
  }

