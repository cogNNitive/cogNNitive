  // ---- Schema tab: the concepts as an entity-relationship diagram ----------------
  // One box per concept with its fields, grouped by the bluepriNNt that declares it;
  // solid lines are matrices, dashed lines are fields that point to another concept.
  // The same schema is also told in words below the chart, so it reads without it.

  var SCHEMA_BOX_WIDTH = 230
  var SCHEMA_GAP_X = 100
  var SCHEMA_GAP_Y = 110
  var SCHEMA_MAX_COLS = 4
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

  function renderSchemaInWords(doc, groups, fieldsOf, counts, edges) {
    var words = el('section', 'nn-schema-words')
    words.appendChild(el('h3', 'nn-schema-words-title', 'The schema in words'))
    groups.forEach(function (g) {
      var group = el('div', 'nn-schema-group')
      group.appendChild(el('h3', null, g.family))
      var list = el('ul')
      g.concepts.forEach(function (c) {
        var li = el('li', 'nn-schema-concept')
        li.appendChild(conceptLink(doc, c))
        var text = ' — ' + plural(counts[c] || 0, 'element', 'elements') + '.'
        var fields = fieldsOf[c] || []
        if (fields.length) {
          text +=
            ' Fields: ' +
            fields
              .map(function (f) {
                return f.name + ' (' + (f.type || 'text') + ')'
              })
              .join(', ') +
            '.'
        }
        var refs = edges.filter(function (e) {
          return e.kind === 'reference' && e.source === c
        })
        if (refs.length) {
          text +=
            ' Points to ' +
            refs
              .map(function (e) {
                return e.target + (e.label ? ' (' + e.label + ')' : '')
              })
              .join(', ') +
            '.'
        }
        var mats = edges.filter(function (e) {
          return e.kind === 'matrix' && e.source === c
        })
        if (mats.length) {
          text +=
            ' Matrix with ' +
            mats
              .map(function (e) {
                return e.target + (e.label ? ' (' + e.label + ')' : '')
              })
              .join(', ') +
            '.'
        }
        li.appendChild(doc.createTextNode(text))
        list.appendChild(li)
      })
      group.appendChild(list)
      words.appendChild(group)
    })
    return words
  }

  function renderMetamodelView(doc, schema, matrices, elements) {
    var host = doc.getElementById('nn-tab-metamodel')
    if (!host) return
    host.innerHTML = ''
    // A domaiNN schema keeps one concept per bluepriNNt, so a name can repeat; the
    // diagram shows it once (graph nodes are keyed by name).
    var conceptNames = metamodelConceptNames(schema, elements).filter(function (c, i, all) {
      return all.indexOf(c) === i
    })
    if (!conceptNames.length) {
      host.appendChild(el('p', 'empty-state', 'No concepts to map.'))
      return
    }
    var counts = {}
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (e && e.concept) counts[e.concept] = (counts[e.concept] || 0) + 1
    })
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
    var legend = el('p', 'nn-schema-legend')
    legend.textContent =
      'Each box is a concept with its fields, grouped by bluepriNNt. A solid line is a matrix; a dashed line is a field that points to another concept. Click a box to see its elements.'
    root.appendChild(legend)
    var chartHost = el('div', 'nn-schema-chart')
    root.appendChild(chartHost)
    root.appendChild(renderSchemaInWords(doc, groups, fieldsOf, counts, edges))
    host.appendChild(root)

    // Layout: each bluepriNNt starts a new band of rows; boxes keep their real size
    // because the chart is sized to the layout instead of squeezing it into the view.
    var nodes = []
    var y = 0
    var cols = 1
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
            x: SCHEMA_PAD + SCHEMA_BOX_WIDTH / 2 + k * (SCHEMA_BOX_WIDTH + SCHEMA_GAP_X),
            y: SCHEMA_PAD + y + heights[k] / 2,
          })
        })
        y += rowHeight + SCHEMA_GAP_Y
      }
    })
    var width = cols * SCHEMA_BOX_WIDTH + (cols - 1) * SCHEMA_GAP_X + 2 * SCHEMA_PAD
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
            revealInKnowledge(doc, formatFacetToken('concept', node.id))
          },
        },
      )
    } catch (err) {
      // The schema in words below still explains the domaiNN without the diagram.
      if (typeof console !== 'undefined' && console.warn)
        console.warn('nn-console: schema diagram failed', err)
    }
  }

