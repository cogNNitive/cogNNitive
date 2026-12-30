  // Cards/Table toggle for the Model Explorer. Created once inside the explorer
  // panel and re-rendered on refresh; the active mode lives in the boot state.
  function renderExplorerToolbar(doc, mode, onChange) {
    var content = doc.getElementById('nn-content')
    if (!content || !content.parentNode) return
    var host = doc.getElementById('nn-explorer-toolbar')
    if (!host) {
      host = el('div', 'nn-explorer-toolbar')
      host.id = 'nn-explorer-toolbar'
      content.parentNode.insertBefore(host, content)
    }
    host.innerHTML = ''
    var group = el('div', 'nn-viewmode')
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', 'Element view mode')
    ;[
      ['sheets', 'Sheets'],
      ['cards', 'Cards'],
      ['badges', 'Badges'],
      ['table', 'Table'],
    ].forEach(function (pair) {
      var b = el('button', 'nn-viewmode-btn', pair[1])
      b.setAttribute('type', 'button')
      b.setAttribute('data-mode', pair[0])
      b.setAttribute('aria-pressed', pair[0] === mode ? 'true' : 'false')
      if (pair[0] === mode) b.classList.add('active')
      b.addEventListener('click', function () {
        if (pair[0] !== mode && typeof onChange === 'function') onChange(pair[0])
      })
      group.appendChild(b)
    })
    host.appendChild(group)
  }

  function renderMatrices(doc, matrices, concepts, fallbackModelId, options) {
    var host =
      options && options.target && options.target.nodeType === 1
        ? options.target
        : doc.getElementById('nn-matrices')
    if (!host) return
    host.innerHTML = ''
    var conceptList = Array.isArray(concepts) ? concepts : []
    function headerBadge(entry, key, modelId) {
      var e = entry || {}
      var cMetaFull = conceptMetaOf(conceptList, e.concept)
      return UI.Ku(
        'element',
        {
          model: modelId,
          id: e.slug || UI.slug(e.label || key || 'unit'),
          label: e.label || key,
          index: cMetaFull.index,
          color: cMetaFull.color,
        },
        { doc: doc },
      )
    }
    ;(Array.isArray(matrices) ? matrices : []).forEach(function (matrix) {
      if (!isObject(matrix)) return
      var section = el('section', 'nn-matrix')
      if (!section) return
      var matrixModel = matrix.modelId || fallbackModelId || ''
      var matrixSlug = matrix.slug || UI.slug(matrix.name || 'matrix')
      var titleEl = el('h3', null, null)
      if (titleEl) {
        titleEl.appendChild(
          UI.Ku(
            'matrix',
            {
              model: matrixModel,
              family: matrixModel,
              name: matrixSlug,
              label: matrix.name || 'Matrix',
            },
            { doc: doc },
          ),
        )
        section.appendChild(titleEl)
      }
      var table = el('table', null, null)
      if (!table) return
      var rows = Array.isArray(matrix.rows) ? matrix.rows : []
      var cols = Array.isArray(matrix.cols) ? matrix.cols : []
      var cells = isObject(matrix.cells) ? matrix.cells : {}
      var head = isObject(matrix.head) ? matrix.head : {}
      var headCols = isObject(head.cols) ? head.cols : {}
      var headRows = isObject(head.rows) ? head.rows : {}

      var isStructured = rows.length && isObject(rows[0])
      if (isStructured && !cols.length) {
        var colMap = {}
        rows.forEach(function (r) {
          if (r && isObject(r.cells)) {
            Object.keys(r.cells).forEach(function (k) {
              colMap[k] = true
            })
          }
        })
        cols = Object.keys(colMap)
      }

      var headTr = el('tr', null, null)
      if (headTr) {
        var cornerTh = el('th', 'nn-matrix-corner', null)
        var srcConcept =
          matrix.source ||
          (rows.length &&
            headRows[isStructured ? rows[0].sourceId || rows[0].sourceLabel : rows[0]] &&
            headRows[isStructured ? rows[0].sourceId || rows[0].sourceLabel : rows[0]].concept) ||
          null
        var tgtConcept =
          matrix.target || (cols.length && headCols[cols[0]] && headCols[cols[0]].concept) || null
        if (cornerTh && srcConcept && tgtConcept) {
          var sMetaM = conceptMetaOf(conceptList, srcConcept)
          var tMetaM = conceptMetaOf(conceptList, tgtConcept)
          var cornerWrap = el('div', 'nn-matrix-corner-pills')
          cornerWrap.appendChild(
            UI.Ku(
              'section',
              {
                model: matrixModel,
                concept: srcConcept,
                label: srcConcept + ' ↓',
                index: sMetaM.index,
                color: sMetaM.color,
              },
              { doc: doc },
            ),
          )
          cornerWrap.appendChild(el('span', 'nn-matrix-corner-sep', '×'))
          cornerWrap.appendChild(
            UI.Ku(
              'section',
              {
                model: matrixModel,
                concept: tgtConcept,
                label: tgtConcept + ' →',
                index: tMetaM.index,
                color: tMetaM.color,
              },
              { doc: doc },
            ),
          )
          cornerTh.appendChild(cornerWrap)
        }
        headTr.appendChild(cornerTh)
        cols.forEach(function (c) {
          var th = el('th', null, null)
          if (th) th.appendChild(headerBadge(headCols[c], String(c), matrixModel))
          headTr.appendChild(th)
        })
        table.appendChild(headTr)
      }
      rows.forEach(function (r) {
        var tr = el('tr', null, null)
        if (!tr) return
        var rowKey = isStructured ? r.sourceId || r.sourceLabel || '' : String(r)
        var rowLabel = isStructured ? r.sourceLabel || r.sourceId || '' : String(r)
        var rowCells = isStructured ? r.cells || {} : cells[r] || cells[String(r)] || {}
        var rowTh = el('th', null, null)
        if (rowTh)
          rowTh.appendChild(
            headerBadge(headRows[rowKey] || headRows[rowLabel], rowLabel, matrixModel),
          )
        tr.appendChild(rowTh)
        cols.forEach(function (c) {
          var value = rowCells[c] != null ? String(rowCells[c]) : ''
          var isEmpty = value === '' || value === '-'
          var td = el('td', isEmpty ? 'nn-matrix-cell-empty' : 'nn-matrix-cell-filled', null)
          if (td) {
            td.setAttribute('data-matrix', String(matrix.name || 'matrix'))
            td.setAttribute('data-row', String(rowLabel))
            td.setAttribute('data-col', String(c))
            if (matrix.target) td.setAttribute('data-matrix-target', String(matrix.target))
            // The owning model address: a matrix-cell draft must target the model
            // that owns the matrix, never the domain id (apply_change resolves the
            // model by file stem / title, and `meta.modelId` is the domain).
            if (matrix.modelId) td.setAttribute('data-matrix-model', String(matrix.modelId))
            td.setAttribute('data-cell-raw', isEmpty ? '' : value)
            var rowEntry = headRows[rowKey] || headRows[rowLabel] || {}
            var colEntry = headCols[c] || {}
            var cellBadge = UI.Ku(
              'value',
              {
                model: matrixModel,
                matrix: matrixSlug,
                row: rowEntry.slug || UI.slug(rowLabel || 'row'),
                col: colEntry.slug || UI.slug(String(c) || 'col'),
                label: isEmpty ? '—' : value,
                vtype: matrix.widget,
              },
              { doc: doc },
            )
            var cellUnit = cellBadge.querySelector('[data-nn-component="ku-unit"]')
            if (!isEmpty && cellUnit) cellUnit.setAttribute('data-cell-value', value.toLowerCase())
            td.appendChild(cellBadge)
            if (isEmpty) {
              // An empty cell shows nothing; the cell itself is the control and does what
              // the cell's edit anchor does (the edit modal), or opens the unit's details
              // when there is no edit anchor (a console that is not in review mode).
              td.setAttribute('role', 'button')
              td.setAttribute('tabindex', '0')
              td.setAttribute('aria-label', 'Set a value for ' + rowLabel + ' and ' + c)
              var openEmptyCell = function () {
                var anchor =
                  td.querySelector('[data-nn-ctl="matrix-cell-anchor"]') ||
                  td.querySelector('[data-ku-more]')
                if (anchor && typeof anchor.click === 'function') anchor.click()
              }
              td.addEventListener('click', function (ev) {
                // A visible control inside the cell handles its own click.
                var inControl = ev && ev.target && ev.target.closest && ev.target.closest('button')
                if (!inControl) openEmptyCell()
              })
              td.addEventListener('keydown', function (ev) {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  if (ev.preventDefault) ev.preventDefault()
                  openEmptyCell()
                }
              })
            }
          }
          tr.appendChild(td)
        })
        table.appendChild(tr)
      })
      section.appendChild(table)
      host.appendChild(section)
    })
  }

  // Renders Chart.js line charts from the pure-data series mapping (charts capability).
  // Delegates to Studio (studio.js).
  function renderCharts(host, model, meta) {
    return Studio.renderCharts(host, model, meta)
  }

  // Draws a native Chart.js config ({ type, data, options }) into `host` and returns the
  // Chart, or null without Chart.js. The chart entry point for custom views; the contract
  // is documented on Studio.renderChart (studio.js).
  function renderChart(host, config, opts) {
    return Studio.renderChart(host, config, opts)
  }

  // Draws a node-and-edge diagram as SVG from the console's own spec and returns the svg.
  // The diagram entry point for custom views; the spec is documented on Studio.renderGraph.
  function renderGraph(host, spec, opts) {
    return Studio.renderGraph(host, spec, opts)
  }

  // Delegates timeline grid and studio view to Studio (studio.js).
  function renderTimelineGrid(container, model, meta, hooks) {
    return Studio.renderTimelineGrid(container, model, meta, hooks)
  }

  /* View registry. A view is a classic script that calls the registerView
     bound by viewRegistrar(id, source); the id is the file slug. A rejected
     registration throws AND is recorded in registry.errors(), which boot
     renders as the #nn-view-errors notice (a throw inside a <script> is
     otherwise visible only in devtools). */
  var VIEW_ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
  var RESERVED_VIEW_IDS = [
    'explorer',
    'matrices',
    'review',
    'navigator',
    'alerts',
  ]
  /* Sheet registry. A sheet is the body an opened knowledge unit shows: a classic
     script that calls the registerSheet bound by sheetRegistrar(id, source), exactly
     like a view. Three points differ from views, and all are deliberate:
       - a sheet is scoped to a unit and, optionally, a concept (for example the unit
         `element` and the concept `Scene`). Omitting the concept means "every unit of
         this kind"; a unit no container mounts yet (a field sheet) registers and lists,
         and simply has nowhere to render until a container names it.
       - the same (unit, concept, id) REPLACES the previous sheet instead of failing, the
         way a local model extends a blueprint's model: a domaiNN sheet wins over the
         bluepriNNt sheet it copies, and another id is another tab.
       - the generic sheet is built in under the reserved id `generic`, which no file may
         register, so a built-in tab and a custom tab can never share a panel.
     A rejected registration throws AND is recorded in errors(), which boot renders as
     the #nn-view-errors notice. */
  var RESERVED_SHEET_IDS = ['generic']
  // The units a sheet may target. `concept` is listed so a concept sheet can exist
  // without a registry change; no container mounts one yet.
  var SHEET_UNITS = ['element', 'concept', 'field', 'model']
  // The id the built-in sheet uses, and the id a generic tab controls.
  var GENERIC_SHEET_ID = 'generic'

  function createSheetRegistry() {
    var sheets = []
    var errors = []

    function report(source, reason) {
      errors.push({ source: source, reason: reason })
    }

    function reject(source, reason) {
      report(source, reason)
      throw new Error(reason)
    }

    function keyOf(def) {
      return def.unit + '\u0000' + (def.concept || '') + '\u0000' + def.id
    }

    // Returns '' when valid, otherwise a message naming the sheet id and field.
    function validate(def) {
      if (!def || typeof def !== 'object') return 'sheet "(missing id)": definition must be an object'
      var id = typeof def.id === 'string' ? def.id : ''
      var at = 'sheet "' + (id || '(missing id)') + '": '
      if (!VIEW_ID_RE.test(id)) return at + 'id must be a slug of lowercase alphanumerics and hyphens'
      if (RESERVED_SHEET_IDS.indexOf(id) >= 0) return at + 'id is reserved'
      if (!nonEmptyString(def.title)) return at + 'title must be a non-empty string'
      if (SHEET_UNITS.indexOf(def.unit) < 0) {
        return at + 'unit must be one of ' + SHEET_UNITS.join(', ')
      }
      if (def.concept !== undefined && !nonEmptyString(def.concept)) {
        return at + 'concept must be a non-empty string when present'
      }
      if (typeof def.order !== 'number' || !isFinite(def.order)) {
        return at + 'order must be a finite number'
      }
      if (typeof def.mount !== 'function') return at + 'mount must be a function'
      return ''
    }

    function register(def) {
      var source = def && def.source ? String(def.source) : 'registerSheet'
      var reason = validate(def)
      if (reason) reject(source, reason)
      var entry = Object.assign({}, def, { source: source })
      for (var i = 0; i < sheets.length; i++) {
        if (keyOf(sheets[i]) === keyOf(entry)) {
          // The nearer sheet wins: a domaiNN sheet replaces the bluepriNNt one it copies.
          sheets[i] = entry
          return entry.id
        }
      }
      sheets.push(entry)
      return entry.id
    }

    // Binds the file slug and source; a declared id that differs is rejected exactly as
    // viewRegistrar rejects it, so the emitted script always names its own sheet.
    function registrar(id, source) {
      return function (def) {
        var sheetId = def && def.id !== undefined ? def.id : id
        if (def && def.id !== undefined && def.id !== id && !def.id.startsWith(id + '-')) {
          reject(source, 'sheet "' + id + '": declared id "' + def.id + '" does not match the file slug')
        }
        return register(Object.assign({}, def, { id: sheetId, source: source }))
      }
    }

    return {
      register: register,
      registrar: registrar,
      report: report,
      list: function () {
        return sheets.slice()
      },
      // The sheets that render a unit of this concept, in (order, id) order: the ones bound
      // to the concept first, then the unit-wide ones. A sheet for another concept never
      // matches.
      forUnit: function (unit, concept) {
        var match = sheets.filter(function (s) {
          if (s.unit !== unit) return false
          return !s.concept || (concept != null && String(s.concept) === String(concept))
        })
        return match.sort(function (a, b) {
          var scopeA = a.concept ? 0 : 1
          var scopeB = b.concept ? 0 : 1
          return scopeA - scopeB || a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
        })
      },
      errors: function () {
        return errors.slice()
      },
    }
  }

  var defaultSheetRegistry = createSheetRegistry()
  // The registry the page wants its element cards to use, installed by boot before the
  // first card renders. A page that boots twice replaces it, never merges it.
  var sheetOptionsProvider = null

  function sheetOptionsFor() {
    return sheetOptionsProvider || {}
  }

  var ICON_NAME_RE = /^[a-z0-9-]+$/
  var VIEW_KINDS = ['editable', 'readonly']
  // The frame has no scripts and no same-origin access, so a meta-refresh
  // navigation inside it is accepted and out of scope here.
  var VIEW_CSP_META =
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; base-uri 'none'; form-action 'none'; img-src data: blob:; style-src 'unsafe-inline'\">"

  function nonEmptyString(v) {
    return typeof v === 'string' && v.trim() !== ''
  }

  // The Domain view and the views shown as its sub-tabs, in sub-tab order. The first one is
  // the Domain view itself (its "Overview" sub-tab).
  var DOMAIN_SUBVIEWS = ['domain', 'alerts', 'metamodel', 'map', 'users', 'versions']

  // The Knowledge view and the views shown as its sub-tabs, in sub-tab order. The first one is
  // the explorer (its "Elements" sub-tab), the model explorer over the regular elements.
  var KNOWLEDGE_SUBVIEWS = ['explorer', 'files', 'matrices']

  var TAB_ICONS = {
    chart: 'bar-chart-2',
    'chart-bar': 'bar-chart-2',
    matrices: 'table',
    explorer: 'boxes',
    review: 'edit',
    metamodel: 'boxes',
    timeline: 'clock',
    layout: 'layout-dashboard',
    network: 'workflow',
    columns: 'split',
    list: 'list-ordered',
    milestone: 'tag',
    'git-commit': 'git-branch',
    alerts: 'bell',
    user: 'user',
    users: 'user',
  }

  // Returns '' when valid, otherwise a message naming the view id and field.
  function validateViewDef(def) {
    if (!def || typeof def !== 'object') return 'view "(missing id)": definition must be an object'
    var id = typeof def.id === 'string' ? def.id : ''
    var at = 'view "' + (id || '(missing id)') + '": '
    if (!VIEW_ID_RE.test(id)) return at + 'id must be a slug of lowercase alphanumerics and hyphens'
    if (RESERVED_VIEW_IDS.indexOf(id) >= 0) return at + 'id is reserved'
    if (!nonEmptyString(def.title)) return at + 'title must be a non-empty string'
    if (typeof def.icon !== 'string' || !ICON_NAME_RE.test(def.icon)) {
      return at + 'icon must be a slug of lowercase alphanumerics and hyphens'
    }
    var iconKey = TAB_ICONS[def.icon] || def.icon
    if (typeof nnIcons !== 'undefined' && nnIcons && nnIcons.ICONS && !nnIcons.ICONS[iconKey]) {
      return (
        at +
        'icon "' +
        def.icon +
        '" is unknown (known icons: ' +
        Object.keys(nnIcons.ICONS).sort().join(', ') +
        ')'
      )
    }
    if (typeof def.order !== 'number' || !isFinite(def.order))
      return at + 'order must be a finite number'
    if (VIEW_KINDS.indexOf(def.kind) < 0) return at + 'kind must be "editable" or "readonly"'
    if (typeof def.mount !== 'function') return at + 'mount must be a function'
    return ''
  }

  function createViewRegistry() {
    var views = []
    var errors = []

    function report(id, sources, reason) {
      errors.push({ id: id, sources: sources, reason: reason })
    }

    function reject(id, sources, reason) {
      report(id, sources, reason)
      throw new Error(reason)
    }

    function register(def) {
      var id = def && typeof def.id === 'string' && def.id ? def.id : '(missing id)'
      var source = def && def.source ? String(def.source) : 'registerView'
      var reason = validateViewDef(def)
      if (reason) reject(id, [source], reason)
      for (var i = 0; i < views.length; i++) {
        if (views[i].id === id) {
          reject(
            id,
            [views[i].source, source],
            'view "' + id + '": duplicate id (already registered by ' + views[i].source + ')',
          )
        }
      }
      views.push(Object.assign({}, def, { source: source }))
      return id
    }

    // Binds the file slug and source; a declared id that differs is rejected.
    function registrar(id, source) {
      return function (def) {
        var viewId = def && def.id !== undefined ? def.id : id
        if (def && def.id !== undefined && def.id !== id && !def.id.startsWith(id + '-')) {
          reject(
            id,
            [source],
            'view "' + id + '": declared id "' + def.id + '" does not match the file slug',
          )
        }
        return register(Object.assign({}, def, { id: viewId, source: source }))
      }
    }

    return {
      register: register,
      registrar: registrar,
      report: report,
      list: function () {
        return views.slice()
      },
      errors: function () {
        return errors.slice()
      },
    }
  }

  var defaultViewRegistry = createViewRegistry()

