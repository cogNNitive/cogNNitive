  // ---- Summary tab: the domaiNN at a glance -------------------------------------

  function fieldHasValue(value) {
    if (value === null || value === undefined) return false
    if (typeof value === 'string') return value.trim() !== ''
    if (Array.isArray(value)) return value.length > 0
    return true
  }

  function pct(part, whole) {
    return whole > 0 ? Math.round((part / whole) * 100) : 0
  }

  // Declared vs filled fields over a set of elements. A field counts as declared
  // when the schema lists it for the element's concept.
  function fieldFill(elements, schema) {
    var declared = {}
    ;(schema && Array.isArray(schema.fields) ? schema.fields : []).forEach(function (f) {
      if (!f || !f.concept || !f.name) return
      ;(declared[f.concept] = declared[f.concept] || []).push(f.name)
    })
    var total = 0
    var filled = 0
    elements.forEach(function (e) {
      var names = declared[e.concept] || []
      var values = (e && e.fields) || {}
      total += names.length
      names.forEach(function (n) {
        if (fieldHasValue(values[n])) filled++
      })
    })
    return { total: total, filled: filled }
  }

  // A concept name that opens the Navigator filtered by that concept.
  function conceptLink(doc, concept, label) {
    var a = el('a', 'nn-concept-link', label || concept)
    var token = formatFacetToken('concept', concept)
    a.setAttribute('href', '#navigator&q=' + encodeURIComponent(token))
    a.setAttribute('data-concept', concept)
    a.addEventListener('click', function (event) {
      if (event && event.preventDefault) event.preventDefault()
      revealInNavigator(doc, token)
    })
    return a
  }

  // A concept as the console's own concept badge: clicking its name opens the concept
  // window (the badge's details panel, the same one its ⋮ opens).
  function conceptBadge(doc, modelId, concept, schema) {
    var holder = el('span', 'nn-summary-concept-ref')
    holder.setAttribute('data-concept', concept)
    var meta = conceptMetaOf(schema && schema.concepts, concept)
    var isBlueprint = modelId && modelId.startsWith('specs/')
    var kind = isBlueprint ? 'concept' : 'section'
    var ref = isBlueprint
      ? {
          family: modelId.slice(6),
          concept: concept,
          label: concept,
          index: meta.index,
          color: meta.color,
        }
      : { model: modelId, concept: concept, label: concept, index: meta.index, color: meta.color }
    var badge = UI.Ku(kind, ref, { doc: doc })
    holder.appendChild(badge)
    var unit = holder.querySelector('.nn-ku')
    if (unit) {
      unit.style.cursor = 'pointer'
      unit.addEventListener('click', function () {
        openConceptWindow(holder)
      })
    }
    return holder
  }

  function openConceptWindow(holder) {
    var more = holder && holder.querySelector('[data-ku-more]')
    if (more && typeof more.click === 'function') more.click()
  }

  // Helper to determine the scoped console file path for an instance model
  function scopedConsoleHref(m) {
    var stem = ''
    if (m.filePath) {
      stem = m.filePath
        .replace(/\\/g, '/')
        .split('/')
        .pop()
        .replace(/\.[^/.]+$/, '')
        .replace(/_NN$/, '')
      if (m.family && stem.endsWith('_' + m.family)) {
        stem = stem.slice(0, -(m.family.length + 1))
      }
    }
    if (!stem && m.storage && m.storage.slug) {
      stem = m.storage.slug
    }
    if (!stem && m.id) {
      stem = m.id.split('/').pop()
    }
    return 'artifacts/' + stem + '_console/' + stem + '_console.html'
  }

  function rootElementOf(m, elements) {
    var mId = m.id
    var rootConcept = m.storage && m.storage.concept
    var rootSlug = m.storage && m.storage.slug
    for (var i = 0; i < elements.length; i++) {
      var el = elements[i]
      if (el && el.modelId === mId) {
        if (rootConcept && el.concept === rootConcept) return el
        if (rootSlug && el.slug === rootSlug) return el
      }
    }
    for (var j = 0; j < elements.length; j++) {
      if (elements[j] && elements[j].modelId === mId) return elements[j]
    }
    return null
  }

  function queuedAcceptDraftFor(doc, modelId) {
    var st = (doc && doc.__nnConsoleState) || activeState
    var drafts = st && st.store && typeof st.store.drafts === 'function' ? st.store.drafts() : []
    var want = String(modelId || '')
    for (var i = 0; i < drafts.length; i++) {
      var d = drafts[i]
      if (
        d &&
        d.kind === 'accept_warnings' &&
        String(d.target || d.knowledge_id || '') === want
      ) {
        return d
      }
    }
    return null
  }

  // The open lineage warnings of one model card or row: the export's summary entries that
  // name the model, however they spell its id.
  function lineageWarningsOf(meta, m) {
    var summary = meta && meta.lineageSummary && meta.lineageSummary.models
    var key = modelKey(m.id)
    var found = (Array.isArray(summary) ? summary : []).filter(function (item) {
      return item && item.total > 0 && modelKey(item.id) === key
    })
    if (found.length) return found
    var own = m.lineageWarnings
    return own && own.total > 0 ? [{ id: m.id, total: own.total, codes: own.codes }] : []
  }

  function acceptWarningsButton(doc, meta, m, item, cls) {
    var btn = el(
      'button',
      cls,
      queuedAcceptDraftFor(doc, item.id) ? 'Acceptance queued' : 'Accept warnings',
    )
    btn.setAttribute('type', 'button')
    btn.setAttribute('data-nn-action', 'accept-warnings')
    btn.setAttribute('data-model-id', item.id)
    btn.addEventListener('click', function () {
      openAcceptWarningsModal(doc, meta, {
        id: item.id,
        title: m.title || m.id,
        codes: item.codes || {},
      })
    })
    return btn
  }

  function openAcceptWarningsModal(doc, meta, item, onQueued) {
    if (!doc || !doc.body || !item) return
    var st = (doc && doc.__nnConsoleState) || activeState
    if (!st || !st.store || typeof st.store.addDraft !== 'function') return
    var prev = doc.getElementById('nn-accept-warnings-modal')
    if (prev && prev.parentNode) prev.parentNode.removeChild(prev)

    var dialog = el('dialog', 'nn-export-modal nn-accept-warnings-modal')
    dialog.id = 'nn-accept-warnings-modal'
    dialog.setAttribute('aria-modal', 'true')
    var content = el('div', 'nn-modal-content')
    var header = el('div', 'nn-modal-header')
    header.appendChild(el('h2', '', 'Accept lineage warnings — ' + (item.title || item.id)))
    var closeBtn = el('button', 'nn-modal-close', '×')
    closeBtn.setAttribute('type', 'button')
    closeBtn.setAttribute('aria-label', 'Close')
    header.appendChild(closeBtn)
    content.appendChild(header)

    var body = el('div', 'nn-modal-body')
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
      selected[c] = existing && Array.isArray(existing.codes) ? existing.codes.indexOf(c) !== -1 : true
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
      label.appendChild(
        doc.createTextNode(code + ' (' + String(item.codes[code] || 0) + ')'),
      )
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
    content.appendChild(body)

    var footer = el('div', 'nn-modal-footer flex justify-end gap-2')
    var cancelBtn = el('button', 'nn-btn btn btn-ghost btn-sm', 'Cancel')
    cancelBtn.setAttribute('type', 'button')
    var confirmBtn = el('button', 'nn-btn btn btn-primary btn-sm', 'Record acceptance')
    confirmBtn.setAttribute('type', 'button')
    confirmBtn.setAttribute('data-nn-action', 'confirm-accept-warnings')
    footer.appendChild(cancelBtn)
    footer.appendChild(confirmBtn)
    content.appendChild(footer)
    dialog.appendChild(content)
    doc.body.appendChild(dialog)

    function closeDialog() {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close()
      if (dialog.parentNode) dialog.parentNode.removeChild(dialog)
    }
    closeBtn.addEventListener('click', closeDialog)
    cancelBtn.addEventListener('click', closeDialog)
    confirmBtn.addEventListener('click', function () {
      var chosen = codeList.filter(function (c) {
        return !!selected[c]
      })
      var notes = String(reasonInput.value || '').trim()
      if (chosen.length === 0) {
        errorEl.textContent = 'Select at least one warning code.'
        errorEl.style.display = 'block'
        return
      }
      if (!notes) {
        errorEl.textContent = 'Enter a reason explaining the acceptance.'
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
      closeDialog()
      if (typeof st.onDraftsChanged === 'function') st.onDraftsChanged()
      var ctrl = st.controller || null
      if (ctrl && typeof ctrl.refresh === 'function') ctrl.refresh()
      renderSummaryView(doc, st.model, st.schema, meta)
      if (onQueued) onQueued()
    })

    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', 'open')
  }

  function renderInstanceRow(doc, m, elements, schema, meta) {
    var row = el('div', 'nn-summary-instance-row')
    row.setAttribute('data-model', m.id)
    var ownCount = elements.filter(function (e) {
      return e.modelId === m.id
    }).length
    var rootEl = rootElementOf(m, elements)
    var status =
      rootEl && (rootEl.status || (rootEl.fields && (rootEl.fields.status || rootEl.fields.state)))

    var idCol = el('div', 'nn-summary-instance-id-col')
    var code = el('code', 'nn-summary-instance-id', m.id)
    idCol.appendChild(code)
    if (m.title && m.title !== m.id && m.title !== (m.storage && m.storage.slug)) {
      idCol.appendChild(el('span', 'nn-summary-instance-title', m.title))
    }
    row.appendChild(idCol)

    var metaCol = el('div', 'nn-summary-instance-meta-col')
    metaCol.appendChild(
      el('span', 'nn-summary-instance-elements', plural(ownCount, 'element')),
    )
    if (status) {
      var statusBadge = el('span', 'nn-summary-instance-status', String(status))
      statusBadge.setAttribute('data-status', String(status).toLowerCase())
      metaCol.appendChild(statusBadge)
    }
    if (m.storage && m.storage.placement === 'PLACEMENT_MISMATCH') {
      var placementWarn = el('span', 'nn-summary-instance-warning-badge', 'PLACEMENT_MISMATCH')
      metaCol.appendChild(placementWarn)
    }
    var warnings = lineageWarningsOf(meta, m)
    warnings.forEach(function (item) {
      metaCol.appendChild(
        el(
          'span',
          'nn-summary-instance-warning-badge nn-lineage-badge',
          plural(item.total, 'lineage warning'),
        ),
      )
    })
    row.appendChild(metaCol)

    var actionsCol = el('div', 'nn-summary-instance-actions')
    warnings.forEach(function (item) {
      actionsCol.appendChild(
        acceptWarningsButton(
          doc,
          meta,
          m,
          item,
          'nn-summary-instance-open nn-accept-warnings-btn',
        ),
      )
    })
    var openBtn = el('button', 'nn-summary-instance-open', 'Navigator')
    openBtn.setAttribute('type', 'button')
    openBtn.setAttribute('title', 'Open in Navigator')
    openBtn.addEventListener('click', function () {
      revealInNavigator(doc, formatFacetToken('model', m.id))
    })
    actionsCol.appendChild(openBtn)

    var consoleLink = el('a', 'nn-summary-instance-link', 'Console')
    consoleLink.setAttribute('href', scopedConsoleHref(m))
    consoleLink.setAttribute('title', 'Open scoped console')
    actionsCol.appendChild(consoleLink)
    row.appendChild(actionsCol)

    return row
  }

  // Each model card: title, bluepriNNt, size, completeness and a stacked bar of its
  // elements by concept (CSS segments; the card still reads without them).
  function renderSummaryModelCard(doc, m, elements, schema, meta, fullModel) {
    var own = elements.filter(function (e) {
      return e.modelId === m.id
    })
    var byConcept = {}
    own.forEach(function (e) {
      byConcept[e.concept] = (byConcept[e.concept] || 0) + 1
    })
    var concepts = Object.keys(byConcept)
    var fill = fieldFill(own, schema)
    var card = el('article', 'nn-summary-model')
    card.setAttribute('data-model', m.id)
    var head = el('header', 'nn-summary-model-head')
    head.appendChild(el('h3', 'nn-summary-model-title', m.title || m.id))
    head.appendChild(el('span', 'nn-summary-model-blueprint', m.blueprint || ''))
    card.appendChild(head)
    var body = el('div', 'nn-summary-model-body')

    var holdsDistributed = (m.conceptNames || []).some(function (cName) {
      var cDef = ((schema && schema.concepts) || []).find(function (c) {
        return c && c.name === cName
      })
      return (
        cDef &&
        cDef.storage &&
        (cDef.storage === 'distributed' || cDef.storage.mode === 'distributed')
      )
    })
    var isMixed = (m.storage && m.storage.problem === 'mixed') || holdsDistributed
    if (isMixed) {
      var warnBox = el('div', 'nn-summary-model-warning')
      warnBox.appendChild(el('span', 'nn-warning-icon', '⚠'))
      warnBox.appendChild(el('span', 'nn-summary-warning-text', 'Holds distributed elements (mixed storage)'))
      body.appendChild(warnBox)
    }
    lineageWarningsOf(meta, m).forEach(function (item) {
      var lineageWarnBox = el('div', 'nn-summary-model-warning nn-summary-lineage-warning')
      lineageWarnBox.appendChild(el('span', 'nn-warning-icon', '⚠'))
      lineageWarnBox.appendChild(
        el('span', 'nn-summary-warning-text', plural(item.total, 'lineage warning')),
      )
      lineageWarnBox.appendChild(
        acceptWarningsButton(
          doc,
          meta,
          m,
          item,
          'nn-summary-instance-open nn-accept-warnings-btn nn-summary-warning-action',
        ),
      )
      body.appendChild(lineageWarnBox)
    })

    body.appendChild(
      el(
        'p',
        'nn-summary-model-stats',
        plural(own.length, 'element') +
          ' · ' +
          plural(concepts.length, 'concept') +
          ' · ' +
          pct(fill.filled, fill.total) +
          '% fields filled',
      ),
    )
    var chartHost = el('div', 'nn-summary-model-chart')
    body.appendChild(chartHost)
    // Every concept the model's bluepriNNt declares, the empty ones too, then any
    // concept that only appears in the data.
    var listed = (Array.isArray(m.declaredConcepts) ? m.declaredConcepts.slice() : []).filter(
      function (c, i, all) {
        return all.indexOf(c) === i
      },
    )
    concepts.forEach(function (c) {
      if (listed.indexOf(c) < 0) listed.push(c)
    })
    var legend = el('ul', 'nn-summary-model-legend')
    listed.forEach(function (c) {
      var li = el('li')
      li.setAttribute('data-concept', c)
      var dot = el('span', 'nn-summary-dot')
      dot.style.background = conceptMetaOf(schema && schema.concepts, c).hexColor
      li.appendChild(dot)
      li.appendChild(conceptBadge(doc, m.id, c, schema))
      li.appendChild(el('span', 'nn-summary-count', String(byConcept[c] || 0)))
      legend.appendChild(li)
    })
    body.appendChild(legend)
    var open = el('button', 'nn-summary-model-open', 'Open in Navigator')
    open.setAttribute('type', 'button')
    open.addEventListener('click', function () {
      revealInNavigator(doc, formatFacetToken('model', m.id))
    })
    body.appendChild(open)
    if (concepts.length && own.length) {
      chartHost.innerHTML = ''
      var barWrap = el('div', 'nn-summary-bar-track')
      barWrap.style.display = 'flex'
      barWrap.style.height = '18px'
      barWrap.style.borderRadius = '4px'
      barWrap.style.overflow = 'hidden'
      barWrap.style.margin = '4px 0'
      concepts.forEach(function (c) {
        var count = byConcept[c] || 0
        if (!count) return
        var pct = (count / own.length) * 100
        var seg = el('span', 'nn-summary-bar-seg')
        seg.style.width = pct + '%'
        seg.style.height = '100%'
        seg.style.background = conceptMetaOf(schema && schema.concepts, c).hexColor
        seg.style.cursor = 'pointer'
        seg.setAttribute('title', c + ': ' + count)
        seg.setAttribute('data-concept', c)
        seg.addEventListener('click', function () {
          var row = legend.querySelector('li[data-concept="' + String(c).replace(/"/g, '') + '"]')
          openConceptWindow(row)
        })
        barWrap.appendChild(seg)
      })
      chartHost.appendChild(barWrap)
    }
    var sheetMount =
      typeof modelSheetMount === 'function'
        ? modelSheetMount(doc, m, {
            payload: {
              schema: schema,
              model: fullModel || { elements: elements, matrices: [], meta: meta },
              meta: meta,
            },
          })
        : null
    if (sheetMount) {
      var sheetHost = el('div', 'nn-card-sheet nn-summary-model-sheet')
      card.appendChild(sheetHost)
      sheetMount(sheetHost, body)
    } else {
      card.appendChild(body)
    }
    return card
  }

  function renderSummaryView(doc, model, schema, meta) {
    // Only into the panel of the built-in tab: a panel with this id that some other
    // shell or view owns is left alone.
    if (!summaryModels(meta).length) return
    var host = doc.getElementById('nn-tab-domain')
    if (!host) return
    host.innerHTML = ''
    var models = summaryModels(meta)
    // Elements counts domain content. A derived document — the changes ledger, a procedure
    // catalog — is scaffolding the exporter fabricates, so counting its elements makes the
    // number follow the change history instead of the model (#948).
    var derivedModelIds = {}
    models.forEach(function (m) {
      if (m && m.ownership === 'derived') derivedModelIds[String(m.id)] = true
    })
    var allElements = model && Array.isArray(model.elements) ? model.elements : []
    var elements = allElements.filter(function (e) {
      return e && e.modelId !== 'changes' && !derivedModelIds[String(e.modelId)]
    })
    var derivedElements = allElements.length - elements.length
    var conceptNames = metamodelConceptNames(schema, elements)
    var changes = model && Array.isArray(model.changes) ? model.changes : []
    var pending = changes.filter(function (c) {
      return c && c.status === 'proposed'
    }).length
    var fill = fieldFill(elements, schema)
    var domain = (meta && meta.domain) || {}

    // One classification for every view. A derived catalog (procedures, sources, the changes
    // ledger) is scaffolding, so it is a record and never a "model" a person authored; an
    // instance collection is content; a run is a record too, even though it is distributed.
    // Before this the overview counted 29 models where 10 are content, and 11 instances
    // where 5 are. The same split the Navigator uses, so the numbers finally agree.
    var split = classifyModels(models)
    var records = split.records
    // An instance is a document stored as one instance of a distributed concept. The other
    // records (procedure and artifact catalogs) are derived documents, not instances.
    var isInstance = function (m) {
      return !!(m.storage && m.storage.kind === 'instance')
    }
    var instanceModels = records.concat(split.collections).filter(isInstance)
    var derivedDocuments = records.filter(function (m) {
      return !isInstance(m)
    })
    var compactModels = split.content

    // Distributed concepts declared in schema or present on instance models
    var schemaConcepts = schema && Array.isArray(schema.concepts) ? schema.concepts : []
    var declaredDistributed = schemaConcepts.filter(function (c) {
      return c && c.storage && (c.storage === 'distributed' || c.storage.mode === 'distributed')
    })
    var distConceptByName = {}
    declaredDistributed.forEach(function (c) {
      distConceptByName[c.name] = c
    })
    instanceModels.forEach(function (m) {
      var cName = m.storage && m.storage.concept
      if (cName && !distConceptByName[cName]) {
        distConceptByName[cName] = { name: cName, storage: { mode: 'distributed' } }
      }
    })
    var allDistConceptNames = Object.keys(distConceptByName)

    // A group title is a concept, so it is the concept badge. It sits inside a <summary>, so a
    // click on it opens the concept and must not also fold the group.
    function groupConceptBadge(cName) {
      var holder = el('span', 'nn-summary-group-title')
      holder.appendChild(conceptBadge(doc, conceptHome(cName), cName, schema))
      holder.addEventListener('click', function (ev) {
        ev.preventDefault()
      })
      return holder
    }

    // The model a concept belongs to, for its badge address: compact models first,
    // then the bluepriNNt that declares it. A concept has no owning instance.
    function conceptHome(c) {
      for (var i = 0; i < compactModels.length; i++) {
        var mm = compactModels[i]
        if ((mm.conceptNames || []).indexOf(c) >= 0) return mm.id
      }
      for (var j = 0; j < compactModels.length; j++) {
        var mm2 = compactModels[j]
        if ((mm2.declaredConcepts || []).indexOf(c) >= 0) return mm2.id
      }
      var cObj = schemaConcepts.find(function (x) {
        return (
          x &&
          (x.name === c || String(x.name || '').toLowerCase() === String(c || '').toLowerCase())
        )
      })
      if (cObj && cObj.declaredBy && (cObj.declaredBy.family || cObj.declaredBy.name)) {
        return 'specs/' + (cObj.declaredBy.family || cObj.declaredBy.name)
      }
      return (meta && (meta.modelId || meta.model)) || ''
    }

    var root = el('div', 'nn-summary')
    if (domain.title) root.appendChild(el('h2', 'nn-summary-title', domain.title))

    var kpis = el('div', 'nn-files-kpis nn-summary-kpis')
    kpis.appendChild(
      kpiCard(
        'Models',
        String(compactModels.length),
        'structural documents' +
          (derivedDocuments.length
            ? ' · ' + plural(derivedDocuments.length, 'derived document')
            : ''),
      ),
    )

    var instanceCounts = {}
    instanceModels.forEach(function (m) {
      var c = m.storage.concept || m.blueprint || m.id
      instanceCounts[c] = (instanceCounts[c] || 0) + 1
    })
    var instanceSubParts = []
    allDistConceptNames.forEach(function (cName) {
      if (instanceCounts[cName]) {
        instanceSubParts.push(cName + ' ' + instanceCounts[cName])
      }
    })
    Object.keys(instanceCounts).forEach(function (c) {
      if (allDistConceptNames.indexOf(c) === -1) {
        instanceSubParts.push(c + ' ' + instanceCounts[c])
      }
    })
    var instanceSub = instanceSubParts.length ? instanceSubParts.join(' · ') : '0 instances'
    kpis.appendChild(kpiCard('Instances', String(instanceModels.length), instanceSub))

    kpis.appendChild(kpiCard('Concepts', String(conceptNames.length), 'types of card'))
    kpis.appendChild(
      kpiCard(
        'Elements',
        String(elements.length),
        derivedElements > 0 ? derivedElements + ' in derived documents' : 'cards of content models',
      ),
    )
    var inventory = model && model.files && model.files.inventory
    kpis.appendChild(
      kpiCard(
        'Sources',
        String(Number(domain.sourceCount) || 0),
        'distinct sources the models cite' +
          (Array.isArray(inventory) && inventory.length
            ? ' · ' + plural(inventory.length, 'file') + ' indexed'
            : ''),
      ),
    )
    kpis.appendChild(kpiCard('Pending changes', String(pending), 'proposed, not yet applied'))
    kpis.appendChild(
      kpiCard(
        'Fields filled',
        pct(fill.filled, fill.total) + '%',
        fill.filled + ' of ' + fill.total,
      ),
    )
    root.appendChild(kpis)

    // What to look at: the gaps a newcomer should know about, each a link.
    var hints = []
    var counts = conceptElementCounts(elements)
    var usage = conceptElementCounts(allElements)
    var empty = conceptNames.filter(function (c) {
      return !usage[c]
    })
    if (empty.length === 1) hints.push({ concepts: empty, text: ' has no elements yet.' })
    else if (empty.length > 1) hints.push({ concepts: empty, text: ' have no elements yet.' })
    conceptNames.forEach(function (c) {
      if (!counts[c]) return
      var f = fieldFill(
        elements.filter(function (e) {
          return e.concept === c
        }),
        schema,
      )
      var p = pct(f.filled, f.total)
      if (f.total > 0 && p < 50)
        hints.push({ concepts: [c], text: ': only ' + p + '% of its fields are filled.' })
    })
    if (pending)
      hints.push({ text: plural(pending, 'change is', 'changes are') + ' waiting for review.' })
    if (hints.length) {
      var attention = el('section', 'nn-summary-attention')
      attention.appendChild(el('h3', null, 'What to look at'))
      var list = el('ul')
      hints.forEach(function (h) {
        var li = el('li')
        ;(h.concepts || []).forEach(function (c, i) {
          if (i) li.appendChild(doc.createTextNode(i === h.concepts.length - 1 ? ' and ' : ', '))
          li.appendChild(conceptBadge(doc, conceptHome(c), c, schema))
        })
        li.appendChild(doc.createTextNode(h.text))
        list.appendChild(li)
      })
      attention.appendChild(list)
      root.appendChild(attention)
    }

    // Two sections when distributed concepts or instance models exist, single section when none or scoped
    var isScoped =
      meta &&
      meta.consoleScope &&
      Array.isArray(meta.consoleScope.models) &&
      meta.consoleScope.models.length > 0
    var hasDistributedSection =
      (allDistConceptNames.length > 0 || instanceModels.length > 0) && !isScoped

    if (!hasDistributedSection) {
      // Single group shows no sections
      if (compactModels.length > 0) {
        root.appendChild(el('h3', 'nn-summary-section', 'Models'))
        var grid = el('div', 'nn-summary-models')
        root.appendChild(grid)
        compactModels.forEach(function (m) {
          grid.appendChild(renderSummaryModelCard(doc, m, elements, schema, meta, model))
        })
      } else if (records.length > 0) {
        var instContainer = el('div', 'nn-summary-instances')
        root.appendChild(instContainer)
        records.forEach(function (m) {
          instContainer.appendChild(renderInstanceRow(doc, m, elements, schema, meta))
        })
      }
    } else {
      // Section 1: MODELS
      if (compactModels.length > 0) {
        var modelsHead = el('div', 'nn-summary-section-head')
        modelsHead.appendChild(el('h3', 'nn-summary-section', 'Models'))
        modelsHead.appendChild(
          el(
            'span',
            'nn-summary-section-meta',
            plural(compactModels.length, 'structural document'),
          ),
        )
        root.appendChild(modelsHead)
        var compactGrid = el('div', 'nn-summary-models')
        root.appendChild(compactGrid)
        compactModels.forEach(function (m) {
          compactGrid.appendChild(renderSummaryModelCard(doc, m, elements, schema, meta, model))
        })
      }

      // Section 2: INSTANCE MODELS
      var instHead = el('div', 'nn-summary-section-head')
      instHead.appendChild(el('h3', 'nn-summary-section', 'Instance Models'))
      instHead.appendChild(
        el(
          'span',
          'nn-summary-section-meta',
          plural(instanceModels.length, 'document') +
            ' · ' +
            plural(allDistConceptNames.length, 'distributed concept'),
        ),
      )
      root.appendChild(instHead)

      var instHost = el('div', 'nn-summary-instances')
      root.appendChild(instHost)

      // Unplaced detection
      var parentInstanceIds = new Set(
        instanceModels.map(function (m) {
          return m.id
        }),
      )
      instanceModels.forEach(function (m) {
        if (m.storage && m.storage.slug) parentInstanceIds.add(m.storage.slug)
      })

      function checkUnplaced(m) {
        if (!m.storage || m.storage.kind !== 'instance') return false
        if (m.storage.placement === 'PLACEMENT_MISMATCH') return true
        var cDef = distConceptByName[m.storage.concept]
        if (cDef && cDef.storage && cDef.storage.container) {
          if (!m.storage.container || !parentInstanceIds.has(m.storage.container)) return true
        }
        return false
      }

      var unplaced = instanceModels.filter(checkUnplaced)
      var placed = instanceModels.filter(function (m) {
        return !checkUnplaced(m)
      })

      // Hierarchy: Root concepts (no container)
      var rootConcepts = allDistConceptNames.filter(function (cName) {
        var cDef = distConceptByName[cName]
        return !(cDef && cDef.storage && cDef.storage.container)
      })

      rootConcepts.forEach(function (rcName) {
        var rcDef = distConceptByName[rcName]
        var rcInstances = placed.filter(function (m) {
          return m.storage && m.storage.concept === rcName
        })
        var bpName =
          (rcDef && rcDef.declaredBy && (rcDef.declaredBy.name || rcDef.declaredBy.family)) ||
          (rcInstances[0] && rcInstances[0].blueprint) ||
          ''

        var group = el('details', 'nn-summary-instance-group')
        if (rcInstances.length > 0) group.setAttribute('open', '')

        var summary = el('summary', 'nn-summary-instance-group-head')
        summary.appendChild(groupConceptBadge(rcName))
        summary.appendChild(
          el('span', 'nn-summary-group-count', plural(rcInstances.length, 'instance')),
        )
        if (bpName) summary.appendChild(el('span', 'nn-summary-group-blueprint', bpName))
        group.appendChild(summary)

        rcInstances.forEach(function (inst) {
          var box = el('div', 'nn-summary-instance-box')
          box.appendChild(renderInstanceRow(doc, inst, elements, schema, meta))

          // Check for child concepts nested under this concept
          allDistConceptNames.forEach(function (childCName) {
            var childDef = distConceptByName[childCName]
            if (childDef && childDef.storage && childDef.storage.container === rcName) {
              var childInstances = placed.filter(function (cm) {
                return (
                  cm.storage &&
                  cm.storage.concept === childCName &&
                  (cm.storage.container === inst.id ||
                    cm.storage.container === (inst.storage && inst.storage.slug))
                )
              })
              if (childInstances.length > 0) {
                var childGroup = el(
                  'details',
                  'nn-summary-instance-group nn-summary-instance-group--nested',
                )
                childGroup.setAttribute('open', '')
                var childSummary = el('summary', 'nn-summary-instance-group-head')
                childSummary.appendChild(groupConceptBadge(childCName))
                childSummary.appendChild(
                  el('span', 'nn-summary-group-container', 'container: ' + rcName),
                )
                childSummary.appendChild(
                  el(
                    'span',
                    'nn-summary-group-count',
                    plural(childInstances.length, 'instance'),
                  ),
                )
                childGroup.appendChild(childSummary)
                childInstances.forEach(function (cInst) {
                  childGroup.appendChild(renderInstanceRow(doc, cInst, elements, schema, meta))
                })
                box.appendChild(childGroup)
              }
            }
          })
          group.appendChild(box)
        })

        instHost.appendChild(group)
      })

      // Unplaced instances group with a warning
      if (unplaced.length > 0) {
        var warnGroup = el(
          'details',
          'nn-summary-instance-group nn-summary-instance-group--warning',
        )
        warnGroup.setAttribute('open', '')
        var warnSummary = el('summary', 'nn-summary-instance-group-head')
        warnSummary.appendChild(el('span', 'nn-summary-group-warning-icon', '⚠'))
        warnSummary.appendChild(el('span', 'nn-summary-group-title', 'Unplaced instances'))
        warnSummary.appendChild(
          el('span', 'nn-summary-group-count', plural(unplaced.length, 'instance')),
        )
        warnGroup.appendChild(warnSummary)
        unplaced.forEach(function (uInst) {
          warnGroup.appendChild(renderInstanceRow(doc, uInst, elements, schema, meta))
        })
        instHost.appendChild(warnGroup)
      }
    }

    // Blueprint procedures: the first page a person sees after installing a blueprint must
    // name the procedures that tell them how to start. The exporter aggregates the model's
    // parent_spec catalog here (schema.procedures), so they exist even before any run or
    // procedure graph does.
    var bpProcedures = (Array.isArray(schema && schema.procedures) ? schema.procedures : []).filter(
      function (p) {
        return p && p.status !== 'shadowed'
      },
    )
    if (bpProcedures.length) {
      var bpSection = el('section', 'nn-summary-procedures')
      bpSection.setAttribute('data-nn-summary-procedures', '')
      bpSection.appendChild(el('h3', 'nn-summary-section', 'Blueprint procedures'))
      var bpList = el('ul', 'nn-summary-procedure-list')
      bpProcedures
        .slice()
        .sort(function (a, b) {
          var aGuide = a.guide || a.id === 'usage'
          var bGuide = b.guide || b.id === 'usage'
          if (aGuide === bGuide) return 0
          return aGuide ? -1 : 1
        })
        .forEach(function (p) {
          var li = el('li', 'nn-summary-procedure')
          li.setAttribute('data-procedure-id', p.id || '')
          li.appendChild(el('span', 'nn-summary-procedure-name', p.name || p.id || p.path || ''))
          if (p.path) li.appendChild(el('code', 'nn-summary-procedure-path', p.path))
          var by = String(p.source || '')
          if (by.indexOf('bluepriNNt:') === 0) by = by.slice('bluepriNNt:'.length)
          if (by) li.appendChild(el('span', 'nn-summary-procedure-source', by))
          bpList.appendChild(li)
        })
      bpSection.appendChild(bpList)
      root.appendChild(bpSection)
    }

    host.appendChild(root)
  }

