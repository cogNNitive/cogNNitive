  // The domaiNN users (#1637): who may be offered as the reviewer, and the identity key.
  // Both are set once per boot by installConsoleIdentity; a console without a domaiNN id
  // keeps the bare key it always had.
  var consoleUsers = []
  var consoleElements = []
  var consoleMeta = null
  var consoleSchema = null
  var identityScope = ''
  // Placeholders the changeset gate and the runner use: they name nobody, so a User with
  // one of these slugs is never offered or matched.
  var RESERVED_USERNAMES = ['reviewer', 'agent', 'engine', 'unknown']

  function reviewerStorageKey() {
    return identityScope ? REVIEWER_STORAGE_KEY + ':' + identityScope : REVIEWER_STORAGE_KEY
  }

  /** The User elements of the payload, minus reserved and slug-less ones. */
  function usersOf(elements) {
    var out = []
    ;(Array.isArray(elements) ? elements : []).forEach(function (el) {
      if (!el || el.concept !== 'User') return
      if (el.blueprint && String(el.blueprint).toLowerCase() !== 'users') return
      var username = String(el.slug || el.id || '').trim()
      if (!username || RESERVED_USERNAMES.indexOf(username.toLowerCase()) !== -1) return
      var fields = isObject(el.fields) ? el.fields : {}
      var steward = fields.steward_of
      out.push({
        username: username,
        name: String(el.name || username),
        role: String(fields.role || 'member'),
        avatar: el.avatarData && el.avatarData.data ? el.avatarData : null,
        stewardOf: (Array.isArray(steward) ? steward : steward ? [steward] : [])
          .map(function (v) {
            return String(v).trim()
          })
          .filter(Boolean),
      })
    })
    return out
  }

  /**
   * The user a reviewer, author or actor string names, or null. Display-only: exact and
   * case-insensitive on the username, a prefixed reviewer (chat:lucas) by its name part.
   */
  function userNamed(value) {
    var text = String(value == null ? '' : value).trim()
    var colon = text.indexOf(':')
    if (colon > 0) text = text.slice(colon + 1).trim()
    var key = text.toLowerCase()
    if (!key || RESERVED_USERNAMES.indexOf(key) !== -1) return null
    for (var i = 0; i < consoleUsers.length; i++) {
      if (consoleUsers[i].username.toLowerCase() === key) return consoleUsers[i]
    }
    return null
  }

  /** Up to two initials for an avatar fallback (#1637). */
  function initialsOf(name, username) {
    var parts = String(name == null ? '' : name)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
    if (!parts.length) parts = [String(username || '')]
    return (
      parts
        .slice(0, 2)
        .map(function (part) {
          return part.charAt(0).toUpperCase()
        })
        .join('') || '?'
    )
  }

  /**
   * The user's picture (#1637): the embedded image when the exporter carried one,
   * otherwise the initials on a colour derived from the username, so the same user
   * looks the same across boots.
   */
  function renderAvatar(doc, user, size) {
    var u = isObject(user) ? user : {}
    var px = Math.max(1, Number(size) || 24)
    var label = String(u.name || u.username || '').trim()
    var username = String(u.username || '').trim()
    var node
    if (u.avatar && u.avatar.data) {
      node = doc.createElement('img')
      node.className = 'nn-avatar'
      node.setAttribute(
        'src',
        'data:' + String(u.avatar.mime || 'image/png') + ';base64,' + u.avatar.data,
      )
      node.setAttribute('alt', label || username)
      node.style.width = px + 'px'
      node.style.height = px + 'px'
      return node
    }
    node = doc.createElement('span')
    node.className = 'nn-avatar'
    node.textContent = initialsOf(label, username)
    var hue = parseInt(shortHash(username || label), 16) % 360
    node.style.backgroundColor = 'hsl(' + hue + ', 62%, 72%)'
    node.style.width = px + 'px'
    node.style.height = px + 'px'
    node.style.fontSize = Math.max(9, Math.round(px * 0.42)) + 'px'
    return node
  }

  // ---- Stewardship (#1637) -------------------------------------------------
  // A unit's stewards are the users whose `steward_of` lists its nearest node on its
  // containment chain: the element, its ancestor elements, its document / model, then
  // the document's bluepriNNt. References and matrices never carry stewardship.

  function elementSlugOf(el) {
    if (!el) return ''
    if (typeof el.slug === 'string' && el.slug.trim()) return el.slug.trim()
    var id = String(el.id == null ? '' : el.id).trim()
    if (!id) return ''
    var at = id.indexOf('@')
    if (at !== -1) id = id.slice(at + 1)
    var amp = id.indexOf('&')
    if (amp !== -1) id = id.slice(0, amp)
    return id.trim()
  }

  function elementModelIdOf(el) {
    if (!el) return ''
    if (typeof el.modelId === 'string' && el.modelId.trim()) return el.modelId.trim()
    var id = String(el.id == null ? '' : el.id)
    var at = id.indexOf('@')
    if (at > 0) return id.slice(0, at).trim()
    return typeof el.model === 'string' ? el.model.trim() : ''
  }

  function elementAddressOf(el) {
    var slug = elementSlugOf(el).toLowerCase()
    if (!slug) return ''
    var model = elementModelIdOf(el).toLowerCase()
    return model ? model + '@' + slug : slug
  }

  function normalizeBlueprintName(value) {
    return String(value == null ? '' : value)
      .trim()
      .toLowerCase()
      .replace(/-blueprint$/, '')
  }

  function normalizeStewardValue(value) {
    var v = String(value == null ? '' : value).trim()
    if (!v) return ''
    if (/^blueprint:/i.test(v)) return 'blueprint:' + normalizeBlueprintName(v.slice(10))
    v = v
      .replace(/^\[\[|\]\]$/g, '')
      .replace(/^@/, '')
      .trim()
    return v.toLowerCase()
  }

  function stewardValuesOf(user) {
    if (!user) return []
    var raw = user.stewardOf
    if (raw === undefined) raw = user.steward_of
    if (raw === undefined && user.fields) raw = user.fields.steward_of
    if (Array.isArray(raw)) return raw.map(String)
    if (typeof raw === 'string' && raw.trim()) return [raw]
    return []
  }

  function usernameOfUser(user) {
    if (typeof user === 'string') return user.trim()
    if (!user) return ''
    var name =
      user.username || user.slug || (user.fields && user.fields.slug) || user.id || ''
    return String(name).trim()
  }

  function usersAtStewardAddress(users, candidate) {
    var list = Array.isArray(users) ? users : consoleUsers
    var wanted = normalizeStewardValue(candidate)
    if (!wanted) return []
    var out = []
    list.forEach(function (user) {
      var hit = stewardValuesOf(user).some(function (value) {
        return normalizeStewardValue(value) === wanted
      })
      if (!hit) return
      var name = usernameOfUser(user)
      if (name && out.indexOf(name) === -1) out.push(name)
    })
    return out
  }

  /** Every run of a payload's procedure entries (`model.procedureGraphs[].runs`). */
  function payloadRunsOf(model) {
    var entries = (model && Array.isArray(model.procedureGraphs) && model.procedureGraphs) || []
    var out = []
    entries.forEach(function (entry) {
      ;(entry && Array.isArray(entry.runs) ? entry.runs : []).forEach(function (run) {
        if (run && run.id) out.push(run)
      })
    })
    return out
  }

  function payloadElementsOf(payload) {
    if (Array.isArray(payload)) return payload
    if (payload && Array.isArray(payload.elements)) return payload.elements
    if (payload && payload.model && Array.isArray(payload.model.elements))
      return payload.model.elements
    return consoleElements
  }

  function payloadMetaOf(payload) {
    if (payload && isObject(payload.meta)) return payload.meta
    if (payload && payload.model && isObject(payload.model.meta)) return payload.model.meta
    return consoleMeta
  }

  function payloadSchemaOf(payload) {
    if (payload && isObject(payload.schema)) return payload.schema
    if (payload && payload.model && isObject(payload.model.schema)) return payload.model.schema
    return consoleSchema
  }

  function modelRecordIn(meta, modelId) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    var want = String(modelId || '').trim().toLowerCase()
    if (!want) return null
    for (var i = 0; i < models.length; i++) {
      var m = models[i]
      if (m && String(m.id || '').trim().toLowerCase() === want) return m
    }
    return null
  }

  function modelAddressChainOf(modelId) {
    var id = String(modelId || '').trim().toLowerCase()
    if (!id) return []
    var out = [id]
    var rest = id
    while (rest.lastIndexOf('/') > 0) {
      rest = rest.slice(0, rest.lastIndexOf('/'))
      out.push(rest)
    }
    return out
  }

  function blueprintForModelId(modelId, meta, elements) {
    var rec = modelRecordIn(meta, modelId)
    if (rec) {
      var raw = rec.blueprint || rec.family
      if (raw) return normalizeBlueprintName(raw)
    }
    var want = String(modelId || '').trim().toLowerCase()
    var list = Array.isArray(elements) ? elements : []
    for (var i = 0; i < list.length; i++) {
      var el = list[i]
      if (!el || elementModelIdOf(el).toLowerCase() !== want) continue
      if (el.blueprint) return normalizeBlueprintName(el.blueprint)
    }
    return ''
  }

  function blueprintForConcept(conceptName, schema) {
    var concepts = Array.isArray(schema && schema.concepts) ? schema.concepts : []
    var want = String(conceptName || '').trim().toLowerCase()
    if (!want) return ''
    for (var i = 0; i < concepts.length; i++) {
      var c = concepts[i]
      if (!c || String(c.name || '').toLowerCase() !== want) continue
      var raw = c.blueprint || (c.declaredBy && c.declaredBy.family) || c.family
      if (raw) return normalizeBlueprintName(raw)
    }
    return ''
  }

  function distributedBlueprintFor(modelId, meta, schema, elements) {
    var address = String(modelId || '').trim().toLowerCase()
    var concepts = Array.isArray(schema && schema.concepts) ? schema.concepts : []
    var found = []
    concepts.forEach(function (concept) {
      if (!concept) return
      var storage = concept.storage
      var distributed = false
      if (storage) {
        if (typeof storage === 'string') distributed = /distribut/i.test(storage)
        else
          distributed =
            storage.mode === 'distributed' ||
            storage.kind === 'distributed' ||
            storage.storage === 'distributed'
      }
      if (!distributed) return
      var bp = normalizeBlueprintName(
        concept.blueprint || (concept.declaredBy && concept.declaredBy.family) || concept.family,
      )
      if (!bp) return
      found.push({ blueprint: bp, concept: concept })
    })
    if (found.length === 1) return found[0].blueprint
    if (found.length > 1) {
      for (var i = 0; i < found.length; i++) {
        var entry = found[i]
        var conceptSlug = String(entry.concept.name || '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
        var placement =
          entry.concept.storage && typeof entry.concept.storage === 'object'
            ? String(entry.concept.storage.placement || '')
            : ''
        var folder = placement.replace(/^\/+/, '').split(/[/{]/)[0].toLowerCase()
        if (
          (conceptSlug && address.indexOf(conceptSlug) !== -1) ||
          (entry.blueprint && address.indexOf(entry.blueprint) !== -1) ||
          (folder && address.indexOf(folder) !== -1)
        )
          return entry.blueprint
      }
    }
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    var instances = []
    models.forEach(function (m) {
      if (!m) return
      var storage = m.storage
      var isInstance =
        storage &&
        typeof storage === 'object' &&
        (storage.kind === 'instance' || storage.slug || storage.mode === 'distributed')
      if (!isInstance) return
      var bp = normalizeBlueprintName(m.blueprint || m.family)
      if (bp) instances.push({ blueprint: bp, model: m })
    })
    if (instances.length) {
      var parentPrefix =
        address.lastIndexOf('/') > 0 ? address.slice(0, address.lastIndexOf('/')) : ''
      for (var j = 0; j < instances.length; j++) {
        var inst = instances[j]
        var id = String(inst.model.id || '').toLowerCase()
        if (id === address) return inst.blueprint
        if (
          parentPrefix &&
          (id.indexOf(parentPrefix + '/') === 0 ||
            (inst.model.storage && String(inst.model.storage.container || '').toLowerCase() === parentPrefix))
        )
          return inst.blueprint
      }
      var uniq = []
      instances.forEach(function (x) {
        if (uniq.indexOf(x.blueprint) === -1) uniq.push(x.blueprint)
      })
      if (uniq.length === 1) return uniq[0]
    }
    var list = Array.isArray(elements) ? elements : []
    for (var k = 0; k < list.length; k++) {
      var el = list[k]
      if (!el || elementModelIdOf(el).toLowerCase() !== address) continue
      if (el.blueprint) return normalizeBlueprintName(el.blueprint)
      if (el.concept) {
        var byConcept = blueprintForConcept(el.concept, schema)
        if (byConcept) return byConcept
      }
    }
    return ''
  }

  function modelStewardsFor(modelId, users, meta, schema, elements) {
    var chain = modelAddressChainOf(modelId)
    for (var i = 0; i < chain.length; i++) {
      var hit = usersAtStewardAddress(users, chain[i])
      if (hit.length) return hit
    }
    var bp = blueprintForModelId(modelId, meta, elements)
    if (!bp) bp = distributedBlueprintFor(modelId, meta, schema, elements)
    if (bp) {
      var bpHit = usersAtStewardAddress(users, 'blueprint:' + bp)
      if (bpHit.length) return bpHit
    }
    return []
  }

  function parentRefsOf(el) {
    var refs = []
    function push(value) {
      if (typeof value === 'string' && value.trim()) refs.push(value.trim())
    }
    if (!el) return refs
    push(el.parentSlug)
    push(el.parentId)
    if (typeof el.parent === 'string') push(el.parent)
    var fields = isObject(el.fields) ? el.fields : {}
    push(fields.parent)
    var rels = Array.isArray(el.relations) ? el.relations : []
    rels.forEach(function (r) {
      if (r && String(r.field || '').toLowerCase() === 'parent') push(r.target || r.targetLabel)
    })
    return refs
  }

  function resolveElementRef(ref, owner, elements) {
    var raw = String(ref || '').trim()
    if (!raw) return null
    var cleaned = cleanRefValue(raw)
    var rawLower = raw.replace(/^\[\[|\]\]$/g, '').replace(/^@/, '').toLowerCase()
    var cleanLower = cleaned.toLowerCase()
    var ownerModel = elementModelIdOf(owner).toLowerCase()
    var list = Array.isArray(elements) ? elements : []
    var i
    for (i = 0; i < list.length; i++) {
      var e = list[i]
      if (!e) continue
      var addr = elementAddressOf(e)
      if (addr && (addr === rawLower || addr === ownerModel + '@' + cleanLower)) return e
      if (String(e.id || '').toLowerCase() === rawLower) return e
    }
    for (i = 0; i < list.length; i++) {
      var same = list[i]
      if (!same) continue
      if (ownerModel && elementModelIdOf(same).toLowerCase() !== ownerModel) continue
      var slug = elementSlugOf(same).toLowerCase()
      if (slug && (slug === cleanLower || slug === rawLower)) return same
      if (String(same.name || '').toLowerCase() === cleaned.toLowerCase()) return same
    }
    return null
  }

  function normalizeParentRefToAddress(ref, el) {
    var raw = String(ref || '').trim()
    if (!raw) return ''
    var at = raw.indexOf('@')
    if (at > 0) {
      return (
        raw.slice(0, at).trim().toLowerCase() +
        '@' +
        raw
          .slice(at + 1)
          .split('&')[0]
          .trim()
          .toLowerCase()
      )
    }
    var cleaned = cleanRefValue(raw)
    if (!cleaned) return ''
    var model = elementModelIdOf(el).toLowerCase()
    return model ? model + '@' + cleaned.toLowerCase() : cleaned.toLowerCase()
  }

  function ancestorAddressesOf(el, elements) {
    var out = []
    var seen = {}
    var own = elementAddressOf(el)
    if (own) seen[own] = true
    function add(address) {
      var key = normalizeStewardValue(address)
      if (!key || seen[key]) return
      seen[key] = true
      out.push(key)
    }
    var explicit = Array.isArray(el && el.parentChain)
      ? el.parentChain
      : Array.isArray(el && el.ancestors)
        ? el.ancestors
        : null
    if (explicit) {
      explicit.forEach(function (ref) {
        var resolved = resolveElementRef(ref, el, elements)
        add(resolved ? elementAddressOf(resolved) : normalizeParentRefToAddress(ref, el))
      })
      return out
    }
    var current = el
    var guard = 0
    while (current && guard++ < 64) {
      var refs = parentRefsOf(current)
      if (!refs.length) break
      var parent = resolveElementRef(refs[0], current, elements)
      if (parent) {
        var address = elementAddressOf(parent)
        if (!address || seen[address]) break
        add(address)
        current = parent
      } else {
        add(normalizeParentRefToAddress(refs[0], current))
        break
      }
    }
    return out
  }

  function elementBlueprintName(el, meta, elements, schema) {
    if (el && el.blueprint) return normalizeBlueprintName(el.blueprint)
    var modelId = elementModelIdOf(el)
    var byModel = blueprintForModelId(modelId, meta, elements)
    if (byModel) return byModel
    if (el && el.concept) {
      var byConcept = blueprintForConcept(el.concept, schema)
      if (byConcept) return byConcept
    }
    return distributedBlueprintFor(modelId, meta, schema, elements)
  }

  function stewardsOf(el, users, elements) {
    if (!el) return []
    var list = Array.isArray(users) ? users : consoleUsers
    var all = Array.isArray(elements) ? elements : consoleElements
    var meta = consoleMeta
    var schema = consoleSchema
    var candidates = []
    var seen = {}
    function add(address) {
      var key = normalizeStewardValue(address)
      if (!key || seen[key]) return
      seen[key] = true
      candidates.push(address)
    }
    add(elementAddressOf(el))
    ancestorAddressesOf(el, all).forEach(add)
    modelAddressChainOf(elementModelIdOf(el)).forEach(add)
    var bp = elementBlueprintName(el, meta, all, schema)
    if (bp) add('blueprint:' + bp)
    for (var i = 0; i < candidates.length; i++) {
      var hit = usersAtStewardAddress(list, candidates[i])
      if (hit.length) return hit
    }
    return []
  }

  function findElementByTarget(elements, modelPart, unit) {
    var mdl = String(modelPart || '').trim().toLowerCase()
    var u = String(unit || '').trim().replace(/^@/, '').toLowerCase()
    if (!u) return null
    var list = Array.isArray(elements) ? elements : []
    for (var i = 0; i < list.length; i++) {
      var el = list[i]
      if (!el) continue
      var elModel = elementModelIdOf(el).toLowerCase()
      if (mdl && elModel && elModel !== mdl) continue
      var slug = elementSlugOf(el).toLowerCase()
      var id = String(el.id || '').toLowerCase()
      if (slug && slug === u) return el
      if (id && (id === u || id === mdl + '@' + u)) return el
      if (String(el.name || '').toLowerCase() === u) return el
    }
    return null
  }

  /**
   * Stewards of the deepest existing node a change target addresses (#1637). A change
   * that creates an element or a model names a node the payload does not hold yet: its
   * parent element, then the model, then the model's or distributed concept's blueprint
   * still answer.
   */
  function stewardsOfAddress(address, users, payload) {
    var raw = String(address == null ? '' : address).trim()
    if (!raw) return []
    var list = Array.isArray(users) ? users : consoleUsers
    if (/^blueprint:/i.test(raw)) return usersAtStewardAddress(list, raw)
    var elements = payloadElementsOf(payload)
    var meta = payloadMetaOf(payload)
    var schema = payloadSchemaOf(payload)
    var at = raw.indexOf('@')
    if (at > 0) {
      var modelPart = raw.slice(0, at).trim()
      var unitRaw = raw.slice(at + 1).trim()
      var unit = unitRaw.split('&')[0].trim()
      var existing = findElementByTarget(elements, modelPart, unit)
      if (!existing && unitRaw !== unit) existing = findElementByTarget(elements, modelPart, unitRaw)
      if (existing) return stewardsOfForContext(existing, list, elements, meta, schema)
      var parentPath = unit
      while (parentPath.indexOf('/') !== -1) {
        parentPath = parentPath.slice(0, parentPath.lastIndexOf('/'))
        var parent =
          findElementByTarget(elements, modelPart, parentPath) ||
          findElementByTarget(
            elements,
            modelPart,
            parentPath.slice(parentPath.lastIndexOf('/') + 1),
          )
        if (parent) return stewardsOfForContext(parent, list, elements, meta, schema)
      }
      return modelStewardsFor(modelPart, list, meta, schema, elements)
    }
    return modelStewardsFor(raw, list, meta, schema, elements)
  }

  function stewardsOfForContext(el, list, elements, meta, schema) {
    if (!el) return []
    var candidates = []
    var seen = {}
    function add(address) {
      var key = normalizeStewardValue(address)
      if (!key || seen[key]) return
      seen[key] = true
      candidates.push(address)
    }
    add(elementAddressOf(el))
    ancestorAddressesOf(el, elements).forEach(add)
    modelAddressChainOf(elementModelIdOf(el)).forEach(add)
    var bp = elementBlueprintName(el, meta, elements, schema)
    if (bp) add('blueprint:' + bp)
    for (var i = 0; i < candidates.length; i++) {
      var hit = usersAtStewardAddress(list, candidates[i])
      if (hit.length) return hit
    }
    return []
  }

  function hashParam(doc, name) {
    var hash = String((doc && doc.location && doc.location.hash) || '').replace(/^#/, '')
    var parts = hash.split('&')
    if (parts[0] && parts[0].indexOf('=') === -1) parts.shift()
    try {
      return new URLSearchParams(parts.join('&')).get(name)
    } catch {
      return null
    }
  }

  /**
   * Once per boot: who the users are, which domaiNN the identity belongs to (a scoped
   * console shares its domaiNN's), the #user= deep link, and the datalist every reviewer
   * input points at. The deep link is read here only: tab navigation rebuilds the hash.
   */
  function installConsoleIdentity(doc, meta, elements, schema) {
    consoleUsers = usersOf(elements)
    consoleElements = Array.isArray(elements) ? elements : []
    consoleMeta = isObject(meta) ? meta : null
    if (schema !== undefined) consoleSchema = isObject(schema) ? schema : null
    var domainId = String((meta && meta.domainId) || '').trim()
    identityScope = domainId ? domainId.split('::')[0] : ''
    memoryReviewerName = ''
    var linked = hashParam(doc, 'user')
    if (linked && linked.trim()) setReviewerName(linked.trim())
    if (!doc || !doc.body) return
    var list = doc.getElementById('nn-users-list')
    if (!consoleUsers.length) {
      if (list) list.remove()
      return
    }
    if (!list) {
      list = doc.createElement('datalist')
      list.id = 'nn-users-list'
      doc.body.appendChild(list)
    }
    list.innerHTML = ''
    consoleUsers.forEach(function (u) {
      var opt = doc.createElement('option')
      opt.setAttribute('value', u.username)
      opt.textContent = u.name
      list.appendChild(opt)
    })
  }

  /** Points a reviewer input at the users list when the domaiNN declares users. */
  function offerUsers(input) {
    if (input && consoleUsers.length) input.setAttribute('list', 'nn-users-list')
    return input
  }

  function getReviewerName() {
    var store = null
    try {
      store = safeLocalStorage()
      if (store) {
        var stored = store.getItem(reviewerStorageKey())
        if (stored && typeof stored === 'string' && stored.trim()) {
          var trimmed = stored.trim()
          return trimmed.toLowerCase() === DEFAULT_REVIEWER_NAME ? DEFAULT_REVIEWER_NAME : trimmed
        }
        return DEFAULT_REVIEWER_NAME
      }
    } catch {
      /* storage read failed (private mode / file:// / sandboxed) - use the in-memory name */
    }
    return memoryReviewerName || DEFAULT_REVIEWER_NAME
  }

  function setReviewerName(name) {
    var val = String(name || '').trim() || DEFAULT_REVIEWER_NAME
    if (val.toLowerCase() === DEFAULT_REVIEWER_NAME) val = DEFAULT_REVIEWER_NAME
    try {
      var store = safeLocalStorage()
      if (store) {
        store.setItem(reviewerStorageKey(), val)
        return val
      }
    } catch {
      /* storage write failed (private mode / file:// / sandboxed) - name stays in-memory */
    }
    memoryReviewerName = val === DEFAULT_REVIEWER_NAME ? '' : val
    return val
  }

  /**
   * Asks the person for their name before a Send, because a saved console that names nobody is
   * refused by `import_console` (REVIEWER_REQUIRED). Resolves to the stored name, or to null when
   * the person cancels (which cancels the Send). The placeholder and an empty name are never
   * accepted: the prompt stays open and says why.
   */
  function askReviewerName(doc) {
    var existing = doc.querySelector('[data-nn="reviewer-prompt"]')
    if (existing) {
      var existingInput = existing.querySelector('[data-nn="reviewer-name"]')
      if (existingInput && typeof existingInput.focus === 'function') existingInput.focus()
      return Promise.resolve(null)
    }
    return new Promise(function (resolve) {
      var dialog = doc.createElement('dialog')
      dialog.className = 'nn-export-modal'
      dialog.setAttribute('data-nn', 'reviewer-prompt')
      dialog.setAttribute('aria-label', 'Who is sending this?')
      dialog.innerHTML =
        '<header class="nn-export-head"><h2>Who is sending this?</h2></header>' +
        '<div class="nn-export-body">' +
        '<p>Your name goes into the file so the agent knows who answered. This browser keeps it, so you are asked only once.</p>' +
        '<label class="nn-edit-field-label">Your name ' +
        '<input class="nn-edit-input" data-nn="reviewer-name" type="text" autocomplete="name" />' +
        '</label>' +
        '<p class="nn-edit-error" data-nn="reviewer-error" role="alert" hidden></p>' +
        '</div>' +
        '<footer class="nn-export-actions">' +
        '<span class="nn-export-spacer"></span>' +
        '<button class="nn-export-btn" data-nn="reviewer-cancel" type="button">Cancel</button>' +
        '<button class="nn-export-btn nn-export-primary" data-nn="reviewer-confirm" type="button">Send</button>' +
        '</footer>'
      var input = offerUsers(dialog.querySelector('[data-nn="reviewer-name"]'))
      var error = dialog.querySelector('[data-nn="reviewer-error"]')
      var settled = false
      function finish(result) {
        if (settled) return
        settled = true
        if (typeof dialog.close === 'function' && dialog.open) dialog.close()
        if (dialog.parentNode) dialog.parentNode.removeChild(dialog)
        resolve(result)
      }
      function confirm() {
        var name = input.value.trim()
        if (!name || name.toLowerCase() === DEFAULT_REVIEWER_NAME) {
          error.textContent = 'Type your own name: "' + DEFAULT_REVIEWER_NAME + '" names nobody.'
          error.hidden = false
          if (typeof input.focus === 'function') input.focus()
          return
        }
        finish(setReviewerName(name))
      }
      dialog.querySelector('[data-nn="reviewer-confirm"]').addEventListener('click', confirm)
      dialog.querySelector('[data-nn="reviewer-cancel"]').addEventListener('click', function () {
        finish(null)
      })
      // Escape closes a modal dialog: that is a cancel, not a send.
      dialog.addEventListener('cancel', function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault()
        finish(null)
      })
      input.addEventListener('keydown', function (ev) {
        if (ev && ev.key === 'Enter') confirm()
      })
      ;(doc.body || doc.documentElement).appendChild(dialog)
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', 'true')
      if (typeof input.focus === 'function') input.focus()
    })
  }

