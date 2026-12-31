  // The one filter bar in the console (ScopeFilterBar). Knowledge, Structure, Navigator
  // and any view opting into `ctx.filter.configure()` share the single shell toolbar:
  // Row 1 (#nn-filter-scope): Blueprints > Models > Concepts + count + Sort + Copy link + Collapse
  // Row 2 (#nn-filter-facets beside #nn-search): Tags + Fields + Promoted + Lifecycle + Review + Clear
  // Row 3 (#nn-active-filters): Active pills with AND/OR connectors and out-of-scope warnings
  // Collapsed mode (#nn-filter-summary): 1-line interactive summary persisted in localStorage.
  function renderFilterBar(
    doc,
    state,
    onQueryChange,
    activeQuery,
    sortState,
    onSortChange,
    hosts,
  ) {
    var named = hosts && typeof hosts === 'object' ? hosts : {}
    var host = named.facetsHost || doc.getElementById('nn-filter-facets')
    var activeHost = named.activeHost || doc.getElementById('nn-active-filters')
    var scopeHost = named.scopeHost || (!named.facetsHost ? doc.getElementById('nn-filter-scope') : null)
    var summaryHost =
      named.summaryHost || (!named.facetsHost ? doc.getElementById('nn-filter-summary') : null)
    if (!host) return
    host.innerHTML = ''
    if (scopeHost) scopeHost.innerHTML = ''
    if (summaryHost) summaryHost.innerHTML = ''
    if (activeHost) activeHost.innerHTML = ''

    var elements = state && Array.isArray(state.elements) ? state.elements : []
    var allElements = Array.isArray(named.allElements) ? named.allElements : elements
    var models = state && state.meta && Array.isArray(state.meta.models) ? state.meta.models : []
    var filterModelId =
      (state && (state.modelId || (state.meta && (state.meta.modelId || state.meta.model)))) || ''
    var filterCtx = Object.assign(
      { schema: state && state.schema },
      named.filterCtx && typeof named.filterCtx === 'object' ? named.filterCtx : {},
    )
    var refs = named.refs || buildRefsByName(allElements)
    var viewScope = named.scope && typeof named.scope === 'object' ? named.scope : null
    var promotedFields = Array.isArray(named.promote) ? named.promote : []
    var sortable = named.sortable !== false
    var parsed = parseFilterQuery(activeQuery || '')

    // Model scope is a normal query filter (`scope:content|structure`), so the model-level
    // facets follow it: the blueprints and models menus list only the selected nature.
    var STRUCTURAL_BLUEPRINTS = {
      sources: 1,
      artifacts: 1,
      procedures: 1,
      changes: 1,
      runs: 1,
      sidecar: 1,
      executions: 1,
    }
    function modelIsStructural(m) {
      if (!m) return false
      if (m.structure || m.role) return true
      var bp = String(m.blueprint || m.family || m.template || '').toLowerCase()
      return !!STRUCTURAL_BLUEPRINTS[bp]
    }
    var facetScopeValues = activeValuesInGroups(parsed.groups, 'scope')
    var facetScopeChoice =
      facetScopeValues.indexOf('content') !== -1 && facetScopeValues.indexOf('structure') === -1
        ? 'content'
        : facetScopeValues.indexOf('structure') !== -1 && facetScopeValues.indexOf('content') === -1
          ? 'structure'
          : 'all'
    if (facetScopeChoice !== 'all') {
      models = models.filter(function (m) {
        return facetScopeChoice === 'structure' ? modelIsStructural(m) : !modelIsStructural(m)
      })
    }

    function serializeClauses(groups) {
      return groups
        .map(function (group) {
          var terms = group.map(function (atom) {
            return atom.raw
          })
          return terms.length > 1 ? '(' + terms.join(' OR ') + ')' : terms[0]
        })
        .join(' ')
    }

    function splitPipeValues(raw) {
      return String(raw == null ? '' : raw)
        .split('|')
        .map(function (v) {
          return v.trim()
        })
        .filter(Boolean)
    }

    function modelBpOf(m) {
      return String((m && (m.blueprint || m.family)) || '').trim()
    }

    function queryWithoutFacet(key) {
      return serializeClauses(
        parsed.groups.filter(function (group) {
          return !group.some(function (atom) {
            return (
              atom.type === 'operator' &&
              (atom.key === key || (key === 'model' && atom.key === 'file'))
            )
          })
        }),
      )
    }

    function emitQuery(nextQuery) {
      if (typeof onQueryChange === 'function') onQueryChange(nextQuery)
    }

    function emitClearWithUndo() {
      var prev = String(activeQuery || '')
      emitQuery('')
      if (prev) {
        showToast(doc, 'Filters cleared.', 'info', {
          label: 'Undo',
          onClick: function () {
            emitQuery(prev)
          },
        })
      }
    }

    function clearMatching(predicate) {
      var groups = parsed.groups
        .map(function (group) {
          return group.filter(function (atom) {
            return atom.type !== 'operator' || !predicate(atom.key.replace(/^[!-]/, ''))
          })
        })
        .filter(function (group) {
          return group.length > 0
        })
      emitQuery(serializeClauses(groups))
    }

    function clearFacet(key) {
      clearMatching(function (atomKey) {
        return atomKey === key || (key === 'model' && atomKey === 'file')
      })
    }

    // Active values for cascade facets (splitting pipe-separated OR values)
    var activeBlueprints = []
    var activeModels = []
    var activeConcepts = []
    // A concept no element or schema declares reads as it was typed, not lowercased.
    var typedConcepts = {}
    parsed.operators.forEach(function (op) {
      if (op.key === 'blueprint') {
        splitPipeValues(op.val).forEach(function (v) {
          var lv = v.toLowerCase()
          if (activeBlueprints.indexOf(lv) === -1) activeBlueprints.push(lv)
        })
      } else if (op.key === 'model' || op.key === 'file') {
        splitPipeValues(op.val).forEach(function (v) {
          var lv = v.toLowerCase()
          if (activeModels.indexOf(lv) === -1) activeModels.push(lv)
        })
      } else if (op.key === 'concept') {
        splitPipeValues(typedValueOf(op)).forEach(function (v) {
          typedConcepts[v.toLowerCase()] = v
        })
        splitPipeValues(op.val).forEach(function (v) {
          var lv = v.toLowerCase()
          if (activeConcepts.indexOf(lv) === -1) activeConcepts.push(lv)
        })
      }
    })

    function typedValueOf(atom) {
      var raw = String(atom.raw || '')
      var at = raw.indexOf(':')
      return at < 0 ? String(atom.val || '') : raw.slice(at + 1).replace(/^"|"$/g, '')
    }

    function stripOperatorValue(groups, key, lowerVal) {
      var out = []
      groups.forEach(function (group) {
        var nextGroup = []
        group.forEach(function (atom) {
          var matchesKey =
            atom.type === 'operator' &&
            (atom.key === key || (key === 'model' && atom.key === 'file'))
          if (!matchesKey) {
            nextGroup.push(atom)
            return
          }
          var parts = splitPipeValues(atom.rawVal || atom.val)
          if (parts.length > 1) {
            var kept = parts.filter(function (p) {
              return p.toLowerCase() !== lowerVal
            })
            if (kept.length === parts.length) {
              nextGroup.push(atom)
            } else if (kept.length > 0) {
              var joined = kept.join('|')
              nextGroup.push({
                type: 'operator',
                key: atom.key,
                val: joined.toLowerCase(),
                rawVal: joined,
                raw: formatFacetToken(atom.key, joined),
              })
            }
            return
          }
          if (String(atom.val || '').toLowerCase() !== lowerVal) {
            nextGroup.push(atom)
          }
        })
        if (nextGroup.length > 0) out.push(nextGroup)
      })
      return out
    }

    function pruneOperatorValues(groups, key, allowedSet) {
      var out = []
      groups.forEach(function (group) {
        var nextGroup = []
        group.forEach(function (atom) {
          var matchesKey =
            atom.type === 'operator' &&
            (atom.key === key || (key === 'model' && atom.key === 'file'))
          if (!matchesKey) {
            nextGroup.push(atom)
            return
          }
          var parts = splitPipeValues(atom.rawVal || atom.val)
          var kept = parts.filter(function (p) {
            return !!allowedSet[p.toLowerCase()]
          })
          if (kept.length === parts.length) {
            nextGroup.push(atom)
          } else if (kept.length > 0) {
            var joined = kept.join('|')
            nextGroup.push({
              type: 'operator',
              key: atom.key,
              val: joined.toLowerCase(),
              rawVal: joined,
              raw: formatFacetToken(atom.key, joined),
            })
          }
        })
        if (nextGroup.length > 0) out.push(nextGroup)
      })
      return out
    }

    function activeValuesInGroups(groups, key) {
      var vals = []
      groups.forEach(function (group) {
        group.forEach(function (atom) {
          if (
            atom.type === 'operator' &&
            (atom.key === key || (key === 'model' && atom.key === 'file'))
          ) {
            splitPipeValues(atom.val).forEach(function (v) {
              var lv = v.toLowerCase()
              if (vals.indexOf(lv) === -1) vals.push(lv)
            })
          }
        })
      })
      return vals
    }

    function toggleFacet(key, val, add, cascadePrune) {
      var lowerVal = String(val).toLowerCase()
      var groups = add
        ? parsed.groups.map(function (g) {
            return g.slice()
          })
        : stripOperatorValue(parsed.groups, key, lowerVal)

      if (add) {
        var alreadyPresent = parsed.operators.some(function (op) {
          if (!(op.key === key || (key === 'model' && op.key === 'file'))) return false
          return splitPipeValues(op.val).some(function (p) {
            return p.toLowerCase() === lowerVal
          })
        })
        if (!alreadyPresent) {
          var formatted = formatFacetToken(key, val)
          groups.push([{ type: 'operator', key: key, val: lowerVal, rawVal: String(val), raw: formatted }])
        }
      }

      // Atomic orphan pruning on upstream cascade deselection only (never rewrites URL/typed queries).
      if (!add && cascadePrune) {
        if (key === 'blueprint') {
          var remBps = activeValuesInGroups(groups, 'blueprint')
          if (remBps.length > 0) {
            var allowedModelIds = {}
            models.forEach(function (m) {
              var bp = modelBpOf(m).toLowerCase()
              if (bp && remBps.indexOf(bp) !== -1) {
                if (m.id) allowedModelIds[String(m.id).toLowerCase()] = true
                if (m.filePath) allowedModelIds[String(m.filePath).toLowerCase()] = true
              }
            })
            groups = pruneOperatorValues(groups, 'model', allowedModelIds)
            var remModelsAfter = activeValuesInGroups(groups, 'model')
            var effModelIds = {}
            if (remModelsAfter.length > 0) {
              remModelsAfter.forEach(function (id) {
                effModelIds[id] = true
              })
            } else {
              effModelIds = allowedModelIds
            }
            var allowedConcepts = {}
            elements.forEach(function (entry) {
              if (!entry || !entry.concept) return
              var mid = String(entry.modelId || entry.modelFile || '').toLowerCase()
              var ebp = String(entry.blueprint || '').toLowerCase()
              if ((mid && effModelIds[mid]) || (!mid && ebp && remBps.indexOf(ebp) !== -1)) {
                allowedConcepts[String(entry.concept).toLowerCase()] = true
              }
            })
            models.forEach(function (m) {
              var mid = String(m.id || m.filePath || '').toLowerCase()
              if (!effModelIds[mid]) return
              ;(m.declaredConcepts || m.conceptNames || []).forEach(function (cn) {
                if (cn) allowedConcepts[String(cn).toLowerCase()] = true
              })
            })
            groups = pruneOperatorValues(groups, 'concept', allowedConcepts)
          }
        } else if (key === 'model') {
          var remMods = activeValuesInGroups(groups, 'model')
          if (remMods.length > 0) {
            var remModSet = {}
            remMods.forEach(function (id) {
              remModSet[id] = true
            })
            var allowedConceptsForModels = {}
            elements.forEach(function (entry) {
              if (!entry || !entry.concept) return
              var mid = String(entry.modelId || entry.modelFile || '').toLowerCase()
              if (mid && remModSet[mid]) {
                allowedConceptsForModels[String(entry.concept).toLowerCase()] = true
              }
            })
            models.forEach(function (m) {
              var mid = String(m.id || m.filePath || '').toLowerCase()
              if (!remModSet[mid]) return
              ;(m.declaredConcepts || m.conceptNames || []).forEach(function (cn) {
                if (cn) allowedConceptsForModels[String(cn).toLowerCase()] = true
              })
            })
            groups = pruneOperatorValues(groups, 'concept', allowedConceptsForModels)
          }
        }
      }

      emitQuery(serializeClauses(groups))
    }

    function iconSvg(name, size) {
      if (typeof nnIcons === 'undefined') return ''
      var svg = nnIcons.getSvg(name, { size: size || 14 })
      return svg ? '<span class="nn-btn-icon" aria-hidden="true">' + svg + '</span>' : ''
    }

    function caretSvg() {
      return iconSvg('chevron-down', 12)
    }

    function makeSiblingClearBtn(title, onClear) {
      var cb = el('button', 'nn-facet-clear', '\u00d7')
      cb.type = 'button'
      cb.setAttribute('title', title)
      cb.setAttribute('aria-label', title)
      cb.addEventListener('click', function (e) {
        e.stopPropagation()
        onClear()
      })
      return cb
    }

    function closeHubMenu() {
      doc.__nnFilterHubOpen = false
      doc.querySelectorAll('.nn-filter-hub-menu').forEach(function (m) {
        m.classList.remove('open')
      })
      doc.querySelectorAll('[data-nn-filter-hub-btn="true"]').forEach(function (b) {
        b.setAttribute('aria-expanded', 'false')
      })
    }

    function openFacetMenu(menu) {
      var isOpen = menu.classList.contains('open')
      var insideHub = Boolean(menu.closest && menu.closest('.nn-filter-hub-menu'))
      doc.querySelectorAll('.nn-facet-menu').forEach(function (m) {
        m.classList.remove('open')
      })
      doc.querySelectorAll('[data-nn-view-btn="true"]').forEach(function (b) {
        b.setAttribute('aria-expanded', 'false')
      })
      if (!insideHub) {
        closeHubMenu()
      } else {
        doc.__nnFilterHubOpen = true
      }
      if (!isOpen) menu.classList.add('open')
    }

    // Build Blueprints list (derived from models, falling back to element.blueprint)
    var bpMap = {}
    var bpOrder = []
    models.forEach(function (m) {
      var bp = modelBpOf(m)
      if (!bp) return
      var key = bp.toLowerCase()
      if (!bpMap[key]) {
        bpMap[key] = { name: bp, isStructure: Boolean(m.structure), modelIds: {} }
        bpOrder.push(key)
      }
      if (m.id) bpMap[key].modelIds[String(m.id).toLowerCase()] = true
      if (m.filePath) bpMap[key].modelIds[String(m.filePath).toLowerCase()] = true
    })
    if (bpOrder.length === 0) {
      elements.forEach(function (e) {
        var bp = String((e && e.blueprint) || '').trim()
        if (!bp) return
        var key = bp.toLowerCase()
        if (!bpMap[key]) {
          bpMap[key] = { name: bp, isStructure: false, modelIds: {} }
          bpOrder.push(key)
        }
      })
    }
    var allBlueprints = bpOrder
      .map(function (k) {
        return bpMap[k]
      })
      .sort(function (a, b) {
        return a.name.localeCompare(b.name)
      })

    // Models visible under active blueprint selection (plus any already-selected models)
    var scopedModels = models.filter(function (m) {
      if (!m) return false
      if (!activeBlueprints.length) return true
      var bp = modelBpOf(m).toLowerCase()
      if (bp && activeBlueprints.indexOf(bp) !== -1) return true
      var mid = String(m.id || m.filePath || '').toLowerCase()
      return activeModels.indexOf(mid) !== -1
    })

    // Disjunctive counts for Blueprints, Models, Concepts
    var eligibleBlueprints = filterElements(elements, queryWithoutFacet('blueprint'), filterCtx)
    var eligibleModels = filterElements(elements, queryWithoutFacet('model'), filterCtx)
    var eligibleConcepts = filterElements(elements, queryWithoutFacet('concept'), filterCtx)

    // Build Concepts list scoped to active Blueprint/Model (plus any active concept)
    var conceptCounts = {}
    var conceptUniverse = elements.filter(function (e) {
      if (!e || !e.concept) return false
      if (activeBlueprints.length > 0) {
        var ebp = String(e.blueprint || '').toLowerCase()
        if (!ebp) {
          var owner = models.find(function (m) {
            return String(m.id || m.filePath || '') === String(e.modelId || '')
          })
          ebp = owner ? modelBpOf(owner).toLowerCase() : ''
        }
        if (ebp && activeBlueprints.indexOf(ebp) === -1) return false
      }
      if (activeModels.length > 0) {
        var emid = String(e.modelId || e.modelFile || '').toLowerCase()
        if (emid && activeModels.indexOf(emid) === -1) return false
      }
      return true
    })
    conceptUniverse.forEach(function (e) {
      if (e && e.concept) conceptCounts[e.concept] = 0
    })
    eligibleConcepts.forEach(function (e) {
      if (e && e.concept && Object.prototype.hasOwnProperty.call(conceptCounts, e.concept)) {
        conceptCounts[e.concept] = (conceptCounts[e.concept] || 0) + 1
      }
    })
    var allConcepts = Object.keys(conceptCounts)
      .sort()
      .map(function (cName) {
        return { name: cName, count: conceptCounts[cName] }
      })

    // Field metadata for Row 2 (Fields, Promoted, Sort)
    var fieldCounts = {}
    var hierarchyQuery = serializeClauses(
      parsed.groups.filter(function (group) {
        return group.every(function (atom) {
          return (
            atom.type === 'operator' &&
            ['model', 'file', 'concept', 'blueprint'].indexOf(atom.key) !== -1
          )
        })
      }),
    )
    var scopedFieldElements = filterElements(elements, hierarchyQuery, filterCtx)
    function rawFieldValue(e, fName) {
      if (!e) return undefined
      var ef = e.fields
      if (ef && typeof ef === 'object' && !Array.isArray(ef) && ef[fName] !== undefined)
        return ef[fName]
      var inh = e.inherited
      if (inh && typeof inh === 'object' && inh[fName] !== undefined) {
        var iv = inh[fName]
        return iv && typeof iv === 'object' && 'value' in iv ? iv.value : iv
      }
      return undefined
    }
    function hasNonEmptyFieldValue(e, fName) {
      var raw = rawFieldValue(e, fName)
      if (Array.isArray(raw)) {
        if (raw.some(function (v) { return v !== null && v !== undefined && String(v).trim() !== '' }))
          return true
      } else if (raw !== null && raw !== undefined && String(raw).trim() !== '') {
        return true
      }
      if (e && Array.isArray(e.relations)) {
        return e.relations.some(function (r) {
          return r && String(r.field || '').toLowerCase() === String(fName).toLowerCase()
        })
      }
      return false
    }
    function declaredFieldDef(fName) {
      var s = state && state.schema
      var fields = s && Array.isArray(s.fields) ? s.fields : []
      for (var i = 0; i < fields.length; i++) {
        if (fields[i] && String(fields[i].name || '') === String(fName)) return fields[i]
      }
      var concepts = s && Array.isArray(s.concepts) ? s.concepts : []
      for (var ci = 0; ci < concepts.length; ci++) {
        var cFields = concepts[ci] && Array.isArray(concepts[ci].fields) ? concepts[ci].fields : []
        for (var fi = 0; fi < cFields.length; fi++) {
          if (cFields[fi] && String(cFields[fi].name || '') === String(fName)) return cFields[fi]
        }
      }
      return null
    }
    function resolveRefLabel(targetStr, fallbackLabel) {
      if (fallbackLabel) return String(fallbackLabel)
      var raw = String(targetStr || '').trim().replace(/^@/, '')
      if (refs) {
        if (refs[raw] && refs[raw].name) return String(refs[raw].name)
        var bare = bareSlugOf(raw)
        if (refs[bare] && refs[bare].name) return String(refs[bare].name)
        var keys = Object.keys(refs)
        for (var i = 0; i < keys.length; i++) {
          var cand = refs[keys[i]]
          if (cand && (bareSlugOf(cand.id) === bare || String(cand.slug || '').toLowerCase() === bare)) {
            return String(cand.name || bare)
          }
        }
      }
      return bareSlugOf(raw) || raw
    }
    function observedRefTargets(fName) {
      var out = {}
      var lName = String(fName).toLowerCase()
      scopedFieldElements.forEach(function (e) {
        if (!e) return
        var seenInEl = {}
        var noteTarget = function (rawTarget, labelHint) {
          var bare = bareSlugOf(rawTarget)
          if (!bare || seenInEl[bare]) return
          seenInEl[bare] = true
          if (!out[bare]) {
            out[bare] = { slug: bare, label: resolveRefLabel(rawTarget, labelHint), count: 0 }
          } else if (labelHint && out[bare].label === bare) {
            out[bare].label = String(labelHint)
          }
          out[bare].count += 1
        }
        if (Array.isArray(e.relations)) {
          e.relations.forEach(function (r) {
            if (r && String(r.field || '').toLowerCase() === lName && r.target) {
              noteTarget(r.target, r.targetLabel)
            }
          })
        }
        var raw = rawFieldValue(e, fName)
        var vals = Array.isArray(raw) ? raw : raw == null ? [] : [raw]
        vals.forEach(function (v) {
          if (typeof v === 'string' && v.trim().charAt(0) === '@') {
            noteTarget(v.trim(), '')
          }
        })
      })
      return Object.keys(out)
        .map(function (k) {
          return out[k]
        })
        .sort(function (a, b) {
          return b.count - a.count || a.label.localeCompare(b.label)
        })
    }
    function isReferenceField(fName, def) {
      if (def && String(def.type || '').toLowerCase() === 'reference') return true
      var lName = String(fName).toLowerCase()
      return scopedFieldElements.some(function (e) {
        if (!e) return false
        if (
          Array.isArray(e.relations) &&
          e.relations.some(function (r) {
            return r && String(r.field || '').toLowerCase() === lName
          })
        ) {
          return true
        }
        var raw = rawFieldValue(e, fName)
        var vals = Array.isArray(raw) ? raw : raw == null ? [] : [raw]
        return vals.some(function (v) {
          return typeof v === 'string' && v.trim().charAt(0) === '@'
        })
      })
    }
    function observedValues(fName) {
      var out = {}
      scopedFieldElements.forEach(function (e) {
        var raw = rawFieldValue(e, fName)
        if (raw === undefined || raw === null || raw === '') return
        var vals = Array.isArray(raw) ? raw : [raw]
        vals.forEach(function (v) {
          if (v === undefined || v === null || v === '') return
          var s = typeof v === 'object' ? JSON.stringify(v) : String(v).trim()
          if (!s || s.length > 60) return
          out[s] = (out[s] || 0) + 1
        })
      })
      return out
    }
    scopedFieldElements.forEach(function (e) {
      if (!e) return
      var seen = {}
      var note = function (fName) {
        if (!fName || seen[fName]) return
        seen[fName] = true
        fieldCounts[fName] = (fieldCounts[fName] || 0) + 1
      }
      if (e.fields && typeof e.fields === 'object' && !Array.isArray(e.fields)) {
        Object.keys(e.fields).forEach(note)
      }
      if (e.inherited && typeof e.inherited === 'object') {
        Object.keys(e.inherited).forEach(note)
      }
      if (Array.isArray(e.relations)) {
        e.relations.forEach(function (r) {
          if (r && r.field) note(r.field)
        })
      }
    })
    var fieldNames = Object.keys(fieldCounts).sort()

    // Shared builder for Step 2 field value rows (reused by Fields ▼ and Promoted fields)
    function fieldValueRows(fName) {
      var rows = el('div', 'nn-facet-values')
      var def = declaredFieldDef(fName)
      var lName = String(fName).toLowerCase()

      // Top two fixed rows: Has any value (`has:<field>`) and Is empty (`!has:<field>`)
      var hasCount = 0
      var emptyCount = 0
      scopedFieldElements.forEach(function (e) {
        if (hasNonEmptyFieldValue(e, fName)) hasCount++
        else emptyCount++
      })
      var presenceGroup = el('div', 'nn-facet-presence-group')
      ;[
        { key: 'has', attr: 'has', label: 'Has any value', count: hasCount },
        { key: '!has', attr: 'empty', label: 'Is empty', count: emptyCount },
      ].forEach(function (p) {
        var row = el('label', 'nn-facet-item')
        row.setAttribute('data-field-presence', p.attr)
        var cb = el('input', 'nn-facet-checkbox')
        cb.type = 'checkbox'
        cb.checked = parsed.operators.some(function (op) {
          return op.key === p.key && String(op.val || '').toLowerCase() === lName
        })
        cb.addEventListener('change', function () {
          toggleFacet(p.key, fName, cb.checked)
        })
        row.appendChild(cb)
        row.appendChild(el('span', 'flex-1 truncate font-medium text-slate-700', p.label))
        row.appendChild(el('span', 'badge badge-xs badge-ghost font-mono', String(p.count)))
        presenceGroup.appendChild(row)
      })
      rows.appendChild(presenceGroup)

      if (isReferenceField(fName, def)) {
        var refTargets = observedRefTargets(fName)
        refTargets.slice(0, 200).forEach(function (rt) {
          var pairVal = fName + '|@' + rt.slug
          var item = el('label', 'nn-facet-item')
          var cb = el('input', 'nn-facet-checkbox')
          cb.type = 'checkbox'
          cb.setAttribute('data-ref-target', rt.slug)
          cb.checked = parsed.operators.some(function (op) {
            return (
              op.key === 'field' && String(op.val || '').toLowerCase() === pairVal.toLowerCase()
            )
          })
          cb.addEventListener('change', function () {
            toggleFacet('field', pairVal, cb.checked)
          })
          var nameSpan = el('span', 'flex-1 truncate font-medium text-slate-700', rt.label)
          nameSpan.title = fName + ' \u2192 @' + rt.slug
          item.appendChild(cb)
          item.appendChild(nameSpan)
          item.appendChild(el('span', 'badge badge-xs badge-ghost font-mono', String(rt.count)))
          rows.appendChild(item)
        })
        return rows
      }

      var observed = observedValues(fName)
      var declared =
        def && Array.isArray(def.options) && def.options.length ? def.options.map(String) : null
      var isBoolean = !!(def && String(def.type || '') === 'boolean')
      var options = isBoolean ? ['true', 'false'] : declared || Object.keys(observed).sort()
      var isChecked = function (valKey) {
        return parsed.operators.some(function (op) {
          var normKey = op.key.replace(/^[!-]/, '').toLowerCase()
          return (
            normKey === lName && String(op.val).toLowerCase() === String(valKey).toLowerCase()
          )
        })
      }
      options.slice(0, 200).forEach(function (valKey) {
        var item = el('label', 'nn-facet-item')
        var cb = el('input', 'nn-facet-checkbox')
        cb.type = 'checkbox'
        cb.checked = isChecked(valKey)
        cb.addEventListener('change', function () {
          toggleFacet(fName, valKey, cb.checked)
        })
        var nameSpan = el('span', 'flex-1 truncate font-medium text-slate-700', String(valKey))
        nameSpan.title = fName + ': ' + valKey
        item.appendChild(cb)
        item.appendChild(nameSpan)
        if (observed[valKey] != null) {
          item.appendChild(
            el('span', 'badge badge-xs badge-ghost font-mono', String(observed[valKey])),
          )
        }
        rows.appendChild(item)
      })
      if (!isBoolean && !declared) {
        var entry = el('div', 'nn-facet-item')
        var input = el('input', 'nn-facet-input')
        input.type = 'text'
        input.placeholder = 'value  (a|b is OR)'
        input.addEventListener('keydown', function (ev) {
          if (ev.key !== 'Enter') return
          ev.preventDefault()
          var v = String(input.value || '').trim()
          if (v) toggleFacet(fName, v, true)
          input.value = ''
        })
        entry.appendChild(input)
        rows.appendChild(entry)
      }
      return rows
    }

    // Builders for the 3 cascading scope facets (Blueprints, Models, Concepts)
    function buildBlueprintsDropdown() {
      var bpDisabled =
        activeBlueprints.length === 0 &&
        (Boolean(viewScope && viewScope.model) || allBlueprints.length <= 1)
      var wrap = el('div', 'nn-facet-dropdown')
      wrap.setAttribute('data-scope-facet', 'blueprint')

      var btnLabel =
        viewScope && viewScope.blueprint
          ? 'BP: ' + viewScope.blueprint
          : activeBlueprints.length === 1
            ? 'BP: ' +
              ((allBlueprints.find(function (b) {
                return b.name.toLowerCase() === activeBlueprints[0]
              }) || { name: activeBlueprints[0] }).name)
            : activeBlueprints.length > 1
              ? 'Blueprints (' + activeBlueprints.length + ')'
              : 'Blueprints' + (allBlueprints.length ? ' (' + allBlueprints.length + ')' : '')
      var btn = el(
        'button',
        'nn-facet-btn nn-scope-crumb' + (activeBlueprints.length > 0 ? ' active' : ''),
      )
      btn.setAttribute('type', 'button')
      if (bpDisabled) {
        btn.setAttribute('aria-disabled', 'true')
        btn.title =
          viewScope && viewScope.model
            ? 'Scoped to current model blueprint'
            : 'Single blueprint in this view'
      }
      var icon = iconSvg('box', 14) || iconSvg('layers', 14)
      btn.innerHTML =
        icon + '<span>' + escapeHtml(btnLabel) + '</span>' + caretSvg()

      var menu = el('div', 'nn-facet-menu')
      var contentBps = allBlueprints.filter(function (b) {
        return !b.isStructure
      })
      var structBps = allBlueprints.filter(function (b) {
        return b.isStructure
      })
      var showGroups = contentBps.length > 0 && structBps.length > 0

      function appendBpItems(list) {
        list.forEach(function (bp) {
          var item = el('label', 'nn-facet-item')
          var cb = el('input', 'nn-facet-checkbox')
          cb.type = 'checkbox'
          cb.setAttribute('data-facet-value', bp.name)
          cb.checked = activeBlueprints.indexOf(bp.name.toLowerCase()) !== -1
          cb.addEventListener('change', function () {
            toggleFacet('blueprint', bp.name, cb.checked, true)
          })
          var count = eligibleBlueprints.filter(function (entry) {
            if (!entry) return false
            var ebp = String(entry.blueprint || '').toLowerCase()
            if (ebp) return ebp === bp.name.toLowerCase()
            var mid = String(entry.modelId || entry.modelFile || '').toLowerCase()
            return !!(mid && bp.modelIds[mid])
          }).length
          item.appendChild(cb)
          item.appendChild(el('span', 'flex-1 truncate font-medium text-slate-700', bp.name))
          item.appendChild(el('span', 'badge badge-xs badge-ghost font-mono', String(count)))
          menu.appendChild(item)
        })
      }

      if (showGroups) {
        menu.appendChild(el('div', 'nn-facet-group-header', 'Content'))
        appendBpItems(contentBps)
        menu.appendChild(el('div', 'nn-facet-group-header', 'Core / Structure'))
        appendBpItems(structBps)
      } else {
        appendBpItems(allBlueprints)
      }

      btn.addEventListener('click', function (e) {
        e.stopPropagation()
        if (btn.getAttribute('aria-disabled') === 'true') return
        openFacetMenu(menu)
      })

      wrap.appendChild(btn)
      if (activeBlueprints.length > 0) {
        wrap.appendChild(
          makeSiblingClearBtn('Clear blueprints filter', function () {
            clearFacet('blueprint')
          }),
        )
      }
      wrap.appendChild(menu)
      return wrap
    }

    function buildModelsDropdown() {
      var isNavScoped = Boolean(
        viewScope && viewScope.model && viewScope.onNavigate && viewScope.onNavigate.model,
      )
      var modDisabled =
        !isNavScoped && activeModels.length === 0 && scopedModels.length <= 1
      var wrap = el('div', 'nn-facet-dropdown')
      wrap.setAttribute('data-scope-facet', 'model')
      var mIcon = iconSvg('file-text', 14)

      var menu = el('div', 'nn-facet-menu')

      function appendModelRows(container, list) {
        var split = classifyModels(list)
        var hasMultipleBuckets =
          (split.content.length > 0 ? 1 : 0) +
            (split.collections.length > 0 ? 1 : 0) +
            (split.records.length > 0 ? 1 : 0) >
          1

        function makeModelItem(m) {
          var mId = String(m.id || m.filePath || '')
          var mTitle = String(m.title || m.filePath || m.id || '')
          if (isNavScoped) {
            var navItem = el(
              'button',
              'nn-facet-item w-full text-left' +
                (String(viewScope.model) === mId ? ' font-bold bg-slate-50' : ''),
            )
            navItem.type = 'button'
            navItem.setAttribute('data-model-title', mTitle.toLowerCase())
            navItem.appendChild(el('span', 'flex-1 truncate font-medium text-slate-700', mTitle))
            navItem.addEventListener('click', function (e) {
              e.stopPropagation()
              menu.classList.remove('open')
              viewScope.onNavigate.model(mId)
            })
            return navItem
          }
          var item = el('label', 'nn-facet-item')
          item.setAttribute('data-model-title', mTitle.toLowerCase())
          var cb = el('input', 'nn-facet-checkbox')
          cb.type = 'checkbox'
          cb.setAttribute('data-facet-value', mId)
          var mMatchKey = mId.toLowerCase()
          cb.checked = activeModels.some(function (am) {
            return (
              am === mMatchKey ||
              (m.filePath && am === m.filePath.toLowerCase()) ||
              (m.id && am === m.id.toLowerCase())
            )
          })
          cb.addEventListener('change', function () {
            toggleFacet('model', mId, cb.checked, true)
          })
          var mUnit =
            UI && typeof UI.Ku === 'function'
              ? UI.Ku('document', { id: mId || mTitle, label: mTitle }, { doc: doc })
              : el('span', 'flex-1 truncate font-medium text-slate-700', mTitle)
          var cntBadge = el(
            'span',
            'badge badge-xs badge-ghost font-mono',
            String(
              eligibleModels.filter(function (entry) {
                return String(entry.modelId || '') === mId
              }).length,
            ),
          )
          item.appendChild(cb)
          item.appendChild(mUnit)
          item.appendChild(cntBadge)
          return item
        }

        function appendGroupedByCollection(items, fallbackHeader) {
          var byKey = {}
          var order = []
          items.forEach(function (m) {
            var key = collectionKeyOf(m)
            if (!byKey[key]) {
              byKey[key] = []
              order.push(key)
            }
            byKey[key].push(m)
          })
          order.forEach(function (key) {
            var members = byKey[key]
            var first = members[0]
            var conceptLabel = (first && first.storage && first.storage.concept) || ''
            var bpLabel = modelBpOf(first)
            var headerText = conceptLabel
              ? (bpLabel ? bpLabel + ' \u00b7 ' : '') + conceptLabel + ' (' + members.length + ')'
              : fallbackHeader
            if (headerText) {
              var hdr = el('div', 'nn-facet-group-header', headerText)
              hdr.setAttribute('data-collection-group', conceptLabel || key)
              container.appendChild(hdr)
            }
            members.forEach(function (m) {
              container.appendChild(makeModelItem(m))
            })
          })
        }

        if (split.content.length) {
          if (hasMultipleBuckets) container.appendChild(el('div', 'nn-facet-group-header', 'Content'))
          split.content.forEach(function (m) {
            container.appendChild(makeModelItem(m))
          })
        }
        if (split.collections.length) {
          appendGroupedByCollection(split.collections, 'Collections')
        }
        if (split.records.length) {
          appendGroupedByCollection(split.records, hasMultipleBuckets ? 'Records' : '')
        }
      }

      var listForMenu = isNavScoped ? models : scopedModels
      if (isNavScoped) {
        var allOpt = el('button', 'nn-facet-item w-full text-left font-medium text-slate-600')
        allOpt.type = 'button'
        allOpt.textContent = 'All models (Domain)'
        allOpt.addEventListener('click', function (e) {
          e.stopPropagation()
          menu.classList.remove('open')
          viewScope.onNavigate.model('')
        })
        menu.appendChild(allOpt)
      }
      if (listForMenu.length > 12) {
        var sWrap = el('div', 'nn-facet-search-wrap')
        var sInput = UI.SearchInput(
          {
            placeholder: 'Filter models\u2026',
            onInput: function (value) {
              var needle = value.trim().toLowerCase()
              menu.querySelectorAll('[data-model-title]').forEach(function (row) {
                var title = row.getAttribute('data-model-title') || ''
                row.style.display = !needle || title.indexOf(needle) !== -1 ? '' : 'none'
              })
            },
          },
          { doc: doc },
        )
        sInput.addEventListener('click', function (e) {
          e.stopPropagation()
        })
        sWrap.appendChild(sInput)
        menu.appendChild(sWrap)
      }
      appendModelRows(menu, listForMenu)

      if (isNavScoped) {
        var activeModObj = models.find(function (m) {
          return String(m.id || m.filePath || '') === String(viewScope.model)
        })
        var split = el('div', 'nn-scope-split')
        var mainBtn = el('button', 'nn-facet-btn nn-scope-crumb nn-scope-split-main active')
        mainBtn.type = 'button'
        mainBtn.innerHTML =
          mIcon +
          '<span>' +
          escapeHtml((activeModObj && (activeModObj.title || activeModObj.id)) || viewScope.model) +
          '</span>'
        mainBtn.addEventListener('click', function (e) {
          e.stopPropagation()
          viewScope.onNavigate.model(String(viewScope.model))
        })
        var caretBtn = el('button', 'nn-facet-btn nn-scope-crumb nn-scope-split-caret active')
        caretBtn.type = 'button'
        caretBtn.setAttribute('aria-label', 'Switch model')
        caretBtn.innerHTML = caretSvg()
        caretBtn.addEventListener('click', function (e) {
          e.stopPropagation()
          openFacetMenu(menu)
        })
        split.appendChild(mainBtn)
        split.appendChild(caretBtn)
        wrap.appendChild(split)
        wrap.appendChild(menu)
        return wrap
      }

      var mBtn = el(
        'button',
        'nn-facet-btn nn-scope-crumb' + (activeModels.length > 0 ? ' active' : ''),
      )
      mBtn.setAttribute('type', 'button')
      if (modDisabled) {
        mBtn.setAttribute('aria-disabled', 'true')
        mBtn.title = 'Single model in this view'
      }
      var mLabel =
        activeModels.length === 1
          ? ((scopedModels.find(function (m) {
              var id = String(m.id || m.filePath || '').toLowerCase()
              return id === activeModels[0]
            }) || { title: activeModels[0] }).title)
          : activeModels.length > 1
            ? 'Models (' + activeModels.length + ')'
            : 'Models'
      mBtn.innerHTML = mIcon + '<span>' + escapeHtml(mLabel) + '</span>' + caretSvg()

      mBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        if (mBtn.getAttribute('aria-disabled') === 'true') return
        openFacetMenu(menu)
      })
      wrap.appendChild(mBtn)
      if (activeModels.length > 0) {
        wrap.appendChild(
          makeSiblingClearBtn('Clear models filter', function () {
            clearFacet('model')
          }),
        )
      }
      wrap.appendChild(menu)
      return wrap
    }

    function buildConceptsDropdown() {
      var isNavScoped = Boolean(
        viewScope && viewScope.concept && viewScope.onNavigate && viewScope.onNavigate.concept,
      )
      var conDisabled =
        !isNavScoped && activeConcepts.length === 0 && allConcepts.length <= 1
      var wrap = el('div', 'nn-facet-dropdown')
      wrap.setAttribute('data-scope-facet', 'concept')
      var cIcon = iconSvg('layers', 14)
      var menu = el('div', 'nn-facet-menu')

      if (isNavScoped) {
        var allOpt = el('button', 'nn-facet-item w-full text-left font-medium text-slate-600')
        allOpt.type = 'button'
        allOpt.textContent = 'All concepts in model'
        allOpt.addEventListener('click', function (e) {
          e.stopPropagation()
          menu.classList.remove('open')
          viewScope.onNavigate.concept('')
        })
        menu.appendChild(allOpt)
        var siblingConcepts = []
        var activeModelObj = models.find(function (m) {
          return String(m.id || '') === String(viewScope.model || '')
        })
        if (activeModelObj) {
          ;(activeModelObj.declaredConcepts || activeModelObj.conceptNames || []).forEach(
            function (cn) {
              if (cn && siblingConcepts.indexOf(cn) === -1) siblingConcepts.push(cn)
            },
          )
        }
        allElements.forEach(function (e) {
          if (
            e &&
            e.concept &&
            String(e.modelId || '') === String(viewScope.model || '') &&
            siblingConcepts.indexOf(e.concept) === -1
          ) {
            siblingConcepts.push(e.concept)
          }
        })
        siblingConcepts.sort().forEach(function (cName) {
          var navItem = el(
            'button',
            'nn-facet-item w-full text-left' +
              (cName === viewScope.concept ? ' font-bold bg-slate-50' : ''),
          )
          navItem.type = 'button'
          navItem.textContent = cName
          navItem.addEventListener('click', function (e) {
            e.stopPropagation()
            menu.classList.remove('open')
            viewScope.onNavigate.concept(cName)
          })
          menu.appendChild(navItem)
        })

        var split = el('div', 'nn-scope-split')
        var mainBtn = el('button', 'nn-facet-btn nn-scope-crumb nn-scope-split-main active')
        mainBtn.type = 'button'
        mainBtn.innerHTML = cIcon + '<span>' + escapeHtml(viewScope.concept) + '</span>'
        mainBtn.addEventListener('click', function (e) {
          e.stopPropagation()
          viewScope.onNavigate.concept(viewScope.concept)
        })
        var caretBtn = el('button', 'nn-facet-btn nn-scope-crumb nn-scope-split-caret active')
        caretBtn.type = 'button'
        caretBtn.setAttribute('aria-label', 'Switch concept')
        caretBtn.innerHTML = caretSvg()
        caretBtn.addEventListener('click', function (e) {
          e.stopPropagation()
          openFacetMenu(menu)
        })
        split.appendChild(mainBtn)
        split.appendChild(caretBtn)
        wrap.appendChild(split)
        wrap.appendChild(menu)
        return wrap
      }

      allConcepts.forEach(function (c) {
        var item = el('label', 'nn-facet-item')
        item.setAttribute('data-concept', c.name)
        var cb = el('input', 'nn-facet-checkbox')
        cb.type = 'checkbox'
        cb.setAttribute('data-facet-value', c.name)
        cb.checked = activeConcepts.indexOf(c.name.toLowerCase()) !== -1
        cb.addEventListener('change', function () {
          toggleFacet('concept', c.name, cb.checked)
        })
        var cMetaFacet = conceptMetaOf(
          (state && state.schema && state.schema.concepts) || (state && state.concepts),
          c.name,
        )
        var cUnit =
          UI && typeof UI.Ku === 'function'
            ? UI.Ku(
                'section',
                {
                  model: filterModelId,
                  concept: c.name,
                  label: c.name,
                  index: cMetaFacet.index,
                  color: cMetaFacet.color,
                },
                { doc: doc },
              )
            : el('span', 'flex-1 truncate font-medium text-slate-700', c.name)
        var cntBadge = el('span', 'badge badge-xs badge-ghost font-mono', String(c.count))
        item.appendChild(cb)
        item.appendChild(cUnit)
        item.appendChild(cntBadge)
        menu.appendChild(item)
      })

      var cBtn = el(
        'button',
        'nn-facet-btn nn-scope-crumb' + (activeConcepts.length > 0 ? ' active' : ''),
      )
      cBtn.setAttribute('type', 'button')
      if (conDisabled) {
        cBtn.setAttribute('aria-disabled', 'true')
        cBtn.title = allConcepts.length <= 1 ? 'Single concept in this view' : ''
      }
      var cLabel =
        activeConcepts.length === 1
          ? ((allConcepts.find(function (c) {
              return c.name.toLowerCase() === activeConcepts[0]
            }) || { name: typedConcepts[activeConcepts[0]] || activeConcepts[0] }).name)
          : activeConcepts.length > 1
            ? 'Concepts (' + activeConcepts.length + ')'
            : 'Concepts'
      cBtn.innerHTML = cIcon + '<span>' + escapeHtml(cLabel) + '</span>' + caretSvg()

      cBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        if (cBtn.getAttribute('aria-disabled') === 'true') return
        openFacetMenu(menu)
      })
      wrap.appendChild(cBtn)
      if (activeConcepts.length > 0) {
        wrap.appendChild(
          makeSiblingClearBtn('Clear concepts filter', function () {
            clearFacet('concept')
          }),
        )
      }
      wrap.appendChild(menu)
      return wrap
    }

    function buildSortDropdown() {
      var isSorted = Boolean(sortState && sortState.key)
      if (!sortable && !isSorted) return null
      if (!elements.length || typeof onSortChange !== 'function') return null

      var sWrap = el('div', 'nn-facet-dropdown nn-sort-dropdown')
      var sBtn = el('button', 'nn-facet-btn nn-icon-btn' + (isSorted ? ' active' : ''))
      sBtn.setAttribute('type', 'button')
      if (!named.facetsHost) sBtn.id = 'nn-sort-btn'

      var sortIconName = !isSorted
        ? 'arrow-up-down'
        : sortState.dir === 'desc'
          ? 'arrow-down'
          : 'arrow-up'
      var sIcon = iconSvg(sortIconName, 14)
      var sLabel = isSorted
        ? 'Sort: ' + sortState.key + (sortState.dir === 'desc' ? ' \u2193' : ' \u2191')
        : 'Sort'
      sBtn.setAttribute('aria-label', sLabel)
      sBtn.setAttribute('title', sLabel)
      sBtn.innerHTML =
        sIcon +
        '<span class="' +
        (sIcon ? 'nn-sr-only' : '') +
        '">' +
        escapeHtml(sLabel) +
        '</span>'

      var sMenu = el('div', 'nn-facet-menu nn-sort-menu')
      sMenu.style.right = '0'
      sMenu.style.left = 'auto'
      sMenu.style.minWidth = '220px'

      var dirHeader = el(
        'div',
        'text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2 pt-1 pb-1 border-b border-slate-100 flex items-center justify-between',
      )
      dirHeader.appendChild(el('span', null, 'Direction'))

      var dirGroup = el('div', 'inline-flex gap-1')
      var ascBtn = el(
        'button',
        'btn btn-xs ' +
          (!sortState || sortState.dir !== 'desc' ? 'btn-primary' : 'btn-ghost text-slate-500'),
        '\u2191 Asc',
      )
      ascBtn.setAttribute('type', 'button')
      ascBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        onSortChange(sortState && sortState.key ? sortState.key : 'name', 'asc')
      })

      var descBtn = el(
        'button',
        'btn btn-xs ' +
          (sortState && sortState.dir === 'desc' ? 'btn-primary' : 'btn-ghost text-slate-500'),
        '\u2193 Desc',
      )
      descBtn.setAttribute('type', 'button')
      descBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        onSortChange(sortState && sortState.key ? sortState.key : 'name', 'desc')
      })

      dirGroup.appendChild(ascBtn)
      dirGroup.appendChild(descBtn)
      dirHeader.appendChild(dirGroup)
      sMenu.appendChild(dirHeader)

      sMenu.appendChild(
        el(
          'div',
          'text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2 pt-2 pb-1 border-b border-slate-100',
          'Sort By Field',
        ),
      )

      var baseSortOptions = [
        { key: '', label: 'Default (Document order)' },
        { key: 'name', label: 'Name' },
        { key: 'concept', label: 'Concept' },
        { key: 'tags', label: 'Tags' },
      ]
      var sortFields = fieldNames.filter(function (fn) {
        return fn !== 'name' && fn !== 'concept' && fn !== 'tags'
      })
      var allSortOptions = baseSortOptions.concat(
        sortFields.map(function (fn) {
          return { key: fn, label: fn }
        }),
      )

      allSortOptions.forEach(function (opt) {
        var item = el('button', 'nn-facet-item w-full text-left flex items-center justify-between')
        item.setAttribute('type', 'button')
        var isCurrent =
          (sortState && sortState.key === opt.key) ||
          ((!sortState || !sortState.key) && opt.key === '')
        if (isCurrent) item.classList.add('bg-slate-50', 'font-bold')

        item.appendChild(
          el(
            'span',
            'flex-1 truncate ' + (isCurrent ? 'text-primary font-bold' : 'text-slate-700'),
            opt.label,
          ),
        )
        if (isCurrent && opt.key !== '') {
          item.appendChild(
            el(
              'span',
              'text-xs text-primary font-bold ml-1',
              sortState.dir === 'desc' ? '\u2193' : '\u2191',
            ),
          )
        }
        item.addEventListener('click', function (e) {
          e.stopPropagation()
          sMenu.classList.remove('open')
          if (opt.key === '') {
            onSortChange(null)
          } else {
            var newDir =
              sortState && sortState.key === opt.key && sortState.dir === 'asc'
                ? 'desc'
                : sortState && sortState.dir
                  ? sortState.dir
                  : 'asc'
            onSortChange(opt.key, newDir)
          }
        })
        sMenu.appendChild(item)
      })

      sBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        openFacetMenu(sMenu)
      })
      sWrap.appendChild(sBtn)
      if (isSorted) {
        sWrap.appendChild(
          makeSiblingClearBtn('Clear sorting', function () {
            onSortChange(null)
          }),
        )
      }
      sWrap.appendChild(sMenu)
      return sWrap
    }

    function buildCopyLinkButton() {
      var copyLink = el('button', 'nn-facet-btn nn-icon-btn')
      copyLink.type = 'button'
      copyLink.setAttribute('data-nn-filter-copy', 'true')
      copyLink.setAttribute('aria-label', 'Copy filtered link')
      copyLink.setAttribute('title', 'Copy filtered link')
      var linkIcon = iconSvg('link-2', 14)
      copyLink.innerHTML = linkIcon || '<span>Copy link</span>'
      copyLink.addEventListener('click', function () {
        var loc = doc.location
        if (!loc) return
        var tab = parseViewHash(loc.hash).tab || 'navigator'
        var sortUpdates =
          sortState && sortState.key ? { sort: sortState.key, dir: sortState.dir || 'asc' } : null
        var url =
          String(loc.href).split('#')[0] +
          buildViewHash(tab, activeQuery || '', loc.hash, sortUpdates)
        UI.copyText(url, doc).then(function (copied) {
          showToast(
            doc,
            copied ? 'Link copied.' : 'Could not copy link.',
            copied ? 'success' : 'error',
          )
        })
      })
      return copyLink
    }

    // Compute matched / total for X / Y badge and collapsed summary
    var totalCount = typeof named.totalCount === 'number' ? named.totalCount : elements.length
    var matchedCount =
      typeof named.matchedCount === 'number'
        ? named.matchedCount
        : activeQuery
          ? filterElements(elements, activeQuery, filterCtx).length
          : totalCount

    // Single-Line Command Bar: Scope breadcrumb (#nn-filter-scope) + Search + Filter Hub + Right utilities
    var toolbarZone = doc.querySelector ? doc.querySelector('.nn-filter-zone') : null
    if (scopeHost) {
      var trail = el('div', 'nn-scope-trail')
      trail.appendChild(buildBlueprintsDropdown())
      var sep1 = el('span', 'nn-scope-sep', '/')
      sep1.setAttribute('aria-hidden', 'true')
      trail.appendChild(sep1)
      trail.appendChild(buildModelsDropdown())
      var sep2 = el('span', 'nn-scope-sep', '/')
      sep2.setAttribute('aria-hidden', 'true')
      trail.appendChild(sep2)
      trail.appendChild(buildConceptsDropdown())
      scopeHost.appendChild(trail)

      var rightCluster = el('div', 'nn-scope-right')
      var countPill = el('span', 'nn-filter-count', matchedCount + ' / ' + totalCount)
      countPill.setAttribute('data-nn-filter-count', 'true')
      countPill.setAttribute('aria-live', 'polite')
      rightCluster.appendChild(countPill)

      var sortNode = buildSortDropdown()
      if (sortNode) rightCluster.appendChild(sortNode)

      rightCluster.appendChild(buildCopyLinkButton())

      if (summaryHost && toolbarZone) {
        var collapseBtn = el('button', 'nn-facet-btn nn-icon-btn nn-filter-collapse-btn')
        collapseBtn.type = 'button'
        collapseBtn.setAttribute('data-nn-filter-collapse', 'true')
        collapseBtn.setAttribute('aria-label', 'Collapse filter bar')
        collapseBtn.setAttribute('title', 'Collapse filter bar')
        collapseBtn.setAttribute('aria-expanded', 'true')
        collapseBtn.setAttribute('aria-controls', 'nn-filter-scope nn-filter-main-row')
        collapseBtn.innerHTML = iconSvg('chevron-up', 14) || '<span>Collapse</span>'
        collapseBtn.addEventListener('click', function () {
          closeHubMenu()
          writeFilterBarCollapsed(doc, true)
          toolbarZone.classList.add('is-collapsed')
          summaryHost.style.display = 'flex'
          var expandEl = summaryHost.querySelector('[data-nn-filter-expand]')
          if (expandEl && typeof expandEl.focus === 'function') expandEl.focus()
        })
        rightCluster.appendChild(collapseBtn)
      }
      scopeHost.appendChild(rightCluster)
    } else {
      // Legacy fallback for custom single-host callers or minimal DOM fixtures without #nn-filter-scope
      if (allBlueprints.length > 1) host.appendChild(buildBlueprintsDropdown())
      if (scopedModels.length > 1) host.appendChild(buildModelsDropdown())
      if (allConcepts.length > 0) host.appendChild(buildConceptsDropdown())
    }

    // Collapsed 1-line summary bar (#nn-filter-summary)
    if (summaryHost && toolbarZone) {
      var isCollapsed = readFilterBarCollapsed(doc)
      toolbarZone.classList.toggle('is-collapsed', isCollapsed)
      summaryHost.style.display = isCollapsed ? 'flex' : 'none'

      function summarizeLevel(keyLabel, scopeVal, activeList, resolveLabel) {
        if (scopeVal) return { label: keyLabel, text: resolveLabel(scopeVal), active: true }
        if (!activeList.length) return { label: keyLabel, text: 'All', active: false }
        if (activeList.length === 1)
          return { label: keyLabel, text: resolveLabel(activeList[0]), active: true }
        return { label: keyLabel, text: activeList.length + ' selected', active: true }
      }

      var summaryLevels = [
        {
          facet: 'blueprint',
          info: summarizeLevel('BP', viewScope && viewScope.blueprint, activeBlueprints, function (v) {
            var hit = allBlueprints.find(function (b) {
              return b.name.toLowerCase() === String(v).toLowerCase()
            })
            return (hit && hit.name) || v
          }),
        },
        {
          facet: 'model',
          info: summarizeLevel('MOD', viewScope && viewScope.model, activeModels, function (v) {
            var hit = models.find(function (m) {
              return String(m.id || m.filePath || '').toLowerCase() === String(v).toLowerCase()
            })
            return (hit && (hit.title || hit.id)) || v
          }),
        },
        {
          facet: 'concept',
          info: summarizeLevel('CON', viewScope && viewScope.concept, activeConcepts, function (v) {
            var hit = allConcepts.find(function (c) {
              return c.name.toLowerCase() === String(v).toLowerCase()
            })
            return (hit && hit.name) || typedConcepts[String(v).toLowerCase()] || v
          }),
        },
      ]

      summaryLevels.forEach(function (lvl, idx) {
        if (idx > 0) {
          var sSep = el('span', 'nn-scope-sep', '/')
          sSep.setAttribute('aria-hidden', 'true')
          summaryHost.appendChild(sSep)
        }
        var chip = el('button', 'nn-summary-chip' + (lvl.info.active ? ' active' : ''))
        chip.type = 'button'
        chip.setAttribute('data-summary-facet', lvl.facet)
        chip.appendChild(el('span', 'nn-summary-chip-key', lvl.info.label))
        chip.appendChild(el('span', null, lvl.info.text))
        chip.addEventListener('click', function (e) {
          e.stopPropagation()
          writeFilterBarCollapsed(doc, false)
          toolbarZone.classList.remove('is-collapsed')
          summaryHost.style.display = 'none'
          var targetMenu =
            scopeHost &&
            scopeHost.querySelector('[data-scope-facet="' + lvl.facet + '"] .nn-facet-menu')
          var targetBtn =
            scopeHost &&
            scopeHost.querySelector('[data-scope-facet="' + lvl.facet + '"] .nn-facet-btn')
          if (targetMenu && (!targetBtn || targetBtn.getAttribute('aria-disabled') !== 'true')) {
            openFacetMenu(targetMenu)
          }
          if (targetBtn && typeof targetBtn.focus === 'function') targetBtn.focus()
        })
        summaryHost.appendChild(chip)
      })

      var nonScopeCount =
        parsed.textTokens.length +
        parsed.operators.filter(function (op) {
          return ['blueprint', 'model', 'file', 'concept'].indexOf(op.key) === -1
        }).length
      if (nonScopeCount > 0) {
        summaryHost.appendChild(
          el(
            'span',
            'nn-summary-extra',
            '+' + nonScopeCount + (nonScopeCount === 1 ? ' filter' : ' filters'),
          ),
        )
      }

      var sumRight = el('div', 'nn-scope-right')
      sumRight.appendChild(el('span', 'nn-filter-count', matchedCount + ' / ' + totalCount))
      if (activeQuery) {
        var sumClear = el('button', 'nn-facet-btn nn-icon-btn nn-icon-btn--danger')
        sumClear.type = 'button'
        sumClear.setAttribute('data-nn-filter-clear', 'true')
        sumClear.setAttribute('aria-label', 'Clear filters')
        sumClear.setAttribute('title', 'Clear filters')
        sumClear.innerHTML = iconSvg('rotate-ccw', 13) || '<span>Clear</span>'
        sumClear.addEventListener('click', function () {
          emitClearWithUndo()
        })
        sumRight.appendChild(sumClear)
      }
      var expandBtn = el('button', 'nn-facet-btn nn-icon-btn nn-filter-collapse-btn')
      expandBtn.type = 'button'
      expandBtn.setAttribute('data-nn-filter-expand', 'true')
      expandBtn.setAttribute('aria-label', 'Expand filter bar')
      expandBtn.setAttribute('title', 'Expand filter bar')
      expandBtn.setAttribute('aria-expanded', 'false')
      expandBtn.setAttribute('aria-controls', 'nn-filter-scope nn-filter-main-row')
      expandBtn.innerHTML = iconSvg('chevron-down', 14) || '<span>Expand</span>'
      expandBtn.addEventListener('click', function () {
        writeFilterBarCollapsed(doc, false)
        toolbarZone.classList.remove('is-collapsed')
        summaryHost.style.display = 'none'
        var colEl = scopeHost && scopeHost.querySelector('[data-nn-filter-collapse]')
        if (colEl && typeof colEl.focus === 'function') colEl.focus()
      })
      sumRight.appendChild(expandBtn)
      summaryHost.appendChild(sumRight)
    }

    // Collect non-scope facets and quick toggles for Filter Hub Popover (or legacy flat host)
    var hubFacetNodes = []
    var hubQuickNodes = []
    var facetMount = scopeHost ? null : host

    // Model scope: content vs structure is an ordinary `scope:` query token (the exporter
    // stamps `element.scope`), so here it is just another filter control in the hub: it
    // composes with every facet, shows as an active pill, persists in the link and clears
    // with the rest. Shown only when the current universe really holds both natures.
    var hasContentScope = false
    var hasStructureScope = false
    elements.forEach(function (e) {
      if (!e) return
      if (e.scope === 'content') hasContentScope = true
      else if (e.scope === 'structure') hasStructureScope = true
    })
    var activeScopeValues = activeValuesInGroups(parsed.groups, 'scope')
    var activeScopeChoice =
      activeScopeValues.indexOf('content') !== -1 && activeScopeValues.indexOf('structure') === -1
        ? 'content'
        : activeScopeValues.indexOf('structure') !== -1 && activeScopeValues.indexOf('content') === -1
          ? 'structure'
          : 'all'
    function setModelScope(value) {
      var nextGroups = parsed.groups
        .filter(function (clause) {
          return !clause.some(function (atom) {
            return (
              atom &&
              atom.type === 'operator' &&
              String(atom.key || '').replace(/^[!-]/, '').toLowerCase() === 'scope'
            )
          })
        })
        .map(function (clause) {
          return clause.slice()
        })
      if (value === 'content' || value === 'structure') {
        nextGroups.push([
          {
            type: 'operator',
            key: 'scope',
            val: value,
            rawVal: value,
            raw: formatFacetToken('scope', value),
          },
        ])
      }
      emitQuery(serializeClauses(nextGroups))
    }
    var scopeSection = null
    if (hasContentScope && hasStructureScope) {
      scopeSection = el('div', 'nn-filter-hub-section')
      scopeSection.setAttribute('data-hub-section', 'model-scope')
      scopeSection.appendChild(el('div', 'nn-filter-hub-title', 'Model scope'))
      var scopeSegment = UI.Tabs(
        {
          variant: 'segmented',
          ariaLabel: 'Model scope',
          active: activeScopeChoice,
          items: [
            ['all', 'All'],
            ['content', 'Content'],
            ['structure', 'Structure'],
          ].map(function (pair) {
            return { id: pair[0], label: pair[1], attrs: { 'data-nn-scope-option': pair[0] } }
          }),
          onSelect: setModelScope,
        },
        { doc: doc },
      )
      scopeSegment.classList.add('nn-filter-scope-segment')
      // The strip sits in a popover: a click on it must not reach the outside-click closer.
      scopeSegment.addEventListener('click', function (e) {
        e.stopPropagation()
      })
      scopeSection.appendChild(scopeSegment)
    }

    // Row 2 (#nn-filter-facets): Tags popover, Fields (2-step), Promoted fields, Lifecycle, Review, Clear
    // 1. Dedicated Tags Popover (search + frequency-sorted chips + Any/All mode)
    var activeTags = []
    var activeTagsHasPipe = false
    parsed.operators.forEach(function (op) {
      if (op.key === 'tags') {
        if (String(op.val || '').indexOf('|') !== -1) activeTagsHasPipe = true
        splitPipeValues(op.rawVal || op.val).forEach(function (t) {
          var lt = t.toLowerCase()
          if (
            !activeTags.some(function (x) {
              return x.toLowerCase() === lt
            })
          ) {
            activeTags.push(t)
          }
        })
      }
    })
    var tagCounts = {}
    var eligibleTags = filterElements(elements, queryWithoutFacet('tags'), filterCtx)
    elements.forEach(function (e) {
      var raw = rawFieldValue(e, 'tags')
      var list = Array.isArray(raw) ? raw : raw ? [raw] : []
      list.forEach(function (t) {
        var s = String(t == null ? '' : t).trim()
        if (s && !Object.prototype.hasOwnProperty.call(tagCounts, s)) tagCounts[s] = 0
      })
    })
    eligibleTags.forEach(function (e) {
      var raw = rawFieldValue(e, 'tags')
      var list = Array.isArray(raw) ? raw : raw ? [raw] : []
      var seen = {}
      list.forEach(function (t) {
        var s = String(t == null ? '' : t).trim()
        if (!s || seen[s.toLowerCase()]) return
        seen[s.toLowerCase()] = true
        tagCounts[s] = (tagCounts[s] || 0) + 1
      })
    })
    var sortedTags = Object.keys(tagCounts)
      .map(function (t) {
        return { name: t, count: tagCounts[t] }
      })
      .sort(function (a, b) {
        return b.count - a.count || a.name.localeCompare(b.name)
      })

    if (sortedTags.length > 0 || activeTags.length > 0) {
      var tagsMode = activeTagsHasPipe
        ? 'or'
        : activeTags.length > 1
          ? 'and'
          : doc.__nnTagsMode || 'or'

      function rewriteTagsQuery(nextTags, mode) {
        doc.__nnTagsMode = mode
        var baseGroups = parsed.groups
          .map(function (group) {
            return group.filter(function (atom) {
              return !(atom.type === 'operator' && atom.key === 'tags')
            })
          })
          .filter(function (group) {
            return group.length > 0
          })
        if (nextTags.length > 0) {
          if (mode === 'or') {
            var pipeVal = nextTags.join('|')
            baseGroups.push([{ type: 'operator', key: 'tags', val: pipeVal.toLowerCase(), raw: formatFacetToken('tags', pipeVal) }])
          } else {
            nextTags.forEach(function (t) {
              baseGroups.push([{ type: 'operator', key: 'tags', val: t.toLowerCase(), raw: formatFacetToken('tags', t) }])
            })
          }
        }
        emitQuery(serializeClauses(baseGroups))
      }

      var tWrap = el('div', 'nn-facet-dropdown')
      tWrap.setAttribute('data-facet', 'tags')
      var tBtn = el('button', 'nn-facet-btn' + (activeTags.length > 0 ? ' active' : ''))
      tBtn.setAttribute('type', 'button')
      var tIcon = iconSvg('tag', 14)
      var tLabel = activeTags.length > 0 ? 'Tags (' + activeTags.length + ')' : 'Tags'
      tBtn.innerHTML = tIcon + '<span>' + escapeHtml(tLabel) + '</span>' + caretSvg()

      var tMenu = el('div', 'nn-facet-menu')
      tMenu.style.minWidth = '260px'
      tMenu.addEventListener('click', function (e) {
        e.stopPropagation()
      })

      function renderTagsPopoverBody() {
        tMenu.innerHTML = ''
        var tHead = el('div', 'nn-tags-popover-head')
        var tSearch = UI.SearchInput(
          {
            placeholder: 'Search tags\u2026',
            onInput: function (value) {
              var needle = value.trim().toLowerCase()
              chipGrid.querySelectorAll('[data-tag-chip]').forEach(function (chip) {
                var val = String(chip.getAttribute('data-tag-chip') || '').toLowerCase()
                chip.style.display = !needle || val.indexOf(needle) !== -1 ? '' : 'none'
              })
            },
          },
          { doc: doc },
        )
        tHead.appendChild(tSearch)

        var modeGroup = el('span', 'nn-op-toggle')
        modeGroup.setAttribute('role', 'group')
        modeGroup.setAttribute('aria-label', 'Tag match mode')
        ;[
          { id: 'or', label: 'Any' },
          { id: 'and', label: 'All' },
        ].forEach(function (m) {
          var mb = el('button', 'nn-op-btn' + (tagsMode === m.id ? ' active' : ''), m.label)
          mb.type = 'button'
          mb.setAttribute('data-tags-mode', m.id)
          mb.setAttribute('aria-pressed', tagsMode === m.id ? 'true' : 'false')
          mb.addEventListener('click', function (e) {
            e.stopPropagation()
            doc.__nnOpenFacet = 'tags'
            if (activeTags.length > 0) rewriteTagsQuery(activeTags, m.id)
            else {
              doc.__nnTagsMode = m.id
              modeGroup.querySelectorAll('.nn-op-btn').forEach(function (b) {
                var on = b.getAttribute('data-tags-mode') === m.id
                b.classList.toggle('active', on)
                b.setAttribute('aria-pressed', on ? 'true' : 'false')
              })
            }
          })
          modeGroup.appendChild(mb)
        })
        tHead.appendChild(modeGroup)
        tMenu.appendChild(tHead)

        var chipGrid = el('div', 'nn-tags-chip-grid')
        sortedTags.forEach(function (t) {
          var isOn = activeTags.some(function (at) {
            return at.toLowerCase() === t.name.toLowerCase()
          })
          var chip = el('button', 'nn-tag-chip' + (isOn ? ' active' : ''))
          chip.type = 'button'
          chip.setAttribute('data-tag-chip', t.name)
          chip.setAttribute('aria-pressed', isOn ? 'true' : 'false')
          chip.appendChild(el('span', null, '#' + t.name))
          chip.appendChild(el('span', 'badge badge-xs badge-ghost font-mono', String(t.count)))
          chip.addEventListener('click', function (e) {
            e.stopPropagation()
            doc.__nnOpenFacet = 'tags'
            var next = isOn
              ? activeTags.filter(function (at) {
                  return at.toLowerCase() !== t.name.toLowerCase()
                })
              : activeTags.concat([t.name])
            rewriteTagsQuery(next, doc.__nnTagsMode || tagsMode)
          })
          chipGrid.appendChild(chip)
        })
        tMenu.appendChild(chipGrid)
      }

      if (doc.__nnOpenFacet === 'tags') {
        renderTagsPopoverBody()
        tMenu.classList.add('open')
      }

      tBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        var willOpen = !tMenu.classList.contains('open')
        doc.querySelectorAll('.nn-facet-menu').forEach(function (menu) {
          menu.classList.remove('open')
        })
        if (willOpen) {
          doc.__nnOpenFacet = 'tags'
          if (scopeHost) doc.__nnFilterHubOpen = true
          renderTagsPopoverBody()
          tMenu.classList.add('open')
        } else {
          doc.__nnOpenFacet = null
        }
      })
      tWrap.appendChild(tBtn)
      if (activeTags.length > 0) {
        tWrap.appendChild(
          makeSiblingClearBtn('Clear tags filter', function () {
            clearFacet('tags')
          }),
        )
      }
      tWrap.appendChild(tMenu)
      if (facetMount) facetMount.appendChild(tWrap)
      else hubFacetNodes.push(tWrap)
    }

    // 2. Fields Dropdown — TWO-STEP with Has any value / Is empty + Reference resolution
    if (fieldNames.length > 0) {
      var activeFieldCount = 0
      parsed.operators.forEach(function (op) {
        var normKey = op.key.replace(/^[!-]/, '').toLowerCase()
        if (normKey === 'has' || normKey === 'field') {
          activeFieldCount++
          return
        }
        if (
          fieldCounts[normKey] ||
          fieldNames.some(function (fn) {
            return fn.toLowerCase() === normKey
          })
        ) {
          activeFieldCount++
        }
      })

      var fWrap = el('div', 'nn-facet-dropdown')
      fWrap.setAttribute('data-facet', 'fields')
      var fBtn = el('button', 'nn-facet-btn' + (activeFieldCount > 0 ? ' active' : ''))
      fBtn.setAttribute('type', 'button')
      var fIcon = iconSvg('sliders-horizontal', 14) || iconSvg('sliders', 14) || iconSvg('tag', 14)
      var fLabel = activeFieldCount > 0 ? 'Fields (' + activeFieldCount + ')' : 'Fields'
      fBtn.innerHTML = fIcon + '<span>' + escapeHtml(fLabel) + '</span>' + caretSvg()

      var fMenu = el('div', 'nn-facet-menu')
      fMenu.style.minWidth = '240px'

      function renderFieldStep(fName) {
        fMenu.innerHTML = ''
        var back = el('button', 'nn-facet-back', '\u2190 Fields')
        back.setAttribute('type', 'button')
        back.addEventListener('click', function (ev) {
          ev.stopPropagation()
          renderFieldList()
        })
        fMenu.appendChild(back)
        fMenu.appendChild(
          el(
            'div',
            'text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2 pt-1 pb-1 border-b border-slate-100',
            fName,
          ),
        )
        fMenu.appendChild(fieldValueRows(fName))
      }

      function renderFieldList() {
        fMenu.innerHTML = ''
        fieldNames.forEach(function (fName) {
          var item = el('button', 'nn-facet-item')
          item.setAttribute('type', 'button')
          item.appendChild(el('span', 'flex-1 truncate font-medium text-slate-700', fName))
          item.appendChild(
            el('span', 'badge badge-xs badge-ghost font-mono', String(fieldCounts[fName] || 0)),
          )
          item.addEventListener('click', function (ev) {
            ev.stopPropagation()
            renderFieldStep(fName)
          })
          fMenu.appendChild(item)
        })
      }

      renderFieldList()

      fBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        var isOpen = fMenu.classList.contains('open')
        doc.querySelectorAll('.nn-facet-menu').forEach(function (menu) {
          menu.classList.remove('open')
        })
        if (!isOpen) {
          if (scopeHost) doc.__nnFilterHubOpen = true
          renderFieldList()
          fMenu.classList.add('open')
        }
      })

      fWrap.appendChild(fBtn)
      if (activeFieldCount > 0) {
        fWrap.appendChild(
          makeSiblingClearBtn('Clear fields filter', function () {
            clearMatching(function (key) {
              return (
                key === 'has' ||
                key === 'field' ||
                fieldNames.some(function (name) {
                  return name.toLowerCase() === key
                })
              )
            })
          }),
        )
      }
      fWrap.appendChild(fMenu)
      if (facetMount) facetMount.appendChild(fWrap)
      else hubFacetNodes.push(fWrap)
    }

    // 3. Promoted fields (`promote: [...]` from ctx.filter.configure)
    promotedFields.forEach(function (pName) {
      var pKey = String(pName || '').trim()
      if (!pKey) return
      var lKey = pKey.toLowerCase()
      var hasField =
        fieldCounts[pKey] > 0 ||
        Boolean(declaredFieldDef(pKey)) ||
        parsed.operators.some(function (op) {
          return op.key.replace(/^[!-]/, '').toLowerCase() === lKey
        })
      if (!hasField) return
      var pActiveCount = parsed.operators.filter(function (op) {
        var k = op.key.replace(/^[!-]/, '').toLowerCase()
        return k === lKey || ((k === 'has' || k === 'field') && String(op.val || '').toLowerCase().indexOf(lKey) === 0)
      }).length
      var pWrap = el('div', 'nn-facet-dropdown')
      pWrap.setAttribute('data-promoted-field', pKey)
      var pBtn = el('button', 'nn-facet-btn' + (pActiveCount > 0 ? ' active' : ''))
      pBtn.type = 'button'
      pBtn.innerHTML =
        iconSvg('sliders', 14) +
        '<span>' +
        escapeHtml(pActiveCount > 0 ? pKey + ' (' + pActiveCount + ')' : pKey) +
        '</span>' +
        caretSvg()
      var pMenu = el('div', 'nn-facet-menu')
      pMenu.style.minWidth = '220px'
      pMenu.appendChild(fieldValueRows(pKey))
      pBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        openFacetMenu(pMenu)
      })
      pWrap.appendChild(pBtn)
      pWrap.appendChild(pMenu)
      if (facetMount) facetMount.appendChild(pWrap)
      else hubFacetNodes.push(pWrap)
    })

    // View structure is a layout lens, not a content filter: render it as its
    // own sibling `View` button beside `Filter` while persisting `g=` in the URL.
    var hierarchyConfig = named.hierarchy && typeof named.hierarchy === 'object' ? named.hierarchy : null
    var hierarchyAxes = hierarchyConfig && Array.isArray(hierarchyConfig.axes) ? hierarchyConfig.axes : []
    var viewControlNode = null
    if (hierarchyAxes.length) {
      var currentHashState = parseViewHash(doc.location ? doc.location.hash : '')
      var selectedAxis = currentHashState.hasG
        ? currentHashState.g
        : hierarchyConfig.value != null
          ? String(hierarchyConfig.value)
          : ''
      var selectedAxisObj =
        hierarchyAxes.find(function (axis) {
          return axis && String(axis.id) === selectedAxis
        }) || null
      var viewWrap = el('div', 'nn-facet-dropdown nn-view-facet')
      viewWrap.setAttribute('data-facet', 'view')
      viewWrap.setAttribute('data-nn-view-control', 'true')
      var viewBtn = el('button', 'nn-facet-btn nn-view-btn' + (selectedAxisObj ? ' active' : ''))
      viewBtn.type = 'button'
      viewBtn.setAttribute('data-nn-view-btn', 'true')
      viewBtn.setAttribute('aria-haspopup', 'menu')
      viewBtn.setAttribute('aria-expanded', 'false')
      viewBtn.innerHTML =
        (iconSvg('layers', 14) || iconSvg('sliders', 14)) +
        '<span>' +
        escapeHtml(selectedAxisObj ? 'View: ' + (selectedAxisObj.shortLabel || selectedAxisObj.id) : 'View') +
        '</span>' +
        caretSvg()
      var viewMenu = el('div', 'nn-facet-menu nn-view-menu')
      viewMenu.setAttribute('data-nn-view-menu', 'true')
      viewMenu.setAttribute('role', 'menu')
      viewMenu.setAttribute('aria-label', 'View structure')
      viewMenu.appendChild(el('div', 'nn-filter-hub-title nn-view-menu-title', 'Structure'))
      function applyAxisChoice(next) {
        viewMenu.classList.remove('open')
        viewBtn.setAttribute('aria-expanded', 'false')
        var location = doc.location
        if (location) {
          var parsedHash = parseViewHash(location.hash)
          var targetTab = parsedHash.tab || (named.activeTab ? String(named.activeTab) : '') || 'navigator'
          var nextHash = buildViewHash(targetTab, parsedHash.q, location.hash, { g: next })
          var history = doc.defaultView && doc.defaultView.history
          if (history && history.replaceState) {
            try { history.replaceState(null, '', nextHash || location.pathname + location.search) }
            catch (_) { location.hash = nextHash }
          } else {
            location.hash = nextHash
          }
        }
        if (typeof hierarchyConfig.onChange === 'function') {
          var chosen = hierarchyAxes.find(function (axis) { return String(axis.id) === next }) || null
          hierarchyConfig.onChange(next, chosen)
        }
        if (typeof named.onHierarchyChange === 'function') {
          named.onHierarchyChange(next)
        }
      }
      [{ id: '', label: 'Flat' }].concat(hierarchyAxes).forEach(function (axis) {
        if (!axis) return
        var axisId = String(axis.id || '')
        var isSelected = axisId === (selectedAxisObj ? String(selectedAxisObj.id) : '')
        var item = el('button', 'nn-facet-item nn-view-option' + (isSelected ? ' active' : ''))
        item.type = 'button'
        item.setAttribute('role', 'menuitemradio')
        item.setAttribute('aria-checked', isSelected ? 'true' : 'false')
        item.setAttribute('data-hierarchy-axis', axisId)
        item.appendChild(el('span', 'flex-1 truncate text-left font-medium', axis.label || axisId || 'Flat'))
        if (isSelected) item.appendChild(el('span', 'nn-view-check', '\u2713'))
        item.addEventListener('click', function (e) {
          e.stopPropagation()
          applyAxisChoice(axisId)
        })
        viewMenu.appendChild(item)
      })
      viewBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        var willOpen = !viewMenu.classList.contains('open')
        openFacetMenu(viewMenu)
        viewBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false')
      })
      viewWrap.appendChild(viewBtn)
      viewWrap.appendChild(viewMenu)
      viewControlNode = viewWrap
    }

    // 4. Contextual Lifecycle toggle (`Active only` -> explicit `is:active`, OFF by default)
    var hasTerminalLifecycle =
      elements.some(function (e) {
        return !!(e && e.lifecycle && e.lifecycle.terminal === true)
      }) ||
      models.some(function (m) {
        return !!(m && m.lifecycle && m.lifecycle.terminal === true)
      })
    var activeOnlyOn = parsed.operators.some(function (op) {
      return op.key === 'is' && String(op.val || '').toLowerCase() === 'active'
    })
    var closedOnlyOn = parsed.operators.some(function (op) {
      return op.key === 'is' && String(op.val || '').toLowerCase() === 'closed'
    })
    if (hasTerminalLifecycle || activeOnlyOn || closedOnlyOn) {
      var lcBtn = el('button', 'nn-filter-toggle' + (activeOnlyOn ? ' active' : ''))
      lcBtn.type = 'button'
      lcBtn.setAttribute('data-nn-lifecycle-toggle', 'true')
      lcBtn.setAttribute('aria-pressed', activeOnlyOn ? 'true' : 'false')
      lcBtn.innerHTML = iconSvg('check-circle-2', 13) + '<span>Active only</span>'
      lcBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        if (activeOnlyOn) {
          toggleFacet('is', 'active', false)
        } else {
          var withoutClosed = stripOperatorValue(parsed.groups, 'is', 'closed')
          withoutClosed.push([{ type: 'operator', key: 'is', val: 'active', raw: 'is:active' }])
          emitQuery(serializeClauses(withoutClosed))
        }
      })
      if (facetMount) facetMount.appendChild(lcBtn)
      else hubQuickNodes.push(lcBtn)
    }

    // 5. Contextual Review control (`is:draft`, `is:reviewed`, `is:changed`)
    var draftsById = (filterCtx && filterCtx.draftsById) || {}
    var reviewedMap = (filterCtx && filterCtx.reviewed) || {}
    var draftElementCount = elements.filter(function (e) {
      return !!(e && draftsById[e.id])
    }).length
    var reviewedElementCount = elements.filter(function (e) {
      return !!(e && reviewedMap[e.id])
    }).length
    var activeReviewVals = parsed.operators
      .filter(function (op) {
        return (
          op.key === 'is' &&
          ['draft', 'reviewed', 'changed'].indexOf(String(op.val || '').toLowerCase()) !== -1
        )
      })
      .map(function (op) {
        return String(op.val).toLowerCase()
      })
    if (draftElementCount > 0 || reviewedElementCount > 0 || activeReviewVals.length > 0) {
      var rWrap = el('div', 'nn-facet-dropdown')
      rWrap.setAttribute('data-facet', 'review')
      var rBtn = el('button', 'nn-facet-btn' + (activeReviewVals.length > 0 ? ' active' : ''))
      rBtn.type = 'button'
      var rLabel =
        activeReviewVals.length > 0
          ? 'Review (' + activeReviewVals.length + ')'
          : draftElementCount > 0
            ? 'Drafts (' + draftElementCount + ')'
            : 'Review'
      rBtn.innerHTML = iconSvg('pen-line', 14) + '<span>' + escapeHtml(rLabel) + '</span>' + caretSvg()
      var rMenu = el('div', 'nn-facet-menu')
      ;[
        { val: 'draft', label: 'Drafts', count: draftElementCount },
        { val: 'reviewed', label: 'Reviewed', count: reviewedElementCount },
        { val: 'changed', label: 'Changed', count: null },
      ].forEach(function (opt) {
        var row = el('label', 'nn-facet-item')
        var cb = el('input', 'nn-facet-checkbox')
        cb.type = 'checkbox'
        cb.checked = activeReviewVals.indexOf(opt.val) !== -1
        cb.addEventListener('change', function () {
          toggleFacet('is', opt.val, cb.checked)
        })
        row.appendChild(cb)
        row.appendChild(el('span', 'flex-1 truncate font-medium text-slate-700', opt.label))
        if (opt.count !== null) {
          row.appendChild(el('span', 'badge badge-xs badge-ghost font-mono', String(opt.count)))
        }
        rMenu.appendChild(row)
      })
      rBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        openFacetMenu(rMenu)
      })
      rWrap.appendChild(rBtn)
      rWrap.appendChild(rMenu)
      if (facetMount) facetMount.appendChild(rWrap)
      else hubFacetNodes.push(rWrap)
    }

    // 6. My content toggle (#1637): visible only when the chosen reviewer is a
    // domaiNN user. On adds the clause `(steward:<me> OR author:<me>)` to the
    // query itself, so the active-pills row shows it like any other filter.
    var myUsername = chosenUsernameNow()
    var myOn = !!myUsername && queryHasMyContent(activeQuery || '', myUsername)
    var hiddenByMyContent = 0
    if (myOn) {
      var withoutMyQuery = withoutMyContent(activeQuery || '')
      var withoutMyCount = filterElements(elements, withoutMyQuery, filterCtx).length
      hiddenByMyContent = Math.max(0, withoutMyCount - matchedCount)
    }
    if (myUsername) {
      var myBtn = el('button', 'nn-filter-toggle' + (myOn ? ' active' : ''))
      myBtn.type = 'button'
      myBtn.setAttribute('data-nn-my-content-toggle', 'true')
      myBtn.setAttribute('aria-pressed', myOn ? 'true' : 'false')
      myBtn.innerHTML = iconSvg('user', 13) + '<span>My content</span>'
      myBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        var next = myOn
          ? withoutMyContent(activeQuery || '')
          : withMyContent(activeQuery || '', myUsername)
        emitQuery(next)
      })
      if (facetMount) facetMount.appendChild(myBtn)
      else hubQuickNodes.push(myBtn)
    }

    // Mount Filter Hub popover when running in the unified Single-Line Command Bar (#nn-filter-scope present)
    if (scopeHost && (hubFacetNodes.length > 0 || hubQuickNodes.length > 0 || scopeSection)) {
      var activeHubCount = parsed.operators.filter(function (op) {
        var nk = String(op.key || '').replace(/^[!-]/, '').toLowerCase()
        return ['blueprint', 'model', 'file', 'concept'].indexOf(nk) === -1
      }).length
      var hubShouldOpen = Boolean(doc.__nnFilterHubOpen || doc.__nnOpenFacet === 'tags')

      var hubWrap = el('div', 'nn-filter-hub')
      var hubBtn = el(
        'button',
        'nn-facet-btn nn-filter-hub-btn' + (activeHubCount > 0 ? ' active' : ''),
      )
      hubBtn.type = 'button'
      hubBtn.setAttribute('data-nn-filter-hub-btn', 'true')
      hubBtn.setAttribute('aria-haspopup', 'dialog')
      hubBtn.setAttribute('aria-expanded', hubShouldOpen ? 'true' : 'false')
      hubBtn.innerHTML =
        iconSvg('filter', 14) +
        '<span>Filter</span>' +
        (activeHubCount > 0
          ? '<span class="nn-filter-hub-count" data-nn-filter-hub-count="true">' +
            String(activeHubCount) +
            '</span>'
          : '')

      var hubMenu = el('div', 'nn-filter-hub-menu' + (hubShouldOpen ? ' open' : ''))
      hubMenu.setAttribute('data-nn-filter-hub-menu', 'true')
      hubMenu.setAttribute('role', 'dialog')
      hubMenu.setAttribute('aria-label', 'Filters')
      hubMenu.addEventListener('click', function (e) {
        e.stopPropagation()
      })

      if (scopeSection) {
        hubMenu.appendChild(scopeSection)
      }

      if (hubFacetNodes.length > 0) {
        var fSec = el('div', 'nn-filter-hub-section')
        fSec.setAttribute('data-hub-section', 'facets')
        fSec.appendChild(el('div', 'nn-filter-hub-title', 'Facets'))
        var fGrid = el('div', 'nn-filter-hub-facets')
        hubFacetNodes.forEach(function (n) {
          fGrid.appendChild(n)
        })
        fSec.appendChild(fGrid)
        hubMenu.appendChild(fSec)
      }

      if (hubQuickNodes.length > 0) {
        var qSec = el('div', 'nn-filter-hub-section')
        qSec.setAttribute('data-hub-section', 'quick')
        qSec.appendChild(el('div', 'nn-filter-hub-title', 'Quick filters'))
        var qRow = el('div', 'nn-filter-hub-quick')
        hubQuickNodes.forEach(function (n) {
          qRow.appendChild(n)
        })
        qSec.appendChild(qRow)
        hubMenu.appendChild(qSec)
      }

      if (activeQuery) {
        var hubFoot = el('div', 'nn-filter-hub-footer')
        var hubClear = el('button', 'nn-filter-hub-clear', 'Clear filters')
        hubClear.type = 'button'
        hubClear.setAttribute('data-nn-filter-clear', 'true')
        hubClear.addEventListener('click', function (e) {
          e.stopPropagation()
          closeHubMenu()
          emitClearWithUndo()
        })
        hubFoot.appendChild(hubClear)
        hubMenu.appendChild(hubFoot)
      }

      hubBtn.addEventListener('click', function (e) {
        e.stopPropagation()
        var willOpen = !hubMenu.classList.contains('open')
        doc.querySelectorAll('.nn-facet-menu').forEach(function (m) {
          m.classList.remove('open')
        })
        doc.querySelectorAll('[data-nn-view-btn="true"]').forEach(function (b) {
          b.setAttribute('aria-expanded', 'false')
        })
        doc.__nnOpenFacet = null
        doc.__nnFilterHubOpen = willOpen
        hubMenu.classList.toggle('open', willOpen)
        hubBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false')
      })

      hubWrap.appendChild(hubBtn)
      hubWrap.appendChild(hubMenu)
      host.appendChild(hubWrap)
    }
    if (viewControlNode) host.appendChild(viewControlNode)

    // Legacy fallback: if there is no Row 1 scopeHost, mount Clear, Sort & Copy link in facetsHost
    if (!scopeHost) {
      if (activeQuery) {
        var clearBtn = el(
          'button',
          'btn btn-ghost btn-xs text-xs text-slate-500 hover:text-error',
          'Clear filters',
        )
        clearBtn.setAttribute('type', 'button')
        clearBtn.setAttribute('data-nn-filter-clear', 'true')
        clearBtn.addEventListener('click', function () {
          emitClearWithUndo()
        })
        host.appendChild(clearBtn)
      }
      var fallbackSort = buildSortDropdown()
      if (fallbackSort) {
        fallbackSort.style.marginLeft = 'auto'
        host.appendChild(fallbackSort)
      }
      host.appendChild(buildCopyLinkButton())
    }

    // Banner for My content (#1637): always visible while the filter is on, with
    // the count of matches it removed and a one-click Show all.
    var oldMyBar = doc.getElementById ? doc.getElementById('nn-my-content-bar') : null
    if (oldMyBar && oldMyBar.parentNode) oldMyBar.parentNode.removeChild(oldMyBar)
    if (myOn) {
      var myBar = el('div', 'nn-my-content-bar')
      myBar.id = 'nn-my-content-bar'
      myBar.setAttribute('data-nn-my-content-bar', 'true')
      var myBanner = el('div', 'nn-my-content-banner')
      myBanner.setAttribute('data-nn-my-content-banner', 'true')
      myBanner.setAttribute('role', 'status')
      myBanner.appendChild(el('span', 'nn-my-content-banner-text', 'Showing only your content'))
      myBanner.appendChild(el('span', 'nn-my-content-sep', ' \u00b7 '))
      var myShowAll = el('button', 'nn-my-content-show-all', 'Show all')
      myShowAll.type = 'button'
      myShowAll.setAttribute('data-nn-my-content-show-all', 'true')
      myShowAll.addEventListener('click', function (e) {
        e.stopPropagation()
        emitQuery(withoutMyContent(activeQuery || ''))
      })
      myBanner.appendChild(myShowAll)
      myBar.appendChild(myBanner)
      var hiddenCount = el(
        'span',
        'nn-my-content-hidden',
        hiddenByMyContent +
          (hiddenByMyContent === 1 ? ' result hidden by My content' : ' results hidden by My content'),
      )
      hiddenCount.setAttribute('data-nn-my-content-hidden', 'true')
      hiddenCount.setAttribute('data-count', String(hiddenByMyContent))
      myBar.appendChild(hiddenCount)
      var myBarMount = toolbarZone || (host && host.parentNode) || doc.body
      if (myBarMount) myBarMount.appendChild(myBar)
    }

    // Row 3 (#nn-active-filters): Active Filter Pills grouped by Boolean Clause
    // A lone concept filter is already named by the scope crumb and by the search box; its
    // chip would be the third time. It stays when it matches nothing, to say so.
    var lone =
      !!scopeHost &&
      !named.activeHost &&
      parsed.operators.length === 1 &&
      !parsed.textTokens.length &&
      parsed.operators[0].key === 'concept' &&
      activeConcepts.length === 1 &&
      elements.some(function (e) {
        return String((e && e.concept) || '').toLowerCase() === activeConcepts[0]
      })
    if (activeHost && !lone && (parsed.operators.length > 0 || parsed.textTokens.length > 0)) {
      var schemaConcepts =
        (state && state.concepts && state.concepts.length
          ? state.concepts
          : state && state.schema && state.schema.concepts) ||
        allConcepts.map(function (c) {
          return c.name
        })

      function renderAtomPill(atom) {
        var pill = el(
          'span',
          'nn-active-filter-pill badge badge-sm badge-outline gap-1.5 text-[11px] py-2 px-2.5 bg-base-100',
        )
        if (atom.type === 'text') {
          pill.classList.add('font-mono')
          pill.appendChild(el('span', null, '"' + atom.val + '"'))
          var removeBtn = el(
            'button',
            'nn-filter-pill-remove ml-1 hover:text-error cursor-pointer font-bold',
            '\u00d7',
          )
          removeBtn.setAttribute('type', 'button')
          removeBtn.addEventListener('click', function (e) {
            e.stopPropagation()
            var groups = parsed.groups
              .map(function (clause) {
                return clause.filter(function (entry) {
                  return entry !== atom
                })
              })
              .filter(function (clause) {
                return clause.length > 0
              })
            emitQuery(serializeClauses(groups))
          })
          pill.appendChild(removeBtn)
          return pill
        }

        var op = atom
        var normOpKey = String(op.key || '').replace(/^[!-]/, '').toLowerCase()
        pill.setAttribute('data-filter-key', String(op.key))
        var isInvalid = false

        if (op.key === 'blueprint' || op.key === '!blueprint') {
          pill.classList.add('nn-active-filter-pill--blueprint')
          pill.appendChild(
            el(
              'span',
              'font-mono',
              (op.key === '!blueprint' ? '!Blueprint: ' : 'Blueprint: ') + (op.rawVal || op.val),
            ),
          )
        } else if (op.key === 'concept' || op.key === '!concept') {
          var cMeta = conceptMetaOf(schemaConcepts, op.val)
          pill.classList.add('nn-active-filter-pill--concept')
          pill.setAttribute('data-concept-slot', String(cMeta.slot))
          if (cMeta.hexColor) {
            pill.style.setProperty('--pill-concept-color', cMeta.hexColor)
            pill.style.borderColor = cMeta.hexColor
            pill.style.color = cMeta.hexColor
            pill.style.backgroundColor = 'color-mix(in srgb, ' + cMeta.hexColor + ' 10%, #ffffff)'
          }
          var matchedConcept = conceptByName(schemaConcepts, op.val)
          var cDisplay = (matchedConcept && matchedConcept.name) || op.rawVal || typedValueOf(op)
          pill.appendChild(
            UI.Ku(
              'section',
              {
                model: filterModelId,
                concept: op.val,
                label: (op.key === '!concept' ? '!Concept: ' : 'Concept: ') + cDisplay,
                index: cMeta.index,
                color: cMeta.color,
              },
              { doc: doc },
            ),
          )
        } else if (op.key === 'model' || op.key === 'file') {
          pill.classList.add('nn-active-filter-pill--model')
          var matchedModel = models.filter(function (m) {
            var mid = String(m.id || m.filePath || '').toLowerCase()
            return mid === String(op.val).toLowerCase()
          })[0]
          var mDisplay = (matchedModel && (matchedModel.title || matchedModel.id)) || op.rawVal || op.val
          pill.appendChild(
            UI.Ku('document', { id: op.val, label: 'Model: ' + mDisplay }, { doc: doc }),
          )
        } else if (op.key === 'scope' || op.key === '!scope') {
          pill.classList.add('nn-active-filter-pill--scope')
          var scopeRaw = String(op.rawVal || op.val || '').toLowerCase()
          var scopeWord = scopeRaw ? scopeRaw.charAt(0).toUpperCase() + scopeRaw.slice(1) : ''
          pill.appendChild(
            el(
              'span',
              'font-mono',
              (op.key === '!scope' ? '!Model scope: ' : 'Model scope: ') + scopeWord,
            ),
          )
        } else if (op.key === 'field' && String(op.val || '').indexOf('|@') !== -1) {
          var barIdx = String(op.rawVal || op.val).indexOf('|')
          var relField = String(op.rawVal || op.val).slice(0, barIdx)
          var relTarget = String(op.rawVal || op.val).slice(barIdx + 1)
          var resolvedLabel = resolveRefLabel(relTarget, '')
          pill.appendChild(el('span', 'font-mono', relField + ': ' + resolvedLabel))
        } else {
          var labelText = op.key + ':' + (op.rawVal || op.val)
          pill.appendChild(el('span', 'font-mono', labelText))
          if (
            normOpKey === 'is' &&
            KNOWN_IS_VALUES.indexOf(String(op.val).toLowerCase()) === -1
          ) {
            isInvalid = true
            pill.setAttribute('data-filter-invalid', 'true')
            pill.setAttribute(
              'title',
              'Unknown is: value "' +
                op.val +
                '" matches nothing (known: ' +
                KNOWN_IS_VALUES.join(', ') +
                ')',
            )
          }
        }

        // Cross-tab / out-of-scope warning when an operator matches 0 elements in current view's universe
        if (
          !isInvalid &&
          normOpKey !== 'is' &&
          elements.length > 0 &&
          op.raw &&
          filterElements(elements, op.raw, filterCtx).length === 0
        ) {
          pill.setAttribute('data-filter-outside-scope', 'true')
          pill.setAttribute('title', 'Matches 0 elements in this view\u2019s scope')
        }

        var removeBtn = el(
          'button',
          'nn-filter-pill-remove ml-1 hover:text-error cursor-pointer font-bold',
          '\u00d7',
        )
        removeBtn.setAttribute('type', 'button')
        removeBtn.setAttribute('aria-label', 'Remove filter ' + op.key)
        removeBtn.addEventListener('click', function (e) {
          e.stopPropagation()
          var groups = parsed.groups
            .map(function (clause) {
              return clause.filter(function (entry) {
                return entry !== atom
              })
            })
            .filter(function (clause) {
              return clause.length > 0
            })
          emitQuery(serializeClauses(groups))
        })
        pill.appendChild(removeBtn)
        return pill
      }

      var displayGroups =
        parsed.groups.length > 0
          ? parsed.groups
          : [
              parsed.operators.concat(
                parsed.textTokens.map(function (t) {
                  return { type: 'text', val: t }
                }),
              ),
            ]

      // The evaluator unions individual selections of the same hierarchical
      // facet. Display those selections in the same OR clause as well.
      var facetGroups = {}
      displayGroups = displayGroups.reduce(function (groups, clause) {
        var atom = clause.length === 1 ? clause[0] : null
        var key = atom && atom.type === 'operator' ? atom.key : ''
        if (key === 'file') key = 'model'
        if (['model', 'concept', 'blueprint'].indexOf(key) !== -1) {
          if (facetGroups[key]) facetGroups[key].push(atom)
          else {
            facetGroups[key] = clause.slice()
            groups.push(facetGroups[key])
          }
        } else groups.push(clause)
        return groups
      }, [])

      function serializeGroups(groups) {
        return groups
          .map(function (clause) {
            var clauseStr = clause
              .map(function (atom) {
                return (
                  atom.raw ||
                  (atom.type === 'operator'
                    ? formatFacetToken(atom.key, atom.val)
                    : '"' + atom.val + '"')
                )
              })
              .join(' OR ')
            return clause.length > 1 ? '(' + clauseStr + ')' : clauseStr
          })
          .join(' AND ')
      }

      function createConnectorSelect(currentVal, onChange, fixedOr) {
        var group = el('span', 'nn-op-toggle')
        group.setAttribute('role', 'group')
        group.setAttribute('aria-label', 'Combine with')
        group.setAttribute(
          'title',
          'Fields and text combine with AND; within one token a|b is OR. Model and Concept combine with OR. Inside one Field token, a|b matches any of the listed values.',
        )
        ;['AND', 'OR'].forEach(function (val) {
          var b = el('button', 'nn-op-btn' + (val === currentVal ? ' active' : ''), val)
          b.setAttribute('type', 'button')
          b.setAttribute('aria-pressed', val === currentVal ? 'true' : 'false')
          if (fixedOr && val === 'AND') b.disabled = true
          b.addEventListener('click', function (e) {
            e.stopPropagation()
            if (val !== currentVal) onChange(val)
          })
          group.appendChild(b)
        })
        return group
      }

      displayGroups.forEach(function (clause, cIdx) {
        if (cIdx > 0) {
          var andSelect = createConnectorSelect('AND', function (newVal) {
            if (newVal === 'OR') {
              var newGroups = []
              for (var i = 0; i < displayGroups.length; i++) {
                if (i === cIdx - 1) {
                  newGroups.push(displayGroups[cIdx - 1].concat(displayGroups[cIdx]))
                } else if (i !== cIdx) {
                  newGroups.push(displayGroups[i])
                }
              }
              emitQuery(serializeGroups(newGroups))
            }
          })
          activeHost.appendChild(andSelect)
        }

        var isMulti = clause.length > 1
        var clauseContainer = isMulti
          ? el(
              'span',
              'inline-flex items-center gap-1.5 p-1 bg-slate-50 border border-dashed border-slate-300 rounded-lg',
            )
          : null

        clause.forEach(function (atom, aIdx) {
          if (aIdx > 0) {
            var sameFacet = clause.every(function (entry) {
              var key = entry.type === 'operator' ? entry.key : ''
              if (key === 'file') key = 'model'
              var firstKey = clause[0].key === 'file' ? 'model' : clause[0].key
              return key === firstKey && ['model', 'concept', 'blueprint'].indexOf(key) !== -1
            })
            var orSelect = createConnectorSelect(
              'OR',
              function (newVal) {
                if (newVal === 'AND') {
                  var newGroups = []
                  for (var i = 0; i < displayGroups.length; i++) {
                    if (i === cIdx) {
                      newGroups.push(clause.slice(0, aIdx))
                      newGroups.push(clause.slice(aIdx))
                    } else {
                      newGroups.push(displayGroups[i])
                    }
                  }
                  emitQuery(serializeGroups(newGroups))
                }
              },
              sameFacet,
            )
            if (clauseContainer) clauseContainer.appendChild(orSelect)
            else activeHost.appendChild(orSelect)
          }
          var atomEl = renderAtomPill(atom)
          if (clauseContainer) clauseContainer.appendChild(atomEl)
          else activeHost.appendChild(atomEl)
        })

        if (clauseContainer) activeHost.appendChild(clauseContainer)
      })

      if (activeQuery) {
        var stripClear = el('button', 'nn-filter-strip-clear', '\u00d7 Clear')
        stripClear.type = 'button'
        stripClear.setAttribute('data-nn-filter-clear', 'true')
        stripClear.setAttribute('aria-label', 'Clear all filters')
        stripClear.addEventListener('click', function (e) {
          e.stopPropagation()
          emitClearWithUndo()
        })
        activeHost.appendChild(stripClear)
      }
    }

    // Close menus on outside click, Escape, and support '/' search shortcut
    if (!doc.__facetOutsideListener) {
      doc.__facetOutsideListener = true
      doc.addEventListener('click', function () {
        doc.__nnOpenFacet = null
        closeHubMenu()
        doc.querySelectorAll('.nn-facet-menu').forEach(function (m) {
          m.classList.remove('open')
        })
        doc.querySelectorAll('[data-nn-view-btn="true"]').forEach(function (b) {
          b.setAttribute('aria-expanded', 'false')
        })
      })
      doc.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') {
          doc.__nnOpenFacet = null
          closeHubMenu()
          doc.querySelectorAll('.nn-facet-menu').forEach(function (m) {
            m.classList.remove('open')
          })
          doc.querySelectorAll('[data-nn-view-btn="true"]').forEach(function (b) {
            b.setAttribute('aria-expanded', 'false')
          })
          return
        }
        if (ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
          var target = ev.target
          var tag = target && target.tagName ? String(target.tagName).toUpperCase() : ''
          if (
            tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            (target && target.isContentEditable)
          ) {
            return
          }
          var searchEl = doc.getElementById && doc.getElementById('nn-search')
          if (searchEl && typeof searchEl.focus === 'function') {
            ev.preventDefault()
            searchEl.focus()
          }
        }
      })
    }
  }

