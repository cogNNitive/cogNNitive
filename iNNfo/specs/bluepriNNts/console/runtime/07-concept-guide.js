  function formatFacetToken(key, val) {
    var s = String(val == null ? '' : val)
    return key + ':' + (s.indexOf(' ') !== -1 ? '"' + s + '"' : s)
  }

  /**
   * The one classification of the domaiNN's models. Every view reads this and none of them
   * re-derives its own ifs: the Navigator, the domain overview and the map disagreed
   * because each filtered for itself.
   *
   * Three axes, all already in the payload, never a field name and never a state value:
   * - `structure` says whether a model is content or a record the system keeps (`catalog`,
   *   `members`, `projection`). A model without it is content.
   * - `storage` says whether an instance collection can nest (Series holds Videos).
   * - `lifecycle.terminal` says whether the work is finished. It is the bluepriNNt own
   *   declaration, so a Procedure Run (`state`) reads exactly like a Video (`status`).
   *
   * A model with no lifecycle at all is never terminal: silence in the schema is not
   * evidence that work is finished.
   */
  function classifyModels(models) {
    var list = Array.isArray(models) ? models.filter(Boolean) : []
    var out = { content: [], collections: [], records: [], historical: 0, failed: 0 }
    list.forEach(function (m) {
      var terminal = !!(m.lifecycle && m.lifecycle.terminal === true)
      var structure = String(m.structure || '').trim()
      if (structure) {
        out.records.push(m)
        if (terminal) {
          out.historical += 1
          if (String((m.lifecycle && m.lifecycle.value) || '').toLowerCase() === 'failed') {
            out.failed += 1
          }
        }
        return
      }
      var storage = m.storage || {}
      if (storage.kind === 'instance') out.collections.push(m)
      else out.content.push(m)
    })
    return out
  }

  /** True when a model's work cannot move again, per its bluepriNNt's declaration. */
  function isHistorical(entry) {
    return !!(entry && entry.lifecycle && entry.lifecycle.terminal === true)
  }

  /** The collection a content instance belongs to: its blueprint and its root concept. */
  function collectionKeyOf(entry) {
    var storage = (entry && entry.storage) || {}
    var blueprint = String((entry && (entry.blueprint || entry.family)) || '')
    return blueprint + '\u0000' + String(storage.concept || '')
  }

  // ---- Concept guidance panel ----------------------------------------------
  // Parity with the editor's RightGuidanceSidebar: when a single concept is in
  // focus (a `concept:` filter), show its description, field schema, markers and matrices in a right sidebar.

  function conceptByName(concepts, name) {
    var target = String(name || '').toLowerCase()
    if (!target) return null
    var list = Array.isArray(concepts) ? concepts : []
    var i
    for (i = 0; i < list.length; i++) {
      var c = list[i]
      var cname = typeof c === 'string' ? c : c && c.name
      if (String(cname || '').toLowerCase() === target)
        return typeof c === 'string' ? { name: c } : c
    }
    for (i = 0; i < list.length; i++) {
      var c2 = list[i]
      var n2 = String((typeof c2 === 'string' ? c2 : c2 && c2.name) || '').toLowerCase()
      if (n2 && (n2.indexOf(target) !== -1 || target.indexOf(n2) !== -1)) {
        return typeof c2 === 'string' ? { name: c2 } : c2
      }
    }
    return null
  }

  function activeGuideConcept(query, concepts) {
    var parsed = parseFilterQuery(query)
    var op = null
    for (var i = 0; i < parsed.operators.length; i++) {
      var o = parsed.operators[i]
      if ((o.key === 'concept' || o.key === '!concept') && !op) op = o
    }
    if (!op) return null
    return conceptByName(concepts, op.val)
  }

  function guideFieldsFor(concept, schema) {
    if (Array.isArray(concept.fields) && concept.fields.length) return concept.fields
    var all = schema && Array.isArray(schema.fields) ? schema.fields : []
    var cname = String(concept.name).toLowerCase()
    return all.filter(function (f) {
      if (!f || !f.concept) return false
      var fc = String(f.concept).toLowerCase()
      return fc === cname || fc === '*'
    })
  }

  function guideMatricesFor(concept, matrices, schema) {
    var cname = String(concept.name).toLowerCase()
    var list =
      Array.isArray(matrices) && matrices.length
        ? matrices
        : schema && Array.isArray(schema.matrices)
          ? schema.matrices
          : []
    return list.filter(function (m) {
      if (!m) return false
      return (
        String(m.source || '').toLowerCase() === cname ||
        String(m.target || '').toLowerCase() === cname
      )
    })
  }

  function renderConceptGuide(doc, concept, schema, matrices, counts, modelId) {
    var layout = doc.getElementById('nn-layout')
    if (!layout) return
    var host = doc.getElementById('nn-concept-guide')
    if (!concept) {
      if (host && host.parentNode) host.parentNode.removeChild(host)
      return
    }
    if (!host) {
      host = el('aside', 'nn-guide')
      host.id = 'nn-concept-guide'
      host.setAttribute('aria-label', 'Concept guidance')
      layout.appendChild(host)
    }
    host.innerHTML = ''

    var name = concept.name || 'Concept'
    var head = el('div', 'nn-guide-head')
    var badge = conceptHeadBadge(doc, name, schema, modelId)
    head.appendChild(badge)

    var count = counts && counts[name] != null ? counts[name] : null
    if (count != null) {
      head.appendChild(
        el('span', 'nn-guide-meta', plural(count, 'element')),
      )
    }
    // Collapsible: the toggle lives in the head and survives re-renders because
    // the collapsed state is a class on the aside, not on the rebuilt children.
    var collapseBtn = el('button', 'nn-guide-collapse')
    collapseBtn.setAttribute('type', 'button')
    var setCollapsed = function (collapsed) {
      if (collapsed) host.classList.add('is-collapsed')
      else host.classList.remove('is-collapsed')
      collapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
      collapseBtn.setAttribute(
        'aria-label',
        collapsed ? 'Expand concept details' : 'Collapse concept details',
      )
      collapseBtn.setAttribute('title', collapsed ? 'Expand' : 'Collapse')
      collapseBtn.innerHTML = UI.icon(collapsed ? 'chevron-left' : 'chevron-right', 15)
    }
    setCollapsed(host.classList.contains('is-collapsed'))
    collapseBtn.addEventListener('click', function () {
      setCollapsed(!host.classList.contains('is-collapsed'))
    })
    head.appendChild(collapseBtn)
    host.appendChild(head)

    conceptDetailSections(doc, concept, schema, matrices, modelId).forEach(function (node) {
      host.appendChild(node)
    })
  }

  /** A concept as a concept badge at the head of its details. */
  function conceptHeadBadge(doc, name, schema, modelId) {
    var meta = conceptMetaOf(schema && schema.concepts, name)
    return UI.Ku(
      'section',
      { model: modelId || '', concept: name, label: name, index: meta.index, color: meta.color },
      { doc: doc },
    )
  }

  /** One field as the schema declares it: its unit (`dt`) and its definition (`dd`). */
  function conceptFieldNodes(doc, f, conceptName, schema, modelId) {
    var label = String(f.label || f.name)
    var declaredBy = f.declaredBy || {}
    var dt = el('dt', 'nn-guide-field-dt')
    dt.appendChild(
      UI.Ku(
        'field',
        {
          family: declaredBy.family || modelId || '',
          concept: f.concept || conceptName,
          name: f.name || label,
          label: label,
          vtype: f.type || f.widget,
        },
        { doc: doc },
      ),
    )
    var dd = el('dd', 'nn-guide-field-dd')
    dd.setAttribute('data-ku-exempt', '1')
    dd.appendChild(el('span', 'nn-ku-field-type', String(f.type || f.widget || 'string')))
    if (f.multiple) dd.appendChild(el('span', 'nn-ku-field-multi', 'multi'))
    var targetC = f.target || f.targetConcept || null
    if (targetC) {
      var tcMeta = conceptMetaOf(schema && schema.concepts, targetC)
      dd.appendChild(
        UI.Ku(
          'section',
          {
            model: modelId || '',
            concept: targetC,
            label: targetC,
            index: tcMeta.index,
            color: tcMeta.color,
          },
          { doc: doc },
        ),
      )
    }
    if (f.description) dd.appendChild(el('p', 'nn-guide-field-desc', String(f.description)))
    var options = Array.isArray(f.options) ? f.options : []
    if (options.length)
      dd.appendChild(el('p', 'nn-guide-field-desc', 'Options: ' + options.join(', ')))
    return { dt: dt, dd: dd }
  }

  /**
   * What the schema says about one concept: description, fields, concept values, matrices and
   * references. The concept guide of the Navigator and the Schema tab both show these nodes.
   */
  function conceptDetailSections(doc, concept, schema, matrices, modelId) {
    var out = []
    var name = concept.name || 'Concept'
    var description = concept.description || concept.summary || ''
    if (description) out.push(el('p', 'nn-guide-desc', String(description)))

    var fields = guideFieldsFor(concept, schema)
    if (fields.length) {
      var fs = el('section', 'nn-guide-section')
      fs.appendChild(el('h4', 'nn-guide-title', 'Fields (' + fields.length + ')'))
      var fdl = el('dl', 'nn-guide-list nn-guide-field-list')
      fields.forEach(function (f) {
        if (!f || (f.label || f.name) == null) return
        var nodes = conceptFieldNodes(doc, f, name, schema, modelId)
        fdl.appendChild(nodes.dt)
        fdl.appendChild(nodes.dd)
      })
      fs.appendChild(fdl)
      out.push(fs)
    }

    var conceptVals =
      concept.conceptFields && typeof concept.conceptFields === 'object'
        ? concept.conceptFields
        : null
    if (!conceptVals && schema && schema.concepts) {
      var cMetaForVals = conceptMetaOf(schema.concepts, concept.name)
      if (cMetaForVals && cMetaForVals.conceptFields) conceptVals = cMetaForVals.conceptFields
    }
    if (conceptVals) {
      var cvKeys = Object.keys(conceptVals)
      if (cvKeys.length) {
        var cvs = el('section', 'nn-guide-section')
        cvs.appendChild(el('h4', 'nn-guide-title', 'Concept values'))
        var cvl = el('dl', 'nn-guide-list nn-guide-value-list')
        cvKeys.forEach(function (k) {
          var v = conceptVals[k]
          var cvDt = el('dt', 'nn-guide-field-dt')
          cvDt.appendChild(
            UI.Ku(
              'field',
              { family: modelId || '', concept: name, name: k, label: String(k) },
              { doc: doc },
            ),
          )
          var cvDd = el('dd', 'nn-guide-field-dd')
          cvDd.appendChild(
            UI.Ku(
              'value',
              {
                model: modelId || '',
                concept: name,
                scope: 'concept',
                field: k,
                label: Array.isArray(v) ? v.join(', ') : String(v),
              },
              { doc: doc },
            ),
          )
          cvl.appendChild(cvDt)
          cvl.appendChild(cvDd)
        })
        cvs.appendChild(cvl)
        out.push(cvs)
      }
    }

    var matrixList = guideMatricesFor(concept, matrices, schema)
    if (matrixList.length) {
      var mts = el('section', 'nn-guide-section')
      mts.appendChild(el('h4', 'nn-guide-title', 'Matrices (' + matrixList.length + ')'))
      var mtl = el('ul', 'nn-guide-list nn-guide-matrix-list')
      matrixList.forEach(function (m) {
        if (!m) return
        var mli = el('li', 'nn-guide-matrix-item')
        var mLabel = String(m.name || m.source + ' \u2192 ' + m.target)
        var mDeclaredBy = m.declaredBy || {}
        mli.appendChild(
          UI.Ku(
            'matrix',
            {
              model: modelId || '',
              family: mDeclaredBy.family || modelId || '',
              name: m.slug || UI.slug(m.name || mLabel),
              label: mLabel,
            },
            { doc: doc },
          ),
        )
        if (m.source && m.target) {
          var pairWrap = el('div', 'nn-guide-matrix-pair')
          var sMeta = conceptMetaOf(schema && schema.concepts, m.source)
          var tMeta = conceptMetaOf(schema && schema.concepts, m.target)
          pairWrap.appendChild(
            UI.Ku(
              'section',
              {
                model: modelId || '',
                concept: m.source,
                label: m.source,
                index: sMeta.index,
                color: sMeta.color,
              },
              { doc: doc },
            ),
          )
          pairWrap.appendChild(el('span', 'nn-guide-matrix-arrow', '⇄'))
          pairWrap.appendChild(
            UI.Ku(
              'section',
              {
                model: modelId || '',
                concept: m.target,
                label: m.target,
                index: tMeta.index,
                color: tMeta.color,
              },
              { doc: doc },
            ),
          )
          mli.appendChild(pairWrap)
        }
        mtl.appendChild(mli)
      })
      mts.appendChild(mtl)
      out.push(mts)
    }

    var names = metamodelConceptNames(schema, consoleElements || [])
    var edges = schemaEdges(schema, matrices, consoleElements || [], names).filter(function (e) {
      return e.kind === 'reference' && (e.source === name || e.target === name)
    })
    if (edges.length) {
      var rels = el('section', 'nn-guide-section')
      rels.appendChild(el('h4', 'nn-guide-title', 'Relations (' + edges.length + ')'))
      var relList = el('ul', 'nn-guide-list nn-guide-relation-list')
      edges.forEach(function (edge) {
        var li = el('li', 'nn-guide-relation')
        var outgoing = edge.source === name
        var other = outgoing ? edge.target : edge.source
        var oMeta = conceptMetaOf(schema && schema.concepts, other)
        li.appendChild(
          el('span', 'nn-guide-relation-label', (outgoing ? '→ ' : '← ') + (edge.label || 'related')),
        )
        li.appendChild(
          UI.Ku(
            'section',
            {
              model: modelId || '',
              concept: other,
              label: other,
              index: oMeta.index,
              color: oMeta.color,
            },
            { doc: doc },
          ),
        )
        relList.appendChild(li)
      })
      rels.appendChild(relList)
      out.push(rels)
    }
    return out
  }

