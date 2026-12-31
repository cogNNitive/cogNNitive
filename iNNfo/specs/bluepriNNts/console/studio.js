/* global module: writable */
/* global Chart */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./ui-kit.js'))
  } else {
    root.nnStudio = factory(root.nnUI)
  }
})(typeof self !== 'undefined' ? self : this, function (UI) {
  'use strict'

  if (!UI) throw new Error('nnUI missing: load ui-kit.js first')

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n
  }

  var escapeHtml = UI.escapeHtml
  var el = UI.el

  function domainModelVersion(meta) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    return models.length === 1 && models[0] ? String(models[0].version || '') : ''
  }

  function isPureSeriesValue(value) {
    return value === null || (typeof value === 'number' && Number.isFinite(value))
  }

  function compileChartSeries(series, meta) {
    var source = isObject(series) ? series : {}
    var chartsMeta = Array.isArray(meta && meta.charts) ? meta.charts : []
    var charts = []
    var missing = []
    var invalid = []
    chartsMeta.forEach(function (c) {
      var id = c && c.id
      var label = String((c && c.label) || id || '')
      var raw = source[id]
      if (raw === undefined || raw === null) {
        missing.push({ id: id, label: label })
        return
      }
      var variants = []
      if (Array.isArray(raw)) {
        variants.push({ label: label, values: raw })
      } else if (isObject(raw)) {
        var keys = Object.keys(raw)
        if (keys.length === 0) {
          missing.push({ id: id, label: label })
          return
        }
        for (var k = 0; k < keys.length; k++) {
          var vLabel = String(keys[k])
          var v = raw[keys[k]]
          if (!Array.isArray(v)) {
            invalid.push({
              id: id,
              label: label,
              detail: 'variant "' + vLabel + '" is not an array',
            })
            return
          }
          variants.push({ label: vLabel, values: v })
        }
      } else {
        invalid.push({ id: id, label: label, detail: 'series must be an array or a variants map' })
        return
      }
      for (var vi = 0; vi < variants.length; vi++) {
        var values = variants[vi].values
        for (var i = 0; i < values.length; i++) {
          if (!isPureSeriesValue(values[i])) {
            invalid.push({
              id: id,
              label: label,
              detail:
                'non-pure series value at index ' + i + ' in variant "' + variants[vi].label + '"',
            })
            return
          }
        }
      }
      var n = Math.max.apply(
        null,
        variants.map(function (v) {
          return v.values.length
        }),
      )
      var xs = []
      for (var xi = 0; xi < (Number.isFinite(n) ? n : 0); xi++) xs.push(xi)
      charts.push({
        id: id,
        label: label,
        xs: xs,
        variants: variants,
        count: Number.isFinite(n) ? n : 0,
      })
    })
    return {
      ok: missing.length === 0 && invalid.length === 0,
      charts: charts,
      missing: missing,
      invalid: invalid,
    }
  }

  function monthAxis(meta, count) {
    var startMonth = Number(meta && meta.startMonth) || 1
    var fallbackYear = typeof Date !== 'undefined' ? new Date().getFullYear() : 2026
    var startYear = Number(meta && meta.startYear) || fallbackYear
    var n = Math.max(0, Number(count) || 0)
    var labels = []
    for (var i = 0; i < n; i++) {
      var m = ((startMonth - 1 + i) % 12) + 1
      var y = startYear + Math.floor((startMonth - 1 + i) / 12)
      labels.push(String(y) + '-' + pad2(m))
    }
    return labels
  }

  // ---- Charts (Chart.js) and diagrams (SVG) --------------------------------
  // Two entry points for built-in tabs and custom views, neither of them an emulation of
  // another library:
  // - renderChart(host, config, opts) draws a native Chart.js config ({ type, data, options }).
  // - renderGraph(host, spec, opts) draws a node-and-edge diagram as SVG from the small spec
  //   documented on it.
  var CHART_PALETTE = [
    '#2563eb',
    '#dc2626',
    '#16a34a',
    '#f59e0b',
    '#7c3aed',
    '#0891b2',
    '#db2777',
    '#65a30d',
  ]

  function chartLibrary() {
    if (typeof Chart !== 'undefined') return Chart
    return (typeof self !== 'undefined' && self.Chart) || null
  }

  function warnChartLibraryMissing() {
    if (typeof console !== 'undefined' && console.warn)
      console.warn(
        'nn-console: Chart library unavailable — charts need the vendored console bundle',
      )
  }

  /** The chart types this page can draw: the controllers Chart.js has registered. */
  function chartTypes(lib) {
    var items = lib.registry && lib.registry.controllers && lib.registry.controllers.items
    return items ? Object.keys(items) : []
  }

  /** Replaces the host's content with a visible error and returns it, ready to throw. */
  function chartError(host, message) {
    var doc = host.ownerDocument || document
    host.innerHTML = ''
    var p = doc.createElement('p')
    p.className = 'nn-chart-error'
    p.setAttribute('role', 'alert')
    p.textContent = message
    host.appendChild(p)
    return new Error(message)
  }

  function disposeChart(lib, host) {
    if (host.__nnChartObserver) {
      host.__nnChartObserver.disconnect()
      host.__nnChartObserver = null
    }
    var canvas = host.querySelector && host.querySelector('canvas')
    var previous = canvas && lib.getChart ? lib.getChart(canvas) : null
    if (previous) previous.destroy()
  }

  /**
   * The element under a click, deepest first: a treemap cell inside its group, a bar, a
   * point. Resolved from the elements' own geometry (`inRange`), so every chart type picks
   * the same way. Returns { item, datasetIndex, index } or null.
   */
  function pickAt(chart, canvas, event) {
    var box = canvas.getBoundingClientRect()
    var sx = box.width ? chart.width / box.width : 1
    var sy = box.height ? chart.height / box.height : 1
    var x = (event.clientX - box.left) * sx
    var y = (event.clientY - box.top) * sy
    var best = null
    ;(chart.data.datasets || []).forEach(function (ds, di) {
      var meta = chart.getDatasetMeta(di)
      if (!meta || meta.hidden) return
      ;(meta.data || []).forEach(function (cell, i) {
        if (!cell || typeof cell.inRange !== 'function' || !cell.inRange(x, y, true)) return
        var area =
          typeof cell.width === 'number' && typeof cell.height === 'number'
            ? Math.abs(cell.width * cell.height)
            : 0
        if (!best || area < best.area) best = { cell: cell, area: area, di: di, i: i }
      })
    })
    if (!best) return null
    var raw = best.cell.$context ? best.cell.$context.raw : null
    var ds = chart.data.datasets[best.di]
    var item = raw && raw._data ? raw._data : ds && ds.data ? ds.data[best.i] : raw
    return { item: item, datasetIndex: best.di, index: best.i }
  }

  /**
   * Draws a native Chart.js config into `host` on a fresh canvas and returns the Chart.
   * The console sizes the canvas itself (a hidden tab has no size to respond to): `opts`
   * takes `width` and `height` in px, else the host's size, else 960x400. A dataset with no
   * colour takes the console palette. `opts.onPick(item, hit)` is called with the data item
   * of the element clicked (a treemap cell's own record, a bar's value). A type Chart.js has
   * not registered is an error shown in the host and thrown, never another type.
   */
  function renderChart(host, config, opts) {
    if (!host) return null
    var o = opts || {}
    var lib = chartLibrary()
    if (!lib) {
      warnChartLibraryMissing()
      return null
    }
    if (!isObject(config) || typeof config.type !== 'string' || !config.type) {
      throw chartError(
        host,
        'nn-console: renderChart takes a Chart.js config { type, data, options }',
      )
    }
    var types = chartTypes(lib)
    if (types.indexOf(config.type) === -1) {
      throw chartError(
        host,
        'nn-console: chart type "' +
          config.type +
          '" is not available; this console draws ' +
          types.join(', '),
      )
    }
    disposeChart(lib, host)
    var doc = host.ownerDocument || document
    var canvas = doc.createElement('canvas')
    host.innerHTML = ''
    host.appendChild(canvas)
    var autoWidth = o.width === undefined
    var autoHeight = o.height === undefined
    canvas.width = autoWidth ? host.clientWidth || 960 : o.width
    canvas.height = autoHeight ? host.clientHeight || 400 : o.height
    canvas.style.backgroundColor = '#ffffff'
    if (!autoHeight) canvas.style.height = o.height + 'px'
    if (!autoWidth) canvas.style.width = o.width + 'px'

    var options = isObject(config.options) ? config.options : {}
    if (options.responsive === undefined) options.responsive = false
    if (options.maintainAspectRatio === undefined) options.maintainAspectRatio = false
    if (options.animation === undefined) options.animation = false
    config.options = options
    ;((config.data && config.data.datasets) || []).forEach(function (ds, i) {
      var color = CHART_PALETTE[i % CHART_PALETTE.length]
      if (ds.borderColor === undefined) ds.borderColor = color
      if (ds.backgroundColor === undefined) ds.backgroundColor = color
    })

    var chart = new lib(canvas, config)
    if (typeof o.onPick === 'function') {
      canvas.addEventListener('click', function (event) {
        var hit = pickAt(chart, canvas, event)
        if (hit) o.onPick(hit.item, hit)
      })
    }
    if (typeof ResizeObserver !== 'undefined' && (autoWidth || autoHeight)) {
      host.__nnChartObserver = new ResizeObserver(function () {
        if (chart.canvas && host.clientWidth) chart.resize()
      })
      host.__nnChartObserver.observe(host)
    }
    return chart
  }

  var SVG_NS = 'http://www.w3.org/2000/svg'

  function svgEl(doc, tag, attrs) {
    var node = doc.createElementNS(SVG_NS, tag)
    Object.keys(attrs || {}).forEach(function (k) {
      if (attrs[k] !== undefined && attrs[k] !== null) node.setAttribute(k, String(attrs[k]))
    })
    return node
  }

  function dashOf(kind) {
    if (kind === 'dashed') return '5,5'
    if (kind === 'dotted') return '2,2'
    return undefined
  }

  function circularPositions(nodes, width, height) {
    var pos = {}
    var centre =
      nodes.filter(function (n) {
        return n.center
      })[0] || nodes[0]
    var others = nodes.filter(function (n) {
      return n !== centre
    })
    var radius = Math.max(60, Math.min(width, height) / 2 - 50)
    if (centre) pos[centre.id] = { x: width / 2, y: height / 2 }
    others.forEach(function (n, i) {
      var angle = (2 * Math.PI * i) / (others.length || 1) - Math.PI / 2
      pos[n.id] = {
        x: width / 2 + radius * Math.cos(angle),
        y: height / 2 + radius * Math.sin(angle),
      }
    })
    return pos
  }

  function drawRectNode(doc, g, node, p) {
    var w = node.width || 120
    var h = node.height || 40
    var x = p.x - w / 2
    var y = p.y - h / 2
    var stroke = node.stroke || '#3b82f6'
    g.appendChild(
      svgEl(doc, 'rect', {
        x: x,
        y: y,
        width: w,
        height: h,
        rx: 6,
        fill: node.fill || '#ffffff',
        stroke: stroke,
        'stroke-width': node.strokeWidth !== undefined ? node.strokeWidth : 1,
        'stroke-dasharray': dashOf(node.dash),
        opacity: node.opacity !== undefined && node.opacity !== 1 ? node.opacity : undefined,
      }),
    )
    var lines = Array.isArray(node.lines) ? node.lines : []
    if (node.header) {
      // A band in the stroke colour with the name in it, then one line per entry below.
      g.appendChild(
        svgEl(doc, 'path', {
          d:
            'M ' +
            x +
            ' ' +
            (y + 6) +
            ' Q ' +
            x +
            ' ' +
            y +
            ' ' +
            (x + 6) +
            ' ' +
            y +
            ' L ' +
            (x + w - 6) +
            ' ' +
            y +
            ' Q ' +
            (x + w) +
            ' ' +
            y +
            ' ' +
            (x + w) +
            ' ' +
            (y + 6) +
            ' L ' +
            (x + w) +
            ' ' +
            (y + 26) +
            ' L ' +
            x +
            ' ' +
            (y + 26) +
            ' Z',
          fill: stroke,
        }),
      )
      var head = svgEl(doc, 'text', {
        class: 'nn-graph-header',
        x: x + 8,
        y: y + 17,
        'font-size': 12,
        'font-weight': 600,
        fill: '#ffffff',
      })
      head.textContent = node.header
      g.appendChild(head)
      var body = svgEl(doc, 'text', {
        class: 'nn-graph-lines',
        x: x + 8,
        y: y + 42,
        'font-size': 11,
        fill: '#374151',
      })
      lines.forEach(function (line, i) {
        var span = svgEl(doc, 'tspan', { x: x + 8, dy: i === 0 ? 0 : 16 })
        span.textContent = line
        body.appendChild(span)
      })
      g.appendChild(body)
      return
    }
    var titles = Array.isArray(node.title) ? node.title : node.title ? [node.title] : []
    if (!titles.length && !node.sub) titles = [node.label || node.id]
    var text = svgEl(doc, 'text', {
      class: 'nn-graph-title',
      x: x + 8,
      y: node.sub ? y + 18 : y + h / 2 + 4,
      'font-size': 12,
      'font-weight': node.sub ? 600 : 400,
      fill: node.color || '#111827',
    })
    titles.forEach(function (t, i) {
      var span = svgEl(doc, 'tspan', { x: x + 8, dy: i === 0 ? 0 : 15 })
      span.textContent = t
      text.appendChild(span)
    })
    g.appendChild(text)
    if (node.sub) {
      var sub = svgEl(doc, 'text', {
        class: 'nn-graph-sub',
        x: x + 8,
        y: y + 18 + titles.length * 15,
        'font-size': 10,
        fill: node.subColor || '#6b7280',
      })
      sub.textContent = node.sub
      g.appendChild(sub)
    }
    if (node.ring) {
      var halo = svgEl(doc, 'rect', {
        class: 'nn-graph-ring',
        x: x - 4,
        y: y - 4,
        width: w + 8,
        height: h + 8,
        rx: 8,
        fill: 'none',
        stroke: '#2563eb',
        'stroke-width': 2.5,
      })
      halo.style.pointerEvents = 'none'
      g.appendChild(halo)
    }
  }

  function drawCircleNode(doc, g, node, p) {
    var r = node.r || (node.center ? 24 : 15)
    g.appendChild(
      svgEl(doc, 'circle', {
        cx: p.x,
        cy: p.y,
        r: r,
        fill: node.fill || '#ffffff',
        stroke: node.stroke || '#3b82f6',
        'stroke-width': node.strokeWidth || (node.center ? 3 : 1),
      }),
    )
    var label = svgEl(doc, 'text', {
      class: 'nn-graph-title',
      x: p.x,
      y: p.y + r + 14,
      'font-size': 11,
      'font-weight': node.center ? 600 : 400,
      'text-anchor': 'middle',
      fill: '#1f2937',
    })
    label.textContent = node.label || node.id
    g.appendChild(label)
  }

  /** A filled arrowhead at `to`, drawn as a path (an svg marker would need a page-wide id). */
  function arrowHead(doc, back, to, edge) {
    var dx = to.x - back.x
    var dy = to.y - back.y
    var len = Math.sqrt(dx * dx + dy * dy) || 1
    var ux = dx / len
    var uy = dy / len
    var size = 8
    var bx = to.x - ux * size
    var by = to.y - uy * size
    return svgEl(doc, 'path', {
      class: 'nn-graph-arrow',
      d:
        'M ' +
        to.x +
        ' ' +
        to.y +
        ' L ' +
        (bx - uy * size * 0.5) +
        ' ' +
        (by + ux * size * 0.5) +
        ' L ' +
        (bx + uy * size * 0.5) +
        ' ' +
        (by - ux * size * 0.5) +
        ' Z',
      fill: edge.color || '#94a3b8',
      opacity: edge.opacity !== undefined && edge.opacity !== 1 ? edge.opacity : undefined,
    })
  }

  /** The point a share `t` of the way along a polyline. */
  function pointAlong(points, t) {
    var lengths = []
    var total = 0
    for (var i = 1; i < points.length; i++) {
      var dx = points[i].x - points[i - 1].x
      var dy = points[i].y - points[i - 1].y
      lengths.push(Math.sqrt(dx * dx + dy * dy))
      total += lengths[i - 1]
    }
    var left = total * t
    var k = 0
    while (k < lengths.length - 1 && left > lengths[k]) left -= lengths[k++]
    var share = lengths[k] ? left / lengths[k] : 0
    return {
      x: points[k].x + (points[k + 1].x - points[k].x) * share,
      y: points[k].y + (points[k + 1].y - points[k].y) * share,
    }
  }

  function drawEdgeLabel(doc, parent, edge, mx, my) {
    var g = svgEl(doc, 'g', { class: 'nn-graph-edge-label' })
    var len = edge.label.length * 6 + 12
    g.appendChild(
      svgEl(doc, 'rect', {
        x: mx - len / 2,
        y: my - 8,
        width: len,
        height: 16,
        rx: 4,
        fill: edge.labelBackground || '#ffffff',
        stroke: '#cbd5e1',
        'stroke-width': 1,
      }),
    )
    var text = svgEl(doc, 'text', {
      x: mx,
      y: my + 3,
      'font-size': 10,
      'font-weight': 500,
      'text-anchor': 'middle',
      fill: edge.labelColor || '#475569',
    })
    text.textContent = edge.label
    g.appendChild(text)
    parent.appendChild(g)
  }

  function drawMark(doc, svg, mark) {
    var w = mark.width || 38
    var h = mark.height || 13
    var g = svgEl(doc, 'g', { class: 'nn-graph-' + mark.kind })
    g.style.pointerEvents = 'none'
    if (mark.kind === 'badge') {
      g.appendChild(
        svgEl(doc, 'rect', {
          x: mark.x - w / 2,
          y: mark.y - h / 2,
          width: w,
          height: h,
          rx: 3,
          fill: mark.color || '#2563eb',
        }),
      )
      var text = svgEl(doc, 'text', {
        x: mark.x,
        y: mark.y + 3,
        'font-size': 8,
        'font-weight': 700,
        'text-anchor': 'middle',
        fill: mark.textColor || '#ffffff',
      })
      text.textContent = mark.text || ''
      g.appendChild(text)
    } else {
      g.appendChild(
        svgEl(doc, 'rect', {
          x: mark.x - w / 2,
          y: mark.y - h / 2,
          width: w,
          height: h,
          rx: 8,
          fill: 'none',
          stroke: mark.color || '#2563eb',
          'stroke-width': mark.strokeWidth || 2.5,
        }),
      )
    }
    svg.appendChild(g)
  }

  /**
   * Draws a node-and-edge diagram into `host` as SVG and returns the svg element. Calling it
   * again on the same host replaces the drawing.
   *
   * spec = { width?, height?, layout?: 'circular', nodes, edges?, marks? }, all in px.
   *   node: { id, x, y, shape?: 'rect' | 'circle', width?, height?, r?, center?,
   *           fill?, stroke?, strokeWidth?, dash?: 'dashed' | 'dotted', opacity?,
   *           header?, lines?: string[]   (a coloured band with the name, then lines)
   *           title?: string | string[], sub?, color?, subColor?   (bold lines, a sub line)
   *           label?   (a circle's caption), tooltip?, ring?, className?, attrs? }
   *     Under layout 'circular' the `center` node sits in the middle and the rest around it.
   *   edge: { source, target, from?: [x, y], to?: [x, y], color?, width?, dash?, opacity?,
   *           via?: [x, y][], curveness?, label?, labelColor?, labelBackground?,
   *           tooltip?, hideWhenCrowded? }
   *     Drawn between the node centres unless `from` and `to` are given; `via` makes it a
   *     polyline through those points. A label with no free spot is dropped when
   *     `hideWhenCrowded` is set, leaving the edge's tooltip.
   *   mark: { kind: 'ring' | 'badge', x, y, width?, height?, color?, strokeWidth?, text? }
   * opts.onPick(node) is called with the spec node that was clicked.
   */
  function renderGraph(host, spec, opts) {
    if (!host) return null
    var o = opts || {}
    var s = spec || {}
    var doc = host.ownerDocument || document
    var width = s.width || host.clientWidth || 960
    var height = Math.max(200, s.height || host.clientHeight || 450)
    var nodes = Array.isArray(s.nodes) ? s.nodes : []
    var pos = {}
    if (s.layout === 'circular') pos = circularPositions(nodes, width, height)
    else
      nodes.forEach(function (n) {
        pos[n.id] = { x: Number(n.x) || 0, y: Number(n.y) || 0 }
      })

    host.innerHTML = ''
    var svg = svgEl(doc, 'svg', {
      width: width,
      height: height,
      viewBox: '0 0 ' + width + ' ' + height,
      class: 'nn-svg-graph',
    })
    svg.style.display = 'block'
    svg.style.width = '100%'
    svg.style.height = '100%'
    svg.style.overflow = 'visible'
    var edgesG = svgEl(doc, 'g', { class: 'nn-graph-links' })
    // Labels sit above the nodes, and the labels of edges between the same two nodes
    // stack instead of covering each other.
    var labelsG = svgEl(doc, 'g', { class: 'nn-graph-edge-labels' })
    var labelled = {}
    var labels = []
    var halfHeight = {}
    nodes.forEach(function (n) {
      halfHeight[n.id] = n.height ? n.height / 2 : 20
    })
    ;(Array.isArray(s.edges) ? s.edges : []).forEach(function (edge) {
      var a = pos[edge.source]
      var b = pos[edge.target]
      if (!a || !b) return
      var from = edge.from ? { x: edge.from[0], y: edge.from[1] } : a
      var to = edge.to ? { x: edge.to[0], y: edge.to[1] } : b
      var points = [from]
        .concat(
          (edge.via || []).map(function (p) {
            return { x: p[0], y: p[1] }
          }),
        )
        .concat([to])
      var d = points
        .map(function (p, i) {
          return (i ? 'L ' : 'M ') + p.x + ' ' + p.y
        })
        .join(' ')
      // The arrowhead points along the last stretch of the line: from the curve's control
      // point, or from the last point before the end.
      var back = points[points.length - 2]
      if (edge.curveness) {
        back = {
          x: (from.x + to.x) / 2 - (to.y - from.y) * edge.curveness,
          y: (from.y + to.y) / 2 + (to.x - from.x) * edge.curveness,
        }
        d = 'M ' + from.x + ' ' + from.y + ' Q ' + back.x + ' ' + back.y + ' ' + to.x + ' ' + to.y
      }
      var path = svgEl(doc, 'path', {
          class: 'nn-graph-edge',
          'data-source': edge.source,
          'data-target': edge.target,
          d: d,
          fill: 'none',
          stroke: edge.color || '#94a3b8',
          'stroke-width': edge.width || 1.5,
          'stroke-dasharray': dashOf(edge.dash),
          opacity: edge.opacity !== undefined && edge.opacity !== 1 ? edge.opacity : undefined,
        })
      if (edge.tooltip) {
        var edgeTip = svgEl(doc, 'title')
        edgeTip.textContent = edge.tooltip
        path.appendChild(edgeTip)
      }
      edgesG.appendChild(path)
      edgesG.appendChild(arrowHead(doc, back, to, edge))
      if (edge.label) {
        var pair = [edge.source, edge.target].sort().join('\u0000')
        labelled[pair] = labelled[pair] || []
        var line = edge.via ? points : [a, b]
        var item = { edge: edge, line: line, pair: pair, index: labelled[pair].length }
        labelled[pair].push(item)
        labels.push(item)
      }
    })
    // A label never covers a box or another label: it slides along its line, and out of
    // the way of the lines' midpoint, to the first free spot.
    var placed = []
    var covers = function (box, x, y, halfWidth) {
      return Math.abs(x - box.x) < box.width / 2 + halfWidth && Math.abs(y - box.y) < box.height / 2 + 8
    }
    var taken = function (x, y, halfWidth) {
      return (
        nodes.some(function (n) {
          var p = pos[n.id]
          return p && n.width && covers({ x: p.x, y: p.y, width: n.width, height: n.height }, x, y, halfWidth)
        }) ||
        placed.some(function (box) {
          return covers(box, x, y, halfWidth)
        })
      )
    }
    labels.forEach(function (item) {
      var halfWidth = (item.edge.label.length * 6 + 12) / 2
      var stack = (item.index - (labelled[item.pair].length - 1) / 2) * 18
      // A node pointing at itself: the label goes above it, not across its content.
      if (item.edge.source === item.edge.target) stack -= halfHeight[item.edge.source] + 9
      var at = function (t) {
        var p = pointAlong(item.line, t)
        return { x: p.x, y: p.y + stack }
      }
      var spot = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8].map(at).filter(function (p) {
        return !taken(p.x, p.y, halfWidth)
      })[0]
      if (!spot) {
        if (item.edge.hideWhenCrowded) return
        spot = at(0.5)
      }
      placed.push({ x: spot.x, y: spot.y, width: halfWidth * 2, height: 16 })
      drawEdgeLabel(doc, labelsG, item.edge, spot.x, spot.y)
    })
    svg.appendChild(edgesG)

    var nodesG = svgEl(doc, 'g', { class: 'nn-graph-nodes' })
    nodes.forEach(function (node) {
      var p = pos[node.id]
      if (!p) return
      var g = svgEl(doc, 'g', {
        class: 'nn-graph-node' + (node.className ? ' ' + node.className : ''),
        'data-node-id': node.id,
      })
      Object.keys(node.attrs || {}).forEach(function (k) {
        g.setAttribute(k, String(node.attrs[k]))
      })
      if (node.shape === 'circle') drawCircleNode(doc, g, node, p)
      else drawRectNode(doc, g, node, p)
      var tip = svgEl(doc, 'title')
      tip.textContent = node.tooltip || node.label || node.id
      g.appendChild(tip)
      if (typeof o.onPick === 'function') {
        g.style.cursor = 'pointer'
        g.addEventListener('click', function () {
          o.onPick(node)
        })
      }
      nodesG.appendChild(g)
    })
    svg.appendChild(nodesG)
    svg.appendChild(labelsG)
    ;(Array.isArray(s.marks) ? s.marks : []).forEach(function (mark) {
      drawMark(doc, svg, mark)
    })
    host.appendChild(svg)
    return svg
  }

  function renderCharts(host, model, meta) {
    if (!host) return
    var compiled = compileChartSeries(isObject(model) ? model.series : {}, meta)
    compiled.missing.forEach(function (c) {
      if (typeof console !== 'undefined' && console.warn)
        console.warn('nn-console: chart skipped — missing series for chart "' + c.id + '"')
    })
    compiled.invalid.forEach(function (c) {
      if (typeof console !== 'undefined' && console.warn)
        console.warn('nn-console: chart skipped — ' + c.label + ' (' + c.detail + ')')
    })
    if (!chartLibrary()) {
      warnChartLibraryMissing()
      return
    }
    var windowCount = (Number(meta && meta.months) || 0) + (Number(meta && meta.historyMonths) || 0)
    compiled.charts.forEach(function (chart) {
      var section = el('section', 'nn-chart')
      if (!section) return
      var heading = el('h3', 'nn-chart-title', chart.label)
      if (heading) section.appendChild(heading)
      var canvas = el('div', 'nn-chart-canvas')
      if (canvas) section.appendChild(canvas)
      host.appendChild(section)
      var labels = monthAxis(meta, windowCount || chart.count)
      try {
        renderChart(
          canvas,
          {
            type: 'line',
            data: {
              labels: chart.xs.map(function (x) {
                return labels[x] != null ? labels[x] : String(x)
              }),
              datasets: chart.variants.map(function (variant) {
                return {
                  label: variant.label,
                  data: variant.values,
                  borderWidth: 2,
                  pointRadius: 0,
                  spanGaps: false,
                }
              }),
            },
            options: {
              interaction: { mode: 'index', intersect: false },
              plugins: { legend: { display: true, position: 'top' } },
              scales: { x: { grid: { display: false } } },
            },
          },
          { height: 240 },
        )
      } catch (err) {
        if (typeof console !== 'undefined' && console.warn)
          console.warn('nn-console: chart render failed for "' + chart.id + '"', err)
      }
    })
  }

  function formatGridNumber(v) {
    if (v == null || isNaN(v)) return '-'
    var abs = Math.abs(v)
    if (abs >= 1000000) return (v / 1000000).toFixed(1) + 'M'
    if (abs >= 10000) return Math.round(v).toLocaleString()
    if (abs >= 100) return (Math.round(v * 10) / 10).toLocaleString()
    return (Math.round(v * 100) / 100).toString()
  }

  function normalizeKey(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  }

  var warnedUnresolvedOperands = {}
  function warnUnresolvedOperand(token, formula) {
    var key = formula + '::' + token
    if (warnedUnresolvedOperands[key]) return
    warnedUnresolvedOperands[key] = true
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[innfo] Timeline formula "' + formula + '": unresolved operand "' + token + '"')
    }
  }

  function baseValueOf(row) {
    return row.base != null
      ? Number(row.base)
      : row.metricValue != null
        ? Number(row.metricValue)
        : row.val != null
          ? Number(row.val)
          : 0
  }

  function growValue(base, growth, m) {
    var factor = Number(growth.factor) || 0
    if (growth.mode === 'compound' && factor) return base * Math.pow(1 + factor / 100, m)
    if (growth.mode === 'additive' && factor) return base + factor * m
    return base
  }

  function evaluateFormulaTree(row, m, rowMap, overrides, memo, growthState, historyCount) {
    var memoKey = row.id + '|' + m
    if (memo[memoKey] !== undefined) return memo[memoKey]
    if (memo[memoKey] === null) return 0
    memo[memoKey] = null

    var val = 0
    var isVar =
      row.variable ||
      (!row.formula && (row.base != null || row.metricValue != null || row.val != null))

    if (isVar) {
      var growth = growthState[row.id] || row.growth || { mode: 'fixed', factor: 0 }
      if (overrides[row.id] !== undefined) {
        if (typeof overrides[row.id] === 'number') {
          val = growValue(Number(overrides[row.id]) || 0, growth, m)
        } else if (overrides[row.id] && overrides[row.id][m] !== undefined) {
          val = Number(overrides[row.id][m]) || 0
        } else {
          val = growValue(baseValueOf(row), growth, m)
        }
      } else {
        val = growValue(baseValueOf(row), growth, m)
      }
    } else if (Array.isArray(row.history) && m < row.history.length && row.history[m] !== null) {
      val = Number(row.history[m]) || 0
    } else if (row.formula) {
      val = parseAndEvalFormula(
        String(row.formula).trim(),
        m,
        rowMap,
        overrides,
        memo,
        growthState,
        historyCount,
      )
      var gRow = growthState[row.id] || row.growth || { mode: 'fixed', factor: 0 }
      var factorRow = Number(gRow.factor) || 0
      if (gRow.mode === 'compound' && factorRow) {
        val = val * Math.pow(1 + factorRow / 100, m)
      } else if (gRow.mode === 'additive' && factorRow) {
        val = val + factorRow * m
      }
    } else if (row.base != null) {
      val = Number(row.base)
    } else if (row.metricValue != null) {
      val = Number(row.metricValue)
    }

    memo[memoKey] = val
    return val
  }

  function parseAndEvalFormula(formula, m, rowMap, overrides, memo, growthState, historyCount) {
    if (!formula || /^<.*>$/.test(formula)) return 0
    var cleaned = formula.replace(/\s+[xX]\s+/g, ' * ')
    var tokens = cleaned
      .split(/(\s*[+\-*/]\s*)/)
      .map(function (s) {
        return s.trim()
      })
      .filter(Boolean)
    if (!tokens.length) return 0

    function resolveOperand(token) {
      var num = Number(token)
      if (!isNaN(num)) return num
      var norm = normalizeKey(token)
      var targetRow = rowMap[norm]
      if (targetRow) {
        var operandVal = evaluateFormulaTree(
          targetRow,
          m,
          rowMap,
          overrides,
          memo,
          growthState,
          historyCount,
        )
        if (!targetRow.formula && String(targetRow.metricUnit || '').trim() === '%')
          operandVal = operandVal / 100
        return operandVal
      }
      warnUnresolvedOperand(token, formula)
      return NaN
    }

    var terms = []
    var ops = []
    var i = 0
    while (i < tokens.length) {
      var tok = tokens[i]
      if (tok === '+' || tok === '-') {
        ops.push(tok)
        i++
      } else {
        var currentVal = resolveOperand(tok)
        while (i + 1 < tokens.length && (tokens[i + 1] === '*' || tokens[i + 1] === '/')) {
          var op = tokens[i + 1]
          var nextOperand = resolveOperand(tokens[i + 2])
          if (op === '*') currentVal = currentVal * nextOperand
          else if (op === '/') currentVal = nextOperand !== 0 ? currentVal / nextOperand : 0
          i += 2
        }
        terms.push(currentVal)
        i++
      }
    }

    if (!terms.length) return 0
    var res = terms[0]
    for (var j = 0; j < ops.length; j++) {
      var term = terms[j + 1] == null ? 0 : terms[j + 1]
      if (ops[j] === '+') res += term
      else if (ops[j] === '-') res -= term
    }
    return res
  }

  function exportTimelineCsv(meta, rows, totalMonths, labels, rowValues) {
    var lines = []
    lines.push('# Timeline & P&L Projection Export')
    lines.push('# Model: ' + (meta.model || ''))
    lines.push('# Version: ' + domainModelVersion(meta))
    lines.push('# Generated: ' + (meta.generated_at || meta.generated || ''))
    lines.push('')
    var header = ['Group', 'Metric', 'Type', 'Unit', 'Growth Rule']
    for (var m = 0; m < totalMonths; m++) {
      header.push(labels[m] != null ? labels[m] : 'Month ' + (m + 1))
    }
    header.push('Total')
    lines.push(
      header
        .map(function (s) {
          return '"' + String(s).replace(/"/g, '""') + '"'
        })
        .join(','),
    )

    rows.forEach(function (r) {
      var g = r.growth || { mode: 'fixed', factor: 0 }
      var vals = rowValues[r.id] || []
      var sum = vals.reduce(function (a, b) {
        return a + b
      }, 0)
      var rowLine = [
        r.grp || '',
        r.label || r.id,
        r.metricType || '',
        r.metricUnit || '',
        g.mode + (g.factor ? ' (' + g.factor + ')' : ''),
      ]
      for (var i = 0; i < totalMonths; i++) {
        rowLine.push(
          vals[i] != null && Number.isFinite(vals[i]) ? Math.round(vals[i] * 100) / 100 : '',
        )
      }
      rowLine.push(Number.isFinite(sum) ? Math.round(sum * 100) / 100 : '')
      lines.push(
        rowLine
          .map(function (s) {
            return '"' + String(s).replace(/"/g, '""') + '"'
          })
          .join(','),
      )
    })

    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
      var blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
      var url = URL.createObjectURL(blob)
      var a = document.createElement('a')
      a.href = url
      a.download = (meta.slug || 'timeline') + '_projection.csv'
      a.click()
      setTimeout(function () {
        URL.revokeObjectURL(url)
      }, 1000)
    }
  }

  function getSemanticBarColor(val, minVal, maxVal, row) {
    if (row && row.colors && row.colors.gradient) {
      var grad = row.colors.gradient
      if (val <= minVal && grad.low) return grad.low
      if (val >= maxVal && grad.high) return grad.high
      if (grad.mid) return grad.mid
    }
    if (row && row.colors && row.colors.base) {
      return row.colors.base
    }

    if (val < 0) {
      return '#ef4444'
    }

    var metricType = (row && (row.metricType || row.type)) || ''
    var isCost =
      metricType === 'cost' ||
      metricType === 'expense' ||
      /cost|churn|cpa|cac|expense|churn/i.test((row && (row.id || row.label)) || '')

    var effectiveMin = Math.min(0, minVal)
    var effectiveMax = Math.max(0.0001, maxVal)
    var range = effectiveMax - effectiveMin
    var ratio = range > 0 ? (val - effectiveMin) / range : 1
    ratio = Math.max(0, Math.min(1, ratio))

    if (isCost) {
      if (ratio < 0.35) return '#86efac'
      if (ratio < 0.7) return '#f59e0b'
      return '#ef4444'
    } else {
      if (ratio < 0.25) return '#cbd5e1'
      if (ratio < 0.55) return '#6ee7b7'
      if (ratio < 0.85) return '#10b981'
      return '#059669'
    }
  }

  function renderStudioView(
    host,
    model,
    meta,
    rows,
    totalMonths,
    labels,
    rowMap,
    overrides,
    growthState,
    historyCount,
    onStateChange,
  ) {
    var studioHost = host
    if (!studioHost) return

    function computeValues() {
      var memo = {}
      var computed = {}
      rows.forEach(function (r) {
        var arr = []
        for (var m = 0; m < totalMonths; m++) {
          arr.push(evaluateFormulaTree(r, m, rowMap, overrides, memo, growthState, historyCount))
        }
        computed[r.id] = arr
      })
      return computed
    }

    var rowValues = computeValues()
    studioHost.innerHTML = ''

    var studioWrap = el('div', 'nn-studio-layout')

    var kpisWrap = el('div', 'nn-studio-kpis')

    var revRow = rows.filter(function (r) {
      return /revenue|ingreso/i.test(r.metricType || r.id || r.label)
    })[0]
    var costRow = rows.filter(function (r) {
      return /expense|cost|gasto/i.test(r.metricType || r.id || r.label)
    })[0]
    var netRow =
      rows.filter(function (r) {
        return /result|net|ebit|beneficio/i.test(r.metricType || r.id || r.label)
      })[0] || rows[0]

    var kpiList = []
    if (netRow && rowValues[netRow.id]) {
      var netSum = rowValues[netRow.id].reduce(function (a, b) {
        return a + b
      }, 0)
      kpiList.push({
        label: 'Net Result (Year 1)',
        val: formatGridNumber(netSum),
        unit: netRow.metricUnit || 'USD',
        isHighlight: true,
      })
    }
    if (revRow && rowValues[revRow.id]) {
      var revSum = rowValues[revRow.id].reduce(function (a, b) {
        return a + b
      }, 0)
      kpiList.push({
        label: 'Total Revenue',
        val: formatGridNumber(revSum),
        unit: revRow.metricUnit || 'USD',
      })
    }
    if (costRow && rowValues[costRow.id]) {
      var costSum = rowValues[costRow.id].reduce(function (a, b) {
        return a + b
      }, 0)
      kpiList.push({
        label: 'Total Expenses',
        val: formatGridNumber(costSum),
        unit: costRow.metricUnit || 'USD',
      })
    }

    kpiList.forEach(function (kpi) {
      var card = el('div', 'nn-studio-kpi-card' + (kpi.isHighlight ? ' is-highlight' : ''))
      card.appendChild(el('div', 'nn-studio-kpi-label', kpi.label))
      var valRow = el('div', 'nn-studio-kpi-val-row')
      valRow.appendChild(el('span', 'nn-studio-kpi-val', kpi.val))
      if (kpi.unit) valRow.appendChild(el('span', 'nn-studio-kpi-unit', kpi.unit))
      card.appendChild(valRow)
      kpisWrap.appendChild(card)
    })
    studioWrap.appendChild(kpisWrap)

    var mainGrid = el('div', 'nn-studio-grid')

    var leftCol = el('div', 'nn-studio-panel nn-studio-controls')
    var leftHdr = el('div', 'nn-studio-panel-hdr')
    leftHdr.appendChild(el('h4', 'nn-studio-panel-title', 'Scenario Parameters & Sliders'))
    leftCol.appendChild(leftHdr)

    var varRows = rows.filter(function (r) {
      return (
        r.variable || (!r.formula && (r.metricValue != null || r.val != null || r.base != null))
      )
    })

    if (!varRows.length) {
      varRows = rows.slice(0, 4)
    }

    var sliderCardsWrap = el('div', 'nn-studio-sliders-wrap')

    varRows.forEach(function (r) {
      var baseVal =
        r.metricValue !== undefined
          ? Number(r.metricValue)
          : r.val !== undefined
            ? Number(r.val)
            : r.base !== undefined
              ? Number(r.base)
              : 0
      var currVal =
        overrides[r.id] !== undefined
          ? typeof overrides[r.id] === 'number'
            ? overrides[r.id]
            : overrides[r.id][0]
          : baseVal
      if (currVal === undefined || isNaN(currVal)) currVal = baseVal

      var minVal =
        baseVal > 0 ? Math.floor(baseVal * 0.2) : baseVal < 0 ? Math.floor(baseVal * 2.5) : 0
      var maxVal =
        baseVal > 0 ? Math.ceil(baseVal * 2.5) : baseVal < 0 ? Math.ceil(baseVal * 0.2) : 100
      if (minVal === maxVal) {
        minVal = 0
        maxVal = 100
      }
      var step = baseVal > 1000 ? 100 : baseVal > 100 ? 10 : baseVal > 10 ? 1 : 0.1

      var card = el('div', 'nn-slider-card')
      var cardTop = el('div', 'nn-slider-card-top')
      cardTop.appendChild(el('span', 'nn-slider-label', r.label || r.id))
      var numInput = el('input', 'nn-slider-num-input')
      numInput.setAttribute('type', 'number')
      numInput.value = String(currVal)
      cardTop.appendChild(numInput)
      card.appendChild(cardTop)

      var sliderRow = el('div', 'nn-slider-row')
      var slider = el('input', 'nn-slider-range')
      slider.setAttribute('type', 'range')
      slider.setAttribute('min', String(minVal))
      slider.setAttribute('max', String(maxVal))
      slider.setAttribute('step', String(step))
      slider.value = String(currVal)

      function handleValChange(newVal) {
        var num = Number(newVal)
        if (isNaN(num)) return
        slider.value = String(num)
        numInput.value = String(num)
        overrides[r.id] = num
        onStateChange()
      }

      slider.addEventListener('input', function (e) {
        handleValChange(e.target.value)
      })

      numInput.addEventListener('change', function (e) {
        handleValChange(e.target.value)
      })

      sliderRow.appendChild(slider)
      card.appendChild(sliderRow)
      sliderCardsWrap.appendChild(card)
    })
    leftCol.appendChild(sliderCardsWrap)
    mainGrid.appendChild(leftCol)

    var rightCol = el('div', 'nn-studio-panel nn-studio-chart-panel')
    var rightHdr = el('div', 'nn-studio-panel-hdr')
    rightHdr.appendChild(el('h4', 'nn-studio-panel-title', 'Live Projections & Curves'))
    rightCol.appendChild(rightHdr)

    var chartWrap = el('div', 'nn-studio-svg-chart-wrap')
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('class', 'nn-studio-svg-chart')
    svg.setAttribute('viewBox', '0 0 700 240')
    svg.setAttribute('preserveAspectRatio', 'none')

    var plotRows = [netRow, revRow, costRow].filter(Boolean)
    var allVals = []
    plotRows.forEach(function (pr) {
      if (rowValues[pr.id]) allVals = allVals.concat(rowValues[pr.id])
    })
    if (!allVals.length) allVals = [0]
    var minPlot = Math.min(0, Math.min.apply(null, allVals))
    var maxPlot = Math.max(1, Math.max.apply(null, allVals))
    var plotRange = maxPlot - minPlot || 1

    var colors = ['#2563eb', '#10b981', '#ef4444', '#f59e0b', '#8b5cf6']

    var gridG = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    gridG.setAttribute('class', 'nn-svg-grid')
    for (var gl = 0; gl <= 4; gl++) {
      var gy = 20 + gl * 45
      var line = document.createElementNS('http://www.w3.org/2000/svg', 'line')
      line.setAttribute('x1', '0')
      line.setAttribute('x2', '700')
      line.setAttribute('y1', String(gy))
      line.setAttribute('y2', String(gy))
      line.setAttribute('stroke', '#f1f5f9')
      line.setAttribute('stroke-dasharray', '3 3')
      gridG.appendChild(line)
    }
    svg.appendChild(gridG)

    if (minPlot < 0 && maxPlot > 0) {
      var zeroY = 200 - ((0 - minPlot) / plotRange) * 180
      var zeroLine = document.createElementNS('http://www.w3.org/2000/svg', 'line')
      zeroLine.setAttribute('x1', '0')
      zeroLine.setAttribute('x2', '700')
      zeroLine.setAttribute('y1', String(zeroY))
      zeroLine.setAttribute('y2', String(zeroY))
      zeroLine.setAttribute('stroke', '#cbd5e1')
      zeroLine.setAttribute('stroke-width', '1.5')
      svg.appendChild(zeroLine)
    }

    var legendWrap = el('div', 'nn-studio-chart-legend')

    plotRows.forEach(function (pr, prIdx) {
      var vals = rowValues[pr.id]
      if (!vals || !vals.length) return
      var c = colors[prIdx % colors.length]

      var legItem = el('div', 'nn-studio-legend-item')
      var dot = el('span', 'nn-legend-dot')
      dot.style.backgroundColor = c
      legItem.appendChild(dot)
      legItem.appendChild(el('span', null, pr.label || pr.id))
      legendWrap.appendChild(legItem)

      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      var d = ''
      var stepX = 700 / (totalMonths - 1 || 1)
      vals.forEach(function (v, mi) {
        var x = mi * stepX
        var y = 200 - ((v - minPlot) / plotRange) * 180
        if (mi === 0) d += 'M ' + x + ' ' + y
        else d += ' L ' + x + ' ' + y
      })
      path.setAttribute('d', d)
      path.setAttribute('fill', 'none')
      path.setAttribute('stroke', c)
      path.setAttribute('stroke-width', pr.id === (netRow && netRow.id) ? '3' : '2')
      svg.appendChild(path)

      vals.forEach(function (v, mi) {
        var x = mi * stepX
        var y = 200 - ((v - minPlot) / plotRange) * 180
        var dotEl = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
        dotEl.setAttribute('cx', String(x))
        dotEl.setAttribute('cy', String(y))
        dotEl.setAttribute('r', '3.5')
        dotEl.setAttribute('fill', c)
        var tip = document.createElementNS('http://www.w3.org/2000/svg', 'title')
        tip.textContent =
          (labels[mi] || 'M' + (mi + 1)) +
          ' ' +
          (pr.label || pr.id) +
          ': ' +
          formatGridNumber(v) +
          (pr.metricUnit ? ' ' + pr.metricUnit : '')
        dotEl.appendChild(tip)
        svg.appendChild(dotEl)
      })
    })

    chartWrap.appendChild(svg)
    rightCol.appendChild(chartWrap)
    rightCol.appendChild(legendWrap)
    mainGrid.appendChild(rightCol)

    studioWrap.appendChild(mainGrid)
    studioHost.appendChild(studioWrap)
  }

  function renderTimelineGrid(container, model, meta, hooks) {
    if (!container) return
    var host = el('div', 'nn-timeline-grid-host')
    container.appendChild(host)
    var studioHost = el('div', 'nn-studio-host')
    container.appendChild(studioHost)
    var rows = Array.isArray(model && model.rows) ? model.rows : []
    if (!rows.length) {
      host.innerHTML = ''
      return
    }

    var monthsCount = Number(meta && meta.months) || 12
    var historyCount = Number(meta && meta.historyMonths) || 0
    var totalMonths = monthsCount + historyCount
    var labels = monthAxis(meta, totalMonths)

    var rowMap = {}
    rows.forEach(function (r) {
      if (r) {
        if (r.id) rowMap[normalizeKey(r.id)] = r
        if (r.label) rowMap[normalizeKey(r.label)] = r
        if (r.name) rowMap[normalizeKey(r.name)] = r
      }
    })

    var growthState = {}
    rows.forEach(function (r) {
      var g = r.growth || { mode: 'fixed', factor: 0 }
      growthState[r.id] = { mode: g.mode || 'fixed', factor: g.factor != null ? g.factor : 0 }
    })
    var overrides = {}
    var pinnedRowIds = {}
    var expandedChartRowIds = {}
    var focusedDependencyRowId = null

    function extractDirectDependencyIds(r) {
      var depIds = []
      if (Array.isArray(r.dependencies)) {
        r.dependencies.forEach(function (d) {
          var norm = normalizeKey(d)
          if (rowMap[norm] && depIds.indexOf(rowMap[norm].id) === -1) {
            depIds.push(rowMap[norm].id)
          }
        })
      }
      if (r.formula) {
        var cleaned = String(r.formula).replace(/\s+[xX]\s+/g, ' * ')
        var tokens = cleaned
          .split(/(\s*[+\-*/]\s*)/)
          .map(function (s) {
            return s.trim()
          })
          .filter(Boolean)
        tokens.forEach(function (tok) {
          if (
            !tok ||
            !isNaN(Number(tok)) ||
            tok === '+' ||
            tok === '-' ||
            tok === '*' ||
            tok === '/'
          )
            return
          var norm = normalizeKey(tok)
          var targetRow = rowMap[norm]
          if (targetRow && depIds.indexOf(targetRow.id) === -1) {
            depIds.push(targetRow.id)
          }
        })
      }
      return depIds
    }

    function getTransitiveDependencySet(startRowId) {
      var result = {}
      result[startRowId] = true
      var queue = [startRowId]
      var visited = {}
      var byId = {}
      rows.forEach(function (r) {
        if (r && r.id) byId[r.id] = r
      })

      while (queue.length > 0) {
        var currId = queue.shift()
        if (visited[currId]) continue
        visited[currId] = true
        var currRow = byId[currId]
        if (!currRow) continue
        var directDeps = extractDirectDependencyIds(currRow)
        directDeps.forEach(function (depId) {
          result[depId] = true
          if (!visited[depId]) {
            queue.push(depId)
          }
        })
      }
      return result
    }

    function recalculate() {
      var memo = {}
      var computedValues = {}
      rows.forEach(function (r) {
        var arr = []
        for (var m = 0; m < totalMonths; m++) {
          arr.push(evaluateFormulaTree(r, m, rowMap, overrides, memo, growthState, historyCount))
        }
        computedValues[r.id] = arr
      })
      return computedValues
    }

    function renderView() {
      var rowValues = recalculate()
      var activeDepSet = focusedDependencyRowId
        ? getTransitiveDependencySet(focusedDependencyRowId)
        : null
      host.innerHTML = ''

      var gridHeader = el('div', 'nn-timeline-header')
      var gridTitle = el('h3', 'nn-timeline-title', 'Timeline & P&L Projection')
      var gridActions = el('div', 'nn-timeline-actions')
      var resetBtn = el('button', 'nn-btn-reset', 'Reset Overrides')
      if (resetBtn) {
        resetBtn.setAttribute('type', 'button')
        resetBtn.addEventListener('click', function () {
          Object.keys(overrides).forEach(function (k) {
            delete overrides[k]
          })
          rows.forEach(function (r) {
            var g = r.growth || { mode: 'fixed', factor: 0 }
            growthState[r.id] = { mode: g.mode || 'fixed', factor: g.factor != null ? g.factor : 0 }
          })
          renderView()
        })
        gridActions.appendChild(resetBtn)
      }
      var exportCsvBtn = el('button', 'nn-btn-csv', 'Download CSV')
      if (exportCsvBtn) {
        exportCsvBtn.setAttribute('type', 'button')
        exportCsvBtn.addEventListener('click', function () {
          exportTimelineCsv(meta, rows, totalMonths, labels, rowValues)
        })
        gridActions.appendChild(exportCsvBtn)
      }
      if (gridHeader && gridTitle) gridHeader.appendChild(gridTitle)
      if (gridHeader && gridActions) gridHeader.appendChild(gridActions)
      if (gridHeader) host.appendChild(gridHeader)

      if (focusedDependencyRowId) {
        var focusedRow = rows.filter(function (r) {
          return r.id === focusedDependencyRowId
        })[0]
        if (focusedRow) {
          var filterBanner = el('div', 'nn-timeline-filter-banner')
          var bannerText = el('span', 'nn-filter-banner-text')
          bannerText.innerHTML =
            UI.icon('target', 14) +
            ' <span>Showing dependency tree for: <strong>' +
            escapeHtml(focusedRow.label || focusedRow.id) +
            '</strong> (' +
            Object.keys(activeDepSet).length +
            ' items)</span>'
          var clearBtn = el('button', 'nn-filter-banner-clear')
          clearBtn.setAttribute('type', 'button')
          clearBtn.innerHTML = UI.icon('close', 12) + ' <span>Clear Filter</span>'
          clearBtn.addEventListener('click', function () {
            focusedDependencyRowId = null
            renderView()
          })
          filterBanner.appendChild(bannerText)
          filterBanner.appendChild(clearBtn)
          host.appendChild(filterBanner)
        }
      }

      var tableWrap = el('div', 'nn-timeline-table-wrap')
      var table = el('table', 'nn-timeline-table')
      var thead = el('thead')
      var trHead = el('tr')

      trHead.appendChild(el('th', 'th-sticky th-metric', 'Metric'))
      trHead.appendChild(el('th', 'th-rule', 'Growth Rule'))
      trHead.appendChild(el('th', 'th-unit', 'Unit'))
      for (var m = 0; m < totalMonths; m++) {
        var isHist = m < historyCount
        var thM = el(
          'th',
          'th-month' + (isHist ? ' hist-col' : ''),
          labels[m] != null ? labels[m] : 'M' + (m + 1),
        )
        if (isHist) thM.setAttribute('title', 'Historical / Measured month')
        trHead.appendChild(thM)
      }
      trHead.appendChild(el('th', 'th-total', 'Total'))
      if (thead && trHead) thead.appendChild(trHead)
      if (table && thead) table.appendChild(thead)

      var tbody = el('tbody')

      function renderRowItem(r, isPinned) {
        var tr = el(
          'tr',
          'nn-timeline-row' +
            (r.variable ? ' is-var' : '') +
            (isPinned ? ' is-pinned' : '') +
            (focusedDependencyRowId === r.id ? ' is-focus-root' : ''),
        )
        var tdMetric = el('td', 'td-sticky td-metric')

        var actionsSpan = el('span', 'nn-row-actions')
        var isPinnedThis = !!pinnedRowIds[r.id]
        var pinBtn = el('button', 'nn-row-btn nn-pin-btn' + (isPinnedThis ? ' pinned' : ''))
        pinBtn.setAttribute('type', 'button')
        pinBtn.setAttribute('title', isPinnedThis ? 'Unpin row' : 'Pin row to top')
        pinBtn.innerHTML = UI.icon('pin', 12)
        pinBtn.addEventListener('click', function (e) {
          e.stopPropagation()
          pinnedRowIds[r.id] = !pinnedRowIds[r.id]
          renderView()
        })
        actionsSpan.appendChild(pinBtn)

        var isChartThis = !!expandedChartRowIds[r.id]
        var chartBtn = el('button', 'nn-row-btn nn-chart-btn' + (isChartThis ? ' active' : ''))
        chartBtn.setAttribute('type', 'button')
        chartBtn.setAttribute(
          'title',
          isChartThis ? 'Hide inline monthly chart' : 'Show inline monthly chart',
        )
        chartBtn.innerHTML = UI.icon('chart', 12)
        chartBtn.addEventListener('click', function (e) {
          e.stopPropagation()
          expandedChartRowIds[r.id] = !expandedChartRowIds[r.id]
          renderView()
        })
        actionsSpan.appendChild(chartBtn)

        var directDeps = extractDirectDependencyIds(r)
        if (directDeps.length > 0 || r.formula || focusedDependencyRowId === r.id) {
          var isFocusThis = focusedDependencyRowId === r.id
          var filterBtn = el('button', 'nn-row-btn nn-filter-btn' + (isFocusThis ? ' active' : ''))
          filterBtn.setAttribute('type', 'button')
          filterBtn.setAttribute(
            'title',
            isFocusThis
              ? 'Clear dependency tree filter'
              : 'Filter grid to show only dependencies of ' + (r.label || r.id),
          )
          filterBtn.innerHTML = UI.icon('target', 12)
          filterBtn.addEventListener('click', function (e) {
            e.stopPropagation()
            focusedDependencyRowId = focusedDependencyRowId === r.id ? null : r.id
            renderView()
          })
          actionsSpan.appendChild(filterBtn)
        }
        tdMetric.appendChild(actionsSpan)

        var markerSvg = r.variable
          ? UI.icon('star', 11)
          : r.source === 'derived'
            ? UI.icon('derived', 11)
            : UI.icon('calc', 11)
        var markerSpan = el(
          'span',
          'nn-row-marker marker-' + (r.variable ? 'var' : r.source === 'derived' ? 'der' : 'calc'),
        )
        markerSpan.innerHTML = markerSvg
        var nameSpan =
          UI && typeof UI.Ku === 'function'
            ? UI.Ku(
                'element',
                {
                  model: r.modelId || '',
                  id: r.id || r.label,
                  label: r.label || r.id,
                },
                { doc: container.ownerDocument || document },
              )
            : el('span', 'nn-row-name', r.label || r.id)
        if (r.formula) nameSpan.setAttribute('title', 'Formula: ' + r.formula)
        tdMetric.appendChild(markerSpan)
        tdMetric.appendChild(nameSpan)
        tr.appendChild(tdMetric)

        var tdRule = el('td', 'td-rule')
        var g = growthState[r.id] || { mode: 'fixed', factor: 0 }
        var selGrow = el('select', 'nn-grow-sel')
        var optFixed = el('option', null, 'Fixed')
        optFixed.value = 'fixed'
        if (g.mode === 'fixed') optFixed.selected = true
        var optComp = el('option', null, '% comp.')
        optComp.value = 'compound'
        if (g.mode === 'compound') optComp.selected = true
        var optAdd = el('option', null, '+delta')
        optAdd.value = 'additive'
        if (g.mode === 'additive') optAdd.selected = true
        selGrow.appendChild(optFixed)
        selGrow.appendChild(optComp)
        selGrow.appendChild(optAdd)
        selGrow.addEventListener('change', function (e) {
          growthState[r.id].mode = e.target.value
          if (inpFactor) inpFactor.disabled = e.target.value === 'fixed'
          onStateChange()
        })
        tdRule.appendChild(selGrow)

        var inpFactor = el('input', 'nn-grow-factor')
        inpFactor.type = 'number'
        inpFactor.step = 'any'
        inpFactor.value = g.factor != null ? String(g.factor) : '0'
        if (g.mode === 'fixed') inpFactor.disabled = true
        inpFactor.addEventListener('change', function (e) {
          growthState[r.id].factor = parseFloat(e.target.value) || 0
          onStateChange()
        })
        tdRule.appendChild(inpFactor)
        tr.appendChild(tdRule)

        tr.appendChild(el('td', 'td-unit', r.metricUnit || ''))

        var vals = rowValues[r.id] || []
        var sum = 0
        for (var mi = 0; mi < totalMonths; mi++) {
          var val = vals[mi] != null ? vals[mi] : 0
          sum += val
          var isHistCell = mi < historyCount
          var tdVal = el('td', 'td-num' + (isHistCell ? ' hist-cell' : ''))

          if (r.variable && !isHistCell) {
            var isOverridden =
              overrides[r.id] &&
              (typeof overrides[r.id] === 'number' || overrides[r.id][mi] !== undefined)
            var inpVar = el('input', 'nn-var-input' + (isOverridden ? ' overridden' : ''))
            inpVar.type = 'number'
            inpVar.step = 'any'
            inpVar.value = isOverridden
              ? typeof overrides[r.id] === 'number'
                ? String(overrides[r.id])
                : String(overrides[r.id][mi])
              : String(Math.round(val * 100) / 100)
            inpVar.dataset.row = r.id
            inpVar.dataset.m = String(mi)
            inpVar.addEventListener('change', function (e) {
              var rowId = e.target.dataset.row
              var monthIdx = Number(e.target.dataset.m)
              if (!overrides[rowId] || typeof overrides[rowId] === 'number') overrides[rowId] = {}
              overrides[rowId][monthIdx] = parseFloat(e.target.value) || 0
              onStateChange()
            })
            tdVal.appendChild(inpVar)
          } else {
            tdVal.textContent = formatGridNumber(val)
          }
          tr.appendChild(tdVal)
        }

        var isResultOrRev = r.metricType === 'result' || r.metricType === 'revenue'
        var totalFormatted =
          r.growth && r.growth.mode === 'fixed' && !isResultOrRev && r.variable
            ? formatGridNumber(vals[0]) + ' (avg)'
            : formatGridNumber(sum)
        tr.appendChild(el('td', 'td-num td-total', totalFormatted))

        tbody.appendChild(tr)

        if (expandedChartRowIds[r.id]) {
          var trChart = el('tr', 'nn-timeline-chart-row')
          var tdChartSticky = el('td', 'td-sticky')
          var chartLabel = el('span', 'nn-chart-row-label')
          chartLabel.innerHTML =
            UI.icon('chart', 12) + ' <span>Monthly: ' + escapeHtml(r.label || r.id) + '</span>'
          tdChartSticky.appendChild(chartLabel)
          trChart.appendChild(tdChartSticky)

          var finiteVals = vals.filter(function (v) {
            return Number.isFinite(v)
          })
          var maxAbs =
            Math.max.apply(
              null,
              finiteVals.map(function (v) {
                return Math.abs(v)
              }),
            ) || 1
          var minReal = finiteVals.length ? Math.min.apply(null, finiteVals) : NaN
          var maxReal = finiteVals.length ? Math.max.apply(null, finiteVals) : NaN

          var tdChartRule = el('td', 'td-rule')
          tdChartRule.appendChild(
            el(
              'span',
              'nn-chart-range',
              'Range: ' + formatGridNumber(minReal) + ' .. ' + formatGridNumber(maxReal),
            ),
          )
          trChart.appendChild(tdChartRule)

          trChart.appendChild(el('td', 'td-unit', r.metricUnit || ''))

          for (var ci = 0; ci < totalMonths; ci++) {
            var cVal = vals[ci] != null ? vals[ci] : 0
            var isHistCol = ci < historyCount
            var tdCell = el('td', 'td-chart-cell' + (isHistCol ? ' hist-cell' : ''))
            var barWrap = el('div', 'nn-mini-bar-wrap')
            barWrap.setAttribute(
              'title',
              (labels[ci] || 'M' + (ci + 1)) +
                ': ' +
                formatGridNumber(cVal) +
                (r.metricUnit ? ' ' + r.metricUnit : ''),
            )

            var cResolved = Number.isFinite(cVal)
            var heightPct = cResolved ? Math.max(4, Math.round((Math.abs(cVal) / maxAbs) * 100)) : 4
            var bar = el('div', 'nn-mini-bar' + (cResolved && cVal < 0 ? ' negative' : ''))
            bar.style.height = heightPct + '%'
            bar.style.backgroundColor = cResolved
              ? getSemanticBarColor(cVal, minReal, maxReal, r)
              : '#cbd5e1'

            var valLabel = el('span', 'nn-mini-bar-val', formatGridNumber(cVal))
            barWrap.appendChild(bar)
            barWrap.appendChild(valLabel)
            tdCell.appendChild(barWrap)
            trChart.appendChild(tdCell)
          }

          var tdChartTotal = el('td', 'td-total td-chart-total')
          var firstVal = vals[0] || 0
          var lastVal = vals[totalMonths - 1] || 0
          var deltaPct =
            firstVal !== 0 ? Math.round(((lastVal - firstVal) / Math.abs(firstVal)) * 100) : 0
          var trendLabel = Number.isFinite(deltaPct)
            ? (deltaPct >= 0 ? '+' : '') + deltaPct + '% trend'
            : '- trend'
          tdChartTotal.appendChild(el('div', 'nn-mini-total', trendLabel))
          trChart.appendChild(tdChartTotal)

          tbody.appendChild(trChart)
        }
      }

      var pinnedRows = rows.filter(function (r) {
        if (!pinnedRowIds[r.id]) return false
        if (activeDepSet && !activeDepSet[r.id]) return false
        return true
      })
      if (pinnedRows.length > 0) {
        var trPinnedHdr = el('tr', 'nn-timeline-grp nn-pinned-grp')
        var tdPinnedHdr = el('td')
        tdPinnedHdr.setAttribute('colspan', String(totalMonths + 4))
        var pinnedBadge = el('span', 'nn-grp-badge')
        pinnedBadge.innerHTML =
          UI.icon('pin', 12) + ' <span>PINNED METRICS (' + pinnedRows.length + ')</span>'
        tdPinnedHdr.appendChild(pinnedBadge)
        trPinnedHdr.appendChild(tdPinnedHdr)
        tbody.appendChild(trPinnedHdr)

        pinnedRows.forEach(function (r) {
          renderRowItem(r, true)
        })
      }

      var groups = []
      rows.forEach(function (r) {
        var grp = r.grp || 'GENERAL'
        if (groups.indexOf(grp) === -1) groups.push(grp)
      })

      groups.forEach(function (grp) {
        var grpRows = rows.filter(function (r) {
          if ((r.grp || 'GENERAL') !== grp) return false
          if (activeDepSet && !activeDepSet[r.id]) return false
          return true
        })
        if (!grpRows.length) return

        var trGrp = el('tr', 'nn-timeline-grp')
        var tdGrp = el('td')
        tdGrp.setAttribute('colspan', String(totalMonths + 4))
        tdGrp.appendChild(el('span', 'nn-grp-badge', grp + (activeDepSet ? ' (filtered)' : '')))
        trGrp.appendChild(tdGrp)
        tbody.appendChild(trGrp)

        grpRows.forEach(function (r) {
          renderRowItem(r, false)
        })
      })

      if (table && tbody) table.appendChild(tbody)
      if (tableWrap && table) tableWrap.appendChild(table)
      if (host && tableWrap) host.appendChild(tableWrap)
    }

    function onStateChange() {
      renderView()
      renderStudioView(
        studioHost,
        model,
        meta,
        rows,
        totalMonths,
        labels,
        rowMap,
        overrides,
        growthState,
        historyCount,
        onStateChange,
      )
    }

    renderView()
    renderStudioView(
      studioHost,
      model,
      meta,
      rows,
      totalMonths,
      labels,
      rowMap,
      overrides,
      growthState,
      historyCount,
      onStateChange,
    )
  }

  return {
    compileChartSeries: compileChartSeries,
    monthAxis: monthAxis,
    renderChart: renderChart,
    renderGraph: renderGraph,
    renderCharts: renderCharts,
    renderTimelineGrid: renderTimelineGrid,
    formatGridNumber: formatGridNumber,
    normalizeKey: normalizeKey,
    evaluateFormulaTree: evaluateFormulaTree,
    baseValueOf: baseValueOf,
    growValue: growValue,
  }
})
