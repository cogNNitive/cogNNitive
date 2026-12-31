/*
 * procedures/assets/console-view-procedure.js -- the Procedures console view.
 *
 * Top-level operational index with three tabs:
 *   1. Definitions (N) -- every procedure, the model's and the blueprint's, shown as a
 *                        Table (nested by call), a Tree of calls or a Graph. One shell
 *                        filter narrows all three the same way.
 *   2. Runs (M)        -- table of all runs; the name opens that Procedure Run's sheet.
 *   3. Pending (K)     -- always visible (inactive when 0); lists only runs waiting on a
 *                        human turn and jumps to the step awaiting action.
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
      var by = String((p && p.def && p.def.scope) || (p && p.source) || '')
      if (by.indexOf('bluepriNNt:') === 0) by = by.slice('bluepriNNt:'.length)
      return by || 'blueprint'
    }

    function blueprintProcedureKey(p) {
      var scope = String((p && p.def && p.def.scope) || (p && p.source) || '')
      var doc = String((p && p.def && p.def.doc) || (p && p.path) || '')
      return scope.indexOf('bluepriNNt:') === 0 && doc ? scope + '/' + doc : doc
    }

    function listedBlueprintProcedures() {
      return (Array.isArray(schema.procedures) ? schema.procedures : []).filter(function (p) {
        if (!p || p.status === 'shadowed') return false
        var key = blueprintProcedureKey(p)
        for (var i = 0; i < entries.length; i++) {
          if (entries[i] && (entries[i].file === key || entries[i].file === p.path)) return false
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
        waiting: 'Waiting',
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

    // View state: opens on the Definitions table.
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
    var win = container.ownerDocument.defaultView
    var activeTab = 'definitions'
    var defMode = 'table'
    // `#procedure&tab=...` names a tab, or a representation of the definitions.
    var NAMED_TABS = {
      definitions: ['definitions'],
      definition: ['definitions', 'table'],
      table: ['definitions', 'table'],
      tree: ['definitions', 'tree'],
      graph: ['definitions', 'graph'],
      runs: ['runs'],
      pending: ['pending'],
    }
    function namedTab() {
      var named = /[&?]tab=([a-z]+)/.exec(String((win && win.location.hash) || ''))
      return (named && NAMED_TABS[named[1]]) || null
    }
    function showNamed(named) {
      activeTab = named[0]
      if (named[1]) defMode = named[1]
    }
    if (namedTab()) showNamed(namedTab())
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

    var DEFINITION_HIERARCHY = {
      axes: [
        { id: 'procedure-calls', label: 'Procedure calls', shortLabel: 'Calls', resolver: 'parentSlug' },
      ],
      value: 'procedure-calls',
    }
    var DEFINITION_COLUMNS = {
      definition_file: { label: 'Definition file', width: 280 },
      category: { label: 'Category', width: 120 },
      steps: { label: 'Steps', width: 80 },
      runs: { label: 'Runs', width: 80 },
      summary: { label: 'Summary', width: 260 },
      blueprint: { label: 'bluepriNNt', width: 120 },
    }

    /** What the filter bar offers on Definitions. Nesting and sort belong to the table only. */
    function definitionScope(rows) {
      var table = defMode === 'table'
      return {
        active: true,
        elements: rows,
        sortable: table,
        hierarchy: table ? DEFINITION_HIERARCHY : null,
        promote: ['category', 'steps', 'runs', 'blueprint'],
      }
    }

    function filteredIds() {
      if (!filterApi) return null
      if (typeof filterApi.getElements !== 'function') return shellVisibleIds
      return new Set(
        filterApi.getElements().map(function (row) {
          return String((row && row.id) || '')
        }),
      )
    }

    function renderDefinitions() {
      var built = buildDefinitionRows()
      var rows = definitionHierarchy(built.rows)
      applyFilterScope(definitionScope(rows))
      var ids = filteredIds()
      var shown = ids
        ? rows.filter(function (row) {
            return ids.has(String(row.id))
          })
        : rows

      var modes = ctx.ui.Tabs(
        {
          variant: 'segmented',
          ariaLabel: 'Show definitions as',
          active: defMode,
          items: [
            { id: 'table', label: 'Table' },
            { id: 'tree', label: 'Tree' },
            { id: 'graph', label: 'Graph' },
          ].map(function (mode) {
            mode.attrs = { 'data-proc-mode': mode.id }
            return mode
          }),
          onSelect: function (id) {
            defMode = id
            render()
          },
        },
        { doc: doc },
      )
      modes.classList.add('ptv-modes')
      stage.appendChild(modes)

      if (!shown.length) {
        if (filterApi && typeof filterApi.renderEmptyState === 'function') {
          filterApi.renderEmptyState(stage, rows)
        } else {
          stage.appendChild(ctx.ui.EmptyState({ message: 'No matching procedures.' }, { doc: doc }))
        }
        return
      }
      if (defMode === 'table') {
        renderDefinitionTable(shown, built.owners)
        return
      }
      var owners = shown.map(function (row) {
        return built.owners[row.id]
      })
      var withGraph = owners.filter(function (owner) {
        return entries.indexOf(owner) >= 0
      })
      var documentOnly = owners.filter(function (owner) {
        return entries.indexOf(owner) < 0
      })
      if (defMode === 'tree') renderTreeView(withGraph, documentOnly)
      else renderGraphView(withGraph, documentOnly)
    }

    function renderDefinitionTable(rows, owners) {
      var tableHost = makeEl('div', 'proc-all-runs-table ptv-definition-browser')
      stage.appendChild(tableHost)
      var rt = host && host.nnConsole
      if (!rt || typeof rt.mountElementTable !== 'function') {
        tableHost.appendChild(ctx.ui.EmptyState({ message: 'The shared Navigator is unavailable.' }, { doc: doc }))
        return
      }
      rt.mountElementTable(doc, rows, [], schema.concepts || [], shellSort, schema, function (key) {
        shellSort = { key: key, dir: shellSort.key === key && shellSort.dir !== 'desc' ? 'desc' : 'asc' }
        render()
      }, String(meta.modelId || meta.model || ''), {
        target: tableHost,
        hierarchy: DEFINITION_HIERARCHY,
        plain: true,
        columns: DEFINITION_COLUMNS,
        onName: function (row) {
          openProcedureTarget(owners[String(row.id)])
        },
        actionAttributes: function (row) {
          return { 'data-proc-file': row.modelFile || '' }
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
      container.appendChild(ctx.ui.EmptyState({ message: 'No procedures in this export.' }, { doc: doc }))
      return {
        ok: true,
        procedures: 0,
        unmount: function () {
          container.innerHTML = ''
        },
      }
    }
    var topTabs = makeEl('nav', 'ptv-top-tabs')
    var stage = makeEl('div', 'ptv-stage')
    root.appendChild(topTabs)
    root.appendChild(stage)
    container.appendChild(root)

    function openProcedureTarget(entry) {
      if (entry && entry.path && !entry.file) {
        // A blueprint procedure from `schema.procedures` with no graph in the export: open its
        // document card inline instead of navigating to a missing unit.
        inlineDetail = { kind: 'blueprint', entry: entry }
        render()
        return
      }
      var procEl = procedureElementOf(entry)
      if (!procEl) {
        // The procedure has a graph but no Procedure element in this export (a blueprint
        // procedure, or a scope procedure no model carried). Navigator cannot address an
        // element the model does not carry, so the sheet opens inline here.
        inlineDetail = {
          kind: 'procedure',
          entry: entry,
          element: {
            id: 'procedure@' + (entry.file || 'proc'),
            slug: (entry.file || 'proc').replace(/[^a-z0-9]+/gi, '-').toLowerCase(),
            name: procDisplayName(entry),
            concept: 'Procedure',
            fields: {},
            modelFile: entry.file,
          },
        }
        render()
        return
      }
      var stepper = getStepper()
      if (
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
      // If pending dropped to 0 while on Pending tab, return cleanly to Definitions.
      if (activeTab === 'pending' && !inbox.length && !inlineDetail) {
        activeTab = 'definitions'
      }
      var defs = [
        { id: 'definitions', label: 'Definitions', count: entries.length + listedBlueprintProcedures().length, inactive: false },
        { id: 'runs', label: 'Runs', count: runs.length, inactive: false },
        {
          id: 'pending',
          label: 'Pending',
          count: inbox.length,
          inactive: inbox.length === 0,
          accent: inbox.length > 0,
        },
      ]
      topTabs.appendChild(
        ctx.ui.Tabs(
          {
            ariaLabel: 'Procedures sections',
            active: inlineDetail ? '' : activeTab,
            items: defs.map(function (t) {
              return {
                id: t.id,
                label: t.label,
                count: t.count,
                disabled: t.inactive,
                className: t.accent ? 'has-pending' : '',
                attrs: {
                  'data-proc-tab': t.id,
                  title: t.inactive ? 'No pending actions waiting on you' : null,
                },
              }
            }),
            onSelect: function (id) {
              activeTab = id
              inlineDetail = null
              render()
            },
          },
          { doc: doc },
        ),
      )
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
          var card = ui.ElementCard(
          ui.elementCardData(el, {
            lookup: ui.elementLookup(model.elements),
          }),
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

    var RUN_COLUMNS = {
      procedure: { label: 'Procedure' },
      status: { label: 'Status', width: 130 },
      current_step: { label: 'Current step' },
      waiting_for: { label: 'Waiting for', width: 130 },
      seq: { label: 'Seq', width: 70 },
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
          hierarchy: null,
          promote: ['procedure', 'status'],
        })
      } else {
        var filters = makeEl('div', 'ptv-exec-filters')
        var search = ctx.ui.SearchInput(
          { value: execSearch, placeholder: 'Search runs...', ariaLabel: 'Search all runs' },
          { doc: doc },
        )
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
              ctx.ui.EmptyState({ message: runs.length
                  ? 'No runs match the current filter.'
                  : 'No runs recorded yet. Open a procedure in Definitions to request a run.' }, { doc: doc }),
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
            {
              target: tableHost,
              plain: true,
              columns: RUN_COLUMNS,
              onName: function (row) {
                var pair = owners[String(row.id)]
                if (pair) openRunTarget(pair.entry, pair.run)
              },
              renderCell: function (key, row) {
                if (key !== 'status') return null
                return ctx.ui.StatusBadge(
                  { status: row.lifecycle.value, label: row.fields.status },
                  { doc: doc },
                )
              },
            },
          )
        }
      }

      refreshTable()
    }

    // ---- Tree and Graph ---------------------------------------------------
    // Both read the procedure call hierarchy: a node per procedure and a directed edge for
    // every step `call` that names a sibling procedure. The edge target resolves the same
    // way the stepper resolves a call (`procedureEntryForCall`: same folder + Procedure
    // slug); an unresolved call (slot, unknown slug, ambiguous) is listed as a call that
    // names no procedure. A blueprint procedure with no graph here is a node of its own.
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

    function documentNameOf(p) {
      return p.name || p.id || shortProcName(p.path) || p.path || 'Procedure'
    }

    // ---- Graph layout -----------------------------------------------------
    // Each connected call tree is drawn in layers, callers above callees. An edge that skips
    // layers gets a free slot in every layer it passes, and every edge runs through the gaps
    // between layers, so no line crosses a box.
    var GRAPH = { node: 190, height: 60, pad: 12, slot: 24, gap: 24, layer: 96, margin: 20 }

    /** Call edges merged per caller and callee, each with the names of the calling steps. */
    function graphLinksOf(list) {
      var links = []
      var byPair = {}
      callEdgesOf(list).forEach(function (e) {
        if (!e.to || list.indexOf(e.to) < 0) return
        var from = graphKeyOf(e.from)
        var to = graphKeyOf(e.to)
        if (from === to) return
        var pair = from + '\u0000' + to
        if (!byPair[pair]) links.push((byPair[pair] = { from: from, to: to, steps: [] }))
        byPair[pair].steps.push(e.stepName)
      })
      return links
    }

    /** The groups of procedures joined by calls, in list order. */
    function callTreesOf(ids, links) {
      var group = {}
      function find(id) {
        return group[id] === id ? id : (group[id] = find(group[id]))
      }
      ids.forEach(function (id) {
        group[id] = id
      })
      links.forEach(function (l) {
        group[find(l.from)] = find(l.to)
      })
      var trees = {}
      var order = []
      ids.forEach(function (id) {
        var root = find(id)
        if (!trees[root]) order.push((trees[root] = []))
        trees[root].push(id)
      })
      return order.filter(function (tree) {
        return tree.length > 1
      })
    }

    /**
     * Places one call tree: `{ width, height, at: { id: {x, y} }, routes: [{ link, points }] }`
     * relative to its own corner.
     */
    function layoutCallTree(ids, links) {
      var inside = links.filter(function (l) {
        return ids.indexOf(l.from) >= 0
      })
      // A call that closes a cycle is laid out reversed, and drawn back up.
      var state = {}
      var down = []
      function walk(id) {
        state[id] = 1
        inside.forEach(function (l) {
          if (l.from !== id) return
          if (state[l.to] === 1) down.push({ link: l, a: l.to, b: l.from, reversed: true })
          else {
            down.push({ link: l, a: l.from, b: l.to, reversed: false })
            if (!state[l.to]) walk(l.to)
          }
        })
        state[id] = 2
      }
      var called = {}
      inside.forEach(function (l) {
        called[l.to] = true
      })
      ids
        .filter(function (id) {
          return !called[id]
        })
        .concat(ids)
        .forEach(function (id) {
          if (!state[id]) walk(id)
        })

      var layer = {}
      ids.forEach(function (id) {
        layer[id] = 0
      })
      for (var pass = 0; pass < ids.length; pass++) {
        down.forEach(function (d) {
          layer[d.b] = Math.max(layer[d.b], layer[d.a] + 1)
        })
      }

      var rows = []
      var cells = {}
      var order = []
      function addCell(id, depth, real) {
        cells[id] = { id: id, real: real, up: [], below: [], x: 0 }
        ;(rows[depth] = rows[depth] || []).push(cells[id])
      }
      ids.forEach(function (id) {
        addCell(id, layer[id], true)
      })
      down.forEach(function (d, i) {
        var chain = [d.a]
        for (var k = layer[d.a] + 1; k < layer[d.b]; k++) {
          addCell('\u0000' + i + ':' + k, k, false)
          chain.push('\u0000' + i + ':' + k)
        }
        chain.push(d.b)
        for (var j = 1; j < chain.length; j++) {
          cells[chain[j - 1]].below.push(cells[chain[j]])
          cells[chain[j]].up.push(cells[chain[j - 1]])
        }
        order.push(chain)
      })

      // Fewer crossings: order each layer by the mean position of its neighbours.
      function reorder(row, side) {
        row
          .map(function (cell, i) {
            var near = cell[side]
            var mean = near.reduce(function (sum, n) {
              return sum + n.index
            }, 0)
            return { cell: cell, key: near.length ? mean / near.length : i, i: i }
          })
          .sort(function (p, q) {
            return p.key - q.key || p.i - q.i
          })
          .forEach(function (entry, i) {
            row[i] = entry.cell
            entry.cell.index = i
          })
      }
      rows.forEach(function (row) {
        row.forEach(function (cell, i) {
          cell.index = i
        })
      })
      for (var sweep = 0; sweep < 2; sweep++) {
        for (var r = 1; r < rows.length; r++) reorder(rows[r], 'up')
        for (var s = rows.length - 2; s >= 0; s--) reorder(rows[s], 'below')
      }

      var widthOf = function (cell) {
        return cell.real ? GRAPH.node : GRAPH.slot
      }
      var rowWidths = rows.map(function (row) {
        return row.reduce(function (sum, cell) {
          return sum + widthOf(cell) + GRAPH.gap
        }, -GRAPH.gap)
      })
      var width = Math.max.apply(null, rowWidths)
      var at = {}
      rows.forEach(function (row, depth) {
        var x = (width - rowWidths[depth]) / 2
        row.forEach(function (cell) {
          at[cell.id] = {
            x: x + widthOf(cell) / 2,
            y: depth * (GRAPH.height + GRAPH.layer) + GRAPH.height / 2,
          }
          x += widthOf(cell) + GRAPH.gap
        })
      })

      var half = GRAPH.height / 2
      var routes = order.map(function (chain, i) {
        var points = [[at[chain[0]].x, at[chain[0]].y + half]]
        chain.slice(1, -1).forEach(function (id) {
          points.push([at[id].x, at[id].y - half], [at[id].x, at[id].y + half])
        })
        var last = at[chain[chain.length - 1]]
        points.push([last.x, last.y - half])
        if (down[i].reversed) points.reverse()
        return { link: down[i].link, points: points }
      })
      return {
        width: width,
        height: rows.length * (GRAPH.height + GRAPH.layer) - GRAPH.layer,
        at: at,
        routes: routes,
      }
    }

    /** The SVG spec of every call tree, side by side while they fit `width`. */
    function callGraphSpec(trees, links, width, nodeOf) {
      var nodes = []
      var edges = []
      var x = GRAPH.margin
      var y = GRAPH.margin
      var shelf = 0
      var right = 0
      trees.forEach(function (ids) {
        var tree = layoutCallTree(ids, links)
        if (x > GRAPH.margin && x + tree.width + GRAPH.margin > width) {
          x = GRAPH.margin
          y += shelf + GRAPH.layer / 2
          shelf = 0
        }
        // A tree alone on the first shelf that is narrower than the canvas sits in its middle.
        var dx = trees.length === 1 ? Math.max(x, (width - tree.width) / 2) : x
        ids.forEach(function (id) {
          nodes.push(nodeOf(id, dx + tree.at[id].x, y + tree.at[id].y))
        })
        tree.routes.forEach(function (route) {
          var points = route.points.map(function (p) {
            return [p[0] + dx, p[1] + y]
          })
          var names = route.link.steps.join(', ')
          edges.push({
            source: route.link.from,
            target: route.link.to,
            from: points[0],
            to: points[points.length - 1],
            via: points.slice(1, -1),
            label: clippedName(names, Math.floor((GRAPH.node - GRAPH.pad) / 6)),
            tooltip: names,
            hideWhenCrowded: true,
            color: '#94a3b8',
          })
        })
        x += tree.width + GRAPH.gap * 2
        right = Math.max(right, dx + tree.width + GRAPH.margin)
        shelf = Math.max(shelf, tree.height)
      })
      return {
        width: Math.max(width, right),
        height: Math.max(200, y + shelf + GRAPH.margin),
        nodes: nodes,
        edges: edges,
      }
    }

    function clippedName(name, max) {
      return name.length > max ? name.slice(0, max - 1) + '\u2026' : name
    }

    /** One procedure outside every call tree, as a unit that opens on a click. */
    function loneUnit(item) {
      var owner = item.owner
      var element = owner.graph ? procedureElementOf(owner) : null
      var unit = ctx.ui.Ku(
        'element',
        { id: element ? element.id : item.id, concept: 'Procedure', label: item.title },
        { doc: doc },
      )
      var badge = unit.querySelector('[data-nn-component="ku-unit"]')
      badge.setAttribute('data-proc-file', item.id)
      badge.setAttribute('role', 'button')
      badge.setAttribute('tabindex', '0')
      badge.addEventListener('click', function () {
        openProcedureTarget(owner)
      })
      badge.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter' && ev.key !== ' ') return
        ev.preventDefault()
        openProcedureTarget(owner)
      })
      return unit
    }

    function renderGraphView(list, documentOnly) {
      var wrap = makeEl('section', 'ptv-index-section ptv-home-section')
      wrap.setAttribute('data-proc-graph', '')
      stage.appendChild(wrap)

      var page = (win && win.nnConsole) || (typeof nnConsole !== 'undefined' ? nnConsole : null)
      var renderGraphFn = page && typeof page.renderGraph === 'function' ? page.renderGraph : null

      var items = list
        .map(function (entry) {
          var steps = stepCountOf(entry)
          return {
            id: graphKeyOf(entry),
            owner: entry,
            title: procDisplayName(entry),
            sub: steps ? steps + ' step' + (steps === 1 ? '' : 's') : '',
          }
        })
        .concat(
          documentOnly.map(function (p) {
            return {
              id: String(p.path || p.id || documentNameOf(p)),
              owner: p,
              title: documentNameOf(p),
              sub: blueprintNameOf(p),
            }
          }),
        )
      var byId = {}
      items.forEach(function (item) {
        byId[item.id] = item
      })
      var links = graphLinksOf(list)
      // With no SVG renderer in this shell (a headless unit test) every procedure is listed.
      var trees = renderGraphFn
        ? callTreesOf(
            items.map(function (item) {
              return item.id
            }),
            links,
          )
        : []
      var drawn = {}

      if (trees.length) {
        var graphHost = makeEl('div', 'ptv-graph-host')
        wrap.appendChild(graphHost)
        var spec = callGraphSpec(trees, links, graphHost.clientWidth || 960, function (id, x, y) {
          drawn[id] = true
          var item = byId[id]
          var calls = links
            .filter(function (l) {
              return l.from === id
            })
            .map(function (l) {
              return '\ncalls ' + byId[l.to].title + ' (' + l.steps.join(', ') + ')'
            })
          return {
            id: id,
            x: x,
            y: y,
            width: GRAPH.node,
            height: GRAPH.height,
            fill: '#ffffff',
            stroke: '#6366f1',
            strokeWidth: 1.5,
            // A node is one line wide: the tooltip keeps the whole name.
            title: clippedName(item.title, Math.floor((GRAPH.node - GRAPH.pad) / 7)),
            sub: item.sub,
            tooltip: item.title + calls.join(''),
            attrs: { 'data-proc-file': id },
          }
        })
        var canvas = makeEl('div', 'ptv-graph-canvas')
        canvas.style.width = spec.width + 'px'
        canvas.style.height = spec.height + 'px'
        graphHost.appendChild(canvas)
        renderGraphFn(canvas, spec, {
          onPick: function (node) {
            var item = byId[node && node.id]
            if (item) openProcedureTarget(item.owner)
          },
        })
      }

      var lone = items.filter(function (item) {
        return !drawn[item.id]
      })
      if (!lone.length) return
      wrap.appendChild(makeEl('h4', 'nn-section-label', trees.length ? 'No calls' : 'Procedures'))
      var grid = makeEl('div', 'ptv-graph-lone')
      lone.forEach(function (item) {
        grid.appendChild(loneUnit(item))
      })
      wrap.appendChild(grid)
    }

    function renderTreeView(list, documentOnly) {
      var wrap = makeEl('section', 'ptv-index-section ptv-home-section')
      wrap.setAttribute('data-proc-tree', '')
      stage.appendChild(wrap)

      var edges = callEdgesOf(list).filter(function (e) {
        return !e.to || list.indexOf(e.to) >= 0
      })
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
        printed[key] = true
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
      roots.forEach(function (root) {
        var key = graphKeyOf(root)
        if (printed[key]) return
        var ancestry = {}
        ancestry[key] = true
        tree.appendChild(renderNode(root, 0, ancestry, {}))
      })
      documentOnly.forEach(function (p) {
        var button = makeEl('button', 'ptv-tree-node')
        button.type = 'button'
        button.setAttribute('data-proc-file', p.path || '')
        button.appendChild(makeEl('span', 'ptv-tree-name', documentNameOf(p)))
        button.appendChild(makeEl('span', 'ptv-tree-meta', blueprintNameOf(p)))
        button.addEventListener('click', function () {
          openProcedureTarget(p)
        })
        tree.appendChild(button)
      })
      wrap.appendChild(tree)
    }

    function renderPendingList(inbox) {
      var wrap = makeEl('section', 'ptv-index-section ptv-pending-section')
      wrap.setAttribute('data-proc-pending', '')
      if (!inbox.length) {
        wrap.appendChild(ctx.ui.EmptyState({ message: 'Nothing is waiting on your turn right now.' }, { doc: doc }))
        stage.appendChild(wrap)
        return
      }
      var list = makeEl('ul', 'ptv-pending-list')
      inbox.forEach(function (item) {
        var li = makeEl('li', 'ptv-pending-item')
        li.setAttribute('data-proc-inbox-item', '')
        var runEl = runElementOf(item.run)
        var handoff = item.status === 'handoff'
        var row = ctx.ui.NavRow(
          {
            level: ctx.ui.StatusBadge(
              { status: handoff ? 'handoff' : 'pending', label: handoff ? 'Hand off' : 'Your turn' },
              { doc: doc },
            ),
            label: ctx.ui.Ku(
              'element',
              {
                model: (runEl && runEl.modelId) || item.run.id,
                id: (runEl && runEl.id) || item.run.id,
                label: item.run.id,
                concept: 'Procedure Run',
              },
              { doc: doc },
            ),
            meta: [item.stepName, procDisplayName(item.entry), item.question]
              .filter(Boolean)
              .join(' · '),
            onSelect: function () {
              openRunTarget(item.entry, item.run, item.step || null)
            },
          },
          { doc: doc },
        )
        row.querySelector('.nn-nav-row-open').setAttribute('data-run-id', item.run.id)
        li.appendChild(row)
        // The same one Send dialog the run sheet opens: a handoff awaiting the person, or a
        // run whose human answer is drafted and whose next step is the agent's, can hand the
        // pending changeset over right here, without opening the run first.
        var stepperSend = getStepper()
        if (handoff && stepperSend && typeof stepperSend.openSendHandoff === 'function') {
          var send = makeEl('button', 'btn btn-sm ptv-pending-send', 'Send to the agent')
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
      wrap.appendChild(list)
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
        if (activeTab === 'runs') renderRunsTable(runs, inbox)
        else if (activeTab === 'pending') {
          applyFilterScope({ active: false })
          renderPendingList(inbox)
        } else renderDefinitions()
      } finally {
        isRendering = false
      }
    }

    if (filterApi) {
      filterApi.configure({
        ...definitionScope(definitionHierarchy(buildDefinitionRows().rows)),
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

    function onAddress() {
      var named = namedTab()
      if (!named) return
      var same = named[0] === activeTab && (!named[1] || named[1] === defMode)
      if (same && !inlineDetail) return
      showNamed(named)
      inlineDetail = null
      render()
    }
    if (win) win.addEventListener('nn:hashchange', onAddress)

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
        if (win) win.removeEventListener('nn:hashchange', onAddress)
        container.innerHTML = ''
      },
    }
  },
})
