  function resolveElementId(concept, name) {
    return slugify(String(concept || '') + ' ' + String(name || ''))
  }

  function getElementEffectiveTags(element) {
    if (!element) return []
    if (Array.isArray(element.tags)) {
      return element.tags.map(function (t) {
        return String(t).toLowerCase()
      })
    }
    var tags = []
    if (element.fields && element.fields.tags) {
      if (Array.isArray(element.fields.tags)) tags = tags.concat(element.fields.tags)
      else if (typeof element.fields.tags === 'string')
        tags = tags.concat(
          element.fields.tags.split(',').map(function (s) {
            return s.trim()
          }),
        )
    }
    if (element.inherited && element.inherited.tags && element.inherited.tags.value) {
      var inh = element.inherited.tags.value
      if (Array.isArray(inh)) tags = tags.concat(inh)
      else if (typeof inh === 'string')
        tags = tags.concat(
          inh.split(',').map(function (s) {
            return s.trim()
          }),
        )
    }
    var seen = {}
    return tags
      .map(function (t) {
        return String(t).toLowerCase()
      })
      .filter(function (t) {
        if (!t || seen[t]) return false
        seen[t] = true
        return true
      })
  }

  function elementHaystack(element) {
    var parts = [
      element.concept,
      element.name,
      element.description,
      element.modelId,
      element.modelFile,
      element.modelTitle,
      element.location,
    ]
    var effTags = getElementEffectiveTags(element)
    if (effTags.length) {
      parts.push(effTags.join(' '))
    }
    if (isObject(element.fields)) {
      parts.push(Object.keys(element.fields).join(' '))
      parts.push(
        Object.keys(element.fields)
          .map(function (k) {
            return String(element.fields[k])
          })
          .join(' '),
      )
    }
    return parts
      .filter(function (p) {
        return typeof p === 'string'
      })
      .join(' ')
      .toLowerCase()
  }

  // ponytail: flat boolean model by design. Reopen if someone needs (a AND b) OR c.
  function parseFilterQuery(query) {
    var raw = String(query == null ? '' : query).trim()
    if (!raw) return { textTokens: [], operators: [], groups: [] }

    // Tokenize: recognize '(', ')', OR / AND keywords, key:"val", and standalone text
    var tokenRegex = /\(|\)|[^\s"':]+:(?:"[^"]*"|'[^']*'|[^\s()]+)|"[^"]*"|'[^']*'|[^\s()]+/g
    var rawTokens = raw.match(tokenRegex) || []

    function parseAtom(t) {
      var colonIdx = t.indexOf(':')
      if (colonIdx > 0 && t.charAt(0) !== '(' && t.charAt(0) !== ')') {
        var key = t.slice(0, colonIdx).toLowerCase()
        var val = t
          .slice(colonIdx + 1)
          .replace(/^["']|["']$/g, '')
          .toLowerCase()
        return { type: 'operator', key: key, val: val, raw: t }
      }
      var unquoted = t.replace(/^["']|["']$/g, '')
      return { type: 'text', val: unquoted.toLowerCase(), raw: t }
    }

    // Convert tokens to CNF-like groups: top-level elements separated by AND (implicit or explicit)
    // Parenthesized expressions '( ... )' or sequences joined by 'OR' form disjunctive clauses
    var groups = [] // array of clauses; clause is array of atoms (atoms within a clause are OR'ed)
    var currentOrClause = []
    var textTokens = []
    var operators = []

    var inParen = false
    var parenClause = []

    for (var i = 0; i < rawTokens.length; i++) {
      var tok = rawTokens[i]
      var upper = tok

      if (tok === '(') {
        inParen = true
        parenClause = []
        continue
      }
      if (tok === ')') {
        inParen = false
        if (parenClause.length > 0) {
          groups.push(parenClause)
          parenClause = []
        }
        continue
      }

      if (inParen) {
        if (upper === 'OR') continue
        if (upper === 'AND') continue
        var atom = parseAtom(tok)
        if (atom.type === 'operator') operators.push(atom)
        else textTokens.push(atom.val)
        parenClause.push(atom)
        continue
      }

      if (upper === 'OR') {
        // Next atom attaches to current OR clause
        continue
      }
      if (upper === 'AND') {
        if (currentOrClause.length > 0) {
          groups.push(currentOrClause)
          currentOrClause = []
        }
        continue
      }

      var atom = parseAtom(tok)
      if (atom.type === 'operator') operators.push(atom)
      else textTokens.push(atom.val)

      // Look back: was previous token 'OR'?
      var prev = i > 0 ? rawTokens[i - 1] : ''
      if (prev === 'OR') {
        currentOrClause.push(atom)
      } else {
        if (currentOrClause.length > 0) {
          groups.push(currentOrClause)
          currentOrClause = []
        }
        currentOrClause.push(atom)
      }
    }

    if (currentOrClause.length > 0) {
      groups.push(currentOrClause)
    }
    if (parenClause.length > 0) {
      groups.push(parenClause)
    }

    return { textTokens: textTokens, operators: operators, groups: groups }
  }

  // valueKey: the single normalization used for multi-valued field membership
  // (trim + lowercase), mirroring nn-core schema/field-values.ts valueKey.
  function valueKey(v) {
    if (v === null || v === undefined) return ''
    return String(v).trim().toLowerCase()
  }

  function getElementFieldValue(el, key) {
    if (!el || !key) return null
    var lkey = String(key).toLowerCase()
    var v = null
    if (el.fields && typeof el.fields === 'object') {
      if (el.fields[key] !== undefined) {
        v = el.fields[key]
      } else {
        var fKeys = Object.keys(el.fields)
        for (var i = 0; i < fKeys.length; i++) {
          if (fKeys[i].toLowerCase() === lkey) {
            v = el.fields[fKeys[i]]
            break
          }
        }
      }
    }
    // Inherited concept-level values are effective values: fall back to them
    // when the element carries no own value for the field.
    if (
      (v === null || v === '' || v === undefined) &&
      el.inherited &&
      typeof el.inherited === 'object'
    ) {
      var iKeys = Object.keys(el.inherited)
      for (var j = 0; j < iKeys.length; j++) {
        if (iKeys[j].toLowerCase() === lkey) {
          var iv = el.inherited[iKeys[j]]
          if (iv && typeof iv === 'object' && 'value' in iv) iv = iv.value
          if (iv !== null && iv !== undefined) v = iv
          break
        }
      }
    }
    if ((v === null || v === '' || v === undefined) && Array.isArray(el.relations)) {
      var relMatches = el.relations
        .filter(function (r) {
          return r && String(r.field || '').toLowerCase() === lkey
        })
        .map(function (r) {
          return r.targetLabel || r.target || ''
        })
        .filter(Boolean)
      if (relMatches.length) v = relMatches.join(', ')
    }
    return v
  }

  // The bare slug an `@address` names. A relation target is stored model-qualified
  // (`<model>@<slug>`) while a field value may be written short (`@slug`), so neither
  // side of a comparison may assume which form it got.
  function bareSlugOf(value) {
    var s = String(value == null ? '' : value).trim().replace(/^@/, '')
    var at = s.lastIndexOf('@')
    return (at === -1 ? s : s.slice(at + 1)).toLowerCase()
  }

  function relationTargetMatches(actual, requested, modelId) {
    var wanted = String(requested || '').trim().replace(/^@/, '').toLowerCase()
    var found = String(actual || '').trim().replace(/^@/, '').toLowerCase()
    if (!wanted || !found) return false
    if (wanted.indexOf('@') < 0) return bareSlugOf(found) === wanted
    if (found.indexOf('@') < 0 && modelId) found = String(modelId).toLowerCase() + '@' + found
    return found === wanted
  }

  // True when this element carries the relation `field|@target`: the field names the
  // relation and the target names the unit, which is exactly how the card draws the
  // edge (`field|@target`). Both halves must agree, so the pair answers a different
  // question from `field:<field>` (every edge out of that field) or a bare `@target`.
  function matchesRelationPair(el, pair) {
    if (!el) return false
    var bar = String(pair).indexOf('|')
    if (bar < 1) return false
    var field = String(pair).slice(0, bar).trim()
    var target = String(pair).slice(bar + 1).trim()
    if (!field || !target) return false
    var edges = Array.isArray(el.relations) ? el.relations : []
    var declared = edges.some(function (r) {
      return (
        r &&
        String(r.field || '').toLowerCase() === field.toLowerCase() &&
        relationTargetMatches(r.target, target, el.modelId)
      )
    })
    if (declared) return true
    var value = getElementFieldValue(el, field)
    var targets = Array.isArray(value) ? value : value == null ? [] : [value]
    return targets.some(function (v) {
      return relationTargetMatches(v, target, el.modelId)
    })
  }
  // The bare slugs every loaded element is, or is reachable as through a declared
  // relation: the set a `@target` term can legitimately address.
  function reachableRelationTargets(elements) {
    var seen = {}
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (!e) return
      var slug = bareSlugOf(e.id)
      if (slug) seen[slug] = true
      ;(Array.isArray(e.relations) ? e.relations : []).forEach(function (r) {
        var target = r && bareSlugOf(r.target)
        if (target) seen[target] = true
      })
    })
    return seen
  }

  // Field keys the loaded elements actually carry (own fields and relation fields).
  function declaredFieldNames(elements) {
    var seen = {}
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (!e) return
      Object.keys(e.fields || {}).forEach(function (k) {
        seen[String(k).toLowerCase()] = true
      })
      ;(Array.isArray(e.relations) ? e.relations : []).forEach(function (r) {
        if (r && r.field) seen[String(r.field).toLowerCase()] = true
      })
    })
    return seen
  }

  // Operators that address the console's own facets rather than an element field.
  var QUERY_META_KEYS = { model: true, file: true, concept: true, blueprint: true, scope: true, is: true, has: true, tags: true }

  // Sentences naming the parts of `query` this payload cannot answer at all: a field no
  // element declares, a target `@slug` no element is or reaches. Empty when the corpus
  // can answer every part, so a genuinely empty result blames nobody.
  function unmatchedQueryNotes(elements, query) {
    var parsed = parseFilterQuery(query)
    if (!parsed.operators.length) return []
    var fields = declaredFieldNames(elements)
    var targets = reachableRelationTargets(elements)
    var notes = []
    var seen = {}
    function note(key, text) {
      if (seen[key]) return
      seen[key] = true
      notes.push(text)
    }
    function checkTarget(slug) {
      if (slug && !targets[slug]) {
        note('target:' + slug, '"@' + slug + '" is not an element of this domaiNN.')
      }
    }
    parsed.operators.forEach(function (op) {
      var key = String(op.key || '').replace(/^[!-]/, '')
      if (!key || QUERY_META_KEYS[key]) return
      if (op.val.charAt(0) === '@') {
        checkTarget(bareSlugOf(op.val))
        return
      }
      if (key === 'field') {
        var raw = op.val
        var eq = raw.indexOf('=')
        if (eq >= 0) raw = raw.slice(eq + 1)
        var pair = raw
        var bar = pair.indexOf('|')
        var fieldName = String(bar === -1 ? pair : pair.slice(0, bar)).trim()
        if (fieldName && !fields[fieldName.toLowerCase()]) {
          note('field:' + fieldName.toLowerCase(), 'no element field named "' + fieldName + '".')
        }
        if (bar !== -1) checkTarget(bareSlugOf(pair.slice(bar + 1)))
        return
      }
      if (!fields[key.toLowerCase()]) {
        note(
          'field:' + key.toLowerCase(),
          'no element field named "' + key + '"; a relation edge is addressed as field:<field>|@<element>.',
        )
      }
    })
    return notes
  }
  function matchAtom(el, atom, draftsById, reviewedMap, selectFields) {
    if (!atom) return true
    if (atom.type === 'text') {
      return elementHaystack(el).indexOf(atom.val) !== -1
    }
    var op = atom
    var opVal = String(op.val == null ? '' : op.val).trim()
    var isNeg = op.key.charAt(0) === '!' || op.key.charAt(0) === '-'
    var key = isNeg ? op.key.slice(1) : op.key

    if (!opVal && ['model', 'file', 'concept', 'blueprint', 'scope'].indexOf(key) !== -1) return true

    // Two forms answer this operator and they are not interchangeable. A plain value
    // (or a plain key:value, scanned over the whole element below) asks WHICH UNIT.
    // The pair form field:<field>|<target> asks WHICH RELATION, field and target
    // together, exactly as the card draws the edge.
    var pairAt = key === 'field' ? opVal.indexOf('|') : -1
    if (pairAt > 0) {
      // `opVal` is already `<field>|<target>` (key is `field`). parseFilterQuery
      // lowercases the whole value; matchesRelationPair compares the field half
      // case-insensitively and resolves the target through relationTargetMatches.
      var pairMatch = matchesRelationPair(el, opVal)
      return isNeg ? !pairMatch : pairMatch
    }

    if (key === 'concept' || key === 'blueprint' || key === 'scope') {
      var elConcept = String(el[key] || '').toLowerCase()
      var mConcept = opVal.split('|').some(function (value) { return elConcept === value.trim() })
      return isNeg ? !mConcept : mConcept
    }
    if (key === 'model' || key === 'file') {
      var modelValues = [el.modelId, el.modelFile, el.modelTitle].map(function (value) {
        return String(value || '').toLowerCase()
      })
      var mModel = opVal.split('|').some(function (value) {
        return modelValues.indexOf(value.trim()) !== -1
      })
      return isNeg ? !mModel : mModel
    }
    if (key === 'element' || key === 'id' || key === 'name') {
      var elHaystack = (String(el.id || '') + ' ' + String(el.name || '')).toLowerCase()
      var mEl = elHaystack.indexOf(opVal) !== -1
      return isNeg ? !mEl : mEl
    }
    if (key === 'author') {
      if (String(el.concept || '').toLowerCase() !== 'change') return isNeg
      var authorRaw = getElementFieldValue(el, 'author')
      var authorText = normalizedPartyValue(authorRaw)
      var wantedAuthors = opVal
        .split('|')
        .map(function (s) {
          return s.trim().toLowerCase()
        })
        .filter(Boolean)
      var mAuthor = wantedAuthors.indexOf(authorText) !== -1
      return isNeg ? !mAuthor : mAuthor
    }
    if (key === 'pending') {
      var wantedPendings = opVal
        .split('|')
        .map(function (s) {
          return normalizedPartyValue(s)
        })
        .filter(Boolean)
      var mPending = wantedPendings.some(function (name) {
        return isPendingChangeFor(el, name) || isPendingRunFor(el, name)
      })
      return isNeg ? !mPending : mPending
    }
    if (key === 'steward') {
      var stewardNames = stewardsOf(el, consoleUsers, consoleElements)
      var wantedSteward = opVal.trim().toLowerCase()
      var mSteward = stewardNames.some(function (name) {
        return String(name).toLowerCase() === wantedSteward
      })
      return isNeg ? !mSteward : mSteward
    }
    if (key === 'is') {
      var isMatch = false
      if (opVal === 'draft') isMatch = !!draftsById[el.id]
      else if (opVal === 'reviewed') isMatch = !!reviewedMap[el.id]
      else if (opVal === 'changed')
        isMatch = !!(reviewedMap[el.id] && reviewedMap[el.id] !== el.hash)
      else if (opVal === 'active') isMatch = !!el.lifecycle && el.lifecycle.terminal === false
      else if (opVal === 'closed') isMatch = !!el.lifecycle && el.lifecycle.terminal === true
      return isNeg ? !isMatch : isMatch
    }
    if (key === 'has') {
      var hasVal = getElementFieldValue(el, opVal)
      var exists = hasVal !== null && hasVal !== undefined && hasVal !== '' &&
        (!Array.isArray(hasVal) || hasVal.length > 0)
      return isNeg ? !exists : exists
    }
    if (key === 'field') {
      var eqIdx = opVal.indexOf('=')
      if (eqIdx === -1) eqIdx = opVal.indexOf(':')
      if (eqIdx > 0) {
        var fName = opVal.slice(0, eqIdx).trim()
        var fVal = opVal.slice(eqIdx + 1).trim()
        var actual = getElementFieldValue(el, fName)
        if (actual === null || actual === undefined) return isNeg
        var actualStr = String(actual).toLowerCase()
        var mField = actualStr.indexOf(fVal) !== -1
        return isNeg ? !mField : mField
      }
      return true
    }


    var actual = getElementFieldValue(el, key)
    if (actual === null || actual === undefined) return isNeg
    if (!opVal) return true
    // Any-of: `<field>:a|b` matches an element carrying at least one of the listed
    // values (one OR group). Repeated tokens stay AND (handled by filterElements).
    var anyTokens = opVal
      .split('|')
      .map(function (s) {
        return s.trim()
      })
      .filter(function (s) {
        return s !== ''
      })
    if (anyTokens.length === 0) return true
    var isArrayValue = Array.isArray(actual)
    var actualStr = String(actual).toLowerCase()
    var matched = anyTokens.some(function (tok) {
      if (tok.length > 1 && (tok.charAt(0) === '>' || tok.charAt(0) === '<')) {
        var isGte = tok.slice(0, 2) === '>='
        var isLte = tok.slice(0, 2) === '<='
        var prefixLen = isGte || isLte ? 2 : 1
        var numTarget = parseFloat(tok.slice(prefixLen))
        var numActual = parseFloat(actualStr)
        if (isNaN(numTarget) || isNaN(numActual)) return false
        if (isGte) return numActual >= numTarget
        if (isLte) return numActual <= numTarget
        if (tok.charAt(0) === '>') return numActual > numTarget
        return numActual < numTarget
      }
      if (isArrayValue) {
        // Exact membership, case-insensitive (valueKey). Never substring.
        var tv = valueKey(tok)
        return actual.some(function (v) {
          return valueKey(v) === tv
        })
      }
      if (selectFields && selectFields[key]) {
        // A scalar select matches by exact, case-insensitive equality.
        return actualStr === tok.toLowerCase()
      }
      return actualStr.indexOf(tok.toLowerCase()) !== -1
    })
    return isNeg ? !matched : matched
  }

  function filterElements(elements, query, context) {
    var list = Array.isArray(elements) ? elements : []
    var parsed = parseFilterQuery(query)
    if (!parsed.textTokens.length && !parsed.operators.length) return list.slice()

    var ctx = context && typeof context === 'object' ? context : {}
    var draftsById = ctx.draftsById || {}
    var reviewedMap = ctx.reviewed || {}

    // Type-aware matching: a scalar `select` field matches by exact equality,
    // other scalar types by substring (arrays are always exact membership).
    var selectFields = {}
    if (ctx.schema && Array.isArray(ctx.schema.fields)) {
      ctx.schema.fields.forEach(function (f) {
        if (f && f.name && String(f.type || '').toLowerCase() === 'select') {
          selectFields[String(f.name).toLowerCase()] = true
        }
      })
    }

    // Independent model/concept selections form a disjunction, including when
    // other parts of the query contain explicit OR clauses.
    var modelOps = []
    var conceptOps = []
    var blueprintOps = []
    var clauses = []
    parsed.groups.forEach(function (group) {
      var atom = group.length === 1 ? group[0] : null
      if (atom && atom.type === 'operator' && (atom.key === 'model' || atom.key === 'file')) {
        modelOps.push(atom)
      } else if (atom && atom.type === 'operator' && atom.key === 'concept') {
        conceptOps.push(atom)
      } else if (atom && atom.type === 'operator' && atom.key === 'blueprint') {
        blueprintOps.push(atom)
      } else {
        clauses.push(group)
      }
    })
    if (modelOps.length) clauses.push(modelOps)
    if (conceptOps.length) clauses.push(conceptOps)
    if (blueprintOps.length) clauses.push(blueprintOps)

    return list.filter(function (el) {
      if (!isObject(el)) return false
      return clauses.every(function (group) {
        return group.some(function (atom) {
          return matchAtom(el, atom, draftsById, reviewedMap, selectFields)
        })
      })
    })
  }

  // ---- "My content" filter clause (#1637) ------------------------------
  // The toggle adds one OR clause to the query: units the chosen user stewards
  // plus Change elements they authored (and, once exported, their pending
  // work). It is ordinary query text, so the active-pills row shows it and the
  // filter runs through the same evaluator.
  var MY_CONTENT_OPERATOR_KEYS = ['steward', 'author', 'pending']

  function myContentOperatorKey(atom) {
    if (!atom || atom.type !== 'operator') return ''
    return String(atom.key || '').replace(/^[!-]/, '').toLowerCase()
  }

  function isMyContentAtom(atom, username) {
    if (!atom || atom.type !== 'operator') return false
    var key = myContentOperatorKey(atom)
    if (MY_CONTENT_OPERATOR_KEYS.indexOf(key) === -1) return false
    var val = String(atom.val || '').trim().toLowerCase()
    if (!val) return false
    if (username && val !== String(username).trim().toLowerCase()) return false
    return true
  }

  function isMyContentGroup(group, username) {
    if (!Array.isArray(group) || !group.length) return false
    var values = {}
    for (var i = 0; i < group.length; i++) {
      if (!isMyContentAtom(group[i], username)) return false
      values[String(group[i].val || '').trim().toLowerCase()] = true
    }
    return Object.keys(values).length === 1
  }

  function myContentClauseFor(username) {
    var u = String(username || '').trim().toLowerCase()
    if (!u) return ''
    return '(steward:' + u + ' OR author:' + u + ' OR pending:' + u + ')'
  }

  function normalizedPartyValue(raw) {
    var text = String(raw == null ? '' : raw).trim()
    var colon = text.indexOf(':')
    if (colon > 0) text = text.slice(colon + 1).trim()
    return text.toLowerCase()
  }

  function isPendingChangeFor(el, username) {
    if (!el) return false
    if (String(el.concept || '').toLowerCase() !== 'change') return false
    var statusRaw = getElementFieldValue(el, 'status')
    if (statusRaw == null && el.status != null) statusRaw = el.status
    var status = String(statusRaw || 'proposed')
      .trim()
      .toLowerCase()
    if (status !== 'proposed') return false
    var target = getElementFieldValue(el, 'target')
    if (target == null || target === '') return false
    var stewards = stewardsOfAddress(String(target), consoleUsers, {
      elements: consoleElements,
      meta: consoleMeta,
      schema: consoleSchema,
    })
    // add_model targets a document that does not exist yet: only the change names its bluepriNNt.
    var newBlueprint = getElementFieldValue(el, 'blueprint_name')
    if (!stewards.length && newBlueprint)
      stewards = usersAtStewardAddress(consoleUsers, 'blueprint:' + String(newBlueprint).trim())
    return stewards.some(function (name) {
      return String(name).toLowerCase() === username
    })
  }

  function runIdentifiersOf(el) {
    var out = []
    function add(value) {
      var s = String(value == null ? '' : value).trim().toLowerCase()
      if (!s) return
      if (out.indexOf(s) === -1) out.push(s)
      if (s.indexOf('/') !== -1) {
        var tail = s.slice(s.lastIndexOf('/') + 1)
        if (tail && out.indexOf(tail) === -1) out.push(tail)
      }
    }
    add(elementSlugOf(el))
    add(elementModelIdOf(el))
    add(el && el.modelId)
    add(el && el.slug)
    return out
  }

  function isPendingRunFor(el, username) {
    if (!el) return false
    if (String(el.concept || '').toLowerCase() !== 'procedure run') return false
    if (el.lifecycle && el.lifecycle.terminal === true) return false
    var runIds = runIdentifiersOf(el)
    if (!runIds.length) return false
    var list = Array.isArray(consoleElements) ? consoleElements : []
    return list.some(function (change) {
      if (!change || String(change.concept || '').toLowerCase() !== 'change') return false
      var author = normalizedPartyValue(getElementFieldValue(change, 'author'))
      if (!author || author !== username) return false
      var runRef = getElementFieldValue(change, 'run')
      if (runRef == null || runRef === '') return false
      var refId = String(runRef).trim().toLowerCase()
      var at = refId.indexOf('@')
      if (at > 0) refId = refId.slice(0, at)
      if (refId.indexOf('/') !== -1) refId = refId.slice(refId.lastIndexOf('/') + 1)
      return Boolean(refId) && runIds.indexOf(refId) !== -1
    })
  }

  function serializeMyContentGroups(groups) {
    return (Array.isArray(groups) ? groups : [])
      .map(function (group) {
        var terms = group.map(function (atom) {
          return atom.raw || formatFacetToken(atom.key, atom.val)
        })
        return terms.length > 1 ? '(' + terms.join(' OR ') + ')' : terms[0]
      })
      .filter(Boolean)
      .join(' ')
  }

  function queryHasMyContent(query, username) {
    var parsed = parseFilterQuery(query)
    return parsed.groups.some(function (group) {
      return isMyContentGroup(group, username)
    })
  }

  function withMyContent(query, username) {
    var current = String(query == null ? '' : query).trim()
    var u = String(username == null ? '' : username).trim().toLowerCase()
    if (!u) return current
    if (queryHasMyContent(current, u)) return current
    var clause = myContentClauseFor(u)
    return current ? current + ' ' + clause : clause
  }

  function withoutMyContent(query) {
    var raw = String(query == null ? '' : query).trim()
    if (!raw) return ''
    var parsed = parseFilterQuery(raw)
    var kept = parsed.groups.filter(function (group) {
      return !isMyContentGroup(group, '')
    })
    if (kept.length === parsed.groups.length) return raw
    return serializeMyContentGroups(kept)
  }

  function chosenUserNow() {
    return userNamed(getReviewerName())
  }

  function chosenUsernameNow() {
    var chosen = chosenUserNow()
    return chosen && chosen.username ? String(chosen.username).toLowerCase() : ''
  }

