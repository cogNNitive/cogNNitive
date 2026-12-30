  // Listeners a boot adds to the document/window, removed when the same
  // document boots again so a re-boot never doubles them.
  var bootTeardowns = typeof WeakMap === 'function' ? new WeakMap() : null

  function boot(doc, opts) {
    // The element cards render during this boot, so the page's sheet configuration is
    // installed before the first card is built: the registry the export handed over and
    // the hook through which the tab shell lends a sheet the facades a view mounts with.
    sheetOptionsProvider = {
      sheets: opts.sheets || defaultSheetRegistry,
      // Filled by the tab shell (it owns the editable facades): a sheet calls the resolver
      // this returns, and gets the same store, propose and modal a view mounts with.
      registerSheetContext: function () {
        return function () {
          return sheetFacadeResolver ? sheetFacadeResolver() : null
        }
      },
    }
    var registry = (opts && opts.registry) || defaultViewRegistry
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return { ok: false, reason: 'no-document' }
    captureExportedShell(active)
    if (active.documentElement) {
      active.documentElement.setAttribute('data-nn-console-booted', 'true')
    }
    var cleanups = []
    if (bootTeardowns) {
      var previous = bootTeardowns.get(active)
      if (previous) previous()
      bootTeardowns.set(active, function () {
        cleanups.forEach(function (fn) {
          fn()
        })
        cleanups = []
      })
    }
    function listen(target, type, fn) {
      target.addEventListener(type, fn)
      cleanups.push(function () {
        target.removeEventListener(type, fn)
      })
    }

    // A console left open in a background tab must cost nothing. The class is the
    // single switch the stylesheet hangs `animation-play-state: paused` on, and it
    // parks every permanent `animation: ... infinite` (dock attention blink, ping,
    // skeleton, spinners) that would otherwise repaint a huge document forever.
    var rootEl = active.documentElement
    var activeWindow = active.defaultView
    if (rootEl && rootEl.classList && typeof rootEl.classList.toggle === 'function') {
      var applyPaused = function () {
        rootEl.classList.toggle('nn-paused', !!active.hidden)
      }
      applyPaused()
      if (activeWindow && activeWindow.addEventListener)
        listen(activeWindow, 'visibilitychange', applyPaused)
    }
    var config = parseConfig(slotText(active, 'nn-config'))
    // The nn-model slot is compressed: autoBoot decodes it before this synchronous boot,
    // and a caller that decoded it itself passes the JSON text as `opts.modelText`.
    if (opts && typeof opts.modelText === 'string' && decodedModels)
      decodedModels.set(active, opts.modelText)
    var modelText =
      opts && typeof opts.modelText === 'string' ? opts.modelText : modelSlotText(active)
    var slots = parseSlots(slotText(active, 'nn-schema'), modelText)
    var viewData = parseViewData(slotText(active, 'nn-view-data'))
    // A sheet opened on a card reads the same payload a view mounts with.
    sheetOptionsProvider.payload = { schema: slots.schema, model: slots.model, viewData: viewData }
    var savedDrafts = parseDraftsSlot(slotText(active, 'nn-drafts'))
    // Wire the procedure fold when the export shipped one, so a view can project a run from
    // the drafts it holds. Absent slot: views fall back to the exported state.
    if (
      typeof nnProcedureCore !== 'undefined' &&
      nnProcedureCore &&
      typeof nnProcedureCore.useFromDocument === 'function'
    ) {
      nnProcedureCore.useFromDocument(active)
    }
    var uiState = isObject(savedDrafts.uiState) ? savedDrafts.uiState : null
    var schema = slots.schema
    var model = slots.model
    var meta = isObject(model.meta) ? model.meta : {}
    var consoleScope = consoleScopeMeta(meta)
    var origin = originOfDocument(active)
    if (consoleScope.readOnly && active.documentElement) {
      active.documentElement.setAttribute('data-nn-readonly', 'true')
    }
    // Change A: install the model-ownership resolver so a `derived` model's units
    // offer no edit pencil (ui-kit unitEditability). Keyed by model id and title.
    var ownershipByModel = {}
    var modelList = Array.isArray(meta.models) ? meta.models : []
    if (consoleScope.models.length > 0) {
      var wantedModels = consoleScope.models.map(function (m) {
        return m.toLowerCase()
      })
      modelList = modelList.filter(function (mm) {
        if (!mm) return false
        var key = String(
          mm.id != null ? mm.id : mm.slug != null ? mm.slug : mm.title || '',
        ).toLowerCase()
        return wantedModels.indexOf(key) !== -1
      })
      // Every downstream consumer (picker, reference index, banner) sees the scope.
      meta.models = modelList
    }
    modelList.forEach(function (mm) {
      if (!mm) return
      if (mm.id != null) ownershipByModel[String(mm.id)] = mm.ownership || 'authored'
      if (mm.title != null) ownershipByModel[String(mm.title)] = mm.ownership || 'authored'
    })
    if (typeof UI.setModelOwnership === 'function') {
      UI.setModelOwnership(function (id) {
        return ownershipByModel[String(id)]
      })
    }
    // The console's reference index: `collections` is the `collection(C)` slot the
    // exporter filled from the domain index, `meta.models` carries the titles. A
    // field storing an address renders the target's title from here. A standalone
    // console exported without the index slot falls back to the elements it
    // already holds, addressed the compact way (`<model-id>@<slug>`).
    var elements = Array.isArray(model.elements) ? model.elements : []
    installConsoleIdentity(active, meta, elements, schema)
    var payloadCollections = isObject(model.collections) ? model.collections : {}
    if (!Object.keys(payloadCollections).length)
      payloadCollections = collectionsFromElements(elements, meta)
    var referenceIndex =
      UI && typeof UI.buildReferenceIndex === 'function'
        ? UI.buildReferenceIndex({
            models: modelList,
            collections: payloadCollections,
            elements: elements,
          })
        : null
    var matrices = Array.isArray(model.matrices) ? model.matrices : []
    var concepts = (Array.isArray(schema.concepts) ? schema.concepts.slice() : []).map(
      function (c) {
        return typeof c === 'string' ? { name: c } : c
      },
    )
    var seenBootConceptNames = {}
    concepts.forEach(function (c) {
      if (c && c.name) seenBootConceptNames[c.name] = true
    })
    elements.forEach(function (e) {
      if (e && typeof e.concept === 'string' && e.concept && !seenBootConceptNames[e.concept]) {
        seenBootConceptNames[e.concept] = true
        concepts.push({ name: e.concept })
      }
    })

    var scopedView = consoleScopeOf(meta)
    var scopedDef = scopedView
      ? registry.list().filter(function (v) {
          return v.id === scopedView
        })[0]
      : null
    if (scopedView) {
      // The search toolbar only serves the explorer, which a scoped console does not show.
      // Removed, not hidden: its CSS would override [hidden].
      var scopedToolbar = active.querySelector('.nn-toolbar')
      if (scopedToolbar && scopedToolbar.parentNode)
        scopedToolbar.parentNode.removeChild(scopedToolbar)
      if (active.documentElement) active.documentElement.setAttribute('data-nn-scope', scopedView)
    }
    var baseId = String(meta.modelId || meta.model || meta.title || 'model')

    var state = Object.assign(
      exportStateOf(
        meta,
        scopedView ? { view: scopedView, label: scopedDef ? scopedDef.title : scopedView } : null,
      ),
      {
        elements: elements,
        // The domain's changesets, newest first (export-console sorts them): the
        // Changes tab's applied history.
        changes: Array.isArray(model.changes) ? model.changes : [],
        // The procedures and their runs: a pending Step Request is labelled by its step.
        procedureGraphs: Array.isArray(model.procedureGraphs) ? model.procedureGraphs : [],
        // Reference rendering/autocomplete index (collections + model titles).
        referenceIndex: referenceIndex,
        collections: payloadCollections,
        schema: schema,
        concepts: concepts,
        // The copy that exported this console; null for an artifact or a --no-origin export.
        origin: origin,
        store: Review.createDraftStore(
          safeLocalStorage(),
          // A domain console keys its drafts by the stable domain id, never by content, and by
          // the copy that exported it, so two copies of one domaiNN never share drafts.
          draftStoreKey(
            String(meta.domainId || baseId) +
              (scopedView ? '::view:' + scopedView : '') +
              (consoleScope.models.length > 0 ? '::models:' + consoleScope.models.join(',') : ''),
            origin,
          ),
          {
            initialDrafts: Array.isArray(savedDrafts.drafts) ? savedDrafts.drafts : [],
            onError: function (err) {
              notifyStoreError(active, err)
            },
            // Another tab changed the drafts: repaint from the merged store.
            onRemoteChange: function () {
              state.refreshUi()
            },
          },
        ),
      },
    )
    // Drafts the payload shows as settled are dropped before anything paints: the header's
    // pending count reads the store on its first frame, and the review controller that used
    // to do this is only created after the first (slow) paint.
    Review.purgeSettledDrafts(state.store, elements, payloadRunsOf(model))
    state.refreshUi = function () {
      refresh(activeSearchQuery)
      refreshDraftCounts()
    }
    cleanups.push(function () {
      if (state.store && typeof state.store.destroy === 'function') state.store.destroy()
      setUnloadGuard(activeWindow, false)
    })
    if (state.store && state.store.persistent === false) {
      showToast(
        active,
        'Browser storage is unavailable: drafts are kept in memory and will be lost on reload. Export your changes before leaving.',
      )
    }

    var counts = {}
    elements.forEach(function (e) {
      if (e && e.concept) counts[e.concept] = (counts[e.concept] || 0) + 1
    })

    var refs = hasNeed(config, 'reference-popup') ? buildRefsByName(elements) : null
    var activeSearchQuery = ''
    var focusId = null
    if (uiState) {
      if (uiState.reviewer) {
        setReviewerName(uiState.reviewer)
      }
      if (uiState.searchQuery) {
        activeSearchQuery = String(uiState.searchQuery)
      }
      if (uiState.selectedElementId) {
        focusId = String(uiState.selectedElementId)
      }
    }
    // Model Explorer view mode ('cards' | 'table') and the table sort state.
    var explorerView = 'sheets'
    var initialHashState = parseViewHash(active.location ? active.location.hash : '')
    var sortState = { key: initialHashState.sort, dir: initialHashState.dir }

    function draftCountsOf(currentDrafts) {
      var byConcept = {}
      currentDrafts.forEach(function (d) {
        if (d) {
          var c = d.concept || (d.target && d.target.concept)
          if (c) byConcept[c] = (byConcept[c] || 0) + 1
        }
      })
      return byConcept
    }

    // Click-throughs add a facet instead of toggling it: clicking a chip or a
    // knowledge pill twice must not silently drop the filter.
    function addFacetToken(key, val) {
      var search = active.getElementById('nn-search')
      var current = activeSearchQuery !== undefined ? activeSearchQuery : search ? search.value : ''
      var present = parseFilterQuery(current).operators.some(function (op) {
        return op.key === key && String(op.val).toLowerCase() === String(val).toLowerCase()
      })
      if (present) return
      var token = formatFacetToken(key, val)
      var next = current ? String(current).trim() + ' ' + token : token
      applyFilterQuery(next)
    }

    var cardActions = {
      onTag: function (tag) {
        addFacetToken('tags', tag)
      },
      isKnowledgeBound: function (value) {
        return !!resolveKnowledgeModel(meta, value)
      },
      onKnowledge: function (value) {
        var bound = resolveKnowledgeModel(meta, value)
        if (bound) addFacetToken('model', String(bound.id || bound.filePath))
      },
      // A reference link opens the instance it addresses: its first element card in
      // this console, or the model facet when the target is not loaded here.
      onReference: function (address) {
        var model = String(address || '').split('@')[0]
        var first = null
        for (var i = 0; i < elements.length; i++) {
          var e = elements[i]
          if (e && String(e.modelId || '') === model) {
            first = e
            break
          }
        }
        if (first) {
          focusElementCard(active, first.id)
          return
        }
        if (resolveKnowledgeModel(meta, model)) addFacetToken('model', model)
      },
    }

    // Lightweight update after a draft is saved: refreshes only the draft-count
    // surfaces and leaves the mounted element cards (and their focus) intact.
    var draftListeners = []
    function subscribeDrafts(fn, onError) {
      var entry = { fn: fn, onError: onError }
      draftListeners.push(entry)
      return function () {
        draftListeners = draftListeners.filter(function (l) {
          return l !== entry
        })
      }
    }
    // A destroyed or re-booted console must never call its views again.
    cleanups.push(function () {
      draftListeners = []
    })

    function scopedModelsOf(structural) {
      var list = Array.isArray(meta.models) ? meta.models : []
      if (!list.length) return null
      return list.filter(function (m) {
        return !!m && Boolean(m.structure) === structural
      })
    }

    function modelIdSetOf(models) {
      var set = {}
      ;(Array.isArray(models) ? models : []).forEach(function (m) {
        var id = String((m && (m.id || m.filePath)) || '')
        if (id) set[id] = true
      })
      return set
    }

    // The element concepts a run-recording blueprint declares, ceded to the view that
    // owns them. The concept stays model-scoped: `storage.kind` is a placement rule (a
    // compact Procedure Run and a distributed Step Run can live in one model, and
    // the step-status table is the useful case), so it cannot decide ownership. The model
    // in the payload carries both facts this needs: its declared `nature.role` and its
    // `conceptNames`. Selecting by the declared role keeps this view free of any domaiNN
    // or blueprint literal, so a blueprint that starts declaring the role is picked up
    // without an edit here. Returns null when no such model exists, in which case
    // Knowledge keeps rendering every content card instead of guessing which types drop.
    var RUN_ROLE = 'procedure-run'
    function executionTypeSet() {
      var list = meta && Array.isArray(meta.models) ? meta.models : []
      var concepts = {}
      var found = false
      list.forEach(function (m) {
        if (!m || String(m.role || '') !== RUN_ROLE) return
        found = true
        ;(Array.isArray(m.conceptNames) ? m.conceptNames : []).forEach(function (c) {
          if (c) concepts[String(c)] = true
        })
      })
      if (!found) return null
      return Object.keys(concepts).length ? concepts : null
    }

    function updateDraftSurfaces() {
      var currentDrafts = state.store.drafts()
      var n = currentDrafts.length
      var bannerCount = active.querySelector('.nn-banner-drafts')
      if (bannerCount) bannerCount.textContent = ' unsent: ' + n
      var dockCount = active.querySelector('#nn-review-dock .nn-dock-drafts')
      if (dockCount) dockCount.textContent = 'Unsent: ' + n
      var dialog = active.getElementById('nn-feedback-modal')
      if (dialog && dialog.hasAttribute('open')) updateExportPreview(active, state)
      updateTabBadges(active, state)
      mountNavbarActions(active, state)
      applyUnsentSignal(active, n)
      setUnloadGuard(activeWindow, n > 0)
      renderReviewTab(active, state, config, function () {
        refresh(activeSearchQuery)
      })
      renderSummaryView(active, model, schema, meta)
    }

    // A listener may propose or remove drafts, which re-enters this function.
    // Nested notifications are coalesced: at most one extra full pass runs,
    // and a last surfaces-only pass guarantees the counts show the final state.
    var refreshingDrafts = false
    var refreshQueued = false
    function refreshDraftCounts() {
      if (refreshingDrafts) {
        refreshQueued = true
        return
      }
      refreshingDrafts = true
      try {
        var extra = 0
        do {
          refreshQueued = false
          updateDraftSurfaces()
          draftListeners.slice().forEach(function (entry) {
            try {
              entry.fn()
            } catch (err) {
              // A listener must not break the host's draft surfaces; the
              // owning view reports it in the view error notice.
              if (entry.onError) entry.onError(err)
            }
          })
        } while (refreshQueued && ++extra <= 1)
        if (refreshQueued) updateDraftSurfaces()
      } finally {
        refreshingDrafts = false
        refreshQueued = false
      }
    }

    // keepTab: the caller already chose the tab (hash navigation), so a
    // changed query must not switch to Explorer.
    var pendingHashWrite = null
    cleanups.push(function () {
      if (pendingHashWrite !== null && active.defaultView) active.defaultView.clearTimeout(pendingHashWrite)
    })
    function refresh(query, keepTab, debounceHash) {
      var queryChanged = query !== undefined && query !== activeSearchQuery
      if (query !== undefined) activeSearchQuery = query
      var currentDrafts = state.store.drafts()
      var draftCountsByConcept = draftCountsOf(currentDrafts)

      var draftsById = {}
      currentDrafts.forEach(function (d) {
        if (d && d.element_id) draftsById[d.element_id] = true
      })
      var filterCtx = {
        draftsById: draftsById,
        reviewed:
          state.store && typeof state.store.reviewed === 'function' ? state.store.reviewed() : {},
        schema: state.schema,
      }

      // The tab picks the half of the domaiNN this render belongs to: Knowledge the
      // content models, Structure the declared collections. Only a model the payload
      // positively classifies is moved between the views; an element whose model is
      // absent from `meta.models[]` stays where it is instead of vanishing.
      //
      // An element belongs to the view that owns its model, because that is the same
      // declaration (`natureOfBlueprint`, CORE_BLUEPRINT_NATURE in nn-core: sources,
      // artifacts and procedures are `catalog`; changes, runs and sidecar are
      // `members`). The issue's 36 header-only shells were the Procedure Run and
      // Step Run elements of `runs` and the change-sheet elements of `changes`:
      // a card with no body, because another view owns them.
      var railModels = scopedModelsOf(false)
      var excludedIds = null
      if (Array.isArray(meta.models) && meta.models.length) {
        excludedIds = modelIdSetOf(scopedModelsOf(true))
      }
      var executionTypes = scopedView ? null : executionTypeSet()
      var visibleElements = elements
      if (executionTypes || excludedIds) {
        visibleElements = elements.filter(function (e) {
          if (!e) return false
          var owner = String(e.modelId || e.modelFile || '')
          if (owner && excludedIds && excludedIds[owner]) return false
          return !(executionTypes && executionTypes[String(e.concept || '')])
        })
      }

      emptyStateUniverse = visibleElements
      emptyStateQuery = activeSearchQuery || ''
      emptyStateFilterCtx = filterCtx
      emptyStateOnChange = function (nextQuery) {
        var sBox = active.getElementById('nn-search')
        if (sBox) sBox.value = nextQuery
        refresh(nextQuery)
      }
      var filteredElements = filterElements(visibleElements, activeSearchQuery || '', filterCtx)
      lastFilteredElements = filteredElements
      lastFilterCtx = filterCtx
      lastVisibleElements = visibleElements
      lastRailModels = railModels
      var filterMeta = {
        query: activeSearchQuery || '',
        sort: { key: sortState.key || '', dir: sortState.dir || 'asc' },
        total: visibleElements.length,
        matched: filteredElements.length,
      }
      if (tabs && typeof tabs.notifyFilter === 'function') {
        tabs.notifyFilter(filteredElements, activeSearchQuery || '', filterMeta, filterCtx)
      }
      if (scopedView === 'explorer' && elements.length) {
        renderExplorerToolbar(active, explorerView, function (mode) {
          if (mode === explorerView) return
          explorerView = mode
          refresh(activeSearchQuery)
        })
      }
      var incomingById = incomingRelationsMap(elements)
      if (scopedView === 'explorer' && explorerView === 'table') {
        mountElementTable(
          active,
          filteredElements,
          currentDrafts,
          concepts,
          sortState,
          schema,
          function (key) {
            if (sortState.key === key) sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc'
            else {
              sortState.key = key
              sortState.dir = 'asc'
            }
            refresh(activeSearchQuery)
          },
          (meta && (meta.modelId || meta.model)) || '',
        )
      } else if (scopedView === 'explorer' && explorerView === 'badges') {
        mountElementBadges(
          active,
          filteredElements,
          currentDrafts,
          concepts,
          refs,
          (meta && (meta.modelId || meta.model)) || '',
          sortState,
        )
      } else if (scopedView === 'explorer' && explorerView === 'cards') {
        mountElementMiniCards(
          active,
          filteredElements,
          currentDrafts,
          concepts,
          refs,
          incomingById,
          cardActions,
          (meta && (meta.modelId || meta.model)) || '',
          sortState,
        )
      } else if (scopedView === 'explorer') {
        mountElementCards(
          active,
          filteredElements,
          currentDrafts,
          refs,
          concepts,
          schema,
          incomingById,
          focusId,
          cardActions,
          (meta && (meta.modelId || meta.model)) || '',
          state.referenceIndex,
          sortState,
        )
        focusId = null
      }
      renderActiveFilterBar()
      renderBanner(
        active,
        meta,
        config.needs,
        currentDrafts.length,
        function () {
          refresh(activeSearchQuery)
        },
        state,
      )
      mountNavbarActions(active, state)
      applyUnsentSignal(active, currentDrafts.length)
      setUnloadGuard(activeWindow, currentDrafts.length > 0)
      if (!scopedView) {
        renderConceptGuide(
          active,
          activeGuideConcept(activeSearchQuery, concepts),
          schema,
          matrices,
          counts,
          (meta && (meta.modelId || meta.model)) || '',
        )
      }

      // Document overview tree remains hidden while filtering elements so filtered cards are immediately visible
      var docHost = active.getElementById('nn-doc')
      if (docHost) {
        docHost.style.display = activeSearchQuery ? 'none' : ''
      }

      renderReviewTab(active, state, config, function () {
        refresh(activeSearchQuery)
      })
      renderSummaryView(active, model, schema, meta)
      updateTabBadges(active, state)

      var hist =
        active.defaultView && active.defaultView.history
          ? active.defaultView.history
          : typeof history !== 'undefined'
            ? history
            : null
      if (hist && hist.replaceState && active.location) {
        function writeHash() {
          pendingHashWrite = null
          var shownTab = tabs ? tabs.current() || tabs.hashTab() : ''
          var activeCfg = tabs && typeof tabs.activeFilterConfig === 'function' ? tabs.activeFilterConfig() : null
          var isSortableTab =
            shownTab === 'explorer' ||
            Boolean(activeCfg && activeCfg.sortable !== false)
          var sortUpdates = isSortableTab ? { sort: sortState.key, dir: sortState.key ? sortState.dir : '' } : null
          var nextHash = buildViewHash(shownTab, activeSearchQuery, active.location.hash, sortUpdates)
          if (activeSearchQuery || parseViewHash(active.location.hash).q || (isSortableTab && (sortState.key || parseViewHash(active.location.hash).sort))) {
            if (nextHash !== active.location.hash) {
              try {
                hist.replaceState(null, '', nextHash || active.location.pathname + active.location.search)
              } catch {
                // ignore history errors in iframe or restricted file:// contexts
              }
            }
          }
        }
        if (pendingHashWrite !== null) active.defaultView.clearTimeout(pendingHashWrite)
        pendingHashWrite = null
        if (debounceHash && active.location.protocol === 'file:' && active.defaultView)
          pendingHashWrite = active.defaultView.setTimeout(writeHash, 250)
        else writeHash()
      }

      var content = active.getElementById('nn-content') || active.getElementById('content')
      if (content) {
        var Evt =
          (active.defaultView && active.defaultView.CustomEvent) ||
          (typeof CustomEvent !== 'undefined' ? CustomEvent : null)
        if (Evt) {
          active.dispatchEvent(new Evt('nn:rendered', { detail: { root: content } }))
        }
      }
    }

    if (hasNeed(config, 'feedback-export')) {
      ensureFeedbackUi(active, state)
    }

    var initialQuery = ''
    if (
      !scopedView &&
      typeof active.location !== 'undefined' &&
      active.location &&
      active.location.hash
    ) {
      initialQuery = parseViewHash(active.location.hash).q
    }
    if (!initialQuery && uiState && uiState.searchQuery) {
      initialQuery = String(uiState.searchQuery)
    }
    // A deep link may turn My content on for this session (#1637): read once at
    // boot, never persisted. The filter is an ordinary query clause.
    if (!scopedView && hashParam(active, 'mine') === '1') {
      var linkedMineUser = chosenUsernameNow()
      if (linkedMineUser) initialQuery = withMyContent(initialQuery, linkedMineUser)
    }

    var searchBox = active.getElementById('nn-search')
    if (searchBox && initialQuery) {
      searchBox.value = initialQuery
    }

    // Tabs are built once, before the first refresh, and never remounted.
    var lastFilteredElements = []
    var lastVisibleElements = elements
    var lastRailModels = null
    var lastFilterCtx = { draftsById: {}, reviewed: {}, schema: schema }

    function applyFilterQuery(nextQuery) {
      var sBox = active.getElementById('nn-search')
      if (sBox) sBox.value = nextQuery
      refresh(nextQuery)
    }
    state.applyFilterQuery = applyFilterQuery

    function renderActiveFilterBar() {
      var activeCfg = tabs && typeof tabs.activeFilterConfig === 'function' ? tabs.activeFilterConfig() : null
      var barElements = activeCfg && Array.isArray(activeCfg.elements) ? activeCfg.elements : lastVisibleElements
      var barModels =
        activeCfg && Array.isArray(activeCfg.models)
          ? activeCfg.models
          : Array.isArray(lastRailModels)
            ? lastRailModels
            : meta && Array.isArray(meta.models)
              ? meta.models
              : []
      var barState = Object.assign({}, state, {
        elements: barElements,
        meta: Object.assign({}, state.meta, { models: barModels }),
      })
      var matched = activeSearchQuery
        ? filterElements(barElements, activeSearchQuery, lastFilterCtx).length
        : barElements.length
      renderFilterBar(
        active,
        barState,
        applyFilterQuery,
        activeSearchQuery,
        sortState,
        function (nextKey, nextDir) {
          if (nextKey === null) {
            sortState.key = ''
            sortState.dir = 'asc'
          } else {
            sortState.key = nextKey
            if (nextDir) sortState.dir = nextDir
            else if (!sortState.dir) sortState.dir = 'asc'
          }
          refresh(activeSearchQuery)
        },
        {
          allElements: elements,
          refs: refs,
          filterCtx: lastFilterCtx,
          totalCount: barElements.length,
          matchedCount: matched,
          scope: activeCfg && activeCfg.scope ? activeCfg.scope : null,
          promote: activeCfg && Array.isArray(activeCfg.promote) ? activeCfg.promote : [],
          sortable: activeCfg ? activeCfg.sortable !== false : true,
          hierarchy: activeCfg && activeCfg.hierarchy ? activeCfg.hierarchy : null,
          activeTab: tabs && typeof tabs.current === 'function' ? tabs.current() : '',
          onHierarchyChange: function () {
            refresh(activeSearchQuery)
          },
        },
      )
    }

    var tabs = mountTabs(active, {
      getQuery: function () {
        return activeSearchQuery
      },
      getSort: function () {
        return { key: sortState.key || '', dir: sortState.dir || 'asc' }
      },
      getFilterCtx: function () {
        return lastFilterCtx
      },
      setQuery: applyFilterQuery,
      onFilterConfigChange: function () {
        renderActiveFilterBar()
      },
      getFilteredElements: function () {
        return lastFilteredElements
      },
      registry: registry,

      getController: function () {
        return state.controller
      },
      subscribe: subscribeDrafts,
      onDraftsChanged: refreshDraftCounts,
      config: config,
      schema: schema,
      model: model,
      meta: meta,
      viewData: viewData,
      state: state,
      onRefresh: function () {
        refresh(activeSearchQuery)
      },
    })

    if (tabs) {
      state.tabs = tabs
      cleanups.push(tabs.destroy)
    }
    renderNavbarIdentity(active, meta)
    mountNavbarActions(active, state)
    active.__nnConsoleState = state
    activeState = state
    refresh(initialQuery, !!(tabs && tabs.hashTab()))

    if (uiState && uiState.activeTab && tabs) {
      var hasHashTab =
        typeof active.location !== 'undefined' && active.location && active.location.hash
          ? parseViewHash(active.location.hash).tab
          : ''
      if (!hasHashTab && typeof tabs.select === 'function') {
        tabs.select(uiState.activeTab)
      }
    }

    // C3: the controller builds the toggle into the (now rendered) banner and
    // listens for nn:rendered; created after the first paint so the banner
    // rebuild does not drop the toggle.
    // (C): create the controller whenever the domain is proposable OR exportable; it
    // gates its own decorations. Without this, a proposable domain without an export
    // surface would get no edit anchors at all.
    if (
      hasNeed(config, 'feedback-export') ||
      !!(meta && typeof meta.modelId === 'string' && meta.modelId.trim() && elements.length > 0)
    ) {
      state.controller = Review.createReviewController(active, {
        meta: meta,
        elements: elements,
        // The runs the payload holds: drafts the agent already imported are dropped on load.
        runs: payloadRunsOf(model),
        sheetForElement: function (element) {
          return elementSheetMount(active, element, incomingRelationsMap(elements))
        },
        needs: config.needs,
        store: state.store,
        schema: schema,
        referenceIndex: referenceIndex,
        getReviewer: getReviewerName,
        copyText: function (text) {
          return copyTextToClipboard(active, text)
        },
        userOf: userNamed,
        renderAvatar: renderAvatar,
        stewardsOf: function (element) {
          return stewardsOf(element, consoleUsers, consoleElements)
        },
        onDraftsChanged: refreshDraftCounts,
        // Change C: clicking a change's evidence opens the in-domain unit it points
        // at, or the citation dialog when it is an external file.
        onEvidence: function (citeData) {
          var entry = citeData && citeData.entry ? citeData.entry : null
          var ev = String(
            entry
              ? entry.path || ''
              : typeof citeData === 'string'
                ? citeData
                : (citeData && citeData.value) || '',
          ).trim()
          var at = ev.indexOf('@')
          var target = at === -1 ? ev : ev.slice(0, at)
          var list = Array.isArray(elements) ? elements : []
          var match = null
          if (target) {
            for (var i = 0; i < list.length; i++) {
              var cand = list[i]
              if (
                cand &&
                (cand.modelFile === target ||
                  cand.modelId === target ||
                  cand.canonicalUnit === target)
              ) {
                match = cand
                break
              }
            }
          }
          if (match) {
            focusElementCard(active, match.id)
            return
          }
          renderCitationDialog(active, 'evidence', [
            entry || UI.citationOfEvidence(ev, 'evidence'),
          ])
        },
      })
    }

    // DQ6 facts for the info panel: only what the runtime actually knows. Never
    // fabricated: if a count is not available, the row is omitted.
    function unitFacts(desc) {
      var facts = {}
      if (!desc) return facts
      var list = Array.isArray(elements) ? elements : []
      var kind = desc.kind
      if (kind === 'concept' || kind === 'section') {
        var used = list.filter(function (el) {
          return el && String(el.concept || '') === String(desc.label || '')
        }).length
        if (used) facts['Used by'] = plural(used, 'element')
      } else if (kind === 'field') {
        var withField = list.filter(function (el) {
          return el && el.fields && el.fields[desc.label] != null
        }).length
        if (withField) facts['Used by'] = plural(withField, 'element')
      } else if (kind === 'document') {
        facts['Elements'] = String(
          list.filter(function (el) {
            return el && String(el.modelId || (meta && meta.modelId) || '') === desc.address
          }).length,
        )
      } else if (kind === 'domain') {
        var documents = summaryModels(meta).length
        if (documents > 1) facts['Documents'] = String(documents)
      } else if (kind === 'matrix') {
        var defs = schema && Array.isArray(schema.matrices) ? schema.matrices : []
        var mdef = defs.filter(function (m) {
          return m && String(m.name || '') === String(desc.label || '')
        })[0]
        if (mdef) {
          var rows = Array.isArray(mdef.rows) ? mdef.rows.length : 0
          var cols = Array.isArray(mdef.cols) ? mdef.cols.length : 0
          if (rows && cols) facts['Cells'] = String(rows * cols)
        }
      }
      return facts
    }

    // The changes the payload records against a unit, as changesets ChangeHistory reads;
    // null for a unit kind the ledger cannot address (a matrix, a source).
    function unitChanges(desc) {
      var label = String(desc.label || '')
      var ledger = model && Array.isArray(model.changes) ? model.changes : []
      if (desc.kind === 'domain') return ledger
      if (desc.kind === 'document') {
        return ledger.map(function (cs) {
          return Object.assign({}, cs, {
            changes: ((cs && cs.changes) || []).filter(function (c) {
              return modelKey(String((c && c.target) || '').split('@')[0]) === modelKey(desc.address)
            }),
          })
        })
      }
      if (desc.kind !== 'concept' && desc.kind !== 'section' && desc.kind !== 'field') return null
      // A field address ends in `@concept:<slug>&<field>`; its label is the field name.
      var conceptSlug = String(desc.address || '').split('@concept:')[1]
      if (desc.kind === 'field') conceptSlug = String(conceptSlug || '').split('&')[0]
      var entries = []
      ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
        if (!e || !Array.isArray(e.history)) return
        var wanted = conceptSlug || slugify(label)
        if (slugify(e.concept) !== wanted) return
        e.history.forEach(function (entry) {
          var field = String((entry && (entry.field || String(entry.target || '').split('&')[1])) || '')
          if (desc.kind !== 'field' || field === label) entries.push(entry)
        })
      })
      return [{ changes: entries }]
    }

    // Ku actions are delegated once per document, never per component.
    if (UI && typeof UI.createKu === 'function' && !state.kuDelegation) {
      state.kuDelegation = UI.createKu({
        doc: active,
        onAction: function (action, descriptor) {
          if (action === 'reveal') {
            revealUnit(descriptor)
            return
          }
          var handled = false
          var ctrl = state.controller
          if (ctrl && typeof ctrl.handleKuAction === 'function') {
            handled = ctrl.handleKuAction(action === 'changes' ? 'info' : action, descriptor)
          }
          if (!handled && (action === 'info' || action === 'changes')) {
            var withFacts = Object.assign({}, descriptor, {
              facts: Object.assign(
                {},
                (descriptor && descriptor.facts) || {},
                unitFacts(descriptor),
              ),
            })
            var panel = UI.KuInfoPanel(withFacts, {
              changes: unitChanges(withFacts) || undefined,
              historyOmitted: !!(meta && meta.changesOmitted),
              onReveal: function () {
                revealUnit(descriptor)
              },
            })
            if (active.body) active.body.appendChild(panel)
            if (panel && typeof panel.showModal === 'function') panel.showModal()
            else if (panel) panel.setAttribute('open', 'true')
          }
        },
      })
    }

    // The first view mounts here, after the initial search had its say.
    if (tabs) tabs.activateInitial()

    if (hasNeed(config, 'document-view')) {
      var hasProcTab = !!(
        tabs &&
        Array.isArray(tabs.tabs) &&
        tabs.tabs.some(function (t) {
          return t && t.id === 'procedure'
        })
      )
      var docElements = hasProcTab
        ? Array.isArray(elements)
          ? elements.filter(function (e) {
              return !e || e.concept !== 'Work'
            })
          : []
        : elements
      renderDocumentView(
        active,
        docElements,
        concepts,
        (meta && (meta.modelId || meta.model)) || '',
      )
    }
    renderMatrices(active, matrices, concepts, (meta && (meta.modelId || meta.model)) || '')
    // Files lives in Navigator; only a standalone Files console keeps its own panel.
    if (consoleScopeOf(meta) === 'files') {
      renderFilesTab(active, model && model.files, {
        elements: elements,
        changes: model && Array.isArray(model.changes) ? model.changes : [],
        onReveal: function (descriptor) {
          revealUnit(descriptor)
        },
      })
    }
    renderMetamodelView(active, schema, matrices, elements)
    renderSummaryView(active, model, schema, meta)
    renderUsersView(active, meta, model, elements, {
      drafts: state.store.drafts(),
      refs: refs,
      concepts: concepts,
      schema: schema,
      incomingById: incomingRelationsMap(elements),
      actions: cardActions,
      referenceIndex: referenceIndex,
      sortState: sortState,
    })
    renderVersionsView(active, meta)
    renderMapView(active, model, schema, meta)

    var searchBox = active.getElementById('nn-search')
    if (searchBox) {
      listen(searchBox, 'input', function (event) {
        refresh(event.target && event.target.value ? event.target.value : '', false, true)
      })
    }

    if (hasNeed(config, 'feedback-export')) {
      var exportBtn =
        active.getElementById('nn-feedback-open') || active.getElementById('nn-export-open')
      if (exportBtn && !exportBtn.getAttribute('data-nn-bound')) {
        exportBtn.setAttribute('data-nn-bound', '1')
        exportBtn.addEventListener('click', function () {
          openExportModal(active, state)
        })
      }
    }

    // "Reveal in context": navigate via the unit's canonical address in Navigator.
    function revealUnit(desc) {
      var address = String((desc && desc.address) || '')
      if (address && active.location) {
        var nextHash = '#' + address
        if (String(active.location.hash || '') === nextHash) onHash()
        else active.location.hash = nextHash
        return true
      }
      var box = active.getElementById('nn-search')
      if (box) box.value = address
      refresh(address)
      return false
    }

    function onHash() {
      if (active.defaultView) active.defaultView.dispatchEvent(new active.defaultView.Event('nn:hashchange'))
      var raw = String(active.location ? active.location.hash || '' : '').replace(/^#/, '')
      var parsed = parseViewHash(active.location ? active.location.hash : '')
      var activeCfg = tabs && typeof tabs.activeFilterConfig === 'function' ? tabs.activeFilterConfig() : null
      var isSortableHash =
        parsed.tab === 'explorer' ||
        parsed.tab === 'navigator' ||
        Boolean(activeCfg && activeCfg.sortable !== false)
      var sortChanged = isSortableHash && (parsed.sort !== sortState.key || parsed.dir !== sortState.dir)
      if (sortChanged) { sortState.key = parsed.sort; sortState.dir = parsed.dir }
      if (!scopedView && (parsed.q !== activeSearchQuery || sortChanged)) {
        // Back/forward to an entry with a different query: follow it.
        var box = active.getElementById('nn-search')
        if (box) box.value = parsed.q
        refresh(parsed.q, true)
      }
      if (!raw) return
      var target = active.getElementById(raw)
      if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView()
    }
    if (typeof active.defaultView !== 'undefined' && active.defaultView) {
      listen(active.defaultView, 'hashchange', onHash)
    } else if (typeof window !== 'undefined' && window.addEventListener) {
      listen(window, 'hashchange', onHash)
    }
    onHash()

    if (consoleScope.readOnly) applyReadOnlyControls(active)

    return {
      ok: true,
      needs: config.needs,
      elements: elements.length,
      controller: state.controller,
      registry: registry,
      state: state,
      scope: consoleScope,
    }
  }

  // Decodes the compressed nn-model slot, then runs the synchronous boot. A browser
  // without DecompressionStream (or a corrupt slot) gets a visible message, never a
  // blank page.
  function decodeAndBoot(doc) {
    return decodeModelSlot(doc)
      .then(function (modelText) {
        return boot(doc, { modelText: modelText })
      })
      .catch(function (err) {
        showBootError(doc, err)
        if (typeof console !== 'undefined' && console.warn)
          console.warn('nn-console boot failed', err)
        return { ok: false, reason: 'boot-failed', error: err }
      })
  }

  // The self-boot of this page, once autoBoot started it: resolves to the boot result.
  var autoBooted = null
  function whenBooted() {
    return autoBooted || Promise.resolve(null)
  }

  function autoBoot() {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.__innfoNoAutoBoot) return
      if (typeof document === 'undefined' || !document.getElementById) return
      if (
        document.documentElement &&
        document.documentElement.getAttribute('data-nn-console-booted') === 'true'
      )
        return
      if (!document.getElementById('nn-config')) return
      if (document.documentElement) {
        document.documentElement.setAttribute('data-nn-console-booted', 'true')
      }
      if (document.readyState === 'loading') {
        autoBooted = new Promise(function (resolve) {
          document.addEventListener('DOMContentLoaded', function () {
            resolve(decodeAndBoot(document))
          })
        })
      } else {
        autoBooted = decodeAndBoot(document)
      }
    } catch (err) {
      if (typeof console !== 'undefined' && console.warn)
        console.warn('nn-console boot failed', err)
    }
  }

  autoBoot()

  var PUBLIC_API = {
    version: CONSOLE_VERSION,
    CONSOLE_VERSION: CONSOLE_VERSION,
    REVIEWER_STORAGE_KEY: REVIEWER_STORAGE_KEY,
    ITEM_KINDS: ITEM_KINDS,
    slugify: slugify,
    slugifyReviewer: slugifyReviewer,
    changesetStampOf: changesetStampOf,
    hmacSha256Hex: hmacSha256Hex,
    sha256Hex: sha256Hex,
    consoleIdentityOf: consoleIdentityOf,
    consoleChangesetPayload: consoleChangesetPayload,
    consoleScopeMeta: consoleScopeMeta,
    draftStoreId: draftStoreId,
    getReviewerName: getReviewerName,
    setReviewerName: setReviewerName,
    usersOf: usersOf,
    userNamed: userNamed,
    renderAvatar: renderAvatar,
    stewardsOf: stewardsOf,
    stewardsOfAddress: stewardsOfAddress,
    parseConfig: parseConfig,
    hasNeed: hasNeed,
    parseSlots: parseSlots,
    decodeModelText: decodeModelText,
    encodeModelText: encodeModelText,
    decodeModelSlot: decodeModelSlot,
    decodeAndBoot: decodeAndBoot,
    whenBooted: whenBooted,
    showBootError: showBootError,
    resolveElementId: resolveElementId,
    filterElements: filterElements,
    buildRefsByName: buildRefsByName,
    renderRefDialog: renderRefDialog,
    renderCitationDialog: renderCitationDialog,
    renderBanner: renderBanner,
    renderNavbarIdentity: renderNavbarIdentity,
    safeSourceHref: safeSourceHref,
    parseOriginSlot: parseOriginSlot,
    copyBadgeText: copyBadgeText,
    draftStoreKey: draftStoreKey,
    openedElsewhere: openedElsewhere,
    renderFilterBar: renderFilterBar,
    renderErrors: renderErrors,
    mountElementTable: mountElementTable,
    parseViewHash: parseViewHash,
    buildViewHash: buildViewHash,
    mountElementBadges: mountElementBadges,
    mountElementMiniCards: mountElementMiniCards,
    mountElementCards: mountElementCards,
    renderExplorerToolbar: renderExplorerToolbar,
    sortElements: sortElements,
    sortTableElements: sortTableElements,
    renderMediaDialog: renderMediaDialog,
    renderFieldDetailDialog: renderFieldDetailDialog,
    renderMetamodelView: renderMetamodelView,
    incomingRelationsMap: incomingRelationsMap,
    renderDocument: renderDocument,
    renderDocumentView: renderDocumentView,
    buildTree: buildTree,
    resolveParentId: resolveParentId,
    resolveAxisParent: resolveAxisParent,
    inferHierarchyAxes: inferHierarchyAxes,
    chainOf: chainOf,
    compileChartSeries: compileChartSeries,
    monthAxis: monthAxis,
    renderChart: renderChart,
    renderGraph: renderGraph,
    renderCharts: renderCharts,
    renderTimelineGrid: renderTimelineGrid,
    createViewRegistry: createViewRegistry,
    createSheetRegistry: createSheetRegistry,
    registerSheet: defaultSheetRegistry.register,
    sheetRegistrar: defaultSheetRegistry.registrar,
    defaultSheetRegistry: defaultSheetRegistry,
    elementSheetMount: elementSheetMount,
    modelSheetMount: modelSheetMount,
    registerView: defaultViewRegistry.register,
    viewRegistrar: defaultViewRegistry.registrar,
    mountTabs: mountTabs,
    updateTabBadges: updateTabBadges,
    renderReviewTab: renderReviewTab,
    focusElementCard: focusElementCard,
    openInNavigator: openInNavigator,
    formatNavigatorHash: formatNavigatorHash,
    ensureFeedbackUi: ensureFeedbackUi,
    composeExport: composeExport,
    composeSavedExport: composeSavedExport,
    exportStateOf: exportStateOf,
    composeChangesetExport: composeChangesetExport,
    verdictDraft: verdictDraft,
    downloadChangesetExport: downloadChangesetExport,
    copyChangesetPrompt: copyChangesetPrompt,
    openExportReview: openExportModal,
    composePendingChangeset: composePendingChangeset,
    copyPendingChangeset: copyPendingChangeset,
    downloadPendingChangeset: downloadPendingChangeset,
    copyTextToClipboard: copyTextToClipboard,
    saveSnapshot: saveSnapshot,
    sendPending: sendPending,
    changeGroupsOf: changeGroupsOf,
    saveChangesToDomain: saveChangesToDomain,
    reloadFromDisk: reloadFromDisk,
    buildFolderPanel: buildFolderPanel,
    savedChangesTexts: savedChangesTexts,
    exportMenuItemsOf: exportMenuItemsOf,
    // What the one Send action would carry right now: counts, label, and one line per
    // item. A host shell (and the run banner) reads it instead of re-deriving the split.
    pendingSummary: function () {
      var doc = typeof document !== 'undefined' ? document : null
      return pendingSummaryOf((doc && doc.__nnConsoleState) || activeState || {})
    },
    // The same summary for a caller that already holds the drafts (a scoped view has no
    // console state of its own): the label and the preview lines stay identical.
    summarizePending: function (drafts) {
      var list = Array.isArray(drafts) ? drafts : []
      return pendingSummaryOf({
        store: {
          drafts: function () {
            return list
          },
        },
      })
    },
    copyAgentPrompt: copyAgentPrompt,
    composeAgentPrompt: composeAgentPrompt,
    mountNavbarActions: mountNavbarActions,
    boot: boot,
    fieldDefOf: fieldDefOf,
    resolveKnowledgeModel: resolveKnowledgeModel,
  }

  return PUBLIC_API
})
