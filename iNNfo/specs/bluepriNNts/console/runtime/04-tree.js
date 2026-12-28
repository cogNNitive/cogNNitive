  // ---- Generic tree / sequence helpers (DOM-free, concept-agnostic) ----
  // Any model whose elements carry `parent` / `next` reference fields can build
  // a Work-style tree: roots = elements without a parent; children = elements
  // whose parent points to the root; order = `next` chain within the same parent.

  function cleanRefValue(raw) {
    var s = String(raw == null ? '' : raw).trim()
    if (s.slice(0, 2) === '[[' && s.slice(-2) === ']]') s = s.slice(2, -2).trim()
    // A typed reference is written as an address (`@<slug>`): the `@` names the
    // document itself and is not part of the slug. The wikilink strip above is
    // only tolerance for a payload already on disk (the validator rejects it).
    if (s.slice(0, 1) === '@') s = s.slice(1).trim()
    var pipe = s.indexOf('|')
    if (pipe !== -1) s = s.slice(0, pipe).trim()
    var colon = s.lastIndexOf(':')
    if (colon !== -1) s = s.slice(colon + 1).trim()
    return s
  }

  function resolveParentId(node, nodes) {
    if (!node || !nodes) return null
    var field = node.fields && node.fields.parent
    if (field && field !== '-' && field !== '') {
      var cleaned = cleanRefValue(field)
      if (nodes[field]) return field
      if (cleaned && nodes[cleaned]) return cleaned
      for (var id in nodes) {
        if (nodes[id] && nodes[id].el) {
          var nm = nodes[id].el.name
          if (nm === field || (cleaned && nm === cleaned)) return id
        }
      }
    }
    var rels = node.relations || []
    for (var i = 0; i < rels.length; i++) {
      if (rels[i].field === 'parent' && rels[i].target && nodes[rels[i].target]) {
        return rels[i].target
      }
    }
    return null
  }

  // Resolve the immediate parent for a declared hierarchy axis. A view can
  // provide one resolver or an ordered chain (for example container, then
  // parentSlug); each resolver is data, so the table renderer stays generic.
  function resolveAxisParent(element, elements, axis, context) {
    if (!element || !Array.isArray(elements)) return null
    var rawSteps =
      axis && typeof axis === 'object' && !Array.isArray(axis) && (axis.resolver || axis.resolvers)
        ? axis.resolver || axis.resolvers
        : axis
    var steps = Array.isArray(rawSteps) ? rawSteps : [rawSteps]
    var fields = element.fields && isObject(element.fields) ? element.fields : {}
    var ctx = context && typeof context === 'object' ? context : {}
    var models = Array.isArray(ctx.models) ? ctx.models : []
    var fallbackTarget = null

    function findTarget(raw, sameModel) {
      var ref = cleanRefValue(raw)
      if (!ref) return null
      var wanted = ref.toLowerCase()
      var modelId = elementModelIdOf(element).toLowerCase()
      var exact = elements.find(function (candidate) {
        if (!candidate || candidate === element) return false
        var id = String(candidate.id || '').toLowerCase()
        var slug = String(elementSlugOf(candidate) || '').toLowerCase()
        if (sameModel && modelId && elementModelIdOf(candidate).toLowerCase() !== modelId) return false
        return id === wanted || slug === wanted
      })
      if (exact) return exact
      if (wanted.indexOf('@') !== -1) {
        return (
          elements.find(function (candidate) {
            return (
              candidate &&
              candidate !== element &&
              elementAddressOf(candidate).toLowerCase() === wanted
            )
          }) || null
        )
      }
      return null
    }

    function modelInstanceElement(model) {
      if (!model || !model.storage || model.storage.kind !== 'instance') return null
      var mId = String(model.id || '')
      var storage = model.storage
      var expectedSlug = String(storage.slug || mId.slice(mId.lastIndexOf('/') + 1)).toLowerCase()
      var expectedConcept = storage.concept ? String(storage.concept).toLowerCase() : ''
      return (
        elements.find(function (candidate) {
          if (!candidate) return false
          if (elementModelIdOf(candidate) !== mId) return false
          if (expectedConcept && String(candidate.concept || '').toLowerCase() !== expectedConcept)
            return false
          return !expectedSlug || String(elementSlugOf(candidate) || '').toLowerCase() === expectedSlug
        }) || null
      )
    }

    for (var i = 0; i < steps.length; i++) {
      var step = steps[i]
      if (!step) continue
      if (typeof step === 'object' && Array.isArray(step.resolver || step.resolvers)) {
        var nested = resolveAxisParent(element, elements, step.resolver || step.resolvers, ctx)
        if (nested) return nested
        continue
      }
      var resolver = typeof step === 'string' ? step : step.resolver || step.kind || step.field
      var sameModel = typeof step === 'object' ? !!step.sameModel : false
      var target = null
      if (resolver === 'parentSlug') {
        target = findTarget(element.parentSlug || fields.parentSlug, true)
      } else if (resolver === 'container') {
        var containerRef = element.container || fields.container
        target = findTarget(containerRef, false)
        // Distributed instances encode their containing model in the model
        // address; non-instance children inside an instance model fall back to
        // that instance element only after any finer resolver (e.g. parentSlug).
        if (!target) {
          var modelId = elementModelIdOf(element)
          var model = models.find(function (candidate) {
            return String(candidate.id || '') === modelId
          })
          var storage = model && model.storage
          var ownInstance = modelInstanceElement(model)
          var isOwnInstance = ownInstance
            ? ownInstance === element ||
              (element.id != null && String(ownInstance.id) === String(element.id))
            : true
          if (storage && storage.kind === 'instance' && isOwnInstance && storage.container) {
            var slash = modelId.lastIndexOf('/')
            var parentId = slash >= 0 ? modelId.slice(0, slash) : ''
            var parentModel = parentId
              ? models.find(function (candidate) {
                  return String(candidate.id || '') === parentId
                })
              : null
            if (parentModel && parentId) {
              target =
                modelInstanceElement(parentModel) ||
                findTarget(parentId.slice(parentId.lastIndexOf('/') + 1), false)
            }
          } else if (ownInstance && ownInstance !== element && !fallbackTarget) {
            fallbackTarget = ownInstance
          }
        }
      } else if (typeof resolver === 'string' && resolver) {
        target = findTarget(fields[resolver] || element[resolver], sameModel)
      }
      if (target) return target
    }
    return fallbackTarget
  }

  function buildAxisTree(elements, hierarchy) {
    var list = Array.isArray(elements) ? elements : []
    var nodes = list.map(function (element, index) {
      return { element: element, index: index, parent: null, children: [] }
    })
    nodes.forEach(function (node) {
      var parent = resolveAxisParent(node.element, list, hierarchy.resolver || hierarchy.resolvers || hierarchy, hierarchy)
      if (!parent || parent === node.element) return
      node.parent = nodes.find(function (candidate) { return candidate.element === parent }) || null
    })
    // Break cycles at the first encountered node so every element remains
    // reachable from a root and a malformed axis cannot recurse forever.
    nodes.forEach(function (node) {
      var path = []
      var current = node
      while (current && current.parent) {
        if (path.indexOf(current) !== -1) {
          current.parent = null
          break
        }
        path.push(current)
        current = current.parent
      }
    })
    nodes.forEach(function (node) {
      if (node.parent) node.parent.children.push(node)
    })
    var roots = nodes.filter(function (node) { return !node.parent })
    return { roots: roots, nodes: nodes }
  }

  // Infer hierarchy axes directly from the schema, distributed models, and
  // visible elements so generic views (like Navigator) can offer tree views
  // without per-view configuration. Only axes that resolve at least one edge
  // among the elements in scope are offered.
  function inferHierarchyAxes(elements, models, schema) {
    var list = Array.isArray(elements) ? elements : []
    var modelList = Array.isArray(models) ? models : []
    var axes = []
    if (!list.length) return axes

    var hasContainerModel = modelList.some(function (m) {
      return !!(m && m.storage && m.storage.kind === 'instance' && m.storage.container)
    })
    var hasParentHint =
      hasContainerModel ||
      list.some(function (e) {
        return !!(
          e &&
          (e.parentSlug ||
            e.container ||
            (e.fields && (e.fields.parentSlug || e.fields.container)))
        )
      })
    if (
      hasParentHint &&
      list.some(function (e) {
        return Boolean(
          resolveAxisParent(e, list, ['container', 'parentSlug'], { models: modelList }),
        )
      })
    ) {
      axes.push({
        id: 'containment',
        label: 'Containment (container + parent)',
        shortLabel: 'Containment',
        resolver: ['container', 'parentSlug'],
      })
    }

    var refFieldNames = []
    var seenRef = {}
    function collectRefFields(defs) {
      if (!Array.isArray(defs)) return
      defs.forEach(function (f) {
        if (!f || !f.name) return
        if (String(f.type || '').toLowerCase() !== 'reference') return
        var key = String(f.name).toLowerCase()
        if (key === 'parentslug' || key === 'container' || seenRef[key]) return
        seenRef[key] = true
        refFieldNames.push(String(f.name))
      })
    }
    if (schema && Array.isArray(schema.fields)) collectRefFields(schema.fields)
    if (schema && Array.isArray(schema.concepts)) {
      schema.concepts.forEach(function (c) {
        collectRefFields(c && c.fields)
      })
    }

    refFieldNames.forEach(function (fName) {
      var hasValue = list.some(function (e) {
        var v = e && e.fields ? e.fields[fName] : null
        return v != null && v !== '' && (!Array.isArray(v) || v.length > 0)
      })
      if (!hasValue) return
      if (
        list.some(function (e) {
          return Boolean(resolveAxisParent(e, list, fName, { models: modelList }))
        })
      ) {
        axes.push({
          id: fName,
          label: 'By ' + fName,
          shortLabel: fName,
          resolver: fName,
        })
      }
    })

    return axes
  }

  // The parent tree of a model's elements, children in document order. Procedure steps are
  // never walked here: their graph and run state come from nn-core `procedureGraph` /
  // `foldRun`, computed at export time (`model.procedureGraphs`, render-procedure-stepper.js).
  function buildTree(elements) {
    var nodes = {}
    var roots = []
    var rawList = Array.isArray(elements) ? elements : []
    rawList.forEach(function (el, idx) {
      if (!el || !el.id) return
      nodes[el.id] = {
        el: el,
        docOrder: idx,
        fields: isObject(el.fields) ? el.fields : {},
        relations: Array.isArray(el.relations) ? el.relations : [],
        children: [],
        parentId: null,
      }
    })
    Object.keys(nodes).forEach(function (id) {
      var node = nodes[id]
      var parentId = resolveParentId(node, nodes)
      node.parentId = parentId
      if (parentId && nodes[parentId]) nodes[parentId].children.push(node)
    })
    Object.keys(nodes).forEach(function (id) {
      var node = nodes[id]
      if (!node.parentId || !nodes[node.parentId]) roots.push(node)
    })
    roots.sort(function (a, b) {
      return a.docOrder - b.docOrder
    })
    roots.forEach(function (root) {
      root.children.sort(function (a, b) {
        return a.docOrder - b.docOrder
      })
    })
    return { nodes: nodes, roots: roots }
  }

  function chainOf(root) {
    if (!root) return []
    return [root].concat(root.children || [])
  }

  // ---- Charts (shared console capability) ----
  // The runtime renders charts from pure-data series only: `compileChartSeries`
  // maps nn-model.series{chartId:number[]} into chart-ready xs/ys arrays and
  // never executes slot JavaScript. `monthAxis` derives the x-axis month window
  // from meta.months / historyMonths / startMonth / startYear. Missing series
  // for a declared chartId degrade to a console warning (chart skipped); the
  // rest of the sheet still renders.

  function compileChartSeries(series, meta) {
    return Studio.compileChartSeries(series, meta)
  }

  function monthAxis(meta, count) {
    return Studio.monthAxis(meta, count)
  }

  /* Browser console: banner, search, cards, matrices, drafts, export modal.
     Runs only where document/localStorage exist; pure helpers above stay DOM-free. */

