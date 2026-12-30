  var SLOT_HEX_PALETTE = [
    '#3b82f6', // 1: blue
    '#8b5cf6', // 2: violet
    '#14b8a6', // 3: teal
    '#f59e0b', // 4: amber
    '#ec4899', // 5: pink
    '#22c55e', // 6: green
    '#f97316', // 7: orange
    '#6366f1', // 8: indigo
    '#ef4444', // 9: red
    '#eab308', // 10: yellow
    '#a855f7', // 11: purple
    '#6b7280', // 12: grey
  ]

  function conceptMetaOf(concepts, name) {
    var list = Array.isArray(concepts) ? concepts : []
    var idx = -1
    var found = null
    var target = String(name || '').toLowerCase()
    for (var i = 0; i < list.length; i++) {
      var c = list[i]
      var cName = typeof c === 'string' ? c : c && c.name
      if (cName === name || (target && String(cName || '').toLowerCase() === target)) {
        idx = i
        found = typeof c === 'object' ? c : null
        break
      }
    }
    if (idx === -1) {
      var h = 0
      for (var j = 0; j < target.length; j++) h = (h * 31 + target.charCodeAt(j)) >>> 0
      idx = target ? h % 12 : 0
    }
    var rawColor = found && found.color ? String(found.color).trim() : undefined
    var safeRaw =
      rawColor && /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{2,20})$/.test(rawColor) ? rawColor : undefined
    var slot =
      UI && typeof UI.conceptSlot === 'function'
        ? UI.conceptSlot({ index: idx, color: safeRaw })
        : (idx % 12) + 1
    var hexColor =
      safeRaw && safeRaw.charAt(0) === '#'
        ? safeRaw
        : SLOT_HEX_PALETTE[(slot - 1) % SLOT_HEX_PALETTE.length]
    return {
      index: idx,
      slot: slot,
      color: safeRaw || hexColor,
      hexColor: hexColor,
      icon: found && found.icon,
    }
  }

  // Map of element id -> incoming relations (every other element that points at
  // it). RelList links to the target, so an incoming entry targets the *source*
  // element of the relation.
  function incomingRelationsMap(elements) {
    var map = {}
    ;(Array.isArray(elements) ? elements : []).forEach(function (other) {
      if (!other) return
      var edges = (Array.isArray(other.relations) ? other.relations : []).slice()
      Object.keys(other.fields || {}).forEach(function (field) {
        var value = other.fields[field]
        ;(Array.isArray(value) ? value : [value]).forEach(function (token) {
          if (typeof token !== 'string' || token.trim().charAt(0) !== '@') return
          var target = token.trim().slice(1)
          if (target.indexOf('@') < 0 && other.modelId) target = String(other.modelId) + '@' + target
          if (!edges.some(function (edge) { return edge && edge.field === field && edge.target === target })) edges.push({ field: field, target: target })
        })
      })
      edges.forEach(function (r) {
        if (!r || !r.target) return
        if (!map[r.target]) map[r.target] = []
        map[r.target].push({
          field: r.field,
          target: other.id,
          targetLabel: other.name || other.id,
        })
      })
    })
    return map
  }

  // Projects live drafts over the element list: a correction draft patches its
  // field value and a new draft becomes a projected element. Shared by the card
  // and table explorer views so both show the same pending state.
  /**
   * Whether an unsent `kind: 'new'` draft is a card of an element list. A Step Request is a
   * row of a run, answered in Procedures: it is never an element, so no list shows it.
   * `scopeConcepts` (an array, or null for an unscoped list) keeps the list to the drafts of
   * its own concepts; without it every new element draft is listed.
   */
  function isListedNewDraft(draft, scopeConcepts) {
    if (!draft || draft.concept === 'Step Request') return false
    if (!Array.isArray(scopeConcepts)) return true
    return scopeConcepts.indexOf(String(draft.concept || '')) !== -1
  }

  function projectElements(elements, drafts, scopeConcepts) {
    var draftsByElementId = {}
    var newDrafts = []
    ;(Array.isArray(drafts) ? drafts : []).forEach(function (d) {
      if (!d) return
      if (d.kind === 'new') {
        if (isListedNewDraft(d, scopeConcepts)) newDrafts.push(d)
      } else if (d.element_id) {
        draftsByElementId[String(d.element_id)] = d
      }
    })

    var projectedElements = (Array.isArray(elements) ? elements : []).map(function (el) {
      if (!isObject(el)) return el
      var clone = Object.assign({}, el)
      if (clone.fields && isObject(clone.fields)) {
        clone.fields = Object.assign({}, clone.fields)
      } else {
        clone.fields = {}
      }
      var draft = draftsByElementId[clone.id]
      if (draft) {
        clone._draft = draft
        if (draft.kind === 'correction' && draft.field && draft.proposed !== undefined) {
          clone.fields[draft.field] = draft.proposed
        }
      }
      return clone
    })

    newDrafts.forEach(function (nd) {
      projectedElements.push({
        id: nd.element_id || 'new-' + nd.id,
        name: nd.element || 'New element',
        concept: nd.concept || 'New',
        description: nd.comment || 'New element, not applied yet',
        fields: nd.fields && isObject(nd.fields) ? nd.fields : {},
        _draft: nd,
      })
    })

    return projectedElements
  }

  // A knowledge field names a model: strip `[[ ]]`, an alias or anchor, a leading
  // `kNNowledge/` path and the `_NN.md` / `.md` suffix, case-insensitively.
  function knowledgeStem(value) {
    var s = String(value == null ? '' : value).trim()
    s = s.replace(/^\[\[\s*/, '').replace(/\s*\]\]$/, '')
    s = s.split('|')[0].split('#')[0].replace(/\\/g, '/')
    s = s.replace(/^(?:.*\/)?kNNowledge\//i, '')
    return s
      .replace(/_NN\.md$/i, '')
      .replace(/\.md$/i, '')
      .trim()
      .toLowerCase()
  }

  // The `meta.models[]` entry a knowledge value names (file stem, id or title), or
  // null. Full-path matches win over bare-name matches; a bare name shared by two
  // models is ambiguous and resolves to nothing rather than to the first match,
  // because guessing points the marker at a model the author never named.
  function resolveKnowledgeModel(meta, value) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    var want = knowledgeStem(value)
    if (!want) return null
    var wantTail = want.split('/').pop()
    function keysOf(m) {
      return [m.id, m.title, m.filePath].map(knowledgeStem).filter(Boolean)
    }
    var exactHits = []
    for (var i = 0; i < models.length; i++) {
      if (
        models[i] &&
        keysOf(models[i]).indexOf(want) !== -1 &&
        exactHits.indexOf(models[i]) === -1
      ) {
        exactHits.push(models[i])
      }
    }
    if (exactHits.length > 1) return null
    if (exactHits.length === 1) return exactHits[0]
    var tailHits = []
    for (var j = 0; j < models.length; j++) {
      if (!models[j]) continue
      var tails = keysOf(models[j]).map(function (k) {
        return k.split('/').pop()
      })
      if (tails.indexOf(wantTail) !== -1) tailHits.push(models[j])
    }
    return tailHits.length === 1 ? tailHits[0] : null
  }

  // Resolves a field's declared type from the schema, for type-aware read
  // rendering (FieldValue). Falls back to '' (plain text).
  var fieldDefOf = Review.fieldDefOf

  function fieldTypeOf(schema, concept, name) {
    var def = fieldDefOf(schema, concept, name)
    return def ? def.type || def.widget || '' : ''
  }

  // Shared empty state for the non-table explorer views (the table renders its own row).
  // When the filter names something this payload cannot answer at all (a field no element
  // declares, a target no element reaches) say so: that is not the same "nothing here" as
  // a real empty result, and naming the part keeps a reader from reading it as breakage.
  function mountEmptyFilterState(content, elements, query, opts) {
    var options = opts && typeof opts === 'object' ? opts : {}
    var universe = Array.isArray(elements) ? elements : []
    var q = String(query || '').trim()
    var onQueryChange =
      typeof options.onQueryChange === 'function' ? options.onQueryChange : emptyStateOnChange
    var filterCtx = options.filterCtx || emptyStateFilterCtx

    var empty = el('div', 'nn-element-empty')
    empty.setAttribute('data-nn-component', 'element-empty')
    empty.appendChild(el('div', 'nn-element-empty-title', EMPTY_FILTER_MESSAGE))
    if (q && universe.length > 0) {
      empty.appendChild(
        el('div', 'nn-element-empty-count', '0 of ' + universe.length + ' match active filters.'),
      )
    }
    content.appendChild(empty)

    var notes = unmatchedQueryNotes(universe, q)
    if (notes.length) {
      var why = el('div', 'nn-element-empty-why', 'This filter asks for what the domaiNN does not hold:')
      why.setAttribute('data-nn-component', 'element-empty-why')
      var list = el('ul', 'nn-element-empty-why-list')
      notes.forEach(function (text) {
        list.appendChild(el('li', null, text))
      })
      why.appendChild(list)
      empty.appendChild(why)
    }

    var myChosen = chosenUsernameNow()
    if (myChosen && queryHasMyContent(q, myChosen)) {
      var withoutMyStateQuery = withoutMyContent(q)
      var withoutMyStateCount = filterElements(
        universe,
        withoutMyStateQuery,
        filterCtx,
      ).length
      if (withoutMyStateCount > 0) {
        var hiddenNote = el(
          'div',
          'nn-element-empty-hidden',
          withoutMyStateCount +
            (withoutMyStateCount === 1
              ? ' result hidden by My content.'
              : ' results hidden by My content.'),
        )
        hiddenNote.setAttribute('data-nn-my-content-hidden-note', 'true')
        empty.appendChild(hiddenNote)
      }
    }

    // Pending runs read the change log: without an exported changes history no
    // run can be called pending, and the view says so instead of guessing.
    var pendingRequested = parseFilterQuery(q).operators.some(function (op) {
      return String(op.key || '').replace(/^[!-]/, '').toLowerCase() === 'pending'
    })
    if (pendingRequested) {
      var scoped = Array.isArray(consoleElements) && consoleElements.length ? consoleElements : universe
      var hasChanges = scoped.some(function (e) {
        return e && String(e.concept || '').toLowerCase() === 'change'
      })
      if (!hasChanges) {
        var noHistory = el(
          'div',
          'nn-element-empty-no-history',
          'This export carries no changes, so no run is pending.',
        )
        noHistory.setAttribute('data-nn-pending-no-history', 'true')
        empty.appendChild(noHistory)
      }
    }

    if (q && typeof onQueryChange === 'function') {
      var parsed = parseFilterQuery(q)
      var actions = el('div', 'nn-element-empty-actions')
      var seenAtom = {}
      parsed.groups.forEach(function (group) {
        group.forEach(function (atom) {
          var raw = String((atom && atom.raw) || '').trim()
          if (!raw || seenAtom[raw]) return
          seenAtom[raw] = true
          var remainingGroups = parsed.groups
            .map(function (clause) {
              return clause.filter(function (entry) {
                return entry !== atom
              })
            })
            .filter(function (clause) {
              return clause.length > 0
            })
          var withoutQuery = remainingGroups
            .map(function (clause) {
              var terms = clause.map(function (entry) {
                return entry.raw
              })
              return terms.length > 1 ? '(' + terms.join(' OR ') + ')' : terms[0]
            })
            .join(' ')
          if (withoutQuery === q) return
          var matchCount = filterElements(universe, withoutQuery, filterCtx).length
          if (matchCount > 0) {
            var removeBtn = el(
              'button',
              'btn btn-outline btn-xs',
              'Remove ' + raw + ' \u2192 ' + matchCount + (matchCount === 1 ? ' result' : ' results'),
            )
            removeBtn.type = 'button'
            removeBtn.setAttribute('data-remove-atom', raw)
            removeBtn.addEventListener('click', function () {
              onQueryChange(withoutQuery)
            })
            actions.appendChild(removeBtn)
          }
        })
      })
      var clearBtn = el('button', 'btn btn-primary btn-xs', 'Clear all filters')
      clearBtn.type = 'button'
      clearBtn.setAttribute('data-clear-filters', 'true')
      clearBtn.addEventListener('click', function () {
        onQueryChange('')
      })
      actions.appendChild(clearBtn)
      empty.appendChild(actions)
    }
  }


  // Progressive render window shared by every element view: render RENDER_PAGE
  // items, then append the rest on demand, so a broad query never builds the
  // whole (100k-node) DOM in one synchronous pass.
  //
  // `focusIndex` keeps a deep link from defeating that window. The page that HOLDS
  // the focused item is mounted up front, so the link lands on a node that exists,
  // while the pages before it and the tail stay unmounted until the reader asks for
  // them. Everything else behaves exactly as the plain first-page window did.
  // ponytail: cap + "show more", not full virtualization (no row-height math);
  // upgrade to windowing only if this measurably falls short.
  var RENDER_PAGE = 100
  function chunked(host, items, renderSlice, page, buttonHost, focusIndex) {
    page = page || RENDER_PAGE
    buttonHost = buttonHost || host
    var total = items.length
    var windows = [] // mounted [start, end) ranges, ascending; `first` is the range's first node
    var btn = null

    // Append a page where it belongs in document order: before the first mounted
    // range that starts after it, else before the "show more" control, else last.
    function insertRange(frag, start) {
      for (var i = 0; i < windows.length; i++) {
        var w = windows[i]
        if (w.start > start && w.first && w.first.parentNode === host) {
          host.insertBefore(frag, w.first)
          return
        }
      }
      if (btn && btn.parentNode === host) host.insertBefore(frag, btn)
      else host.appendChild(frag)
    }

    function renderRange(start, end) {
      var frag = renderSlice(items.slice(start, end), start)
      var first = frag ? frag.firstChild : null
      if (frag) insertRange(frag, start)
      windows.push({ start: start, end: end, first: first })
      windows.sort(function (a, b) {
        return a.start - b.start
      })
    }

    function mountedCount() {
      var n = 0
      windows.forEach(function (w) {
        n += w.end - w.start
      })
      return n
    }

    // The next unmounted page, always in document order: a gap left by the focused
    // page fills before the tail.
    function nextGap() {
      var cursor = 0
      for (var i = 0; i < windows.length; i++) {
        var w = windows[i]
        if (w.start > cursor) return [cursor, Math.min(w.start, cursor + page)]
        if (w.end > cursor) cursor = w.end
      }
      if (cursor >= total) return null
      return [cursor, Math.min(total, cursor + page)]
    }

    function syncButton() {
      if (btn && btn.parentNode) btn.parentNode.removeChild(btn)
      btn = null
      var shown = mountedCount()
      if (shown >= total) return
      btn = el('button', 'btn btn-ghost btn-sm nn-load-more')
      btn.setAttribute('type', 'button')
      btn.textContent = '\u25be Show more (' + shown + ' of ' + total + ')'
      btn.addEventListener('click', more)
      buttonHost.appendChild(btn)
    }

    function more() {
      var gap = nextGap()
      if (gap) renderRange(gap[0], gap[1])
      syncButton()
    }

    // Mount the page that holds item #index unless it is mounted already. Returns
    // false for an index the list does not carry, so a stale link stays inert.
    function reveal(index) {
      if (index == null || index < 0 || index >= total) return false
      for (var i = 0; i < windows.length; i++) {
        if (index >= windows[i].start && index < windows[i].end) return true
      }
      var start = Math.floor(index / page) * page
      renderRange(start, Math.min(total, start + page))
      syncButton()
      return true
    }

    more()
    if (focusIndex != null && focusIndex >= page) reveal(focusIndex)
    return { more: more, reveal: reveal }
  }

  // Cards project live changes: a correction patches its field value, a new
  // element is projected, and deleted elements are styled. The change STATE is
  // painted by the review controller as ONE badge per row.
  var EMPTY_FILTER_MESSAGE = 'No elements match the current filter.'
  // The snapshot and the query the current view is showing, so the shared empty state can
  // say WHICH part of a zero-hit filter this payload cannot answer. Set by the explorer's
  // refresh on every render; a view mounted on its own leaves them empty and stays quiet.
  var emptyStateUniverse = null
  var emptyStateQuery = ''
  var emptyStateOnChange = null
  var emptyStateFilterCtx = null



  // The compact storage form of a standalone console: every loaded element is a
  // member of its concept's collection, addressed `<model-id>@<slug>`. A console
  // exported with the index's collections slot never uses this.
  function collectionsFromElements(elements, meta) {
    var out = {}
    var fallbackModel = String((meta && (meta.modelId || meta.model)) || '')
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (!e || !e.concept) return
      var slug = String(e.id || e.slug || '')
      if (!slug) return
      var model = String(e.modelId || fallbackModel || '')
      // A domain export already qualifies the element id with its model id.
      var address = slug.indexOf('@') !== -1 ? slug : model ? model + '@' + slug : slug
      var concept = String(e.concept)
      if (!out[concept]) out[concept] = []
      if (out[concept].indexOf(address) === -1) out[concept].push(address)
    })
    return out
  }

  // The set a view mounts with, built on the first ask: both surfaces read the same one.
  var sheetContextShared = null

  // The facades a view mounts with, for a sheet to share. The tab shell installs the
  // resolver; the boot hands the card pass a reader of it, so both see one set.
  var sheetFacadeProvider = null
  var sheetFacadeResolver = null

  // The resolver a card pass hands its sheets: the tab shell's, when it is up.
  function sheetFacadesFor(sheetOptions) {
    return typeof sheetOptions.registerSheetContext === 'function'
      ? sheetOptions.registerSheetContext()
      : null
  }

  // A sheet mount for one element, or null when no sheet targets its concept. Every
  // surface that opens an element builds its card through this, so a concept reads the
  // same wherever it is opened. A view that opens an element itself (the Procedure view
  // opens a step) passes `options.payload` to hand the sheet its own per-sheet facts in
  // `payload.viewData`; without it the sheet reads the page payload boot installed.
  function elementSheetMount(doc, element, incomingMap, options) {
    if (!element) return null
    var sheetOptions = sheetOptionsFor()
    sheetFacadeProvider = sheetFacadesFor(sheetOptions)
    var extra = options || {}
    var registry = extra.sheets || sheetOptions.sheets || defaultSheetRegistry
    var basePage = sheetOptions.payload || {}
    var page = extra.payload
      ? Object.assign({}, basePage, extra.payload, {
          viewData: Object.assign({}, basePage.viewData || {}, extra.payload.viewData || {}),
        })
      : basePage
    var concept = element.concept ? String(element.concept) : null
    if (!registry.forUnit('element', concept).length) return null
    return function mountCustomSheet(host, generic) {
      var context = {
        sheetUnit: 'element',
        sheetConcept: concept,
        sheets: registry,
        schema: page.schema,
        model: page.model,
        meta: page.meta || (page.model && isObject(page.model.meta) ? page.model.meta : {}),
        viewData: page.viewData,
        mountedSheets: {},
        report: function () {},
        showErrors: function () {},
        incomingRelations: incomingMap && incomingMap[element.id] ? incomingMap[element.id] : [],
        facades: function () {
          return sheetFacadeProvider ? sheetFacadeProvider() : null
        },
      }
      if (generic && generic.parentNode === host) host.removeChild(generic)
      return sheetTabs(doc, host, generic, element, context)
    }
  }

  // The same mount for a model (a document-level container): custom sheets bind to its
  // blueprint via `concept`, or to every model when they omit it. Null when no model sheet
  // matches, so a plain model card keeps the generic fields body an element card uses.
  function modelSheetMount(doc, modelEntry, options) {
    if (!modelEntry) return null
    var sheetOptions = sheetOptionsFor()
    sheetFacadeProvider = sheetFacadesFor(sheetOptions)
    var extra = options || {}
    var registry = extra.sheets || sheetOptions.sheets || defaultSheetRegistry
    var concept = String(modelEntry.blueprint || modelEntry.family || '') || null
    if (!registry.forUnit('model', concept).length) return null
    var basePage = sheetOptions.payload || {}
    var page = extra.payload
      ? Object.assign({}, basePage, extra.payload, {
          viewData: Object.assign({}, basePage.viewData || {}, extra.payload.viewData || {}),
        })
      : basePage
    return function mountModelSheet(host, generic) {
      var context = {
        sheetUnit: 'model',
        sheetConcept: concept,
        sheets: registry,
        schema: page.schema,
        model: page.model,
        meta: page.meta || (page.model && isObject(page.model.meta) ? page.model.meta : {}),
        viewData: page.viewData,
        mountedSheets: {},
        report: function () {},
        showErrors: function () {},
        incomingRelations: [],
        facades: function () {
          return sheetFacadeProvider ? sheetFacadeProvider() : null
        },
      }
      if (generic && generic.parentNode === host) host.removeChild(generic)
      return sheetTabs(doc, host, generic, modelEntry, context)
    }
  }

  // A model card built with the same ElementCard + sheet mechanism as an element card: the
  // header names the model, the body is its generic fields sheet, and any registered model
  // sheet leads with Generic last. Used by Navigator's model level (and reusable elsewhere).
  function modelCardNode(doc, modelEntry, options) {
    var opts = options || {}
    var m = modelEntry || {}
    var payload = opts.payload || {}
    var allElements =
      payload.model && Array.isArray(payload.model.elements)
        ? payload.model.elements
        : Array.isArray(opts.elements)
          ? opts.elements
          : []
    var own = allElements.filter(function (e) {
      return e && String(e.modelId || '') === String(m.id || '')
    })
    var concepts = []
    ;(Array.isArray(m.declaredConcepts) ? m.declaredConcepts : []).forEach(function (c) {
      if (c && concepts.indexOf(c) < 0) concepts.push(String(c))
    })
    ;(Array.isArray(m.conceptNames) ? m.conceptNames : []).forEach(function (c) {
      if (c && concepts.indexOf(c) < 0) concepts.push(String(c))
    })
    var fields = []
    function fact(name, value) {
      if (value === undefined || value === null || String(value).trim() === '') return
      fields.push({ name: name, value: String(value) })
    }
    fact('Blueprint', m.blueprint || m.family || '')
    if (m.storage && typeof m.storage === 'object') {
      fact('Storage', [m.storage.kind, m.storage.concept].filter(Boolean).join(' ? '))
    }
    fact('Nature', m.structure ? String(m.structure) : m.role ? String(m.role) : 'content')
    fact(
      'Elements',
      typeof m.elementCount === 'number' ? m.elementCount : own.length,
    )
    fact('Concepts', concepts.join(', '))
    fact('Version', m.version || '')
    fact('File', m.filePath || '')
    if (m.sha256) fact('SHA-256', m.sha256)
    var head = []
    if (opts.blueprintChip) {
      var chip = doc.createElement('span')
      chip.className = 'nn-navigator-blueprint-chip'
      chip.textContent = String(opts.blueprintChip)
      chip.setAttribute('data-navigator-blueprint-chip', String(opts.blueprintChip))
      head.push(chip)
    }
    var card = UI.ElementCard(
      {
        id: String(m.id || ''),
        name: m.title || m.id || '',
        conceptId: 'Model',
        description: opts.description || '',
        fields: fields,
      },
      {
        doc: doc,
        domId: opts.domId,
        modelId: String(m.id || ''),
        collapsible: opts.collapsible === true,
        open: opts.open !== false,
        head: head,
        sheet: modelSheetMount(doc, m, { payload: payload }),
      },
    )
    card.classList.add('nn-model-card')
    card.setAttribute('data-nn-component', 'model-card')
    card.removeAttribute('data-element-id')
    card.setAttribute('data-nn-model-card', String(m.id || ''))
    card.setAttribute('data-model', String(m.id || ''))
    return card
  }

  // Hands a sheet the exact facades a view mounts with: the tab shell builds one set (the
  // store, changeset and modal), and both surfaces share it, so a page keeps one store.
  function sheetFacades(ctx) {
    var resolved = typeof ctx.facades === 'function' ? ctx.facades() : null
    if (!resolved) return {}
    var facades = { store: resolved.store, changeset: resolved.changeset }
    // The review modal belongs to the controller, which exists only with the review need.
    if (resolved.openModal) {
      facades.openModal = function (title, modalOpts) {
        return resolved.openModal(title, modalOpts)
      }
    }
    return facades
  }

  // Mounts one custom sheet into its panel and hands it the same facades an editable view
  // gets (store, propose, modal, changeset), so a sheet offers corrections exactly the way
  // a view does: one store, one changeset. A sheet that throws renders its failure in
  // place and never takes the generic sheet down with it.
  function mountSheet(doc, def, panel, reference, ctx, addSection) {
    var tag = def.unit + ':' + def.id
    try {
      var sheetCtx = Object.assign(
        {
          id: def.id,
          unit: def.unit,
          concept: def.concept,
          container: panel,
          doc: doc,
          ui: UI,
          viewData: (ctx.viewData && ctx.viewData[def.id]) || {},
          payload: {
            schema: ctx.schema,
            model: ctx.model,
            meta: ctx.meta,
            models: Array.isArray(ctx.meta && ctx.meta.models) ? ctx.meta.models : [],
            viewData: ctx.viewData || {},
          },
          // The unit this sheet is opened for: the model's own element record, untouched.
          unitData: reference,
          // What the console resolved around the unit: its outgoing relations (a scene's
          // layers) and the ones that point at it, already in the model's own shape.
          relations: Array.isArray(reference && reference.relations) ? reference.relations : [],
          incomingRelations: ctx.incomingRelations || [],
          // Registers an additional first-class section tab in the same `.nn-sheet-tabs` strip
          // (placed after the main sheet tab and before the right-aligned Generic info icon).
          addSection: typeof addSection === 'function' ? addSection : function () {},
        },
        sheetFacades(ctx),
      )
      ctx.mountedSheets[tag] = { api: def.mount(sheetCtx) || {} }
      return ''
    } catch (err) {
      var sheetMsg = String(err && err.message ? err.message : err)
      ctx.mountedSheets[tag] = { api: {}, failed: true }
      ctx.report(def.id, [def.source], 'sheet "' + def.id + '": mount failed: ' + sheetMsg)
      ctx.showErrors()
      return 'Sheet "' + def.title + '" failed to mount: ' + sheetMsg
    }
  }

  // Completes the per-card context with the concept of the unit being opened, so a sheet
  // declared for that concept (and only that one) renders it.
  function sheetContextFor(ctx, element) {
    var scoped = Object.assign({}, ctx)
    scoped.sheetConcept = element && element.concept ? String(element.concept) : null
    return scoped
  }

  // The tabs of one opened unit: its custom sheets (the nearest scope first) and, last,
  // the built-in generic sheet, which `buildGeneric` builds lazily so a card with no
  // custom sheet never pays for a wrapper.
  function sheetTabs(doc, host, buildGeneric, reference, ctx) {
    var unit = ctx.sheetUnit || 'element'
    var concept = ctx.sheetConcept
    var sheetRegistry = ctx.sheets || defaultSheetRegistry
    var customs = sheetRegistry.forUnit(unit, concept)
    if (!customs.length) return false
    host.classList.add('nn-sheet')
    var tabRow = doc.createElement('div')
    tabRow.className = 'nn-sheet-tabs'
    tabRow.setAttribute('role', 'tablist')
    var panels = []
    var tabs = []
    var panelHooks = []
    function activate(index) {
      tabs.forEach(function (tab, i) {
        var on = i === index
        tab.setAttribute('aria-selected', on ? 'true' : 'false')
        if (on) tab.classList.add('active')
        else tab.classList.remove('active')
        if (on) panels[i].classList.add('active')
        else panels[i].classList.remove('active')
        panels[i].hidden = !on
      })
      var hook = panelHooks[index]
      if (hook) {
        if (!hook.mounted && typeof hook.mount === 'function') {
          hook.mounted = true
          try {
            var res = hook.mount(panels[index])
            if (res && typeof res.onShow === 'function') hook.onShow = res.onShow
          } catch (err) {
            var errNode = doc.createElement('div')
            errNode.className = 'nn-view-error alert alert-error text-sm'
            errNode.textContent =
              'Section "' + hook.title + '" failed to mount: ' + String(err && err.message ? err.message : err)
            panels[index].appendChild(errNode)
          }
        }
        if (typeof hook.onShow === 'function') {
          try {
            hook.onShow(panels[index])
          } catch {
            /* keep the panel open */
          }
        }
      }
    }
    function appendTabEntry(id, label, panel, hook, extraClass, attrs) {
      var idx = tabs.length
      var tab = doc.createElement('button')
      tab.className = 'nn-sheet-tab' + (extraClass ? ' ' + extraClass : '')
      if (label !== null && label !== undefined) tab.textContent = String(label)
      tab.type = 'button'
      tab.setAttribute('role', 'tab')
      tab.setAttribute('data-sheet-id', id)
      Object.keys(attrs || {}).forEach(function (k) {
        if (attrs[k] !== undefined && attrs[k] !== null) tab.setAttribute(k, String(attrs[k]))
      })
      tab.addEventListener('click', function () {
        activate(idx)
      })
      host.appendChild(panel)
      panels.push(panel)
      panelHooks.push(hook || null)
      tabRow.appendChild(tab)
      tabs.push(tab)
      return tab
    }
    customs.forEach(function (def) {
      var panel = doc.createElement('div')
      panel.className = 'nn-sheet-panel'
      panel.setAttribute('data-sheet-id', def.id)
      panel.setAttribute('role', 'tabpanel')
      var pendingSections = []
      var failure = mountSheet(doc, def, panel, reference, ctx, function (sec) {
        if (!sec || !sec.id || !sec.title) return
        pendingSections.push(sec)
      })
      if (failure) {
        var failureNode = doc.createElement('div')
        failureNode.className = 'nn-view-error alert alert-error text-sm'
        failureNode.textContent = failure
        panel.appendChild(failureNode)
      }
      appendTabEntry(def.id, def.title, panel, null)
      pendingSections.forEach(function (sec) {
        var secId = def.id + ':' + String(sec.id)
        var secPanel = doc.createElement('div')
        secPanel.className = 'nn-sheet-panel'
        secPanel.setAttribute('data-sheet-id', secId)
        secPanel.setAttribute('data-sheet-section', String(sec.id))
        secPanel.setAttribute('role', 'tabpanel')
        appendTabEntry(
          secId,
          sec.title,
          secPanel,
          { title: sec.title, mount: sec.mount, onShow: sec.onShow, mounted: false },
          'nn-sheet-tab-section',
          sec.hint ? { title: sec.hint } : null,
        )
      })
    })
    var genericPanel = doc.createElement('div')
    genericPanel.className = 'nn-sheet-panel'
    genericPanel.setAttribute('data-sheet-id', GENERIC_SHEET_ID)
    genericPanel.setAttribute('role', 'tabpanel')
    if (buildGeneric) genericPanel.appendChild(buildGeneric)
    // When a custom sheet leads, Generic sits on the right as a discreet info icon (ⓘ)
    // so domain tabs own the strip without competing with raw schema fields.
    var genericTab = appendTabEntry(
      GENERIC_SHEET_ID,
      null,
      genericPanel,
      null,
      'nn-sheet-tab-generic',
      { 'aria-label': 'Generic', title: 'Generic fields' },
    )
    genericTab.innerHTML =
      '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>'
    // The strip leads, before every panel, whatever order the panels were built in: a
    // reader picks the tab and then reads what it shows.
    host.insertBefore(tabRow, host.firstChild)
    // A custom sheet is the default face of the unit; the generic one is always one click
    // away.
    activate(0)
    return host
  }

  function mountElementCards(
    doc,
    elements,
    drafts,
    refs,
    concepts,
    schema,
    incomingById,
    focusId,
    actions,
    modelId,
    referenceIndex,
    sortState,
    options,
  ) {
    var content =
      options && options.target && options.target.nodeType === 1
        ? options.target
        : doc.getElementById('nn-content')
    if (!content) return
    content.innerHTML = ''
    // Any view that replaces #nn-content drops the previous card window first, so a
    // stale window can never paint cards into a table or a badge list.
    content.__nnCardWindow = null

    var projectedElements = sortElements(
      projectElements(elements, drafts, options && options.scopeConcepts),
      sortState,
    )
    if (!projectedElements.length) {
      return mountEmptyFilterState(
        content,
        options && Array.isArray(options.universe) ? options.universe : emptyStateUniverse,
        options && options.query !== undefined ? options.query : emptyStateQuery,
      )
    }

    var visuals = typeof self !== 'undefined' && self.nnVisuals ? self.nnVisuals : null
    if (refs && isObject(refs)) {
      Object.keys(refs).forEach(function (rk) {
        var rEl = refs[rk]
        if (rEl && isObject(rEl) && rEl.concept) {
          var rMeta = conceptMetaOf(concepts, rEl.concept)
          rEl._conceptHexColor = rMeta.hexColor
          rEl._conceptSlot = rMeta.slot
          rEl._conceptColor = rMeta.color
          rEl._conceptIndex = rMeta.index
        }
      })
    }

    // A custom sheet mounts into the card with the same facades a view gets, and the tab
    // shell hands those over once it is up (below), so a page keeps one store and one
    // changeset. Without a shell the card still renders; the sheet simply gets none.
    var sheetOptions = sheetOptionsFor()
    // The resolver the tab shell installed (it may be none yet); the card pass reads it
    // through `facades`, lazily.
    sheetFacadeProvider = sheetFacadesFor(sheetOptions)
    var sheetCtxBase = {
      sheetUnit: 'element',
      sheets: sheetOptions.sheets || defaultSheetRegistry,
      mountedSheets: {},
      report: function () {},
      showErrors: function () {},
      facades: function () {
        return sheetFacadeProvider ? sheetFacadeProvider() : null
      },
    }
    var buildElementCard = function (element) {
      var fields = []
      if (isObject(element.fields)) {
        Object.keys(element.fields).forEach(function (k) {
          if (k === 'sources' || k === 'source') return
          var val = element.fields[k]
          var cleanKey =
            typeof val === 'string' ? val.replace(/^\[\[|\]\]$/g, '').trim() : String(val)
          var target =
            refs && isObject(refs[String(val)])
              ? refs[String(val)]
              : refs && isObject(refs[cleanKey])
                ? refs[cleanKey]
                : null
          if (!target && Array.isArray(element.relations)) {
            var relMatch = element.relations.find(function (r) {
              return r && r.field === k && r.target
            })
            if (relMatch) {
              target =
                refs && isObject(refs[relMatch.target])
                  ? refs[relMatch.target]
                  : {
                      id: relMatch.target,
                      name: relMatch.targetLabel || cleanKey || relMatch.target,
                    }
            }
          }
          var targetCMeta =
            target && target.concept ? conceptMetaOf(concepts, target.concept) : null
          fields.push({
            name: k,
            value: val,
            type: fieldTypeOf(schema, element.concept, k),
            // Per-field citations drive the row's citation icon. The header still
            // shows the `sources::` group even though that field is never a row.
            citations:
              element.citations && Array.isArray(element.citations[k])
                ? element.citations[k]
                : undefined,
            ref: target
              ? {
                  id: target.id || String(val),
                  label: target.name || cleanKey || String(val),
                  concept: target.concept,
                  color: targetCMeta && targetCMeta.color,
                  hexColor: targetCMeta && targetCMeta.hexColor,
                  slot: targetCMeta && targetCMeta.slot,
                  index: targetCMeta && targetCMeta.index,
                }
              : undefined,
          })
        })
      }

      var cardStewards = stewardsOf(element, consoleUsers, elements)
        .map(function (name) {
          return userNamed(name)
        })
        .filter(Boolean)
      if (cardStewards.length) {
        fields.push({
          name: 'Steward',
          value: cardStewards
            .map(function (u) {
              return String(u.name || u.username || '')
            })
            .join(', '),
          type: 'party',
          party: { users: cardStewards },
        })
      }

      var card = UI.ElementCard(
        {
          id: element.id,
          name: element.name || element.id || '',
          conceptId: element.concept,
          avatarData: element.avatarData,
          description: element.description,
          fields: fields,
          citations:
            element.citations && typeof element.citations === 'object'
              ? element.citations
              : undefined,
          history:
            Array.isArray(element.history) && element.history.length ? element.history : undefined,
          qud: {
            id: element.id,
            concept: element.concept,
            hash: element.hash,
            path: element.canonicalUnit || element.modelFile || element.modelTitle || null,
          },
          path: canonicalElementAddress(element, modelId) || null,
          tags: getElementEffectiveTags(element),
          relations:
            Array.isArray(element.relations) && element.relations.length ? element.relations : null,
          incomingRelations:
            incomingById && incomingById[element.id] && incomingById[element.id].length
              ? incomingById[element.id]
              : null,
        },
        {
          domId: 'el-' + String(element.id || ''),
          modelId: (element && element.modelId) || modelId || '',
          collapsible: true,
          open: focusId != null && String(element.id || '') === String(focusId),
          lazy: Array.isArray(elements) && elements.length > 20,
          byId: refs,
          concept: conceptMetaOf(concepts, element.concept),
          onTag: actions && actions.onTag,
          onKnowledge: actions && actions.onKnowledge,
          isKnowledgeBound: actions && actions.isKnowledgeBound,
          referenceIndex: referenceIndex,
          onReference: actions && actions.onReference,
          onRef: function (refId) {
            var target = refs && isObject(refs[String(refId)]) ? refs[String(refId)] : null
            if (target) renderRefDialog(doc, target)
          },
          userOf: userNamed,
          renderAvatar: renderAvatar,
          // A custom sheet for this concept takes the body of the card (never its head):
          // the folded card keeps the exact look it always had, and the generic rows
          // become the sheet's last tab.
          sheet: elementSheetMount(doc, element, incomingById),
          onCite: function (citeData) {
            var fName = citeData && citeData.field
            var elCitations =
              element.citations && typeof element.citations === 'object' ? element.citations : {}
            var list = fName && Array.isArray(elCitations[fName]) ? elCitations[fName] : []
            if (citeData && citeData.entry) list = [citeData.entry]
            renderCitationDialog(doc, fName || element.name || element.id, list, element.name)
          },
        },
      )
      if (element.concept === 'User') {
        card.setAttribute('data-nn-user', String(element.slug || element.id || ''))
      }

      // Discrete concept color left border, perimeter tint & badge affordance
      var cMeta = conceptMetaOf(concepts, element.concept)
      var hexColor = cMeta.hexColor
      card.style.setProperty('--card-concept-color', hexColor)
      card.style.borderColor = 'color-mix(in srgb, ' + hexColor + ' 35%, var(--nn-border, #e5e5e5))'
      card.style.borderLeft = '4px solid ' + hexColor

      // The per-card change state is NOT a separate "Draft Edit" chip any more: the
      // review controller folds the local edit, the proposals and the applied history
      // into ONE change-state badge per row (see review.js decorateChangeState).

      // Wire the image thumbnail to the media lightbox when the element has
      // image fields (parity with the editor's NodeMedia gallery).
      wireCardMedia(doc, card, element, hexColor)

      return card
    }

    // A deep link names one card. Mount the page that holds it instead of every
    // card before it: a shared `#el-<id>` URL into a wide domain used to cost the
    // fully expanded page (214 MB / 21k nodes at boot vs 621 MB / 222k expanded,
    // measured on a 2,901-element domain).
    var focusIndex = null
    if (focusId != null) {
      for (var fi = 0; fi < projectedElements.length; fi++) {
        if (String(projectedElements[fi] && projectedElements[fi].id) === String(focusId)) {
          focusIndex = fi
          break
        }
      }
    }

    var cardWindow = chunked(
      content,
      projectedElements,
      function (pageElements) {
        var frag = doc.createDocumentFragment()
        pageElements.forEach(function (element) {
          frag.appendChild(buildElementCard(element))
        })
        return frag
      },
      RENDER_PAGE,
      undefined,
      focusIndex,
    )
    // Published so `focusElementCard` can mount the page of a card this window has
    // not reached yet, then focus and scroll it.
    content.__nnCardWindow = {
      revealElement: function (id) {
        for (var i = 0; i < projectedElements.length; i++) {
          if (String(projectedElements[i] && projectedElements[i].id) === String(id)) {
            return cardWindow.reveal(i)
          }
        }
        return false
      },
    }
  }

  function mountElementBadges(doc, elements, drafts, concepts, refs, modelId, sortState, options) {
    var content =
      options && options.target && options.target.nodeType === 1
        ? options.target
        : doc.getElementById('nn-content')
    if (!content) return
    content.innerHTML = ''
    content.__nnCardWindow = null
    var onPick = options && typeof options.onPick === 'function' ? options.onPick : null
    var wrap = el('div', 'nn-element-badges-wrap')
    wrap.setAttribute('data-nn-component', 'element-badges-view')
    var projectedElements = sortElements(
      projectElements(elements, drafts, options && options.scopeConcepts),
      sortState,
    )
    if (!projectedElements.length) {
      return mountEmptyFilterState(
        content,
        options && Array.isArray(options.universe) ? options.universe : emptyStateUniverse,
        options && options.query !== undefined ? options.query : emptyStateQuery,
      )
    }
    chunked(wrap, projectedElements, function (pageElements) {
      var frag = doc.createDocumentFragment()
      pageElements.forEach(function (element) {
        var cMeta = conceptMetaOf(concepts, element.concept)
        var pill = UI.Ku(
          'element',
          {
            model: (element && element.modelId) || modelId || '',
            id: element.id,
            label: element.name || element.id || '',
            concept: element.concept,
            color: cMeta && cMeta.color,
            index: cMeta && cMeta.index,
          },
          { doc: doc },
        )
        var pillBadge = pill.querySelector('[data-nn-component="ku-unit"]')
        if (pillBadge) {
          pillBadge.setAttribute('role', 'button')
          pillBadge.setAttribute('tabindex', '0')
          pillBadge.addEventListener('click', function (ev) {
            if (ev && ev.preventDefault) ev.preventDefault()
            if (onPick) onPick(element)
            else renderRefDialog(doc, element)
          })
        }
        frag.appendChild(pill)
      })
      return frag
    })
    content.appendChild(wrap)
  }

  function mountElementMiniCards(
    doc,
    elements,
    drafts,
    concepts,
    refs,
    incomingById,
    actions,
    modelId,
    sortState,
    options,
  ) {
    var content =
      options && options.target && options.target.nodeType === 1
        ? options.target
        : doc.getElementById('nn-content')
    if (!content) return
    content.innerHTML = ''
    content.__nnCardWindow = null
    var onPick = options && typeof options.onPick === 'function' ? options.onPick : null
    var grid = el('div', 'nn-element-minicards-grid')
    grid.setAttribute('data-nn-component', 'element-minicards-view')
    var projectedElements = sortElements(
      projectElements(elements, drafts, options && options.scopeConcepts),
      sortState,
    )
    if (!projectedElements.length) {
      return mountEmptyFilterState(
        content,
        options && Array.isArray(options.universe) ? options.universe : emptyStateUniverse,
        options && options.query !== undefined ? options.query : emptyStateQuery,
      )
    }
    chunked(grid, projectedElements, function (pageElements) {
      var frag = doc.createDocumentFragment()
      pageElements.forEach(function (element) {
        var cMeta = conceptMetaOf(concepts, element.concept)
        var mini = UI.ElementMini(
          {
            id: element.id,
            name: element.name || element.id || '',
            conceptId: element.concept,
            description: element.description,
            fields: element.fields,
          },
          {
            doc: doc,
            modelId: (element && element.modelId) || modelId || '',
            concept: cMeta,
            onSelect: onPick
              ? function () {
                  onPick(element)
                }
              : undefined,
            onClick: function () {
              if (onPick) onPick(element)
              else renderRefDialog(doc, element)
            },
          },
        )
        if (onPick) mini.setAttribute('data-navigator-member', String(element.id))
        frag.appendChild(mini)
      })
      return frag
    })
    content.appendChild(grid)
  }

