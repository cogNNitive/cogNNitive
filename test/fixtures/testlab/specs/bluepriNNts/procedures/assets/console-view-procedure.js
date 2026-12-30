/*
 * procedures/assets/console-view-procedure.js -- the Procedures console view.
 *
 * Top-level operational index with three horizontal tabs:
 *   1. Definition (N) -- searchable call tree of procedure definitions, including
 *                        nested called procedures and a linked blueprint procedure list.
 *   2. Runs (M)       -- generic element table of all runs; a click on the name pill
 *                        navigates into the console Navigator on that Procedure Run's
 *                        custom sheet.
 *   3. Pending (K)    -- always visible (visually inactive when 0); lists only runs
 *                        waiting on a human turn ("Your turn") and jumps directly to the
 *                        execution at the exact step awaiting action.
 */
registerView({
  title: 'Procedure',
  icon: 'list',
  order: 20,
  kind: 'editable',
  mount: function (ctx) {
    var doc = ctx.container.ownerDocument
    var host = doc.defaultView || (typeof globalThis !== 'undefined' ? globalThis : null)
    var model = (ctx.payload && ctx.payload.model) || {}
    var schema = (ctx.payload && ctx.payload.schema) || {}
    var meta = model.meta || {}
    var entries = Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []
    var elements = Array.isArray(model.elements) ? model.elements : []
    var store = ctx.store && typeof ctx.store.propose === 'function' ? ctx.store : null

    var container = ctx.container
    container.innerHTML = ''
    container.classList.add('nn-procedure-tree-view')

    function makeEl(tag, cls, text) {
      var el = doc.createElement(tag)
      if (cls) el.className = cls
      if (text !== undefined && text !== null) el.textContent = String(text)
      return el
    }

    // Blueprint procedures reach the console through `schema.procedures` (the model's
    // parent_spec catalog: the blueprint's own `procedures/` folder, aggregated across every
    // model) even when the export carries no `procedureGraphs` yet. They join the Definition
    // table as ordinary rows (Blueprint column names the blueprint), so the view has one list.
    function blueprintNameOf(p) {
      var by = String((p && (p.source || (p.def && p.def.scope))) || '')
      if (by.indexOf('bluepriNNt:') === 0) by = by.slice('bluepriNNt:'.length)
      return by || 'blueprint'
    }

    // The blueprint-addressed file the exporter uses for a catalog procedure
    // (`bluepriNNt:<pkg>/procedures/<doc>`), so two blueprints may share a doc path.
    function blueprintProcedureFileOf(p) {
      var scope = String((p && ((p.def && p.def.scope) || p.source)) || '')
      var doc = String((p && ((p.def && p.def.doc) || p.path)) || '').replace(/^\.\//, '')
      if (scope.indexOf('bluepriNNt:') === 0 && doc) return scope + '/' + doc
      return String((p && (p.path || doc)) || '')
    }

    function listedBlueprintProcedures() {
      return (Array.isArray(schema.procedures) ? schema.procedures : []).filter(function (p) {
        if (!p || p.status === 'shadowed') return false
        var files = [String((p && p.path) || ''), blueprintProcedureFileOf(p)]
        for (var i = 0; i < entries.length; i++) {
          if (entries[i] && files.indexOf(String(entries[i].file || '')) >= 0) return false
        }
        return true
      })
    }

    function shortProcName(file) {
      var base = String(file || '')
        .split('/')
        .pop()
        .replace(/\.md$/i, '')
      base = base.replace(/_procedures_NN$/i, '').replace(/_procedures$/i, '')
      base = base.replace(/_/g, ' ').trim()
      return base ? base.charAt(0).toUpperCase() + base.slice(1) : ''
    }

    function procedureElementOf(entry) {
      if (!entry) return null
      for (var i = 0; i < elements.length; i++) {
        var el = elements[i]
        if (el && el.concept === 'Procedure' && el.modelFile === entry.file) return el
      }
      return null
    }

    function runElementOf(run) {
      if (!run) return null
      for (var i = 0; i < elements.length; i++) {
        var el = elements[i]
        if (
          el &&
          el.concept === 'Procedure Run' &&
          (String(el.slug) === String(run.id) || (run.file && el.modelFile === run.file))
        ) {
          return el
        }
      }
      return null
    }

    function procDisplayName(entry) {
      var el = procedureElementOf(entry)
      // The document's own title comes before the file name: an entry the scope chain reports
      // (a scope procedure under `procedures/` that no model loop carried) has no Procedure
      // element in this export, and `entry.file` alone spelled a file stem where the document
      // already carries its title.
      return (
        (el && el.name) ||
        (entry && entry.title) ||
        (entry && entry.name) ||
        shortProcName(entry && entry.file) ||
        (entry && entry.file) ||
        'Procedure'
      )
    }

    function getStepper() {
      return (
        (host && host.nnProcedureStepper) ||
        (typeof nnProcedureStepper !== 'undefined' ? nnProcedureStepper : null)
      )
    }

    function allDrafts() {
      if (!store || typeof store.drafts !== 'function') return []
      var list = store.drafts()
      return Array.isArray(list) ? list : []
    }

    function allRunsList() {
      var out = []
      entries.forEach(function (entry) {
        ;(Array.isArray(entry.runs) ? entry.runs : []).forEach(function (run) {
          out.push({ entry: entry, run: run })
        })
      })
      return out
    }

    function currentInbox() {
      var stepper = getStepper()
      if (!stepper || typeof stepper.inboxOf !== 'function') return []
      return stepper.inboxOf(entries, allDrafts())
    }

    function runStatusCode(run) {
      var st = run && run.state
      if (!st) return 'unknown'
      if (st.drift) return 'drift'
      if (st.paused) return 'paused'
      if (st.crashed) return 'crashed'
      return st.status || 'open'
    }

    function runStatusLabel(run) {
      var code = runStatusCode(run)
      var labels = {
        open: 'Open',
        completed: 'Completed',
        failed: 'Failed',
        cancelled: 'Cancelled',
        paused: 'Paused',
        drift: 'Needs rebase',
        crashed: 'Crashed',
        unknown: 'Unknown',
      }
      return labels[code] || code
    }

    // View state: opens on Definition by default.
    // Inline fallback state is only used in headless environments where the console Navigator tab is absent.
    var filterApi =
      ctx.filter && typeof ctx.filter.configure === 'function' ? ctx.filter : null
    var shellQuery =
      filterApi && typeof filterApi.getQuery === 'function' ? String(filterApi.getQuery() || '') : ''
    var shellSort =
      filterApi && typeof filterApi.getSort === 'function'
        ? filterApi.getSort() || { key: '', dir: 'asc' }
        : { key: '', dir: 'asc' }
    var shellVisibleIds = null
    var isRendering = false
    var activeTab = 'definition'
    var defTreeSearch = ''
    var inlineDetail = null
    var execSearch = ''
    var execStatusFilter = 'all'
    var execProcFilter = ''
    var execSort = { key: 'name', dir: 'asc' }

    function applyFilterScope(cfg) {
      if (filterApi && typeof filterApi.setScope === 'function') {
        filterApi.setScope(cfg)
      }
    }

    function isTerminalRunCode(code) {
      return code === 'completed' || code === 'failed' || code === 'cancelled'
    }

    function buildDefinitionRows() {
      var owners = {}
      var rows = entries.map(function (entry) {
        var el = procedureElementOf(entry)
        var id = (el && el.id) || entry.file || entry.title || 'procedure'
        owners[String(id)] = entry
        var stepCount = entry.graph && entry.graph.steps ? Object.keys(entry.graph.steps).length : 0
        var runCount = Array.isArray(entry.runs) ? entry.runs.length : 0
        var fields = (el && el.fields) || {}
        return {
          id: String(id),
          slug: entry.graph && entry.graph.procedure ? String(entry.graph.procedure.slug || '') : '',
          modelFile: String(entry.file || ''),
          parentSlug: '',
          name: procDisplayName(entry),
          concept: 'Procedure',
          blueprint: 'procedures',
          modelId: (el && el.modelId) || String(meta.modelId || meta.model || ''),
          fields: {
            definition_file: String(entry.file || ''),
            category: fields.category ? String(fields.category) : '',
            steps: String(stepCount),
            runs: String(runCount),
            summary: fields.summary ? String(fields.summary) : '',
            blueprint: blueprintOfEntry(entry, el),
          },
        }
      })
      listedBlueprintProcedures().forEach(function (p) {
        var id = 'blueprint@' + String(p.id || p.path || p.name || 'procedure')
        owners[String(id)] = p
        rows.push({
          id: String(id),
          slug: String(p.slug || p.procedureSlug || ''),
          modelFile: String(p.path || ''),
          parentSlug: '',
          name: p.name || p.id || shortProcName(p.path) || p.path || 'Procedure',
          concept: 'Procedure',
          blueprint: blueprintNameOf(p),
          modelId: String(meta.modelId || meta.model || ''),
          fields: {
            definition_file: String(p.path || ''),
            category: '',
            steps: '',
            runs: '',
            summary: '',
            blueprint: blueprintNameOf(p),
          },
        })
      })
      return { rows: rows, owners: owners }
    }

    function blueprintOfEntry(entry, el) {
      var origin = entry && entry.origin
      if (origin && origin.kind === 'blueprint' && origin.blueprint) return String(origin.blueprint)
      if (entry && entry.blueprint) return String(entry.blueprint)
      if (el && el.family) return String(el.family)
      return 'procedures'
    }

    function definitionHierarchy(rows) {
      var byFile = {}
      var byProcedureSlug = {}
      rows.forEach(function (row) {
        var file = String((row.fields && row.fields.definition_file) || '')
        if (file) byFile[file] = row
        var entry = entries.find(function (candidate) { return String(candidate.file || '') === file })
        var procedureSlug = entry && entry.graph && entry.graph.procedure && entry.graph.procedure.slug
        if (procedureSlug) byProcedureSlug[String(procedureSlug)] = (byProcedureSlug[String(procedureSlug)] || []).concat(row)
        // A call into another package is written `<package>/<slug>`.
        var shipper = entry && entry.origin && entry.origin.kind === 'blueprint' ? entry.origin.blueprint : ''
        if (procedureSlug && shipper) {
          var qualifiedKey = String(shipper) + '/' + String(procedureSlug)
          byProcedureSlug[qualifiedKey] = (byProcedureSlug[qualifiedKey] || []).concat(row)
        }
      })
      entries.forEach(function (entry) {
        var parent = byFile[String(entry.file || '')]
        if (!parent || !entry.graph || !entry.graph.steps) return
        Object.keys(entry.graph.steps).forEach(function (slug) {
          var step = entry.graph.steps[slug] || {}
          var targetSlug = String(step.call || '')
          if (!targetSlug || targetSlug.charAt(0) === '{') return
          var targets = byProcedureSlug[targetSlug] || []
          if (targets.length !== 1) return
          var child = targets[0]
          if (!child || child.id === parent.id) return
          ;(child.calledFrom || (child.calledFrom = [])).push(parent.id)
        })
      })
      rows.forEach(function (row) {
        if (row.calledFrom && row.calledFrom.length === 1) row.parentSlug = String(row.calledFrom[0])
      })
      return rows
    }

    function openDefinitionElement(element) {
      var file = String(element && element.fields && element.fields.definition_file || element && element.modelFile || '')
      var entry = entries.find(function (candidate) { return String(candidate.file || '') === file })
      if (entry) openProcedureTarget(entry)
      else {
        var id = String(element && element.id || '')
        var blueprintEntry = listedBlueprintProcedures().find(function (candidate) {
          return 'blueprint@' + String(candidate.id || candidate.path || candidate.name || 'procedure') === id
        })
        if (blueprintEntry) openProcedureTarget(blueprintEntry)
      }
    }

    function renderDefinitionBrowser() {
      var tableHost = makeEl('div', 'proc-all-runs-table ptv-definition-browser')
      stage.appendChild(tableHost)
      var built = buildDefinitionRows()
      var rt = host && host.nnConsole
      if (!rt || typeof rt.mountElementTable !== 'function') {
        tableHost.appendChild(makeEl('div', 'empty-state', 'The shared Navigator is unavailable.'))
        return
      }
      var rows = definitionHierarchy(built.rows)
      var filteredRows = shellVisibleIds
        ? rows.filter(function (row) { return shellVisibleIds.has(String(row.id)) })
        : rows
      var hierarchy = {
        axes: [{
          id: 'procedure-calls',
          label: 'Procedure calls',
          shortLabel: 'Calls',
          resolver: 'parentSlug',
        }],
        value: 'procedure-calls',
      }
      rt.mountElementTable(doc, filteredRows, [], schema.concepts || [], shellSort, schema, function (key) {
        shellSort = { key: key, dir: shellSort.key === key && shellSort.dir !== 'desc' ? 'desc' : 'asc' }
        render()
      }, String(meta.modelId || meta.model || ''), {
        target: tableHost,
        hierarchy: hierarchy,
        onPick: openDefinitionElement,
        actionAttributes: function (element) {
          return { 'data-proc-file': element.modelFile || '' }
        },
      })
    }

    function buildRunsRows(runs, inbox, applyLocalFilters) {
      var turnByRun = {}
      inbox.forEach(function (item) {
        turnByRun[String(item.run.id)] = item
      })
      var owners = {}
      var rows = []
      runs.forEach(function (pair) {
        var entry = pair.entry
        var run = pair.run
        if (applyLocalFilters && execProcFilter && entry.file !== execProcFilter) return
        var code = runStatusCode(run)
        var waiting = !!turnByRun[String(run.id)]
        if (applyLocalFilters) {
          if (execStatusFilter === 'open' && code !== 'open' && code !== 'paused') return
          if (execStatusFilter === 'completed' && code !== 'completed') return
          if (execStatusFilter === 'other' && (code === 'open' || code === 'completed')) return
        }
        owners[String(run.id)] = pair
        var st = run.state || {}
        var seq = run.seq !== undefined ? run.seq : run.model && run.model.seq
        var stepObj =
          st.currentStep && entry.graph && entry.graph.steps && entry.graph.steps[st.currentStep]
        rows.push({
          id: String(run.id),
          name: String(run.id),
          concept: 'Procedure Run',
          blueprint: 'runs',
          modelId: String(run.id),
          lifecycle: { value: code, terminal: isTerminalRunCode(code) },
          fields: {
            procedure: procDisplayName(entry),
            status: runStatusLabel(run),
            current_step: (stepObj && stepObj.name) || st.currentStep || '',
            waiting_for: waiting ? 'Your turn' : '',
            seq: seq === undefined || seq === null ? '' : String(seq),
          },
        })
      })
      return { rows: rows, owners: owners }
    }

    var root = makeEl('div', 'ptv-root')
    var bpCount = listedBlueprintProcedures().length
    if (!entries.length && !bpCount) {
      container.appendChild(makeEl('div', 'empty-state', 'No procedures in this export.'))
      return {
        ok: true,
        procedures: 0,
        unmount: function () {
          container.innerHTML = ''
        },
      }
    }
    var topTabs = makeEl('nav', 'ptv-top-tabs')
    topTabs.setAttribute('role', 'tablist')
    topTabs.setAttribute('aria-label', 'Procedures sections')
    var stage = makeEl('div', 'ptv-stage')
    root.appendChild(topTabs)
    root.appendChild(stage)
    container.appendChild(root)

    function openProcedureTarget(entry) {
      if (entry && entry.path && !entry.file) {
        // A blueprint procedure from `schema.procedures` has no model element in this
        // export: resolve the graph entry the exporter addressed for it, or keep the
        // lightweight summary card when the export carries no graph at all.
        var stored = entries.find(function (candidate) {
          return (
            candidate &&
            (String(candidate.file || '') === String(entry.path || '') ||
              String(candidate.file || '') === blueprintProcedureFileOf(entry))
          )
        })
        if (!stored) {
          inlineDetail = { kind: 'blueprint', entry: entry }
          render()
          return
        }
        entry = stored
      }
      var existing = procedureElementOf(entry)
      var procEl = existing || {
        id: 'procedure@' + (entry.file || 'proc'),
        slug: (entry.file || 'proc').replace(/[^a-z0-9]+/gi, '-').toLowerCase(),
        name: procDisplayName(entry),
        concept: 'Procedure',
        fields: {},
        modelFile: entry.file,
      }
      var stepper = getStepper()
      if (
        existing &&
        stepper &&
        typeof stepper.navigateToElementInConsole === 'function' &&
        stepper.navigateToElementInConsole(doc, model, procEl)
      ) {
        return
      }
      inlineDetail = { kind: 'procedure', entry: entry, element: procEl }
      render()
    }

    function openRunTarget(entry, run, stepSlug) {
      var existingRun = runElementOf(run)
      var runEl = existingRun || {
        id: String(run.id) + '@' + String(run.id),
        slug: String(run.id),
        name: String(run.id),
        concept: 'Procedure Run',
        fields: { procedure: entry.file || '', state: runStatusCode(run) },
        modelFile: run.file || '',
        modelId: String(run.id),
      }
      var stepper = getStepper()
      if (
        existingRun &&
        stepper &&
        typeof stepper.navigateToElementInConsole === 'function' &&
        stepper.navigateToElementInConsole(
          doc,
          model,
          runEl,
          stepSlug ? { step: stepSlug } : undefined,
        )
      ) {
        return
      }
      inlineDetail = {
        kind: 'run',
        entry: entry,
        run: run,
        element: runEl,
        focusStep: stepSlug || null,
      }
      render()
    }

    function renderTopTabs(runs, inbox) {
      topTabs.innerHTML = ''
      // If pending dropped to 0 while on Pending tab, return cleanly to Definition.
      if (activeTab === 'pending' && !inbox.length && !inlineDetail) {
        activeTab = 'definition'
      }
      var defs = [
        { id: 'graph', label: 'Graph', count: entries.length, inactive: false },
        { id: 'tree', label: 'Tree', count: entries.length, inactive: false },
        { id: 'definition', label: 'Definition', count: entries.length + listedBlueprintProcedures().length, inactive: false },
        { id: 'runs', label: 'Runs', count: runs.length, inactive: false },
        {
          id: 'pending',
          label: 'Pending',
          count: inbox.length,
          inactive: inbox.length === 0,
          accent: inbox.length > 0,
        },
      ]
      defs.forEach(function (t) {
        var isActive = activeTab === t.id && !inlineDetail
        var btn = makeEl(
          'button',
          'ptv-top-tab' +
            (isActive ? ' active' : '') +
            (t.inactive ? ' is-inactive' : '') +
            (t.accent ? ' has-pending' : ''),
        )
        btn.type = 'button'
        btn.setAttribute('role', 'tab')
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false')
        btn.setAttribute('data-proc-tab', t.id)
        if (t.inactive) {
          btn.disabled = true
          btn.setAttribute('aria-disabled', 'true')
          btn.title = 'No pending actions waiting on you'
        }
        btn.appendChild(makeEl('span', 'ptv-top-tab-label', t.label))
        btn.appendChild(makeEl('span', 'ptv-top-tab-count', String(t.count)))
        if (!t.inactive) {
          btn.addEventListener('click', function () {
            activeTab = t.id
            inlineDetail = null
            render()
          })
        }
        topTabs.appendChild(btn)
      })
    }

    function renderBlueprintProcedureDetail(detail) {
      var bp = detail.entry
      var bar = makeEl('div', 'ptv-stage-bar')
      var backBtn = makeEl('button', 'ptv-back-btn', '\u2190 All procedures')
      backBtn.type = 'button'
      backBtn.setAttribute('data-def-back', '')
      backBtn.addEventListener('click', function () {
        inlineDetail = null
        render()
      })
      bar.appendChild(backBtn)
      stage.appendChild(bar)
      var box = makeEl('div', 'ptv-blueprint-detail')
      box.appendChild(makeEl('h3', 'ptv-blueprint-detail-name', bp.name || bp.id || bp.path))
      if (bp.path) box.appendChild(makeEl('code', 'ptv-blueprint-detail-path', bp.path))
      box.appendChild(makeEl('span', 'ptv-blueprint-detail-source', blueprintNameOf(bp)))
      box.appendChild(
        makeEl(
          'p',
          'ptv-blueprint-detail-hint',
          'Run a procedure with the agent (procedure_start) or open its document in the blueprint.',
        ),
      )
      stage.appendChild(box)
    }

    function renderInlineFallbackDetail() {
      if (inlineDetail.kind === 'blueprint') {
        renderBlueprintProcedureDetail(inlineDetail)
        return
      }
      var bar = makeEl('div', 'ptv-stage-bar')
      var backLabel = inlineDetail.kind === 'run' ? '← All runs' : '← All procedures'
      var backBtn = makeEl('button', 'ptv-back-btn', backLabel)
      backBtn.type = 'button'
      backBtn.setAttribute(inlineDetail.kind === 'run' ? 'data-run-back' : 'data-def-back', '')
      backBtn.addEventListener('click', function () {
        inlineDetail = null
        render()
      })
      bar.appendChild(backBtn)
      stage.appendChild(bar)

      var rt = host && host.nnConsole
      var ui = host && host.nnUI
      var sheetId = inlineDetail.kind === 'run' ? 'procedure-run' : 'procedure-card'
      var viewData = {}
      viewData[sheetId] =
        inlineDetail.kind === 'run'
          ? {
              entry: inlineDetail.entry,
              run: inlineDetail.run,
              focusStep: inlineDetail.focusStep,
              store: store,
              onOpenDefinition: function (entry) {
                openProcedureTarget(entry)
              },
            }
          : {
              entry: inlineDetail.entry,
              store: store,
              onOpenRun: function (entry, run) {
                openRunTarget(entry, run)
              },
            }

      var el = inlineDetail.element
      if (rt && typeof rt.elementSheetMount === 'function' && ui && typeof ui.ElementCard === 'function') {
        var sheet = rt.elementSheetMount(doc, el, null, {
          payload: { schema: schema, model: model, meta: meta, viewData: viewData },
        })
        if (sheet) {
          var fields = el.fields && typeof el.fields === 'object' ? el.fields : {}
          var card = ui.ElementCard(
            {
              id: el.id,
              name: el.name,
              conceptId: el.concept,
              description: el.description,
              fields: Object.keys(fields).map(function (k) {
                return { name: k, value: fields[k] }
              }),
              relations: el.relations || [],
              citations: el.citations,
            },
            { doc: doc, modelId: el.modelId || '', collapsible: false, open: true, sheet: sheet },
          )
          card.classList.add('ptv-outer-sheet-card')
          stage.appendChild(card)
          return
        }
      }
      var fallbackHost = makeEl('div', 'ptv-outer-sheet-fallback')
      var stepper = getStepper()
      var fn =
        inlineDetail.kind === 'run'
          ? stepper && stepper.mountRunSheet
          : stepper && stepper.mountProcedureSheet
      if (typeof fn === 'function') {
        fn({
          doc: doc,
          container: fallbackHost,
          unitData: el,
          payload: { schema: schema, model: model, meta: meta, viewData: viewData },
          viewData: viewData[sheetId],
          store: store,
        })
      }
      stage.appendChild(fallbackHost)
    }

    function renderRunsTable(runs, inbox) {
      var wrap = makeEl('section', 'ptv-index-section')
      wrap.setAttribute('data-all-runs', '')

      if (filterApi) {
        var unifiedBuilt = buildRunsRows(runs, inbox, false)
        applyFilterScope({
          active: true,
          elements: unifiedBuilt.rows,
                    sortable: true,
          promote: ['procedure', 'status'],
        })
      } else {
        var filters = makeEl('div', 'ptv-exec-filters')
        var search = makeEl('input', 'ptv-search')
        search.type = 'search'
        search.value = execSearch
        search.placeholder = 'Search runs...'
        search.setAttribute('aria-label', 'Search all runs')
        search.setAttribute('data-all-runs-search', '')
        filters.appendChild(search)

        var procFilterSel = makeEl('select', 'ptv-select')
        procFilterSel.setAttribute('aria-label', 'Filter by procedure')
        var allOpt = doc.createElement('option')
        allOpt.value = ''
        allOpt.textContent = 'All procedures'
        procFilterSel.appendChild(allOpt)
        entries.forEach(function (e) {
          var o = doc.createElement('option')
          o.value = e.file || ''
          o.textContent = procDisplayName(e)
          if (execProcFilter === o.value) o.selected = true
          procFilterSel.appendChild(o)
        })
        procFilterSel.addEventListener('change', function () {
          execProcFilter = procFilterSel.value
          refreshTable()
        })
        filters.appendChild(procFilterSel)

        var chips = makeEl('div', 'ptv-filter-chips')
        var chipDefs = [
          { id: 'all', label: 'All' },
          { id: 'open', label: 'Open' },
          { id: 'completed', label: 'Completed' },
          { id: 'other', label: 'Failed / Other' },
        ]
        chipDefs.forEach(function (c) {
          var b = makeEl('button', 'ptv-chip' + (execStatusFilter === c.id ? ' active' : ''), c.label)
          b.type = 'button'
          b.setAttribute('data-exec-filter', c.id)
          b.addEventListener('click', function () {
            execStatusFilter = c.id
            render()
          })
          chips.appendChild(b)
        })
        filters.appendChild(chips)
        wrap.appendChild(filters)
        search.addEventListener('input', function () {
          execSearch = search.value
          refreshTable()
        })
      }

      var tableHost = makeEl('div', 'proc-all-runs-table ptv-exec-table-host')
      wrap.appendChild(tableHost)
      stage.appendChild(wrap)

      function refreshTable() {
        var built = buildRunsRows(runs, inbox, !filterApi)
        var rows = built.rows
        var owners = built.owners
        var activeQuery = filterApi ? shellQuery : execSearch
        var activeSort =
          filterApi && shellSort && shellSort.key ? shellSort : execSort
        var rt = host && host.nnConsole
        var filtered =
          rt && typeof rt.filterElements === 'function'
            ? rt.filterElements(rows, activeQuery, { schema: schema })
            : rows.filter(function (r) {
                if (!String(activeQuery || '').trim()) return true
                var q = String(activeQuery).toLowerCase()
                return (
                  r.name.toLowerCase().indexOf(q) >= 0 ||
                  String(r.fields.procedure || '').toLowerCase().indexOf(q) >= 0 ||
                  String(r.fields.status || '').toLowerCase().indexOf(q) >= 0 ||
                  String(r.fields.current_step || '').toLowerCase().indexOf(q) >= 0
                )
              })

        tableHost.innerHTML = ''
        if (!filtered.length) {
          if (filterApi && runs.length && activeQuery && typeof filterApi.renderEmptyState === 'function') {
            filterApi.renderEmptyState(tableHost, rows)
          } else {
            tableHost.appendChild(
              makeEl(
                'div',
                'empty-state',
                runs.length
                  ? 'No runs match the current filter.'
                  : 'No runs recorded yet. Open a procedure in Definition to request a run.',
              ),
            )
          }
          return
        }

        if (rt && typeof rt.mountElementTable === 'function') {
          rt.mountElementTable(
            doc,
            filtered,
            [],
            (schema.concepts || []).slice(),
            activeSort,
            schema,
            function (key) {
              if (execSort.key === key) execSort.dir = execSort.dir === 'asc' ? 'desc' : 'asc'
              else {
                execSort.key = key
                execSort.dir = 'asc'
              }
              shellSort = { key: execSort.key, dir: execSort.dir }
              refreshTable()
            },
            String(meta.modelId || meta.model || ''),
            { target: tableHost },
          )
          bindNameClicks(tableHost, function (id) {
            var pair = owners[String(id)]
            if (pair) openRunTarget(pair.entry, pair.run)
          })
        }
      }

      refreshTable()
    }

    // A row opens from its name pill: the shared table draws no per-row action column
    // for a view that passes no onPick; the pill carries the row's data-element-id.
    function bindNameClicks(tableHost, onOpen) {
      var openedByKey = function (ev) {
        return ev.key === 'Enter' || ev.key === ' '
      }
      tableHost.addEventListener('click', function (ev) {
        var target = ev && ev.target
        if (!target || typeof target.closest !== 'function') return
        var pill = target.closest('[data-nn-component="ku-unit"]')
        if (!pill || pill.getAttribute('data-ku-kind') !== 'element') return
        var tr = pill.closest('tr[data-element-id]')
        if (!tr) return
        onOpen(tr.getAttribute('data-element-id'), tr)
      })
      tableHost.addEventListener('keydown', function (ev) {
        if (!openedByKey(ev)) return
        var target = ev && ev.target
        if (!target || typeof target.closest !== 'function') return
        var pill = target.closest('[data-nn-component="ku-unit"]')
        if (!pill || pill.getAttribute('data-ku-kind') !== 'element') return
        var tr = pill.closest('tr[data-element-id]')
        if (!tr) return
        if (ev.preventDefault) ev.preventDefault()
        onOpen(tr.getAttribute('data-element-id'), tr)
      })
    }

    // ---- Home views: Graph and Tree ----------------------------------------
    // Both read the procedure call hierarchy: a procedure node per `procedureGraphs`
    // entry and a directed edge for every step `call` that names a sibling procedure.
    // The edge target resolves the same way the stepper resolves a call
    // (`procedureEntryForCall`: same folder + Procedure slug); an unresolved call
    // (slot, unknown slug, ambiguous) is listed as a call that names no procedure.
    var graphHeight = 320

    function graphKeyOf(entry) {
      return String((entry && entry.file) || '')
    }

    /** Resolve a call by its unique Procedure slug across the exported procedure set. */
    function callTargetOf(entry, step) {
      var wanted = String((step && step.call) || '')
      if (!wanted || /^\{[^{}]+\}$/.test(wanted)) return null
      var list = Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []
      // `<package>/<slug>` names a procedure that package ships.
      var qualified = /\.md$/i.test(wanted) ? null : /^([^/{}\s]+)\/([^/{}\s]+)$/.exec(wanted)
      var found = null
      for (var i = 0; i < list.length; i++) {
        var candidate = list[i]
        var proc = candidate && candidate.graph && candidate.graph.procedure
        if (!proc) continue
        if (qualified) {
          var origin = candidate.origin || {}
          if (proc.slug !== qualified[2] || origin.kind !== 'blueprint' || origin.blueprint !== qualified[1]) continue
        } else if (proc.slug !== wanted) continue
        if (found) return null
        found = candidate
      }
      return found
    }

    /**
     * The call edges of every procedure: `{ from, to, call, step }`, where `to` is the
     * entry of the called procedure or null when the call names no sibling procedure.
     */
    function callEdgesOf(list) {
      var out = []
      ;(list || []).forEach(function (entry) {
        var steps = (entry.graph && entry.graph.steps) || {}
        Object.keys(steps).forEach(function (slug) {
          var step = steps[slug]
          if (!step || !step.call) return
          out.push({
            from: entry,
            to: callTargetOf(entry, step),
            call: step.call,
            step: slug,
            stepName: step.name || slug,
          })
        })
      })
      return out
    }

    function procSummaryOf(entry) {
      var el = procedureElementOf(entry)
      var fields = (el && el.fields) || {}
      return String(fields.summary || '')
    }

    function procCategoryOf(entry) {
      var el = procedureElementOf(entry)
      var fields = (el && el.fields) || {}
      return String(fields.category || '')
    }

    function stepCountOf(entry) {
      return entry && entry.graph && entry.graph.steps
        ? Object.keys(entry.graph.steps).length
        : 0
    }

    function renderGraphView() {
      var wrap = makeEl('section', 'ptv-index-section ptv-home-section')
      wrap.setAttribute('data-proc-graph', '')
      var list = entries.slice()
      var host = makeEl('div', 'ptv-graph-host')
      host.style.height = graphHeight + 'px'
      wrap.appendChild(host)
      stage.appendChild(wrap)

      var rt = host && host.ownerDocument && host.ownerDocument.defaultView
      var page = (rt && rt.nnConsole) || (host && host.window && host.window.nnConsole) || null
      var renderGraphFn =
        page && typeof page.renderGraph === 'function'
          ? page.renderGraph
          : host && host.window && typeof host.window.nnConsole.renderGraph === 'function'
            ? host.window.nnConsole.renderGraph
            : typeof nnConsole !== 'undefined' && typeof nnConsole.renderGraph === 'function'
              ? nnConsole.renderGraph
              : null

      var width = (host && host.clientWidth) || 960
      var cols = Math.max(1, Math.ceil(Math.sqrt(list.length || 1)))
      var rows = Math.max(1, Math.ceil((list.length || 1) / cols))
      var colW = Math.floor((width - 40) / cols)
      var rowH = Math.max(96, Math.floor((graphHeight - 40) / rows))
      var byFile = {}
      list.forEach(function (entry) {
        byFile[graphKeyOf(entry)] = entry
      })

      var nodes = list.map(function (entry, i) {
        var col = i % cols
        var row = Math.floor(i / cols)
        var name = procDisplayName(entry)
        return {
          id: graphKeyOf(entry),
          x: 20 + col * colW + colW / 2,
          y: 24 + row * rowH + rowH / 2,
          width: Math.min(200, Math.max(120, colW - 28)),
          height: 44 + (stepCountOf(entry) ? 16 : 0),
          fill: '#ffffff',
          stroke: '#6366f1',
          strokeWidth: 1.5,
          title: name,
          sub: stepCountOf(entry) + ' step' + (stepCountOf(entry) === 1 ? '' : 's'),
          tooltip: name,
          attrs: { 'data-proc-file': graphKeyOf(entry) },
        }
      })

      var edges = callEdgesOf(list)
        .filter(function (e) {
          return e.to && byFile[graphKeyOf(e.to)]
        })
        .map(function (e) {
          return {
            source: graphKeyOf(e.from),
            target: graphKeyOf(e.to),
            label: e.stepName,
            color: '#94a3b8',
          }
        })

      var spec = { width: width, height: graphHeight, nodes: nodes, edges: edges }
      if (renderGraphFn) {
        renderGraphFn(host, spec, {
          onPick: function (node) {
            var entry = byFile[node && node.id]
            if (entry) openProcedureTarget(entry)
          },
        })
      } else {
        // No SVG renderer in this shell (a headless unit test): keep the same node
        // list clickable so the entry points stay reachable.
        nodes.forEach(function (node) {
          var b = makeEl('button', 'ptv-graph-fallback-node', node.title)
          b.type = 'button'
          b.setAttribute('data-proc-file', node.attrs['data-proc-file'])
          b.addEventListener('click', function () {
            var entry = byFile[node.id]
            if (entry) openProcedureTarget(entry)
          })
          host.appendChild(b)
        })
      }
    }

    function renderTreeView(withSearch) {
      var wrap = makeEl('section', 'ptv-index-section ptv-home-section')
      wrap.setAttribute('data-proc-tree', '')
      if (withSearch) {
        var search = makeEl('input', 'ptv-search ptv-definition-tree-search')
        search.type = 'search'
        search.value = defTreeSearch || shellQuery
        search.placeholder = 'Search procedures...'
        search.setAttribute('aria-label', 'Search procedures')
        search.setAttribute('data-definition-tree-search', '')
        search.addEventListener('input', function () {
          defTreeSearch = search.value
          render()
        })
        wrap.appendChild(search)
      }
      stage.appendChild(wrap)

      var list = entries.slice()
      var edges = callEdgesOf(list)
      var outgoing = {}
      edges.forEach(function (e) {
        var key = graphKeyOf(e.from)
        ;(outgoing[key] = outgoing[key] || []).push(e)
      })

      // Roots: procedures nobody calls. A procedure inside a call cycle has no caller
      // outside the cycle, so it surfaces as a root once every non-root is exhausted.
      var called = {}
      edges.forEach(function (e) {
        if (e.to) called[graphKeyOf(e.to)] = true
      })
      var roots = list.filter(function (entry) {
        return !called[graphKeyOf(entry)]
      })
      list.forEach(function (entry) {
        if (roots.indexOf(entry) < 0) roots.push(entry)
      })

      function renderCall(parent, edge, depth, ancestry, branchSeen) {
        var cr = makeEl('div', 'ptv-tree-row ptv-tree-call-row')
        cr.setAttribute('data-proc-call', String(edge.call))
        cr.setAttribute('data-proc-parent', graphKeyOf(parent))
        cr.style.setProperty('--ptv-depth', String(depth))
        if (!edge.to) {
          // A slot call, an unknown slug or an ambiguous slug names no procedure: shown
          // with its call, not clickable.
          var leaf = makeEl('div', 'ptv-tree-node ptv-tree-call ptv-tree-call-unresolved')
          leaf.appendChild(makeEl('span', 'ptv-tree-call-step', 'calls: ' + edge.stepName))
          leaf.appendChild(makeEl('span', 'ptv-tree-name', String(edge.call)))
          leaf.setAttribute('data-proc-call-target', 'unresolved')
          cr.appendChild(leaf)
          return cr
        }
        var target = edge.to
        var targetKey = graphKeyOf(target)
        var cbtn = makeEl('button', 'ptv-tree-node ptv-tree-call')
        cbtn.type = 'button'
        cbtn.setAttribute('data-proc-file', targetKey)
        cbtn.setAttribute(
          'aria-label',
          'Open ' + procDisplayName(target) + ' called from step ' + edge.stepName,
        )
        cbtn.appendChild(makeEl('span', 'ptv-tree-call-step', 'calls: ' + edge.stepName))
        cbtn.appendChild(makeEl('span', 'ptv-tree-name', procDisplayName(target)))
        cbtn.addEventListener('click', function () {
          openProcedureTarget(target)
        })
        cr.appendChild(cbtn)
        if (ancestry[targetKey] || branchSeen[targetKey]) {
          // A call back to an ancestor closes a cycle, and a procedure already expanded
          // in this branch is not expanded a second time: clickable, no children here.
          cr.classList.add('ptv-tree-call-repeat')
          return cr
        }
        var childSeen = Object.assign({}, branchSeen)
        childSeen[targetKey] = true
        cr.appendChild(renderNode(target, depth, ancestry, childSeen))
        return cr
      }

      function renderNode(entry, depth, ancestry, branchSeen) {
        var key = graphKeyOf(entry)
        var block = makeEl('div', 'ptv-tree-branch')
        var row = makeEl('div', 'ptv-tree-row')
        row.setAttribute('data-proc-node', key)
        row.setAttribute('role', 'treeitem')
        row.style.setProperty('--ptv-depth', String(depth))
        var btn = makeEl('button', 'ptv-tree-node')
        btn.type = 'button'
        btn.setAttribute('data-proc-file', key)
        var procedureElement = procedureElementOf(entry)
        btn.setAttribute('data-proc-id', String((procedureElement && procedureElement.id) || key))
        btn.setAttribute('data-proc-file', key)
        btn.appendChild(makeEl('span', 'ptv-tree-name', procDisplayName(entry)))
        var count = stepCountOf(entry)
        var category = procCategoryOf(entry)
        var meta = count + ' step' + (count === 1 ? '' : 's') + (category ? ' · ' + category : '')
        btn.appendChild(makeEl('span', 'ptv-tree-meta', meta))
        var summary = procSummaryOf(entry)
        if (summary) btn.appendChild(makeEl('span', 'ptv-tree-summary', summary))
        btn.addEventListener('click', function () {
          openProcedureTarget(entry)
        })
        row.appendChild(btn)
        block.appendChild(row)
        ;(outgoing[key] || []).forEach(function (edge) {
          block.appendChild(renderCall(entry, edge, depth + 1, ancestry, branchSeen))
        })
        return block
      }

      var tree = makeEl('div', 'ptv-tree')
      tree.setAttribute('role', 'tree')
      var printed = {}
      function pruneBranch(branch, query) {
        var ownRow = branch.querySelector(':scope > .ptv-tree-row')
        var ownButton = ownRow && ownRow.querySelector('.ptv-tree-node')
        var ownKey = ownButton && ownButton.getAttribute('data-proc-file')
        var ownVisible =
          !withSearch ||
          !shellVisibleIds ||
          shellVisibleIds.has(ownKey) ||
          shellVisibleIds.has(String((procedureElementOf(entries.find(function (e) { return e.file === ownKey })) || {}).id || ''))
        var ownMatch =
          ownVisible &&
          (!query || String(ownButton && ownButton.textContent || '').toLowerCase().includes(query))
        var descendantMatch = false
        Array.from(branch.querySelectorAll(':scope > .ptv-tree-call-row')).forEach(function (callRow) {
          var child = callRow.querySelector(':scope > .ptv-tree-branch')
          if (child) {
            var childMatch = pruneBranch(child, query)
            var callButton = callRow.querySelector(':scope > .ptv-tree-node')
            var callMatch = String(callButton && callButton.textContent || '').toLowerCase().includes(query)
            if (!childMatch && !callMatch) callRow.remove()
            if (childMatch) descendantMatch = true
          } else if (query && !String(callRow.textContent || '').toLowerCase().includes(query)) {
            callRow.remove()
          } else if (query) descendantMatch = true
        })
        return ownMatch || descendantMatch
      }
      var sharedQuery = /^\s*(?:blueprint|concept|model|is):/i.test(shellQuery) ? '' : shellQuery
      var query = withSearch ? String(defTreeSearch || sharedQuery || '').trim().toLowerCase() : ''
      roots.forEach(function (root) {
        var key = graphKeyOf(root)
        if (printed[key]) return
        printed[key] = true
        var ancestry = {}
        ancestry[key] = true
        var branch = renderNode(root, 0, ancestry, {})
        if (pruneBranch(branch, query)) tree.appendChild(branch)
      })
      wrap.appendChild(tree)
      var blueprintEntries = []
      if (withSearch) {
        blueprintEntries = listedBlueprintProcedures().filter(function (p) {
          var id = 'blueprint@' + String(p.id || p.path || p.name || 'procedure')
          var label = String(p.name || p.id || shortProcName(p.path) || p.path || 'Procedure')
          return (
            (!shellVisibleIds || shellVisibleIds.has(id)) &&
            (!query ||
              label.toLowerCase().includes(query) ||
              String(p.path || '').toLowerCase().includes(query) ||
              blueprintNameOf(p).toLowerCase().includes(query))
          )
        })
        if (blueprintEntries.length) {
          var blueprintSection = makeEl('div', 'ptv-definition-blueprints')
          blueprintSection.appendChild(makeEl('h2', 'ptv-definition-blueprints-title', 'Blueprint procedures'))
          blueprintEntries.forEach(function (entry) {
            var button = makeEl('button', 'ptv-tree-node ptv-definition-blueprint', entry.name || entry.id || shortProcName(entry.path))
            button.type = 'button'
            button.setAttribute('data-proc-file', entry.path || '')
            button.setAttribute('data-proc-id', 'blueprint@' + String(entry.id || entry.path || entry.name || 'procedure'))
            button.addEventListener('click', function () { openProcedureTarget(entry) })
            blueprintSection.appendChild(button)
          })
          wrap.appendChild(blueprintSection)
        }
      }
      if (!tree.children.length && !blueprintEntries.length)
        wrap.appendChild(makeEl('div', 'empty-state', 'No matching procedures.'))
    }
    function renderPendingList(inbox) {
      var wrap = makeEl('section', 'ptv-index-section ptv-pending-section')
      wrap.setAttribute('data-proc-pending', '')
      if (!inbox.length) {
        wrap.appendChild(makeEl('div', 'empty-state', 'Nothing is waiting on your turn right now.'))
        stage.appendChild(wrap)
        return
      }
      var box = makeEl('section', 'proc-inbox ptv-pending-inbox')
      box.setAttribute('data-proc-inbox', '')
      var head = makeEl('div', 'proc-inbox-head')
      head.appendChild(makeEl('span', 'proc-inbox-title', 'Waiting on your turn'))
      head.appendChild(makeEl('span', 'proc-inbox-count', String(inbox.length)))
      box.appendChild(head)

      var list = makeEl('ul', 'proc-inbox-list')
      inbox.forEach(function (item) {
        var li = makeEl('li', 'proc-inbox-item')
        li.setAttribute('data-proc-inbox-item', '')
        var btn = makeEl('button', 'proc-inbox-open')
        btn.type = 'button'
        btn.setAttribute('data-run-id', item.run.id)
        btn.appendChild(makeEl('span', 'proc-inbox-step', item.stepName))
        btn.appendChild(
          makeEl('span', 'proc-inbox-run', item.run.id + ' · ' + procDisplayName(item.entry)),
        )
        if (item.question) btn.appendChild(makeEl('span', 'proc-inbox-question', item.question))
        btn.addEventListener('click', function () {
          openRunTarget(item.entry, item.run, item.step || null)
        })
        li.appendChild(btn)
        // The same one Send dialog the run sheet opens: a handoff awaiting the person, or a
        // run whose human answer is drafted and whose next step is the agent's, can hand the
        // pending changeset over right here, without opening the run first.
        var stepperSend = getStepper()
        if (
          item.status === 'handoff' &&
          stepperSend &&
          typeof stepperSend.openSendHandoff === 'function'
        ) {
          var send = makeEl('button', 'proc-inbox-send', 'Send to the agent')
          send.type = 'button'
          send.setAttribute('data-proc-send-open', item.run.id)
          send.title = 'Copy or download this run\'s pending changeset for the agent'
          send.addEventListener('click', function () {
            stepperSend.openSendHandoff(doc, host, {
              lead:
                'The run is complete. Copy or download its changeset and hand it to your AI assistant so the handoff is registered.',
            })
          })
          li.appendChild(send)
        }
        list.appendChild(li)
      })
      box.appendChild(list)
      wrap.appendChild(box)
      stage.appendChild(wrap)
    }

    function render() {
      isRendering = true
      try {
        var runs = allRunsList()
        var inbox = currentInbox()
        renderTopTabs(runs, inbox)
        stage.innerHTML = ''
        if (inlineDetail) {
          applyFilterScope({ active: false })
          renderInlineFallbackDetail()
          return
        }
        if ((activeTab === 'graph' || activeTab === 'tree') && !entries.length) {
          activeTab = 'definition'
        }
        if (activeTab === 'graph') {
          applyFilterScope({ active: false })
          renderGraphView()
        } else if (activeTab === 'tree') {
          applyFilterScope({ active: false })
          renderTreeView()
        } else if (activeTab === 'runs') renderRunsTable(runs, inbox)
        else if (activeTab === 'pending') {
          applyFilterScope({ active: false })
          renderPendingList(inbox)
        } else {
          applyFilterScope({
            active: true,
            elements: definitionHierarchy(buildDefinitionRows().rows),
            sortable: true,
            hierarchy: {
              axes: [{
                id: 'procedure-calls',
                label: 'Procedure calls',
                shortLabel: 'Calls',
                resolver: 'parentSlug',
              }],
              value: 'procedure-calls',
            },
            promote: ['category', 'steps', 'runs', 'blueprint'],
          })
          renderDefinitionBrowser()
        }
      } finally {
        isRendering = false
      }
    }

    if (filterApi) {
      filterApi.configure({
        active: true,
        elements: definitionHierarchy(buildDefinitionRows().rows),
        sortable: true,
        hierarchy: {
          axes: [{
            id: 'procedure-calls',
            label: 'Procedure calls',
            shortLabel: 'Calls',
            resolver: 'parentSlug',
          }],
          value: 'procedure-calls',
        },
        promote: ['category', 'steps', 'runs', 'blueprint'],
        onChange: function (_filtered, query, metaInfo) {
          var nextQ = String(query || '')
          var nextSort = (metaInfo && metaInfo.sort) || { key: '', dir: 'asc' }
          var sameSort =
            String(nextSort.key || '') === String((shellSort && shellSort.key) || '') &&
            String(nextSort.dir || 'asc') === String((shellSort && shellSort.dir) || 'asc')
          if (nextQ === shellQuery && sameSort) return
          shellQuery = nextQ
          shellVisibleIds = Array.isArray(_filtered)
            ? new Set(_filtered.map(function (row) { return String(row && row.id || '') }))
            : null
          shellSort = { key: nextSort.key || '', dir: nextSort.dir || 'asc' }
          if (!isRendering) render()
        },
      })
      if (typeof filterApi.onChange === 'function') filterApi.onChange(function (_filtered, query, metaInfo) {
        var nextQ = String(query || '')
        var nextSort = (metaInfo && metaInfo.sort) || shellSort
        var sameSort = String(nextSort.key || '') === String(shellSort.key || '') &&
          String(nextSort.dir || 'asc') === String(shellSort.dir || 'asc')
        if (nextQ === shellQuery && sameSort) return
        shellQuery = nextQ
        shellVisibleIds = Array.isArray(_filtered)
          ? new Set(_filtered.map(function (row) { return String(row && row.id || '') }))
          : null
        shellSort = { key: nextSort.key || '', dir: nextSort.dir || 'asc' }
        if (!isRendering) render()
      })
    }

    render()

    var unsubscribe = null
    if (store && typeof store.onChange === 'function') {
      try {
        unsubscribe = store.onChange(function () {
          if (!container.isConnected) {
            if (typeof unsubscribe === 'function') unsubscribe()
            return
          }
          render()
        })
      } catch {
        unsubscribe = null
      }
    }

    return {
      ok: true,
      procedures: entries.length + bpCount,
      unmount: function () {
        if (typeof unsubscribe === 'function') unsubscribe()
        container.innerHTML = ''
      },
    }
  },
})
