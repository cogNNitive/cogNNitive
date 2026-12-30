  // ---- Schema tab: the concepts, how they connect and what one of them holds -----
  // A list of every concept, grouped by the bluepriNNt that declares it; one box per
  // concept in a diagram (solid lines are matrices, dashed lines are reference fields); and
  // the details of the selected concept, the same ones the concept guide shows.

  var SCHEMA_BOX_WIDTH = 230
  var SCHEMA_GAP_X = 140
  var SCHEMA_GAP_Y = 56
  var SCHEMA_MAX_COLS = 2
  var SCHEMA_MAX_FIELDS = 8
  var SCHEMA_LINE = 17
  var SCHEMA_HEADER = 34
  var SCHEMA_PAD = 20

  // The relationships between concepts: declared matrices, reference fields of the
  // schema, and references found in the data. One entry per source, target and label.
  function schemaEdges(schema, matrices, elements, conceptNames) {
    var known = {}
    conceptNames.forEach(function (c) {
      known[c] = true
    })
    var seen = {}
    var edges = []
    function add(kind, source, target, label) {
      if (!known[source] || !known[target]) return
      var key = kind + '\u0000' + source + '\u0000' + target + '\u0000' + label
      if (seen[key]) return
      seen[key] = true
      edges.push({ kind: kind, source: source, target: target, label: label })
    }
    var allMatrices = (Array.isArray(matrices) ? matrices : []).concat(
      schema && Array.isArray(schema.matrices) ? schema.matrices : [],
    )
    allMatrices.forEach(function (m) {
      if (m && m.source && m.target) add('matrix', m.source, m.target, m.name || '')
    })
    ;(schema && Array.isArray(schema.fields) ? schema.fields : []).forEach(function (f) {
      ;(Array.isArray(f && f.target_concepts) ? f.target_concepts : []).forEach(function (t) {
        add('reference', f.concept, t, f.name)
      })
    })
    var conceptOf = {}
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (e && e.id) conceptOf[e.id] = e.concept
    })
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      ;(Array.isArray(e && e.relations) ? e.relations : []).forEach(function (r) {
        var t = r && conceptOf[r.target]
        if (t) add('reference', e.concept, t, r.field || '')
      })
    })
    return edges
  }

  function schemaFamilyOf(schema, concept) {
    var list = schema && Array.isArray(schema.concepts) ? schema.concepts : []
    for (var i = 0; i < list.length; i++) {
      var c = list[i]
      if (c && typeof c === 'object' && c.name === concept)
        return (c.declaredBy && c.declaredBy.family) || 'Other'
    }
    return 'Other'
  }

  function renderMetamodelView(doc, schema, matrices, elements) {
    var host = doc.getElementById('nn-tab-metamodel')
    if (!host) return
    host.innerHTML = ''
    var conceptNames = metamodelConceptNames(schema, elements)
    if (!conceptNames.length) {
      host.appendChild(UI.EmptyState({ message: 'No concepts to map.' }, { doc: doc }))
      return
    }
    var counts = conceptElementCounts(elements)
    var fieldsOf = {}
    ;(schema && Array.isArray(schema.fields) ? schema.fields : []).forEach(function (f) {
      if (f && f.concept && f.name) (fieldsOf[f.concept] = fieldsOf[f.concept] || []).push(f)
    })
    var groups = []
    var groupOf = {}
    conceptNames.forEach(function (c) {
      var family = schemaFamilyOf(schema, c)
      if (!groupOf[family]) {
        groupOf[family] = { family: family, concepts: [] }
        groups.push(groupOf[family])
      }
      groupOf[family].concepts.push(c)
    })
    var edges = schemaEdges(schema, matrices, elements, conceptNames)

    var root = el('div', 'nn-schema')
    var index = el('nav', 'nn-schema-index')
    index.setAttribute('aria-label', 'Concepts')
    var buttons = {}
    groups.forEach(function (g) {
      var group = el('div', 'nn-schema-group')
      group.appendChild(el('h3', null, g.family))
      g.concepts.forEach(function (c) {
        var button = el('button', 'nn-schema-concept')
        button.setAttribute('type', 'button')
        button.setAttribute('data-concept', c)
        var dot = el('span', 'nn-schema-dot')
        dot.style.background = conceptMetaOf(schema && schema.concepts, c).hexColor
        button.appendChild(dot)
        button.appendChild(el('span', 'nn-schema-concept-name', c))
        button.appendChild(el('span', 'nn-schema-concept-count', counts[c] || 0))
        button.addEventListener('click', function () {
          select(c)
        })
        buttons[c] = button
        group.appendChild(button)
      })
      index.appendChild(group)
    })
    root.appendChild(index)

    var diagram = el('figure', 'nn-schema-diagram')
    var scroller = el('div', 'nn-schema-scroll')
    var chartHost = el('div', 'nn-schema-chart')
    scroller.appendChild(chartHost)
    diagram.appendChild(scroller)
    diagram.appendChild(
      el('figcaption', 'nn-schema-legend', 'Solid line: matrix. Dashed line: reference field.'),
    )
    root.appendChild(diagram)

    var detail = el('section', 'nn-schema-detail')
    detail.setAttribute('aria-live', 'polite')
    root.appendChild(detail)
    host.appendChild(root)

    function markSelected(name) {
      Object.keys(buttons).forEach(function (c) {
        buttons[c].setAttribute('aria-pressed', c === name ? 'true' : 'false')
      })
      chartHost.querySelectorAll('[data-node-id]').forEach(function (node) {
        node.classList.toggle('is-selected', node.getAttribute('data-node-id') === name)
      })
    }

    var selected = ''
    function select(name) {
      selected = name
      var concept = conceptByName(schema && schema.concepts, name) || { name: name }
      if (concept.name !== name) concept = { name: name }
      var modelId = (consoleMeta && (consoleMeta.modelId || consoleMeta.model)) || ''
      detail.innerHTML = ''
      var head = el('div', 'nn-guide-head')
      head.appendChild(conceptHeadBadge(doc, name, schema, modelId))
      var count = counts[name] || 0
      var show = el('button', 'nn-schema-show', 'Show ' + plural(count, 'element'))
      show.setAttribute('type', 'button')
      show.disabled = !count
      show.addEventListener('click', function () {
        revealInNavigator(doc, formatFacetToken('concept', name))
      })
      head.appendChild(show)
      detail.appendChild(head)
      conceptDetailSections(doc, concept, schema, matrices, modelId).forEach(function (node) {
        detail.appendChild(node)
      })
      markSelected(name)
    }

    // Layout: each bluepriNNt starts a new band of rows; boxes keep their real size
    // because the chart is sized to the layout instead of squeezing it into the view.
    var nodes = []
    var y = 0
    var cols = 1
    // The column gap holds the longest relation name, so it never lands on a box.
    var gapX = edges.reduce(function (most, e) {
      return Math.max(most, String(e.label || '').length * 6 + 36)
    }, SCHEMA_GAP_X)
    groups.forEach(function (g) {
      for (var i = 0; i < g.concepts.length; i += SCHEMA_MAX_COLS) {
        var row = g.concepts.slice(i, i + SCHEMA_MAX_COLS)
        cols = Math.max(cols, row.length)
        var heights = row.map(function (c) {
          var lines = Math.min((fieldsOf[c] || []).length, SCHEMA_MAX_FIELDS)
          if ((fieldsOf[c] || []).length > SCHEMA_MAX_FIELDS) lines++
          return SCHEMA_HEADER + Math.max(lines, 1) * SCHEMA_LINE + 14
        })
        var rowHeight = Math.max.apply(null, heights)
        row.forEach(function (c, k) {
          nodes.push({
            name: c,
            h: heights[k],
            x: SCHEMA_PAD + SCHEMA_BOX_WIDTH / 2 + k * (SCHEMA_BOX_WIDTH + gapX),
            y: SCHEMA_PAD + y + heights[k] / 2,
          })
        })
        y += rowHeight + SCHEMA_GAP_Y
      }
    })
    var width = cols * SCHEMA_BOX_WIDTH + (cols - 1) * gapX + 2 * SCHEMA_PAD
    var height = Math.max(200, y - SCHEMA_GAP_Y + 2 * SCHEMA_PAD)
    chartHost.style.height = height + 'px'
    chartHost.style.width = width + 'px'

    try {
      Studio.renderGraph(
        chartHost,
        {
          width: width,
          height: height,
          nodes: nodes.map(function (n) {
            var fields = fieldsOf[n.name] || []
            var lines = fields.slice(0, SCHEMA_MAX_FIELDS).map(function (f) {
              return f.name + '  ' + (f.type || 'text')
            })
            if (fields.length > SCHEMA_MAX_FIELDS)
              lines.push('+' + (fields.length - SCHEMA_MAX_FIELDS) + ' more fields')
            if (!lines.length) lines.push('no fields')
            return {
              id: n.name,
              x: n.x,
              y: n.y,
              width: SCHEMA_BOX_WIDTH,
              height: n.h,
              fill: '#ffffff',
              stroke: conceptMetaOf(schema && schema.concepts, n.name).hexColor,
              header: n.name + '  ·  ' + plural(counts[n.name] || 0, 'element', 'elements'),
              lines: lines,
              tooltip:
                n.name +
                ': ' +
                (fields.length
                  ? fields
                      .map(function (f) {
                        return f.name
                      })
                      .join(', ')
                  : 'no fields'),
            }
          }),
          edges: edges.map(function (e) {
            return {
              source: e.source,
              target: e.target,
              dash: e.kind === 'matrix' ? 'solid' : 'dashed',
              width: 1,
              color: '#64748b',
              label: e.label || '',
            }
          }),
        },
        {
          onPick: function (node) {
            select(node.id)
          },
        },
      )
    } catch (err) {
      // The concept list and the details still explain the domaiNN without the diagram.
      if (typeof console !== 'undefined' && console.warn)
        console.warn('nn-console: schema diagram failed', err)
    }
    select(selected || conceptNames[0])
  }

