  // ---- One element and what it is linked to, one hop away -------------------------
  // Never the whole element graph: a force layout with a couple of thousand nodes
  // blocks the page for many seconds.

  // Links between elements: `relations` from the payload, plus field values that
  // address another element (`model@slug`, a slug of the same model, or `[[Name]]`).
  function elementLinks(elements) {
    var byId = {}
    var byModelName = {}
    elements.forEach(function (e) {
      byId[e.id] = e
      byModelName[e.modelId + '\u0000' + String(e.name).toLowerCase()] = e
    })
    function resolve(from, raw) {
      if (typeof raw !== 'string') return null
      var v = raw.trim().replace(/^\[\[|\]\]$/g, '')
      if (!v) return null
      if (byId[v]) return byId[v]
      if (byId[from.modelId + '@' + v]) return byId[from.modelId + '@' + v]
      return byModelName[from.modelId + '\u0000' + v.toLowerCase()] || null
    }
    var out = {}
    var inc = {}
    var seen = {}
    function add(from, to, field) {
      if (!to || to.id === from.id) return
      var key = from.id + '\u0000' + to.id + '\u0000' + field
      if (seen[key]) return
      seen[key] = true
      ;(out[from.id] = out[from.id] || []).push({ id: to.id, field: field })
      ;(inc[to.id] = inc[to.id] || []).push({ id: from.id, field: field })
    }
    elements.forEach(function (e) {
      var fields = (e && e.fields) || {}
      Object.keys(fields).forEach(function (name) {
        var values = Array.isArray(fields[name]) ? fields[name] : [fields[name]]
        values.forEach(function (v) {
          add(e, resolve(e, v), name)
        })
      })
      ;(Array.isArray(e.relations) ? e.relations : []).forEach(function (r) {
        if (r && r.target) add(e, byId[r.target], r.field || '')
      })
    })
    return { byId: byId, out: out, inc: inc }
  }

  /**
   * Draws element `id` with its direct links into `host`; a neighbour clicked calls
   * `opts.onPick(id)`. Returns the number of linked elements: 0 draws nothing.
   */
  function renderNeighbourhood(host, id, elements, schema, opts) {
    var links = elementLinks(
      elements.filter(function (e) {
        return e && e.id && e.modelId !== 'changes'
      }),
    )
    var outs = links.out[id] || []
    var ins = links.inc[id] || []
    var ids = [id]
    outs.concat(ins).forEach(function (n) {
      if (ids.indexOf(n.id) < 0) ids.push(n.id)
    })
    if (ids.length === 1 || !host) return ids.length - 1
    Studio.renderGraph(
      host,
      {
        layout: 'circular',
        height: 340,
        nodes: ids.map(function (nid) {
          var e = links.byId[nid]
          var isCenter = nid === id
          return {
            id: nid,
            shape: 'circle',
            center: isCenter,
            label: e.name || e.id,
            fill: conceptMetaOf(schema && schema.concepts, e.concept).hexColor,
            stroke: isCenter ? '#111827' : '#ffffff',
            strokeWidth: isCenter ? 3 : 1,
          }
        }),
        edges: outs
          .map(function (n) {
            return { source: id, target: n.id, field: n.field }
          })
          .concat(
            ins.map(function (n) {
              return { source: n.id, target: id, field: n.field }
            }),
          )
          .map(function (l) {
            return {
              source: l.source,
              target: l.target,
              color: '#64748b',
              width: 1.5,
              curveness: 0.1,
              label: l.field || '',
              labelColor: '#334155',
            }
          }),
      },
      {
        onPick: function (node) {
          if (node.id !== id && opts && opts.onPick) opts.onPick(node.id)
        },
      },
    )
    return ids.length - 1
  }

  /** The collapsible "Connections" section of an element page, or null when nothing links it. */
  function connectionsSection(doc, id, elements, schema) {
    var count = renderNeighbourhood(null, id, elements, schema)
    if (!count) return null
    var section = el('details', 'nn-connections')
    section.appendChild(el('summary', null, 'Connections (' + count + ')'))
    var host = el('div', 'nn-connections-graph')
    section.appendChild(host)
    // Drawn on first opening: a hidden host has no width to lay the graph out in.
    section.addEventListener('toggle', function () {
      if (!section.open || host.firstChild) return
      renderNeighbourhood(host, id, elements, schema, {
        onPick: function (picked) {
          focusElementCard(doc, picked)
        },
      })
    })
    return section
  }

