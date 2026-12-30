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

  function queuedLocalDiagnosticAck(doc, row) {
    var st = (doc && doc.__nnConsoleState) || activeState
    var drafts = st && st.store && typeof st.store.drafts === 'function' ? st.store.drafts() : []
    return drafts.some(function (draft) {
      return draft && draft.kind === 'domain_alert_ack' && draft.fingerprint === row.fingerprint
    })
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
        ) return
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

  function domainAlertActiveCount(meta, payload) {
    var rows = localAlertRows(meta)
    var acks = readAlertAcks(payload, rows)
    var localCount = rows.filter(function (row) {
      return !acks[row.id]
    }).length
    var lineageModels =
      meta && meta.lineageSummary && Array.isArray(meta.lineageSummary.models)
        ? meta.lineageSummary.models
        : []
    return lineageModels.reduce(function (sum, item) {
      return sum + (Number(item && item.total) || 0)
    }, localCount)
  }

  function updateAlertBadge(doc, meta, payload) {
    var button = doc.querySelector('#nn-domain-subtabs .nn-tab[data-tab="alerts"]')
    if (!button) return
    var existing = button.querySelector('.nn-alert-badge')
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing)
    var count = domainAlertActiveCount(meta, payload)
    if (count > 0) {
      button.appendChild(el('span', 'nn-alert-badge badge badge-sm badge-neutral', String(count)))
    }
  }

  function mountAlerts(ctx) {
    var doc = ctx.doc
    var meta = (ctx.payload && ctx.payload.meta) || {}
    var host = ctx.container
    var localRows = localAlertRows(meta)
    var lineageModels =
      meta.lineageSummary && Array.isArray(meta.lineageSummary.models)
        ? meta.lineageSummary.models.filter(function (item) {
            return item && (item.total > 0 || item.acknowledged > 0)
          })
        : []
    var payloadModel = ctx.payload && ctx.payload.model
    var changes = payloadModel && Array.isArray(payloadModel.changes) ? payloadModel.changes : []
    var acks = readAlertAcks(payloadModel, localRows)

    function render() {
      host.innerHTML = ''
      var activeLocal = localRows.filter(function (row) {
        return !acks[row.id]
      })
      var seenLocal = localRows.filter(function (row) {
        return !!acks[row.id]
      })
      var activeLineage = lineageModels.filter(function (item) {
        return Number(item.total) > 0
      })
      var activeLineageCount = activeLineage.reduce(function (sum, item) {
        return sum + (Number(item.total) || 0)
      }, 0)
      var acceptedLineageCount = lineageModels.reduce(function (sum, item) {
        return sum + (Number(item.acknowledged) || 0)
      }, 0)
      var totalActive = activeLocal.length + activeLineageCount
      var totalSeen = seenLocal.length + acceptedLineageCount
      var root = el('div', 'nn-domain-alerts')
      root.appendChild(el('h2', 'nn-summary-title', 'Alerts'))
      root.appendChild(
        el(
          'p',
          'nn-alerts-summary',
          totalActive + ' active diagnostics · ' + totalSeen + ' acknowledged or accepted',
        ),
      )

      var sourceNote = el(
        'p',
        'nn-alerts-note',
        'Local diagnostics reflect the last console export. Acknowledge records a comment change in this domaiNN; a changed diagnostic fingerprint becomes active again.',
      )
      root.appendChild(sourceNote)

      var localSection = el('section', 'nn-alerts-section')
      localSection.appendChild(el('h3', 'nn-summary-section', 'Local diagnostics'))
      if (activeLocal.length) {
        var acknowledgeAll = el(
          'button',
          'nn-btn btn btn-sm btn-ghost',
          'Queue acknowledgements in changeset',
        )
        acknowledgeAll.setAttribute('type', 'button')
        acknowledgeAll.addEventListener('click', function () {
          activeLocal.forEach(function (row) {
            queueLocalDiagnosticAck(doc, meta, row)
          })
          refreshAlertDrafts(doc, render)
          render()
        })
        localSection.appendChild(acknowledgeAll)
        var activeList = el('ul', 'nn-alerts-list')
        activeLocal.forEach(function (row) {
          var li = el('li', 'nn-alert-item')
          var text = [row.status, row.name, row.detail].filter(Boolean).join(' — ')
          li.appendChild(el('span', 'nn-alert-item-text', text))
          var alreadyQueued = queuedLocalDiagnosticAck(doc, row)
          var button = el(
            'button',
            'nn-btn btn btn-xs btn-ghost',
            alreadyQueued ? 'Acknowledgement queued' : 'Queue acknowledgement',
          )
          button.setAttribute('type', 'button')
          button.disabled = alreadyQueued
          button.addEventListener('click', function () {
            queueLocalDiagnosticAck(doc, meta, row)
            refreshAlertDrafts(doc, render)
            render()
          })
          li.appendChild(button)
          activeList.appendChild(li)
        })
        localSection.appendChild(activeList)
      } else {
        localSection.appendChild(UI.EmptyState({ message: 'No unacknowledged local diagnostics.' }, { doc: doc }))
      }
      if (seenLocal.length) {
        var seenDetails = el('details', 'nn-alerts-acknowledged')
        seenDetails.appendChild(
          el('summary', '', 'Acknowledged local diagnostics (' + seenLocal.length + ')'),
        )
        var seenList = el('ul', 'nn-alerts-list')
        seenLocal.forEach(function (row) {
          var li = el('li', 'nn-alert-item nn-alert-item-acknowledged')
          li.appendChild(
            el(
              'span',
              'nn-alert-item-text',
              [row.status, row.name, row.detail].filter(Boolean).join(' — '),
            ),
          )
          var seenAt = acks[row.id] && acks[row.id].acknowledgedAt
          var seenLabel = 'Acknowledged in changeset ' + String((acks[row.id] && acks[row.id].changeId) || '')
          if (seenAt) {
            var seenDate = new Date(seenAt)
            if (!isNaN(seenDate.getTime())) seenLabel += ' · ' + seenDate.toLocaleString()
          }
          li.appendChild(el('span', 'nn-alert-seen', seenLabel))
          seenList.appendChild(li)
        })
        seenDetails.appendChild(seenList)
        localSection.appendChild(seenDetails)
      }
      root.appendChild(localSection)

      var lineageSection = el('section', 'nn-alerts-section')
      lineageSection.appendChild(el('h3', 'nn-summary-section', 'Lineage warnings'))
      if (!lineageModels.length) {
        lineageSection.appendChild(UI.EmptyState({ message: 'No lineage warnings in this export.' }, { doc: doc }))
      } else {
        var lineageList = el('ul', 'nn-alerts-list')
        lineageModels.forEach(function (item) {
          var li = el('li', 'nn-alert-item')
          var codes = Object.keys(item.codes || {})
            .sort()
            .map(function (code) {
              return code + ': ' + String(item.codes[code])
            })
          var label =
            (item.title && item.title !== item.id ? item.title + ' (' + item.id + ')' : item.id) +
            (item.archived ? ' [archived]' : '') +
            ' — ' +
            (codes.join(' · ') || 'no active warning codes') +
            (Number(item.acknowledged) > 0 ? ' · ' + item.acknowledged + ' accepted' : '')
          li.appendChild(el('span', 'nn-alert-item-text', label))
          if (Number(item.total) > 0) {
            var queued = queuedAcceptDraftFor(doc, item.id)
            var acceptBtn = el(
              'button',
              'nn-btn btn btn-xs btn-ghost',
              queued ? 'Acceptance queued' : 'Accept warnings',
            )
            acceptBtn.setAttribute('type', 'button')
            acceptBtn.setAttribute('data-nn-action', 'accept-warnings')
            acceptBtn.addEventListener('click', function () {
              openAcceptWarningsModal(doc, meta, item, render)
            })
            li.appendChild(acceptBtn)
          } else {
            li.appendChild(el('span', 'nn-alert-seen', 'Accepted'))
          }
          lineageList.appendChild(li)
        })
        lineageSection.appendChild(lineageList)
      }
      root.appendChild(lineageSection)
      host.appendChild(root)
      updateAlertBadge(doc, meta, payloadModel)
    }

    render()
    return { onShow: render }
  }

