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

  /** A link to another place of this console. */
  function hashLink(hash, text, cls) {
    var a = el('a', cls || 'nn-summary-link', text)
    a.setAttribute('href', hash)
    return a
  }

  /** The sentence that says something is wrong, as the way to the Alerts that hold it. */
  function alertLink(text, extra) {
    return hashLink('#alerts', text, 'nn-summary-warning-link' + (extra ? ' ' + extra : ''))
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
    idCol.appendChild(
      UI.Ku('document', { model: m.id, label: m.title || m.id }, { doc: doc }),
    )
    row.appendChild(idCol)

    var metaCol = el('div', 'nn-summary-instance-meta-col')
    metaCol.appendChild(el('span', 'nn-summary-instance-elements', plural(ownCount, 'element')))
    if (status) metaCol.appendChild(UI.StatusBadge({ status: String(status) }, { doc: doc }))
    if (m.storage && m.storage.placement === 'PLACEMENT_MISMATCH') {
      metaCol.appendChild(alertLink('PLACEMENT_MISMATCH'))
    }
    lineageWarningsOf(meta, m).forEach(function (item) {
      metaCol.appendChild(alertLink(plural(item.total, 'lineage warning'), 'nn-lineage-badge'))
    })
    row.appendChild(metaCol)

    var actionsCol = el('div', 'nn-summary-instance-actions')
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
      warnBox.appendChild(alertLink('Holds distributed elements (mixed storage)'))
      body.appendChild(warnBox)
    }
    lineageWarningsOf(meta, m).forEach(function (item) {
      var lineageWarnBox = el('div', 'nn-summary-model-warning nn-summary-lineage-warning')
      lineageWarnBox.appendChild(alertLink(plural(item.total, 'lineage warning')))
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
    // One segment per concept that has elements, the bluepriNNt's order first.
    var listed = (Array.isArray(m.declaredConcepts) ? m.declaredConcepts : [])
      .concat(concepts)
      .filter(function (c, i, all) {
        return all.indexOf(c) === i
      })
    if (own.length) {
      body.appendChild(
        UI.StackedBar(
          {
            ariaLabel: 'Elements by concept',
            segments: listed.map(function (c) {
              return {
                label: c,
                value: byConcept[c] || 0,
                color: conceptMetaOf(schema && schema.concepts, c).hexColor,
                legend: conceptBadge(doc, m.id, c, schema),
              }
            }),
            onPick: function (segment, row) {
              openConceptWindow(row)
            },
          },
          { doc: doc },
        ),
      )
    }
    var open = el('button', 'nn-summary-model-open', 'Open in Navigator')
    open.setAttribute('type', 'button')
    open.addEventListener('click', function () {
      revealInNavigator(doc, formatFacetToken('model', m.id))
    })
    body.appendChild(open)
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

  /** How many procedure steps and run handoffs wait on a person: what Procedures > Pending lists. */
  function pendingStepCount(doc, model) {
    var stepper =
      (doc.defaultView && doc.defaultView.nnProcedureStepper) ||
      (typeof nnProcedureStepper !== 'undefined' ? nnProcedureStepper : null)
    if (!stepper || typeof stepper.inboxOf !== 'function') return 0
    var st = doc.__nnConsoleState || activeState
    var drafts = st && st.store && typeof st.store.drafts === 'function' ? st.store.drafts() : []
    return stepper.inboxOf(model && model.procedureGraphs, drafts).length
  }

  /** Procedures listed by the Procedures view: graphs plus the blueprint ones without a graph. */
  function procedureCount(model, schema) {
    var graphs = model && Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []
    var drawn = {}
    graphs.forEach(function (g) {
      if (g && g.file) drawn[g.file] = true
    })
    var listed = (Array.isArray(schema && schema.procedures) ? schema.procedures : []).filter(
      function (p) {
        if (!p || p.status === 'shadowed') return false
        // A shipped procedure's graph is filed under its bluepriNNt scope.
        var scope = String((p.def && p.def.scope) || p.source || '')
        var path = String((p.def && p.def.doc) || p.path || '')
        var key = scope.indexOf('bluepriNNt:') === 0 && path ? scope + '/' + path : path
        return !drawn[key] && !drawn[p.path]
      },
    )
    return graphs.length + listed.length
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

    function scrollTo(id) {
      return function () {
        var target = doc.getElementById(id)
        if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView()
      }
    }

    var instanceCounts = {}
    instanceModels.forEach(function (m) {
      var c = m.storage.concept || m.blueprint || m.id
      instanceCounts[c] = (instanceCounts[c] || 0) + 1
    })
    var instanceSubParts = []
    allDistConceptNames
      .concat(Object.keys(instanceCounts))
      .filter(function (c, i, all) {
        return all.indexOf(c) === i && instanceCounts[c]
      })
      .forEach(function (c) {
        instanceSubParts.push(c + ' ' + instanceCounts[c])
      })
    var inventory = model && model.files && model.files.inventory
    var hasFiles = Array.isArray(inventory) && inventory.length > 0
    root.appendChild(
      UI.KpiGrid(
        {
          items: [
            {
              label: 'Models',
              value: compactModels.length,
              hint: derivedDocuments.length
                ? plural(derivedDocuments.length, 'derived document') + ' aside'
                : 'structural documents',
              onClick: compactModels.length ? scrollTo('nn-summary-models') : null,
            },
            {
              label: 'Instances',
              value: instanceModels.length,
              hint: instanceSubParts.join(' · ') || 'none yet',
              onClick: instanceModels.length ? scrollTo('nn-summary-instance-models') : null,
            },
            {
              label: 'Elements',
              value: elements.length,
              hint:
                derivedElements > 0
                  ? derivedElements + ' in derived documents'
                  : plural(conceptNames.length, 'concept'),
              href: '#navigator&q=scope%3Acontent',
            },
            {
              label: 'Sources',
              value: Number(domain.sourceCount) || 0,
              hint: hasFiles ? plural(inventory.length, 'file') + ' indexed' : 'cited by the models',
              href: hasFiles ? '#files' : null,
            },
          ],
        },
        { doc: doc },
      ),
    )

    // What to look at: what waits on a person first, then what is wrong, then the gaps.
    var hints = []
    var waiting = pendingStepCount(doc, model)
    if (waiting)
      hints.push({
        href: '#procedure&tab=pending',
        text: plural(waiting, 'procedure step is', 'procedure steps are') + ' waiting on you.',
      })
    var alerts = domainAlertActiveCount(doc, meta, model)
    if (alerts)
      hints.push({ href: '#alerts', text: plural(alerts, 'alert is', 'alerts are') + ' open.' })
    if (pending)
      hints.push({
        href: (meta.models || []).some(function (m) {
          return m && m.id === 'changes'
        })
          ? '#navigator&q=model%3Achanges'
          : '',
        text: plural(pending, 'change is', 'changes are') + ' waiting for review.',
      })
    if (upgradableBlueprints(meta).length)
      hints.push({
        href: '#versions',
        text:
          plural(upgradableBlueprints(meta).length, 'bluepriNNt has', 'bluepriNNts have') +
          ' an update available.',
      })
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
    var attention = el('section', 'nn-summary-attention')
    attention.appendChild(el('h3', null, 'What to look at'))
    if (!hints.length) attention.appendChild(el('p', 'nn-summary-clear', 'Nothing needs you now.'))
    else {
      var list = el('ul')
      hints.forEach(function (h) {
        var li = el('li')
        ;(h.concepts || []).forEach(function (c, i) {
          if (i) li.appendChild(doc.createTextNode(i === h.concepts.length - 1 ? ' and ' : ', '))
          li.appendChild(conceptBadge(doc, conceptHome(c), c, schema))
        })
        li.appendChild(h.href ? hashLink(h.href, h.text) : doc.createTextNode(h.text))
        list.appendChild(li)
      })
      attention.appendChild(list)
    }
    root.appendChild(attention)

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
        grid.id = 'nn-summary-models'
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
        compactGrid.id = 'nn-summary-models'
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
      instHost.id = 'nn-summary-instance-models'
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

    // One way to the procedures: the first thing to run after installing a blueprint.
    var procedures = procedureCount(model, schema)
    if (procedures && doc.querySelector('.nn-tab[data-tab="procedure"]')) {
      var line = el('p', 'nn-summary-procedures')
      line.appendChild(hashLink('#procedure', plural(procedures, 'procedure') + ' available'))
      root.appendChild(line)
    }

    host.appendChild(root)
  }

