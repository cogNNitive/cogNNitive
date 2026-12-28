  function builtinViews(doc, config, model, meta, shell, schema) {
    var views = []
    // Files sits after the knowledge/changes band and only exists when the
    // payload carries a precomputed inventory.
    var filesPayload = model && model.files
    var hasFiles =
      !!filesPayload &&
      ((Array.isArray(filesPayload.inventory) && filesPayload.inventory.length > 0) ||
        (Array.isArray(filesPayload.origins) && filesPayload.origins.length > 0))
    var scoped = consoleScopeOf(meta)
    // A standalone --view artifact mounts that view alone.
    if (scoped) {
      if (scoped === 'files' && hasFiles) {
        views.push({
          id: 'files',
          title: 'Files',
          icon: 'folder',
          order: 25,
          tone: 'core',
          panelId: 'nn-tab-files',
        })
      }
      return views
    }
    views.push({
      id: 'navigator',
      title: 'Navigator',
      icon: 'compass',
      order: 18,
      tone: 'core',
      panelId: 'nn-tab-navigator',
      external: true,
      source: 'built-in',
      mount: mountUnifiedExplorer,
    })
    if (summaryModels(meta).length > 0) {
      views.push({
        id: 'domain',
        title: 'Domain',
        icon: 'layout',
        order: 5,
        tone: 'core',
        panelId: 'nn-tab-domain',
      })
      views.push({
        id: 'alerts',
        title: 'Alerts',
        icon: 'alerts',
        order: 6,
        tone: 'core',
        panelId: 'nn-tab-alerts',
        external: true,
        source: 'built-in',
        mount: mountAlerts,
      })
    }
    if (summaryModels(meta).length > 0) {
      views.push({
        id: 'users',
        title: 'Users',
        icon: 'user',
        order: 49,
        tone: 'core',
        panelId: 'nn-tab-users',
      })
    }
    if (meta && meta.versions && typeof meta.versions === 'object') {
      views.push({
        id: 'versions',
        title: 'Versions',
        icon: 'milestone',
        order: 50,
        tone: 'core',
        panelId: 'nn-tab-versions',
      })
    }
    if (
      summaryModels(meta).length > 0 &&
      Array.isArray(model && model.elements) &&
      model.elements.length > 0
    ) {
      views.push({
        id: 'map',
        title: 'Map',
        icon: 'network',
        order: 15,
        tone: 'core',
        panelId: 'nn-tab-map',
      })
    }
    if (schema && Array.isArray(schema.concepts) && schema.concepts.length) {
      views.push({
        id: 'metamodel',
        title: 'Schema',
        icon: 'boxes',
        order: 10,
        tone: 'core',
        panelId: 'nn-tab-metamodel',
      })
    }
    return views
  }

  function renderViewErrors(doc, errors, nav) {
    var host = doc.getElementById('nn-view-errors')
    if (!errors.length) {
      if (host && host.parentNode) host.parentNode.removeChild(host)
      return
    }
    if (!host) {
      host = el('div', 'nn-view-errors alert alert-error text-sm mb-3')
      host.id = 'nn-view-errors'
      host.setAttribute('role', 'alert')
      nav.parentNode.insertBefore(host, nav)
    }
    host.innerHTML = ''
    errors.forEach(function (e) {
      host.appendChild(el('p', null, e.reason + ' [' + e.sources.join(' | ') + ']'))
    })
  }

  /* The hash carries the active tab and the search query together:
     "#<tab>&q=<encoded query>", "#<tab>", "#q=<encoded query>", or "#<address>[?<params>]". */
  function parseViewHash(hash) {
    var addrRoute = parseAddressHash(hash)
    if (addrRoute) {
      return {
        tab: 'navigator',
        address: addrRoute.address,
        q: addrRoute.params.get('q') || '',
        ...(addrRoute.params.has('path') ? { path: addrRoute.params.get('path') || '' } : {}),
        sort: addrRoute.params.get('sort') || '',
        dir: addrRoute.params.get('dir') === 'desc' ? 'desc' : 'asc',
      }
    }
    var out = { tab: '', q: '' }
    var raw = String(hash || '').replace(/^#/, '')
    var qIdx = raw.indexOf('?')
    var head = qIdx === -1 ? raw : raw.slice(0, qIdx)
    var afterQ = qIdx === -1 ? '' : raw.slice(qIdx + 1)
    var parts = head.split('&')
    if (parts[0] && parts[0].indexOf('=') === -1) out.tab = parts.shift()
    var combined = [parts.join('&'), afterQ].filter(Boolean).join('&')
    var params = new URLSearchParams(combined)
    out.q = params.get('q') || ''
    if (params.has('path')) out.path = params.get('path') || ''
    out.sort = params.get('sort') || ''
    out.dir = params.get('dir') === 'desc' ? 'desc' : 'asc'
    out.g = params.get('g') || ''
    out.hasG = params.has('g')
    return out
  }

  function buildViewHash(tab, query, previousHash, updates) {
    var addrRoute = parseAddressHash(previousHash)
    if (addrRoute && (!tab || tab === 'navigator')) {
      var nextParams = new URLSearchParams(addrRoute.params.toString())
      Object.keys(updates || {}).forEach(function (key) {
        if (updates[key]) nextParams.set(key, updates[key])
        else nextParams.delete(key)
      })
      if (query) nextParams.set('q', query)
      else nextParams.delete('q')
      var qEntries = []
      nextParams.forEach(function (val, key) {
        qEntries.push([key, val])
      })
      var qs = formatQueryString(qEntries)
      return '#' + addrRoute.address + (qs ? '?' + qs : '')
    }
    var parts = []
    if (tab) parts.push(tab)
    var raw = String(previousHash || '').replace(/^#/, '').split('&')
    var previousTab = raw[0] && raw[0].indexOf('=') === -1 ? raw.shift() : ''
    var params = new URLSearchParams(previousTab === tab ? raw.join('&') : '')
    Object.keys(updates || {}).forEach(function (key) {
      if (updates[key]) params.set(key, updates[key])
      else params.delete(key)
    })
    if (query) params.set('q', query)
    else params.delete('q')
    var encoded = params.toString().replace(/\+/g, '%20')
    if (encoded) parts.push(encoded)
    return parts.length ? '#' + parts.join('&') : ''
  }

  // Builds the tabs once from built-ins plus registered views. Panels are
  // created here; a registered view's mount runs on first activation only.
  function mountTabs(doc, opts) {
    var registry = opts.registry || defaultViewRegistry
    var shell = ensureTabShell(doc, opts.model)
    if (!shell) return null
    var nav = shell.nav
    var tabs = builtinViews(doc, opts.config, opts.model, opts.meta, shell, opts.schema)
    // Problems found while mounting belong to this boot; the registry only
    // keeps registration errors, so booting again never duplicates notices.
    var bootErrors = []
    function report(id, sources, reason) {
      bootErrors.push({ id: id, sources: sources, reason: reason })
    }
    var scopedView = consoleScopeOf(opts.meta)
    // The Knowledge panel is retired with its tab: Navigator is the one place elements are
    // browsed, so the shell's old explorer panel never stays on screen beside it.
    if (shell.explorer) {
      shell.explorer.classList.remove('active')
      if (shell.explorer.parentNode) shell.explorer.parentNode.removeChild(shell.explorer)
    }
    registry.list().forEach(function (v) {
      if (scopedView && v.id !== scopedView) return
      if (
        !scopedView &&
        (v.standaloneOnly ||
          v.deliveryOnly ||
          (v.kind === 'readonly' && v.id.endsWith('-delivery')))
      )
        return
      var clash = tabs.filter(function (t) {
        return t.id === v.id
      })[0]
      var panelId = 'nn-tab-' + v.id
      var existing = doc.getElementById(panelId)
      if (clash) {
        report(
          v.id,
          [clash.id + ' (built-in)', v.source],
          'view "' + v.id + '": duplicate id (a built-in tab already uses it)',
        )
      } else if (existing && existing.getAttribute('data-nn-view') !== v.id) {
        // The panel belongs to the shell or a built-in tab; never mount into it.
        report(
          v.id,
          [v.source],
          'view "' +
            v.id +
            '": panel #' +
            panelId +
            ' already exists and is not owned by this view',
        )
      } else {
        var isBlueprint = /bluepriNN?ts[\\/]/.test(String(v.source || ''))
        // The procedures blueprint view is promoted into the core band, right
        // after Matrices, and reads "Procedures" in the header.
        var isProcedure = v.id === 'procedure'
        tabs.push(
          Object.assign({}, v, {
            panelId: 'nn-tab-' + v.id,
            external: true,
            tone: isProcedure ? 'core' : isBlueprint ? 'blueprint' : 'custom',
            order: isProcedure ? 40 : v.order,
            title: isProcedure ? 'Procedures' : v.title,
          }),
        )
      }
    })
    // Band order is fixed: core (Domain · Knowledge · Matrices · Procedures) →
    // blueprint views → domain custom views; `order` only breaks ties in a band.
    var TONE_RANK = { core: 0, blueprint: 1, custom: 2 }
    tabs.sort(function (a, b) {
      var ra = TONE_RANK[a.tone] == null ? 2 : TONE_RANK[a.tone]
      var rb = TONE_RANK[b.tone] == null ? 2 : TONE_RANK[b.tone]
      return ra - rb || a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    })
    // Change B: the bespoke `Changes` tab is retired — the `changes` collection now
    // surfaces as an ordinary model (one unit per Change). The shell's review panel
    // still hosts the changeset bar; it is no longer a tab.

    tabs.forEach(function (t) {
      if (t.id === 'explorer' || t.id === 'review') return
      if (doc.getElementById(t.panelId) || !shell.main) return
      var panel = el('div', 'nn-tab-panel')
      panel.id = t.panelId
      if (t.external) panel.setAttribute('data-nn-view', t.id)
      shell.main.insertBefore(panel, shell.review)
    })

    // A view group is one top-level button whose children are shown in a sub-tab strip.
    // A view belongs to a group when its id appears in that group's list after the first
    // entry, which is the group's own view (its "Overview" / "Elements" sub-tab).
    // Without the group's own view, its children stay top-level.
    var VIEW_GROUPS = [
      {
        id: 'domain',
        owner: 'domain',
        subviews: DOMAIN_SUBVIEWS,
        ownerTitle: 'Overview',
        aria: 'Domain views',
        css: 'nn-domain-subtabs',
        navId: 'nn-domain-subtabs',
      },
      {
        id: 'explorer',
        owner: 'explorer',
        subviews: KNOWLEDGE_SUBVIEWS,
        ownerTitle: 'Elements',
        aria: 'Knowledge views',
        css: 'nn-knowledge-subtabs',
        navId: 'nn-knowledge-subtabs',
      },
    ]
    var hasId = function (id) {
      return tabs.some(function (t) {
        return t.id === id
      })
    }
    VIEW_GROUPS.forEach(function (g) {
      g.active = hasId(g.owner)
    })
    var inGroup = function (id) {
      return VIEW_GROUPS.some(function (g) {
        return g.active && g.subviews.indexOf(id) > 0
      })
    }
    var subnavs = {}
    VIEW_GROUPS.forEach(function (g) {
      var old = doc.getElementById(g.navId)
      if (old && old.parentNode) old.parentNode.removeChild(old)
    })

    function tabButton(t, title, extraClass) {
      var btn = el(
        'button',
        'nn-view-tab tab flex items-center gap-2' + (extraClass ? ' ' + extraClass : ''),
      )
      btn.setAttribute('type', 'button')
      btn.dataset.tab = t.id
      btn.classList.add('tone-' + (t.tone || 'custom'))
      var label = el('span', null, title)
      btn.innerHTML = UI.icon(TAB_ICONS[t.icon] || t.icon, 15)
      btn.appendChild(label)
      btn.addEventListener('click', function () {
        select(t.id, false)
      })
      return btn
    }

    nav.innerHTML = ''
    nav.style.display = 'flex'
    nav.className = 'nn-view-tabs gap-1 mb-4 inline-flex'
    tabs.forEach(function (t) {
      if (t.id === 'review' || t.id === 'changes') return
      if (inGroup(t.id)) return
      nav.appendChild(tabButton(t, t.title))
    })
    VIEW_GROUPS.forEach(function (g) {
      if (!g.active) return
      var grouped = g.subviews
        .map(function (id) {
          return tabs.filter(function (t) {
            return t.id === id
          })[0]
        })
        .filter(Boolean)
      if (grouped.length < 2) return
      var strip = el('nav', g.css + ' tabs tabs-bordered gap-1 mb-3')
      strip.id = g.navId
      strip.setAttribute('aria-label', g.aria)
      strip.style.display = 'none'
      grouped.forEach(function (t) {
        strip.appendChild(tabButton(t, t.id === g.owner ? g.ownerTitle : t.title, 'nn-view-subtab'))
      })
      subnavs[g.owner] = strip
      // Above the group's own content, not in the header next to the main tabs.
      var firstPanel = shell.main && shell.main.querySelector('.nn-tab-panel')
      if (firstPanel) shell.main.insertBefore(strip, firstPanel)
      else nav.parentNode.insertBefore(strip, nav.nextSibling)
    })

    updateTabBadges(doc, opts.state)
    updateAlertBadge(doc, opts.meta)

    var current = ''
    var mounted = {}

    function showErrors() {
      renderViewErrors(doc, registry.errors().concat(bootErrors), nav)
    }

    var observers = []

    // Embedding guard. Only ctx.mountHtml may create a frame: editable views
    // share the draft store, so an embedded document could try to reach it,
    // and a readonly view is limited to the sandboxed static frame. Any
    // iframe, object, embed or frame that mountHtml did not create is removed
    // and reported with the view id.
    //
    // This is an accident guard for trusted view code (a MutationObserver
    // reacts after insertion), NOT a security boundary. Shadow roots are out
    // of scope: the observer does not see into them.
    var FRAME_TAGS = ['IFRAME', 'OBJECT', 'EMBED', 'FRAME']
    var FRAME_SELECTOR = 'iframe, object, embed, frame'
    var ownFrames = []
    function stripIframes(t, root) {
      var found = FRAME_TAGS.indexOf(root.nodeName) >= 0 ? [root] : []
      if (root.querySelectorAll)
        found = found.concat([].slice.call(root.querySelectorAll(FRAME_SELECTOR)))
      found = found.filter(function (f) {
        return ownFrames.indexOf(f) < 0
      })
      found.forEach(function (f) {
        if (f.parentNode) f.parentNode.removeChild(f)
      })
      if (found.length) {
        report(
          t.id,
          [t.source],
          'view "' +
            t.id +
            '": views must not mount iframes, objects or embeds; use ctx.mountHtml (removed)',
        )
        showErrors()
      }
    }

    // scope: the subtree watched. Editable views are watched across the whole
    // body (they hold the draft store); readonly views inside their panel.
    function guardIframes(t, scope) {
      var View = doc.defaultView
      if (!View || typeof View.MutationObserver !== 'function') return
      var observer = new View.MutationObserver(function (records) {
        // One pass per delivery. A mount can add thousands of nodes at once, so each
        // candidate is visited once, and a leaf that cannot hold a frame is skipped
        // instead of paying a querySelectorAll over its (empty) subtree.
        var candidates = []
        for (var i = 0; i < records.length; i++) {
          var added = records[i].addedNodes
          for (var j = 0; j < added.length; j++) {
            var n = added[j]
            if (n.nodeType !== 1) continue
            if (!n.firstChild && FRAME_TAGS.indexOf(n.tagName) < 0) continue
            if (scope.contains(n)) candidates.push(n)
          }
        }
        if (candidates.length === 0) return
        for (var k = 0; k < candidates.length; k++) stripIframes(t, candidates[k])
      })
      observer.observe(scope, { childList: true, subtree: true })
      observers.push(observer)
    }


    // The element sheets borrow these same facades, so a page keeps one store and one
    // changeset whichever surface mounts first.
    sheetFacadeResolver = function () {
      return sheetContextShared || editableParts({ id: 'element', source: 'element sheet' })
    }

    // The same facades for every editable view: one store, one modal slot
    // (the review controller's), one changeset. The controller exists only
    // with the feedback-export need.
    function editableParts(t) {
      function controller() {
        var c = opts.getController()
        if (!c) throw new Error('review is not enabled (feedback-export need missing)')
        return c
      }
      function anchor(a) {
        return { elementId: a.elementId, field: a.field, knowledge_id: a.knowledge_id }
      }
      return {
        store: {
          drafts: function () {
            return opts.state.store.drafts()
          },
          propose: function (p) {
            p = p && typeof p === 'object' ? p : {}
            if (ITEM_KINDS.indexOf(p.kind) < 0) {
              throw new Error(
                'cannot propose: kind must be one of ' +
                  ITEM_KINDS.join(', ') +
                  ' (got "' +
                  p.kind +
                  '")',
              )
            }
            // A run request names a procedure, not an element: it goes straight to the store,
            // which validates its contract (review.js addDraft).
            if (p.kind === 'run_start') {
              var started = opts.state.store.addDraft({
                kind: 'run_start',
                procedure: p.procedure,
                params: p.params,
                run: p.run,
                path: p.path,
                caller: p.caller,
              })
              var rc = opts.getController()
              if (rc) rc.refresh()
              else opts.onDraftsChanged()
              return started
            }
            if (p.kind === 'run_handoff') {
              var handed = opts.state.store.addDraft({
                kind: 'run_handoff',
                run: p.run,
                choice: p.choice,
              })
              var hc = opts.getController()
              if (hc) hc.refresh()
              else opts.onDraftsChanged()
              return handed
            }
            if (p.kind === 'accept_warnings') {
              var awTarget = p.target || p.knowledge_id || p.modelId
              if (!nonEmptyString(awTarget)) {
                throw new Error('cannot propose: accept_warnings needs a target model id')
              }
              if (!Array.isArray(p.codes) || p.codes.length === 0) {
                throw new Error('cannot propose: accept_warnings needs a non-empty codes array')
              }
              var awNotes = p.notes != null ? p.notes : p.comment
              if (!nonEmptyString(awNotes)) {
                throw new Error('cannot propose: accept_warnings needs notes explaining the acceptance')
              }
              var awDraft = {
                kind: 'accept_warnings',
                target: String(awTarget),
                knowledge_id: String(awTarget),
                codes: p.codes.map(String),
                notes: String(awNotes),
              }
              if (Array.isArray(p.change_ids) && p.change_ids.length > 0) {
                awDraft.change_ids = p.change_ids.map(String)
              }
              var savedAw = opts.state.store.addDraft(awDraft)
              var ac = opts.getController()
              if (ac) ac.refresh()
              else opts.onDraftsChanged()
              return savedAw
            }
            if (p.kind === 'comment' && !nonEmptyString(p.comment)) {
              throw new Error('cannot propose: a comment needs non-empty comment text')
            }
            if (p.kind === 'correction') {
              if (!nonEmptyString(p.field))
                throw new Error('cannot propose: a correction needs a field')
              if (p.proposed === undefined || p.proposed === null) {
                throw new Error('cannot propose: a correction needs a proposed value')
              }
            }
            // A verdict is a gate decision, not a field write: it names the gate, its
            // outcome and the content hash the reviewer saw (never computed here).
            if (p.kind === 'verdict') {
              if (!nonEmptyString(p.gate)) throw new Error('cannot propose: a verdict needs a gate')
              if (p.verdict !== 'approved' && p.verdict !== 'needs-change') {
                throw new Error('cannot propose: a verdict must be approved or needs-change')
              }
              if (!/^[0-9a-f]{64}$/.test(String(p.reviewed_hash || ''))) {
                throw new Error(
                  'cannot propose: a verdict needs the 64-hex reviewed_hash of the content it reviews',
                )
              }
              if (p.verdict === 'needs-change' && !nonEmptyString(p.notes)) {
                throw new Error('cannot propose: needs-change needs a reason')
              }
              if (
                p.plan_hash !== undefined &&
                p.plan_hash !== null &&
                p.plan_hash !== '' &&
                !/^[0-9a-f]{64}$/.test(String(p.plan_hash))
              ) {
                throw new Error('cannot propose: plan_hash must be 64 hex characters')
              }
            }
            var payload = { kind: p.kind, proposed: p.proposed, comment: p.comment }
            // A `new` draft names what it creates: review.js cannot look it up in the
            // model, because the instance does not exist yet.
            if (p.kind === 'new') {
              if (p.concept) payload.concept = p.concept
              if (p.element) payload.element = p.element
              if (p.element_slug) payload.element_slug = p.element_slug
            }
            if (p.kind === 'verdict') {
              payload.gate = p.gate
              payload.verdict = p.verdict
              payload.reviewed_hash = p.reviewed_hash
              payload.notes = p.notes
              if (p.plan_hash) payload.plan_hash = p.plan_hash
            }
            if (p.kind === 'correction') {
              // Same source the modal path uses (kuModalTarget): name and
              // description live on the element. Media paths in fields may be
              // rebased for display; preconditions must use the document value.
              var src = (opts.state.elements || []).filter(function (e) {
                return e && e.id === p.elementId
              })[0]
              if (src) {
                payload.field = p.field
                payload.original =
                  p.field === 'name'
                    ? src.name
                    : p.field === 'description'
                      ? src.description
                      : src.rawFields &&
                          Object.prototype.hasOwnProperty.call(src.rawFields, p.field)
                        ? src.rawFields[p.field]
                        : src.fields
                          ? src.fields[p.field]
                          : undefined
              }
            }
            var saved = controller().propose(anchor(p), payload)
            if (!saved) {
              // A `new` draft supplies its own concept and element; anything else targets
              // an element the console must already hold.
              throw new Error(
                p.kind === 'new'
                  ? 'cannot propose: a new element needs `concept` and `element`'
                  : 'cannot propose: unknown element "' + p.elementId + '"',
              )
            }
            return saved
          },
          remove: function (id) {
            opts.state.store.removeDraft(id)
            var c = opts.getController()
            if (c) c.refresh()
            else opts.onDraftsChanged()
          },
          onChange: function (fn) {
            return opts.subscribe(fn, function (err) {
              report(
                t.id,
                [t.source],
                'view "' +
                  t.id +
                  '": onChange listener failed: ' +
                  String(err && err.message ? err.message : err),
              )
              showErrors()
            })
          },
        },
        changeset: {
          count: function () {
            return opts.state.store.drafts().length
          },
          compose: function (identifier) {
            return composeExport(opts.state, identifier)
          },
          openExport: function () {
            openExportModal(doc, opts.state)
          },
        },
        // The review controller owns the modal slot; a sheet uses it through here, so the
        // page never grows a second dialog.
        openModal: function (title, modalOpts) {
          return controller().openModal(title, modalOpts)
        },
      }
    }

    // Static HTML only: an opaque-origin sandbox without scripts, forms or
    // top navigation, and a CSP that keeps the document offline.
    function mountHtml(panel, html) {
      var frame = el('iframe')
      frame.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox')
      frame.setAttribute('referrerpolicy', 'no-referrer')
      frame.setAttribute('srcdoc', VIEW_CSP_META + String(html))
      ;[].slice.call(panel.querySelectorAll('iframe')).forEach(function (f) {
        f.parentNode.removeChild(f)
      })
      ownFrames = ownFrames.filter(function (f) {
        return f.parentNode
      })
      ownFrames.push(frame)
      panel.appendChild(frame)
      // No handle is returned: the view never holds the live frame.
    }

    function mountView(t) {
      var panel = doc.getElementById(t.panelId)
      if (!panel) {
        mounted[t.id] = { api: {}, failed: true }
        report(t.id, [t.source], 'view "' + t.id + '": no panel #' + t.panelId + ' to mount into')
        showErrors()
        return
      }
      panel.innerHTML = ''
      var editable = t.kind !== 'readonly'
      // A built-in view holds no draft store of its own to protect, so the guard that
      // watches the whole body for editable views stays on registered views; a built-in
      // one only answers for its own panel.
      var scope = editable && t.source !== 'built-in' ? doc.body || panel : panel
      guardIframes(t, scope)
      try {
        var filterListeners = []
        var ctx = {
          id: t.id,
          container: panel,
          doc: doc,
          ui: UI,
          // The exporter's per-view facts (decision A12): `ctx.viewData` is this view's
          // entry, `ctx.payload.viewData` the whole map keyed by view id.
          viewData: (opts.viewData && opts.viewData[t.id]) || {},
          payload: {
            schema: opts.schema,
            model: opts.model,
            meta: opts.meta,
            models: Array.isArray(opts.meta && opts.meta.models) ? opts.meta.models : [],
            viewData: opts.viewData || {},
          },
        }
        // Shared with the element sheets: one store, one changeset, whichever asks first.
        sheetContextShared = editableParts(t)
        if (editable) {
          Object.assign(ctx, sheetContextShared)
          ctx.filter = {
            getQuery: function () {
              return typeof opts.getQuery === 'function' ? opts.getQuery() : ''
            },
            getSort: function () {
              return typeof opts.getSort === 'function' ? opts.getSort() : { key: '', dir: 'asc' }
            },
            getHierarchy: function () {
              return parseViewHash(doc.location ? doc.location.hash : '').g || ''
            },
            getElements: function () {
              var m = mounted[t.id]
              if (m && m.filterConfig && Array.isArray(m.filterConfig.elements)) {
                var q = typeof opts.getQuery === 'function' ? opts.getQuery() : ''
                var fCtx = typeof opts.getFilterCtx === 'function' ? opts.getFilterCtx() : { schema: opts.schema }
                return filterElements(m.filterConfig.elements, q, fCtx)
              }
              return typeof opts.getFilteredElements === 'function'
                ? opts.getFilteredElements()
                : opts.model && opts.model.elements
                  ? opts.model.elements
                  : []
            },
            setQuery: function (nextQuery) {
              if (typeof opts.setQuery === 'function') opts.setQuery(nextQuery)
            },
            configure: function (cfg) {
              var entry = mounted[t.id] || { api: {}, filterListeners: filterListeners }
              mounted[t.id] = entry
              var nextCfg = Object.assign({ active: true, sortable: true }, cfg || {})
              entry.filterConfig = nextCfg
              if (current === t.id) {
                syncToolbarVisibility()
                if (typeof opts.onFilterConfigChange === 'function') opts.onFilterConfigChange(t.id)
              }
              if (typeof nextCfg.onChange === 'function') {
                var q = typeof opts.getQuery === 'function' ? opts.getQuery() : ''
                var fCtx = typeof opts.getFilterCtx === 'function' ? opts.getFilterCtx() : { schema: opts.schema }
                var baseEls = Array.isArray(nextCfg.elements)
                  ? nextCfg.elements
                  : opts.model && opts.model.elements
                    ? opts.model.elements
                    : []
                var matched = filterElements(baseEls, q, fCtx)
                var metaInfo = {
                  query: q,
                  sort: typeof opts.getSort === 'function' ? opts.getSort() : { key: '', dir: 'asc' },
                  hierarchy: parseViewHash(doc.location ? doc.location.hash : '').g || '',
                  total: baseEls.length,
                  matched: matched.length,
                }
                try {
                  nextCfg.onChange(matched, q, metaInfo)
                } catch (err) {
                  report(t.id, [t.source], 'view "' + t.id + '": filter configure onChange failed: ' + String(err && err.message ? err.message : err))
                  showErrors()
                }
              }
            },
            setScope: function (patch) {
              var entry = mounted[t.id] || { api: {}, filterListeners: filterListeners }
              mounted[t.id] = entry
              entry.filterConfig = Object.assign(
                { active: true, sortable: true },
                entry.filterConfig || {},
                patch || {},
              )
              if (current === t.id) {
                syncToolbarVisibility()
                if (typeof opts.onFilterConfigChange === 'function') opts.onFilterConfigChange(t.id)
              }
            },
            renderEmptyState: function (hostEl, universe) {
              if (!hostEl) return
              var q = typeof opts.getQuery === 'function' ? opts.getQuery() : ''
              var fCtx = typeof opts.getFilterCtx === 'function' ? opts.getFilterCtx() : { schema: opts.schema }
              mountEmptyFilterState(hostEl, universe, q, {
                onQueryChange: opts.setQuery,
                filterCtx: fCtx,
              })
            },
            onChange: function (fn) {
              if (typeof fn === 'function') {
                filterListeners.push(fn)
                return function () {
                  var idx = filterListeners.indexOf(fn)
                  if (idx >= 0) filterListeners.splice(idx, 1)
                }
              }
              return function () {}
            },
          }
        } else {
          ctx.mountHtml = function (html) {
            return mountHtml(panel, html)
          }
        }
        var preEntry = mounted[t.id] || {}
        var viewApi = t.mount(ctx) || {}
        var postEntry = mounted[t.id] || preEntry
        mounted[t.id] = {
          api: viewApi,
          filterListeners: filterListeners,
          filterConfig: postEntry.filterConfig || null,
        }
      } catch (err) {
        var msg = String(err && err.message ? err.message : err)
        mounted[t.id] = { api: {}, failed: true }
        panel.appendChild(
          el(
            'div',
            'nn-view-error alert alert-error text-sm',
            'View "' + t.id + '" failed to mount: ' + msg,
          ),
        )
        report(t.id, [t.source], 'view "' + t.id + '": mount failed: ' + msg)
        showErrors()
      }
      stripIframes(t, scope)
    }

    function hook(id, name, args) {
      var m = mounted[id]
      if (m && !m.failed && typeof m.api[name] === 'function') {
        try {
          m.api[name].apply(m.api, args || [])
        } catch (err) {
          report(
            id,
            [],
            'view "' +
              id +
              '": ' +
              name +
              ' failed: ' +
              String(err && err.message ? err.message : err),
          )
          showErrors()
        }
      }
    }

    // True when the mounted view reacts to the global filter, so the bar is its control too.
    function usesFilter(id) {
      var m = mounted[id]
      if (!m || m.failed) return false
      if (m.filterConfig) return m.filterConfig.active !== false
      return (
        (Array.isArray(m.filterListeners) && m.filterListeners.length > 0) ||
        (!!m.api && typeof m.api.onFilter === 'function')
      )
    }

    function activeFilterConfig() {
      var m = mounted[current]
      return m && !m.failed && m.filterConfig ? m.filterConfig : null
    }

    function syncToolbarVisibility() {
      if (scopedView || !doc.querySelector) return
      var toolbar = doc.querySelector('.nn-toolbar')
      if (!toolbar) return
      toolbar.style.display =
        current === 'explorer' ||
        usesFilter(current)
          ? ''
          : 'none'
    }

    function notifyFilter(filteredElements, query, metaInfo, filterCtx) {
      var currentAxis = parseViewHash(doc.location ? doc.location.hash : '').g || ''
      var baseMeta = Object.assign(
        {
          query: query,
          sort: { key: '', dir: 'asc' },
          total: filteredElements.length,
          matched: filteredElements.length,
        },
        metaInfo || {},
        { hierarchy: currentAxis },
      )
      tabs.forEach(function (t) {
        var m = mounted[t.id]
        if (m && !m.failed) {
          var tabFiltered = filteredElements
          var tabMeta = baseMeta
          if (m.filterConfig && Array.isArray(m.filterConfig.elements)) {
            tabFiltered = filterElements(m.filterConfig.elements, query, filterCtx)
            tabMeta = Object.assign({}, baseMeta, {
              total: m.filterConfig.elements.length,
              matched: tabFiltered.length,
            })
          }
          if (m.filterConfig && typeof m.filterConfig.onChange === 'function') {
            try {
              m.filterConfig.onChange(tabFiltered, query, tabMeta)
            } catch (err) {
              report(
                t.id,
                [t.source],
                'view "' +
                  t.id +
                  '": filter configure onChange failed: ' +
                  String(err && err.message ? err.message : err),
              )
              showErrors()
            }
          }
          if (m.filterListeners && m.filterListeners.length) {
            m.filterListeners.slice().forEach(function (fn) {
              try {
                fn(tabFiltered, query, tabMeta)
              } catch (err) {
                report(
                  t.id,
                  [t.source],
                  'view "' +
                    t.id +
                    '": filter listener failed: ' +
                    String(err && err.message ? err.message : err),
                )
                showErrors()
              }
            })
          }
          if (m.api && typeof m.api.onFilter === 'function') {
            try {
              m.api.onFilter(tabFiltered, query, tabMeta)
            } catch (err) {
              report(
                t.id,
                [t.source],
                'view "' +
                  t.id +
                  '": onFilter failed: ' +
                  String(err && err.message ? err.message : err),
              )
              showErrors()
            }
          }
        }
      })
    }

    function select(tabId, fromHash) {
      var next = tabs.filter(function (t) {
        return t.id === tabId
      })[0]
      if (!next || tabId === current) return
      var prev = current
      current = tabId
      // The group whose sub-tab strip is open, if any: its owner is showing, or one of
      // its sub-views is. openGroup is the owner id ('' when no strip applies).
      var openGroup = ''
      VIEW_GROUPS.forEach(function (g) {
        if (g.active && g.subviews.indexOf(tabId) >= 0) openGroup = g.owner
      })
      // Two tabs may own the same panel (Knowledge and Structure share the explorer),
      // so the lit set is decided first and applied once: toggling per tab would let
      // the later tab switch the shared panel off again.
      var litPanels = {}
      tabs.forEach(function (t) {
        if (t.id === tabId) litPanels[t.panelId] = true
      })
      tabs.forEach(function (t) {
        var btn = nav.querySelector('.nn-view-tab[data-tab="' + t.id + '"]')
        var panel = doc.getElementById(t.panelId)
        // The Domain button stays lit while one of its sub-tabs is showing.
        // A group owner stays lit while one of its sub-tabs is showing.
        var lit = t.id === tabId || (openGroup !== '' && t.id === openGroup)
        if (btn) {
          btn.classList.toggle('active', lit)
          btn.classList.toggle('tab-active', lit)
          btn.setAttribute('aria-current', lit ? 'page' : 'false')
        }
        // A sub-view lives in its group's strip, not in a strip keyed by its own id: look
        // across every strip so Schema, Structure, Files and Matrices light up too.
        Object.keys(subnavs).forEach(function (owner) {
          var sub = subnavs[owner].querySelector('.nn-view-tab[data-tab="' + t.id + '"]')
          if (!sub) return
          var on = t.id === tabId
          sub.classList.toggle('active', on)
          sub.classList.toggle('tab-active', on)
          sub.setAttribute('aria-current', on ? 'page' : 'false')
        })
        if (panel) panel.classList.toggle('active', !!litPanels[t.panelId])
      })
      // A strip is drawn only while its group owns the active view.
      VIEW_GROUPS.forEach(function (g) {
        var strip = subnavs[g.owner]
        if (!strip) return
        strip.style.display = openGroup === g.owner ? 'flex' : 'none'
      })
      var dockChangesBtn = doc.querySelector('[data-nn="dock-changes"]')
      if (dockChangesBtn) dockChangesBtn.classList.toggle('active', tabId === 'review')
      if (prev) hook(prev, 'onHide')
      if (tabId === 'review' && opts.state)
        renderReviewTab(doc, opts.state, opts.config, opts.onRefresh)
      if (next.external) {
        if (mounted[tabId]) hook(tabId, 'onShow')
        else mountView(next)
      }
      syncToolbarVisibility()
      if (typeof opts.onFilterConfigChange === 'function') opts.onFilterConfigChange(tabId)
      var nextHash = buildViewHash(tabId, opts.getQuery ? opts.getQuery() : '')
      if (!fromHash && doc.location && doc.location.hash !== nextHash) {
        try {
          doc.location.hash = nextHash
        } catch {
          // ignore navigation errors in iframe or file://
        }
      }
    }

    function tabFromHash() {
      var hashStr = doc.location ? doc.location.hash : ''
      var id = parseViewHash(hashStr).tab
      if (['explorer', 'files', 'matrices'].indexOf(id) >= 0 &&
          tabs.some(function (t) { return t.id === 'navigator' })) return 'navigator'
      if (tabs.some(function (t) { return t.id === id })) return id
      if (
        parseAddressHash(hashStr, {
          tabs: tabs,
          models: opts.meta && Array.isArray(opts.meta.models) ? opts.meta.models : [],
          elements: opts.model && Array.isArray(opts.model.elements) ? opts.model.elements : [],
        }) &&
        tabs.some(function (t) { return t.id === 'navigator' })
      ) {
        return 'navigator'
      }
      return ''
    }

    // First tab shown on a fresh load: the model explorer is the domain
    // console's primary content, so it wins over the registry order (a
    // blueprint's `procedure` view otherwise lands first and becomes the
    // default). A `config.defaultView` from #nn-config overrides it.
    function defaultTabId() {
      var has = function (id) {
        return tabs.some(function (t) {
          return t.id === id
        })
      }
      if (scopedView && has(scopedView)) return scopedView
      // A search in the URL is a question for the explorer: show its answer there
      // even when the console lands elsewhere by default.
      if (has('navigator') && parseViewHash(doc.location ? doc.location.hash : '').q)
        return 'navigator'
      var preferred = opts.config && opts.config.defaultView
      if (preferred && has(preferred)) return preferred
      if (has('navigator')) return 'navigator'
      return tabs.length > 0 ? tabs[0].id : ''
    }

    var onHashChange = function () {
      var id = tabFromHash()
      if (id) select(id, true)
    }
    if (doc.defaultView) doc.defaultView.addEventListener('nn:hashchange', onHashChange)
    showErrors()
    return {
      tabs: tabs,
      current: function () {
        return current
      },
      select: select,
      notifyFilter: notifyFilter,
      activeFilterConfig: activeFilterConfig,
      syncToolbarVisibility: syncToolbarVisibility,
      destroy: function () {
        if (doc.defaultView) doc.defaultView.removeEventListener('nn:hashchange', onHashChange)
        observers.forEach(function (o) {
          o.disconnect()
        })
        observers = []
      },
      hashTab: tabFromHash,
      // Runs after the first refresh so a tab already chosen during boot (an
      // initial search) is kept and the default view is not mounted for
      // nothing, and after the review controller exists (ctx.modal needs it).
      activateInitial: function () {
        if (!current) select(tabFromHash() || defaultTabId(), true)
      },
    }
  }

  function updateTabBadges(doc, state) {
    var btn = doc.querySelector('.nn-view-tab[data-tab="review"]')
    var dockBtn = doc.querySelector('[data-nn="dock-changes"]')
    var n = state && state.store ? state.store.drafts().length : 0
    if (btn) {
      var old = btn.querySelector('.nn-rail-badge')
      if (old && old.parentNode) old.parentNode.removeChild(old)
      if (n > 0)
        btn.appendChild(el('span', 'nn-rail-badge badge badge-sm badge-neutral', String(n)))
    }
    if (dockBtn) {
      var oldDockBadge = dockBtn.querySelector('.nn-dock-badge')
      if (oldDockBadge && oldDockBadge.parentNode) oldDockBadge.parentNode.removeChild(oldDockBadge)
      if (n > 0)
        dockBtn.appendChild(
          el('span', 'nn-dock-badge badge badge-sm badge-neutral ml-1', String(n)),
        )
    }
  }

  function elementsByIdOf(state) {
    var byId = {}
    var concepts =
      (state && state.schema && state.schema.concepts) || (state && state.concepts) || []
    ;(state && state.elements ? state.elements : []).forEach(function (e) {
      if (e && e.id) {
        if (e.concept && !e._conceptHexColor) {
          var cm = conceptMetaOf(concepts, e.concept)
          e._conceptHexColor = cm.hexColor
          e._conceptSlot = cm.slot
          e._conceptColor = cm.color
          e._conceptIndex = cm.index
        }
        byId[e.id] = e
      }
    })
    return byId
  }

  // Case/separator-insensitive match of a change target's element part against an
  // element's id, name or slug.
  function findElementForTarget(elements, target) {
    var t = String(target || '')
    var at = t.indexOf('@')
    var part = at === -1 ? t : t.slice(at + 1).split('&')[0]
    function key(v) {
      return String(v || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
    }
    var want = key(part)
    if (!want) return null
    var list = Array.isArray(elements) ? elements : []
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      if (!e) continue
      if (key(e.id) === want || key(e.name) === want || key(e.slug) === want) return e
    }
    return null
  }

  function targetFieldOf(target) {
    var t = String(target || '')
    var at = t.indexOf('@')
    var rest = at === -1 ? t : t.slice(at + 1)
    var segs = rest.split('&')
    return segs.length > 1 ? segs[1].trim() : ''
  }

