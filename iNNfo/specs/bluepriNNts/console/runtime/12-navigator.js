  /**
   * Navigator (`id: 'navigator'`): the one view for browsing a domaiNN. It combines the
   * canonical location drill-down (Domain -> Model -> Concept -> Element / Field / Matrix),
   * Structure + Content scopes, the presentation modes (Sheets | Cards | Badges | Table),
   * transversal search results, adaptive Files/Matrices sub-tabs, and inline
   * onboarding/search-help guidance.
   */
  function mountUnifiedExplorer(ctx) {
    var doc = ctx.doc
    var host = ctx.container
    var model = (ctx.payload && ctx.payload.model) || {}
    var meta = (ctx.payload && ctx.payload.meta) || {}
    var schema = (ctx.payload && ctx.payload.schema) || {}
    var elements = Array.isArray(model.elements) ? model.elements : []
    var fallbackModelId = String(meta.modelId || meta.model || 'model')
    var models =
      Array.isArray(meta.models) && meta.models.length
        ? meta.models
        : [{ id: fallbackModelId, title: meta.title || 'Model' }]
    var matrices = Array.isArray(model.matrices) ? model.matrices : []
    var filesPayload = model && model.files
    var hasFiles =
      !!filesPayload &&
      ((Array.isArray(filesPayload.inventory) && filesPayload.inventory.length > 0) ||
        (Array.isArray(filesPayload.origins) && filesPayload.origins.length > 0))
    var hasMatrices = matrices.length > 0
    var refs = buildRefsByName(elements)
    var incoming = incomingRelationsMap(elements)

    var CORE_BP_SET = {
      sources: 1,
      artifacts: 1,
      procedures: 1,
      changes: 1,
      runs: 1,
      sidecar: 1,
      executions: 1,
    }
    var NAV_NATURE = {
      domain: 'container',
      document: 'container',
      section: 'structure',
      field: 'structure',
      matrix: 'structure',
      element: 'content',
    }
    var VALID_MODES = ['sheets', 'cards', 'badges', 'table']
    var VALID_SCOPES = ['all', 'content', 'structure']
    var VALID_SUBS = ['browse', 'files', 'matrices']

    var openGroups = {}
    var helpOpen = false
    var isRendering = false
    var current = {
      sub: 'browse',
      scope: 'all',
      mode: 'cards',
      focus: '',
      concept: '',
      element: '',
      field: '',
      matrix: '',
      from: '',
      run: '',
      step: '',
      q: '',
      sort: '',
      dir: '',
      g: '',
    }

    function natureOf(kind) {
      return NAV_NATURE[kind] || 'content'
    }

    function isStructuralModel(entry) {
      if (!entry) return false
      if (entry.structure || entry.role) return true
      var bp = String(entry.blueprint || entry.family || entry.template || '').toLowerCase()
      return !!CORE_BP_SET[bp]
    }

    function isCollapsedRecord(entry) {
      if (!entry) return false
      if (isHistorical(entry)) return true
      var bp = String(entry.blueprint || entry.family || '').toLowerCase()
      return bp === 'changes' || String(entry.id || '').toLowerCase() === 'changes'
    }

    function parentModel(entry) {
      var id = String((entry && entry.id) || '')
      var storage = entry && entry.storage
      if (!storage || storage.kind !== 'instance' || !storage.container || id.lastIndexOf('/') < 0)
        return null
      if (
        !models.some(function (other) {
          return String(other.id) === String(storage.container)
        })
      )
        return null
      var parentId = id.slice(0, id.lastIndexOf('/'))
      if (String(storage.container) !== parentId) return null
      return (
        models.find(function (m) {
          return String(m.id) === parentId
        }) || null
      )
    }

    function button(label, fn, extraClass) {
      var b = el('button', 'btn btn-ghost btn-sm' + (extraClass ? ' ' + extraClass : ''), label)
      b.type = 'button'
      b.addEventListener('click', fn)
      return b
    }

    function iconMarkup(name, size) {
      if (typeof nnIcons === 'undefined' || !nnIcons || typeof nnIcons.getSvg !== 'function') {
        return ''
      }
      return nnIcons.getSvg(name, { size: size || 14 }) || ''
    }

    function levelBadge(kind, core) {
      var names = {
        domain: 'Domain',
        document: 'Model',
        section: 'Concept',
        field: 'Field',
        matrix: 'Matrix',
        element: 'Element',
      }
      var badge = el('span', 'nn-navigator-level', names[kind] || kind)
      var level = kind === 'document' ? 'model' : kind === 'section' ? 'concept' : kind
      badge.setAttribute('data-navigator-level', level)
      badge.setAttribute('data-navigator-nature', natureOf(kind))
      if (core) badge.setAttribute('data-navigator-core', 'true')
      return badge
    }

    function navRow(kind, label, detail, action, core) {
      var row = button('', action)
      row.className = 'nn-navigator-row'
      row.setAttribute('data-navigator-nature', natureOf(kind))
      if (core) row.setAttribute('data-navigator-core', 'true')
      row.appendChild(levelBadge(kind, core))
      row.appendChild(el('span', 'nn-navigator-row-label', label))
      if (detail) row.appendChild(el('span', 'nn-navigator-row-detail', detail))
      var arrow = el('span', 'nn-navigator-row-arrow', '→')
      arrow.setAttribute('aria-hidden', 'true')
      row.appendChild(arrow)
      return row
    }

    function resolveConceptName(slugOrName) {
      var targetSlug = slugify(slugOrName)
      var lower = String(slugOrName || '').toLowerCase()
      var list = Array.isArray(schema.concepts) ? schema.concepts : []
      for (var i = 0; i < list.length; i++) {
        var c = list[i]
        if (c && c.name && (slugify(c.name) === targetSlug || String(c.name).toLowerCase() === lower)) {
          return String(c.name)
        }
      }
      for (var j = 0; j < elements.length; j++) {
        var el = elements[j]
        if (el && el.concept && (slugify(el.concept) === targetSlug || String(el.concept).toLowerCase() === lower)) {
          return String(el.concept)
        }
      }
      return String(slugOrName || '')
    }
    function findElementByAddress(modelId, elemSlug) {
      var qualified = modelId ? modelId + '@' + elemSlug : elemSlug
      var defaultModelId = String(meta.modelId || meta.model || 'model')
      for (var i = 0; i < elements.length; i++) {
        var e = elements[i]
        if (!e) continue
        if (String(e.id) === qualified) return e
      }
      for (var j = 0; j < elements.length; j++) {
        var e2 = elements[j]
        if (!e2) continue
        var owner = String(e2.modelId || defaultModelId)
        if (owner === modelId && (String(e2.slug || '') === elemSlug || String(e2.id) === elemSlug)) {
          return e2
        }
      }
      return null
    }
    function resolveAddressState(addr, params) {
      var out = {
        focus: '',
        concept: '',
        element: '',
        step: params.get('step') || '',
        from: params.get('from') || '',
        run: params.get('run') || '',
        field: '',
        matrix: '',
        address: addr,
        q: params.get('q') || '',
        sort: params.get('sort') || '',
        dir: params.get('dir') || '',
        g: params.get('g') || '',
      }
      if (!addr || addr === 'domaiNN_NN.md') return out
      var directEl = null
      for (var i = 0; i < elements.length; i++) {
        var cand = elements[i]
        if (!cand) continue
        if (String(cand.id) === addr || (cand.modelId && String(cand.modelId) + '@' + String(cand.id) === addr)) {
          directEl = cand
          break
        }
      }
      if (directEl && (addr.indexOf('&') === -1 || addr.indexOf('#') !== -1)) {
        out.focus = String(directEl.modelId || meta.modelId || meta.model || 'model')
        out.concept = String(directEl.concept || '')
        out.element = String(directEl.id)
        return out
      }
      var addrApi = getnnAddress()
      var parsed = addrApi && addrApi.parseUnitAddress ? addrApi.parseUnitAddress(addr) : null
      if (!parsed) return out
      if (parsed.kind === 'domain') return out
      if (parsed.kind === 'document') {
        out.focus = parsed.modelId || ''
        return out
      }
      if (parsed.kind === 'section') {
        out.focus = parsed.modelId || ''
        out.concept = resolveConceptName(parsed.slug)
        return out
      }
      if (parsed.kind === 'element') {
        var foundEl = findElementByAddress(parsed.modelId || '', parsed.slug || '')
        out.focus = parsed.modelId || ''
        out.element = foundEl ? String(foundEl.id) : (parsed.modelId ? parsed.modelId + '@' + parsed.slug : parsed.slug || '')
        out.concept = foundEl && foundEl.concept ? String(foundEl.concept) : ''
        return out
      }
      if (parsed.kind === 'value') {
        if (addr.indexOf('@concept:') !== -1) {
          out.focus = parsed.modelId || ''
          out.concept = resolveConceptName(parsed.slug)
          out.field = (parsed.subunits && parsed.subunits[0]) || ''
          return out
        }
        if (parsed.subunits && parsed.subunits.length === 2) {
          out.focus = parsed.modelId || ''
          var allM = Array.isArray(model.matrices) ? model.matrices : []
          var mx = allM.find(function (m) {
            return m && (!m.modelId || String(m.modelId) === out.focus) && slugify(m.slug || m.name || '') === parsed.slug
          })
          out.matrix = (mx && (mx.slug || mx.name)) || parsed.slug || ''
          out.concept = (mx && (mx.source || mx.target)) || ''
          return out
        }
        var valEl = findElementByAddress(parsed.modelId || '', parsed.slug || '')
        out.focus = parsed.modelId || ''
        out.element = valEl ? String(valEl.id) : (parsed.modelId ? parsed.modelId + '@' + parsed.slug : parsed.slug || '')
        out.concept = valEl && valEl.concept ? String(valEl.concept) : ''
        return out
      }
      if (parsed.kind === 'matrix') {
        out.focus = parsed.modelId || ''
        var mList = Array.isArray(model.matrices) ? model.matrices : []
        var foundMx = mList.find(function (m) {
          return m && (!out.focus || !m.modelId || String(m.modelId) === out.focus) && slugify(m.slug || m.name || '') === parsed.slug
        })
        if (!out.focus && foundMx && foundMx.modelId) out.focus = String(foundMx.modelId)
        out.matrix = (foundMx && (foundMx.slug || foundMx.name)) || parsed.slug || ''
        out.concept = (foundMx && (foundMx.source || foundMx.target)) || ''
        return out
      }
      if (parsed.kind === 'concept' || parsed.kind === 'field') {
        var cName = resolveConceptName(parsed.slug)
        var family = parsed.family || ''
        var bpModel = models.find(function (m) {
          return m && (String(m.family || '') === family || String(m.blueprint || '') === family)
        }) || models.find(function (m) {
          return m && elements.some(function (e) { return e && String(e.modelId) === String(m.id) && e.concept === cName })
        }) || models[0]
        out.focus = bpModel ? String(bpModel.id) : ''
        out.concept = cName
        if (parsed.kind === 'field') out.field = (parsed.subunits && parsed.subunits[0]) || ''
        return out
      }
      return out
    }
    function parseState() {
      var hashStr = String((doc.location && doc.location.hash) || '')
      var next = {
        sub: 'browse',
        scope: 'all',
        mode: 'cards',
        focus: '',
        concept: '',
        element: '',
        field: '',
        matrix: '',
        from: '',
        run: '',
        step: '',
        q: '',
        sort: '',
        dir: '',
        g: '',
      }
      var addressRoute = parseAddressHash(hashStr, { models: models, elements: elements })
      if (addressRoute) {
        Object.assign(next, resolveAddressState(addressRoute.address, addressRoute.params))
        if (VALID_MODES.indexOf(addressRoute.params.get('mode')) >= 0) next.mode = addressRoute.params.get('mode')
        if (VALID_SCOPES.indexOf(addressRoute.params.get('scope')) >= 0) next.scope = addressRoute.params.get('scope')
      }
      var prefix = ['#navigator', '#explorer', '#files', '#matrices'].find(function (p) {
        return hashStr === p || hashStr.indexOf(p + '&') === 0 || hashStr.indexOf(p + '?') === 0
      })
      if (prefix) {
        if (prefix === '#files') next.sub = 'files'
        if (prefix === '#matrices') next.sub = 'matrices'
        var raw = hashStr.slice(prefix.length)
        var qIdx = raw.indexOf('?')
        var paramStr = qIdx !== -1 ? raw.slice(qIdx + 1) : raw.replace(/^&/, '')
        var params = new URLSearchParams(paramStr)
        var sub = params.get('sub') || ''
        if (VALID_SUBS.indexOf(sub) >= 0) next.sub = sub
        var scope = params.get('scope') || ''
        if (VALID_SCOPES.indexOf(scope) >= 0) next.scope = scope
        var mode = params.get('mode') || ''
        if (VALID_MODES.indexOf(mode) >= 0) next.mode = mode
        next.focus = params.get('focus') || ''
        next.concept = params.get('concept') || ''
        next.element = params.get('element') || ''
        next.field = params.get('field') || ''
        next.matrix = params.get('matrix') || ''
        next.from = params.get('from') || ''
        next.run = params.get('run') || ''
        next.step = params.get('step') || ''
        next.q = params.get('q') || ''
        next.sort = params.get('sort') || ''
        next.dir = params.get('dir') === 'desc' ? 'desc' : params.get('dir') ? 'asc' : ''
        next.g = params.get('g') || ''
      }
      if (next.sub === 'files' && !hasFiles) next.sub = 'browse'
      if (next.sub === 'matrices' && !hasMatrices) next.sub = 'browse'
      if (!prefix && !addressRoute && !next.q && ctx.filter && typeof ctx.filter.getQuery === 'function') {
        next.q = ctx.filter.getQuery() || ''
      }
      if (!prefix && !addressRoute && !next.sort && ctx.filter && typeof ctx.filter.getSort === 'function') {
        var s = ctx.filter.getSort()
        if (s && s.key) {
          next.sort = s.key
          next.dir = s.dir || 'asc'
        }
      }
      if (!prefix && !addressRoute && !next.g && ctx.filter && typeof ctx.filter.getHierarchy === 'function') {
        next.g = ctx.filter.getHierarchy() || ''
      }
      return next
    }

    function hashOf(next) {
      var entries = []
      if (next.sub && next.sub !== 'browse') entries.push(['sub', next.sub])
      if (next.scope && next.scope !== 'all') entries.push(['scope', next.scope])
      if (next.mode && next.mode !== 'cards') entries.push(['mode', next.mode])
      var address = next.sub === 'files' || next.sub === 'matrices' ? '' : canonicalNavigatorAddress(next)
      ;(address ? ['from', 'run', 'step', 'q', 'sort', 'g'] : ['focus', 'concept', 'element', 'field', 'matrix', 'from', 'run', 'step', 'q', 'sort', 'g']).forEach(
        function (k) {
          if (next[k]) entries.push([k, next[k]])
        },
      )
      if (next.sort && next.dir) entries.push(['dir', next.dir])
      var qs = formatQueryString(entries)
      if (address) return '#' + address + (qs ? '?' + qs : '')
      return '#navigator' + (qs ? '&' + qs : '')
    }

    function go(patch, optsGo) {
      var base = Object.assign({}, current)
      if (!patch || !Object.prototype.hasOwnProperty.call(patch, 'sub')) base.sub = 'browse'
      var next = Object.assign(
        {
          sub: base.sub,
          scope: base.scope,
          mode: base.mode,
          q: base.q,
          sort: base.sort,
          dir: base.dir,
          g: base.g,
          focus: base.focus,
          concept: base.concept,
          element: base.element,
          field: base.field,
          matrix: base.matrix,
          from: base.from,
          run: base.run,
          step: base.step,
        },
        patch || {},
      )
      if (optsGo && optsGo.resetNav) {
        next.focus = ''
        next.concept = ''
        next.element = ''
        next.field = ''
        next.matrix = ''
        next.from = ''
        next.run = ''
        next.step = ''
      }
      var nextHash = hashOf(next)
      current = next
      if (doc.location && doc.location.hash !== nextHash) {
        try {
          doc.location.hash = nextHash
        } catch {
          doc.location.hash = nextHash
        }
      }
      render()
    }

    function applyFilterScope(cfg) {
      if (ctx.filter && typeof ctx.filter.setScope === 'function') {
        ctx.filter.setScope(cfg)
      }
    }

    function setFilterQuery(nextQuery) {
      current = Object.assign({}, current, { q: String(nextQuery || ''), sub: 'browse' })
      if (ctx.filter && typeof ctx.filter.setQuery === 'function') {
        ctx.filter.setQuery(String(nextQuery || ''))
      }
      var sBox = doc.getElementById('nn-search')
      if (sBox) sBox.value = String(nextQuery || '')
      render()
    }

    function openElement(elRec) {
      if (!elRec) return
      go({
        sub: 'browse',
        focus: String(elRec.modelId || current.focus || fallbackModelId),
        concept: String(elRec.concept || current.concept || ''),
        element: String(elRec.id),
        field: '',
        matrix: '',
      })
    }

    function openDescriptorInExplorer(desc) {
      var addr = String((desc && desc.address) || '')
      if (!addr) return
      var parsedAddr = parseAddressHash('#' + addr, { models: models, elements: elements })
      var hit =
        (parsedAddr && parsedAddr.directElement) ||
        elements.find(function (e) {
          return (
            e &&
            (String(e.id) === addr ||
              (e.modelId && String(e.modelId) + '@' + String(e.slug || e.id) === addr))
          )
        })
      if (hit) {
        openElement(hit)
        return
      }
      if (parsedAddr && parsedAddr.parsed && parsedAddr.parsed.modelId) {
        go({
          sub: 'browse',
          focus: parsedAddr.parsed.modelId,
          concept: '',
          element: '',
          field: '',
          matrix: '',
        })
      }
    }

    function filteredList(list) {
      return current.q ? filterElements(list, current.q, { schema: schema }) : list
    }

    function inModelOf(m) {
      return elements.filter(function (e) {
        return String((e && e.modelId) || fallbackModelId) === String(m.id)
      })
    }

    function draftsList() {
      if (ctx.store && typeof ctx.store.drafts === 'function') return ctx.store.drafts()
      var st = doc.__nnConsoleState
      return st && st.store && typeof st.store.drafts === 'function' ? st.store.drafts() : []
    }

    function buildCardActions() {
      return {
        onKnowledge: function (val) {
          var bound = resolveKnowledgeModel(meta, val)
          if (bound) {
            go({ sub: 'browse', focus: String(bound.id), concept: '', element: '', field: '', matrix: '' })
          }
        },
        isKnowledgeBound: function (val) {
          return !!resolveKnowledgeModel(meta, val)
        },
        onTag: function (tag) {
          setFilterQuery(formatFacetToken('tags', tag))
        },
        onReference: function (target) {
          if (target && target.id) openElement(target)
        },
      }
    }

    function renderModeToolbar(parent, activeMode, onModeChange) {
      var bar = el('div', 'nn-explorer-mode-bar')
      var group = el('div', 'nn-viewmode')
      group.setAttribute('role', 'group')
      group.setAttribute('aria-label', 'Presentation mode')
      ;[
        ['sheets', 'Sheets'],
        ['cards', 'Cards'],
        ['badges', 'Badges'],
        ['table', 'Table'],
      ].forEach(function (pair) {
        var b = el('button', 'nn-viewmode-btn' + (activeMode === pair[0] ? ' active' : ''), pair[1])
        b.type = 'button'
        b.setAttribute('data-explorer-mode', pair[0])
        b.setAttribute('aria-pressed', activeMode === pair[0] ? 'true' : 'false')
        b.addEventListener('click', function () {
          if (pair[0] !== activeMode) onModeChange(pair[0])
        })
        group.appendChild(b)
      })
      bar.appendChild(group)
      parent.appendChild(bar)
    }

    /**
     * The concepts a unit list owns, for its unsent new-element drafts: the concept being
     * browsed plus those of its unfiltered members. The domain root lists every concept, so
     * it stays unscoped (null).
     */
    function listScopeConcepts(universe) {
      if (!current.focus && !current.concept) return null
      var names = current.concept ? [String(current.concept)] : []
      ;(Array.isArray(universe) ? universe : []).forEach(function (e) {
        var name = e && e.concept ? String(e.concept) : ''
        if (name && names.indexOf(name) === -1) names.push(name)
      })
      return names.length ? names : null
    }

    function renderUnitCollection(targetHost, list, rawUniverse, modelId, hierarchyCfg) {
      var drafts = draftsList()
      var scopeConcepts = listScopeConcepts(rawUniverse)
      var refIndex = (doc.__nnConsoleState && doc.__nnConsoleState.referenceIndex) || null
      var sortObj = { key: current.sort || '', dir: current.dir || 'asc' }
      var actions = buildCardActions()
      var onSort = function (key) {
        go({
          sort: key,
          dir: current.sort === key && current.dir !== 'desc' ? 'desc' : 'asc',
        })
      }
      var activeAxis =
        current.g &&
        hierarchyCfg &&
        Array.isArray(hierarchyCfg.axes) &&
        hierarchyCfg.axes.find(function (ax) {
          return ax && String(ax.id) === String(current.g)
        })
      if (activeAxis) {
        mountElementTable(doc, list, drafts, schema.concepts || [], sortObj, schema, onSort, modelId, {
          target: targetHost,
          models: models,
          hierarchy: hierarchyCfg,
          onPick: openElement,
          scopeConcepts: scopeConcepts,
        })
        return
      }
      if (current.mode === 'sheets') {
        mountElementCards(
          doc,
          list,
          drafts,
          refs,
          schema.concepts || [],
          schema,
          incoming,
          null,
          actions,
          modelId,
          refIndex,
          sortObj,
          {
            target: targetHost,
            universe: rawUniverse,
            query: current.q,
            scopeConcepts: scopeConcepts,
          },
        )
        return
      }
      if (current.mode === 'badges') {
        mountElementBadges(
          doc,
          list,
          drafts,
          schema.concepts || [],
          refs,
          modelId,
          sortObj,
          {
            target: targetHost,
            universe: rawUniverse,
            query: current.q,
            onPick: openElement,
            scopeConcepts: scopeConcepts,
          },
        )
        return
      }
      if (current.mode === 'table') {
        mountElementTable(doc, list, drafts, schema.concepts || [], sortObj, schema, onSort, modelId, {
          target: targetHost,
          models: models,
          hierarchy: hierarchyCfg,
          onPick: openElement,
          scopeConcepts: scopeConcepts,
        })
        return
      }
      mountElementMiniCards(
        doc,
        list,
        drafts,
        schema.concepts || [],
        refs,
        incoming,
        actions,
        modelId,
        sortObj,
        {
          target: targetHost,
          universe: rawUniverse,
          query: current.q,
          onPick: openElement,
          scopeConcepts: scopeConcepts,
        },
      )
    }

    function sheetSection(kind, label, core) {
      var section = el('section', 'nn-navigator-sheet nn-navigator-sheet--open')
      section.setAttribute('data-navigator-nature', natureOf(kind))
      if (core) section.setAttribute('data-navigator-core', 'true')
      var head = el('div', 'nn-navigator-sheet-body')
      var title = el('div', 'nn-navigator-sheet-heading')
      title.appendChild(levelBadge(kind, core))
      if (UI && typeof UI.Ku === 'function') {
        try {
          title.appendChild(
            UI.Ku(
              kind,
              {
                label: label,
                name: label,
                concept: kind === 'section' ? label : undefined,
                model: kind === 'domain' ? fallbackModelId : current.focus || '',
              },
              { doc: doc },
            ),
          )
        } catch {
          title.appendChild(el('strong', null, label))
        }
      } else {
        title.appendChild(el('strong', null, label))
      }
      head.appendChild(title)
      section.appendChild(head)
      return { section: section, body: head }
    }

    function crumbTo(patch, item) {
      item.href = hashOf(Object.assign({}, current, patch))
      item.onSelect = function () {
        go(patch)
      }
      return item
    }

    function renderTrail(chosen) {
      var items = [
        crumbTo(
          { focus: '', concept: '', element: '', field: '', matrix: '' },
          { kind: 'domain', level: 'Domain', label: meta.title || 'Domain' },
        ),
      ]
      var ancestors = []
      var parent = parentModel(chosen)
      while (parent && ancestors.indexOf(parent) < 0) {
        ancestors.unshift(parent)
        parent = parentModel(parent)
      }
      ancestors.forEach(function (anc) {
        items.push(
          crumbTo(
            { focus: String(anc.id), concept: '', element: '', field: '', matrix: '' },
            { kind: 'document', level: 'Model', label: anc.title || anc.id },
          ),
        )
      })
      items.push(
        crumbTo(
          { focus: String(chosen.id), concept: '', element: '', field: '', matrix: '' },
          { kind: 'document', level: 'Model', label: chosen.title || chosen.id },
        ),
      )
      if (current.concept) {
        items.push(
          crumbTo(
            { focus: String(chosen.id), concept: current.concept, element: '', field: '', matrix: '' },
            { kind: 'section', level: 'Concept', label: current.concept },
          ),
        )
      }
      if (current.field) items.push({ kind: 'field', level: 'Field', label: current.field })
      else if (current.matrix) items.push({ kind: 'matrix', level: 'Matrix', label: current.matrix })
      else if (current.element) {
        var shown = elements.find(function (e) {
          return String(e.id) === current.element
        })
        items.push({
          kind: 'element',
          level: 'Element',
          label: (shown && (shown.name || shown.slug)) || current.element.split('@').pop(),
          title: current.element,
        })
      }
      return UI.Breadcrumb({ items: items }, { doc: doc })
    }

    function renderOnboarding(bodyHost) {
      if (!helpOpen || current.sub !== 'browse' || current.focus || current.q) return
      var box = el('section', 'nn-explorer-onboarding')
      box.setAttribute('data-explorer-onboarding', 'true')
      var contentModels = models.filter(function (m) {
        return !isStructuralModel(m) && !parentModel(m)
      })
      var structModels = models.filter(function (m) {
        return isStructuralModel(m) && !parentModel(m)
      })
      var firstContent = contentModels[0] || models[0]
      var draftsCount = draftsList().length
      var firstConcept =
        (schema.concepts && schema.concepts[0] && schema.concepts[0].name) ||
        (elements[0] && elements[0].concept) ||
        ''
      var left = el('div', 'nn-explorer-onboarding-main')
      left.appendChild(
        el(
          'strong',
          'nn-explorer-onboarding-title',
          'Explore ' + String(meta.title || 'this domain') + ' in one place',
        ),
      )
      left.appendChild(
        el(
          'p',
          'nn-explorer-onboarding-summary',
          String(contentModels.length) +
            ' models & collections · ' +
            String(structModels.length) +
            ' structure & records · ' +
            String(elements.length) +
            ' knowledge units' +
            (hasFiles ? ' · ' + String(filesPayload.inventory.length) + ' files' : '') +
            (hasMatrices ? ' · ' + String(matrices.length) + ' matrices' : ''),
        ),
      )
      var actions = el('div', 'nn-explorer-onboarding-actions')
      if (firstContent) {
        actions.appendChild(
          button('1. Open ' + (firstContent.title || firstContent.id), function () {
            go({ focus: String(firstContent.id), concept: '', element: '', field: '', matrix: '' })
          }),
        )
      }
      if (draftsCount > 0) {
        actions.appendChild(
          button('2. Review unsent drafts (' + draftsCount + ')', function () {
            setFilterQuery('is:draft')
          }),
        )
      } else if (firstConcept) {
        actions.appendChild(
          button('2. Filter concept:' + firstConcept, function () {
            setFilterQuery(formatFacetToken('concept', firstConcept))
          }),
        )
      }
      if (hasFiles) {
        actions.appendChild(
          button('3. Inspect files', function () {
            go({ sub: 'files' })
          }),
        )
      }
      left.appendChild(actions)
      box.appendChild(left)
      box.appendChild(
        button('Hide', function () {
          helpOpen = false
          render()
        }, 'nn-explorer-onboarding-hide'),
      )
      bodyHost.appendChild(box)
    }

    function renderHelpPanel(bodyHost) {
      if (!helpOpen) return
      var panel = el('section', 'nn-explorer-help-panel')
      panel.setAttribute('data-explorer-help-panel', 'true')
      var head = el('div', 'nn-explorer-help-head')
      head.appendChild(el('strong', null, 'Search & filter shortcuts'))
      head.appendChild(
        button('Close', function () {
          helpOpen = false
          render()
        }),
      )
      panel.appendChild(head)
      var tips = el('div', 'nn-explorer-help-tips')
      var firstConcept =
        (schema.concepts && schema.concepts[0] && schema.concepts[0].name) ||
        (elements[0] && elements[0].concept) ||
        ''
      var firstField = ''
      for (var i = 0; i < elements.length; i++) {
        var fKeys = elements[i] && elements[i].fields ? Object.keys(elements[i].fields) : []
        if (fKeys.length) {
          firstField = fKeys[0]
          break
        }
      }
      var samples = [
        { q: 'is:draft', desc: 'unsent local edits' },
        { q: 'is:active', desc: 'open / active lifecycle' },
      ]
      if (firstConcept) samples.push({ q: formatFacetToken('concept', firstConcept), desc: 'filter by concept' })
      if (firstField) samples.push({ q: '!has:' + firstField, desc: 'missing ' + firstField })
      samples.forEach(function (s) {
        var b = el('button', 'btn btn-ghost btn-xs nn-explorer-help-chip')
        b.type = 'button'
        b.setAttribute('data-explorer-help-query', s.q)
        b.appendChild(el('code', null, s.q))
        b.appendChild(el('span', 'muted', ' · ' + s.desc))
        b.addEventListener('click', function () {
          helpOpen = false
          setFilterQuery(s.q)
        })
        tips.appendChild(b)
      })
      panel.appendChild(tips)
      bodyHost.appendChild(panel)
    }

    function renderBrowse(bodyHost) {
      if (current.from) {
        bodyHost.appendChild(
          button('← Back', function () {
            var back = String(current.from)
            doc.location.hash = back.charAt(0) === '#' ? back : '#' + back
          }),
        )
      }
      var chosen = models.find(function (m) {
        return String(m.id) === current.focus
      })

      // 1. Domain Root
      if (!chosen) {
        if (current.element) {
          applyFilterScope({ active: false })
          bodyHost.appendChild(el('p', null, 'Element not found in this model.'))
          return
        }
        // The bar's universe is what the chosen scope shows: Content leaves the structural
        // collections (and their blueprints) out of its counts and facets.
        var scopeAdmits = function (model) {
          if (current.scope === 'all') return true
          return current.scope === 'structure' ? isStructuralModel(model) : !isStructuralModel(model)
        }
        var scopedModels = models.filter(scopeAdmits)
        var scopedUniverse = elements.filter(function (e) {
          if (!e) return false
          return scopeAdmits(
            models.find(function (m) {
              return String(m.id) === String(e.modelId || fallbackModelId)
            }),
          )
        })
        var domainAxes = inferHierarchyAxes(scopedUniverse, scopedModels, schema)
        var domainHierarchy = domainAxes.length ? { axes: domainAxes, models: scopedModels } : null
        applyFilterScope({
          active: true,
          elements: scopedUniverse,
          models: scopedModels,
          sortable: true,
          hierarchy: domainHierarchy,
          scope: {
            onNavigate: {
              model: function (id) {
                go(id ? { focus: String(id) } : { focus: '' })
              },
              concept: function (c) {
                if (c) setFilterQuery(formatFacetToken('concept', c))
              },
            },
          },
        })

        renderHelpPanel(bodyHost)
        renderOnboarding(bodyHost)

        var rootTop = el('div', 'nn-explorer-root-bar')
        var scopeGroup = el('div', 'nn-viewmode nn-explorer-scope-group')
        scopeGroup.setAttribute('role', 'group')
        scopeGroup.setAttribute('aria-label', 'Model scope')
        ;[
          ['all', 'All'],
          ['content', 'Content'],
          ['structure', 'Structure'],
        ].forEach(function (pair) {
          var sb = el(
            'button',
            'nn-viewmode-btn' + (current.scope === pair[0] ? ' active' : ''),
            pair[1],
          )
          sb.type = 'button'
          sb.setAttribute('data-explorer-scope', pair[0])
          sb.setAttribute('aria-pressed', current.scope === pair[0] ? 'true' : 'false')
          sb.addEventListener('click', function () {
            go({ scope: pair[0] })
          })
          scopeGroup.appendChild(sb)
        })
        rootTop.appendChild(scopeGroup)
        bodyHost.appendChild(rootTop)

        var activeAxis =
          current.g &&
          domainAxes.find(function (ax) {
            return ax && String(ax.id) === String(current.g)
          })
        if (activeAxis) {
          var treeBox = el('div', 'overflow-x-auto')
          bodyHost.appendChild(treeBox)
          renderUnitCollection(treeBox, filteredList(elements), elements, fallbackModelId, domainHierarchy)
          return
        }

        // Transversal KU search results right at root when `q` is active!
        if (current.q) {
          var scopedRootElements = elements.filter(function (e) {
            if (!e) return false
            if (current.scope === 'all') return true
            var owner = models.find(function (m) {
              return String(m.id) === String(e.modelId || fallbackModelId)
            })
            var isStruct = isStructuralModel(owner)
            return current.scope === 'structure' ? isStruct : !isStruct
          })
          var matchedRoot = filteredList(scopedRootElements)
          var searchHead = el('div', 'nn-explorer-section-head')
          searchHead.appendChild(
            el(
              'h3',
              'nn-explorer-section-title',
              'Matching Knowledge Units (' + String(matchedRoot.length) + ')',
            ),
          )
          renderModeToolbar(searchHead, current.mode, function (m) {
            go({ mode: m })
          })
          bodyHost.appendChild(searchHead)
          var resultsHost = el('div', 'nn-explorer-units-host')
          bodyHost.appendChild(resultsHost)
          renderUnitCollection(resultsHost, matchedRoot, scopedRootElements, fallbackModelId, domainHierarchy)
          return
        }

        // Hierarchical model groups (Collections + Content + Structure & Records)
        var groupsWrap = el('div', 'nn-navigator-groups')
        bodyHost.appendChild(groupsWrap)
        var topModels = models.filter(function (m) {
          return !parentModel(m)
        })
        var collectionsBucket = []
        var contentBucket = []
        var structureBucket = []
        topModels.forEach(function (m) {
          if (isStructuralModel(m)) structureBucket.push(m)
          else if (m.storage && m.storage.kind === 'instance') collectionsBucket.push(m)
          else contentBucket.push(m)
        })

        function buildBranch(m) {
          var children = models.filter(function (cand) {
            return parentModel(cand) === m
          })
          var li = el('li', 'nn-navigator-tree-item')
          var detail =
            (m.storage && m.storage.concept ? m.storage.concept + ' · ' : '') +
            String(typeof m.elementCount === 'number' ? m.elementCount : inModelOf(m).length) +
            ' elements'
          var row = navRow(
            'document',
            m.title || m.id,
            detail,
            function () {
              go({ focus: String(m.id), concept: '', element: '', field: '', matrix: '' })
            },
            isStructuralModel(m),
          )
          row.setAttribute('data-explorer-model', String(m.id))
          row.setAttribute('data-navigator-model', String(m.id))
          li.appendChild(row)
          if (children.length) {
            var ul = el('ul', 'nn-navigator-tree')
            children.forEach(function (ch) {
              ul.appendChild(buildBranch(ch))
            })
            li.appendChild(ul)
          }
          return li
        }

        function appendGroup(id, title, members, optsGroup) {
          if (!members.length) return
          var section = el('section', 'nn-navigator-group')
          section.setAttribute('data-explorer-group', id)
          section.setAttribute('data-navigator-group', id)
          var head = el('div', 'nn-navigator-group-head')
          head.appendChild(el('strong', null, title))
          var failedCount = members.filter(function (m) {
            return m && m.lifecycle && String(m.lifecycle.value || '').toLowerCase() === 'failed'
          }).length
          if (failedCount) head.appendChild(el('span', 'nn-navigator-group-count', failedCount + ' failed'))
          var shown = members
          if (optsGroup && typeof optsGroup.hidden === 'function') {
            var hiddenRows = members.filter(optsGroup.hidden)
            shown = members.filter(function (m) {
              return !optsGroup.hidden(m)
            })
            if (hiddenRows.length) {
              var open = openGroups[id] === true
              var tog = button(
                open
                  ? 'Hide ' + hiddenRows.length + ' closed/ledger'
                  : 'Show ' + hiddenRows.length + ' closed/ledger',
                function () {
                  openGroups[id] = !openGroups[id]
                  render()
                },
                'nn-navigator-toggle',
              )
              tog.setAttribute('data-explorer-toggle', id)
              tog.setAttribute('data-navigator-toggle', id)
              tog.setAttribute('aria-expanded', open ? 'true' : 'false')
              head.appendChild(tog)
              if (open) shown = shown.concat(hiddenRows)
            }
          }
          head.appendChild(el('span', 'nn-navigator-group-count', String(shown.length)))
          section.appendChild(head)
          var ul = el('ul', 'nn-navigator-tree')
          shown.forEach(function (m) {
            ul.appendChild(buildBranch(m))
          })
          section.appendChild(ul)
          groupsWrap.appendChild(section)
        }

        if (current.scope !== 'structure') {
          appendGroup('collections', 'Collections', collectionsBucket)
          appendGroup('content', 'Content', contentBucket)
        }
        if (current.scope !== 'content') {
          appendGroup('records', 'Structure & Records', structureBucket, {
            hidden: isCollapsedRecord,
          })
        }
        if (!groupsWrap.children.length) {
          groupsWrap.appendChild(el('p', 'nn-navigator-empty', 'No models in this scope.'))
        }
        return
      }

      // Breadcrumb for all inner levels
      bodyHost.appendChild(renderTrail(chosen))
      renderHelpPanel(bodyHost)

      var rawInModel = inModelOf(chosen)
      var children = models.filter(function (m) {
        return parentModel(m) === chosen
      })

      // 2. Model Level
      if (!current.concept && !current.element && !current.field && !current.matrix) {
        var childIds = {}
        children.forEach(function (c) {
          childIds[String(c.id)] = true
        })
        var modelScopeEls = rawInModel.concat(
          elements.filter(function (e) {
            return e && childIds[String(e.modelId || '')] && rawInModel.indexOf(e) === -1
          }),
        )
        var modelAxes = inferHierarchyAxes(modelScopeEls, models, schema)
        var modelHierarchy = modelAxes.length ? { axes: modelAxes, models: models } : null
        applyFilterScope({
          active: true,
          elements: modelScopeEls,
          models: models,
          sortable: true,
          hierarchy: modelHierarchy,
          scope: {
            blueprint: String(chosen.blueprint || chosen.family || '').trim(),
            model: String(chosen.id),
            onNavigate: {
              model: function (id) {
                go(id ? { focus: String(id), concept: '', element: '', field: '', matrix: '' } : { focus: '' })
              },
              concept: function (c) {
                go({ focus: String(chosen.id), concept: c || '', element: '', field: '', matrix: '' })
              },
            },
          },
        })

        var mSheetObj = sheetSection('document', chosen.title || chosen.id, isStructuralModel(chosen))
        mSheetObj.section.setAttribute('data-explorer-model-sheet', String(chosen.id))
        var chosenBlueprint = String(chosen.blueprint || chosen.family || '').trim()
        var mHeading = mSheetObj.section.querySelector('.nn-navigator-sheet-heading')
        if (chosenBlueprint && mHeading) {
          var blueprintChip = el('span', 'nn-navigator-blueprint-chip', chosenBlueprint)
          blueprintChip.setAttribute('data-navigator-blueprint-chip', chosenBlueprint)
          mHeading.appendChild(blueprintChip)
        }
        var mBody = mSheetObj.body
        bodyHost.appendChild(mSheetObj.section)

        // A chosen hierarchy axis lays the model and the models it contains out as one tree.
        var activeModelAxis =
          current.g &&
          modelAxes.find(function (ax) {
            return ax && String(ax.id) === String(current.g)
          })
        if (activeModelAxis) {
          var modelTreeBox = el('div', 'overflow-x-auto')
          mBody.appendChild(modelTreeBox)
          renderUnitCollection(
            modelTreeBox,
            filteredList(modelScopeEls),
            modelScopeEls,
            String(chosen.id),
            modelHierarchy,
          )
          return
        }

        if (children.length) {
          mBody.appendChild(el('h3', 'font-semibold mt-4', 'Contained models'))
          children.forEach(function (child) {
            var crow = navRow(
              'document',
              child.title || child.id,
              (child.storage && child.storage.concept) || '',
              function () {
                go({ focus: String(child.id), concept: '', element: '', field: '', matrix: '' })
              },
              isStructuralModel(child),
            )
            crow.setAttribute('data-explorer-child', String(child.id))
            crow.setAttribute('data-navigator-child', String(child.id))
            mBody.appendChild(crow)
          })
        }

        // Concept components of this model
        var conceptCounts = {}
        filteredList(rawInModel).forEach(function (e) {
          if (e && e.concept) conceptCounts[e.concept] = (conceptCounts[e.concept] || 0) + 1
        })
        var conceptNames = []
        ;(chosen.declaredConcepts || chosen.conceptNames || []).forEach(function (c) {
          if (c && conceptNames.indexOf(c) < 0) conceptNames.push(c)
        })
        Object.keys(conceptCounts).forEach(function (c) {
          if (conceptNames.indexOf(c) < 0) conceptNames.push(c)
        })
        if (current.q) conceptNames = conceptNames.filter(function (c) { return conceptCounts[c] > 0 })
        if (conceptNames.length) {
          mBody.appendChild(el('h3', 'font-semibold mt-4', 'Concepts'))
          var cWrap = el('div', 'nn-explorer-component-pills')
          conceptNames.forEach(function (cName) {
            var cBtn = button(
              cName + ' (' + String(conceptCounts[cName] || 0) + ')',
              function () {
                go({ focus: String(chosen.id), concept: cName, element: '', field: '', matrix: '' })
              },
              'nn-explorer-component-pill',
            )
            cBtn.setAttribute('data-explorer-concept', cName)
            cWrap.appendChild(cBtn)
          })
          mBody.appendChild(cWrap)
        }

        // Matrix components of this model
        var modelMatrices = matrices.filter(function (mx) {
          return mx && (!mx.modelId || String(mx.modelId) === String(chosen.id))
        })
        if (modelMatrices.length) {
          mBody.appendChild(el('h3', 'font-semibold mt-4', 'Matrices'))
          modelMatrices.forEach(function (mx) {
            var slug = String(mx.slug || mx.name || 'matrix')
            var mxRow = navRow(
              'matrix',
              mx.name || slug,
              (mx.source || '') + (mx.target ? ' × ' + mx.target : ''),
              function () {
                go({
                  focus: String(chosen.id),
                  concept: mx.source || mx.target || '',
                  matrix: slug,
                  element: '',
                  field: '',
                })
              },
            )
            mxRow.setAttribute('data-explorer-matrix', slug)
            mBody.appendChild(mxRow)
          })
        }

        var keptInModel = filteredList(rawInModel)
        var elHead = el('div', 'nn-explorer-section-head mt-4')
        elHead.appendChild(
          el('h3', 'font-semibold', 'Elements (' + String(keptInModel.length) + ')'),
        )
        renderModeToolbar(elHead, current.mode, function (mode) {
          go({ mode: mode })
        })
        mBody.appendChild(elHead)
        var elHost = el('div', 'nn-explorer-units-host')
        mBody.appendChild(elHost)
        if (keptInModel.length || current.q) {
          renderUnitCollection(elHost, keptInModel, rawInModel, String(chosen.id), modelHierarchy)
        }
        return
      }

      var concept = current.concept
      var conceptDef = (schema.concepts || []).find(function (c) {
        return c && c.name === concept
      })
      var fieldDefs = conceptDef && Array.isArray(conceptDef.fields) ? conceptDef.fields : []

      // 3. Field Level
      if (current.field) {
        applyFilterScope({ active: false })
        var fDef = fieldDefs.find(function (f) {
          return f && f.name === current.field
        })
        var fObj = sheetSection('field', current.field)
        fObj.body.appendChild(
          el(
            'p',
            'text-sm mt-2',
            fDef
              ? (fDef.type || 'text') + (fDef.description ? ' · ' + fDef.description : '')
              : 'Field definition not available.',
          ),
        )
        bodyHost.appendChild(fObj.section)
        return
      }

      // 4. Matrix Level
      if (current.matrix) {
        applyFilterScope({ active: false })
        var mxMatch = matrices.filter(function (mx) {
          return (
            mx &&
            (!mx.modelId || String(mx.modelId) === String(chosen.id)) &&
            String(mx.slug || mx.name || '') === String(current.matrix)
          )
        })
        var mxObj = sheetSection('matrix', current.matrix)
        var mxRenderHost = el('div', 'nn-explorer-matrix-host mt-2')
        mxObj.body.appendChild(mxRenderHost)
        bodyHost.appendChild(mxObj.section)
        if (mxMatch.length) {
          renderMatrices(doc, mxMatch, schema.concepts || [], String(chosen.id), {
            target: mxRenderHost,
          })
        } else {
          mxRenderHost.appendChild(el('p', null, 'Matrix not found in this model.'))
        }
        return
      }

      // 5. Concept Level
      if (!current.element) {
        var conceptMembers = rawInModel.filter(function (e) {
          return e.concept === concept
        })
        if (conceptDef && conceptDef.storage && conceptDef.storage.mode === 'distributed') {
          var fam = chosen.family || chosen.blueprint
          conceptMembers = elements.filter(function (e) {
            var owner = models.find(function (m) {
              return String(m.id) === String(e.modelId)
            })
            return e.concept === concept && owner && (!fam || (owner.family || owner.blueprint) === fam)
          })
        }
        var cAxes = inferHierarchyAxes(conceptMembers, models, schema)
        var cHierarchy = cAxes.length ? { axes: cAxes, models: models } : null
        applyFilterScope({
          active: true,
          elements: conceptMembers,
          models: models,
          sortable: true,
          hierarchy: cHierarchy,
          scope: {
            blueprint: String(chosen.blueprint || chosen.family || '').trim(),
            model: String(chosen.id),
            concept: concept,
            onNavigate: {
              model: function (id) {
                go(id ? { focus: String(id), concept: '', element: '', field: '', matrix: '' } : { focus: '' })
              },
              concept: function (c) {
                go({ focus: String(chosen.id), concept: c || '', element: '', field: '', matrix: '' })
              },
            },
          },
        })

        var cObj = sheetSection('section', concept)
        bodyHost.appendChild(cObj.section)
        var cBody = cObj.body

        if (fieldDefs.length) {
          cBody.appendChild(el('h3', 'font-semibold mt-4', 'Fields'))
          var fWrap = el('div', 'nn-explorer-component-pills')
          fieldDefs.forEach(function (fd) {
            var fb = button(fd.name + (fd.type ? ' (' + fd.type + ')' : ''), function () {
              go({ focus: String(chosen.id), concept: concept, field: fd.name, element: '', matrix: '' })
            })
            fb.setAttribute('data-explorer-field', fd.name)
            fWrap.appendChild(fb)
          })
          cBody.appendChild(fWrap)
        }

        var cMatrices = matrices.filter(function (mx) {
          if (!mx || (mx.modelId && String(mx.modelId) !== String(chosen.id))) return false
          var s = String(mx.source || mx.from || '').toLowerCase()
          var t = String(mx.target || mx.to || '').toLowerCase()
          return s === String(concept).toLowerCase() || t === String(concept).toLowerCase()
        })
        if (cMatrices.length) {
          cBody.appendChild(el('h3', 'font-semibold mt-4', 'Matrices'))
          cMatrices.forEach(function (mx) {
            var slug = String(mx.slug || mx.name || 'matrix')
            var mr = navRow(
              'matrix',
              mx.name || slug,
              (mx.source || '') + (mx.target ? ' × ' + mx.target : ''),
              function () {
                go({ focus: String(chosen.id), concept: concept, matrix: slug, element: '', field: '' })
              },
            )
            cBody.appendChild(mr)
          })
        }

        var keptMembers = filteredList(conceptMembers)
        var cHead = el('div', 'nn-explorer-section-head mt-4')
        cHead.appendChild(el('h3', 'font-semibold', 'Elements (' + String(keptMembers.length) + ')'))
        renderModeToolbar(cHead, current.mode, function (mode) {
          go({ mode: mode })
        })
        cBody.appendChild(cHead)
        var cHost = el('div', 'nn-explorer-units-host')
        cBody.appendChild(cHost)
        renderUnitCollection(cHost, keptMembers, conceptMembers, String(chosen.id), cHierarchy)
        return
      }

      // 6. Element (Knowledge Unit) Level
      applyFilterScope({ active: false })
      var item = elements.find(function (e) {
        return String(e.id) === current.element
      })
      if (!item) {
        bodyHost.appendChild(el('p', null, 'Element not found in this model.'))
        return
      }
      var fields = Object.keys(item.fields || {}).map(function (key) {
        return { name: key, value: item.fields[key], type: fieldTypeOf(schema, item.concept, key) }
      })
      var itemConceptDef = (schema.concepts || []).find(function (c) {
        return c.name === item.concept
      })
      ;(itemConceptDef && Array.isArray(itemConceptDef.fields) ? itemConceptDef.fields : []).forEach(
        function (def) {
          if (!def || !def.name || def.name === 'sources' || def.name === 'source') return
          if (Object.prototype.hasOwnProperty.call(item.fields || {}, def.name)) return
          fields.push({ name: def.name, value: '', type: def.type || def.widget || '' })
        },
      )
      var sheetOpts = current.step
        ? {
            payload: {
              viewData: {
                'procedure-run': { focusStep: current.step },
                'procedure-card': { focusStep: current.step },
              },
            },
          }
        : undefined
      var cardActions = buildCardActions()
      var card = UI.ElementCard(
        {
          id: item.id,
          name: item.name,
          conceptId: item.concept,
          description: item.description,
          fields: fields,
          relations: item.relations || [],
          incomingRelations: incoming[item.id] || [],
          citations: item.citations,
          tags: getElementEffectiveTags(item),
          path: canonicalElementAddress(item, chosen.id) || null,
        },
        {
          doc: doc,
          domId: 'el-' + String(item.id || ''),
          modelId: chosen.id,
          byId: refs,
          collapsible: false,
          sheet: elementSheetMount(doc, item, incoming, sheetOpts),
          // The affordances the card has everywhere else: tag filter, knowledge links,
          // references, avatars and the citation reader.
          onTag: cardActions.onTag,
          onKnowledge: cardActions.onKnowledge,
          isKnowledgeBound: cardActions.isKnowledgeBound,
          referenceIndex: (doc.__nnConsoleState && doc.__nnConsoleState.referenceIndex) || null,
          onReference: cardActions.onReference,
          onRef: function (refId) {
            var target = refs && isObject(refs[String(refId)]) ? refs[String(refId)] : null
            if (target) renderRefDialog(doc, target)
          },
          userOf: userNamed,
          renderAvatar: renderAvatar,
          onCite: function (citeData) {
            var fName = citeData && citeData.field
            var elCitations =
              item.citations && typeof item.citations === 'object' ? item.citations : {}
            var list = fName && Array.isArray(elCitations[fName]) ? elCitations[fName] : []
            if (citeData && citeData.entry) list = [citeData.entry]
            renderCitationDialog(doc, fName || item.name || item.id, list, item.name)
          },
        },
      )
      wireCardMedia(doc, card, item, conceptMetaOf(schema.concepts || [], item.concept).hexColor)
      var cardHead = card.querySelector('.nn-card-head')
      if (cardHead) cardHead.insertBefore(levelBadge('element', isStructuralModel(chosen)), cardHead.firstChild)
      bodyHost.appendChild(card)

      if (item.concept === 'Artifact' && current.run) {
        var recorded = runRecordedForArtifact({ model: model }, item, current.run)
        var valueBlock = recorded ? artifactRunValueNode(doc, recorded) : null
        if (valueBlock) {
          var sheetHost = card.querySelector('.nn-element-sheet, .nn-ku-sheet, .nn-card-body') || card
          sheetHost.appendChild(valueBlock)
        }
      }

      var storage = chosen.storage || {}
      if (
        storage.kind === 'instance' &&
        storage.concept === item.concept &&
        String(storage.slug) === String(item.slug || String(item.id).split('@').pop())
      ) {
        var parentM = parentModel(chosen)
        if (children.length || parentM) {
          var containment = el('section', 'nn-navigator-relations')
          containment.appendChild(el('h3', 'nn-navigator-relations-title', 'Containment'))
          if (parentM) {
            containment.appendChild(
              navRow('document', parentM.title || parentM.id, 'Contained by', function () {
                go({ focus: String(parentM.id), concept: '', element: '', field: '', matrix: '' })
              }),
            )
          }
          children.forEach(function (ch) {
            var containedRow = navRow('document', ch.title || ch.id, 'Contains', function () {
                go({ focus: String(ch.id), concept: '', element: '', field: '', matrix: '' })
              })
            containedRow.setAttribute('data-navigator-contained', String(ch.id))
            containment.appendChild(containedRow)
          })
          bodyHost.appendChild(containment)
        }
      }

      // 1-hop Relations
      var outgoing = []
      var seenRel = {}
      var atChar = String.fromCharCode(64)
      ;(item.relations || []).forEach(function (edge) {
        if (!edge || !edge.target) return
        var tgt = String(edge.target)
        var fullTgt = tgt.indexOf(atChar) >= 0 ? tgt : String(chosen.id) + atChar + tgt
        var key = String(edge.field || '') + '\0' + fullTgt
        if (seenRel[key]) return
        seenRel[key] = true
        outgoing.push({ field: edge.field || '', target: fullTgt })
      })
      Object.keys(item.fields || {}).forEach(function (key) {
        var vals = Array.isArray(item.fields[key]) ? item.fields[key] : [item.fields[key]]
        vals.forEach(function (v) {
          if (typeof v !== 'string') return
          var tr = v.trim()
          if (tr.charAt(0) !== '@') return
          var ref = tr.slice(1)
          var fullRef = ref.indexOf(atChar) >= 0 ? ref : String(chosen.id) + atChar + ref
          var k2 = key + '\0' + fullRef
          if (!seenRel[k2]) {
            seenRel[k2] = true
            outgoing.push({ field: key, target: fullRef })
          }
        })
      })
      var incEdges = (incoming[item.id] || []).map(function (e) {
        return { direction: 'in', field: e.field || 'link', address: e.target }
      })
      var relItems = outgoing
        .map(function (e) {
          return { direction: 'out', field: e.field || 'link', address: e.target }
        })
        .concat(incEdges)
      if (relItems.length) {
        var relBlock = el('section', 'nn-navigator-relations')
        relBlock.setAttribute('data-navigator-graph', 'true')
        relBlock.appendChild(el('h3', 'nn-navigator-relations-title', 'Relations'))
        var rList = el('ul', 'nn-navigator-relations-list')
        relItems.forEach(function (rel) {
          var li = el('li', 'nn-navigator-relations-item')
          li.setAttribute('data-navigator-direction', rel.direction)
          li.appendChild(
            el('span', 'nn-navigator-relations-dir', rel.direction === 'out' ? 'Points to' : 'Pointed to by'),
          )
          li.appendChild(el('span', 'nn-navigator-relations-field', rel.field))
          var tgtEl = elements.find(function (e) {
            var address = String(rel.address || '')
            return String(e.id) === address ||
              (e.modelId && String(e.modelId) + '@' + String(e.slug || e.id) === address)
          })
          if (tgtEl) {
            var rb = button(tgtEl.name || tgtEl.id, function () {
              go({
                focus: String(tgtEl.modelId || fallbackModelId),
                concept: tgtEl.concept,
                element: String(tgtEl.id),
                from: hashOf(current),
              })
            })
            rb.classList.add('nn-navigator-relations-target')
            li.appendChild(rb)
          } else {
            li.appendChild(el('span', 'nn-navigator-relations-target', rel.address || '(unresolved)'))
          }
          rList.appendChild(li)
        })
        relBlock.appendChild(rList)
        bodyHost.appendChild(relBlock)
      }
    }

    function render() {
      isRendering = true
      try {
        host.innerHTML = ''
        var subBar = el('div', 'nn-explorer-subbar')
        var subNav = el('nav', 'nn-explorer-subtabs tabs tabs-bordered gap-1')
        subNav.setAttribute('aria-label', 'Navigator views')
        var subNavList = el('div', 'nn-explorer-subtabs-list')
        ;[
          { id: 'browse', label: 'Browse', show: true },
          {
            id: 'files',
            label:
              'Files' +
              (filesPayload && Array.isArray(filesPayload.inventory)
                ? ' (' + String(filesPayload.inventory.length) + ')'
                : ''),
            show: hasFiles,
          },
          {
            id: 'matrices',
            label: 'Matrices (' + String(matrices.length) + ')',
            show: hasMatrices,
          },
        ].forEach(function (tabDef) {
          if (!tabDef.show) return
          var on = current.sub === tabDef.id
          var btn = el(
            'button',
            'nn-view-tab nn-view-subtab nn-explorer-subtab' + (on ? ' active' : ''),
            tabDef.label,
          )
          btn.type = 'button'
          btn.setAttribute('data-explorer-subtab', tabDef.id)
          btn.setAttribute('aria-current', on ? 'page' : 'false')
          btn.addEventListener('click', function () {
            go({ sub: tabDef.id })
          })
          subNavList.appendChild(btn)
        })
        subNav.appendChild(subNavList)
        subBar.appendChild(subNav)

        var subControls = el('div', 'nn-explorer-subcontrols')
        var helpBtn = el(
          'button',
          'nn-explorer-info-btn' + (helpOpen ? ' active' : ''),
        )
        helpBtn.type = 'button'
        helpBtn.setAttribute('data-explorer-info-btn', 'true')
        helpBtn.setAttribute('aria-expanded', helpOpen ? 'true' : 'false')
        helpBtn.setAttribute('aria-label', helpOpen ? 'Hide help' : 'Show help')
        helpBtn.setAttribute('title', helpOpen ? 'Hide help' : 'Show help')
        helpBtn.innerHTML = iconMarkup('info', 16) || '<span aria-hidden="true">i</span>'
        helpBtn.addEventListener('click', function (e) {
          if (e && typeof e.stopPropagation === 'function') e.stopPropagation()
          helpOpen = !helpOpen
          if (helpOpen && current.sub !== 'browse') go({ sub: 'browse' })
          else render()
        })
        subControls.appendChild(helpBtn)
        subBar.appendChild(subControls)
        host.appendChild(subBar)

        var bodyHost = el('div', 'nn-explorer-body')
        host.appendChild(bodyHost)

        if (current.sub === 'files' && hasFiles) {
          applyFilterScope({ active: false })
          var filesHost = el('section', 'nn-explorer-files-host')
          filesHost.innerHTML =
            '<div class="nn-files-toolbar">' +
            '<div class="nn-files-view-toggle">' +
            '<button type="button" class="nn-btn nn-btn-sm active" data-mode="explorer">Browse files</button>' +
            '<button type="button" class="nn-btn nn-btn-sm" data-mode="pipeline">Processing stages</button>' +
            '</div>' +
            '<div class="nn-files-toolbar-actions"><span class="nn-files-stat-pill"></span></div>' +
            '</div>' +
            '<div class="nn-files-view-container view-mode-explorer">' +
            '<div class="nn-files-split">' +
            '<aside class="nn-files-sidebar" aria-label="Workspace Files Categories"></aside>' +
            '<div class="nn-files-detail" aria-label="File Details and Dashboard"></div>' +
            '</div>' +
            '<div class="nn-files-pipeline" aria-label="5-stage processing" style="display: none;"></div>' +
            '</div>'
          bodyHost.appendChild(filesHost)
          renderFilesTab(doc, filesPayload, {
            host: filesHost,
            elements: elements,
            changes: Array.isArray(model.changes) ? model.changes : [],
            onReveal: openDescriptorInExplorer,
            onPath: function (path) {
              if (!doc.location || (parseViewHash(doc.location.hash).path || '') === path) return
              doc.location.hash = buildViewHash('navigator', current.q || '', '#navigator&sub=files', { path: path })
            },
          })
          return
        }

        if (current.sub === 'matrices' && hasMatrices) {
          applyFilterScope({ active: false })
          var mxHost = el('div', 'nn-explorer-matrices-host')
          bodyHost.appendChild(mxHost)
          renderMatrices(doc, matrices, schema.concepts || [], fallbackModelId, { target: mxHost })
          return
        }

        renderBrowse(bodyHost)
      } finally {
        isRendering = false
        // Review mode decorates cards (change state, proposal anchors) on this signal; the
        // shell only emits it for #nn-content, so the view announces its own panel.
        var RenderedEvent =
          (doc.defaultView && doc.defaultView.CustomEvent) ||
          (typeof CustomEvent !== 'undefined' ? CustomEvent : null)
        if (RenderedEvent) doc.dispatchEvent(new RenderedEvent('nn:rendered', { detail: { root: host } }))
      }
    }

    if (ctx.filter && typeof ctx.filter.configure === 'function') {
      ctx.filter.configure({
        active: true,
        elements: elements,
        models: models,
        sortable: true,
        onChange: function (_filtered, q, metaInfo) {
          var nextQ = String(q || '')
          var nextSort = (metaInfo && metaInfo.sort && metaInfo.sort.key) || ''
          var nextDir = (metaInfo && metaInfo.sort && metaInfo.sort.dir) || ''
          var nextG = String((metaInfo && metaInfo.hierarchy) || '')
          if (
            nextQ === String(current.q || '') &&
            nextSort === String(current.sort || '') &&
            nextDir === String(current.dir || '') &&
            nextG === String(current.g || '')
          ) {
            return
          }
          current = Object.assign({}, current, {
            sub: nextQ !== String(current.q || '') ? 'browse' : current.sub,
            q: nextQ,
            sort: nextSort,
            dir: nextDir,
            g: nextG,
          })
          if (!isRendering) render()
        },
      })
    }

    function onHash() {
      var hashStr = String((doc.location && doc.location.hash) || '')
      var tab = parseViewHash(hashStr).tab
      if (['navigator', 'explorer', 'files', 'matrices'].indexOf(tab) >= 0 ||
          parseAddressHash(hashStr, { models: models, elements: elements })) {
        current = parseState()
        render()
      }
    }
    if (doc.defaultView) doc.defaultView.addEventListener('nn:hashchange', onHash)
    current = parseState()
    render()
    return {
      onShow: function () {
        current = parseState()
        render()
      },
      destroy: function () {
        if (doc.defaultView) doc.defaultView.removeEventListener('nn:hashchange', onHash)
      },
    }
  }

