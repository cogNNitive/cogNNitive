  // ---- Map tab: how the domaiNN is built and what one element is linked to -------
  // A treemap nests models, concepts and elements by size; below it, one element and
  // its links one hop away (never the whole element graph: a force layout with a
  // couple of thousand nodes blocks the page for many seconds).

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

  function renderMapTree(host, domainTitle, models, elements, schema, onPick) {
    var tree = models.map(function (m) {
      var own = elements.filter(function (e) {
        return e.modelId === m.id
      })
      var byConcept = {}
      own.forEach(function (e) {
        ;(byConcept[e.concept] = byConcept[e.concept] || []).push(e)
      })
      return {
        id: m.id,
        title: m.title || m.id,
        name: (m.title || m.id) + (m.blueprint ? ' · ' + m.blueprint : ''),
        children: Object.keys(byConcept).map(function (c) {
          return {
            name: c,
            color: conceptMetaOf(schema && schema.concepts, c).hexColor,
            children: byConcept[c].map(function (e) {
              return { name: e.name || e.id, elementId: e.id }
            }),
          }
        }),
      }
    })

    host.innerHTML = ''
    var nav = el('div', 'nn-map-tree-nav')
    var chartBox = el('div', 'nn-map-tree-box')
    chartBox.style.minHeight = '360px'
    host.appendChild(nav)
    host.appendChild(chartBox)

    var currentModelIdx = null
    var currentConcept = null

    function updateNav() {
      nav.innerHTML = ''
      var rootCrumb = el(
        'button',
        'nn-map-crumb' + (currentModelIdx === null ? ' current' : ''),
        '🏠 ' + (domainTitle || 'All models'),
      )
      rootCrumb.addEventListener('click', function () {
        if (currentModelIdx === null) return
        currentModelIdx = null
        currentConcept = null
        renderLevel()
      })
      nav.appendChild(rootCrumb)

      if (currentModelIdx !== null) {
        var sep1 = el('span', 'nn-map-sep', '/')
        nav.appendChild(sep1)
        var mNode = tree[currentModelIdx]
        var modelCrumb = el(
          'button',
          'nn-map-crumb' + (currentConcept === null ? ' current' : ''),
          mNode.title || mNode.name,
        )
        modelCrumb.addEventListener('click', function () {
          if (currentConcept === null) return
          currentConcept = null
          renderLevel()
        })
        nav.appendChild(modelCrumb)
      }

      if (currentConcept !== null) {
        var sep2 = el('span', 'nn-map-sep', '/')
        nav.appendChild(sep2)
        var conceptCrumb = el('span', 'nn-map-crumb current', currentConcept)
        nav.appendChild(conceptCrumb)
      }

      var hint = el(
        'span',
        'nn-map-dive-hint',
        currentModelIdx === null
          ? 'Click a model box to dive in'
          : currentConcept === null
            ? 'Click a concept box to dive in'
            : 'Viewing elements',
      )
      nav.appendChild(hint)
    }

    // One record per element, the way the treemap plugin groups them: l0 is the model's
    // name, l1 the concept. A cell's colour is its concept's.
    var conceptColor = {}
    var records = []
    tree.forEach(function (m) {
      ;(m.children || []).forEach(function (c) {
        conceptColor[c.name] = c.color
        ;(c.children || []).forEach(function (e) {
          records.push({ l0: m.name, l1: c.name, name: e.name, value: 1, elementId: e.elementId })
        })
      })
    })

    var chart = null

    function renderLevel() {
      updateNav()
      // The deepest level is no longer a map: it is a handful of elements. Draw them as real
      // buttons, so each one carries its badge and is reachable by keyboard, instead of areas
      // whose only affordance is a pixel region.
      if (currentModelIdx !== null && currentConcept !== null) {
        var leafModel = tree[currentModelIdx]
        var conceptNode = (leafModel.children || []).filter(function (child) {
          return child.name === currentConcept
        })[0]
        var leaves = (conceptNode && conceptNode.children) || []
        if (leaves.length) {
          // Painting here would remove the canvas while its own click is still being
          // dispatched, and the treemap plugin then reads a detached element and throws.
          // One frame later the event is over and the swap is safe.
          var paintLeaves = function () {
            if (chart) chart.destroy()
            chart = null
            chartBox.innerHTML = ''
            var leafGrid = el('div', 'nn-map-leaves')
            leaves.forEach(function (leaf) {
              var leafBtn = el('button', 'nn-map-leaf')
              leafBtn.setAttribute('type', 'button')
              leafBtn.setAttribute('data-element', leaf.elementId || '')
              leafBtn.appendChild(el('span', 'nn-badge', currentConcept))
              leafBtn.appendChild(el('span', 'nn-map-leaf-name', leaf.name || leaf.elementId || ''))
              leafBtn.addEventListener('click', function () {
                if (leaf.elementId) onPick(leaf.elementId)
              })
              leafGrid.appendChild(leafBtn)
            })
            chartBox.appendChild(leafGrid)
          }
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(paintLeaves)
          } else {
            setTimeout(paintLeaves, 0)
          }
          return
        }
      }

      var rows =
        currentModelIdx === null
          ? records
          : records.filter(function (r) {
              return r.l0 === tree[currentModelIdx].name
            })
      chart = Studio.renderChart(
        chartBox,
        {
          type: 'treemap',
          data: {
            datasets: [
              {
                label: domainTitle,
                tree: rows,
                key: 'value',
                groups: ['l0', 'l1'],
                borderColor: '#ffffff',
                borderWidth: 2,
                spacing: 1,
                backgroundColor: function (ctx) {
                  if (ctx.type !== 'data') return 'transparent'
                  var d = ctx.raw && ctx.raw._data
                  return (d && d.l1 && conceptColor[d.l1]) || '#2563eb'
                },
                captions: { display: true, color: '#ffffff', font: { size: 12, weight: 'bold' } },
                labels: {
                  display: true,
                  color: '#ffffff',
                  font: { size: 11, weight: 'bold' },
                  formatter: function (ctx) {
                    return (ctx.raw && ctx.raw.g) || ''
                  },
                },
              },
            ],
          },
          options: { plugins: { legend: { display: false } } },
        },
        {
          onPick: function (d) {
            if (!d) return
            if (currentModelIdx === null) {
              // The model's own name, exactly: one title can be the start of another.
              var idx = tree.findIndex(function (item) {
                return item.name === d.l0
              })
              if (idx >= 0) {
                currentModelIdx = idx
                currentConcept = null
                renderLevel()
              }
              return
            }
            if (currentConcept === null && d.l1) {
              currentConcept = d.l1
              renderLevel()
            }
          },
        },
      )
    }

    renderLevel()
  }

  function renderMapView(doc, model, schema, meta) {
    if (
      !summaryModels(meta).length ||
      !(Array.isArray(model && model.elements) && model.elements.length)
    )
      return
    var host = doc.getElementById('nn-tab-map')
    if (!host) return
    host.innerHTML = ''
    // The map shows the architecture a person builds: content and the collections that nest
    // under it. A record the system keeps (procedure catalogs, the changes ledger, finished
    // runs) would drown the treemap in scaffolding, so it is left for the Navigator records
    // group, which is where a person goes to read it.
    var mapSplit = classifyModels(summaryModels(meta))
    var models = mapSplit.content.concat(mapSplit.collections)
    var mapModelIds = {}
    models.forEach(function (m) {
      mapModelIds[String(m.id)] = true
    })
    var elements = (model && Array.isArray(model.elements) ? model.elements : []).filter(
      function (e) {
        return e && e.id && e.modelId !== 'changes' && mapModelIds[String(e.modelId)] === true
      },
    )
    var titleOf = {}
    models.forEach(function (m) {
      titleOf[m.id] = m.title || m.id
    })
    var links = elementLinks(elements)
    function linkCount(id) {
      return (links.out[id] || []).length + (links.inc[id] || []).length
    }

    var root = el('div', 'nn-map')
    root.appendChild(el('h3', 'nn-map-title', 'How the domaiNN is built'))
    root.appendChild(
      el(
        'p',
        'nn-map-hint',
        'Each box is a model; inside it, its concepts; inside those, their elements. Bigger means more elements. Click a box to go in, the bar at the bottom to come back out, and an element to see its links below.',
      ),
    )
    var treeHost = el('div', 'nn-map-tree')
    root.appendChild(treeHost)

    root.appendChild(el('h3', 'nn-map-title', 'Around one element'))
    var picker = el('label', 'nn-map-picker', 'Element ')
    var select = el('select', 'nn-map-pick')
    models.forEach(function (m) {
      var group = el('optgroup')
      group.setAttribute('label', titleOf[m.id])
      elements
        .filter(function (e) {
          return e.modelId === m.id
        })
        .forEach(function (e) {
          var opt = el('option', null, (e.name || e.id) + ' (' + e.concept + ')')
          opt.value = e.id
          group.appendChild(opt)
        })
      select.appendChild(group)
    })
    picker.appendChild(select)
    root.appendChild(picker)
    var wordsHost = el('p', 'nn-map-words')
    root.appendChild(wordsHost)
    var egoHost = el('div', 'nn-map-ego')
    root.appendChild(egoHost)
    var open = el('button', 'nn-summary-model-open', 'Open in Knowledge')
    open.setAttribute('type', 'button')
    root.appendChild(open)
    host.appendChild(root)

    function nameOf(id) {
      var e = links.byId[id]
      return e ? e.name || e.id : id
    }

    function linkList(items) {
      var span = el('span')
      items.forEach(function (item, i) {
        if (i) span.appendChild(doc.createTextNode(', '))
        var a = el('a', 'nn-concept-link', nameOf(item.id))
        a.setAttribute('href', '#map')
        a.setAttribute('data-element', item.id)
        a.addEventListener('click', function (event) {
          if (event && event.preventDefault) event.preventDefault()
          show(item.id)
        })
        span.appendChild(a)
        if (item.field) span.appendChild(doc.createTextNode(' (' + item.field + ')'))
      })
      return span
    }

    function show(id) {
      var center = links.byId[id]
      if (!center) return
      select.value = id
      var outs = links.out[id] || []
      var ins = links.inc[id] || []
      wordsHost.innerHTML = ''
      wordsHost.appendChild(
        doc.createTextNode(
          nameOf(id) +
            ' (' +
            center.concept +
            ', ' +
            (titleOf[center.modelId] || center.modelId) +
            ') ',
        ),
      )
      if (outs.length) {
        wordsHost.appendChild(doc.createTextNode('points to: '))
        wordsHost.appendChild(linkList(outs))
        wordsHost.appendChild(doc.createTextNode('. '))
      } else {
        wordsHost.appendChild(doc.createTextNode('points to nothing. '))
      }
      if (ins.length) {
        wordsHost.appendChild(doc.createTextNode('Pointed to by: '))
        wordsHost.appendChild(linkList(ins))
        wordsHost.appendChild(doc.createTextNode('.'))
      } else {
        wordsHost.appendChild(doc.createTextNode('Nothing points to it.'))
      }

      var ids = [id]
      outs.concat(ins).forEach(function (n) {
        if (ids.indexOf(n.id) < 0) ids.push(n.id)
      })
      Studio.renderGraph(
        egoHost,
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
              label: nameOf(nid),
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
            if (node.id !== id) show(node.id)
          },
        },
      )
    }

    open.addEventListener('click', function () {
      if (select.value) focusElementCard(doc, select.value)
    })
    select.addEventListener('change', function () {
      show(select.value)
    })

    renderMapTree(
      treeHost,
      (meta && meta.domain && meta.domain.title) || 'domaiNN',
      models,
      elements,
      schema,
      show,
    )

    var start = elements.reduce(function (best, e) {
      return !best || linkCount(e.id) > linkCount(best.id) ? e : best
    }, null)
    if (start) show(start.id)
  }

