  // ---- Explorer element table (table view + header sort) -------------------

  // Union of field keys across the projected elements, alphabetical.
  function elementFieldColumns(projected) {
    var seen = {}
    ;(Array.isArray(projected) ? projected : []).forEach(function (e) {
      if (e && isObject(e.fields)) {
        Object.keys(e.fields).forEach(function (k) {
          seen[k] = true
        })
      }
    })
    return Object.keys(seen).sort(function (a, b) {
      return a.localeCompare(b)
    })
  }

  // Numeric-aware compare: pure-numeric strings sort as numbers, else locale.
  function compareElementValues(a, b) {
    var sa = a == null ? '' : (Array.isArray(a) ? a.join(', ') : String(a)).trim()
    var sb = b == null ? '' : (Array.isArray(b) ? b.join(', ') : String(b)).trim()
    if (/^\s*-?\d+(\.\d+)?\s*$/.test(sa) && /^\s*-?\d+(\.\d+)?\s*$/.test(sb)) {
      return parseFloat(sa) - parseFloat(sb)
    }
    return sa.localeCompare(sb, undefined, { numeric: true, sensitivity: 'base' })
  }

  function tableValueOf(element, key) {
    if (!element) return ''
    if (key === 'name') return element.name || ''
    if (key === 'concept') return element.concept || ''
    if (key === 'id') return element.id || ''
    if (key === 'description') return element.description || ''
    if (key === 'tags') return getElementEffectiveTags(element).join(', ')
    if (element.fields && element.fields[key] != null) return element.fields[key]
    if (element.inherited && element.inherited[key] != null) {
      var iv = element.inherited[key]
      return iv && typeof iv === 'object' && 'value' in iv ? iv.value : iv
    }
    return ''
  }

  function sortElements(projected, sortState) {
    if (!sortState || !sortState.key) return projected
    var key = sortState.key
    var dir = sortState.dir === 'desc' ? -1 : 1
    return (Array.isArray(projected) ? projected : []).slice().sort(function (a, b) {
      var valA = tableValueOf(a, key)
      var valB = tableValueOf(b, key)
      var hasA = valA != null && valA !== ''
      var hasB = valB != null && valB !== ''
      if (!hasA && !hasB) return 0
      if (!hasA) return 1
      if (!hasB) return -1
      var c = compareElementValues(valA, valB)
      if (c === 0) c = compareElementValues(a.name || a.id || '', b.name || b.id || '')
      return c * dir
    })
  }

  var sortTableElements = sortElements

  function displayCellText(value) {
    if (value == null) return ''
    if (Array.isArray(value)) return value.join(', ')
    if (isObject(value)) {
      try {
        return JSON.stringify(value)
      } catch {
        return String(value)
      }
    }
    return String(value)
  }

  // Read-only table of the filtered elements: one row per element, one column
  // per field key, sortable by clicking a header. Mirrors the editor's
  // ConceptTableView (table view + header sort) inside the domain console.
  // Widths the user dragged, per model and column; a remount (sort, filter) reads them back.
  var elementTableColWidths = {}
  var TABLE_MIN_COL_WIDTH = 48
  var TABLE_ACTION_COL_WIDTH = 88

  function mountElementTable(doc, elements, drafts, concepts, sortState, schema, onSort, modelId, options) {
    var target =
      options && options.target && options.target.nodeType === 1
        ? options.target
        : doc.getElementById('nn-content')
    var onPick = options && typeof options.onPick === 'function' ? options.onPick : null
    var actionLabel = options && options.actionLabel ? String(options.actionLabel) : 'Open'
    var actionClass = options && options.actionClass ? String(options.actionClass) : ''
    var actionAttributes = options && options.actionAttributes
    // Opens the row from its name, without the Open button column.
    var onName = options && typeof options.onName === 'function' ? options.onName : null
    var openFromName = onPick || onName
    // `plain` rows are a view's own facts, not element fields: plain headers and text,
    // and no mirrored scrollbar. `columns` names and sizes them, `renderCell` replaces one.
    var plain = !!(options && options.plain)
    var columnSpecs = (options && options.columns) || {}
    var renderCell = options && options.renderCell
    var selectedId = options && options.selectedId != null ? String(options.selectedId) : null
    var hierarchyDeclaration = options && options.hierarchy && typeof options.hierarchy === 'object' ? options.hierarchy : null
    var hierarchy = hierarchyDeclaration
    if (hierarchyDeclaration && Array.isArray(hierarchyDeclaration.axes)) {
      var selectedHash = parseViewHash(doc.location ? doc.location.hash : '')
      var selectedAxisId = selectedHash.hasG
        ? selectedHash.g
        : hierarchyDeclaration.value != null
          ? String(hierarchyDeclaration.value)
          : ''
      var selectedAxis = hierarchyDeclaration.axes.find(function (axis) {
        return axis && String(axis.id) === selectedAxisId
      })
      hierarchy = selectedAxis ? Object.assign({}, hierarchyDeclaration, selectedAxis) : null
    }
    var content = target
    if (!content) return
    content.innerHTML = ''
    var projected = projectElements(elements, drafts, options && options.scopeConcepts)
    var table = el('table', 'nn-element-table')
    if (!table) return
    if (hierarchy) table.setAttribute('role', 'treegrid')

    var visuals = typeof self !== 'undefined' && self.nnVisuals ? self.nnVisuals : null
    var conceptList = Array.isArray(concepts) ? concepts : []
    function conceptColor(name) {
      return conceptMetaOf(conceptList, name).hexColor
    }

    var fieldCols = elementFieldColumns(projected)
    var columns = []
    // Open sits in the first column on the left so it stays visible even in wide tables.
    if (onPick) columns.push({ key: '__action', label: '' })
    columns.push({ key: 'name', label: 'Name' })
    var mixedConcepts = projected.some(function (e) {
      return e.concept !== projected[0].concept
    })
    if (mixedConcepts) columns.push({ key: 'concept', label: 'Concept' })
    fieldCols.forEach(function (k) {
      columns.push({ key: k, label: (columnSpecs[k] && columnSpecs[k].label) || k })
    })
    var tagged =
      !plain ||
      projected.some(function (e) {
        return getElementEffectiveTags(e).length
      })
    if (tagged) columns.push({ key: 'tags', label: 'Tags' })

    var schemaFields = schema && Array.isArray(schema.fields) ? schema.fields : []
    function fieldDefOf(name) {
      for (var i = 0; i < schemaFields.length; i++) {
        if (schemaFields[i] && schemaFields[i].name === name && !schemaFields[i].inheritedFrom) {
          return schemaFields[i]
        }
      }
      return null
    }

    // Column widths: one <col> each under `table-layout: fixed`, so a width is set
    // once per column and never per row (rows mount progressively). A dragged width
    // is remembered per model and column, so a sort (which remounts) keeps it.
    var colgroup = el('colgroup')
    var colEls = {}
    function colWidthKey(col) {
      return String(modelId || '') + '|' + String(col.key)
    }
    function defaultColWidth(col) {
      if (col.key === '__action') return TABLE_ACTION_COL_WIDTH
      if (col.key === 'name') return 240
      if (col.key === 'concept') return 150
      if (col.key === 'tags') return 160
      return (columnSpecs[col.key] && columnSpecs[col.key].width) || 200
    }
    columns.forEach(function (col) {
      var colEl = el('col')
      var stored = elementTableColWidths[colWidthKey(col)]
      colEl.style.width = String(stored || defaultColWidth(col)) + 'px'
      colEls[col.key] = colEl
      colgroup.appendChild(colEl)
    })
    table.appendChild(colgroup)
    // A scrollbar above the table mirrors the one below it, so a wide table can be
    // scrolled sideways without first scrolling down to its end.
    var topScroll = el('div', 'nn-element-table-topscroll')
    var topSpacer = el('div', 'nn-element-table-topscroll-spacer')
    topScroll.appendChild(topSpacer)
    function syncTableWidth() {
      var total = 0
      columns.forEach(function (col) {
        total += parseInt(colEls[col.key].style.width, 10) || 0
      })
      table.style.width = String(total) + 'px'
      topSpacer.style.width = table.style.width
    }
    syncTableWidth()
    function attachResizer(th, col) {
      var handle = el('span', 'nn-element-table-resizer')
      handle.setAttribute('role', 'separator')
      handle.setAttribute('aria-orientation', 'vertical')
      handle.setAttribute('aria-label', 'Resize column ' + col.label)
      handle.addEventListener('click', function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation()
      })
      handle.addEventListener('pointerdown', function (ev) {
        if (ev.preventDefault) ev.preventDefault()
        if (ev.stopPropagation) ev.stopPropagation()
        var startX = ev.clientX
        var startW = parseInt(colEls[col.key].style.width, 10) || defaultColWidth(col)
        th.classList.add('resizing')
        function onMove(moveEv) {
          var w = Math.max(TABLE_MIN_COL_WIDTH, Math.round(startW + moveEv.clientX - startX))
          colEls[col.key].style.width = String(w) + 'px'
          elementTableColWidths[colWidthKey(col)] = w
          syncTableWidth()
        }
        function onUp() {
          th.classList.remove('resizing')
          doc.removeEventListener('pointermove', onMove)
          doc.removeEventListener('pointerup', onUp)
          doc.removeEventListener('pointercancel', onUp)
        }
        doc.addEventListener('pointermove', onMove)
        doc.addEventListener('pointerup', onUp)
        doc.addEventListener('pointercancel', onUp)
      })
      th.appendChild(handle)
    }

    var thead = el('thead')
    var headTr = el('tr')
    columns.forEach(function (col) {
      if (col.key === '__action') {
        var actTh = el('th', 'nn-element-table-th nn-element-table-th-action')
        actTh.setAttribute('scope', 'col')
        headTr.appendChild(actTh)
        return
      }
      var th = el('th', 'nn-element-table-th')
      th.setAttribute('data-sort-key', col.key)
      th.setAttribute('scope', 'col')
      th.setAttribute('title', col.label)
      var fieldDef = fieldDefOf(col.key)
      // Every header is a knowledge unit too: a `field` badge, like the cells below.
      // The plain label stays only as the no-kit / unblessable fallback.
      var headerBadge = null
      if (!plain && UI && typeof UI.Ku === 'function') {
        try {
          var declaredBy = fieldDef && fieldDef.declaredBy ? fieldDef.declaredBy : {}
          headerBadge = UI.Ku(
            'field',
            {
              family: declaredBy.family || modelId || 'model',
              concept: (fieldDef && fieldDef.concept) || col.key,
              name: col.key,
              label: col.label,
              vtype: fieldDef && fieldDef.type,
            },
            { doc: doc },
          )
        } catch (e) {
          headerBadge = null
        }
      }
      if (headerBadge) {
        headerBadge.classList.add('nn-element-table-th-label')
        th.appendChild(headerBadge)
      } else {
        th.appendChild(el('span', 'nn-element-table-th-label', col.label))
      }
      // The sort control is the ONLY click target in the header, so the field
      // badge's own "+" flyout opens the field options instead of re-sorting.
      // The indicator is always shown: both triangles in a muted tone while the
      // column is unsorted, a single dark triangle once it is sorted.
      var isSorted = sortState && sortState.key === col.key
      var dir = isSorted ? (sortState.dir === 'desc' ? 'desc' : 'asc') : 'none'
      var sortBtn = el('button', 'nn-element-table-sort')
      sortBtn.setAttribute('type', 'button')
      sortBtn.setAttribute('data-dir', dir)
      sortBtn.setAttribute('aria-label', 'Sort by ' + col.label)
      sortBtn.appendChild(el('span', 'nn-element-table-sort-up', '\u25b2'))
      sortBtn.appendChild(el('span', 'nn-element-table-sort-down', '\u25bc'))
      sortBtn.addEventListener('click', function () {
        if (typeof onSort === 'function') onSort(col.key)
      })
      th.appendChild(sortBtn)
      attachResizer(th, col)
      if (isSorted) {
        th.classList.add('sorted')
        th.setAttribute('aria-sort', sortState.dir === 'desc' ? 'descending' : 'ascending')
      }
      headTr.appendChild(th)
    })
    thead.appendChild(headTr)
    table.appendChild(thead)

    var tbody = el('tbody')
    var sorted = sortTableElements(projected, sortState)
    var renderRows = sorted.map(function (element) { return { element: element, depth: 0, children: [] } })
    var axisTree = null
    var axisNodeByElement = new Map()
    if (hierarchy) {
      axisTree = buildAxisTree(projected, Object.assign({}, hierarchy, { models: hierarchy.models || (options && options.models) || [] }))
      axisTree.nodes.forEach(function (node) { axisNodeByElement.set(node.element, node) })
      var ranks = {}
      sorted.forEach(function (element, index) { ranks[String(element.id)] = index })
      function sortAxisNodes(nodes) {
        nodes.sort(function (a, b) {
          var ar = ranks[String(a.element.id)]
          var br = ranks[String(b.element.id)]
          return (ar == null ? a.index : ar) - (br == null ? b.index : br)
        })
        nodes.forEach(function (node) { sortAxisNodes(node.children) })
      }
      sortAxisNodes(axisTree.roots)
      renderRows = []
      function flattenAxis(nodes, depth) {
        nodes.forEach(function (node) {
          renderRows.push({ element: node.element, depth: depth, children: node.children })
          flattenAxis(node.children, depth + 1)
        })
      }
      flattenAxis(axisTree.roots, 0)
    }
    if (!sorted.length) {
      var emptyTr = el('tr')
      var emptyTd = el('td', 'nn-element-table-empty', EMPTY_FILTER_MESSAGE)
      emptyTd.setAttribute('colspan', String(columns.length))
      emptyTr.appendChild(emptyTd)
      tbody.appendChild(emptyTr)
    }
    var rowRecords = new Map()
    var collapsedAxis = new Set()
    var buildRow = function (element, depth, childNodes) {
      var tr = el('tr')
      tr.setAttribute('data-element-id', String(element.id || ''))
      if (hierarchy) {
        tr.setAttribute('aria-level', String(depth + 1))
        if (childNodes && childNodes.length) tr.setAttribute('aria-expanded', 'true')
        var ancestorNode = axisNodeByElement.get(element)
        while (ancestorNode && ancestorNode.parent) {
          ancestorNode = ancestorNode.parent
          if (collapsedAxis.has(ancestorNode.element)) {
            tr.hidden = true
            break
          }
        }
      }
      if (element._draft) tr.classList.add('nn-element-table-draft')

      if (onPick) {
        var actionTd = el('td', 'nn-element-table-action')
        var openBtn = el(
          'button',
          'btn btn-sm nn-element-table-open' + (actionClass ? ' ' + actionClass : ''),
          actionLabel,
        )
        openBtn.type = 'button'
        openBtn.setAttribute('data-element-table-open', String(element.id || ''))
        if (selectedId === String(element.id || '')) {
          openBtn.classList.add('active')
          openBtn.setAttribute('aria-current', 'true')
        }
        if (typeof actionAttributes === 'function') {
          var attrs = actionAttributes(element)
          if (attrs && typeof attrs === 'object') {
            Object.keys(attrs).forEach(function (key) {
              if (attrs[key] !== undefined && attrs[key] !== null)
                openBtn.setAttribute(key, String(attrs[key]))
            })
          }
        }
        openBtn.addEventListener('click', function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault()
          if (ev && ev.stopPropagation) ev.stopPropagation()
          onPick(element)
        })
        actionTd.appendChild(openBtn)
        tr.appendChild(actionTd)
      }

      var rowCMeta = conceptMetaOf(conceptList, element.concept)
      var rowModel = (element && element.modelId) || modelId || ''
      var nameTd = el('td', 'nn-element-table-name')
      if (hierarchy) nameTd.style.paddingInlineStart = String(depth * 1.25) + 'em'
      if (hierarchy && childNodes && childNodes.length) {
        var toggle = el('button', 'nn-treegrid-toggle', '−')
        toggle.type = 'button'
        toggle.setAttribute('data-treegrid-toggle', '')
        toggle.setAttribute('aria-label', 'Collapse ' + String(element.name || element.id || 'row'))
        toggle.setAttribute('aria-expanded', 'true')
        toggle.addEventListener('click', function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault()
          if (ev && ev.stopPropagation) ev.stopPropagation()
          var expanded = toggle.getAttribute('aria-expanded') !== 'true'
          toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false')
          tr.setAttribute('aria-expanded', expanded ? 'true' : 'false')
          if (expanded) collapsedAxis.delete(element)
          else collapsedAxis.add(element)
          toggle.textContent = expanded ? '−' : '+'
          toggle.setAttribute('aria-label', (expanded ? 'Collapse ' : 'Expand ') + String(element.name || element.id || 'row'))
          updateAxisVisibility()
        })
        nameTd.appendChild(toggle)
      }
      var elBadge =
        UI && typeof UI.Ku === 'function'
          ? UI.Ku(
              'element',
              {
                model: rowModel,
                id: element.id,
                label: element.name || element.id || '',
                index: rowCMeta.index,
                color: rowCMeta.color,
              },
              { doc: doc },
            )
          : el('span', null, element.name || element.id || '')
      if (openFromName && elBadge) {
        // The name pill itself: its details button beside it keeps its own click.
        var pill = elBadge.querySelector('[data-nn-component="ku-unit"]') || elBadge
        pill.style.cursor = 'pointer'
        pill.setAttribute('tabindex', '0')
        var named = typeof actionAttributes === 'function' && !onPick ? actionAttributes(element) : null
        Object.keys(named || {}).forEach(function (key) {
          if (named[key] != null) pill.setAttribute(key, String(named[key]))
        })
        pill.addEventListener('click', function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault()
          openFromName(element)
        })
        pill.addEventListener('keydown', function (ev) {
          if (ev.key !== 'Enter' && ev.key !== ' ') return
          ev.preventDefault()
          openFromName(element)
        })
      }
      nameTd.appendChild(elBadge)
      if (element._draft) {
        // The local change reads with the same word as the card badge: "Unsent".
        var draftState = UI.StatusBadge(
          {
            status: 'local',
            label: UI.COPY.unsent,
            title:
              'This element has a change recorded in this console that has not been exported yet.',
          },
          { doc: doc },
        )
        draftState.classList.add('ml-2')
        nameTd.appendChild(draftState)
      }
      nameTd.setAttribute('title', String(element.name || element.id || ''))
      tr.appendChild(nameTd)

      if (mixedConcepts) {
        var conceptTd = el('td')
        if (element.concept) conceptTd.setAttribute('title', String(element.concept))
        var cBadge =
          UI && typeof UI.Ku === 'function'
            ? UI.Ku(
                'section',
                {
                  model: rowModel,
                  concept: element.concept || '',
                  label: element.concept || '',
                  index: rowCMeta.index,
                  color: rowCMeta.color,
                },
                { doc: doc },
              )
            : el('span', null, element.concept || '')
        conceptTd.appendChild(cBadge)
        tr.appendChild(conceptTd)
      }

      fieldCols.forEach(function (k) {
        var rawVal = element.fields && element.fields[k] !== undefined ? element.fields[k] : ''
        if ((rawVal === '' || rawVal == null) && Array.isArray(element.relations)) {
          var relMatches = element.relations
            .filter(function (r) {
              return r && r.field === k
            })
            .map(function (r) {
              return r.targetLabel || r.target || ''
            })
            .filter(Boolean)
          if (relMatches.length) rawVal = relMatches.join(', ')
        }
        var val = displayCellText(rawVal)
        var td = el('td', 'nn-element-table-cell')
        var custom = renderCell ? renderCell(k, element) : null
        if (custom) {
          td.appendChild(custom)
        } else if (val && !plain && UI && typeof UI.Ku === 'function') {
          td.appendChild(
            UI.Ku(
              'value',
              {
                model: rowModel,
                element: element.id,
                field: k,
                label: val,
                vtype: fieldTypeOf(schema, element.concept, k),
              },
              { doc: doc },
            ),
          )
        } else if (val) {
          td.appendChild(doc.createTextNode(val))
        }
        if (val) td.setAttribute('title', val)
        td.addEventListener('dblclick', function () {
          if (plain) return
          renderFieldDetailDialog(doc, {
            name: k,
            value: rawVal,
            type: fieldTypeOf(schema, element.concept, k),
            elementName: element.name || element.id || '',
            element: element.id,
            model: rowModel,
          })
        })
        tr.appendChild(td)
      })

      var tags = getElementEffectiveTags(element).join(', ')
      var tagsTd = el('td', 'nn-element-table-cell')
      if (tags && UI && typeof UI.Ku === 'function') {
        tagsTd.appendChild(
          UI.Ku(
            'value',
            {
              model: rowModel,
              element: element.id,
              field: 'tags',
              label: tags,
              vtype: 'select',
            },
            { doc: doc },
          ),
        )
      } else if (tags) {
        tagsTd.appendChild(doc.createTextNode(tags))
      }
      if (tags) tagsTd.setAttribute('title', tags)
      if (tagged) tr.appendChild(tagsTd)

      if (hierarchy) rowRecords.set(element, tr)

      return tr
    }
    table.appendChild(tbody)

    var wrap = el('div', 'nn-element-table-wrap')
    wrap.appendChild(table)
    // The mirror scroller and the table scroll as one: each follows the other, and the
    // equality guard stops the pair from echoing a scroll back and forth.
    topScroll.addEventListener('scroll', function () {
      if (wrap.scrollLeft !== topScroll.scrollLeft) wrap.scrollLeft = topScroll.scrollLeft
    })
    wrap.addEventListener('scroll', function () {
      if (topScroll.scrollLeft !== wrap.scrollLeft) topScroll.scrollLeft = wrap.scrollLeft
    })
    if (!plain) content.appendChild(topScroll)
    content.appendChild(wrap)

    chunked(
      tbody,
      renderRows,
      function (pageElements) {
        var frag = doc.createDocumentFragment()
        pageElements.forEach(function (rowInfo) {
          frag.appendChild(buildRow(rowInfo.element, rowInfo.depth, rowInfo.children))
        })
        return frag
      },
      RENDER_PAGE,
      wrap,
    )

    function updateAxisVisibility() {
      if (!hierarchy) return
      function visit(nodes, ancestorsVisible) {
        nodes.forEach(function (node) {
          var row = rowRecords.get(node.element)
          if (!row) return
          row.hidden = !ancestorsVisible
          var expanded = !collapsedAxis.has(node.element)
          visit(node.children, ancestorsVisible && expanded)
        })
      }
      visit(axisTree.roots, true)
    }
    if (hierarchy) updateAxisVisibility()
  }

