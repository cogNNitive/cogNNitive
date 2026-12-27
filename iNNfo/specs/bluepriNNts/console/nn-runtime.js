/* global module: writable */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./ui-kit.js'), require('./review.js'), require('./studio.js'))
  } else {
    root.nnConsole = factory(root.nnUI, root.nnReview, root.nnStudio)
  }
})(typeof self !== 'undefined' ? self : this, function (UI, Review, Studio) {
  'use strict'

  // D5: the kit is a hard dependency; fail loudly rather than degrade silently.
  if (!UI) throw new Error('nnUI missing: load ui-kit.js first')
  if (!Review) throw new Error('nnReview missing: load review.js first')
  if (!Studio) throw new Error('nnStudio missing: load studio.js first')

  // Release identity. `scripts/lib/console-bundle.js` injects the console package
  // version here at compose time, the same value that forms the bundle banner, so the
  // runtime and the release URL parsed from that banner cannot disagree. A
  // source-module load (tests, direct use) reads that same package file instead. The
  // marker below only exists in the source; it never reaches a composed bundle.
  var CONSOLE_VERSION = '__NN_CONSOLE_RELEASE_VERSION__'
  if (CONSOLE_VERSION === '__NN_CONSOLE_RELEASE_VERSION__' && typeof require === 'function') {
    try {
      CONSOLE_VERSION = String(require('./package.json').version)
    } catch {
      /* no injected version and no package file: a broken build, not a runtime path */
    }
  }

  var REVIEWER_STORAGE_KEY = 'nn_reviewer_name'
  // Fallback reviewer name used when none is stored. Treated as "no identifier"
  // by the export gate so the user must enter a real one before exporting.
  var DEFAULT_REVIEWER_NAME = 'reviewer'
  var MODEL_VERSION_PATTERN = /^V_\d+-\d+-\d+$/
  // `run_start` asks the domain owner's agent to start a procedure run (import_console calls
  // procedure_start); it is never a changeset change, so the export skips it.
  // `run_handoff` records the person's final choice for a completed run (import_console too).
  var ITEM_KINDS = ['correction', 'comment', 'new', 'delete', 'verdict', 'accept_warnings', 'run_start', 'run_handoff']
  // The changeset a direct save files the run requests under. They name a procedure, not a
  // model, so they cannot join a model changeset; this is the model id their file carries.
  var RUN_REQUESTS_MODEL = 'run-requests'
  // The block a changeset uses for a run request. import_console reads it back and starts the
  // run; it is never a change, so nothing here becomes an NN Change block.
  var RUN_REQUEST_BLOCK = '## NN Run Request'
  // Values the `is:` filter operator understands (see matchAtom).
  var KNOWN_IS_VALUES = ['draft', 'reviewed', 'changed', 'active', 'closed']
  var activeState = null

  var CITATION_ORIGIN_LABELS = (UI && UI.CITATION_ORIGIN_LABELS) || {}

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
  }

  function getnnSlug() {
    if (typeof nnSlug !== 'undefined' && nnSlug && nnSlug.slugify) return nnSlug
    if (typeof globalThis !== 'undefined' && globalThis.nnSlug && globalThis.nnSlug.slugify)
      return globalThis.nnSlug
    if (typeof require === 'function') {
      try {
        var mod = require('./nn-slug.generated.js')
        if (mod && mod.slugify) return mod
      } catch {
        /* ignore */
      }
    }
    return null
  }

  function getnnAddress() {
    if (typeof nnAddress !== 'undefined' && nnAddress && nnAddress.parseUnitAddress) return nnAddress
    if (typeof globalThis !== 'undefined' && globalThis.nnAddress && globalThis.nnAddress.parseUnitAddress)
      return globalThis.nnAddress
    if (typeof require === 'function') {
      try {
        var mod = require('./nn-address.generated.js')
        if (mod && mod.parseUnitAddress) return mod
      } catch {
        /* ignore */
      }
    }
    return null
  }

  function canonicalElementAddress(element, fallbackModelId) {
    if (!element) return ''
    if (element.canonicalUnit) return String(element.canonicalUnit)
    var id = String(element.id || '')
    if (id && id.indexOf('@') >= 0) return id
    var modelId = String(element.modelId || fallbackModelId || '')
    var slug = String(element.slug || id || '')
    if (modelId && slug) return modelId + '@' + slug
    return element.modelFile || element.location || element.modelTitle || id || ''
  }

  function safeDecodeURIComponent(text) {
    try {
      return decodeURIComponent(text)
    } catch {
      return text
    }
  }

  function isKnownViewTabId(id, tabsList) {
    if (!id) return false
    if (Array.isArray(tabsList) && tabsList.some(function (t) { return t && t.id === id })) return true
    return (
      id === 'navigator' ||
      id === 'unified-explorer' ||
      id === 'explorer' ||
      id === 'structure' ||
      id === 'domain' ||
      id === 'alerts' ||
      id === 'users' ||
      id === 'versions' ||
      id === 'map' ||
      id === 'metamodel' ||
      id === 'matrices' ||
      id === 'files' ||
      id === 'review'
    )
  }

  function formatQueryString(entries) {
    var parts = []
    ;(entries || []).forEach(function (pair) {
      if (!pair || !pair[0] || !pair[1]) return
      var k = encodeURIComponent(String(pair[0]))
      // Preserve canonical address punctuation (@, :, /) literally in query values.
      var v = encodeURIComponent(String(pair[1]))
        .replace(/%40/g, '@')
        .replace(/%3A/gi, ':')
        .replace(/%2F/gi, '/')
      parts.push(k + '=' + v)
    })
    return parts.join('&')
  }

  function parseAddressHash(hash, opts) {
    var raw = String(hash || '').replace(/^#/, '')
    if (!raw) return null
    var qIdx = raw.indexOf('?')
    var headPart = qIdx === -1 ? raw : raw.slice(0, qIdx)
    var queryStr = qIdx === -1 ? '' : raw.slice(qIdx + 1)
    if (!headPart || headPart.indexOf('=') !== -1) return null
    var tabsList = opts && opts.tabs
    var firstAmp = headPart.indexOf('&')
    var leading = firstAmp === -1 ? headPart : headPart.slice(0, firstAmp)
    if (isKnownViewTabId(leading, tabsList)) return null
    var addr = safeDecodeURIComponent(headPart)
    var models = (opts && opts.models) || (consoleMeta && Array.isArray(consoleMeta.models) ? consoleMeta.models : [])
    var elements = (opts && opts.elements) || consoleElements || []
    if (addr.indexOf('el-') === 0) {
      var modelHead = addr.split('@')[0]
      if (!models.some(function (m) { return m && String(m.id) === modelHead })) return null
    }
    var directEl = null
    for (var i = 0; i < elements.length; i++) {
      var cand = elements[i]
      if (!cand) continue
      if (String(cand.id) === addr || (cand.modelId && String(cand.modelId) + '@' + String(cand.id) === addr)) {
        directEl = cand
        break
      }
    }
    var addrApi = getnnAddress()
    var parsed = addrApi && addrApi.parseUnitAddress ? addrApi.parseUnitAddress(addr) : null
    if (!parsed && !directEl) return null
    if (parsed && parsed.kind === 'document') {
      var hasDocModel = models.some(function (m) { return m && String(m.id) === parsed.modelId })
      if (!hasDocModel && addr.indexOf('/') === -1) return null
    }
    return {
      address: addr,
      parsed: parsed,
      directElement: directEl,
      params: new URLSearchParams(queryStr),
    }
  }

  function canonicalNavigatorAddress(next) {
    if (!next) return ''
    if (next.address && !next.focus && !next.concept && !next.element && !next.field && !next.matrix) {
      return String(next.address)
    }
    if (next.element) {
      var elStr = String(next.element)
      if (next.address && String(next.address).indexOf(elStr + '&') === 0) return String(next.address)
      if (elStr.indexOf('@') >= 0) return elStr
      return next.focus ? String(next.focus) + '@' + elStr : elStr
    }
    if (next.matrix && next.focus) {
      return String(next.focus) + '@matrix:' + slugify(next.matrix)
    }
    if (next.concept && next.field && next.focus) {
      if (next.address && String(next.address).indexOf('specs/') === 0) return String(next.address)
      return String(next.focus) + '@concept:' + slugify(next.concept) + '&' + String(next.field)
    }
    if (next.concept && next.focus) {
      return String(next.focus) + '@concept:' + slugify(next.concept)
    }
    if (next.focus) {
      return String(next.focus)
    }
    if (next.address === 'domaiNN_NN.md') return 'domaiNN_NN.md'
    return ''
  }

  function formatNavigatorHash(next) {
    var addr = canonicalNavigatorAddress(next)
    var base = '#' + (addr || 'navigator')
    var sep = addr ? '?' : '&'
    var qStr = formatQueryString([
      ['step', next && next.step],
      ['run', next && next.run],
      ['from', next && next.from],
      ['q', next && next.q],
      ['sort', next && next.sort],
      ['dir', next && next.sort ? next.dir : ''],
      ['g', next && next.g],
    ])
    return qStr ? base + sep + qStr : base
  }

  function slugify(value) {
    var slugMod = getnnSlug()
    var raw = slugMod ? slugMod.slugify(String(value == null ? '' : value)) : ''
    return raw || 'feedback'
  }

  // D4: exports are named after the immutable knowledge_slug, never the human
  // title. An explicit slug wins; otherwise the model id (then title) is slugified.
  function modelSlugOf(state) {
    var s = isObject(state) ? state : {}
    var slugMod = getnnSlug()
    var candidates = [s.modelSlug, s.modelId, s.modelTitle]
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i]
      if (typeof c !== 'string' || !c.trim()) continue
      var out = slugMod ? slugMod.slugify(c) : ''
      if (out) return out
    }
    // Nothing slugifies (e.g. a non-Latin title with no ASCII id): derive a
    // stable suffix from the title so distinct models never share a filename.
    var seed = [s.modelTitle, s.modelId].filter(function (v) {
      return typeof v === 'string' && v.trim()
    })[0]
    return 'model-' + shortHash(seed || '')
  }

  // FNV-1a (32-bit) rendered as 8 lowercase hex digits; deterministic across runs.
  function shortHash(text) {
    var h = 0x811c9dc5
    var str = String(text)
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i)
      h = Math.imul(h, 0x01000193) >>> 0
    }
    return ('00000000' + h.toString(16)).slice(-8)
  }

  function slugifyReviewer(value) {
    var text = String(value == null ? '' : value)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .replace(/[\s-]+/g, '_')
      .replace(/[^a-z0-9_]+/g, '')
      .replace(/^_+|_+$/g, '')
      .replace(/_{2,}/g, '_')
    return text || DEFAULT_REVIEWER_NAME
  }

  /**
   * Web storage access that survives a sandboxed document.
   *
   * In an iframe without `allow-same-origin` (IDE side panels, preview panes)
   * reading `localStorage` THROWS instead of returning undefined, so a
   * `typeof` guard on it never reaches its fallback: `typeof` still evaluates
   * the getter. Callers treat null as "unavailable", which keeps the console
   * working with an in-memory store.
   */
  function safeLocalStorage() {
    try {
      return localStorage || null
    } catch {
      return null
    }
  }

  // The name kept for this page when web storage is unavailable (sandboxed document, private
  // mode), so a person asked for their name once is not asked again before the page closes.
  var memoryReviewerName = ''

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

  function pad2(n) {
    return (n < 10 ? '0' : '') + n
  }

  // A changeset name carries the runner's UTC stamp, `YYYYMMDDTHHMMSSZ` (nn-core
  // `formatUtcStamp`), so a download sorts beside the changesets the runner writes.
  function changesetStampOf(when) {
    var d = when instanceof Date ? when : new Date(when)
    if (isNaN(d.getTime())) throw new Error('nn-console: invalid date for filename stamp')
    return (
      d.getUTCFullYear() +
      pad2(d.getUTCMonth() + 1) +
      pad2(d.getUTCDate()) +
      'T' +
      pad2(d.getUTCHours()) +
      pad2(d.getUTCMinutes()) +
      pad2(d.getUTCSeconds()) +
      'Z'
    )
  }

  function parseConfig(raw) {
    var fallback = { needs: [], runtime: {} }
    if (!raw || typeof raw !== 'string') return fallback
    try {
      var parsed = JSON.parse(raw)
      if (!isObject(parsed)) return fallback
      var needs = Array.isArray(parsed.needs)
        ? parsed.needs.filter(function (n) {
            return typeof n === 'string'
          })
        : []
      var runtime = isObject(parsed.runtime) ? parsed.runtime : {}
      var defaultView = typeof parsed.defaultView === 'string' ? parsed.defaultView : ''
      return { needs: needs, runtime: runtime, defaultView: defaultView }
    } catch {
      return fallback
    }
  }

  function hasNeed(config, need) {
    if (!config || !Array.isArray(config.needs)) return false
    return config.needs.indexOf(need) !== -1
  }

  function slotText(doc, id) {
    if (!doc || typeof doc.getElementById !== 'function') return ''
    var el = doc.getElementById(id)
    if (!el) return ''
    return (el.textContent || '').trim()
  }

  /**
   * The per-view facts the exporter collected (decision A12). Absent (an older shell or
   * a domain whose views ship no data module) means an empty map, never undefined; a
   * corrupt slot is loud, like every other slot.
   */
  function parseViewData(raw) {
    var text = String(raw == null ? '' : raw).trim()
    if (text === '') return {}
    var parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      throw new Error('nn-console: nn-view-data slot holds corrupt JSON')
    }
    if (!isObject(parsed)) {
      throw new Error('nn-console: the nn-view-data slot must decode to a JSON object')
    }
    return parsed
  }

  function parseSlots(schemaRaw, modelRaw) {
    var schema
    var model
    try {
      schema = JSON.parse(String(schemaRaw || '').trim() || '{}')
    } catch {
      throw new Error('nn-console: nn-schema slot holds corrupt JSON')
    }
    try {
      model = JSON.parse(String(modelRaw || '').trim() || '{}')
    } catch {
      throw new Error('nn-console: nn-model slot holds corrupt JSON')
    }
    if (!isObject(schema) || !isObject(model)) {
      throw new Error('nn-console: slots must decode to JSON objects')
    }
    // The ledger is embedded once; history and the Change units are built from it here.
    UI.expandLedger(model)
    return { schema: schema, model: model }
  }

  // The nn-model slot (`<script type="application/x-nn-deflate-base64">`) holds the
  // payload JSON compressed with deflate-raw and encoded as base64: one format, no plain
  // JSON reader. The browser decodes it once, asynchronously, before the synchronous
  // `boot`; the decoded text is kept per document so a snapshot save starts from it.
  // Drafts and UI state live in the plain JSON nn-drafts slot instead.
  var decodedModels = typeof WeakMap === 'function' ? new WeakMap() : null

  function base64ToBytes(text) {
    var binary = atob(String(text).replace(/\s+/g, ''))
    var bytes = new Uint8Array(binary.length)
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  }

  function bytesToBase64(bytes) {
    var parts = []
    for (var i = 0; i < bytes.length; i += 0x8000) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)))
    }
    return btoa(parts.join(''))
  }

  function compressionUnsupported(api) {
    var err = new Error(
      'This console cannot open in this browser: it needs ' +
        api +
        ' to read its embedded data. ' +
        'Open the file in a current version of Chrome, Edge, Firefox or Safari.',
    )
    err.code = 'NN_COMPRESSION_UNSUPPORTED'
    return err
  }

  /** Decodes the text of an nn-model slot to the payload JSON text ('' for an empty slot). */
  function decodeModelText(encoded) {
    var text = String(encoded == null ? '' : encoded).trim()
    if (text === '') return Promise.resolve('')
    if (typeof DecompressionStream !== 'function' || typeof Response !== 'function') {
      return Promise.reject(compressionUnsupported('DecompressionStream'))
    }
    var corrupt = function () {
      return new Error('nn-console: nn-model slot holds corrupt compressed data')
    }
    var bytes
    try {
      bytes = base64ToBytes(text)
    } catch {
      return Promise.reject(corrupt())
    }
    return Promise.resolve()
      .then(function () {
        var stream = new Response(bytes).body.pipeThrough(new DecompressionStream('deflate-raw'))
        return new Response(stream).text()
      })
      .catch(function () {
        throw corrupt()
      })
  }

  /** Encodes payload JSON text the way the exporter writes the nn-model slot. */
  function encodeModelText(json) {
    if (typeof CompressionStream !== 'function' || typeof Response !== 'function') {
      return Promise.reject(compressionUnsupported('CompressionStream'))
    }
    return Promise.resolve().then(function () {
      var stream = new Response(String(json)).body.pipeThrough(new CompressionStream('deflate-raw'))
      return new Response(stream).arrayBuffer().then(function (buffer) {
        return bytesToBase64(new Uint8Array(buffer))
      })
    })
  }

  /** Decodes the document's nn-model slot and remembers the result for `boot`. */
  function decodeModelSlot(doc) {
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return Promise.reject(new Error('nn-console: no document to decode'))
    return decodeModelText(slotText(active, 'nn-model')).then(function (text) {
      if (decodedModels) decodedModels.set(active, text)
      return text
    })
  }

  /** The decoded payload JSON text of the document's nn-model slot ('' when the slot is empty). */
  function modelSlotText(doc) {
    if (decodedModels && decodedModels.has(doc)) return decodedModels.get(doc)
    if (slotText(doc, 'nn-model') === '') return ''
    throw new Error(
      'nn-console: the nn-model slot is compressed; await decodeModelSlot(document) before boot()',
    )
  }

  /** The nn-drafts slot: `{ drafts, uiState }` in plain JSON, `{}` when the console is fresh. */
  function parseDraftsSlot(raw) {
    var text = String(raw == null ? '' : raw).trim()
    if (text === '') return {}
    var parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      throw new Error('nn-console: nn-drafts slot holds corrupt JSON')
    }
    if (!isObject(parsed)) {
      throw new Error('nn-console: the nn-drafts slot must decode to a JSON object')
    }
    return parsed
  }

  /** A visible message in place of a blank page when the console cannot start. */
  function showBootError(doc, err) {
    if (!doc || !doc.body || typeof doc.createElement !== 'function') return null
    var box = doc.getElementById('nn-boot-error') || doc.createElement('div')
    box.id = 'nn-boot-error'
    box.className = 'nn-boot-error'
    box.setAttribute('role', 'alert')
    if (box.style) {
      box.style.cssText =
        'margin:24px;padding:16px 20px;border:1px solid #b91c1c;border-radius:8px;' +
        'background:#fef2f2;color:#7f1d1d;font:15px/1.5 system-ui,sans-serif'
    }
    var message = (err && err.message) || String(err)
    box.textContent =
      err && err.code === 'NN_COMPRESSION_UNSUPPORTED'
        ? message
        : 'The console could not start: ' + message
    if (!box.parentNode) doc.body.insertBefore(box, doc.body.firstChild)
    return box
  }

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

  /* Browser console: banner, rail, search, cards, matrices, drafts, export modal.
     Runs only where document/localStorage exist; pure helpers above stay DOM-free. */

  // Escape untrusted text before it is concatenated into an innerHTML string.
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  // Transient message for feedback and notifications.
  // Replaces any previous toast instead of stacking them.
  function showToast(doc, message, tone, action) {
    if (!doc || !doc.body || typeof doc.createElement !== 'function') return null
    var old = doc.querySelector('[data-nn="toast"]')
    if (old && old.parentNode) old.parentNode.removeChild(old)
    var toast = doc.createElement('div')
    toast.setAttribute('data-nn', 'toast')
    toast.setAttribute('role', tone === 'error' ? 'alert' : 'status')
    toast.className = 'nn-toast'
    var bg = tone === 'error' ? '#7f1d1d' : '#171717'
    toast.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:10000;max-width:380px;padding:10px 16px;' +
      'border-radius:6px;background:' +
      bg +
      ';color:#ffffff;font-size:13px;font-weight:500;' +
      'box-shadow:0 10px 30px rgba(0,0,0,.25);display:flex;align-items:center;gap:8px;' +
      'font-family:var(--nn-font, sans-serif);line-height:1.4;'
    var msgSpan = doc.createElement('span')
    msgSpan.textContent = String(message)
    toast.appendChild(msgSpan)
    if (action && typeof action.onClick === 'function') {
      var btn = doc.createElement('button')
      btn.type = 'button'
      btn.className = 'nn-toast-action'
      btn.textContent = String(action.label || 'Undo')
      btn.addEventListener('click', function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation()
        if (toast.parentNode) toast.parentNode.removeChild(toast)
        action.onClick()
      })
      toast.appendChild(btn)
    }
    doc.body.appendChild(toast)
    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast)
    }, 4500)
    return toast
  }

  function notifyStoreError(doc, err) {
    showToast(
      doc,
      'Your change could not be saved (browser storage is full or blocked). It stays in this tab only: export your changes now.' +
        (err && err.name ? ' [' + err.name + ']' : ''),
    )
  }

  function el(tag, cls, text) {
    var node = typeof document !== 'undefined' ? document.createElement(tag) : null
    if (!node) return null
    if (cls) node.className = cls
    if (text != null) node.textContent = String(text)
    return node
  }

  // Only http(s) and relative source URLs become links; any other scheme
  // (javascript:, data:, ...) is rejected. Returns '' when unsafe. Delegates to
  // UI.safeHref when available.
  function safeSourceHref(url) {
    if (UI && typeof UI.safeHref === 'function') {
      return UI.safeHref(url)
    }
    var raw = String(url == null ? '' : url).trim()
    if (!raw) return ''
    var hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)
    var safe = hasScheme ? /^https?:/i.test(raw) : !/^[\s\\]|^\/\/\s*$/.test(raw)
    return safe ? raw : ''
  }

  // The version a console displays comes from the domain meta `models[]` (D4): the
  // real per-model `knowledge_version`. There is no `meta.modelVersion` fallback — a
  // domain with zero or several models has no single version to show. Staleness is
  // per draft (`base_hash`), never a store-level version.
  function domainModelVersion(meta) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    return models.length === 1 && models[0] ? String(models[0].version || '') : ''
  }

  // The console header (`.nn-navbar`) carries the model identity: the title in
  // `#nn-domain-title` (the single model's title when scoped, else `meta.title`),
  // an optional `.nn-scope-label`, and an extra meta line in `#nn-navbar-extra`
  // (Template, Version, Generated). Every value is rendered as text, so a hostile
  // title stays inert; a field absent from `meta` is omitted, never a placeholder.
  function renderNavbarIdentity(doc, meta) {
    meta = meta || {}
    var models = Array.isArray(meta.models) ? meta.models : []
    var titleEl = doc.getElementById('nn-domain-title')
    if (titleEl) {
      var singleTitle =
        models.length === 1 && models[0] && models[0].title ? String(models[0].title) : ''
      var title = singleTitle || String(meta.title || meta.model || 'iNNfo Console')
      // A whole-domaiNN console titles itself "<model> Domain" (export-console).
      // The header reads better as just "<model>"; the domain record and the
      // changeset title keep the full "<model> Domain" elsewhere.
      var domainModel = meta.model != null ? String(meta.model) : ''
      if (
        !singleTitle &&
        domainModel &&
        title.toLowerCase() === (domainModel + ' domain').toLowerCase()
      ) {
        title = domainModel
      }
      titleEl.textContent = title
    }

    var label = meta.consoleScope && meta.consoleScope.label
    var labelEl = doc.querySelector('.nn-scope-label')
    if (label) {
      if (!labelEl) {
        labelEl = doc.createElement('span')
        labelEl.className = 'nn-scope-label'
        if (titleEl && titleEl.parentNode) {
          titleEl.parentNode.insertBefore(labelEl, titleEl.nextSibling)
        } else if (titleEl) {
          titleEl.appendChild(labelEl)
        }
      }
      labelEl.textContent = String(label)
    } else if (labelEl && labelEl.parentNode) {
      labelEl.parentNode.removeChild(labelEl)
    }

    var origin = originOfDocument(doc)
    renderCopyWarning(doc, origin)
    var host = doc.getElementById('nn-navbar-extra')
    if (host) {
      var first = models[0] || null
      var parts = []
      var template = (first && first.blueprint) || meta.template
      var version = first && first.version
      if (template) parts.push('Template ' + String(template))
      if (version) parts.push('Version ' + String(version))
      if (meta.generated) {
        var stamp = String(meta.generated)
          .replace('T', ' ')
          .replace(/\..*/, '')
          .replace(/Z$/, '')
          .trim()
        parts.push('Generated ' + stamp + ' UTC')
      }
      host.textContent = ''
      if (origin) {
        var badge = doc.createElement('span')
        badge.className = 'nn-copy-badge'
        badge.setAttribute('title', 'Exported from ' + origin.root)
        badge.textContent = copyBadgeText(origin)
        host.appendChild(badge)
      }
      if (parts.length || origin) {
        var infoBtn = doc.createElement('button')
        // The same button as Save Snapshot and Copy AI Prompt, icon only, so the
        // header reads as one family instead of a stray glyph beside the title.
        infoBtn.className = 'nn-navbar-action-btn nn-navbar-info-btn'
        infoBtn.type = 'button'
        infoBtn.setAttribute('aria-label', 'Domain info')
        infoBtn.setAttribute('title', 'About this domain: template, version and export copy')
        infoBtn.innerHTML = '<span class="nn-btn-icon">' + UI.icon('info', 15) + '</span>'

        var popover = doc.createElement('div')
        popover.className = 'nn-navbar-info-popover'
        popover.style.display = 'none'

        var popoverLines = []
        if (template)
          popoverLines.push('<div><strong>Template:</strong> ' + String(template) + '</div>')
        if (version)
          popoverLines.push('<div><strong>Version:</strong> ' + String(version) + '</div>')
        if (meta.generated) {
          var stamp = String(meta.generated)
            .replace('T', ' ')
            .replace(/\..*/, '')
            .replace(/Z$/, '')
            .trim()
          popoverLines.push('<div><strong>Generated:</strong> ' + stamp + ' UTC</div>')
        }
        if (origin) {
          popoverLines.push('<div><strong>Copy root:</strong> ' + escapeHtml(origin.root) + '</div>')
          if (origin.worktree)
            popoverLines.push('<div><strong>Worktree:</strong> ' + escapeHtml(origin.worktree) + '</div>')
          if (origin.branch)
            popoverLines.push('<div><strong>Branch:</strong> ' + escapeHtml(origin.branch) + '</div>')
          if (origin.head)
            popoverLines.push('<div><strong>HEAD:</strong> ' + escapeHtml(origin.head) + '</div>')
          if (typeof origin.dirty === 'number')
            popoverLines.push(
              '<div><strong>Uncommitted:</strong> ' + escapeHtml(origin.dirty) + '</div>',
            )
        }
        popover.innerHTML = popoverLines.join('')

        infoBtn.addEventListener('click', function (ev) {
          ev.stopPropagation()
          popover.style.display = popover.style.display === 'none' ? 'block' : 'none'
        })

        doc.addEventListener('click', function (ev) {
          if (!popover.contains(ev.target) && ev.target !== infoBtn) {
            popover.style.display = 'none'
          }
        })

        var brand = doc.querySelector('.nn-brand')
        if (brand && !brand.querySelector('.nn-navbar-info-btn')) {
          brand.style.position = 'relative'
          brand.appendChild(infoBtn)
          brand.appendChild(popover)
        }
      }
      if (meta.sourceUrl) {
        var href = safeSourceHref(meta.sourceUrl)
        if (href) {
          var link = doc.createElement('a')
          link.className = 'nn-source-link'
          link.setAttribute('href', href)
          link.setAttribute('target', '_blank')
          link.setAttribute('rel', 'noopener')
          link.textContent = 'source'
          host.appendChild(link)
        } else {
          // Unsafe or absent scheme: shown as plain text, never a link.
          host.appendChild(doc.createTextNode(String(meta.sourceUrl).trim()))
        }
      }
    }
  }

  /**
   * A visible warning when a console opened from a file: URL sits outside the root that
   * exported it: its drafts and saves belong to that copy, not to the folder it is open from.
   */
  function renderCopyWarning(doc, origin) {
    var old = doc.querySelector('.nn-copy-warning')
    if (old && old.parentNode) old.parentNode.removeChild(old)
    var win = doc.defaultView
    if (!origin || !win || !openedElsewhere(origin, win.location) || !doc.body) return
    var bar = doc.createElement('div')
    bar.className = 'nn-copy-warning'
    bar.setAttribute('role', 'alert')
    bar.textContent =
      'This console was generated in ' +
      origin.root +
      ' but is open from another folder. Its drafts belong to the copy in ' +
      origin.root +
      '; regenerate the console in this folder to work on this copy.'
    doc.body.insertBefore(bar, doc.body.firstChild)
  }

  // Inline reviewer identity field for the header: a labelled text input whose
  // editability is self-evident (no pencil emoji). Persists to localStorage.
  function buildReviewerChip(doc) {
    var chip = doc.createElement('label')
    chip.className = 'nn-reviewer-chip'
    var label = doc.createElement('span')
    label.className = 'nn-reviewer-label'
    label.textContent = 'Reviewer'
    var input = doc.createElement('input')
    input.className = 'nn-reviewer-name'
    input.type = 'text'
    offerUsers(input)
    input.setAttribute('aria-label', 'Reviewer name')
    var current = getReviewerName()
    // Nudge: the default is a SHARED pseudonym, so several reviewers would collapse
    // into one author. Flag it until it is set.
    if (current === DEFAULT_REVIEWER_NAME) {
      chip.setAttribute('data-default', 'true')
      chip.setAttribute('title', 'Set your identifier so your proposals are attributed to you')
    }
    input.value = current === DEFAULT_REVIEWER_NAME ? '' : current
    input.placeholder = DEFAULT_REVIEWER_NAME
    var avatarSlot = doc.createElement('span')
    avatarSlot.className = 'nn-reviewer-avatar'
    function syncAvatar() {
      avatarSlot.innerHTML = ''
      var chosen = userNamed(getReviewerName())
      if (chosen) avatarSlot.appendChild(renderAvatar(doc, chosen, 18))
    }
    input.addEventListener('change', function () {
      setReviewerName(input.value)
      input.value = getReviewerName() === DEFAULT_REVIEWER_NAME ? '' : getReviewerName()
      syncAvatar()
      var st = doc.__nnConsoleState || activeState
      if (st && typeof st.refreshUi === 'function') st.refreshUi()
    })
    chip.appendChild(label)
    chip.appendChild(input)
    chip.appendChild(avatarSlot)
    syncAvatar()
    return chip
  }

  // A draft lives only in this console until it is sent: the count in the button label
  // was a quiet number, and the toast is transient by design. While the store is
  // non-empty the Send button is the durable signal (red + pulse, the pulse is
  // decoration) and `beforeunload` asks before the tab takes those drafts with it.
  // Both read the store count, never a per-model flag, so every view that proposes
  // through `ctx.store` gets the same treatment.
  var UNSENT_GUARD_KEY = '__nnUnsentUnloadGuard'

  function applyUnsentSignal(doc, count) {
    var btn =
      doc && doc.querySelector
        ? doc.querySelector('#nn-navbar-actions [data-nn="export-menu"]')
        : null
    if (!btn) return
    if (count > 0) {
      btn.setAttribute('data-nn-unsent', 'true')
      btn.setAttribute(
        'title',
        count === 1
          ? '1 change or action lives only in this console until you send it. Open to send, copy or review it.'
          : count +
              ' changes and actions live only in this console until you send them. Open to send, copy or review them.',
      )
    } else {
      btn.removeAttribute('data-nn-unsent')
      btn.setAttribute('title', 'Everything you can hand back, in one place')
    }
  }

  // Armed while the store is non-empty and released when it empties, so the warning
  // describes the current state instead of staying latched on a stale count.
  function setUnloadGuard(win, armed) {
    if (!win || typeof win.addEventListener !== 'function') return
    var current = win[UNSENT_GUARD_KEY]
    if (armed && !current) {
      current = function (ev) {
        if (!ev) return ''
        if (typeof ev.preventDefault === 'function') ev.preventDefault()
        // Engines read `returnValue`; a programmatic dispatch in a test reads neither.
        ev.returnValue = ''
        return ''
      }
      win[UNSENT_GUARD_KEY] = current
      win.addEventListener('beforeunload', current)
      return
    }
    if (!armed && current) {
      win.removeEventListener('beforeunload', current)
      win[UNSENT_GUARD_KEY] = null
    }
  }

  function renderBanner(doc, meta, needs, draftCount, onReviewerChange, state) {
    var banner = doc.getElementById('nn-feedback-banner') || doc.getElementById('nn-banner')
    if (!banner) return
    banner.innerHTML = ''
    var title = el('span', 'nn-banner-title', null)
    if (title) {
      title.appendChild(
        UI.Ku(
          'document',
          {
            id: meta.modelId || meta.model || 'model',
            label: String(meta.title || meta.model || 'iNNfo Console'),
          },
          { doc: doc },
        ),
      )
    }
    var version = el('span', 'nn-banner-version', ' ' + domainModelVersion(meta))
    var draftsBadge = el('span', 'nn-banner-drafts', ' unsent: ' + (draftCount || 0))
    draftsBadge.setAttribute('data-nn', 'draft-count')

    banner.appendChild(title)
    banner.appendChild(version)
    banner.appendChild(draftsBadge)

    // No store-level staleness: staleness is per draft (`base_hash`), surfaced by
    // the review tab, never by the banner.

    // Reviewer identity: an inline editable field in the header (no emoji, no
    // separate modal — the input itself signals editability).
    banner.appendChild(buildReviewerChip(doc))

    // No export control of its own: `Send` in the navbar actions is the one action, and
    // the pending list behind it is the review dialog's read-only list.
    applyUnsentSignal(doc, draftCount)
  }

  var FILTER_BAR_COLLAPSE_KEY = 'nn.console.filterBarCollapsed'

  function readFilterBarCollapsed(doc) {
    try {
      var ls = (doc && doc.defaultView && doc.defaultView.localStorage) || safeLocalStorage()
      return !!(ls && ls.getItem(FILTER_BAR_COLLAPSE_KEY) === '1')
    } catch {
      return false
    }
  }

  function writeFilterBarCollapsed(doc, collapsed) {
    try {
      var ls = (doc && doc.defaultView && doc.defaultView.localStorage) || safeLocalStorage()
      if (ls) ls.setItem(FILTER_BAR_COLLAPSE_KEY, collapsed ? '1' : '0')
    } catch {
      // ignore storage quota / privacy restrictions
    }
  }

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
        splitPipeValues(op.val).forEach(function (v) {
          var lv = v.toLowerCase()
          if (activeConcepts.indexOf(lv) === -1) activeConcepts.push(lv)
        })
      }
    })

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
        var sInput = el('input', 'nn-facet-search-input')
        sInput.type = 'search'
        sInput.placeholder = 'Filter models\u2026'
        sInput.addEventListener('click', function (e) {
          e.stopPropagation()
        })
        sInput.addEventListener('input', function () {
          var needle = String(sInput.value || '').trim().toLowerCase()
          menu.querySelectorAll('[data-model-title]').forEach(function (row) {
            var title = row.getAttribute('data-model-title') || ''
            row.style.display = !needle || title.indexOf(needle) !== -1 ? '' : 'none'
          })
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
            }) || { name: activeConcepts[0] }).name)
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
        var tab = parseViewHash(loc.hash).tab || 'explorer'
        var sortUpdates =
          sortState && sortState.key ? { sort: sortState.key, dir: sortState.dir || 'asc' } : null
        var url =
          String(loc.href).split('#')[0] +
          buildViewHash(tab, activeQuery || '', loc.hash, sortUpdates)
        copyTextToClipboard(doc, url).then(function (copied) {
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
            return (hit && hit.name) || v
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
        var tSearch = el('input', 'nn-facet-search-input')
        tSearch.type = 'search'
        tSearch.placeholder = 'Search tags\u2026'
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
        tSearch.addEventListener('input', function () {
          var needle = String(tSearch.value || '').trim().toLowerCase()
          chipGrid.querySelectorAll('[data-tag-chip]').forEach(function (chip) {
            var val = String(chip.getAttribute('data-tag-chip') || '').toLowerCase()
            chip.style.display = !needle || val.indexOf(needle) !== -1 ? '' : 'none'
          })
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
          var targetTab = parsedHash.tab || (named.activeTab ? String(named.activeTab) : '') || 'explorer'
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
    if (scopeHost && (hubFacetNodes.length > 0 || hubQuickNodes.length > 0)) {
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
    if (activeHost && (parsed.operators.length > 0 || parsed.textTokens.length > 0)) {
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
          var cDisplay = (matchedConcept && matchedConcept.name) || op.rawVal || op.val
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


  // Retired in favor of ScopeFilterBar: retained as a graceful no-op so legacy shells
  // or external callers invoking `nnConsole.renderRail` or declaring `concept-rail` never fail.
  function renderRail() {}

  // ---- Concept guidance panel ----------------------------------------------
  // Parity with the editor's RightGuidanceSidebar: when a single concept is in
  // focus (selected through the rail, i.e. a `concept:` filter), show its
  // description, field schema, markers and matrices in a right sidebar.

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
    var gMeta = conceptMetaOf(schema && schema.concepts, name)
    var head = el('div', 'nn-guide-head')
    var badge =
      UI && typeof UI.Ku === 'function'
        ? UI.Ku(
            'section',
            {
              model: modelId || '',
              concept: name,
              label: name,
              index: gMeta.index,
              color: gMeta.color,
            },
            { doc: doc },
          )
        : el('span', 'nn-card-concept-badge badge badge-sm', name)
    head.appendChild(badge)

    var count = counts && counts[name] != null ? counts[name] : null
    if (count != null) {
      head.appendChild(
        el('span', 'nn-guide-meta', count + ' ' + (count === 1 ? 'element' : 'elements')),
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

    var description = concept.description || concept.summary || ''
    if (description) host.appendChild(el('p', 'nn-guide-desc', String(description)))

    var fields = guideFieldsFor(concept, schema)
    if (fields.length) {
      var fs = el('section', 'nn-guide-section')
      fs.appendChild(el('h4', 'nn-guide-title', 'Fields (' + fields.length + ')'))
      var fdl = el('dl', 'nn-guide-list nn-guide-field-list')
      fields.forEach(function (f) {
        if (!f) return
        var label = f.label || f.name
        if (label == null) return
        var dt = el('dt', 'nn-guide-field-dt')
        var declaredBy = f.declaredBy || {}
        dt.appendChild(
          UI.Ku(
            'field',
            {
              family: declaredBy.family || modelId || '',
              concept: f.concept || name,
              name: f.name || label,
              label: String(label),
              vtype: f.type || f.widget,
            },
            { doc: doc },
          ),
        )
        var dd = el('dd', 'nn-guide-field-dd')
        var fTypeStr = String(f.type || f.widget || 'string')
        var tBadge = el('span', 'nn-ku-field-type', fTypeStr)
        dd.appendChild(tBadge)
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
        fdl.appendChild(dt)
        fdl.appendChild(dd)
      })
      fs.appendChild(fdl)
      host.appendChild(fs)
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
        host.appendChild(cvs)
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
      host.appendChild(mts)
    }
  }

  var SLOT_HEX_PALETTE = [
    '#3b82f6', // 1: blue
    '#8b5cf6', // 2: violet
    '#14b8a6', // 3: teal
    '#f59e0b', // 4: amber
    '#ec4899', // 5: pink
    '#22c55e', // 6: green
    '#f97316', // 7: orange
    '#6366f1', // 8: indigo
    '#ef4444', // 9: red
    '#eab308', // 10: yellow
    '#a855f7', // 11: purple
    '#6b7280', // 12: grey
  ]

  function conceptMetaOf(concepts, name) {
    var list = Array.isArray(concepts) ? concepts : []
    var idx = -1
    var found = null
    var target = String(name || '').toLowerCase()
    for (var i = 0; i < list.length; i++) {
      var c = list[i]
      var cName = typeof c === 'string' ? c : c && c.name
      if (cName === name || (target && String(cName || '').toLowerCase() === target)) {
        idx = i
        found = typeof c === 'object' ? c : null
        break
      }
    }
    if (idx === -1) {
      var h = 0
      for (var j = 0; j < target.length; j++) h = (h * 31 + target.charCodeAt(j)) >>> 0
      idx = target ? h % 12 : 0
    }
    var rawColor = found && found.color ? String(found.color).trim() : undefined
    var safeRaw =
      rawColor && /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{2,20})$/.test(rawColor) ? rawColor : undefined
    var slot =
      UI && typeof UI.conceptSlot === 'function'
        ? UI.conceptSlot({ index: idx, color: safeRaw })
        : (idx % 12) + 1
    var hexColor =
      safeRaw && safeRaw.charAt(0) === '#'
        ? safeRaw
        : SLOT_HEX_PALETTE[(slot - 1) % SLOT_HEX_PALETTE.length]
    return {
      index: idx,
      slot: slot,
      color: safeRaw || hexColor,
      hexColor: hexColor,
      icon: found && found.icon,
    }
  }

  // Map of element id -> incoming relations (every other element that points at
  // it). RelList links to the target, so an incoming entry targets the *source*
  // element of the relation.
  function incomingRelationsMap(elements) {
    var map = {}
    ;(Array.isArray(elements) ? elements : []).forEach(function (other) {
      if (!other) return
      var edges = (Array.isArray(other.relations) ? other.relations : []).slice()
      Object.keys(other.fields || {}).forEach(function (field) {
        var value = other.fields[field]
        ;(Array.isArray(value) ? value : [value]).forEach(function (token) {
          if (typeof token !== 'string' || token.trim().charAt(0) !== '@') return
          var target = token.trim().slice(1)
          if (target.indexOf('@') < 0 && other.modelId) target = String(other.modelId) + '@' + target
          if (!edges.some(function (edge) { return edge && edge.field === field && edge.target === target })) edges.push({ field: field, target: target })
        })
      })
      edges.forEach(function (r) {
        if (!r || !r.target) return
        if (!map[r.target]) map[r.target] = []
        map[r.target].push({
          field: r.field,
          target: other.id,
          targetLabel: other.name || other.id,
        })
      })
    })
    return map
  }

  // Projects live drafts over the element list: a correction draft patches its
  // field value and a new draft becomes a projected element. Shared by the card
  // and table explorer views so both show the same pending state.
  /**
   * Whether an unsent `kind: 'new'` draft is a card of an element list. A Step Request is a
   * row of a run, answered in Procedures: it is never an element, so no list shows it.
   * `scopeConcepts` (an array, or null for an unscoped list) keeps the list to the drafts of
   * its own concepts; without it every new element draft is listed.
   */
  function isListedNewDraft(draft, scopeConcepts) {
    if (!draft || draft.concept === 'Step Request') return false
    if (!Array.isArray(scopeConcepts)) return true
    return scopeConcepts.indexOf(String(draft.concept || '')) !== -1
  }

  function projectElements(elements, drafts, scopeConcepts) {
    var draftsByElementId = {}
    var newDrafts = []
    ;(Array.isArray(drafts) ? drafts : []).forEach(function (d) {
      if (!d) return
      if (d.kind === 'new') {
        if (isListedNewDraft(d, scopeConcepts)) newDrafts.push(d)
      } else if (d.element_id) {
        draftsByElementId[String(d.element_id)] = d
      }
    })

    var projectedElements = (Array.isArray(elements) ? elements : []).map(function (el) {
      if (!isObject(el)) return el
      var clone = Object.assign({}, el)
      if (clone.fields && isObject(clone.fields)) {
        clone.fields = Object.assign({}, clone.fields)
      } else {
        clone.fields = {}
      }
      var draft = draftsByElementId[clone.id]
      if (draft) {
        clone._draft = draft
        if (draft.kind === 'correction' && draft.field && draft.proposed !== undefined) {
          clone.fields[draft.field] = draft.proposed
        }
      }
      return clone
    })

    newDrafts.forEach(function (nd) {
      projectedElements.push({
        id: nd.element_id || 'new-' + nd.id,
        name: nd.element || 'New element',
        concept: nd.concept || 'New',
        description: nd.comment || 'New element, not applied yet',
        fields: nd.fields && isObject(nd.fields) ? nd.fields : {},
        _draft: nd,
      })
    })

    return projectedElements
  }

  // A knowledge field names a model: strip `[[ ]]`, an alias or anchor, a leading
  // `kNNowledge/` path and the `_NN.md` / `.md` suffix, case-insensitively.
  function knowledgeStem(value) {
    var s = String(value == null ? '' : value).trim()
    s = s.replace(/^\[\[\s*/, '').replace(/\s*\]\]$/, '')
    s = s.split('|')[0].split('#')[0].replace(/\\/g, '/')
    s = s.replace(/^(?:.*\/)?kNNowledge\//i, '')
    return s
      .replace(/_NN\.md$/i, '')
      .replace(/\.md$/i, '')
      .trim()
      .toLowerCase()
  }

  // The `meta.models[]` entry a knowledge value names (file stem, id or title), or
  // null. Full-path matches win over bare-name matches; a bare name shared by two
  // models is ambiguous and resolves to nothing rather than to the first match,
  // because guessing points the marker at a model the author never named.
  function resolveKnowledgeModel(meta, value) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    var want = knowledgeStem(value)
    if (!want) return null
    var wantTail = want.split('/').pop()
    function keysOf(m) {
      return [m.id, m.title, m.filePath].map(knowledgeStem).filter(Boolean)
    }
    var exactHits = []
    for (var i = 0; i < models.length; i++) {
      if (
        models[i] &&
        keysOf(models[i]).indexOf(want) !== -1 &&
        exactHits.indexOf(models[i]) === -1
      ) {
        exactHits.push(models[i])
      }
    }
    if (exactHits.length > 1) return null
    if (exactHits.length === 1) return exactHits[0]
    var tailHits = []
    for (var j = 0; j < models.length; j++) {
      if (!models[j]) continue
      var tails = keysOf(models[j]).map(function (k) {
        return k.split('/').pop()
      })
      if (tails.indexOf(wantTail) !== -1) tailHits.push(models[j])
    }
    return tailHits.length === 1 ? tailHits[0] : null
  }

  // Resolves a field's declared type from the schema, for type-aware read
  // rendering (FieldValue). Falls back to '' (plain text).
  var fieldDefOf = Review.fieldDefOf

  function fieldTypeOf(schema, concept, name) {
    var def = fieldDefOf(schema, concept, name)
    return def ? def.type || def.widget || '' : ''
  }

  // Shared empty state for the non-table explorer views (the table renders its own row).
  // When the filter names something this payload cannot answer at all (a field no element
  // declares, a target no element reaches) say so: that is not the same "nothing here" as
  // a real empty result, and naming the part keeps a reader from reading it as breakage.
  function mountEmptyFilterState(content, elements, query, opts) {
    var options = opts && typeof opts === 'object' ? opts : {}
    var universe = Array.isArray(elements) ? elements : []
    var q = String(query || '').trim()
    var onQueryChange =
      typeof options.onQueryChange === 'function' ? options.onQueryChange : emptyStateOnChange
    var filterCtx = options.filterCtx || emptyStateFilterCtx

    var empty = el('div', 'nn-element-empty')
    empty.setAttribute('data-nn-component', 'element-empty')
    empty.appendChild(el('div', 'nn-element-empty-title', EMPTY_FILTER_MESSAGE))
    if (q && universe.length > 0) {
      empty.appendChild(
        el('div', 'nn-element-empty-count', '0 of ' + universe.length + ' match active filters.'),
      )
    }
    content.appendChild(empty)

    var notes = unmatchedQueryNotes(universe, q)
    if (notes.length) {
      var why = el('div', 'nn-element-empty-why', 'This filter asks for what the domaiNN does not hold:')
      why.setAttribute('data-nn-component', 'element-empty-why')
      var list = el('ul', 'nn-element-empty-why-list')
      notes.forEach(function (text) {
        list.appendChild(el('li', null, text))
      })
      why.appendChild(list)
      empty.appendChild(why)
    }

    var myChosen = chosenUsernameNow()
    if (myChosen && queryHasMyContent(q, myChosen)) {
      var withoutMyStateQuery = withoutMyContent(q)
      var withoutMyStateCount = filterElements(
        universe,
        withoutMyStateQuery,
        filterCtx,
      ).length
      if (withoutMyStateCount > 0) {
        var hiddenNote = el(
          'div',
          'nn-element-empty-hidden',
          withoutMyStateCount +
            (withoutMyStateCount === 1
              ? ' result hidden by My content.'
              : ' results hidden by My content.'),
        )
        hiddenNote.setAttribute('data-nn-my-content-hidden-note', 'true')
        empty.appendChild(hiddenNote)
      }
    }

    // Pending runs read the change log: without an exported changes history no
    // run can be called pending, and the view says so instead of guessing.
    var pendingRequested = parseFilterQuery(q).operators.some(function (op) {
      return String(op.key || '').replace(/^[!-]/, '').toLowerCase() === 'pending'
    })
    if (pendingRequested) {
      var scoped = Array.isArray(consoleElements) && consoleElements.length ? consoleElements : universe
      var hasChanges = scoped.some(function (e) {
        return e && String(e.concept || '').toLowerCase() === 'change'
      })
      if (!hasChanges) {
        var noHistory = el(
          'div',
          'nn-element-empty-no-history',
          'This export carries no changes, so no run is pending.',
        )
        noHistory.setAttribute('data-nn-pending-no-history', 'true')
        empty.appendChild(noHistory)
      }
    }

    if (q && typeof onQueryChange === 'function') {
      var parsed = parseFilterQuery(q)
      var actions = el('div', 'nn-element-empty-actions')
      var seenAtom = {}
      parsed.groups.forEach(function (group) {
        group.forEach(function (atom) {
          var raw = String((atom && atom.raw) || '').trim()
          if (!raw || seenAtom[raw]) return
          seenAtom[raw] = true
          var remainingGroups = parsed.groups
            .map(function (clause) {
              return clause.filter(function (entry) {
                return entry !== atom
              })
            })
            .filter(function (clause) {
              return clause.length > 0
            })
          var withoutQuery = remainingGroups
            .map(function (clause) {
              var terms = clause.map(function (entry) {
                return entry.raw
              })
              return terms.length > 1 ? '(' + terms.join(' OR ') + ')' : terms[0]
            })
            .join(' ')
          if (withoutQuery === q) return
          var matchCount = filterElements(universe, withoutQuery, filterCtx).length
          if (matchCount > 0) {
            var removeBtn = el(
              'button',
              'btn btn-outline btn-xs',
              'Remove ' + raw + ' \u2192 ' + matchCount + (matchCount === 1 ? ' result' : ' results'),
            )
            removeBtn.type = 'button'
            removeBtn.setAttribute('data-remove-atom', raw)
            removeBtn.addEventListener('click', function () {
              onQueryChange(withoutQuery)
            })
            actions.appendChild(removeBtn)
          }
        })
      })
      var clearBtn = el('button', 'btn btn-primary btn-xs', 'Clear all filters')
      clearBtn.type = 'button'
      clearBtn.setAttribute('data-clear-filters', 'true')
      clearBtn.addEventListener('click', function () {
        onQueryChange('')
      })
      actions.appendChild(clearBtn)
      empty.appendChild(actions)
    }
  }


  // Progressive render window shared by every element view: render RENDER_PAGE
  // items, then append the rest on demand, so a broad query never builds the
  // whole (100k-node) DOM in one synchronous pass.
  //
  // `focusIndex` keeps a deep link from defeating that window. The page that HOLDS
  // the focused item is mounted up front, so the link lands on a node that exists,
  // while the pages before it and the tail stay unmounted until the reader asks for
  // them. Everything else behaves exactly as the plain first-page window did.
  // ponytail: cap + "show more", not full virtualization (no row-height math);
  // upgrade to windowing only if this measurably falls short.
  var RENDER_PAGE = 100
  function chunked(host, items, renderSlice, page, buttonHost, focusIndex) {
    page = page || RENDER_PAGE
    buttonHost = buttonHost || host
    var total = items.length
    var windows = [] // mounted [start, end) ranges, ascending; `first` is the range's first node
    var btn = null

    // Append a page where it belongs in document order: before the first mounted
    // range that starts after it, else before the "show more" control, else last.
    function insertRange(frag, start) {
      for (var i = 0; i < windows.length; i++) {
        var w = windows[i]
        if (w.start > start && w.first && w.first.parentNode === host) {
          host.insertBefore(frag, w.first)
          return
        }
      }
      if (btn && btn.parentNode === host) host.insertBefore(frag, btn)
      else host.appendChild(frag)
    }

    function renderRange(start, end) {
      var frag = renderSlice(items.slice(start, end), start)
      var first = frag ? frag.firstChild : null
      if (frag) insertRange(frag, start)
      windows.push({ start: start, end: end, first: first })
      windows.sort(function (a, b) {
        return a.start - b.start
      })
    }

    function mountedCount() {
      var n = 0
      windows.forEach(function (w) {
        n += w.end - w.start
      })
      return n
    }

    // The next unmounted page, always in document order: a gap left by the focused
    // page fills before the tail.
    function nextGap() {
      var cursor = 0
      for (var i = 0; i < windows.length; i++) {
        var w = windows[i]
        if (w.start > cursor) return [cursor, Math.min(w.start, cursor + page)]
        if (w.end > cursor) cursor = w.end
      }
      if (cursor >= total) return null
      return [cursor, Math.min(total, cursor + page)]
    }

    function syncButton() {
      if (btn && btn.parentNode) btn.parentNode.removeChild(btn)
      btn = null
      var shown = mountedCount()
      if (shown >= total) return
      btn = el('button', 'btn btn-ghost btn-sm nn-load-more')
      btn.setAttribute('type', 'button')
      btn.textContent = '\u25be Show more (' + shown + ' of ' + total + ')'
      btn.addEventListener('click', more)
      buttonHost.appendChild(btn)
    }

    function more() {
      var gap = nextGap()
      if (gap) renderRange(gap[0], gap[1])
      syncButton()
    }

    // Mount the page that holds item #index unless it is mounted already. Returns
    // false for an index the list does not carry, so a stale link stays inert.
    function reveal(index) {
      if (index == null || index < 0 || index >= total) return false
      for (var i = 0; i < windows.length; i++) {
        if (index >= windows[i].start && index < windows[i].end) return true
      }
      var start = Math.floor(index / page) * page
      renderRange(start, Math.min(total, start + page))
      syncButton()
      return true
    }

    more()
    if (focusIndex != null && focusIndex >= page) reveal(focusIndex)
    return { more: more, reveal: reveal }
  }

  // Cards project live changes: a correction patches its field value, a new
  // element is projected, and deleted elements are styled. The change STATE is
  // painted by the review controller as ONE badge per row.
  var EMPTY_FILTER_MESSAGE = 'No elements match the current filter.'
  // The snapshot and the query the current view is showing, so the shared empty state can
  // say WHICH part of a zero-hit filter this payload cannot answer. Set by the explorer's
  // refresh on every render; a view mounted on its own leaves them empty and stays quiet.
  var emptyStateUniverse = null
  var emptyStateQuery = ''
  var emptyStateOnChange = null
  var emptyStateFilterCtx = null



  // The compact storage form of a standalone console: every loaded element is a
  // member of its concept's collection, addressed `<model-id>@<slug>`. A console
  // exported with the index's collections slot never uses this.
  function collectionsFromElements(elements, meta) {
    var out = {}
    var fallbackModel = String((meta && (meta.modelId || meta.model)) || '')
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (!e || !e.concept) return
      var slug = String(e.id || e.slug || '')
      if (!slug) return
      var model = String(e.modelId || fallbackModel || '')
      // A domain export already qualifies the element id with its model id.
      var address = slug.indexOf('@') !== -1 ? slug : model ? model + '@' + slug : slug
      var concept = String(e.concept)
      if (!out[concept]) out[concept] = []
      if (out[concept].indexOf(address) === -1) out[concept].push(address)
    })
    return out
  }

  // The set a view mounts with, built on the first ask: both surfaces read the same one.
  var sheetContextShared = null

  // The facades a view mounts with, for a sheet to share. The tab shell installs the
  // resolver; the boot hands the card pass a reader of it, so both see one set.
  var sheetFacadeProvider = null
  var sheetFacadeResolver = null

  // The resolver a card pass hands its sheets: the tab shell's, when it is up.
  function sheetFacadesFor(sheetOptions) {
    return typeof sheetOptions.registerSheetContext === 'function'
      ? sheetOptions.registerSheetContext()
      : null
  }

  // A sheet mount for one element, or null when no sheet targets its concept. Every
  // surface that opens an element builds its card through this, so a concept reads the
  // same wherever it is opened. A view that opens an element itself (the Procedure view
  // opens a step) passes `options.payload` to hand the sheet its own per-sheet facts in
  // `payload.viewData`; without it the sheet reads the page payload boot installed.
  function elementSheetMount(doc, element, incomingMap, options) {
    if (!element) return null
    var sheetOptions = sheetOptionsFor()
    sheetFacadeProvider = sheetFacadesFor(sheetOptions)
    var extra = options || {}
    var registry = extra.sheets || sheetOptions.sheets || defaultSheetRegistry
    var basePage = sheetOptions.payload || {}
    var page = extra.payload
      ? Object.assign({}, basePage, extra.payload, {
          viewData: Object.assign({}, basePage.viewData || {}, extra.payload.viewData || {}),
        })
      : basePage
    var concept = element.concept ? String(element.concept) : null
    if (!registry.forUnit('element', concept).length) return null
    return function mountCustomSheet(host, generic) {
      var context = {
        sheetUnit: 'element',
        sheetConcept: concept,
        sheets: registry,
        schema: page.schema,
        model: page.model,
        meta: page.meta || (page.model && isObject(page.model.meta) ? page.model.meta : {}),
        viewData: page.viewData,
        mountedSheets: {},
        report: function () {},
        showErrors: function () {},
        incomingRelations: incomingMap && incomingMap[element.id] ? incomingMap[element.id] : [],
        facades: function () {
          return sheetFacadeProvider ? sheetFacadeProvider() : null
        },
      }
      if (generic && generic.parentNode === host) host.removeChild(generic)
      return sheetTabs(doc, host, generic, element, context)
    }
  }

  // Hands a sheet the exact facades a view mounts with: the tab shell builds one set (the
  // store, changeset and modal), and both surfaces share it, so a page keeps one store.
  function sheetFacades(ctx) {
    var resolved = typeof ctx.facades === 'function' ? ctx.facades() : null
    if (!resolved) return {}
    var facades = { store: resolved.store, changeset: resolved.changeset }
    // The review modal belongs to the controller, which exists only with the review need.
    if (resolved.openModal) {
      facades.openModal = function (title, modalOpts) {
        return resolved.openModal(title, modalOpts)
      }
    }
    return facades
  }

  // Mounts one custom sheet into its panel and hands it the same facades an editable view
  // gets (store, propose, modal, changeset), so a sheet offers corrections exactly the way
  // a view does: one store, one changeset. A sheet that throws renders its failure in
  // place and never takes the generic sheet down with it.
  function mountSheet(doc, def, panel, reference, ctx, addSection) {
    var tag = def.unit + ':' + def.id
    try {
      var sheetCtx = Object.assign(
        {
          id: def.id,
          unit: def.unit,
          concept: def.concept,
          container: panel,
          doc: doc,
          ui: UI,
          viewData: (ctx.viewData && ctx.viewData[def.id]) || {},
          payload: {
            schema: ctx.schema,
            model: ctx.model,
            meta: ctx.meta,
            models: Array.isArray(ctx.meta && ctx.meta.models) ? ctx.meta.models : [],
            viewData: ctx.viewData || {},
          },
          // The unit this sheet is opened for: the model's own element record, untouched.
          unitData: reference,
          // What the console resolved around the unit: its outgoing relations (a scene's
          // layers) and the ones that point at it, already in the model's own shape.
          relations: Array.isArray(reference && reference.relations) ? reference.relations : [],
          incomingRelations: ctx.incomingRelations || [],
          // Registers an additional first-class section tab in the same `.nn-sheet-tabs` strip
          // (placed after the main sheet tab and before the right-aligned Generic info icon).
          addSection: typeof addSection === 'function' ? addSection : function () {},
        },
        sheetFacades(ctx),
      )
      ctx.mountedSheets[tag] = { api: def.mount(sheetCtx) || {} }
      return ''
    } catch (err) {
      var sheetMsg = String(err && err.message ? err.message : err)
      ctx.mountedSheets[tag] = { api: {}, failed: true }
      ctx.report(def.id, [def.source], 'sheet "' + def.id + '": mount failed: ' + sheetMsg)
      ctx.showErrors()
      return 'Sheet "' + def.title + '" failed to mount: ' + sheetMsg
    }
  }

  // Completes the per-card context with the concept of the unit being opened, so a sheet
  // declared for that concept (and only that one) renders it.
  function sheetContextFor(ctx, element) {
    var scoped = Object.assign({}, ctx)
    scoped.sheetConcept = element && element.concept ? String(element.concept) : null
    return scoped
  }

  // The tabs of one opened unit: its custom sheets (the nearest scope first) and, last,
  // the built-in generic sheet, which `buildGeneric` builds lazily so a card with no
  // custom sheet never pays for a wrapper.
  function sheetTabs(doc, host, buildGeneric, reference, ctx) {
    var unit = ctx.sheetUnit || 'element'
    var concept = ctx.sheetConcept
    var sheetRegistry = ctx.sheets || defaultSheetRegistry
    var customs = sheetRegistry.forUnit(unit, concept)
    if (!customs.length) return false
    host.classList.add('nn-sheet')
    var tabRow = doc.createElement('div')
    tabRow.className = 'nn-sheet-tabs'
    tabRow.setAttribute('role', 'tablist')
    var panels = []
    var tabs = []
    var panelHooks = []
    function activate(index) {
      tabs.forEach(function (tab, i) {
        var on = i === index
        tab.setAttribute('aria-selected', on ? 'true' : 'false')
        if (on) tab.classList.add('active')
        else tab.classList.remove('active')
        if (on) panels[i].classList.add('active')
        else panels[i].classList.remove('active')
        panels[i].hidden = !on
      })
      var hook = panelHooks[index]
      if (hook) {
        if (!hook.mounted && typeof hook.mount === 'function') {
          hook.mounted = true
          try {
            var res = hook.mount(panels[index])
            if (res && typeof res.onShow === 'function') hook.onShow = res.onShow
          } catch (err) {
            var errNode = doc.createElement('div')
            errNode.className = 'nn-view-error alert alert-error text-sm'
            errNode.textContent =
              'Section "' + hook.title + '" failed to mount: ' + String(err && err.message ? err.message : err)
            panels[index].appendChild(errNode)
          }
        }
        if (typeof hook.onShow === 'function') {
          try {
            hook.onShow(panels[index])
          } catch {
            /* keep the panel open */
          }
        }
      }
    }
    function appendTabEntry(id, label, panel, hook, extraClass, attrs) {
      var idx = tabs.length
      var tab = doc.createElement('button')
      tab.className = 'nn-sheet-tab' + (extraClass ? ' ' + extraClass : '')
      if (label !== null && label !== undefined) tab.textContent = String(label)
      tab.type = 'button'
      tab.setAttribute('role', 'tab')
      tab.setAttribute('data-sheet-id', id)
      Object.keys(attrs || {}).forEach(function (k) {
        if (attrs[k] !== undefined && attrs[k] !== null) tab.setAttribute(k, String(attrs[k]))
      })
      tab.addEventListener('click', function () {
        activate(idx)
      })
      host.appendChild(panel)
      panels.push(panel)
      panelHooks.push(hook || null)
      tabRow.appendChild(tab)
      tabs.push(tab)
      return tab
    }
    customs.forEach(function (def) {
      var panel = doc.createElement('div')
      panel.className = 'nn-sheet-panel'
      panel.setAttribute('data-sheet-id', def.id)
      panel.setAttribute('role', 'tabpanel')
      var pendingSections = []
      var failure = mountSheet(doc, def, panel, reference, ctx, function (sec) {
        if (!sec || !sec.id || !sec.title) return
        pendingSections.push(sec)
      })
      if (failure) {
        var failureNode = doc.createElement('div')
        failureNode.className = 'nn-view-error alert alert-error text-sm'
        failureNode.textContent = failure
        panel.appendChild(failureNode)
      }
      appendTabEntry(def.id, def.title, panel, null)
      pendingSections.forEach(function (sec) {
        var secId = def.id + ':' + String(sec.id)
        var secPanel = doc.createElement('div')
        secPanel.className = 'nn-sheet-panel'
        secPanel.setAttribute('data-sheet-id', secId)
        secPanel.setAttribute('data-sheet-section', String(sec.id))
        secPanel.setAttribute('role', 'tabpanel')
        appendTabEntry(
          secId,
          sec.title,
          secPanel,
          { title: sec.title, mount: sec.mount, onShow: sec.onShow, mounted: false },
          'nn-sheet-tab-section',
          sec.hint ? { title: sec.hint } : null,
        )
      })
    })
    var genericPanel = doc.createElement('div')
    genericPanel.className = 'nn-sheet-panel'
    genericPanel.setAttribute('data-sheet-id', GENERIC_SHEET_ID)
    genericPanel.setAttribute('role', 'tabpanel')
    if (buildGeneric) genericPanel.appendChild(buildGeneric)
    // When a custom sheet leads, Generic sits on the right as a discreet info icon (ⓘ)
    // so domain tabs own the strip without competing with raw schema fields.
    var genericTab = appendTabEntry(
      GENERIC_SHEET_ID,
      null,
      genericPanel,
      null,
      'nn-sheet-tab-generic',
      { 'aria-label': 'Generic', title: 'Generic fields' },
    )
    genericTab.innerHTML =
      '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>'
    // The strip leads, before every panel, whatever order the panels were built in: a
    // reader picks the tab and then reads what it shows.
    host.insertBefore(tabRow, host.firstChild)
    // A custom sheet is the default face of the unit; the generic one is always one click
    // away.
    activate(0)
    return host
  }

  function mountElementCards(
    doc,
    elements,
    drafts,
    refs,
    concepts,
    schema,
    incomingById,
    focusId,
    actions,
    modelId,
    referenceIndex,
    sortState,
    options,
  ) {
    var content =
      options && options.target && options.target.nodeType === 1
        ? options.target
        : doc.getElementById('nn-content')
    if (!content) return
    content.innerHTML = ''
    // Any view that replaces #nn-content drops the previous card window first, so a
    // stale window can never paint cards into a table or a badge list.
    content.__nnCardWindow = null

    var projectedElements = sortElements(
      projectElements(elements, drafts, options && options.scopeConcepts),
      sortState,
    )
    if (!projectedElements.length) {
      return mountEmptyFilterState(
        content,
        options && Array.isArray(options.universe) ? options.universe : emptyStateUniverse,
        options && options.query !== undefined ? options.query : emptyStateQuery,
      )
    }

    var visuals = typeof self !== 'undefined' && self.nnVisuals ? self.nnVisuals : null
    if (refs && isObject(refs)) {
      Object.keys(refs).forEach(function (rk) {
        var rEl = refs[rk]
        if (rEl && isObject(rEl) && rEl.concept) {
          var rMeta = conceptMetaOf(concepts, rEl.concept)
          rEl._conceptHexColor = rMeta.hexColor
          rEl._conceptSlot = rMeta.slot
          rEl._conceptColor = rMeta.color
          rEl._conceptIndex = rMeta.index
        }
      })
    }

    // A custom sheet mounts into the card with the same facades a view gets, and the tab
    // shell hands those over once it is up (below), so a page keeps one store and one
    // changeset. Without a shell the card still renders; the sheet simply gets none.
    var sheetOptions = sheetOptionsFor()
    // The resolver the tab shell installed (it may be none yet); the card pass reads it
    // through `facades`, lazily.
    sheetFacadeProvider = sheetFacadesFor(sheetOptions)
    var sheetCtxBase = {
      sheetUnit: 'element',
      sheets: sheetOptions.sheets || defaultSheetRegistry,
      mountedSheets: {},
      report: function () {},
      showErrors: function () {},
      facades: function () {
        return sheetFacadeProvider ? sheetFacadeProvider() : null
      },
    }
    var buildElementCard = function (element) {
      var fields = []
      if (isObject(element.fields)) {
        Object.keys(element.fields).forEach(function (k) {
          if (k === 'sources' || k === 'source') return
          var val = element.fields[k]
          var cleanKey =
            typeof val === 'string' ? val.replace(/^\[\[|\]\]$/g, '').trim() : String(val)
          var target =
            refs && isObject(refs[String(val)])
              ? refs[String(val)]
              : refs && isObject(refs[cleanKey])
                ? refs[cleanKey]
                : null
          if (!target && Array.isArray(element.relations)) {
            var relMatch = element.relations.find(function (r) {
              return r && r.field === k && r.target
            })
            if (relMatch) {
              target =
                refs && isObject(refs[relMatch.target])
                  ? refs[relMatch.target]
                  : {
                      id: relMatch.target,
                      name: relMatch.targetLabel || cleanKey || relMatch.target,
                    }
            }
          }
          var targetCMeta =
            target && target.concept ? conceptMetaOf(concepts, target.concept) : null
          fields.push({
            name: k,
            value: val,
            type: fieldTypeOf(schema, element.concept, k),
            // Per-field citations drive the row's citation icon. The header still
            // shows the `sources::` group even though that field is never a row.
            citations:
              element.citations && Array.isArray(element.citations[k])
                ? element.citations[k]
                : undefined,
            ref: target
              ? {
                  id: target.id || String(val),
                  label: target.name || cleanKey || String(val),
                  concept: target.concept,
                  color: targetCMeta && targetCMeta.color,
                  hexColor: targetCMeta && targetCMeta.hexColor,
                  slot: targetCMeta && targetCMeta.slot,
                  index: targetCMeta && targetCMeta.index,
                }
              : undefined,
          })
        })
      }

      var cardStewards = stewardsOf(element, consoleUsers, elements)
        .map(function (name) {
          return userNamed(name)
        })
        .filter(Boolean)
      if (cardStewards.length) {
        fields.push({
          name: 'Steward',
          value: cardStewards
            .map(function (u) {
              return String(u.name || u.username || '')
            })
            .join(', '),
          type: 'party',
          party: { users: cardStewards },
        })
      }

      var card = UI.ElementCard(
        {
          id: element.id,
          name: element.name || element.id || '',
          conceptId: element.concept,
          avatarData: element.avatarData,
          description: element.description,
          fields: fields,
          citations:
            element.citations && typeof element.citations === 'object'
              ? element.citations
              : undefined,
          history:
            Array.isArray(element.history) && element.history.length ? element.history : undefined,
          qud: {
            id: element.id,
            concept: element.concept,
            hash: element.hash,
            path: element.canonicalUnit || element.modelFile || element.modelTitle || null,
          },
          path: canonicalElementAddress(element, modelId) || null,
          tags: getElementEffectiveTags(element),
          relations:
            Array.isArray(element.relations) && element.relations.length ? element.relations : null,
          incomingRelations:
            incomingById && incomingById[element.id] && incomingById[element.id].length
              ? incomingById[element.id]
              : null,
        },
        {
          domId: 'el-' + String(element.id || ''),
          modelId: (element && element.modelId) || modelId || '',
          collapsible: true,
          open: focusId != null && String(element.id || '') === String(focusId),
          lazy: Array.isArray(elements) && elements.length > 20,
          byId: refs,
          concept: conceptMetaOf(concepts, element.concept),
          onTag: actions && actions.onTag,
          onKnowledge: actions && actions.onKnowledge,
          isKnowledgeBound: actions && actions.isKnowledgeBound,
          referenceIndex: referenceIndex,
          onReference: actions && actions.onReference,
          onRef: function (refId) {
            var target = refs && isObject(refs[String(refId)]) ? refs[String(refId)] : null
            if (target) renderRefDialog(doc, target)
          },
          userOf: userNamed,
          renderAvatar: renderAvatar,
          // A custom sheet for this concept takes the body of the card (never its head):
          // the folded card keeps the exact look it always had, and the generic rows
          // become the sheet's last tab.
          sheet: elementSheetMount(doc, element, incomingById),
          onCite: function (citeData) {
            var fName = citeData && citeData.field
            var elCitations =
              element.citations && typeof element.citations === 'object' ? element.citations : {}
            var list = fName && Array.isArray(elCitations[fName]) ? elCitations[fName] : []
            if (citeData && citeData.entry) list = [citeData.entry]
            renderCitationDialog(doc, fName || element.name || element.id, list, element.name)
          },
        },
      )
      if (element.concept === 'User') {
        card.setAttribute('data-nn-user', String(element.slug || element.id || ''))
      }

      // Discrete concept color left border, perimeter tint & badge affordance
      var cMeta = conceptMetaOf(concepts, element.concept)
      var hexColor = cMeta.hexColor
      card.style.setProperty('--card-concept-color', hexColor)
      card.style.borderColor = 'color-mix(in srgb, ' + hexColor + ' 35%, var(--nn-border, #e5e5e5))'
      card.style.borderLeft = '4px solid ' + hexColor

      // The per-card change state is NOT a separate "Draft Edit" chip any more: the
      // review controller folds the local edit, the proposals and the applied history
      // into ONE change-state badge per row (see review.js decorateChangeState).

      // Wire the image thumbnail to the media lightbox when the element has
      // image fields (parity with the editor's NodeMedia gallery).
      wireCardMedia(doc, card, element, hexColor)

      return card
    }

    // A deep link names one card. Mount the page that holds it instead of every
    // card before it: a shared `#el-<id>` URL into a wide domain used to cost the
    // fully expanded page (214 MB / 21k nodes at boot vs 621 MB / 222k expanded,
    // measured on a 2,901-element domain).
    var focusIndex = null
    if (focusId != null) {
      for (var fi = 0; fi < projectedElements.length; fi++) {
        if (String(projectedElements[fi] && projectedElements[fi].id) === String(focusId)) {
          focusIndex = fi
          break
        }
      }
    }

    var cardWindow = chunked(
      content,
      projectedElements,
      function (pageElements) {
        var frag = doc.createDocumentFragment()
        pageElements.forEach(function (element) {
          frag.appendChild(buildElementCard(element))
        })
        return frag
      },
      RENDER_PAGE,
      undefined,
      focusIndex,
    )
    // Published so `focusElementCard` can mount the page of a card this window has
    // not reached yet, then focus and scroll it.
    content.__nnCardWindow = {
      revealElement: function (id) {
        for (var i = 0; i < projectedElements.length; i++) {
          if (String(projectedElements[i] && projectedElements[i].id) === String(id)) {
            return cardWindow.reveal(i)
          }
        }
        return false
      },
    }
  }

  function mountElementBadges(doc, elements, drafts, concepts, refs, modelId, sortState, options) {
    var content =
      options && options.target && options.target.nodeType === 1
        ? options.target
        : doc.getElementById('nn-content')
    if (!content) return
    content.innerHTML = ''
    content.__nnCardWindow = null
    var onPick = options && typeof options.onPick === 'function' ? options.onPick : null
    var wrap = el('div', 'nn-element-badges-wrap')
    wrap.setAttribute('data-nn-component', 'element-badges-view')
    var projectedElements = sortElements(
      projectElements(elements, drafts, options && options.scopeConcepts),
      sortState,
    )
    if (!projectedElements.length) {
      return mountEmptyFilterState(
        content,
        options && Array.isArray(options.universe) ? options.universe : emptyStateUniverse,
        options && options.query !== undefined ? options.query : emptyStateQuery,
      )
    }
    chunked(wrap, projectedElements, function (pageElements) {
      var frag = doc.createDocumentFragment()
      pageElements.forEach(function (element) {
        var cMeta = conceptMetaOf(concepts, element.concept)
        var pill = UI.Ku(
          'element',
          {
            model: (element && element.modelId) || modelId || '',
            id: element.id,
            label: element.name || element.id || '',
            concept: element.concept,
            color: cMeta && cMeta.color,
            index: cMeta && cMeta.index,
          },
          { doc: doc },
        )
        var pillBadge = pill.querySelector('[data-nn-component="ku-unit"]')
        if (pillBadge) {
          pillBadge.setAttribute('role', 'button')
          pillBadge.setAttribute('tabindex', '0')
          pillBadge.addEventListener('click', function (ev) {
            if (ev && ev.preventDefault) ev.preventDefault()
            if (onPick) onPick(element)
            else renderRefDialog(doc, element)
          })
        }
        frag.appendChild(pill)
      })
      return frag
    })
    content.appendChild(wrap)
  }

  function mountElementMiniCards(
    doc,
    elements,
    drafts,
    concepts,
    refs,
    incomingById,
    actions,
    modelId,
    sortState,
    options,
  ) {
    var content =
      options && options.target && options.target.nodeType === 1
        ? options.target
        : doc.getElementById('nn-content')
    if (!content) return
    content.innerHTML = ''
    content.__nnCardWindow = null
    var onPick = options && typeof options.onPick === 'function' ? options.onPick : null
    var grid = el('div', 'nn-element-minicards-grid')
    grid.setAttribute('data-nn-component', 'element-minicards-view')
    var projectedElements = sortElements(
      projectElements(elements, drafts, options && options.scopeConcepts),
      sortState,
    )
    if (!projectedElements.length) {
      return mountEmptyFilterState(
        content,
        options && Array.isArray(options.universe) ? options.universe : emptyStateUniverse,
        options && options.query !== undefined ? options.query : emptyStateQuery,
      )
    }
    chunked(grid, projectedElements, function (pageElements) {
      var frag = doc.createDocumentFragment()
      pageElements.forEach(function (element) {
        var cMeta = conceptMetaOf(concepts, element.concept)
        var mini = UI.ElementMini(
          {
            id: element.id,
            name: element.name || element.id || '',
            conceptId: element.concept,
            description: element.description,
            fields: element.fields,
          },
          {
            doc: doc,
            modelId: (element && element.modelId) || modelId || '',
            concept: cMeta,
            onSelect: onPick
              ? function () {
                  onPick(element)
                }
              : undefined,
            onClick: function () {
              if (onPick) onPick(element)
              else renderRefDialog(doc, element)
            },
          },
        )
        if (onPick) mini.setAttribute('data-navigator-member', String(element.id))
        frag.appendChild(mini)
      })
      return frag
    })
    content.appendChild(grid)
  }

  // ---- Explorer element table (table view + header sort) -------------------

  // Union of field keys across the projected elements, alphabetical.
  function elementFieldColumns(projected) {
    var seen = {}
    ;(Array.isArray(projected) ? projected : []).forEach(function (e) {
      if (e && isObject(e.fields)) {
        Object.keys(e.fields).forEach(function (k) {
          seen[k] = true
        })
      }
    })
    return Object.keys(seen).sort(function (a, b) {
      return a.localeCompare(b)
    })
  }

  // Numeric-aware compare: pure-numeric strings sort as numbers, else locale.
  function compareElementValues(a, b) {
    var sa = a == null ? '' : (Array.isArray(a) ? a.join(', ') : String(a)).trim()
    var sb = b == null ? '' : (Array.isArray(b) ? b.join(', ') : String(b)).trim()
    if (/^\s*-?\d+(\.\d+)?\s*$/.test(sa) && /^\s*-?\d+(\.\d+)?\s*$/.test(sb)) {
      return parseFloat(sa) - parseFloat(sb)
    }
    return sa.localeCompare(sb, undefined, { numeric: true, sensitivity: 'base' })
  }

  function tableValueOf(element, key) {
    if (!element) return ''
    if (key === 'name') return element.name || ''
    if (key === 'concept') return element.concept || ''
    if (key === 'id') return element.id || ''
    if (key === 'description') return element.description || ''
    if (key === 'tags') return getElementEffectiveTags(element).join(', ')
    if (element.fields && element.fields[key] != null) return element.fields[key]
    if (element.inherited && element.inherited[key] != null) {
      var iv = element.inherited[key]
      return iv && typeof iv === 'object' && 'value' in iv ? iv.value : iv
    }
    return ''
  }

  function sortElements(projected, sortState) {
    if (!sortState || !sortState.key) return projected
    var key = sortState.key
    var dir = sortState.dir === 'desc' ? -1 : 1
    return (Array.isArray(projected) ? projected : []).slice().sort(function (a, b) {
      var valA = tableValueOf(a, key)
      var valB = tableValueOf(b, key)
      var hasA = valA != null && valA !== ''
      var hasB = valB != null && valB !== ''
      if (!hasA && !hasB) return 0
      if (!hasA) return 1
      if (!hasB) return -1
      var c = compareElementValues(valA, valB)
      if (c === 0) c = compareElementValues(a.name || a.id || '', b.name || b.id || '')
      return c * dir
    })
  }

  var sortTableElements = sortElements

  function displayCellText(value) {
    if (value == null) return ''
    if (Array.isArray(value)) return value.join(', ')
    if (isObject(value)) {
      try {
        return JSON.stringify(value)
      } catch {
        return String(value)
      }
    }
    return String(value)
  }

  // Read-only table of the filtered elements: one row per element, one column
  // per field key, sortable by clicking a header. Mirrors the editor's
  // ConceptTableView (table view + header sort) inside the domain console.
  // Widths the user dragged, per model and column; a remount (sort, filter) reads them back.
  var elementTableColWidths = {}
  var TABLE_MIN_COL_WIDTH = 48
  var TABLE_ACTION_COL_WIDTH = 72

  function mountElementTable(doc, elements, drafts, concepts, sortState, schema, onSort, modelId, options) {
    var target =
      options && options.target && options.target.nodeType === 1
        ? options.target
        : doc.getElementById('nn-content')
    var onPick = options && typeof options.onPick === 'function' ? options.onPick : null
    var actionLabel = options && options.actionLabel ? String(options.actionLabel) : 'Open'
    var actionClass = options && options.actionClass ? String(options.actionClass) : ''
    var actionAttributes = options && options.actionAttributes
    var selectedId = options && options.selectedId != null ? String(options.selectedId) : null
    var hierarchyDeclaration = options && options.hierarchy && typeof options.hierarchy === 'object' ? options.hierarchy : null
    var hierarchy = hierarchyDeclaration
    if (hierarchyDeclaration && Array.isArray(hierarchyDeclaration.axes)) {
      var selectedHash = parseViewHash(doc.location ? doc.location.hash : '')
      var selectedAxisId = selectedHash.hasG
        ? selectedHash.g
        : hierarchyDeclaration.value != null
          ? String(hierarchyDeclaration.value)
          : ''
      var selectedAxis = hierarchyDeclaration.axes.find(function (axis) {
        return axis && String(axis.id) === selectedAxisId
      })
      hierarchy = selectedAxis ? Object.assign({}, hierarchyDeclaration, selectedAxis) : null
    }
    var content = target
    if (!content) return
    content.innerHTML = ''
    content.__nnCardWindow = null
    var projected = projectElements(elements, drafts, options && options.scopeConcepts)
    var table = el('table', 'nn-element-table')
    if (!table) return
    if (hierarchy) table.setAttribute('role', 'treegrid')

    var visuals = typeof self !== 'undefined' && self.nnVisuals ? self.nnVisuals : null
    var conceptList = Array.isArray(concepts) ? concepts : []
    function conceptColor(name) {
      return conceptMetaOf(conceptList, name).hexColor
    }

    var fieldCols = elementFieldColumns(projected)
    var columns = []
    // Open sits in the first column on the left so it stays visible even in wide tables.
    if (onPick) columns.push({ key: '__action', label: '' })
    columns.push({ key: 'name', label: 'Name' })
    columns.push({ key: 'concept', label: 'Concept' })
    fieldCols.forEach(function (k) {
      columns.push({ key: k, label: k })
    })
    columns.push({ key: 'tags', label: 'Tags' })

    var schemaFields = schema && Array.isArray(schema.fields) ? schema.fields : []
    function fieldDefOf(name) {
      for (var i = 0; i < schemaFields.length; i++) {
        if (schemaFields[i] && schemaFields[i].name === name && !schemaFields[i].inheritedFrom) {
          return schemaFields[i]
        }
      }
      return null
    }

    // Column widths: one <col> each under `table-layout: fixed`, so a width is set
    // once per column and never per row (rows mount progressively). A dragged width
    // is remembered per model and column, so a sort (which remounts) keeps it.
    var colgroup = el('colgroup')
    var colEls = {}
    function colWidthKey(col) {
      return String(modelId || '') + '|' + String(col.key)
    }
    function defaultColWidth(col) {
      if (col.key === '__action') return TABLE_ACTION_COL_WIDTH
      if (col.key === 'name') return 240
      if (col.key === 'concept') return 150
      if (col.key === 'tags') return 160
      return 200
    }
    columns.forEach(function (col) {
      var colEl = el('col')
      var stored = elementTableColWidths[colWidthKey(col)]
      colEl.style.width = String(stored || defaultColWidth(col)) + 'px'
      colEls[col.key] = colEl
      colgroup.appendChild(colEl)
    })
    table.appendChild(colgroup)
    // A scrollbar above the table mirrors the one below it, so a wide table can be
    // scrolled sideways without first scrolling down to its end.
    var topScroll = el('div', 'nn-element-table-topscroll')
    var topSpacer = el('div', 'nn-element-table-topscroll-spacer')
    topScroll.appendChild(topSpacer)
    function syncTableWidth() {
      var total = 0
      columns.forEach(function (col) {
        total += parseInt(colEls[col.key].style.width, 10) || 0
      })
      table.style.width = String(total) + 'px'
      topSpacer.style.width = table.style.width
    }
    syncTableWidth()
    function attachResizer(th, col) {
      var handle = el('span', 'nn-element-table-resizer')
      handle.setAttribute('role', 'separator')
      handle.setAttribute('aria-orientation', 'vertical')
      handle.setAttribute('aria-label', 'Resize column ' + col.label)
      handle.addEventListener('click', function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation()
      })
      handle.addEventListener('pointerdown', function (ev) {
        if (ev.preventDefault) ev.preventDefault()
        if (ev.stopPropagation) ev.stopPropagation()
        var startX = ev.clientX
        var startW = parseInt(colEls[col.key].style.width, 10) || defaultColWidth(col)
        th.classList.add('resizing')
        function onMove(moveEv) {
          var w = Math.max(TABLE_MIN_COL_WIDTH, Math.round(startW + moveEv.clientX - startX))
          colEls[col.key].style.width = String(w) + 'px'
          elementTableColWidths[colWidthKey(col)] = w
          syncTableWidth()
        }
        function onUp() {
          th.classList.remove('resizing')
          doc.removeEventListener('pointermove', onMove)
          doc.removeEventListener('pointerup', onUp)
          doc.removeEventListener('pointercancel', onUp)
        }
        doc.addEventListener('pointermove', onMove)
        doc.addEventListener('pointerup', onUp)
        doc.addEventListener('pointercancel', onUp)
      })
      th.appendChild(handle)
    }

    var thead = el('thead')
    var headTr = el('tr')
    columns.forEach(function (col) {
      if (col.key === '__action') {
        var actTh = el('th', 'nn-element-table-th nn-element-table-th-action')
        actTh.setAttribute('scope', 'col')
        headTr.appendChild(actTh)
        return
      }
      var th = el('th', 'nn-element-table-th')
      th.setAttribute('data-sort-key', col.key)
      th.setAttribute('scope', 'col')
      th.setAttribute('title', col.label)
      var fieldDef = fieldDefOf(col.key)
      // Every header is a knowledge unit too: a `field` badge, like the cells below.
      // The plain label stays only as the no-kit / unblessable fallback.
      var headerBadge = null
      if (UI && typeof UI.Ku === 'function') {
        try {
          var declaredBy = fieldDef && fieldDef.declaredBy ? fieldDef.declaredBy : {}
          headerBadge = UI.Ku(
            'field',
            {
              family: declaredBy.family || modelId || 'model',
              concept: (fieldDef && fieldDef.concept) || col.key,
              name: col.key,
              label: col.label,
              vtype: fieldDef && fieldDef.type,
            },
            { doc: doc },
          )
        } catch (e) {
          headerBadge = null
        }
      }
      if (headerBadge) {
        headerBadge.classList.add('nn-element-table-th-label')
        th.appendChild(headerBadge)
      } else {
        th.appendChild(el('span', 'nn-element-table-th-label', col.label))
      }
      // The sort control is the ONLY click target in the header, so the field
      // badge's own "+" flyout opens the field options instead of re-sorting.
      // The indicator is always shown: both triangles in a muted tone while the
      // column is unsorted, a single dark triangle once it is sorted.
      var isSorted = sortState && sortState.key === col.key
      var dir = isSorted ? (sortState.dir === 'desc' ? 'desc' : 'asc') : 'none'
      var sortBtn = el('button', 'nn-element-table-sort')
      sortBtn.setAttribute('type', 'button')
      sortBtn.setAttribute('data-dir', dir)
      sortBtn.setAttribute('aria-label', 'Sort by ' + col.label)
      sortBtn.appendChild(el('span', 'nn-element-table-sort-up', '\u25b2'))
      sortBtn.appendChild(el('span', 'nn-element-table-sort-down', '\u25bc'))
      sortBtn.addEventListener('click', function () {
        if (typeof onSort === 'function') onSort(col.key)
      })
      th.appendChild(sortBtn)
      attachResizer(th, col)
      if (isSorted) {
        th.classList.add('sorted')
        th.setAttribute('aria-sort', sortState.dir === 'desc' ? 'descending' : 'ascending')
      }
      headTr.appendChild(th)
    })
    thead.appendChild(headTr)
    table.appendChild(thead)

    var tbody = el('tbody')
    var sorted = sortTableElements(projected, sortState)
    var renderRows = sorted.map(function (element) { return { element: element, depth: 0, children: [] } })
    var axisTree = null
    var axisNodeByElement = new Map()
    if (hierarchy) {
      axisTree = buildAxisTree(projected, Object.assign({}, hierarchy, { models: hierarchy.models || (options && options.models) || [] }))
      axisTree.nodes.forEach(function (node) { axisNodeByElement.set(node.element, node) })
      var ranks = {}
      sorted.forEach(function (element, index) { ranks[String(element.id)] = index })
      function sortAxisNodes(nodes) {
        nodes.sort(function (a, b) {
          var ar = ranks[String(a.element.id)]
          var br = ranks[String(b.element.id)]
          return (ar == null ? a.index : ar) - (br == null ? b.index : br)
        })
        nodes.forEach(function (node) { sortAxisNodes(node.children) })
      }
      sortAxisNodes(axisTree.roots)
      renderRows = []
      function flattenAxis(nodes, depth) {
        nodes.forEach(function (node) {
          renderRows.push({ element: node.element, depth: depth, children: node.children })
          flattenAxis(node.children, depth + 1)
        })
      }
      flattenAxis(axisTree.roots, 0)
    }
    if (!sorted.length) {
      var emptyTr = el('tr')
      var emptyTd = el('td', 'nn-element-table-empty', EMPTY_FILTER_MESSAGE)
      emptyTd.setAttribute('colspan', String(columns.length))
      emptyTr.appendChild(emptyTd)
      tbody.appendChild(emptyTr)
    }
    var rowRecords = new Map()
    var collapsedAxis = new Set()
    var buildRow = function (element, depth, childNodes) {
      var tr = el('tr')
      tr.setAttribute('data-element-id', String(element.id || ''))
      if (hierarchy) {
        tr.setAttribute('aria-level', String(depth + 1))
        if (childNodes && childNodes.length) tr.setAttribute('aria-expanded', 'true')
        var ancestorNode = axisNodeByElement.get(element)
        while (ancestorNode && ancestorNode.parent) {
          ancestorNode = ancestorNode.parent
          if (collapsedAxis.has(ancestorNode.element)) {
            tr.hidden = true
            break
          }
        }
      }
      if (element._draft) tr.classList.add('nn-element-table-draft')

      if (onPick) {
        var actionTd = el('td', 'nn-element-table-action')
        var openBtn = el(
          'button',
          'btn btn-sm nn-element-table-open' + (actionClass ? ' ' + actionClass : ''),
          actionLabel,
        )
        openBtn.type = 'button'
        openBtn.setAttribute('data-element-table-open', String(element.id || ''))
        if (selectedId === String(element.id || '')) {
          openBtn.classList.add('active')
          openBtn.setAttribute('aria-current', 'true')
        }
        if (typeof actionAttributes === 'function') {
          var attrs = actionAttributes(element)
          if (attrs && typeof attrs === 'object') {
            Object.keys(attrs).forEach(function (key) {
              if (attrs[key] !== undefined && attrs[key] !== null)
                openBtn.setAttribute(key, String(attrs[key]))
            })
          }
        }
        openBtn.addEventListener('click', function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault()
          if (ev && ev.stopPropagation) ev.stopPropagation()
          onPick(element)
        })
        actionTd.appendChild(openBtn)
        tr.appendChild(actionTd)
      }

      var rowCMeta = conceptMetaOf(conceptList, element.concept)
      var rowModel = (element && element.modelId) || modelId || ''
      var nameTd = el('td', 'nn-element-table-name')
      if (hierarchy) nameTd.style.paddingInlineStart = String(depth * 1.25) + 'em'
      if (hierarchy && childNodes && childNodes.length) {
        var toggle = el('button', 'nn-treegrid-toggle', '−')
        toggle.type = 'button'
        toggle.setAttribute('data-treegrid-toggle', '')
        toggle.setAttribute('aria-label', 'Collapse ' + String(element.name || element.id || 'row'))
        toggle.setAttribute('aria-expanded', 'true')
        toggle.addEventListener('click', function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault()
          if (ev && ev.stopPropagation) ev.stopPropagation()
          var expanded = toggle.getAttribute('aria-expanded') !== 'true'
          toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false')
          tr.setAttribute('aria-expanded', expanded ? 'true' : 'false')
          if (expanded) collapsedAxis.delete(element)
          else collapsedAxis.add(element)
          toggle.textContent = expanded ? '−' : '+'
          toggle.setAttribute('aria-label', (expanded ? 'Collapse ' : 'Expand ') + String(element.name || element.id || 'row'))
          updateAxisVisibility()
        })
        nameTd.appendChild(toggle)
      }
      var elBadge =
        UI && typeof UI.Ku === 'function'
          ? UI.Ku(
              'element',
              {
                model: rowModel,
                id: element.id,
                label: element.name || element.id || '',
                index: rowCMeta.index,
                color: rowCMeta.color,
              },
              { doc: doc },
            )
          : el('span', null, element.name || element.id || '')
      if (onPick && elBadge) {
        elBadge.style.cursor = 'pointer'
        elBadge.addEventListener('click', function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault()
          onPick(element)
        })
      }
      nameTd.appendChild(elBadge)
      if (element._draft) {
        // The local change reads with the same word as the card badge: "Unsent".
        if (UI && typeof UI.StatusBadge === 'function') {
          var draftState = UI.StatusBadge({
            status: 'local',
            label: 'Unsent',
            title:
              'This element has a change recorded in this console that has not been exported yet.',
          })
          draftState.classList.add('ml-2')
          nameTd.appendChild(draftState)
        } else {
          nameTd.appendChild(el('span', 'badge badge-sm badge-info ml-2', 'Unsent'))
        }
      }
      nameTd.setAttribute('title', String(element.name || element.id || ''))
      tr.appendChild(nameTd)

      var conceptTd = el('td')
      if (element.concept) conceptTd.setAttribute('title', String(element.concept))
      var cBadge =
        UI && typeof UI.Ku === 'function'
          ? UI.Ku(
              'section',
              {
                model: rowModel,
                concept: element.concept || '',
                label: element.concept || '',
                index: rowCMeta.index,
                color: rowCMeta.color,
              },
              { doc: doc },
            )
          : el('span', null, element.concept || '')
      conceptTd.appendChild(cBadge)
      tr.appendChild(conceptTd)

      fieldCols.forEach(function (k) {
        var rawVal = element.fields && element.fields[k] !== undefined ? element.fields[k] : ''
        if ((rawVal === '' || rawVal == null) && Array.isArray(element.relations)) {
          var relMatches = element.relations
            .filter(function (r) {
              return r && r.field === k
            })
            .map(function (r) {
              return r.targetLabel || r.target || ''
            })
            .filter(Boolean)
          if (relMatches.length) rawVal = relMatches.join(', ')
        }
        var val = displayCellText(rawVal)
        var td = el('td', 'nn-element-table-cell')
        if (val && UI && typeof UI.Ku === 'function') {
          td.appendChild(
            UI.Ku(
              'value',
              {
                model: rowModel,
                element: element.id,
                field: k,
                label: val,
                vtype: fieldTypeOf(schema, element.concept, k),
              },
              { doc: doc },
            ),
          )
        } else if (val) {
          td.appendChild(doc.createTextNode(val))
        }
        if (val) td.setAttribute('title', val)
        td.addEventListener('dblclick', function () {
          renderFieldDetailDialog(doc, {
            name: k,
            value: rawVal,
            type: fieldTypeOf(schema, element.concept, k),
            elementName: element.name || element.id || '',
            element: element.id,
            model: rowModel,
          })
        })
        tr.appendChild(td)
      })

      var tags = getElementEffectiveTags(element).join(', ')
      var tagsTd = el('td', 'nn-element-table-cell')
      if (tags && UI && typeof UI.Ku === 'function') {
        tagsTd.appendChild(
          UI.Ku(
            'value',
            {
              model: rowModel,
              element: element.id,
              field: 'tags',
              label: tags,
              vtype: 'select',
            },
            { doc: doc },
          ),
        )
      } else if (tags) {
        tagsTd.appendChild(doc.createTextNode(tags))
      }
      if (tags) tagsTd.setAttribute('title', tags)
      tr.appendChild(tagsTd)

      if (hierarchy) rowRecords.set(element, tr)

      return tr
    }
    table.appendChild(tbody)

    var wrap = el('div', 'nn-element-table-wrap')
    wrap.appendChild(table)
    // The mirror scroller and the table scroll as one: each follows the other, and the
    // equality guard stops the pair from echoing a scroll back and forth.
    topScroll.addEventListener('scroll', function () {
      if (wrap.scrollLeft !== topScroll.scrollLeft) wrap.scrollLeft = topScroll.scrollLeft
    })
    wrap.addEventListener('scroll', function () {
      if (topScroll.scrollLeft !== wrap.scrollLeft) topScroll.scrollLeft = wrap.scrollLeft
    })
    content.appendChild(topScroll)
    content.appendChild(wrap)

    chunked(
      tbody,
      renderRows,
      function (pageElements) {
        var frag = doc.createDocumentFragment()
        pageElements.forEach(function (rowInfo) {
          frag.appendChild(buildRow(rowInfo.element, rowInfo.depth, rowInfo.children))
        })
        return frag
      },
      RENDER_PAGE,
      wrap,
    )

    function updateAxisVisibility() {
      if (!hierarchy) return
      function visit(nodes, ancestorsVisible) {
        nodes.forEach(function (node) {
          var row = rowRecords.get(node.element)
          if (!row) return
          row.hidden = !ancestorsVisible
          var expanded = !collapsedAxis.has(node.element)
          visit(node.children, ancestorsVisible && expanded)
        })
      }
      visit(axisTree.roots, true)
    }
    if (hierarchy) updateAxisVisibility()
  }

  // Cards/Table toggle for the Model Explorer. Created once inside the explorer
  // panel and re-rendered on refresh; the active mode lives in the boot state.
  function renderExplorerToolbar(doc, mode, onChange) {
    var content = doc.getElementById('nn-content')
    if (!content || !content.parentNode) return
    var host = doc.getElementById('nn-explorer-toolbar')
    if (!host) {
      host = el('div', 'nn-explorer-toolbar')
      host.id = 'nn-explorer-toolbar'
      content.parentNode.insertBefore(host, content)
    }
    host.innerHTML = ''
    var group = el('div', 'nn-viewmode')
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', 'Element view mode')
    ;[
      ['sheets', 'Sheets'],
      ['cards', 'Cards'],
      ['badges', 'Badges'],
      ['table', 'Table'],
    ].forEach(function (pair) {
      var b = el('button', 'nn-viewmode-btn', pair[1])
      b.setAttribute('type', 'button')
      b.setAttribute('data-mode', pair[0])
      b.setAttribute('aria-pressed', pair[0] === mode ? 'true' : 'false')
      if (pair[0] === mode) b.classList.add('active')
      b.addEventListener('click', function () {
        if (pair[0] !== mode && typeof onChange === 'function') onChange(pair[0])
      })
      group.appendChild(b)
    })
    host.appendChild(group)
  }

  function renderMatrices(doc, matrices, concepts, fallbackModelId, options) {
    var host =
      options && options.target && options.target.nodeType === 1
        ? options.target
        : doc.getElementById('nn-matrices')
    if (!host) return
    host.innerHTML = ''
    var conceptList = Array.isArray(concepts) ? concepts : []
    function headerBadge(entry, key, modelId) {
      var e = entry || {}
      var cMetaFull = conceptMetaOf(conceptList, e.concept)
      return UI.Ku(
        'element',
        {
          model: modelId,
          id: e.slug || UI.slug(e.label || key || 'unit'),
          label: e.label || key,
          index: cMetaFull.index,
          color: cMetaFull.color,
        },
        { doc: doc },
      )
    }
    ;(Array.isArray(matrices) ? matrices : []).forEach(function (matrix) {
      if (!isObject(matrix)) return
      var section = el('section', 'nn-matrix')
      if (!section) return
      var matrixModel = matrix.modelId || fallbackModelId || ''
      var matrixSlug = matrix.slug || UI.slug(matrix.name || 'matrix')
      var titleEl = el('h3', null, null)
      if (titleEl) {
        titleEl.appendChild(
          UI.Ku(
            'matrix',
            {
              model: matrixModel,
              family: matrixModel,
              name: matrixSlug,
              label: matrix.name || 'Matrix',
            },
            { doc: doc },
          ),
        )
        section.appendChild(titleEl)
      }
      var table = el('table', null, null)
      if (!table) return
      var rows = Array.isArray(matrix.rows) ? matrix.rows : []
      var cols = Array.isArray(matrix.cols) ? matrix.cols : []
      var cells = isObject(matrix.cells) ? matrix.cells : {}
      var head = isObject(matrix.head) ? matrix.head : {}
      var headCols = isObject(head.cols) ? head.cols : {}
      var headRows = isObject(head.rows) ? head.rows : {}

      var isStructured = rows.length && isObject(rows[0])
      if (isStructured && !cols.length) {
        var colMap = {}
        rows.forEach(function (r) {
          if (r && isObject(r.cells)) {
            Object.keys(r.cells).forEach(function (k) {
              colMap[k] = true
            })
          }
        })
        cols = Object.keys(colMap)
      }

      var headTr = el('tr', null, null)
      if (headTr) {
        var cornerTh = el('th', 'nn-matrix-corner', null)
        var srcConcept =
          matrix.source ||
          (rows.length &&
            headRows[isStructured ? rows[0].sourceId || rows[0].sourceLabel : rows[0]] &&
            headRows[isStructured ? rows[0].sourceId || rows[0].sourceLabel : rows[0]].concept) ||
          null
        var tgtConcept =
          matrix.target || (cols.length && headCols[cols[0]] && headCols[cols[0]].concept) || null
        if (cornerTh && srcConcept && tgtConcept) {
          var sMetaM = conceptMetaOf(conceptList, srcConcept)
          var tMetaM = conceptMetaOf(conceptList, tgtConcept)
          var cornerWrap = el('div', 'nn-matrix-corner-pills')
          cornerWrap.appendChild(
            UI.Ku(
              'section',
              {
                model: matrixModel,
                concept: srcConcept,
                label: srcConcept + ' ↓',
                index: sMetaM.index,
                color: sMetaM.color,
              },
              { doc: doc },
            ),
          )
          cornerWrap.appendChild(el('span', 'nn-matrix-corner-sep', '×'))
          cornerWrap.appendChild(
            UI.Ku(
              'section',
              {
                model: matrixModel,
                concept: tgtConcept,
                label: tgtConcept + ' →',
                index: tMetaM.index,
                color: tMetaM.color,
              },
              { doc: doc },
            ),
          )
          cornerTh.appendChild(cornerWrap)
        }
        headTr.appendChild(cornerTh)
        cols.forEach(function (c) {
          var th = el('th', null, null)
          if (th) th.appendChild(headerBadge(headCols[c], String(c), matrixModel))
          headTr.appendChild(th)
        })
        table.appendChild(headTr)
      }
      rows.forEach(function (r) {
        var tr = el('tr', null, null)
        if (!tr) return
        var rowKey = isStructured ? r.sourceId || r.sourceLabel || '' : String(r)
        var rowLabel = isStructured ? r.sourceLabel || r.sourceId || '' : String(r)
        var rowCells = isStructured ? r.cells || {} : cells[r] || cells[String(r)] || {}
        var rowTh = el('th', null, null)
        if (rowTh)
          rowTh.appendChild(
            headerBadge(headRows[rowKey] || headRows[rowLabel], rowLabel, matrixModel),
          )
        tr.appendChild(rowTh)
        cols.forEach(function (c) {
          var value = rowCells[c] != null ? String(rowCells[c]) : ''
          var isEmpty = value === '' || value === '-'
          var td = el('td', isEmpty ? 'nn-matrix-cell-empty' : 'nn-matrix-cell-filled', null)
          if (td) {
            td.setAttribute('data-matrix', String(matrix.name || 'matrix'))
            td.setAttribute('data-row', String(rowLabel))
            td.setAttribute('data-col', String(c))
            if (matrix.target) td.setAttribute('data-matrix-target', String(matrix.target))
            // The owning model address: a matrix-cell draft must target the model
            // that owns the matrix, never the domain id (apply_change resolves the
            // model by file stem / title, and `meta.modelId` is the domain).
            if (matrix.modelId) td.setAttribute('data-matrix-model', String(matrix.modelId))
            td.setAttribute('data-cell-raw', isEmpty ? '' : value)
            var rowEntry = headRows[rowKey] || headRows[rowLabel] || {}
            var colEntry = headCols[c] || {}
            var cellBadge = UI.Ku(
              'value',
              {
                model: matrixModel,
                matrix: matrixSlug,
                row: rowEntry.slug || UI.slug(rowLabel || 'row'),
                col: colEntry.slug || UI.slug(String(c) || 'col'),
                label: isEmpty ? '—' : value,
                vtype: matrix.widget,
              },
              { doc: doc },
            )
            var cellUnit = cellBadge.querySelector('[data-nn-component="ku-unit"]')
            if (!isEmpty && cellUnit) cellUnit.setAttribute('data-cell-value', value.toLowerCase())
            td.appendChild(cellBadge)
            if (isEmpty) {
              // An empty cell shows nothing; the cell itself is the control and does what
              // the cell's edit anchor does (the edit modal), or opens the unit's details
              // when there is no edit anchor (a console that is not in review mode).
              td.setAttribute('role', 'button')
              td.setAttribute('tabindex', '0')
              td.setAttribute('aria-label', 'Set a value for ' + rowLabel + ' and ' + c)
              var openEmptyCell = function () {
                var anchor =
                  td.querySelector('[data-nn-ctl="matrix-cell-anchor"]') ||
                  td.querySelector('[data-ku-more]')
                if (anchor && typeof anchor.click === 'function') anchor.click()
              }
              td.addEventListener('click', function (ev) {
                // A visible control inside the cell handles its own click.
                var inControl = ev && ev.target && ev.target.closest && ev.target.closest('button')
                if (!inControl) openEmptyCell()
              })
              td.addEventListener('keydown', function (ev) {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  if (ev.preventDefault) ev.preventDefault()
                  openEmptyCell()
                }
              })
            }
          }
          tr.appendChild(td)
        })
        table.appendChild(tr)
      })
      section.appendChild(table)
      host.appendChild(section)
    })
  }

  // Renders Chart.js line charts from the pure-data series mapping (charts capability).
  // Delegates to Studio (studio.js).
  function renderCharts(host, model, meta) {
    return Studio.renderCharts(host, model, meta)
  }

  // Draws a native Chart.js config ({ type, data, options }) into `host` and returns the
  // Chart, or null without Chart.js. The chart entry point for custom views; the contract
  // is documented on Studio.renderChart (studio.js).
  function renderChart(host, config, opts) {
    return Studio.renderChart(host, config, opts)
  }

  // Draws a node-and-edge diagram as SVG from the console's own spec and returns the svg.
  // The diagram entry point for custom views; the spec is documented on Studio.renderGraph.
  function renderGraph(host, spec, opts) {
    return Studio.renderGraph(host, spec, opts)
  }

  // Delegates timeline grid and studio view to Studio (studio.js).
  function renderTimelineGrid(container, model, meta, hooks) {
    return Studio.renderTimelineGrid(container, model, meta, hooks)
  }

  /* View registry. A view is a classic script that calls the registerView
     bound by viewRegistrar(id, source); the id is the file slug. A rejected
     registration throws AND is recorded in registry.errors(), which boot
     renders as the #nn-view-errors notice (a throw inside a <script> is
     otherwise visible only in devtools). */
  var VIEW_ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
  var RESERVED_VIEW_IDS = [
    'explorer',
    'unified-explorer',
    'structure',
    'matrices',
    'review',
    'navigator',
    'alerts',
  ]
  // The Structure tab renders the Knowledge explorer over the other half of the
  // domaiNN: the models whose blueprint declares a `nature` collection. It shares the
  // explorer panel, the rail and every filter; only the model slice differs.
  var STRUCTURE_VIEW_ID = 'structure'

  /* Sheet registry. A sheet is the body an opened knowledge unit shows: a classic
     script that calls the registerSheet bound by sheetRegistrar(id, source), exactly
     like a view. Three points differ from views, and all are deliberate:
       - a sheet is scoped to a unit and, optionally, a concept (for example the unit
         `element` and the concept `Scene`). Omitting the concept means "every unit of
         this kind"; a unit no container mounts yet (a field sheet) registers and lists,
         and simply has nowhere to render until a container names it.
       - the same (unit, concept, id) REPLACES the previous sheet instead of failing, the
         way a local model extends a blueprint's model: a domaiNN sheet wins over the
         bluepriNNt sheet it copies, and another id is another tab.
       - the generic sheet is built in under the reserved id `generic`, which no file may
         register, so a built-in tab and a custom tab can never share a panel.
     A rejected registration throws AND is recorded in errors(), which boot renders as
     the #nn-view-errors notice. */
  var RESERVED_SHEET_IDS = ['generic']
  // The units a sheet may target. `concept` is listed so a concept sheet can exist
  // without a registry change; no container mounts one yet.
  var SHEET_UNITS = ['element', 'concept', 'field']
  // The id the built-in sheet uses, and the id a generic tab controls.
  var GENERIC_SHEET_ID = 'generic'

  function createSheetRegistry() {
    var sheets = []
    var errors = []

    function report(source, reason) {
      errors.push({ source: source, reason: reason })
    }

    function reject(source, reason) {
      report(source, reason)
      throw new Error(reason)
    }

    function keyOf(def) {
      return def.unit + '\u0000' + (def.concept || '') + '\u0000' + def.id
    }

    // Returns '' when valid, otherwise a message naming the sheet id and field.
    function validate(def) {
      if (!def || typeof def !== 'object') return 'sheet "(missing id)": definition must be an object'
      var id = typeof def.id === 'string' ? def.id : ''
      var at = 'sheet "' + (id || '(missing id)') + '": '
      if (!VIEW_ID_RE.test(id)) return at + 'id must be a slug of lowercase alphanumerics and hyphens'
      if (RESERVED_SHEET_IDS.indexOf(id) >= 0) return at + 'id is reserved'
      if (!nonEmptyString(def.title)) return at + 'title must be a non-empty string'
      if (SHEET_UNITS.indexOf(def.unit) < 0) {
        return at + 'unit must be one of ' + SHEET_UNITS.join(', ')
      }
      if (def.concept !== undefined && !nonEmptyString(def.concept)) {
        return at + 'concept must be a non-empty string when present'
      }
      if (typeof def.order !== 'number' || !isFinite(def.order)) {
        return at + 'order must be a finite number'
      }
      if (typeof def.mount !== 'function') return at + 'mount must be a function'
      return ''
    }

    function register(def) {
      var source = def && def.source ? String(def.source) : 'registerSheet'
      var reason = validate(def)
      if (reason) reject(source, reason)
      var entry = Object.assign({}, def, { source: source })
      for (var i = 0; i < sheets.length; i++) {
        if (keyOf(sheets[i]) === keyOf(entry)) {
          // The nearer sheet wins: a domaiNN sheet replaces the bluepriNNt one it copies.
          sheets[i] = entry
          return entry.id
        }
      }
      sheets.push(entry)
      return entry.id
    }

    // Binds the file slug and source; a declared id that differs is rejected exactly as
    // viewRegistrar rejects it, so the emitted script always names its own sheet.
    function registrar(id, source) {
      return function (def) {
        var sheetId = def && def.id !== undefined ? def.id : id
        if (def && def.id !== undefined && def.id !== id && !def.id.startsWith(id + '-')) {
          reject(source, 'sheet "' + id + '": declared id "' + def.id + '" does not match the file slug')
        }
        return register(Object.assign({}, def, { id: sheetId, source: source }))
      }
    }

    return {
      register: register,
      registrar: registrar,
      report: report,
      list: function () {
        return sheets.slice()
      },
      // The sheets that render a unit of this concept, in (order, id) order: the ones bound
      // to the concept first, then the unit-wide ones. A sheet for another concept never
      // matches.
      forUnit: function (unit, concept) {
        var match = sheets.filter(function (s) {
          if (s.unit !== unit) return false
          return !s.concept || (concept != null && String(s.concept) === String(concept))
        })
        return match.sort(function (a, b) {
          var scopeA = a.concept ? 0 : 1
          var scopeB = b.concept ? 0 : 1
          return scopeA - scopeB || a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
        })
      },
      errors: function () {
        return errors.slice()
      },
    }
  }

  var defaultSheetRegistry = createSheetRegistry()
  // The registry the page wants its element cards to use, installed by boot before the
  // first card renders. A page that boots twice replaces it, never merges it.
  var sheetOptionsProvider = null

  function sheetOptionsFor() {
    return sheetOptionsProvider || {}
  }

  var ICON_NAME_RE = /^[a-z0-9-]+$/
  var VIEW_KINDS = ['editable', 'readonly']
  // The frame has no scripts and no same-origin access, so a meta-refresh
  // navigation inside it is accepted and out of scope here.
  var VIEW_CSP_META =
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; base-uri 'none'; form-action 'none'; img-src data: blob:; style-src 'unsafe-inline'\">"

  function nonEmptyString(v) {
    return typeof v === 'string' && v.trim() !== ''
  }

  // The Domain view and the views shown as its sub-tabs, in sub-tab order. The first one is
  // the Domain view itself (its "Overview" sub-tab).
  var DOMAIN_SUBVIEWS = ['domain', 'alerts', 'metamodel', 'structure', 'map', 'users', 'versions']

  // The Knowledge view and the views shown as its sub-tabs, in sub-tab order. The first one is
  // the explorer (its "Elements" sub-tab), the model explorer over the regular elements.
  var KNOWLEDGE_SUBVIEWS = ['explorer', 'files', 'matrices']

  var TAB_ICONS = {
    chart: 'bar-chart-2',
    'chart-bar': 'bar-chart-2',
    matrices: 'table',
    explorer: 'boxes',
    review: 'edit',
    metamodel: 'boxes',
    timeline: 'clock',
    layout: 'layout-dashboard',
    network: 'workflow',
    columns: 'split',
    list: 'list-ordered',
    milestone: 'tag',
    'git-commit': 'git-branch',
    alerts: 'bell',
    user: 'user',
    users: 'user',
  }

  // Returns '' when valid, otherwise a message naming the view id and field.
  function validateViewDef(def) {
    if (!def || typeof def !== 'object') return 'view "(missing id)": definition must be an object'
    var id = typeof def.id === 'string' ? def.id : ''
    var at = 'view "' + (id || '(missing id)') + '": '
    if (!VIEW_ID_RE.test(id)) return at + 'id must be a slug of lowercase alphanumerics and hyphens'
    if (RESERVED_VIEW_IDS.indexOf(id) >= 0) return at + 'id is reserved'
    if (!nonEmptyString(def.title)) return at + 'title must be a non-empty string'
    if (typeof def.icon !== 'string' || !ICON_NAME_RE.test(def.icon)) {
      return at + 'icon must be a slug of lowercase alphanumerics and hyphens'
    }
    var iconKey = TAB_ICONS[def.icon] || def.icon
    if (typeof nnIcons !== 'undefined' && nnIcons && nnIcons.ICONS && !nnIcons.ICONS[iconKey]) {
      return (
        at +
        'icon "' +
        def.icon +
        '" is unknown (known icons: ' +
        Object.keys(nnIcons.ICONS).sort().join(', ') +
        ')'
      )
    }
    if (typeof def.order !== 'number' || !isFinite(def.order))
      return at + 'order must be a finite number'
    if (VIEW_KINDS.indexOf(def.kind) < 0) return at + 'kind must be "editable" or "readonly"'
    if (typeof def.mount !== 'function') return at + 'mount must be a function'
    return ''
  }

  function createViewRegistry() {
    var views = []
    var errors = []

    function report(id, sources, reason) {
      errors.push({ id: id, sources: sources, reason: reason })
    }

    function reject(id, sources, reason) {
      report(id, sources, reason)
      throw new Error(reason)
    }

    function register(def) {
      var id = def && typeof def.id === 'string' && def.id ? def.id : '(missing id)'
      var source = def && def.source ? String(def.source) : 'registerView'
      var reason = validateViewDef(def)
      if (reason) reject(id, [source], reason)
      for (var i = 0; i < views.length; i++) {
        if (views[i].id === id) {
          reject(
            id,
            [views[i].source, source],
            'view "' + id + '": duplicate id (already registered by ' + views[i].source + ')',
          )
        }
      }
      views.push(Object.assign({}, def, { source: source }))
      return id
    }

    // Binds the file slug and source; a declared id that differs is rejected.
    function registrar(id, source) {
      return function (def) {
        var viewId = def && def.id !== undefined ? def.id : id
        if (def && def.id !== undefined && def.id !== id && !def.id.startsWith(id + '-')) {
          reject(
            id,
            [source],
            'view "' + id + '": declared id "' + def.id + '" does not match the file slug',
          )
        }
        return register(Object.assign({}, def, { id: viewId, source: source }))
      }
    }

    return {
      register: register,
      registrar: registrar,
      report: report,
      list: function () {
        return views.slice()
      },
      errors: function () {
        return errors.slice()
      },
    }
  }

  var defaultViewRegistry = createViewRegistry()

  // Creates the nav, the explorer/matrices/review panels and moves the hosts
  // into them. Idempotent: existing nodes are reused.
  function ensureTabShell(doc, model) {
    var mainEl = doc && typeof doc.querySelector === 'function' ? doc.querySelector('main') : null
    var tabsNav = doc.getElementById('nn-view-tabs')
    if (!tabsNav && mainEl) {
      tabsNav = el('nav', 'nn-view-tabs')
      tabsNav.id = 'nn-view-tabs'
      tabsNav.style.display = 'none'
      var toolbar = mainEl.querySelector('.nn-toolbar')
      if (toolbar && toolbar.nextSibling) mainEl.insertBefore(tabsNav, toolbar.nextSibling)
      else if (mainEl.firstChild) mainEl.insertBefore(tabsNav, mainEl.firstChild)
      else mainEl.appendChild(tabsNav)
    }
    if (!tabsNav) return null

    var explorerPanel = doc.getElementById('nn-tab-explorer')
    if (!explorerPanel && mainEl) {
      explorerPanel = el('div', 'nn-tab-panel active')
      explorerPanel.id = 'nn-tab-explorer'
      var hosts = ['nn-doc', 'nn-content', 'nn-matrices']
        .map(function (id) {
          return doc.getElementById(id)
        })
        .filter(Boolean)
      if (hosts.length && hosts[0].parentNode === mainEl) {
        mainEl.insertBefore(explorerPanel, hosts[0])
        hosts.forEach(function (h) {
          explorerPanel.appendChild(h)
        })
      } else {
        mainEl.appendChild(explorerPanel)
      }
    }

    var reviewPanel = doc.getElementById('nn-tab-review')
    if (!reviewPanel && mainEl) {
      reviewPanel = el('div', 'nn-tab-panel')
      reviewPanel.id = 'nn-tab-review'
      mainEl.appendChild(reviewPanel)
    }
    return { nav: tabsNav, main: mainEl, review: reviewPanel, explorer: explorerPanel }
  }

  // meta.consoleScope = { view: id } marks a standalone --view export: no built-in
  // tabs, only that view, and drafts kept apart from the domain console's.
  function consoleScopeOf(meta) {
    var scope = meta && meta.consoleScope
    return isObject(scope) && nonEmptyString(scope.view) ? scope.view : ''
  }

  // The full console scope: a view id, a model allow-list, a read-only flag and a
  // human label. `writeConsole` writes it into `meta.consoleScope` (console-scope).
  function consoleScopeMeta(meta) {
    var scope = isObject(meta && meta.consoleScope) ? meta.consoleScope : {}
    var models = Array.isArray(scope.models)
      ? scope.models
          .map(function (m) {
            return String(m == null ? '' : m).trim()
          })
          .filter(function (m) {
            return m !== ''
          })
      : []
    return {
      view: nonEmptyString(scope.view) ? String(scope.view) : '',
      models: models,
      readOnly: scope.readOnly === true,
      label: nonEmptyString(scope.label) ? String(scope.label) : '',
    }
  }

  // The draft store is keyed per scope so two scoped consoles sharing a domain id do
  // not share drafts (console-scope).
  function draftStoreId(baseId, scope) {
    var id = String(baseId == null ? '' : baseId)
    if (scope && scope.view) id += '::view:' + scope.view
    if (scope && Array.isArray(scope.models) && scope.models.length > 0) {
      id += '::models:' + scope.models.join(',')
    }
    return id
  }

  // ── Copy identity ──────────────────────────────────────────────────────────
  // A domaiNN is often open in several copies at once (the primary checkout and each linked
  // worktree), and the exporter keeps meta.domainId path-free on purpose. The \`nn-origin\` slot
  // names the copy that exported this console: { root, worktree, branch, head, dirty }.

  /** The nn-origin slot, or null when it is absent, corrupt or has no root. */
  function parseOriginSlot(raw) {
    var text = String(raw == null ? '' : raw).trim()
    if (text === '') return null
    var parsed
    try {
      parsed = JSON.parse(text)
    } catch (e) {
      return null
    }
    return isObject(parsed) && nonEmptyString(parsed.root) ? parsed : null
  }

  /** The origin a console document holds, or null. */
  function originOfDocument(doc) {
    return parseOriginSlot(slotText(doc, 'nn-origin'))
  }

  /** The header badge: "linked · <folder> · <branch>@<head> +<uncommitted>". */
  function copyBadgeText(origin) {
    if (!origin || !nonEmptyString(origin.root)) return ''
    var name = String(origin.root).replace(/[\\/]+$/, '')
    name = name.slice(name.lastIndexOf('/') + 1) || String(origin.root)
    var parts = []
    if (nonEmptyString(origin.worktree)) parts.push(String(origin.worktree))
    parts.push(name)
    var rev = ''
    if (nonEmptyString(origin.head)) {
      rev = (nonEmptyString(origin.branch) ? String(origin.branch) : 'detached') + '@' + origin.head
    } else if (nonEmptyString(origin.branch)) {
      rev = String(origin.branch)
    }
    var dirty = typeof origin.dirty === 'number' && origin.dirty > 0 ? '+' + origin.dirty : ''
    var tail = [rev, dirty].filter(Boolean).join(' ')
    if (tail) parts.push(tail)
    return parts.join(' · ')
  }

  /**
   * The draft store key of a console: the scoped id, plus the copy that exported it. No origin
   * leaves the key as it was. Drafts saved under an older key are simply never read.
   */
  function draftStoreKey(baseKey, origin) {
    var key = String(baseKey == null ? '' : baseKey)
    return origin && nonEmptyString(origin.root) ? key + '::copy:' + origin.root : key
  }

  /** A filesystem path in one comparable shape: decoded, forward slashes, no slash before a drive. */
  function normalizeFsPath(path) {
    var text = String(path == null ? '' : path)
    try {
      text = decodeURIComponent(text)
    } catch (e) {
      /* a malformed escape stays as typed */
    }
    return text
      .replace(/\\/g, '/')
      .replace(/^\/([A-Za-z]:)/, '$1')
      .replace(/^([A-Za-z]):/, function (_m, drive) {
        return drive.toLowerCase() + ':'
      })
  }

  /**
   * True when a console opened from a file: URL sits outside the root that exported it.
   * The folder of the console file is compared with the root; the drive letter is
   * case-insensitive, the rest is exact. Another protocol, or a UNC root whose host the
   * location path does not carry, is never reported.
   */
  function openedElsewhere(origin, loc) {
    if (!origin || !nonEmptyString(origin.root) || !loc || loc.protocol !== 'file:') return false
    var root = normalizeFsPath(origin.root).replace(/\/+$/, '')
    if (root.indexOf('//') === 0) return false
    var file = normalizeFsPath(loc.pathname)
    var dir = file.slice(-1) === '/' ? file.replace(/\/+$/, '') : file.slice(0, file.lastIndexOf('/'))
    return !(dir === root || dir.indexOf(root + '/') === 0)
  }

  /** Read-only consoles never offer an edit control. */
  function applyReadOnlyControls(doc) {
    var selectors = [
      '#nn-review-dock button',
      '[data-nn-edit]',
      '.nn-card-edit',
      '[data-nn-propose]',
      '#nn-edit',
      '.nn-review-actions button',
    ]
    selectors.forEach(function (sel) {
      var nodes = doc.querySelectorAll(sel)
      for (var i = 0; i < nodes.length; i++) nodes[i].disabled = true
    })
  }

  // Built-in tabs, registered per boot (they are not in the registry).
  // The models a reader thinks of as the domaiNN's content: every model but the
  // synthetic change log, which the Summary counts as changes instead.
  function summaryModels(meta) {
    var models = meta && Array.isArray(meta.models) ? meta.models : []
    return models.filter(function (m) {
      return m && m.id !== 'changes'
    })
  }

  // Translates the iNNfo vocabulary for a newcomer. It lives in the Versions tab,
  // beside the upgrade contract: both explain the domain in one place, and the
  // header's info popover stays focused on the copy that produced this file.
  var VOCABULARY_LEGEND = [
    ['bluepriNNt', 'the template a model follows'],
    ['concept', 'a type of card'],
    ['element', 'one card'],
    ['field', 'one piece of data on a card'],
  ]

  // The upgrade contract, in one line. Someone looking at a domain is wondering
  // whether their work survives an upgrade; the answer is short enough to sit
  // under the version it applies to in the Versions tab, and the full page is
  // one link away.
  var UPGRADE_CONTRACT_URL =
    'https://cognnitive.com/documentation/#/content/concepts/upgrade-contract'

  function upgradeContractNoteHtml() {
    return (
      '<div class="nn-contract-note">' +
      'Your files are yours: they stay readable, a snapshot always restores, and an upgrade ' +
      'warns instead of rewriting silently. ' +
      '<a href="' + UPGRADE_CONTRACT_URL + '" target="_blank" rel="noopener">' +
      'What upgrades guarantee</a>' +
      '</div>'
    )
  }

  function vocabularyLegendHtml() {
    return (
      '<div class="nn-vocab-legend" role="group" aria-label="Vocabulary">' +
      VOCABULARY_LEGEND.map(function (pair) {
        return '<div><strong>' + pair[0] + '</strong><span>' + pair[1] + '</span></div>'
      }).join('') +
      '</div>'
    )
  }

  // Switches to the Knowledge tab with `token` (a facet such as `concept:Deal`) in
  // the search box. Every "show me these" link in the console goes through here.
  function revealInKnowledge(doc, token) {
    var search = doc.getElementById('nn-search')
    if (search) {
      search.value = token
      if (typeof CustomEvent === 'function') {
        search.dispatchEvent(new CustomEvent('input', { bubbles: true }))
      }
    }
    var expBtn = doc.querySelector('.nn-view-tab[data-tab="navigator"]')
    if (expBtn && typeof expBtn.click === 'function') expBtn.click()
  }

  // A dashboard number: label, value and an optional line of context.
  function kpiCard(label, value, sub) {
    var card = el('div', 'nn-kpi-card')
    card.appendChild(el('div', 'kpi-label', label))
    card.appendChild(el('div', 'kpi-value', value))
    if (sub) card.appendChild(el('div', 'kpi-sub', sub))
    return card
  }


  // The value a run recorded for one of its artifacts (issue #1604): the substituted path,
  // the status and the sha256 the fold carries. A run's state is the only place the realized
  // path lives — the procedure's Artifact element holds the template (`at::`).
  function runArtifactRecord(state, slug) {
    if (!state || !state.artifacts || !slug) return null
    var row = state.artifacts[slug]
    if (!row || typeof row !== 'object') return null
    return {
      status: String(row.status || ''),
      value: typeof row.value === 'string' ? row.value : '',
      rev: typeof row.rev === 'string' ? row.rev : '',
      kind: String(row.kind || 'file'),
      step: typeof row.step === 'string' ? row.step : '',
    }
  }

  // The href a console-relative path needs: encodes each segment for a link, while a
  // `file:///` page still resolves it beside the console file itself.
  function consoleRelativeHref(path) {
    return String(path || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .split('/')
      .map(function (segment) {
        try {
          return encodeURIComponent(segment)
        } catch (e) {
          return segment
        }
      })
      .join('/')
  }

  // The run a deep link reached an Artifact card from. The stepper passes `run=<id>` in the
  // Navigator hash; a missing parameter or one naming no run of the payload returns null.
  function runRecordedForArtifact(payload, artifact, runId) {
    if (!payload || !artifact || !runId) return null
    var model = payload.model || {}
    var graphs = Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []
    for (var i = 0; i < graphs.length; i++) {
      var runs = (graphs[i] && Array.isArray(graphs[i].runs) && graphs[i].runs) || []
      for (var j = 0; j < runs.length; j++) {
        var run = runs[j]
        if (!run || String(run.id) !== String(runId)) continue
        var slug = String(artifact.slug || '')
        if (!slug) {
          var fields = (artifact.fields && typeof artifact.fields === 'object' && artifact.fields) || {}
          slug = String(fields.slug || String(artifact.id || '').split('@').pop() || '')
        }
        var record = runArtifactRecord(run.state, slug)
        if (!record) return null
        return { run: String(run.id), artifact: slug, record: record, def: artifact }
      }
    }
    return null
  }

  // The block an Artifact card shows when it is reached from a run that recorded a value
  // for it (issue #1604): status, the full sha256 and, for `kind file` with a value, a
  // link to open the produced file relative to the console.
  function artifactRunValueNode(doc, info) {
    var record = info && info.record
    if (!record) return null
    var section = el('section', 'nn-artifact-run-value')
    section.setAttribute('data-artifact-run-value', info.artifact)
    section.appendChild(el('h3', 'nn-artifact-run-value-title', 'Run value'))
    var list = el('dl', 'nn-artifact-run-value-list')
    var addRow = function (label, value, cls) {
      var row = el('div', 'nn-artifact-run-value-row')
      row.appendChild(el('dt', null, label))
      var dd = el('dd', null, value)
      if (cls) dd.className = cls
      row.appendChild(dd)
      list.appendChild(row)
      return dd
    }
    addRow('Status', record.status || 'recorded')
    addRow('Run', info.run)
    if (record.value) addRow('Value', record.value, 'nn-artifact-run-value-path')
    if (record.rev) addRow('SHA-256', record.rev, 'nn-artifact-run-value-rev')
    section.appendChild(list)
    if (!record.value) {
      section.appendChild(el('p', 'nn-artifact-run-value-pending', 'The run has not produced a file yet.'))
      return section
    }
    if (record.kind === 'file') {
      var link = el('a', 'nn-artifact-open-file', 'Open file')
      link.setAttribute('data-artifact-open-file', 'true')
      link.setAttribute('href', consoleRelativeHref(record.value))
      link.setAttribute('target', '_blank')
      link.setAttribute('rel', 'noopener')
      link.setAttribute('title', 'Open ' + record.value)
      section.appendChild(link)
    }
    return section
  }

  // Opens any model, concept or element directly in the generic Navigator view, giving every
  // custom view and sheet one uniform breadcrumb, hash URL and element sheet experience.
  function openInNavigator(doc, target) {
    if (!doc || !target) return false
    var navBtn = doc.querySelector && doc.querySelector('.nn-view-tab[data-tab="navigator"]')
    var tabsApi = doc.__nnConsoleState && doc.__nnConsoleState.tabs
    var canSelect = !!(tabsApi && typeof tabsApi.select === 'function')
    // The tabs API is the authority that switches the panel and mounts the view; a console
    // whose Navigator tab button is missing from the DOM can still be navigated through it
    // (#1614). Only when neither exists is there nothing to open.
    if (!navBtn && !canSelect) return false
    var nextHash = formatNavigatorHash(target)
    var alreadyActive = tabsApi
      ? tabsApi.current() === 'navigator'
      : !!(navBtn && navBtn.classList && navBtn.classList.contains('active'))
    var changed = doc.location && doc.location.hash !== nextHash
    if (doc.location) doc.location.hash = nextHash
    // Always select with fromHash=true so mountTabs keeps the deep-link hash intact instead
    // of overwriting it with plain `#navigator`.
    if (!alreadyActive) {
      if (canSelect) {
        tabsApi.select('navigator', true)
      } else if (navBtn && typeof navBtn.click === 'function') {
        navBtn.click()
        if (doc.location && doc.location.hash !== nextHash) doc.location.hash = nextHash
      }
    }
    if ((alreadyActive || !changed) && doc.defaultView && typeof doc.defaultView.dispatchEvent === 'function') {
      try {
        doc.defaultView.dispatchEvent(new doc.defaultView.Event('hashchange'))
      } catch {
        /* ignore */
      }
    }
    return true
  }

  /**
   * Navigator (`id: 'navigator'`): the one view for browsing a domaiNN. It combines the
   * canonical location drill-down (Domain -> Model -> Concept -> Element / Field / Matrix),
   * Structure + Content scopes, the presentation modes (Sheets | Cards | Badges | Table),
   * transversal search results, adaptive Files/Matrices sub-tabs, and inline
   * onboarding/search-help guidance.
   */
  function mountUnifiedExplorer(ctx) {
    var doc = ctx.doc
    var host = ctx.container
    var model = (ctx.payload && ctx.payload.model) || {}
    var meta = (ctx.payload && ctx.payload.meta) || {}
    var schema = (ctx.payload && ctx.payload.schema) || {}
    var elements = Array.isArray(model.elements) ? model.elements : []
    var fallbackModelId = String(meta.modelId || meta.model || 'model')
    var models =
      Array.isArray(meta.models) && meta.models.length
        ? meta.models
        : [{ id: fallbackModelId, title: meta.title || 'Model' }]
    var matrices = Array.isArray(model.matrices) ? model.matrices : []
    var filesPayload = model && model.files
    var hasFiles =
      !!filesPayload &&
      ((Array.isArray(filesPayload.inventory) && filesPayload.inventory.length > 0) ||
        (Array.isArray(filesPayload.origins) && filesPayload.origins.length > 0))
    var hasMatrices = matrices.length > 0
    var refs = buildRefsByName(elements)
    var incoming = incomingRelationsMap(elements)

    var CORE_BP_SET = {
      sources: 1,
      artifacts: 1,
      procedures: 1,
      changes: 1,
      runs: 1,
      sidecar: 1,
      executions: 1,
    }
    var NAV_NATURE = {
      domain: 'container',
      document: 'container',
      section: 'structure',
      field: 'structure',
      matrix: 'structure',
      element: 'content',
    }
    var VALID_MODES = ['sheets', 'cards', 'badges', 'table']
    var VALID_SCOPES = ['all', 'content', 'structure']
    var VALID_SUBS = ['browse', 'files', 'matrices']

    var openGroups = {}
    var onboardVisible = true
    var helpOpen = false
    var isRendering = false
    var current = {
      sub: 'browse',
      scope: 'all',
      mode: 'cards',
      focus: '',
      concept: '',
      element: '',
      field: '',
      matrix: '',
      from: '',
      run: '',
      step: '',
      q: '',
      sort: '',
      dir: '',
      g: '',
    }

    function natureOf(kind) {
      return NAV_NATURE[kind] || 'content'
    }

    function isStructuralModel(entry) {
      if (!entry) return false
      if (entry.structure || entry.role) return true
      var bp = String(entry.blueprint || entry.family || entry.template || '').toLowerCase()
      return !!CORE_BP_SET[bp]
    }

    function isCollapsedRecord(entry) {
      if (!entry) return false
      if (isHistorical(entry)) return true
      var bp = String(entry.blueprint || entry.family || '').toLowerCase()
      return bp === 'changes' || String(entry.id || '').toLowerCase() === 'changes'
    }

    function parentModel(entry) {
      var id = String((entry && entry.id) || '')
      var storage = entry && entry.storage
      if (!storage || storage.kind !== 'instance' || !storage.container || id.lastIndexOf('/') < 0)
        return null
      if (
        !models.some(function (other) {
          return String(other.id) === String(storage.container)
        })
      )
        return null
      var parentId = id.slice(0, id.lastIndexOf('/'))
      if (String(storage.container) !== parentId) return null
      return (
        models.find(function (m) {
          return String(m.id) === parentId
        }) || null
      )
    }

    function button(label, fn, extraClass) {
      var b = el('button', 'btn btn-ghost btn-sm' + (extraClass ? ' ' + extraClass : ''), label)
      b.type = 'button'
      b.addEventListener('click', fn)
      return b
    }

    function levelBadge(kind, core) {
      var names = {
        domain: 'Domain',
        document: 'Model',
        section: 'Concept',
        field: 'Field',
        matrix: 'Matrix',
        element: 'Element',
      }
      var badge = el('span', 'nn-navigator-level', names[kind] || kind)
      var level = kind === 'document' ? 'model' : kind === 'section' ? 'concept' : kind
      badge.setAttribute('data-navigator-level', level)
      badge.setAttribute('data-navigator-nature', natureOf(kind))
      if (core) badge.setAttribute('data-navigator-core', 'true')
      return badge
    }

    function navRow(kind, label, detail, action, core) {
      var row = button('', action)
      row.className = 'nn-navigator-row'
      row.setAttribute('data-navigator-nature', natureOf(kind))
      if (core) row.setAttribute('data-navigator-core', 'true')
      row.appendChild(levelBadge(kind, core))
      row.appendChild(el('span', 'nn-navigator-row-label', label))
      if (detail) row.appendChild(el('span', 'nn-navigator-row-detail', detail))
      var arrow = el('span', 'nn-navigator-row-arrow', '→')
      arrow.setAttribute('aria-hidden', 'true')
      row.appendChild(arrow)
      return row
    }

    function resolveConceptName(slugOrName) {
      var targetSlug = slugify(slugOrName)
      var lower = String(slugOrName || '').toLowerCase()
      var list = Array.isArray(schema.concepts) ? schema.concepts : []
      for (var i = 0; i < list.length; i++) {
        var c = list[i]
        if (c && c.name && (slugify(c.name) === targetSlug || String(c.name).toLowerCase() === lower)) {
          return String(c.name)
        }
      }
      for (var j = 0; j < elements.length; j++) {
        var el = elements[j]
        if (el && el.concept && (slugify(el.concept) === targetSlug || String(el.concept).toLowerCase() === lower)) {
          return String(el.concept)
        }
      }
      return String(slugOrName || '')
    }
    function findElementByAddress(modelId, elemSlug) {
      var qualified = modelId ? modelId + '@' + elemSlug : elemSlug
      var defaultModelId = String(meta.modelId || meta.model || 'model')
      for (var i = 0; i < elements.length; i++) {
        var e = elements[i]
        if (!e) continue
        if (String(e.id) === qualified) return e
      }
      for (var j = 0; j < elements.length; j++) {
        var e2 = elements[j]
        if (!e2) continue
        var owner = String(e2.modelId || defaultModelId)
        if (owner === modelId && (String(e2.slug || '') === elemSlug || String(e2.id) === elemSlug)) {
          return e2
        }
      }
      return null
    }
    function resolveAddressState(addr, params) {
      var out = {
        focus: '',
        concept: '',
        element: '',
        step: params.get('step') || '',
        from: params.get('from') || '',
        run: params.get('run') || '',
        field: '',
        matrix: '',
        address: addr,
        q: params.get('q') || '',
        sort: params.get('sort') || '',
        dir: params.get('dir') || '',
        g: params.get('g') || '',
      }
      if (!addr || addr === 'domaiNN_NN.md') return out
      var directEl = null
      for (var i = 0; i < elements.length; i++) {
        var cand = elements[i]
        if (!cand) continue
        if (String(cand.id) === addr || (cand.modelId && String(cand.modelId) + '@' + String(cand.id) === addr)) {
          directEl = cand
          break
        }
      }
      if (directEl && (addr.indexOf('&') === -1 || addr.indexOf('#') !== -1)) {
        out.focus = String(directEl.modelId || meta.modelId || meta.model || 'model')
        out.concept = String(directEl.concept || '')
        out.element = String(directEl.id)
        return out
      }
      var addrApi = getnnAddress()
      var parsed = addrApi && addrApi.parseUnitAddress ? addrApi.parseUnitAddress(addr) : null
      if (!parsed) return out
      if (parsed.kind === 'domain') return out
      if (parsed.kind === 'document') {
        out.focus = parsed.modelId || ''
        return out
      }
      if (parsed.kind === 'section') {
        out.focus = parsed.modelId || ''
        out.concept = resolveConceptName(parsed.slug)
        return out
      }
      if (parsed.kind === 'element') {
        var foundEl = findElementByAddress(parsed.modelId || '', parsed.slug || '')
        out.focus = parsed.modelId || ''
        out.element = foundEl ? String(foundEl.id) : (parsed.modelId ? parsed.modelId + '@' + parsed.slug : parsed.slug || '')
        out.concept = foundEl && foundEl.concept ? String(foundEl.concept) : ''
        return out
      }
      if (parsed.kind === 'value') {
        if (addr.indexOf('@concept:') !== -1) {
          out.focus = parsed.modelId || ''
          out.concept = resolveConceptName(parsed.slug)
          out.field = (parsed.subunits && parsed.subunits[0]) || ''
          return out
        }
        if (parsed.subunits && parsed.subunits.length === 2) {
          out.focus = parsed.modelId || ''
          var allM = Array.isArray(model.matrices) ? model.matrices : []
          var mx = allM.find(function (m) {
            return m && (!m.modelId || String(m.modelId) === out.focus) && slugify(m.slug || m.name || '') === parsed.slug
          })
          out.matrix = (mx && (mx.slug || mx.name)) || parsed.slug || ''
          out.concept = (mx && (mx.source || mx.target)) || ''
          return out
        }
        var valEl = findElementByAddress(parsed.modelId || '', parsed.slug || '')
        out.focus = parsed.modelId || ''
        out.element = valEl ? String(valEl.id) : (parsed.modelId ? parsed.modelId + '@' + parsed.slug : parsed.slug || '')
        out.concept = valEl && valEl.concept ? String(valEl.concept) : ''
        return out
      }
      if (parsed.kind === 'matrix') {
        out.focus = parsed.modelId || ''
        var mList = Array.isArray(model.matrices) ? model.matrices : []
        var foundMx = mList.find(function (m) {
          return m && (!out.focus || !m.modelId || String(m.modelId) === out.focus) && slugify(m.slug || m.name || '') === parsed.slug
        })
        if (!out.focus && foundMx && foundMx.modelId) out.focus = String(foundMx.modelId)
        out.matrix = (foundMx && (foundMx.slug || foundMx.name)) || parsed.slug || ''
        out.concept = (foundMx && (foundMx.source || foundMx.target)) || ''
        return out
      }
      if (parsed.kind === 'concept' || parsed.kind === 'field') {
        var cName = resolveConceptName(parsed.slug)
        var family = parsed.family || ''
        var bpModel = models.find(function (m) {
          return m && (String(m.family || '') === family || String(m.blueprint || '') === family)
        }) || models.find(function (m) {
          return m && elements.some(function (e) { return e && String(e.modelId) === String(m.id) && e.concept === cName })
        }) || models[0]
        out.focus = bpModel ? String(bpModel.id) : ''
        out.concept = cName
        if (parsed.kind === 'field') out.field = (parsed.subunits && parsed.subunits[0]) || ''
        return out
      }
      return out
    }
    function parseState() {
      var hashStr = String((doc.location && doc.location.hash) || '')
      var next = {
        sub: 'browse',
        scope: 'all',
        mode: 'cards',
        focus: '',
        concept: '',
        element: '',
        field: '',
        matrix: '',
        from: '',
        run: '',
        step: '',
        q: '',
        sort: '',
        dir: '',
        g: '',
      }
      var addressRoute = parseAddressHash(hashStr, { models: models, elements: elements })
      if (addressRoute) {
        Object.assign(next, resolveAddressState(addressRoute.address, addressRoute.params))
        if (VALID_MODES.indexOf(addressRoute.params.get('mode')) >= 0) next.mode = addressRoute.params.get('mode')
        if (VALID_SCOPES.indexOf(addressRoute.params.get('scope')) >= 0) next.scope = addressRoute.params.get('scope')
      }
      var prefix = ['#unified-explorer', '#navigator', '#explorer', '#structure', '#files', '#matrices'].find(function (p) {
        return hashStr === p || hashStr.indexOf(p + '&') === 0 || hashStr.indexOf(p + '?') === 0
      })
      if (prefix) {
        if (prefix === '#structure') next.scope = 'structure'
        if (prefix === '#files') next.sub = 'files'
        if (prefix === '#matrices') next.sub = 'matrices'
        var raw = hashStr.slice(prefix.length)
        var qIdx = raw.indexOf('?')
        var paramStr = qIdx !== -1 ? raw.slice(qIdx + 1) : raw.replace(/^&/, '')
        var params = new URLSearchParams(paramStr)
        var sub = params.get('sub') || ''
        if (VALID_SUBS.indexOf(sub) >= 0) next.sub = sub
        var scope = params.get('scope') || ''
        if (VALID_SCOPES.indexOf(scope) >= 0) next.scope = scope
        var mode = params.get('mode') || ''
        if (VALID_MODES.indexOf(mode) >= 0) next.mode = mode
        next.focus = params.get('focus') || ''
        next.concept = params.get('concept') || ''
        next.element = params.get('element') || ''
        next.field = params.get('field') || ''
        next.matrix = params.get('matrix') || ''
        next.from = params.get('from') || ''
        next.run = params.get('run') || ''
        next.step = params.get('step') || ''
        next.q = params.get('q') || ''
        next.sort = params.get('sort') || ''
        next.dir = params.get('dir') === 'desc' ? 'desc' : params.get('dir') ? 'asc' : ''
        next.g = params.get('g') || ''
      }
      if (next.sub === 'files' && !hasFiles) next.sub = 'browse'
      if (next.sub === 'matrices' && !hasMatrices) next.sub = 'browse'
      if (!prefix && !addressRoute && !next.q && ctx.filter && typeof ctx.filter.getQuery === 'function') {
        next.q = ctx.filter.getQuery() || ''
      }
      if (!prefix && !addressRoute && !next.sort && ctx.filter && typeof ctx.filter.getSort === 'function') {
        var s = ctx.filter.getSort()
        if (s && s.key) {
          next.sort = s.key
          next.dir = s.dir || 'asc'
        }
      }
      if (!prefix && !addressRoute && !next.g && ctx.filter && typeof ctx.filter.getHierarchy === 'function') {
        next.g = ctx.filter.getHierarchy() || ''
      }
      return next
    }

    function hashOf(next) {
      var entries = []
      if (next.sub && next.sub !== 'browse') entries.push(['sub', next.sub])
      if (next.scope && next.scope !== 'all') entries.push(['scope', next.scope])
      if (next.mode && next.mode !== 'cards') entries.push(['mode', next.mode])
      var address = next.sub === 'files' || next.sub === 'matrices' ? '' : canonicalNavigatorAddress(next)
      ;(address ? ['from', 'run', 'step', 'q', 'sort', 'g'] : ['focus', 'concept', 'element', 'field', 'matrix', 'from', 'run', 'step', 'q', 'sort', 'g']).forEach(
        function (k) {
          if (next[k]) entries.push([k, next[k]])
        },
      )
      if (next.sort && next.dir) entries.push(['dir', next.dir])
      var qs = formatQueryString(entries)
      if (address) return '#' + address + (qs ? '?' + qs : '')
      return '#navigator' + (qs ? '&' + qs : '')
    }

    function go(patch, optsGo) {
      var base = Object.assign({}, current)
      if (!patch || !Object.prototype.hasOwnProperty.call(patch, 'sub')) base.sub = 'browse'
      var next = Object.assign(
        {
          sub: base.sub,
          scope: base.scope,
          mode: base.mode,
          q: base.q,
          sort: base.sort,
          dir: base.dir,
          g: base.g,
          focus: base.focus,
          concept: base.concept,
          element: base.element,
          field: base.field,
          matrix: base.matrix,
          from: base.from,
          run: base.run,
          step: base.step,
        },
        patch || {},
      )
      if (optsGo && optsGo.resetNav) {
        next.focus = ''
        next.concept = ''
        next.element = ''
        next.field = ''
        next.matrix = ''
        next.from = ''
        next.run = ''
        next.step = ''
      }
      var nextHash = hashOf(next)
      current = next
      if (doc.location && doc.location.hash !== nextHash) {
        try {
          doc.location.hash = nextHash
        } catch {
          doc.location.hash = nextHash
        }
      }
      render()
    }

    function applyFilterScope(cfg) {
      if (ctx.filter && typeof ctx.filter.setScope === 'function') {
        ctx.filter.setScope(cfg)
      }
    }

    function setFilterQuery(nextQuery) {
      current = Object.assign({}, current, { q: String(nextQuery || ''), sub: 'browse' })
      if (ctx.filter && typeof ctx.filter.setQuery === 'function') {
        ctx.filter.setQuery(String(nextQuery || ''))
      }
      var sBox = doc.getElementById('nn-search')
      if (sBox) sBox.value = String(nextQuery || '')
      render()
    }

    function openElement(elRec) {
      if (!elRec) return
      go({
        sub: 'browse',
        focus: String(elRec.modelId || current.focus || fallbackModelId),
        concept: String(elRec.concept || current.concept || ''),
        element: String(elRec.id),
        field: '',
        matrix: '',
      })
    }

    function openDescriptorInExplorer(desc) {
      var addr = String((desc && desc.address) || '')
      if (!addr) return
      var parsedAddr = parseAddressHash('#' + addr, { models: models, elements: elements })
      var hit =
        (parsedAddr && parsedAddr.directElement) ||
        elements.find(function (e) {
          return (
            e &&
            (String(e.id) === addr ||
              (e.modelId && String(e.modelId) + '@' + String(e.slug || e.id) === addr))
          )
        })
      if (hit) {
        openElement(hit)
        return
      }
      if (parsedAddr && parsedAddr.parsed && parsedAddr.parsed.modelId) {
        go({
          sub: 'browse',
          focus: parsedAddr.parsed.modelId,
          concept: '',
          element: '',
          field: '',
          matrix: '',
        })
      }
    }

    function filteredList(list) {
      return current.q ? filterElements(list, current.q, { schema: schema }) : list
    }

    function inModelOf(m) {
      return elements.filter(function (e) {
        return String((e && e.modelId) || fallbackModelId) === String(m.id)
      })
    }

    function draftsList() {
      if (ctx.store && typeof ctx.store.drafts === 'function') return ctx.store.drafts()
      var st = doc.__nnConsoleState
      return st && st.store && typeof st.store.drafts === 'function' ? st.store.drafts() : []
    }

    function buildCardActions() {
      return {
        onKnowledge: function (val) {
          var bound = resolveKnowledgeModel(meta, val)
          if (bound) {
            go({ sub: 'browse', focus: String(bound.id), concept: '', element: '', field: '', matrix: '' })
          }
        },
        isKnowledgeBound: function (val) {
          return !!resolveKnowledgeModel(meta, val)
        },
        onTag: function (tag) {
          setFilterQuery(formatFacetToken('tags', tag))
        },
        onReference: function (target) {
          if (target && target.id) openElement(target)
        },
      }
    }

    function renderModeToolbar(parent, activeMode, onModeChange) {
      var bar = el('div', 'nn-explorer-mode-bar')
      var group = el('div', 'nn-viewmode')
      group.setAttribute('role', 'group')
      group.setAttribute('aria-label', 'Presentation mode')
      ;[
        ['sheets', 'Sheets'],
        ['cards', 'Cards'],
        ['badges', 'Badges'],
        ['table', 'Table'],
      ].forEach(function (pair) {
        var b = el('button', 'nn-viewmode-btn' + (activeMode === pair[0] ? ' active' : ''), pair[1])
        b.type = 'button'
        b.setAttribute('data-explorer-mode', pair[0])
        b.setAttribute('aria-pressed', activeMode === pair[0] ? 'true' : 'false')
        b.addEventListener('click', function () {
          if (pair[0] !== activeMode) onModeChange(pair[0])
        })
        group.appendChild(b)
      })
      bar.appendChild(group)
      parent.appendChild(bar)
    }

    /**
     * The concepts a unit list owns, for its unsent new-element drafts: the concept being
     * browsed plus those of its unfiltered members. The domain root lists every concept, so
     * it stays unscoped (null).
     */
    function listScopeConcepts(universe) {
      if (!current.focus && !current.concept) return null
      var names = current.concept ? [String(current.concept)] : []
      ;(Array.isArray(universe) ? universe : []).forEach(function (e) {
        var name = e && e.concept ? String(e.concept) : ''
        if (name && names.indexOf(name) === -1) names.push(name)
      })
      return names.length ? names : null
    }

    function renderUnitCollection(targetHost, list, rawUniverse, modelId, hierarchyCfg) {
      var drafts = draftsList()
      var scopeConcepts = listScopeConcepts(rawUniverse)
      var refIndex = (doc.__nnConsoleState && doc.__nnConsoleState.referenceIndex) || null
      var sortObj = { key: current.sort || '', dir: current.dir || 'asc' }
      var actions = buildCardActions()
      var onSort = function (key) {
        go({
          sort: key,
          dir: current.sort === key && current.dir !== 'desc' ? 'desc' : 'asc',
        })
      }
      var activeAxis =
        current.g &&
        hierarchyCfg &&
        Array.isArray(hierarchyCfg.axes) &&
        hierarchyCfg.axes.find(function (ax) {
          return ax && String(ax.id) === String(current.g)
        })
      if (activeAxis) {
        mountElementTable(doc, list, drafts, schema.concepts || [], sortObj, schema, onSort, modelId, {
          target: targetHost,
          models: models,
          hierarchy: hierarchyCfg,
          onPick: openElement,
          scopeConcepts: scopeConcepts,
        })
        return
      }
      if (current.mode === 'sheets') {
        mountElementCards(
          doc,
          list,
          drafts,
          refs,
          schema.concepts || [],
          schema,
          incoming,
          null,
          actions,
          modelId,
          refIndex,
          sortObj,
          {
            target: targetHost,
            universe: rawUniverse,
            query: current.q,
            scopeConcepts: scopeConcepts,
          },
        )
        return
      }
      if (current.mode === 'badges') {
        mountElementBadges(
          doc,
          list,
          drafts,
          schema.concepts || [],
          refs,
          modelId,
          sortObj,
          {
            target: targetHost,
            universe: rawUniverse,
            query: current.q,
            onPick: openElement,
            scopeConcepts: scopeConcepts,
          },
        )
        return
      }
      if (current.mode === 'table') {
        mountElementTable(doc, list, drafts, schema.concepts || [], sortObj, schema, onSort, modelId, {
          target: targetHost,
          models: models,
          hierarchy: hierarchyCfg,
          onPick: openElement,
          scopeConcepts: scopeConcepts,
        })
        return
      }
      mountElementMiniCards(
        doc,
        list,
        drafts,
        schema.concepts || [],
        refs,
        incoming,
        actions,
        modelId,
        sortObj,
        {
          target: targetHost,
          universe: rawUniverse,
          query: current.q,
          onPick: openElement,
          scopeConcepts: scopeConcepts,
        },
      )
    }

    function sheetSection(kind, label, core) {
      var section = el('section', 'nn-navigator-sheet nn-navigator-sheet--open')
      section.setAttribute('data-navigator-nature', natureOf(kind))
      if (core) section.setAttribute('data-navigator-core', 'true')
      var head = el('div', 'nn-navigator-sheet-body')
      var title = el('div', 'nn-navigator-sheet-heading')
      title.appendChild(levelBadge(kind, core))
      if (UI && typeof UI.Ku === 'function') {
        try {
          title.appendChild(
            UI.Ku(
              kind,
              {
                label: label,
                name: label,
                concept: kind === 'section' ? label : undefined,
                model: kind === 'domain' ? fallbackModelId : current.focus || '',
              },
              { doc: doc },
            ),
          )
        } catch {
          title.appendChild(el('strong', null, label))
        }
      } else {
        title.appendChild(el('strong', null, label))
      }
      head.appendChild(title)
      section.appendChild(head)
      return { section: section, body: head }
    }

    function crumbTo(patch, item) {
      item.href = hashOf(Object.assign({}, current, patch))
      item.onSelect = function () {
        go(patch)
      }
      return item
    }

    function renderTrail(chosen) {
      var items = [
        crumbTo(
          { focus: '', concept: '', element: '', field: '', matrix: '' },
          { kind: 'domain', level: 'Domain', label: meta.title || 'Domain' },
        ),
      ]
      var ancestors = []
      var parent = parentModel(chosen)
      while (parent && ancestors.indexOf(parent) < 0) {
        ancestors.unshift(parent)
        parent = parentModel(parent)
      }
      ancestors.forEach(function (anc) {
        items.push(
          crumbTo(
            { focus: String(anc.id), concept: '', element: '', field: '', matrix: '' },
            { kind: 'document', level: 'Model', label: anc.title || anc.id },
          ),
        )
      })
      items.push(
        crumbTo(
          { focus: String(chosen.id), concept: '', element: '', field: '', matrix: '' },
          { kind: 'document', level: 'Model', label: chosen.title || chosen.id },
        ),
      )
      if (current.concept) {
        items.push(
          crumbTo(
            { focus: String(chosen.id), concept: current.concept, element: '', field: '', matrix: '' },
            { kind: 'section', level: 'Concept', label: current.concept },
          ),
        )
      }
      if (current.field) items.push({ kind: 'field', level: 'Field', label: current.field })
      else if (current.matrix) items.push({ kind: 'matrix', level: 'Matrix', label: current.matrix })
      else if (current.element) {
        var shown = elements.find(function (e) {
          return String(e.id) === current.element
        })
        items.push({
          kind: 'element',
          level: 'Element',
          label: (shown && (shown.name || shown.slug)) || current.element.split('@').pop(),
          title: current.element,
        })
      }
      return UI.Breadcrumb({ items: items }, { doc: doc })
    }

    function renderOnboarding(bodyHost) {
      if (!onboardVisible || current.sub !== 'browse' || current.focus || current.q) return
      var box = el('section', 'nn-explorer-onboarding')
      box.setAttribute('data-explorer-onboarding', 'true')
      var contentModels = models.filter(function (m) {
        return !isStructuralModel(m) && !parentModel(m)
      })
      var structModels = models.filter(function (m) {
        return isStructuralModel(m) && !parentModel(m)
      })
      var firstContent = contentModels[0] || models[0]
      var draftsCount = draftsList().length
      var firstConcept =
        (schema.concepts && schema.concepts[0] && schema.concepts[0].name) ||
        (elements[0] && elements[0].concept) ||
        ''
      var left = el('div', 'nn-explorer-onboarding-main')
      left.appendChild(
        el(
          'strong',
          'nn-explorer-onboarding-title',
          'Explore ' + String(meta.title || 'this domain') + ' in one place',
        ),
      )
      left.appendChild(
        el(
          'p',
          'nn-explorer-onboarding-summary',
          String(contentModels.length) +
            ' models & collections · ' +
            String(structModels.length) +
            ' structure & records · ' +
            String(elements.length) +
            ' knowledge units' +
            (hasFiles ? ' · ' + String(filesPayload.inventory.length) + ' files' : '') +
            (hasMatrices ? ' · ' + String(matrices.length) + ' matrices' : ''),
        ),
      )
      var actions = el('div', 'nn-explorer-onboarding-actions')
      if (firstContent) {
        actions.appendChild(
          button('1. Open ' + (firstContent.title || firstContent.id), function () {
            go({ focus: String(firstContent.id), concept: '', element: '', field: '', matrix: '' })
          }),
        )
      }
      if (draftsCount > 0) {
        actions.appendChild(
          button('2. Review unsent drafts (' + draftsCount + ')', function () {
            setFilterQuery('is:draft')
          }),
        )
      } else if (firstConcept) {
        actions.appendChild(
          button('2. Filter concept:' + firstConcept, function () {
            setFilterQuery(formatFacetToken('concept', firstConcept))
          }),
        )
      }
      if (hasFiles) {
        actions.appendChild(
          button('3. Inspect files', function () {
            go({ sub: 'files' })
          }),
        )
      }
      left.appendChild(actions)
      box.appendChild(left)
      box.appendChild(
        button('Hide', function () {
          onboardVisible = false
          render()
        }, 'nn-explorer-onboarding-hide'),
      )
      bodyHost.appendChild(box)
    }

    function renderHelpPanel(bodyHost) {
      if (!helpOpen) return
      var panel = el('section', 'nn-explorer-help-panel')
      panel.setAttribute('data-explorer-help-panel', 'true')
      var head = el('div', 'nn-explorer-help-head')
      head.appendChild(el('strong', null, 'Search & filter shortcuts'))
      head.appendChild(
        button('Close', function () {
          helpOpen = false
          render()
        }),
      )
      panel.appendChild(head)
      var tips = el('div', 'nn-explorer-help-tips')
      var firstConcept =
        (schema.concepts && schema.concepts[0] && schema.concepts[0].name) ||
        (elements[0] && elements[0].concept) ||
        ''
      var firstField = ''
      for (var i = 0; i < elements.length; i++) {
        var fKeys = elements[i] && elements[i].fields ? Object.keys(elements[i].fields) : []
        if (fKeys.length) {
          firstField = fKeys[0]
          break
        }
      }
      var samples = [
        { q: 'is:draft', desc: 'unsent local edits' },
        { q: 'is:active', desc: 'open / active lifecycle' },
      ]
      if (firstConcept) samples.push({ q: formatFacetToken('concept', firstConcept), desc: 'filter by concept' })
      if (firstField) samples.push({ q: '!has:' + firstField, desc: 'missing ' + firstField })
      samples.forEach(function (s) {
        var b = el('button', 'btn btn-ghost btn-xs nn-explorer-help-chip')
        b.type = 'button'
        b.setAttribute('data-explorer-help-query', s.q)
        b.appendChild(el('code', null, s.q))
        b.appendChild(el('span', 'muted', ' · ' + s.desc))
        b.addEventListener('click', function () {
          helpOpen = false
          setFilterQuery(s.q)
        })
        tips.appendChild(b)
      })
      panel.appendChild(tips)
      bodyHost.appendChild(panel)
    }

    function renderBrowse(bodyHost) {
      if (current.from) {
        bodyHost.appendChild(
          button('← Back', function () {
            var back = String(current.from)
            doc.location.hash = back.charAt(0) === '#' ? back : '#' + back
          }),
        )
      }
      var chosen = models.find(function (m) {
        return String(m.id) === current.focus
      })

      // 1. Domain Root
      if (!chosen) {
        if (current.element) {
          applyFilterScope({ active: false })
          bodyHost.appendChild(el('p', null, 'Element not found in this model.'))
          return
        }
        // The bar's universe is what the chosen scope shows: Content leaves the structural
        // collections (and their blueprints) out of its counts and facets.
        var scopeAdmits = function (model) {
          if (current.scope === 'all') return true
          return current.scope === 'structure' ? isStructuralModel(model) : !isStructuralModel(model)
        }
        var scopedModels = models.filter(scopeAdmits)
        var scopedUniverse = elements.filter(function (e) {
          if (!e) return false
          return scopeAdmits(
            models.find(function (m) {
              return String(m.id) === String(e.modelId || fallbackModelId)
            }),
          )
        })
        var domainAxes = inferHierarchyAxes(scopedUniverse, scopedModels, schema)
        var domainHierarchy = domainAxes.length ? { axes: domainAxes, models: scopedModels } : null
        applyFilterScope({
          active: true,
          elements: scopedUniverse,
          models: scopedModels,
          sortable: true,
          hierarchy: domainHierarchy,
          scope: {
            onNavigate: {
              model: function (id) {
                go(id ? { focus: String(id) } : { focus: '' })
              },
              concept: function (c) {
                if (c) setFilterQuery(formatFacetToken('concept', c))
              },
            },
          },
        })

        renderHelpPanel(bodyHost)
        renderOnboarding(bodyHost)

        var rootTop = el('div', 'nn-explorer-root-bar')
        var scopeGroup = el('div', 'nn-viewmode nn-explorer-scope-group')
        scopeGroup.setAttribute('role', 'group')
        scopeGroup.setAttribute('aria-label', 'Model scope')
        ;[
          ['all', 'All'],
          ['content', 'Content'],
          ['structure', 'Structure'],
        ].forEach(function (pair) {
          var sb = el(
            'button',
            'nn-viewmode-btn' + (current.scope === pair[0] ? ' active' : ''),
            pair[1],
          )
          sb.type = 'button'
          sb.setAttribute('data-explorer-scope', pair[0])
          sb.setAttribute('aria-pressed', current.scope === pair[0] ? 'true' : 'false')
          sb.addEventListener('click', function () {
            go({ scope: pair[0] })
          })
          scopeGroup.appendChild(sb)
        })
        rootTop.appendChild(scopeGroup)
        bodyHost.appendChild(rootTop)

        var activeAxis =
          current.g &&
          domainAxes.find(function (ax) {
            return ax && String(ax.id) === String(current.g)
          })
        if (activeAxis) {
          var treeBox = el('div', 'overflow-x-auto')
          bodyHost.appendChild(treeBox)
          renderUnitCollection(treeBox, filteredList(elements), elements, fallbackModelId, domainHierarchy)
          return
        }

        // Transversal KU search results right at root when `q` is active!
        if (current.q) {
          var scopedRootElements = elements.filter(function (e) {
            if (!e) return false
            if (current.scope === 'all') return true
            var owner = models.find(function (m) {
              return String(m.id) === String(e.modelId || fallbackModelId)
            })
            var isStruct = isStructuralModel(owner)
            return current.scope === 'structure' ? isStruct : !isStruct
          })
          var matchedRoot = filteredList(scopedRootElements)
          var searchHead = el('div', 'nn-explorer-section-head')
          searchHead.appendChild(
            el(
              'h3',
              'nn-explorer-section-title',
              'Matching Knowledge Units (' + String(matchedRoot.length) + ')',
            ),
          )
          renderModeToolbar(searchHead, current.mode, function (m) {
            go({ mode: m })
          })
          bodyHost.appendChild(searchHead)
          var resultsHost = el('div', 'nn-explorer-units-host')
          bodyHost.appendChild(resultsHost)
          renderUnitCollection(resultsHost, matchedRoot, scopedRootElements, fallbackModelId, domainHierarchy)
          return
        }

        // Hierarchical model groups (Collections + Content + Structure & Records)
        var groupsWrap = el('div', 'nn-navigator-groups')
        bodyHost.appendChild(groupsWrap)
        var topModels = models.filter(function (m) {
          return !parentModel(m)
        })
        var collectionsBucket = []
        var contentBucket = []
        var structureBucket = []
        topModels.forEach(function (m) {
          if (isStructuralModel(m)) structureBucket.push(m)
          else if (m.storage && m.storage.kind === 'instance') collectionsBucket.push(m)
          else contentBucket.push(m)
        })

        function buildBranch(m) {
          var children = models.filter(function (cand) {
            return parentModel(cand) === m
          })
          var li = el('li', 'nn-navigator-tree-item')
          var detail =
            (m.storage && m.storage.concept ? m.storage.concept + ' · ' : '') +
            String(typeof m.elementCount === 'number' ? m.elementCount : inModelOf(m).length) +
            ' elements'
          var row = navRow(
            'document',
            m.title || m.id,
            detail,
            function () {
              go({ focus: String(m.id), concept: '', element: '', field: '', matrix: '' })
            },
            isStructuralModel(m),
          )
          row.setAttribute('data-explorer-model', String(m.id))
          row.setAttribute('data-navigator-model', String(m.id))
          li.appendChild(row)
          if (children.length) {
            var ul = el('ul', 'nn-navigator-tree')
            children.forEach(function (ch) {
              ul.appendChild(buildBranch(ch))
            })
            li.appendChild(ul)
          }
          return li
        }

        function appendGroup(id, title, members, optsGroup) {
          if (!members.length) return
          var section = el('section', 'nn-navigator-group')
          section.setAttribute('data-explorer-group', id)
          section.setAttribute('data-navigator-group', id)
          var head = el('div', 'nn-navigator-group-head')
          head.appendChild(el('strong', null, title))
          var failedCount = members.filter(function (m) {
            return m && m.lifecycle && String(m.lifecycle.value || '').toLowerCase() === 'failed'
          }).length
          if (failedCount) head.appendChild(el('span', 'nn-navigator-group-count', failedCount + ' failed'))
          var shown = members
          if (optsGroup && typeof optsGroup.hidden === 'function') {
            var hiddenRows = members.filter(optsGroup.hidden)
            shown = members.filter(function (m) {
              return !optsGroup.hidden(m)
            })
            if (hiddenRows.length) {
              var open = openGroups[id] === true
              var tog = button(
                open
                  ? 'Hide ' + hiddenRows.length + ' closed/ledger'
                  : 'Show ' + hiddenRows.length + ' closed/ledger',
                function () {
                  openGroups[id] = !openGroups[id]
                  render()
                },
                'nn-navigator-toggle',
              )
              tog.setAttribute('data-explorer-toggle', id)
              tog.setAttribute('data-navigator-toggle', id)
              tog.setAttribute('aria-expanded', open ? 'true' : 'false')
              head.appendChild(tog)
              if (open) shown = shown.concat(hiddenRows)
            }
          }
          head.appendChild(el('span', 'nn-navigator-group-count', String(shown.length)))
          section.appendChild(head)
          var ul = el('ul', 'nn-navigator-tree')
          shown.forEach(function (m) {
            ul.appendChild(buildBranch(m))
          })
          section.appendChild(ul)
          groupsWrap.appendChild(section)
        }

        if (current.scope !== 'structure') {
          appendGroup('collections', 'Collections', collectionsBucket)
          appendGroup('content', 'Content', contentBucket)
        }
        if (current.scope !== 'content') {
          appendGroup('records', 'Structure & Records', structureBucket, {
            hidden: isCollapsedRecord,
          })
        }
        if (!groupsWrap.children.length) {
          groupsWrap.appendChild(el('p', 'nn-navigator-empty', 'No models in this scope.'))
        }
        return
      }

      // Breadcrumb for all inner levels
      bodyHost.appendChild(renderTrail(chosen))
      renderHelpPanel(bodyHost)

      var rawInModel = inModelOf(chosen)
      var children = models.filter(function (m) {
        return parentModel(m) === chosen
      })

      // 2. Model Level
      if (!current.concept && !current.element && !current.field && !current.matrix) {
        var childIds = {}
        children.forEach(function (c) {
          childIds[String(c.id)] = true
        })
        var modelScopeEls = rawInModel.concat(
          elements.filter(function (e) {
            return e && childIds[String(e.modelId || '')] && rawInModel.indexOf(e) === -1
          }),
        )
        var modelAxes = inferHierarchyAxes(modelScopeEls, models, schema)
        var modelHierarchy = modelAxes.length ? { axes: modelAxes, models: models } : null
        applyFilterScope({
          active: true,
          elements: modelScopeEls,
          models: models,
          sortable: true,
          hierarchy: modelHierarchy,
          scope: {
            blueprint: String(chosen.blueprint || chosen.family || '').trim(),
            model: String(chosen.id),
            onNavigate: {
              model: function (id) {
                go(id ? { focus: String(id), concept: '', element: '', field: '', matrix: '' } : { focus: '' })
              },
              concept: function (c) {
                go({ focus: String(chosen.id), concept: c || '', element: '', field: '', matrix: '' })
              },
            },
          },
        })

        var mSheetObj = sheetSection('document', chosen.title || chosen.id, isStructuralModel(chosen))
        mSheetObj.section.setAttribute('data-explorer-model-sheet', String(chosen.id))
        var chosenBlueprint = String(chosen.blueprint || chosen.family || '').trim()
        var mHeading = mSheetObj.section.querySelector('.nn-navigator-sheet-heading')
        if (chosenBlueprint && mHeading) {
          var blueprintChip = el('span', 'nn-navigator-blueprint-chip', chosenBlueprint)
          blueprintChip.setAttribute('data-navigator-blueprint-chip', chosenBlueprint)
          mHeading.appendChild(blueprintChip)
        }
        var mBody = mSheetObj.body
        bodyHost.appendChild(mSheetObj.section)

        // A chosen hierarchy axis lays the model and the models it contains out as one tree.
        var activeModelAxis =
          current.g &&
          modelAxes.find(function (ax) {
            return ax && String(ax.id) === String(current.g)
          })
        if (activeModelAxis) {
          var modelTreeBox = el('div', 'overflow-x-auto')
          mBody.appendChild(modelTreeBox)
          renderUnitCollection(
            modelTreeBox,
            filteredList(modelScopeEls),
            modelScopeEls,
            String(chosen.id),
            modelHierarchy,
          )
          return
        }

        if (children.length) {
          mBody.appendChild(el('h3', 'font-semibold mt-4', 'Contained models'))
          children.forEach(function (child) {
            var crow = navRow(
              'document',
              child.title || child.id,
              (child.storage && child.storage.concept) || '',
              function () {
                go({ focus: String(child.id), concept: '', element: '', field: '', matrix: '' })
              },
              isStructuralModel(child),
            )
            crow.setAttribute('data-explorer-child', String(child.id))
            crow.setAttribute('data-navigator-child', String(child.id))
            mBody.appendChild(crow)
          })
        }

        // Concept components of this model
        var conceptCounts = {}
        filteredList(rawInModel).forEach(function (e) {
          if (e && e.concept) conceptCounts[e.concept] = (conceptCounts[e.concept] || 0) + 1
        })
        var conceptNames = []
        ;(chosen.declaredConcepts || chosen.conceptNames || []).forEach(function (c) {
          if (c && conceptNames.indexOf(c) < 0) conceptNames.push(c)
        })
        Object.keys(conceptCounts).forEach(function (c) {
          if (conceptNames.indexOf(c) < 0) conceptNames.push(c)
        })
        if (current.q) conceptNames = conceptNames.filter(function (c) { return conceptCounts[c] > 0 })
        if (conceptNames.length) {
          mBody.appendChild(el('h3', 'font-semibold mt-4', 'Concepts'))
          var cWrap = el('div', 'nn-explorer-component-pills')
          conceptNames.forEach(function (cName) {
            var cBtn = button(
              cName + ' (' + String(conceptCounts[cName] || 0) + ')',
              function () {
                go({ focus: String(chosen.id), concept: cName, element: '', field: '', matrix: '' })
              },
              'nn-explorer-component-pill',
            )
            cBtn.setAttribute('data-explorer-concept', cName)
            cWrap.appendChild(cBtn)
          })
          mBody.appendChild(cWrap)
        }

        // Matrix components of this model
        var modelMatrices = matrices.filter(function (mx) {
          return mx && (!mx.modelId || String(mx.modelId) === String(chosen.id))
        })
        if (modelMatrices.length) {
          mBody.appendChild(el('h3', 'font-semibold mt-4', 'Matrices'))
          modelMatrices.forEach(function (mx) {
            var slug = String(mx.slug || mx.name || 'matrix')
            var mxRow = navRow(
              'matrix',
              mx.name || slug,
              (mx.source || '') + (mx.target ? ' × ' + mx.target : ''),
              function () {
                go({
                  focus: String(chosen.id),
                  concept: mx.source || mx.target || '',
                  matrix: slug,
                  element: '',
                  field: '',
                })
              },
            )
            mxRow.setAttribute('data-explorer-matrix', slug)
            mBody.appendChild(mxRow)
          })
        }

        var keptInModel = filteredList(rawInModel)
        var elHead = el('div', 'nn-explorer-section-head mt-4')
        elHead.appendChild(
          el('h3', 'font-semibold', 'Elements (' + String(keptInModel.length) + ')'),
        )
        renderModeToolbar(elHead, current.mode, function (mode) {
          go({ mode: mode })
        })
        mBody.appendChild(elHead)
        var elHost = el('div', 'nn-explorer-units-host')
        mBody.appendChild(elHost)
        if (keptInModel.length || current.q) {
          renderUnitCollection(elHost, keptInModel, rawInModel, String(chosen.id), modelHierarchy)
        }
        return
      }

      var concept = current.concept
      var conceptDef = (schema.concepts || []).find(function (c) {
        return c && c.name === concept
      })
      var fieldDefs = conceptDef && Array.isArray(conceptDef.fields) ? conceptDef.fields : []

      // 3. Field Level
      if (current.field) {
        applyFilterScope({ active: false })
        var fDef = fieldDefs.find(function (f) {
          return f && f.name === current.field
        })
        var fObj = sheetSection('field', current.field)
        fObj.body.appendChild(
          el(
            'p',
            'text-sm mt-2',
            fDef
              ? (fDef.type || 'text') + (fDef.description ? ' · ' + fDef.description : '')
              : 'Field definition not available.',
          ),
        )
        bodyHost.appendChild(fObj.section)
        return
      }

      // 4. Matrix Level
      if (current.matrix) {
        applyFilterScope({ active: false })
        var mxMatch = matrices.filter(function (mx) {
          return (
            mx &&
            (!mx.modelId || String(mx.modelId) === String(chosen.id)) &&
            String(mx.slug || mx.name || '') === String(current.matrix)
          )
        })
        var mxObj = sheetSection('matrix', current.matrix)
        var mxRenderHost = el('div', 'nn-explorer-matrix-host mt-2')
        mxObj.body.appendChild(mxRenderHost)
        bodyHost.appendChild(mxObj.section)
        if (mxMatch.length) {
          renderMatrices(doc, mxMatch, schema.concepts || [], String(chosen.id), {
            target: mxRenderHost,
          })
        } else {
          mxRenderHost.appendChild(el('p', null, 'Matrix not found in this model.'))
        }
        return
      }

      // 5. Concept Level
      if (!current.element) {
        var conceptMembers = rawInModel.filter(function (e) {
          return e.concept === concept
        })
        if (conceptDef && conceptDef.storage && conceptDef.storage.mode === 'distributed') {
          var fam = chosen.family || chosen.blueprint
          conceptMembers = elements.filter(function (e) {
            var owner = models.find(function (m) {
              return String(m.id) === String(e.modelId)
            })
            return e.concept === concept && owner && (!fam || (owner.family || owner.blueprint) === fam)
          })
        }
        var cAxes = inferHierarchyAxes(conceptMembers, models, schema)
        var cHierarchy = cAxes.length ? { axes: cAxes, models: models } : null
        applyFilterScope({
          active: true,
          elements: conceptMembers,
          models: models,
          sortable: true,
          hierarchy: cHierarchy,
          scope: {
            blueprint: String(chosen.blueprint || chosen.family || '').trim(),
            model: String(chosen.id),
            concept: concept,
            onNavigate: {
              model: function (id) {
                go(id ? { focus: String(id), concept: '', element: '', field: '', matrix: '' } : { focus: '' })
              },
              concept: function (c) {
                go({ focus: String(chosen.id), concept: c || '', element: '', field: '', matrix: '' })
              },
            },
          },
        })

        var cObj = sheetSection('section', concept)
        bodyHost.appendChild(cObj.section)
        var cBody = cObj.body

        if (fieldDefs.length) {
          cBody.appendChild(el('h3', 'font-semibold mt-4', 'Fields'))
          var fWrap = el('div', 'nn-explorer-component-pills')
          fieldDefs.forEach(function (fd) {
            var fb = button(fd.name + (fd.type ? ' (' + fd.type + ')' : ''), function () {
              go({ focus: String(chosen.id), concept: concept, field: fd.name, element: '', matrix: '' })
            })
            fb.setAttribute('data-explorer-field', fd.name)
            fWrap.appendChild(fb)
          })
          cBody.appendChild(fWrap)
        }

        var cMatrices = matrices.filter(function (mx) {
          if (!mx || (mx.modelId && String(mx.modelId) !== String(chosen.id))) return false
          var s = String(mx.source || mx.from || '').toLowerCase()
          var t = String(mx.target || mx.to || '').toLowerCase()
          return s === String(concept).toLowerCase() || t === String(concept).toLowerCase()
        })
        if (cMatrices.length) {
          cBody.appendChild(el('h3', 'font-semibold mt-4', 'Matrices'))
          cMatrices.forEach(function (mx) {
            var slug = String(mx.slug || mx.name || 'matrix')
            var mr = navRow(
              'matrix',
              mx.name || slug,
              (mx.source || '') + (mx.target ? ' × ' + mx.target : ''),
              function () {
                go({ focus: String(chosen.id), concept: concept, matrix: slug, element: '', field: '' })
              },
            )
            cBody.appendChild(mr)
          })
        }

        var keptMembers = filteredList(conceptMembers)
        var cHead = el('div', 'nn-explorer-section-head mt-4')
        cHead.appendChild(el('h3', 'font-semibold', 'Elements (' + String(keptMembers.length) + ')'))
        renderModeToolbar(cHead, current.mode, function (mode) {
          go({ mode: mode })
        })
        cBody.appendChild(cHead)
        var cHost = el('div', 'nn-explorer-units-host')
        cBody.appendChild(cHost)
        renderUnitCollection(cHost, keptMembers, conceptMembers, String(chosen.id), cHierarchy)
        return
      }

      // 6. Element (Knowledge Unit) Level
      applyFilterScope({ active: false })
      var item = elements.find(function (e) {
        return String(e.id) === current.element
      })
      if (!item) {
        bodyHost.appendChild(el('p', null, 'Element not found in this model.'))
        return
      }
      var fields = Object.keys(item.fields || {}).map(function (key) {
        return { name: key, value: item.fields[key], type: fieldTypeOf(schema, item.concept, key) }
      })
      var itemConceptDef = (schema.concepts || []).find(function (c) {
        return c.name === item.concept
      })
      ;(itemConceptDef && Array.isArray(itemConceptDef.fields) ? itemConceptDef.fields : []).forEach(
        function (def) {
          if (!def || !def.name || def.name === 'sources' || def.name === 'source') return
          if (Object.prototype.hasOwnProperty.call(item.fields || {}, def.name)) return
          fields.push({ name: def.name, value: '', type: def.type || def.widget || '' })
        },
      )
      var sheetOpts = current.step
        ? {
            payload: {
              viewData: {
                'procedure-run': { focusStep: current.step },
                'procedure-card': { focusStep: current.step },
              },
            },
          }
        : undefined
      var cardActions = buildCardActions()
      var card = UI.ElementCard(
        {
          id: item.id,
          name: item.name,
          conceptId: item.concept,
          description: item.description,
          fields: fields,
          relations: item.relations || [],
          incomingRelations: incoming[item.id] || [],
          citations: item.citations,
          tags: getElementEffectiveTags(item),
          path: canonicalElementAddress(item, chosen.id) || null,
        },
        {
          doc: doc,
          domId: 'el-' + String(item.id || ''),
          modelId: chosen.id,
          byId: refs,
          collapsible: false,
          sheet: elementSheetMount(doc, item, incoming, sheetOpts),
          // The affordances the card has everywhere else: tag filter, knowledge links,
          // references, avatars and the citation reader.
          onTag: cardActions.onTag,
          onKnowledge: cardActions.onKnowledge,
          isKnowledgeBound: cardActions.isKnowledgeBound,
          referenceIndex: (doc.__nnConsoleState && doc.__nnConsoleState.referenceIndex) || null,
          onReference: cardActions.onReference,
          onRef: function (refId) {
            var target = refs && isObject(refs[String(refId)]) ? refs[String(refId)] : null
            if (target) renderRefDialog(doc, target)
          },
          userOf: userNamed,
          renderAvatar: renderAvatar,
          onCite: function (citeData) {
            var fName = citeData && citeData.field
            var elCitations =
              item.citations && typeof item.citations === 'object' ? item.citations : {}
            var list = fName && Array.isArray(elCitations[fName]) ? elCitations[fName] : []
            if (citeData && citeData.entry) list = [citeData.entry]
            renderCitationDialog(doc, fName || item.name || item.id, list, item.name)
          },
        },
      )
      wireCardMedia(doc, card, item, conceptMetaOf(schema.concepts || [], item.concept).hexColor)
      var cardHead = card.querySelector('.nn-card-head')
      if (cardHead) cardHead.insertBefore(levelBadge('element', isStructuralModel(chosen)), cardHead.firstChild)
      bodyHost.appendChild(card)

      if (item.concept === 'Artifact' && current.run) {
        var recorded = runRecordedForArtifact({ model: model }, item, current.run)
        var valueBlock = recorded ? artifactRunValueNode(doc, recorded) : null
        if (valueBlock) {
          var sheetHost = card.querySelector('.nn-element-sheet, .nn-ku-sheet, .nn-card-body') || card
          sheetHost.appendChild(valueBlock)
        }
      }

      var storage = chosen.storage || {}
      if (
        storage.kind === 'instance' &&
        storage.concept === item.concept &&
        String(storage.slug) === String(item.slug || String(item.id).split('@').pop())
      ) {
        var parentM = parentModel(chosen)
        if (children.length || parentM) {
          var containment = el('section', 'nn-navigator-relations')
          containment.appendChild(el('h3', 'nn-navigator-relations-title', 'Containment'))
          if (parentM) {
            containment.appendChild(
              navRow('document', parentM.title || parentM.id, 'Contained by', function () {
                go({ focus: String(parentM.id), concept: '', element: '', field: '', matrix: '' })
              }),
            )
          }
          children.forEach(function (ch) {
            var containedRow = navRow('document', ch.title || ch.id, 'Contains', function () {
                go({ focus: String(ch.id), concept: '', element: '', field: '', matrix: '' })
              })
            containedRow.setAttribute('data-navigator-contained', String(ch.id))
            containment.appendChild(containedRow)
          })
          bodyHost.appendChild(containment)
        }
      }

      // 1-hop Relations
      var outgoing = []
      var seenRel = {}
      var atChar = String.fromCharCode(64)
      ;(item.relations || []).forEach(function (edge) {
        if (!edge || !edge.target) return
        var tgt = String(edge.target)
        var fullTgt = tgt.indexOf(atChar) >= 0 ? tgt : String(chosen.id) + atChar + tgt
        var key = String(edge.field || '') + '\0' + fullTgt
        if (seenRel[key]) return
        seenRel[key] = true
        outgoing.push({ field: edge.field || '', target: fullTgt })
      })
      Object.keys(item.fields || {}).forEach(function (key) {
        var vals = Array.isArray(item.fields[key]) ? item.fields[key] : [item.fields[key]]
        vals.forEach(function (v) {
          if (typeof v !== 'string') return
          var tr = v.trim()
          if (tr.charAt(0) !== '@') return
          var ref = tr.slice(1)
          var fullRef = ref.indexOf(atChar) >= 0 ? ref : String(chosen.id) + atChar + ref
          var k2 = key + '\0' + fullRef
          if (!seenRel[k2]) {
            seenRel[k2] = true
            outgoing.push({ field: key, target: fullRef })
          }
        })
      })
      var incEdges = (incoming[item.id] || []).map(function (e) {
        return { direction: 'in', field: e.field || 'link', address: e.target }
      })
      var relItems = outgoing
        .map(function (e) {
          return { direction: 'out', field: e.field || 'link', address: e.target }
        })
        .concat(incEdges)
      if (relItems.length) {
        var relBlock = el('section', 'nn-navigator-relations')
        relBlock.setAttribute('data-navigator-graph', 'true')
        relBlock.appendChild(el('h3', 'nn-navigator-relations-title', 'Relations'))
        var rList = el('ul', 'nn-navigator-relations-list')
        relItems.forEach(function (rel) {
          var li = el('li', 'nn-navigator-relations-item')
          li.setAttribute('data-navigator-direction', rel.direction)
          li.appendChild(
            el('span', 'nn-navigator-relations-dir', rel.direction === 'out' ? 'Points to' : 'Pointed to by'),
          )
          li.appendChild(el('span', 'nn-navigator-relations-field', rel.field))
          var tgtEl = elements.find(function (e) {
            var address = String(rel.address || '')
            return String(e.id) === address ||
              (e.modelId && String(e.modelId) + '@' + String(e.slug || e.id) === address)
          })
          if (tgtEl) {
            var rb = button(tgtEl.name || tgtEl.id, function () {
              go({
                focus: String(tgtEl.modelId || fallbackModelId),
                concept: tgtEl.concept,
                element: String(tgtEl.id),
                from: hashOf(current),
              })
            })
            rb.classList.add('nn-navigator-relations-target')
            li.appendChild(rb)
          } else {
            li.appendChild(el('span', 'nn-navigator-relations-target', rel.address || '(unresolved)'))
          }
          rList.appendChild(li)
        })
        relBlock.appendChild(rList)
        bodyHost.appendChild(relBlock)
      }
    }

    function render() {
      isRendering = true
      try {
        host.innerHTML = ''
        var subBar = el('div', 'nn-explorer-subbar')
        var subNav = el('nav', 'nn-explorer-subtabs tabs tabs-bordered gap-1')
        subNav.setAttribute('aria-label', 'Navigator views')
        var subNavList = el('div', 'nn-explorer-subtabs-list')
        ;[
          { id: 'browse', label: 'Browse', show: true },
          {
            id: 'files',
            label:
              'Files' +
              (filesPayload && Array.isArray(filesPayload.inventory)
                ? ' (' + String(filesPayload.inventory.length) + ')'
                : ''),
            show: hasFiles,
          },
          {
            id: 'matrices',
            label: 'Matrices (' + String(matrices.length) + ')',
            show: hasMatrices,
          },
        ].forEach(function (tabDef) {
          if (!tabDef.show) return
          var on = current.sub === tabDef.id
          var btn = el(
            'button',
            'nn-view-tab nn-view-subtab nn-explorer-subtab' + (on ? ' active' : ''),
            tabDef.label,
          )
          btn.type = 'button'
          btn.setAttribute('data-explorer-subtab', tabDef.id)
          btn.setAttribute('aria-current', on ? 'page' : 'false')
          btn.addEventListener('click', function () {
            go({ sub: tabDef.id })
          })
          subNavList.appendChild(btn)
        })
        subNav.appendChild(subNavList)
        subBar.appendChild(subNav)

        var subControls = el('div', 'nn-explorer-subcontrols')
        var helpBtn = button('Search tips ?', function () {
          helpOpen = !helpOpen
          if (current.sub !== 'browse') go({ sub: 'browse' })
          else render()
        }, 'nn-explorer-help-btn' + (helpOpen ? ' active' : ''))
        helpBtn.setAttribute('data-explorer-help-btn', 'true')
        subControls.appendChild(helpBtn)

        var guideBtn = button(onboardVisible ? 'Hide guide' : 'Show guide', function () {
          onboardVisible = !onboardVisible
          render()
        }, 'nn-explorer-guide-btn')
        guideBtn.setAttribute('data-explorer-onboarding-toggle', 'true')
        subControls.appendChild(guideBtn)
        subBar.appendChild(subControls)
        host.appendChild(subBar)

        var bodyHost = el('div', 'nn-explorer-body')
        host.appendChild(bodyHost)

        if (current.sub === 'files' && hasFiles) {
          applyFilterScope({ active: false })
          var filesHost = el('section', 'nn-explorer-files-host')
          filesHost.innerHTML =
            '<div class="nn-files-toolbar">' +
            '<div class="nn-files-view-toggle">' +
            '<button type="button" class="nn-btn nn-btn-sm active" data-mode="explorer">Browse files</button>' +
            '<button type="button" class="nn-btn nn-btn-sm" data-mode="pipeline">Processing stages</button>' +
            '</div>' +
            '<div class="nn-files-toolbar-actions"><span class="nn-files-stat-pill"></span></div>' +
            '</div>' +
            '<div class="nn-files-view-container view-mode-explorer">' +
            '<div class="nn-files-split">' +
            '<aside class="nn-files-sidebar" aria-label="Workspace Files Categories"></aside>' +
            '<div class="nn-files-detail" aria-label="File Details and Dashboard"></div>' +
            '</div>' +
            '<div class="nn-files-pipeline" aria-label="5-stage processing" style="display: none;"></div>' +
            '</div>'
          bodyHost.appendChild(filesHost)
          renderFilesTab(doc, filesPayload, {
            host: filesHost,
            elements: elements,
            changes: Array.isArray(model.changes) ? model.changes : [],
            onReveal: openDescriptorInExplorer,
            onPath: function (path) {
              if (!doc.location || (parseViewHash(doc.location.hash).path || '') === path) return
              doc.location.hash = buildViewHash('navigator', current.q || '', '#navigator&sub=files', { path: path })
            },
          })
          return
        }

        if (current.sub === 'matrices' && hasMatrices) {
          applyFilterScope({ active: false })
          var mxHost = el('div', 'nn-explorer-matrices-host')
          bodyHost.appendChild(mxHost)
          renderMatrices(doc, matrices, schema.concepts || [], fallbackModelId, { target: mxHost })
          return
        }

        renderBrowse(bodyHost)
      } finally {
        isRendering = false
        // Review mode decorates cards (change state, proposal anchors) on this signal; the
        // shell only emits it for #nn-content, so the view announces its own panel.
        var RenderedEvent =
          (doc.defaultView && doc.defaultView.CustomEvent) ||
          (typeof CustomEvent !== 'undefined' ? CustomEvent : null)
        if (RenderedEvent) doc.dispatchEvent(new RenderedEvent('nn:rendered', { detail: { root: host } }))
      }
    }

    if (ctx.filter && typeof ctx.filter.configure === 'function') {
      ctx.filter.configure({
        active: true,
        elements: elements,
        models: models,
        sortable: true,
        onChange: function (_filtered, q, metaInfo) {
          var nextQ = String(q || '')
          var nextSort = (metaInfo && metaInfo.sort && metaInfo.sort.key) || ''
          var nextDir = (metaInfo && metaInfo.sort && metaInfo.sort.dir) || ''
          var nextG = String((metaInfo && metaInfo.hierarchy) || '')
          if (
            nextQ === String(current.q || '') &&
            nextSort === String(current.sort || '') &&
            nextDir === String(current.dir || '') &&
            nextG === String(current.g || '')
          ) {
            return
          }
          current = Object.assign({}, current, {
            sub: nextQ !== String(current.q || '') ? 'browse' : current.sub,
            q: nextQ,
            sort: nextSort,
            dir: nextDir,
            g: nextG,
          })
          if (!isRendering) render()
        },
      })
    }

    function onHash() {
      var hashStr = String((doc.location && doc.location.hash) || '')
      var tab = parseViewHash(hashStr).tab
      if (['navigator', 'unified-explorer', 'explorer', 'structure', 'files', 'matrices'].indexOf(tab) >= 0 ||
          parseAddressHash(hashStr, { models: models, elements: elements })) {
        current = parseState()
        render()
      }
    }
    if (doc.defaultView) doc.defaultView.addEventListener('nn:hashchange', onHash)
    current = parseState()
    render()
    return {
      onShow: function () {
        current = parseState()
        render()
      },
      destroy: function () {
        if (doc.defaultView) doc.defaultView.removeEventListener('nn:hashchange', onHash)
      },
    }
  }

  function localAlertRows(meta) {
    var preflight = meta && meta.preflight
    var items = preflight && Array.isArray(preflight.items) ? preflight.items : []
    var occurrences = Object.create(null)
    return items.map(function (item) {
      var status = String((item && item.status) || 'unknown')
      var name = String((item && item.name) || '')
      var detail = String((item && item.detail) || '')
      var base = JSON.stringify([status, name])
      var occurrence = occurrences[base] || 0
      occurrences[base] = occurrence + 1
      return {
        status: status,
        name: name,
        detail: detail,
        id: JSON.stringify([status, name, occurrence]),
        fingerprint: JSON.stringify([status, name, detail]),
      }
    })
  }

  function queueLocalDiagnosticAck(doc, meta, row) {
    var st = (doc && doc.__nnConsoleState) || activeState
    if (!st || !st.store || typeof st.store.addDraft !== 'function') return
    var target = String((meta && (meta.modelId || meta.model || meta.domainId)) || '')
    if (!target) return
    st.store.addDraft({
      kind: 'domain_alert_ack',
      target: target,
      fingerprint: row.fingerprint,
      notes: 'Domain diagnostic acknowledgement: ' + encodeURIComponent(row.fingerprint),
    })
  }

  function queuedLocalDiagnosticAck(doc, row) {
    var st = (doc && doc.__nnConsoleState) || activeState
    var drafts = st && st.store && typeof st.store.drafts === 'function' ? st.store.drafts() : []
    return drafts.some(function (draft) {
      return draft && draft.kind === 'domain_alert_ack' && draft.fingerprint === row.fingerprint
    })
  }

  function refreshAlertDrafts(doc, render) {
    var st = (doc && doc.__nnConsoleState) || activeState
    if (st && typeof st.onDraftsChanged === 'function') st.onDraftsChanged()
    var ctrl = st && st.controller
    if (ctrl && typeof ctrl.refresh === 'function') ctrl.refresh()
    if (typeof render === 'function') render()
  }

  function readAlertAcks(payload, rows) {
    var changesets = payload && Array.isArray(payload.changes) ? payload.changes : []
    var saved = Object.create(null)
    changesets.forEach(function (changeset) {
      var changes = changeset && Array.isArray(changeset.changes) ? changeset.changes : []
      changes.forEach(function (change) {
        if (
          !change ||
          change.op !== 'comment' ||
          String(change.status || (changeset && changeset.status) || '') !== 'applied'
        ) return
        var notes = String(change.notes || '')
        var match = notes.match(/^Domain diagnostic acknowledgement: (.+)$/)
        if (match) {
          try {
            saved[decodeURIComponent(match[1])] = {
              changeId: change.id,
              acknowledgedAt: change.applied_at || (changeset && changeset.applied_at) || '',
            }
          } catch {
            // Ignore malformed historical comments.
          }
        }
      })
    })
    var current = Object.create(null)
    rows.forEach(function (row) {
      var ack = saved[row.fingerprint]
      if (ack) current[row.id] = ack
    })
    return current
  }

  function domainAlertActiveCount(meta, payload) {
    var rows = localAlertRows(meta)
    var acks = readAlertAcks(payload, rows)
    var localCount = rows.filter(function (row) {
      return !acks[row.id]
    }).length
    var lineageModels =
      meta && meta.lineageSummary && Array.isArray(meta.lineageSummary.models)
        ? meta.lineageSummary.models
        : []
    return lineageModels.reduce(function (sum, item) {
      return sum + (Number(item && item.total) || 0)
    }, localCount)
  }

  function updateAlertBadge(doc, meta, payload) {
    var button = doc.querySelector('#nn-domain-subtabs .nn-view-tab[data-tab="alerts"]')
    if (!button) return
    var existing = button.querySelector('.nn-alert-badge')
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing)
    var count = domainAlertActiveCount(meta, payload)
    if (count > 0) {
      button.appendChild(el('span', 'nn-alert-badge badge badge-sm badge-neutral', String(count)))
    }
  }

  function mountAlerts(ctx) {
    var doc = ctx.doc
    var meta = (ctx.payload && ctx.payload.meta) || {}
    var host = ctx.container
    var localRows = localAlertRows(meta)
    var lineageModels =
      meta.lineageSummary && Array.isArray(meta.lineageSummary.models)
        ? meta.lineageSummary.models.filter(function (item) {
            return item && (item.total > 0 || item.acknowledged > 0)
          })
        : []
    var payloadModel = ctx.payload && ctx.payload.model
    var changes = payloadModel && Array.isArray(payloadModel.changes) ? payloadModel.changes : []
    var acks = readAlertAcks(payloadModel, localRows)

    function render() {
      host.innerHTML = ''
      var activeLocal = localRows.filter(function (row) {
        return !acks[row.id]
      })
      var seenLocal = localRows.filter(function (row) {
        return !!acks[row.id]
      })
      var activeLineage = lineageModels.filter(function (item) {
        return Number(item.total) > 0
      })
      var activeLineageCount = activeLineage.reduce(function (sum, item) {
        return sum + (Number(item.total) || 0)
      }, 0)
      var acceptedLineageCount = lineageModels.reduce(function (sum, item) {
        return sum + (Number(item.acknowledged) || 0)
      }, 0)
      var totalActive = activeLocal.length + activeLineageCount
      var totalSeen = seenLocal.length + acceptedLineageCount
      var root = el('div', 'nn-domain-alerts')
      root.appendChild(el('h2', 'nn-summary-title', 'Alerts'))
      root.appendChild(
        el(
          'p',
          'nn-alerts-summary',
          totalActive + ' active diagnostics · ' + totalSeen + ' acknowledged or accepted',
        ),
      )

      var sourceNote = el(
        'p',
        'nn-alerts-note',
        'Local diagnostics reflect the last console export. Acknowledge records a comment change in this domaiNN; a changed diagnostic fingerprint becomes active again.',
      )
      root.appendChild(sourceNote)

      var localSection = el('section', 'nn-alerts-section')
      localSection.appendChild(el('h3', 'nn-summary-section', 'Local diagnostics'))
      if (activeLocal.length) {
        var acknowledgeAll = el(
          'button',
          'nn-btn btn btn-sm btn-ghost',
          'Queue acknowledgements in changeset',
        )
        acknowledgeAll.setAttribute('type', 'button')
        acknowledgeAll.addEventListener('click', function () {
          activeLocal.forEach(function (row) {
            queueLocalDiagnosticAck(doc, meta, row)
          })
          refreshAlertDrafts(doc, render)
          render()
        })
        localSection.appendChild(acknowledgeAll)
        var activeList = el('ul', 'nn-alerts-list')
        activeLocal.forEach(function (row) {
          var li = el('li', 'nn-alert-item')
          var text = [row.status, row.name, row.detail].filter(Boolean).join(' — ')
          li.appendChild(el('span', 'nn-alert-item-text', text))
          var alreadyQueued = queuedLocalDiagnosticAck(doc, row)
          var button = el(
            'button',
            'nn-btn btn btn-xs btn-ghost',
            alreadyQueued ? 'Acknowledgement queued' : 'Queue acknowledgement',
          )
          button.setAttribute('type', 'button')
          button.disabled = alreadyQueued
          button.addEventListener('click', function () {
            queueLocalDiagnosticAck(doc, meta, row)
            refreshAlertDrafts(doc, render)
            render()
          })
          li.appendChild(button)
          activeList.appendChild(li)
        })
        localSection.appendChild(activeList)
      } else {
        localSection.appendChild(el('p', 'nn-alerts-empty', 'No unacknowledged local diagnostics.'))
      }
      if (seenLocal.length) {
        var seenDetails = el('details', 'nn-alerts-acknowledged')
        seenDetails.appendChild(
          el('summary', '', 'Acknowledged local diagnostics (' + seenLocal.length + ')'),
        )
        var seenList = el('ul', 'nn-alerts-list')
        seenLocal.forEach(function (row) {
          var li = el('li', 'nn-alert-item nn-alert-item-acknowledged')
          li.appendChild(
            el(
              'span',
              'nn-alert-item-text',
              [row.status, row.name, row.detail].filter(Boolean).join(' — '),
            ),
          )
          var seenAt = acks[row.id] && acks[row.id].acknowledgedAt
          var seenLabel = 'Acknowledged in changeset ' + String((acks[row.id] && acks[row.id].changeId) || '')
          if (seenAt) {
            var seenDate = new Date(seenAt)
            if (!isNaN(seenDate.getTime())) seenLabel += ' · ' + seenDate.toLocaleString()
          }
          li.appendChild(el('span', 'nn-alert-seen', seenLabel))
          seenList.appendChild(li)
        })
        seenDetails.appendChild(seenList)
        localSection.appendChild(seenDetails)
      }
      root.appendChild(localSection)

      var lineageSection = el('section', 'nn-alerts-section')
      lineageSection.appendChild(el('h3', 'nn-summary-section', 'Lineage warnings'))
      if (!lineageModels.length) {
        lineageSection.appendChild(el('p', 'nn-alerts-empty', 'No lineage warnings in this export.'))
      } else {
        var lineageList = el('ul', 'nn-alerts-list')
        lineageModels.forEach(function (item) {
          var li = el('li', 'nn-alert-item')
          var codes = Object.keys(item.codes || {})
            .sort()
            .map(function (code) {
              return code + ': ' + String(item.codes[code])
            })
          var label =
            (item.title && item.title !== item.id ? item.title + ' (' + item.id + ')' : item.id) +
            (item.archived ? ' [archived]' : '') +
            ' — ' +
            (codes.join(' · ') || 'no active warning codes') +
            (Number(item.acknowledged) > 0 ? ' · ' + item.acknowledged + ' accepted' : '')
          li.appendChild(el('span', 'nn-alert-item-text', label))
          if (Number(item.total) > 0) {
            var queued = queuedAcceptDraftFor(doc, item.id)
            var acceptBtn = el(
              'button',
              'nn-btn btn btn-xs btn-ghost',
              queued ? 'Acceptance queued' : 'Accept warnings',
            )
            acceptBtn.setAttribute('type', 'button')
            acceptBtn.setAttribute('data-nn-action', 'accept-warnings')
            acceptBtn.addEventListener('click', function () {
              openAcceptWarningsModal(doc, meta, item)
            })
            li.appendChild(acceptBtn)
          } else {
            li.appendChild(el('span', 'nn-alert-seen', 'Accepted'))
          }
          lineageList.appendChild(li)
        })
        lineageSection.appendChild(lineageList)
      }
      root.appendChild(lineageSection)
      host.appendChild(root)
      updateAlertBadge(doc, meta, payloadModel)
    }

    render()
    return { onShow: render }
  }

  function builtinViews(doc, config, model, meta, shell, schema) {
    var views = []
    // Files sits after the knowledge/changes band and only exists when the
    // payload carries a precomputed inventory.
    var filesPayload = model && model.files
    var hasFiles =
      !!filesPayload &&
      ((Array.isArray(filesPayload.inventory) && filesPayload.inventory.length > 0) ||
        (Array.isArray(filesPayload.origins) && filesPayload.origins.length > 0))
    var scoped = consoleScopeOf(meta)
    // A standalone --view artifact mounts that view alone.
    if (scoped) {
      if (scoped === 'files' && hasFiles) {
        views.push({
          id: 'files',
          title: 'Files',
          icon: 'folder',
          order: 25,
          tone: 'core',
          panelId: 'nn-tab-files',
        })
      }
      return views
    }
    views.push({
      id: 'navigator',
      title: 'Navigator',
      icon: 'compass',
      order: 18,
      tone: 'core',
      panelId: 'nn-tab-navigator',
      external: true,
      source: 'built-in',
      mount: mountUnifiedExplorer,
    })
    if (summaryModels(meta).length > 0) {
      views.push({
        id: 'domain',
        title: 'Domain',
        icon: 'layout',
        order: 5,
        tone: 'core',
        panelId: 'nn-tab-domain',
      })
      views.push({
        id: 'alerts',
        title: 'Alerts',
        icon: 'alerts',
        order: 6,
        tone: 'core',
        panelId: 'nn-tab-alerts',
        external: true,
        source: 'built-in',
        mount: mountAlerts,
      })
    }
    if (summaryModels(meta).length > 0) {
      views.push({
        id: 'users',
        title: 'Users',
        icon: 'user',
        order: 49,
        tone: 'core',
        panelId: 'nn-tab-users',
      })
    }
    if (meta && meta.versions && typeof meta.versions === 'object') {
      views.push({
        id: 'versions',
        title: 'Versions',
        icon: 'milestone',
        order: 50,
        tone: 'core',
        panelId: 'nn-tab-versions',
      })
    }
    if (
      summaryModels(meta).length > 0 &&
      Array.isArray(model && model.elements) &&
      model.elements.length > 0
    ) {
      views.push({
        id: 'map',
        title: 'Map',
        icon: 'network',
        order: 15,
        tone: 'core',
        panelId: 'nn-tab-map',
      })
    }
    if (schema && Array.isArray(schema.concepts) && schema.concepts.length) {
      views.push({
        id: 'metamodel',
        title: 'Schema',
        icon: 'boxes',
        order: 10,
        tone: 'core',
        panelId: 'nn-tab-metamodel',
      })
    }
    return views
  }

  function renderViewErrors(doc, errors, nav) {
    var host = doc.getElementById('nn-view-errors')
    if (!errors.length) {
      if (host && host.parentNode) host.parentNode.removeChild(host)
      return
    }
    if (!host) {
      host = el('div', 'nn-view-errors alert alert-error text-sm mb-3')
      host.id = 'nn-view-errors'
      host.setAttribute('role', 'alert')
      nav.parentNode.insertBefore(host, nav)
    }
    host.innerHTML = ''
    errors.forEach(function (e) {
      host.appendChild(el('p', null, e.reason + ' [' + e.sources.join(' | ') + ']'))
    })
  }

  /* The hash carries the active tab and the search query together:
     "#<tab>&q=<encoded query>", "#<tab>", "#q=<encoded query>", or "#<address>[?<params>]". */
  function parseViewHash(hash) {
    var addrRoute = parseAddressHash(hash)
    if (addrRoute) {
      return {
        tab: 'navigator',
        address: addrRoute.address,
        q: addrRoute.params.get('q') || '',
        ...(addrRoute.params.has('path') ? { path: addrRoute.params.get('path') || '' } : {}),
        sort: addrRoute.params.get('sort') || '',
        dir: addrRoute.params.get('dir') === 'desc' ? 'desc' : 'asc',
      }
    }
    var out = { tab: '', q: '' }
    var raw = String(hash || '').replace(/^#/, '')
    var qIdx = raw.indexOf('?')
    var head = qIdx === -1 ? raw : raw.slice(0, qIdx)
    var afterQ = qIdx === -1 ? '' : raw.slice(qIdx + 1)
    var parts = head.split('&')
    if (parts[0] && parts[0].indexOf('=') === -1) out.tab = parts.shift()
    var combined = [parts.join('&'), afterQ].filter(Boolean).join('&')
    var params = new URLSearchParams(combined)
    out.q = params.get('q') || ''
    if (params.has('path')) out.path = params.get('path') || ''
    out.sort = params.get('sort') || ''
    out.dir = params.get('dir') === 'desc' ? 'desc' : 'asc'
    out.g = params.get('g') || ''
    out.hasG = params.has('g')
    return out
  }

  function buildViewHash(tab, query, previousHash, updates) {
    var addrRoute = parseAddressHash(previousHash)
    if (addrRoute && (!tab || tab === 'navigator')) {
      var nextParams = new URLSearchParams(addrRoute.params.toString())
      Object.keys(updates || {}).forEach(function (key) {
        if (updates[key]) nextParams.set(key, updates[key])
        else nextParams.delete(key)
      })
      if (query) nextParams.set('q', query)
      else nextParams.delete('q')
      var qEntries = []
      nextParams.forEach(function (val, key) {
        qEntries.push([key, val])
      })
      var qs = formatQueryString(qEntries)
      return '#' + addrRoute.address + (qs ? '?' + qs : '')
    }
    var parts = []
    if (tab) parts.push(tab)
    var raw = String(previousHash || '').replace(/^#/, '').split('&')
    var previousTab = raw[0] && raw[0].indexOf('=') === -1 ? raw.shift() : ''
    var params = new URLSearchParams(previousTab === tab ? raw.join('&') : '')
    Object.keys(updates || {}).forEach(function (key) {
      if (updates[key]) params.set(key, updates[key])
      else params.delete(key)
    })
    if (query) params.set('q', query)
    else params.delete('q')
    var encoded = params.toString().replace(/\+/g, '%20')
    if (encoded) parts.push(encoded)
    return parts.length ? '#' + parts.join('&') : ''
  }

  // Builds the tabs once from built-ins plus registered views. Panels are
  // created here; a registered view's mount runs on first activation only.
  function mountTabs(doc, opts) {
    var registry = opts.registry || defaultViewRegistry
    var shell = ensureTabShell(doc, opts.model)
    if (!shell) return null
    var nav = shell.nav
    var tabs = builtinViews(doc, opts.config, opts.model, opts.meta, shell, opts.schema)
    // Problems found while mounting belong to this boot; the registry only
    // keeps registration errors, so booting again never duplicates notices.
    var bootErrors = []
    function report(id, sources, reason) {
      bootErrors.push({ id: id, sources: sources, reason: reason })
    }
    var scopedView = consoleScopeOf(opts.meta)
    // The Knowledge panel is retired with its tab: Navigator is the one place elements are
    // browsed, so the shell's old explorer panel never stays on screen beside it.
    if (shell.explorer) {
      shell.explorer.classList.remove('active')
      if (shell.explorer.parentNode) shell.explorer.parentNode.removeChild(shell.explorer)
    }
    registry.list().forEach(function (v) {
      if (scopedView && v.id !== scopedView) return
      if (
        !scopedView &&
        (v.standaloneOnly ||
          v.deliveryOnly ||
          (v.kind === 'readonly' && v.id.endsWith('-delivery')))
      )
        return
      var clash = tabs.filter(function (t) {
        return t.id === v.id
      })[0]
      var panelId = 'nn-tab-' + v.id
      var existing = doc.getElementById(panelId)
      if (clash) {
        report(
          v.id,
          [clash.id + ' (built-in)', v.source],
          'view "' + v.id + '": duplicate id (a built-in tab already uses it)',
        )
      } else if (existing && existing.getAttribute('data-nn-view') !== v.id) {
        // The panel belongs to the shell or a built-in tab; never mount into it.
        report(
          v.id,
          [v.source],
          'view "' +
            v.id +
            '": panel #' +
            panelId +
            ' already exists and is not owned by this view',
        )
      } else {
        var isBlueprint = /bluepriNN?ts[\\/]/.test(String(v.source || ''))
        // The procedures blueprint view is promoted into the core band, right
        // after Matrices, and reads "Procedures" in the header.
        var isProcedure = v.id === 'procedure'
        tabs.push(
          Object.assign({}, v, {
            panelId: 'nn-tab-' + v.id,
            external: true,
            tone: isProcedure ? 'core' : isBlueprint ? 'blueprint' : 'custom',
            order: isProcedure ? 40 : v.order,
            title: isProcedure ? 'Procedures' : v.title,
          }),
        )
      }
    })
    // Band order is fixed: core (Domain · Knowledge · Matrices · Procedures) →
    // blueprint views → domain custom views; `order` only breaks ties in a band.
    var TONE_RANK = { core: 0, blueprint: 1, custom: 2 }
    tabs.sort(function (a, b) {
      var ra = TONE_RANK[a.tone] == null ? 2 : TONE_RANK[a.tone]
      var rb = TONE_RANK[b.tone] == null ? 2 : TONE_RANK[b.tone]
      return ra - rb || a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    })
    // Change B: the bespoke `Changes` tab is retired — the `changes` collection now
    // surfaces as an ordinary model (one unit per Change). The shell's review panel
    // still hosts the changeset bar; it is no longer a tab.

    tabs.forEach(function (t) {
      if (t.id === 'explorer' || t.id === 'review') return
      if (doc.getElementById(t.panelId) || !shell.main) return
      var panel = el('div', 'nn-tab-panel')
      panel.id = t.panelId
      if (t.external) panel.setAttribute('data-nn-view', t.id)
      shell.main.insertBefore(panel, shell.review)
    })

    // A view group is one top-level button whose children are shown in a sub-tab strip.
    // A view belongs to a group when its id appears in that group's list after the first
    // entry, which is the group's own view (its "Overview" / "Elements" sub-tab).
    // Without the group's own view, its children stay top-level.
    var VIEW_GROUPS = [
      {
        id: 'domain',
        owner: 'domain',
        subviews: DOMAIN_SUBVIEWS,
        ownerTitle: 'Overview',
        aria: 'Domain views',
        css: 'nn-domain-subtabs',
        navId: 'nn-domain-subtabs',
      },
      {
        id: 'explorer',
        owner: 'explorer',
        subviews: KNOWLEDGE_SUBVIEWS,
        ownerTitle: 'Elements',
        aria: 'Knowledge views',
        css: 'nn-knowledge-subtabs',
        navId: 'nn-knowledge-subtabs',
      },
    ]
    var hasId = function (id) {
      return tabs.some(function (t) {
        return t.id === id
      })
    }
    VIEW_GROUPS.forEach(function (g) {
      g.active = hasId(g.owner)
    })
    var inGroup = function (id) {
      return VIEW_GROUPS.some(function (g) {
        return g.active && g.subviews.indexOf(id) > 0
      })
    }
    var subnavs = {}
    VIEW_GROUPS.forEach(function (g) {
      var old = doc.getElementById(g.navId)
      if (old && old.parentNode) old.parentNode.removeChild(old)
    })

    function tabButton(t, title, extraClass) {
      var btn = el(
        'button',
        'nn-view-tab tab flex items-center gap-2' + (extraClass ? ' ' + extraClass : ''),
      )
      btn.setAttribute('type', 'button')
      btn.dataset.tab = t.id
      btn.classList.add('tone-' + (t.tone || 'custom'))
      var label = el('span', null, title)
      btn.innerHTML = UI.icon(TAB_ICONS[t.icon] || t.icon, 15)
      btn.appendChild(label)
      btn.addEventListener('click', function () {
        select(t.id, false)
      })
      return btn
    }

    nav.innerHTML = ''
    nav.style.display = 'flex'
    nav.className = 'nn-view-tabs gap-1 mb-4 inline-flex'
    tabs.forEach(function (t) {
      if (t.id === 'review' || t.id === 'changes') return
      if (inGroup(t.id)) return
      nav.appendChild(tabButton(t, t.title))
    })
    VIEW_GROUPS.forEach(function (g) {
      if (!g.active) return
      var grouped = g.subviews
        .map(function (id) {
          return tabs.filter(function (t) {
            return t.id === id
          })[0]
        })
        .filter(Boolean)
      if (grouped.length < 2) return
      var strip = el('nav', g.css + ' tabs tabs-bordered gap-1 mb-3')
      strip.id = g.navId
      strip.setAttribute('aria-label', g.aria)
      strip.style.display = 'none'
      grouped.forEach(function (t) {
        strip.appendChild(tabButton(t, t.id === g.owner ? g.ownerTitle : t.title, 'nn-view-subtab'))
      })
      subnavs[g.owner] = strip
      // Above the group's own content, not in the header next to the main tabs.
      var firstPanel = shell.main && shell.main.querySelector('.nn-tab-panel')
      if (firstPanel) shell.main.insertBefore(strip, firstPanel)
      else nav.parentNode.insertBefore(strip, nav.nextSibling)
    })

    updateTabBadges(doc, opts.state)
    updateAlertBadge(doc, opts.meta)

    var current = ''
    var mounted = {}

    function showErrors() {
      renderViewErrors(doc, registry.errors().concat(bootErrors), nav)
    }

    var observers = []

    // Embedding guard. Only ctx.mountHtml may create a frame: editable views
    // share the draft store, so an embedded document could try to reach it,
    // and a readonly view is limited to the sandboxed static frame. Any
    // iframe, object, embed or frame that mountHtml did not create is removed
    // and reported with the view id.
    //
    // This is an accident guard for trusted view code (a MutationObserver
    // reacts after insertion), NOT a security boundary. Shadow roots are out
    // of scope: the observer does not see into them.
    var FRAME_TAGS = ['IFRAME', 'OBJECT', 'EMBED', 'FRAME']
    var FRAME_SELECTOR = 'iframe, object, embed, frame'
    var ownFrames = []
    function stripIframes(t, root) {
      var found = FRAME_TAGS.indexOf(root.nodeName) >= 0 ? [root] : []
      if (root.querySelectorAll)
        found = found.concat([].slice.call(root.querySelectorAll(FRAME_SELECTOR)))
      found = found.filter(function (f) {
        return ownFrames.indexOf(f) < 0
      })
      found.forEach(function (f) {
        if (f.parentNode) f.parentNode.removeChild(f)
      })
      if (found.length) {
        report(
          t.id,
          [t.source],
          'view "' +
            t.id +
            '": views must not mount iframes, objects or embeds; use ctx.mountHtml (removed)',
        )
        showErrors()
      }
    }

    // scope: the subtree watched. Editable views are watched across the whole
    // body (they hold the draft store); readonly views inside their panel.
    function guardIframes(t, scope) {
      var View = doc.defaultView
      if (!View || typeof View.MutationObserver !== 'function') return
      var observer = new View.MutationObserver(function (records) {
        // One pass per delivery. A mount can add thousands of nodes at once, so each
        // candidate is visited once, and a leaf that cannot hold a frame is skipped
        // instead of paying a querySelectorAll over its (empty) subtree.
        var candidates = []
        for (var i = 0; i < records.length; i++) {
          var added = records[i].addedNodes
          for (var j = 0; j < added.length; j++) {
            var n = added[j]
            if (n.nodeType !== 1) continue
            if (!n.firstChild && FRAME_TAGS.indexOf(n.tagName) < 0) continue
            if (scope.contains(n)) candidates.push(n)
          }
        }
        if (candidates.length === 0) return
        for (var k = 0; k < candidates.length; k++) stripIframes(t, candidates[k])
      })
      observer.observe(scope, { childList: true, subtree: true })
      observers.push(observer)
    }


    // The element sheets borrow these same facades, so a page keeps one store and one
    // changeset whichever surface mounts first.
    sheetFacadeResolver = function () {
      return sheetContextShared || editableParts({ id: 'element', source: 'element sheet' })
    }

    // The same facades for every editable view: one store, one modal slot
    // (the review controller's), one changeset. The controller exists only
    // with the feedback-export need.
    function editableParts(t) {
      function controller() {
        var c = opts.getController()
        if (!c) throw new Error('review is not enabled (feedback-export need missing)')
        return c
      }
      function anchor(a) {
        return { elementId: a.elementId, field: a.field, knowledge_id: a.knowledge_id }
      }
      return {
        store: {
          drafts: function () {
            return opts.state.store.drafts()
          },
          propose: function (p) {
            p = p && typeof p === 'object' ? p : {}
            if (ITEM_KINDS.indexOf(p.kind) < 0) {
              throw new Error(
                'cannot propose: kind must be one of ' +
                  ITEM_KINDS.join(', ') +
                  ' (got "' +
                  p.kind +
                  '")',
              )
            }
            // A run request names a procedure, not an element: it goes straight to the store,
            // which validates its contract (review.js addDraft).
            if (p.kind === 'run_start') {
              var started = opts.state.store.addDraft({
                kind: 'run_start',
                procedure: p.procedure,
                params: p.params,
                run: p.run,
                path: p.path,
                caller: p.caller,
              })
              var rc = opts.getController()
              if (rc) rc.refresh()
              else opts.onDraftsChanged()
              return started
            }
            if (p.kind === 'run_handoff') {
              var handed = opts.state.store.addDraft({
                kind: 'run_handoff',
                run: p.run,
                choice: p.choice,
              })
              var hc = opts.getController()
              if (hc) hc.refresh()
              else opts.onDraftsChanged()
              return handed
            }
            if (p.kind === 'accept_warnings') {
              var awTarget = p.target || p.knowledge_id || p.modelId
              if (!nonEmptyString(awTarget)) {
                throw new Error('cannot propose: accept_warnings needs a target model id')
              }
              if (!Array.isArray(p.codes) || p.codes.length === 0) {
                throw new Error('cannot propose: accept_warnings needs a non-empty codes array')
              }
              var awNotes = p.notes != null ? p.notes : p.comment
              if (!nonEmptyString(awNotes)) {
                throw new Error('cannot propose: accept_warnings needs notes explaining the acceptance')
              }
              var awDraft = {
                kind: 'accept_warnings',
                target: String(awTarget),
                knowledge_id: String(awTarget),
                codes: p.codes.map(String),
                notes: String(awNotes),
              }
              if (Array.isArray(p.change_ids) && p.change_ids.length > 0) {
                awDraft.change_ids = p.change_ids.map(String)
              }
              var savedAw = opts.state.store.addDraft(awDraft)
              var ac = opts.getController()
              if (ac) ac.refresh()
              else opts.onDraftsChanged()
              return savedAw
            }
            if (p.kind === 'comment' && !nonEmptyString(p.comment)) {
              throw new Error('cannot propose: a comment needs non-empty comment text')
            }
            if (p.kind === 'correction') {
              if (!nonEmptyString(p.field))
                throw new Error('cannot propose: a correction needs a field')
              if (p.proposed === undefined || p.proposed === null) {
                throw new Error('cannot propose: a correction needs a proposed value')
              }
            }
            // A verdict is a gate decision, not a field write: it names the gate, its
            // outcome and the content hash the reviewer saw (never computed here).
            if (p.kind === 'verdict') {
              if (!nonEmptyString(p.gate)) throw new Error('cannot propose: a verdict needs a gate')
              if (p.verdict !== 'approved' && p.verdict !== 'needs-change') {
                throw new Error('cannot propose: a verdict must be approved or needs-change')
              }
              if (!/^[0-9a-f]{64}$/.test(String(p.reviewed_hash || ''))) {
                throw new Error(
                  'cannot propose: a verdict needs the 64-hex reviewed_hash of the content it reviews',
                )
              }
              if (p.verdict === 'needs-change' && !nonEmptyString(p.notes)) {
                throw new Error('cannot propose: needs-change needs a reason')
              }
              if (
                p.plan_hash !== undefined &&
                p.plan_hash !== null &&
                p.plan_hash !== '' &&
                !/^[0-9a-f]{64}$/.test(String(p.plan_hash))
              ) {
                throw new Error('cannot propose: plan_hash must be 64 hex characters')
              }
            }
            var payload = { kind: p.kind, proposed: p.proposed, comment: p.comment }
            // A `new` draft names what it creates: review.js cannot look it up in the
            // model, because the instance does not exist yet.
            if (p.kind === 'new') {
              if (p.concept) payload.concept = p.concept
              if (p.element) payload.element = p.element
              if (p.element_slug) payload.element_slug = p.element_slug
            }
            if (p.kind === 'verdict') {
              payload.gate = p.gate
              payload.verdict = p.verdict
              payload.reviewed_hash = p.reviewed_hash
              payload.notes = p.notes
              if (p.plan_hash) payload.plan_hash = p.plan_hash
            }
            if (p.kind === 'correction') {
              // Same source the modal path uses (kuModalTarget): name and
              // description live on the element. Media paths in fields may be
              // rebased for display; preconditions must use the document value.
              var src = (opts.state.elements || []).filter(function (e) {
                return e && e.id === p.elementId
              })[0]
              if (src) {
                payload.field = p.field
                payload.original =
                  p.field === 'name'
                    ? src.name
                    : p.field === 'description'
                      ? src.description
                      : src.rawFields &&
                          Object.prototype.hasOwnProperty.call(src.rawFields, p.field)
                        ? src.rawFields[p.field]
                        : src.fields
                          ? src.fields[p.field]
                          : undefined
              }
            }
            var saved = controller().propose(anchor(p), payload)
            if (!saved) {
              // A `new` draft supplies its own concept and element; anything else targets
              // an element the console must already hold.
              throw new Error(
                p.kind === 'new'
                  ? 'cannot propose: a new element needs `concept` and `element`'
                  : 'cannot propose: unknown element "' + p.elementId + '"',
              )
            }
            return saved
          },
          remove: function (id) {
            opts.state.store.removeDraft(id)
            var c = opts.getController()
            if (c) c.refresh()
            else opts.onDraftsChanged()
          },
          onChange: function (fn) {
            return opts.subscribe(fn, function (err) {
              report(
                t.id,
                [t.source],
                'view "' +
                  t.id +
                  '": onChange listener failed: ' +
                  String(err && err.message ? err.message : err),
              )
              showErrors()
            })
          },
        },
        changeset: {
          count: function () {
            return opts.state.store.drafts().length
          },
          compose: function (identifier) {
            return composeExport(opts.state, identifier)
          },
          openExport: function () {
            openExportModal(doc, opts.state)
          },
        },
        // The review controller owns the modal slot; a sheet uses it through here, so the
        // page never grows a second dialog.
        openModal: function (title, modalOpts) {
          return controller().openModal(title, modalOpts)
        },
      }
    }

    // Static HTML only: an opaque-origin sandbox without scripts, forms or
    // top navigation, and a CSP that keeps the document offline.
    function mountHtml(panel, html) {
      var frame = el('iframe')
      frame.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox')
      frame.setAttribute('referrerpolicy', 'no-referrer')
      frame.setAttribute('srcdoc', VIEW_CSP_META + String(html))
      ;[].slice.call(panel.querySelectorAll('iframe')).forEach(function (f) {
        f.parentNode.removeChild(f)
      })
      ownFrames = ownFrames.filter(function (f) {
        return f.parentNode
      })
      ownFrames.push(frame)
      panel.appendChild(frame)
      // No handle is returned: the view never holds the live frame.
    }

    function mountView(t) {
      var panel = doc.getElementById(t.panelId)
      if (!panel) {
        mounted[t.id] = { api: {}, failed: true }
        report(t.id, [t.source], 'view "' + t.id + '": no panel #' + t.panelId + ' to mount into')
        showErrors()
        return
      }
      panel.innerHTML = ''
      var editable = t.kind !== 'readonly'
      // A built-in view holds no draft store of its own to protect, so the guard that
      // watches the whole body for editable views stays on registered views; a built-in
      // one only answers for its own panel.
      var scope = editable && t.source !== 'built-in' ? doc.body || panel : panel
      guardIframes(t, scope)
      try {
        var filterListeners = []
        var ctx = {
          id: t.id,
          container: panel,
          doc: doc,
          ui: UI,
          // The exporter's per-view facts (decision A12): `ctx.viewData` is this view's
          // entry, `ctx.payload.viewData` the whole map keyed by view id.
          viewData: (opts.viewData && opts.viewData[t.id]) || {},
          payload: {
            schema: opts.schema,
            model: opts.model,
            meta: opts.meta,
            models: Array.isArray(opts.meta && opts.meta.models) ? opts.meta.models : [],
            viewData: opts.viewData || {},
          },
        }
        // Shared with the element sheets: one store, one changeset, whichever asks first.
        sheetContextShared = editableParts(t)
        if (editable) {
          Object.assign(ctx, sheetContextShared)
          ctx.filter = {
            getQuery: function () {
              return typeof opts.getQuery === 'function' ? opts.getQuery() : ''
            },
            getSort: function () {
              return typeof opts.getSort === 'function' ? opts.getSort() : { key: '', dir: 'asc' }
            },
            getHierarchy: function () {
              return parseViewHash(doc.location ? doc.location.hash : '').g || ''
            },
            getElements: function () {
              var m = mounted[t.id]
              if (m && m.filterConfig && Array.isArray(m.filterConfig.elements)) {
                var q = typeof opts.getQuery === 'function' ? opts.getQuery() : ''
                var fCtx = typeof opts.getFilterCtx === 'function' ? opts.getFilterCtx() : { schema: opts.schema }
                return filterElements(m.filterConfig.elements, q, fCtx)
              }
              return typeof opts.getFilteredElements === 'function'
                ? opts.getFilteredElements()
                : opts.model && opts.model.elements
                  ? opts.model.elements
                  : []
            },
            setQuery: function (nextQuery) {
              if (typeof opts.setQuery === 'function') opts.setQuery(nextQuery)
            },
            configure: function (cfg) {
              var entry = mounted[t.id] || { api: {}, filterListeners: filterListeners }
              mounted[t.id] = entry
              var nextCfg = Object.assign({ active: true, sortable: true }, cfg || {})
              entry.filterConfig = nextCfg
              if (current === t.id) {
                syncToolbarVisibility()
                if (typeof opts.onFilterConfigChange === 'function') opts.onFilterConfigChange(t.id)
              }
              if (typeof nextCfg.onChange === 'function') {
                var q = typeof opts.getQuery === 'function' ? opts.getQuery() : ''
                var fCtx = typeof opts.getFilterCtx === 'function' ? opts.getFilterCtx() : { schema: opts.schema }
                var baseEls = Array.isArray(nextCfg.elements)
                  ? nextCfg.elements
                  : opts.model && opts.model.elements
                    ? opts.model.elements
                    : []
                var matched = filterElements(baseEls, q, fCtx)
                var metaInfo = {
                  query: q,
                  sort: typeof opts.getSort === 'function' ? opts.getSort() : { key: '', dir: 'asc' },
                  hierarchy: parseViewHash(doc.location ? doc.location.hash : '').g || '',
                  total: baseEls.length,
                  matched: matched.length,
                }
                try {
                  nextCfg.onChange(matched, q, metaInfo)
                } catch (err) {
                  report(t.id, [t.source], 'view "' + t.id + '": filter configure onChange failed: ' + String(err && err.message ? err.message : err))
                  showErrors()
                }
              }
            },
            setScope: function (patch) {
              var entry = mounted[t.id] || { api: {}, filterListeners: filterListeners }
              mounted[t.id] = entry
              entry.filterConfig = Object.assign(
                { active: true, sortable: true },
                entry.filterConfig || {},
                patch || {},
              )
              if (current === t.id) {
                syncToolbarVisibility()
                if (typeof opts.onFilterConfigChange === 'function') opts.onFilterConfigChange(t.id)
              }
            },
            renderEmptyState: function (hostEl, universe) {
              if (!hostEl) return
              var q = typeof opts.getQuery === 'function' ? opts.getQuery() : ''
              var fCtx = typeof opts.getFilterCtx === 'function' ? opts.getFilterCtx() : { schema: opts.schema }
              mountEmptyFilterState(hostEl, universe, q, {
                onQueryChange: opts.setQuery,
                filterCtx: fCtx,
              })
            },
            onChange: function (fn) {
              if (typeof fn === 'function') {
                filterListeners.push(fn)
                return function () {
                  var idx = filterListeners.indexOf(fn)
                  if (idx >= 0) filterListeners.splice(idx, 1)
                }
              }
              return function () {}
            },
          }
        } else {
          ctx.mountHtml = function (html) {
            return mountHtml(panel, html)
          }
        }
        var preEntry = mounted[t.id] || {}
        var viewApi = t.mount(ctx) || {}
        var postEntry = mounted[t.id] || preEntry
        mounted[t.id] = {
          api: viewApi,
          filterListeners: filterListeners,
          filterConfig: postEntry.filterConfig || null,
        }
      } catch (err) {
        var msg = String(err && err.message ? err.message : err)
        mounted[t.id] = { api: {}, failed: true }
        panel.appendChild(
          el(
            'div',
            'nn-view-error alert alert-error text-sm',
            'View "' + t.id + '" failed to mount: ' + msg,
          ),
        )
        report(t.id, [t.source], 'view "' + t.id + '": mount failed: ' + msg)
        showErrors()
      }
      stripIframes(t, scope)
    }

    function hook(id, name, args) {
      var m = mounted[id]
      if (m && !m.failed && typeof m.api[name] === 'function') {
        try {
          m.api[name].apply(m.api, args || [])
        } catch (err) {
          report(
            id,
            [],
            'view "' +
              id +
              '": ' +
              name +
              ' failed: ' +
              String(err && err.message ? err.message : err),
          )
          showErrors()
        }
      }
    }

    // True when the mounted view reacts to the global filter, so the bar is its control too.
    function usesFilter(id) {
      var m = mounted[id]
      if (!m || m.failed) return false
      if (m.filterConfig) return m.filterConfig.active !== false
      return (
        (Array.isArray(m.filterListeners) && m.filterListeners.length > 0) ||
        (!!m.api && typeof m.api.onFilter === 'function')
      )
    }

    function activeFilterConfig() {
      var m = mounted[current]
      return m && !m.failed && m.filterConfig ? m.filterConfig : null
    }

    function syncToolbarVisibility() {
      if (scopedView || !doc.querySelector) return
      var toolbar = doc.querySelector('.nn-toolbar')
      if (!toolbar) return
      toolbar.style.display =
        current === 'explorer' ||
        current === STRUCTURE_VIEW_ID ||
        current === 'unified-explorer' ||
        usesFilter(current)
          ? ''
          : 'none'
    }

    function notifyFilter(filteredElements, query, metaInfo, filterCtx) {
      var currentAxis = parseViewHash(doc.location ? doc.location.hash : '').g || ''
      var baseMeta = Object.assign(
        {
          query: query,
          sort: { key: '', dir: 'asc' },
          total: filteredElements.length,
          matched: filteredElements.length,
        },
        metaInfo || {},
        { hierarchy: currentAxis },
      )
      tabs.forEach(function (t) {
        var m = mounted[t.id]
        if (m && !m.failed) {
          var tabFiltered = filteredElements
          var tabMeta = baseMeta
          if (m.filterConfig && Array.isArray(m.filterConfig.elements)) {
            tabFiltered = filterElements(m.filterConfig.elements, query, filterCtx)
            tabMeta = Object.assign({}, baseMeta, {
              total: m.filterConfig.elements.length,
              matched: tabFiltered.length,
            })
          }
          if (m.filterConfig && typeof m.filterConfig.onChange === 'function') {
            try {
              m.filterConfig.onChange(tabFiltered, query, tabMeta)
            } catch (err) {
              report(
                t.id,
                [t.source],
                'view "' +
                  t.id +
                  '": filter configure onChange failed: ' +
                  String(err && err.message ? err.message : err),
              )
              showErrors()
            }
          }
          if (m.filterListeners && m.filterListeners.length) {
            m.filterListeners.slice().forEach(function (fn) {
              try {
                fn(tabFiltered, query, tabMeta)
              } catch (err) {
                report(
                  t.id,
                  [t.source],
                  'view "' +
                    t.id +
                    '": filter listener failed: ' +
                    String(err && err.message ? err.message : err),
                )
                showErrors()
              }
            })
          }
          if (m.api && typeof m.api.onFilter === 'function') {
            try {
              m.api.onFilter(tabFiltered, query, tabMeta)
            } catch (err) {
              report(
                t.id,
                [t.source],
                'view "' +
                  t.id +
                  '": onFilter failed: ' +
                  String(err && err.message ? err.message : err),
              )
              showErrors()
            }
          }
        }
      })
    }

    function select(tabId, fromHash) {
      var next = tabs.filter(function (t) {
        return t.id === tabId
      })[0]
      if (!next || tabId === current) return
      var prev = current
      current = tabId
      // The group whose sub-tab strip is open, if any: its owner is showing, or one of
      // its sub-views is. openGroup is the owner id ('' when no strip applies).
      var openGroup = ''
      VIEW_GROUPS.forEach(function (g) {
        if (g.active && g.subviews.indexOf(tabId) >= 0) openGroup = g.owner
      })
      // Two tabs may own the same panel (Knowledge and Structure share the explorer),
      // so the lit set is decided first and applied once: toggling per tab would let
      // the later tab switch the shared panel off again.
      var litPanels = {}
      tabs.forEach(function (t) {
        if (t.id === tabId) litPanels[t.panelId] = true
      })
      tabs.forEach(function (t) {
        var btn = nav.querySelector('.nn-view-tab[data-tab="' + t.id + '"]')
        var panel = doc.getElementById(t.panelId)
        // The Domain button stays lit while one of its sub-tabs is showing.
        // A group owner stays lit while one of its sub-tabs is showing.
        var lit = t.id === tabId || (openGroup !== '' && t.id === openGroup)
        if (btn) {
          btn.classList.toggle('active', lit)
          btn.classList.toggle('tab-active', lit)
          btn.setAttribute('aria-current', lit ? 'page' : 'false')
        }
        // A sub-view lives in its group's strip, not in a strip keyed by its own id: look
        // across every strip so Schema, Structure, Files and Matrices light up too.
        Object.keys(subnavs).forEach(function (owner) {
          var sub = subnavs[owner].querySelector('.nn-view-tab[data-tab="' + t.id + '"]')
          if (!sub) return
          var on = t.id === tabId
          sub.classList.toggle('active', on)
          sub.classList.toggle('tab-active', on)
          sub.setAttribute('aria-current', on ? 'page' : 'false')
        })
        if (panel) panel.classList.toggle('active', !!litPanels[t.panelId])
      })
      // A strip is drawn only while its group owns the active view.
      VIEW_GROUPS.forEach(function (g) {
        var strip = subnavs[g.owner]
        if (!strip) return
        strip.style.display = openGroup === g.owner ? 'flex' : 'none'
      })
      var dockChangesBtn = doc.querySelector('[data-nn="dock-changes"]')
      if (dockChangesBtn) dockChangesBtn.classList.toggle('active', tabId === 'review')
      if (prev) hook(prev, 'onHide')
      // Knowledge and Structure are the same explorer over two model slices: the
      // rendered cards belong to the tab that was showing, so switching re-renders.
      if (
        opts.onRefresh &&
        (tabId === 'explorer' || tabId === STRUCTURE_VIEW_ID) &&
        (prev === 'explorer' || prev === STRUCTURE_VIEW_ID)
      ) {
        opts.onRefresh()
      }
      if (tabId === 'review' && opts.state)
        renderReviewTab(doc, opts.state, opts.config, opts.onRefresh)
      if (next.external) {
        if (mounted[tabId]) hook(tabId, 'onShow')
        else mountView(next)
      }
      syncToolbarVisibility()
      if (typeof opts.onFilterConfigChange === 'function') opts.onFilterConfigChange(tabId)
      var nextHash = buildViewHash(tabId, opts.getQuery ? opts.getQuery() : '')
      if (!fromHash && doc.location && doc.location.hash !== nextHash) {
        try {
          doc.location.hash = nextHash
        } catch {
          // ignore navigation errors in iframe or file://
        }
      }
    }

    function tabFromHash() {
      var hashStr = doc.location ? doc.location.hash : ''
      var id = parseViewHash(hashStr).tab
      if (['unified-explorer', 'explorer', 'structure', 'files', 'matrices'].indexOf(id) >= 0 &&
          tabs.some(function (t) { return t.id === 'navigator' })) return 'navigator'
      if (tabs.some(function (t) { return t.id === id })) return id
      if (
        parseAddressHash(hashStr, {
          tabs: tabs,
          models: opts.meta && Array.isArray(opts.meta.models) ? opts.meta.models : [],
          elements: opts.model && Array.isArray(opts.model.elements) ? opts.model.elements : [],
        }) &&
        tabs.some(function (t) { return t.id === 'navigator' })
      ) {
        return 'navigator'
      }
      return ''
    }

    // First tab shown on a fresh load: the model explorer is the domain
    // console's primary content, so it wins over the registry order (a
    // blueprint's `procedure` view otherwise lands first and becomes the
    // default). A `config.defaultView` from #nn-config overrides it.
    function defaultTabId() {
      var has = function (id) {
        return tabs.some(function (t) {
          return t.id === id
        })
      }
      if (scopedView && has(scopedView)) return scopedView
      // A search in the URL is a question for the explorer: show its answer there
      // even when the console lands elsewhere by default.
      if (has('navigator') && parseViewHash(doc.location ? doc.location.hash : '').q)
        return 'navigator'
      var preferred = opts.config && opts.config.defaultView
      if (preferred && has(preferred)) return preferred
      if (has('navigator')) return 'navigator'
      return tabs.length > 0 ? tabs[0].id : ''
    }

    var onHashChange = function () {
      var id = tabFromHash()
      if (id) select(id, true)
    }
    if (doc.defaultView) doc.defaultView.addEventListener('nn:hashchange', onHashChange)
    showErrors()
    return {
      tabs: tabs,
      current: function () {
        return current
      },
      select: select,
      notifyFilter: notifyFilter,
      activeFilterConfig: activeFilterConfig,
      syncToolbarVisibility: syncToolbarVisibility,
      destroy: function () {
        if (doc.defaultView) doc.defaultView.removeEventListener('nn:hashchange', onHashChange)
        observers.forEach(function (o) {
          o.disconnect()
        })
        observers = []
      },
      hashTab: tabFromHash,
      // Runs after the first refresh so a tab already chosen during boot (an
      // initial search) is kept and the default view is not mounted for
      // nothing, and after the review controller exists (ctx.modal needs it).
      activateInitial: function () {
        if (!current) select(tabFromHash() || defaultTabId(), true)
      },
    }
  }

  function updateTabBadges(doc, state) {
    var btn = doc.querySelector('.nn-view-tab[data-tab="review"]')
    var dockBtn = doc.querySelector('[data-nn="dock-changes"]')
    var n = state && state.store ? state.store.drafts().length : 0
    if (btn) {
      var old = btn.querySelector('.nn-rail-badge')
      if (old && old.parentNode) old.parentNode.removeChild(old)
      if (n > 0)
        btn.appendChild(el('span', 'nn-rail-badge badge badge-sm badge-neutral', String(n)))
    }
    if (dockBtn) {
      var oldDockBadge = dockBtn.querySelector('.nn-dock-badge')
      if (oldDockBadge && oldDockBadge.parentNode) oldDockBadge.parentNode.removeChild(oldDockBadge)
      if (n > 0)
        dockBtn.appendChild(
          el('span', 'nn-dock-badge badge badge-sm badge-neutral ml-1', String(n)),
        )
    }
  }

  function elementsByIdOf(state) {
    var byId = {}
    var concepts =
      (state && state.schema && state.schema.concepts) || (state && state.concepts) || []
    ;(state && state.elements ? state.elements : []).forEach(function (e) {
      if (e && e.id) {
        if (e.concept && !e._conceptHexColor) {
          var cm = conceptMetaOf(concepts, e.concept)
          e._conceptHexColor = cm.hexColor
          e._conceptSlot = cm.slot
          e._conceptColor = cm.color
          e._conceptIndex = cm.index
        }
        byId[e.id] = e
      }
    })
    return byId
  }

  // Case/separator-insensitive match of a change target's element part against an
  // element's id, name or slug.
  function findElementForTarget(elements, target) {
    var t = String(target || '')
    var at = t.indexOf('@')
    var part = at === -1 ? t : t.slice(at + 1).split('&')[0]
    function key(v) {
      return String(v || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
    }
    var want = key(part)
    if (!want) return null
    var list = Array.isArray(elements) ? elements : []
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      if (!e) continue
      if (key(e.id) === want || key(e.name) === want || key(e.slug) === want) return e
    }
    return null
  }

  function targetFieldOf(target) {
    var t = String(target || '')
    var at = t.indexOf('@')
    var rest = at === -1 ? t : t.slice(at + 1)
    var segs = rest.split('&')
    return segs.length > 1 ? segs[1].trim() : ''
  }

  /* ---------------------------------------------------------------------------
     Files view.
     Read-only inventory explorer over `model.files` (precomputed by
     export-console). Browse files (tree + detail) is the primary view; the
     5-stage processing view is the secondary one. There is deliberately no
     mutation, edit or delete affordance anywhere in this view.
     ------------------------------------------------------------------------- */

  var FILES_CATEGORIES = [
    { id: 'source', title: 'Sources' },
    { id: 'asset', title: 'Assets' },
    { id: 'evidence', title: 'Evidence' },
    { id: 'artifact', title: 'Artifacts' },
    { id: 'unclassified', title: 'Unclassified' },
  ]

  var FILES_CATEGORY_LABEL = {
    source: 'source',
    asset: 'asset',
    evidence: 'evidence',
    artifact: 'artifact',
    unclassified: 'unclassified',
  }

  var FILES_PIPELINE_STAGES = [
    { id: 'origins', title: 'Origins' },
    { id: 'sources', title: 'Sources' },
    { id: 'changes', title: 'Changes' },
    { id: 'units', title: 'Units' },
    { id: 'artifacts', title: 'Artifacts' },
  ]

  function filesFmtBytes(bytes) {
    var n = Number(bytes) || 0
    if (n < 1024) return n + ' B'
    if (n < 1048576) return round1(n / 1024) + ' KB'
    if (n < 1073741824) return round1(n / 1048576) + ' MB'
    return round1(n / 1073741824) + ' GB'
  }

  function round1(n) {
    return Math.round(n * 10) / 10
  }

  // The console's own icon set, not a unicode square: an artifact is a package, a
  // table reads as a table, a text document as a page, anything else as a file.
  function filesIconName(entry) {
    if (entry.category === 'artifact') return 'package'
    var ext = String(entry.path || '')
      .toLowerCase()
      .replace(/^.*\./, '')
    if (ext === 'csv' || ext === 'xlsx' || ext === 'tsv') return 'table'
    if (ext === 'md' || ext === 'txt' || ext === 'pdf' || ext === 'docx') return 'file-text'
    return 'file'
  }

  function filesBaseName(p) {
    var s = String(p || '')
    var i = s.lastIndexOf('/')
    return i === -1 ? s : s.slice(i + 1)
  }

  function filesPct(rate) {
    return Math.round((Number(rate) || 0) * 100) + '%'
  }

  function renderFilesTab(doc, files, opts) {
    opts = opts || {}
    var customHost = opts.host && opts.host.nodeType === 1 ? opts.host : null
    var host = customHost || doc.getElementById('nn-tab-files')
    if (!host || !files || !Array.isArray(files.inventory)) return
    host.removeAttribute('hidden')

    var sidebar = customHost ? customHost.querySelector('.nn-files-sidebar') : doc.getElementById('nn-files-sidebar')
    var detail = customHost ? customHost.querySelector('.nn-files-detail') : doc.getElementById('nn-files-detail')
    var pipeline = customHost ? customHost.querySelector('.nn-files-pipeline') : doc.getElementById('nn-files-pipeline')
    var split = host.querySelector('.nn-files-split')
    var statPill = customHost
      ? customHost.querySelector('.nn-files-stat-pill')
      : doc.getElementById('nn-files-active-stat')
    var explorerBtn = customHost
      ? customHost.querySelector('[data-mode="explorer"]')
      : doc.getElementById('nn-files-mode-explorer')
    var pipelineBtn = customHost
      ? customHost.querySelector('[data-mode="pipeline"]')
      : doc.getElementById('nn-files-mode-pipeline')
    var dialog = doc.getElementById('nn-file-preview-dialog')

    var inventory = files.inventory
    var stats = files.stats || {}
    var origins = Array.isArray(files.origins) ? files.origins : []
    // Origin ids that contributed each file, so tracing never matches by path prefix.
    var originIdsByPath = {}
    origins.forEach(function (o) {
      ;(Array.isArray(o.files) ? o.files : []).forEach(function (p) {
        if (!originIdsByPath[p]) originIdsByPath[p] = []
        originIdsByPath[p].push(o.id)
      })
    })
    function lightOrigins(out, path) {
      ;(originIdsByPath[path] || []).forEach(function (id) {
        out['origin:' + id] = true
      })
    }
    var lineage = files.lineage || {}
    // The derived Artifacts view (issue #1534): every produced file with the run and step
    // that produced it, the digest its record pinned and whether the bytes on disk still
    // match. Derived by the exporter from the change log and the runs; never a catalog.
    var derivedArtifacts = Array.isArray(files.artifacts) ? files.artifacts : []
    var derivedByPath = {}
    derivedArtifacts.forEach(function (a) {
      if (a && a.artifact_ref) derivedByPath[a.artifact_ref] = a
    })
    var elements = Array.isArray(opts.elements) ? opts.elements : []
    var byPath = {}
    inventory.forEach(function (f) {
      if (f && f.path) byPath[f.path] = f
    })

    // Which units cite which file, matched the same way export does. A unit cites
    // the sidecar document, so the path is folded back to its subject file.
    // Changesets are materialized as `Change` pseudo-units (`<batch>#<id>`); they
    // are NOT knowledge units and get their own bucket and badge.
    var SIDECAR_SUFFIX = '_sidecar_NN.md'
    function citationSubject(raw) {
      var norm = String(raw).replace(/\\/g, '/').replace(/^\/+/, '').split('#')[0]
      if (
        norm.length > SIDECAR_SUFFIX.length &&
        norm.slice(-SIDECAR_SUFFIX.length) === SIDECAR_SUFFIX
      ) {
        return norm.slice(0, norm.length - SIDECAR_SUFFIX.length)
      }
      return norm
    }

    function isChangeUnit(e) {
      return !!(e && e.concept === 'Change' && String(e.id).indexOf('#') >= 0)
    }

    // `testlab_admin_intake_changes_NN#a-01` -> `testlab_admin_intake` (the
    // changeset node id the pipeline Changes column uses).
    function changeNodeIdOf(unitId) {
      return String(unitId)
        .split('#')[0]
        .replace(/_changes_NN$/, '')
    }

    var unitsByPath = {}
    var changesByPath = {}
    elements.forEach(function (e) {
      if (!e || !e.citations) return
      var asChange = isChangeUnit(e)
      Object.keys(e.citations).forEach(function (field) {
        var list = e.citations[field]
        if (!Array.isArray(list)) return
        list.forEach(function (cit) {
          var raw = cit && (cit.path || cit.href)
          if (!raw) return
          var norm = citationSubject(raw)
          inventory.forEach(function (f) {
            if (f.path === norm || f.path.endsWith('/' + norm) || norm.endsWith('/' + f.path)) {
              var bucket = asChange ? changesByPath : unitsByPath
              var key = asChange ? changeNodeIdOf(e.id) : e.id
              if (!bucket[f.path]) bucket[f.path] = []
              if (bucket[f.path].indexOf(key) < 0) bucket[f.path].push(key)
            }
          })
        })
      })
    })

    var state = { mode: 'explorer', selected: '', pipelineSelected: '', collapsed: {}, query: '' }

    var elementsById = {}
    elements.forEach(function (e) {
      if (!e) return
      if (e.id) elementsById[e.id] = e
      if (e.slug && !elementsById[e.slug]) elementsById[e.slug] = e
      if (typeof e.id === 'string') {
        var at = e.id.indexOf('@')
        if (at !== -1) {
          var bare = e.id.slice(at + 1)
          if (!elementsById[bare]) elementsById[bare] = e
        }
        var hash = e.id.indexOf('#')
        if (hash !== -1) {
          var bareHash = e.id.slice(hash + 1)
          if (!elementsById[bareHash]) elementsById[bareHash] = e
        }
      }
    })

    function kuBadge(unitId) {
      var target = elementsById[unitId]
      var ref = {
        id: target && target.id ? target.id : String(unitId),
        label: (target && (target.name || target.slug)) || String(unitId),
      }
      if (target && target.concept) ref.concept = target.concept
      // The address needs the owning model: without it the badge renders a bare
      // `@slug`, which is not a parseable unit address.
      if (target && target.modelId) ref.model = target.modelId
      if (!UI || typeof UI.Ku !== 'function') return el('span', 'nn-badge', ref.label)
      try {
        return UI.Ku('element', ref, {
          doc: doc,
          onReveal: function (descriptor) {
            if (typeof opts.onReveal === 'function') opts.onReveal(descriptor)
          },
        })
      } catch {
        return el('span', 'nn-badge', ref.label)
      }
    }

    // A non-KU node still reads like a console badge: same `nn-ku` shell and
    // nature grammar, custom icon, semantic colors, but no unit affordances.
    var NON_KU_BADGE = {
      origins: { kind: 'origin', nature: 'container', home: 'domain', icon: 'database' },
      origin: { kind: 'origin', nature: 'container', home: 'domain', icon: 'database' },
      sources: { kind: 'source', nature: 'content', home: 'source', icon: 'file-text' },
      source: { kind: 'source', nature: 'content', home: 'source', icon: 'file-text' },
      changes: { kind: 'change', nature: 'container', home: 'model', icon: 'git-branch' },
      change: { kind: 'change', nature: 'container', home: 'model', icon: 'git-branch' },
      artifacts: { kind: 'artifact', nature: 'content', home: 'source', icon: 'package' },
      artifact: { kind: 'artifact', nature: 'content', home: 'source', icon: 'package' },
    }

    function similarBadge(kindKey, label, title) {
      if (UI && typeof UI.ConceptBadge === 'function') {
        return UI.ConceptBadge(kindKey, label, { title: title, doc: doc })
      }
      var spec = NON_KU_BADGE[kindKey] || NON_KU_BADGE.sources
      var badge = el('span', 'nn-ku nn-concept-badge')
      badge.setAttribute('data-ku-kind', spec.kind)
      badge.setAttribute('data-ku-nature', spec.nature)
      badge.setAttribute('data-ku-home', spec.home)
      if (title) badge.setAttribute('title', title)
      if (spec.icon && typeof nnIcons !== 'undefined' && typeof nnIcons.getSvg === 'function') {
        var iconEl = el('span', 'nn-ku-icon')
        iconEl.setAttribute('aria-hidden', 'true')
        iconEl.innerHTML = nnIcons.getSvg(spec.icon, { size: 13 })
        badge.appendChild(iconEl)
      }
      badge.appendChild(el('span', 'nn-ku-label', String(label == null ? '' : label)))
      return badge
    }

    function matchesQuery(entry) {
      if (!state.query) return true
      return entry.path.toLowerCase().indexOf(state.query) >= 0
    }

    /* ---- sidebar ---------------------------------------------------------- */

    function renderSidebar() {
      if (!sidebar) return
      sidebar.innerHTML = ''

      var search = doc.createElement('input')
      search.type = 'search'
      search.className = 'nn-input'
      search.setAttribute('placeholder', 'Filter files by path\u2026')
      search.setAttribute('aria-label', 'Filter files by path')
      search.value = state.query
      search.addEventListener('input', function () {
        state.query = String(search.value || '')
          .toLowerCase()
          .trim()
        renderSidebar()
      })
      sidebar.appendChild(search)

      var anyGroup = false
      FILES_CATEGORIES.forEach(function (cat) {
        var members = inventory.filter(function (f) {
          return f.category === cat.id && matchesQuery(f)
        })
        if (!members.length) return
        anyGroup = true
        var collapsed = state.collapsed[cat.id] === true
        var group = el('div', 'nn-category-group')
        var head = el('div', 'nn-category-header' + (collapsed ? ' collapsed' : ''))
        head.setAttribute('role', 'button')
        head.setAttribute('tabindex', '0')
        head.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
        var headMain = el('span', 'nn-category-header-main')
        var chevron = el('span', 'chevron')
        chevron.innerHTML = UI.icon(collapsed ? 'chevron-right' : 'chevron-down', 14)
        chevron.setAttribute('aria-hidden', 'true')
        headMain.appendChild(chevron)
        headMain.appendChild(el('span', null, cat.title))
        head.appendChild(headMain)
        head.appendChild(el('span', 'nn-category-badge', String(members.length)))
        function toggle() {
          state.collapsed[cat.id] = !collapsed
          renderSidebar()
        }
        head.addEventListener('click', toggle)
        head.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault()
            toggle()
          }
        })
        group.appendChild(head)

        if (!collapsed) {
          var tree = el('div', 'nn-category-tree')
          members.forEach(function (entry) {
            var row = el('div', 'nn-file-row' + (state.selected === entry.path ? ' active' : ''))
            row.setAttribute('role', 'button')
            row.setAttribute('tabindex', '0')
            row.setAttribute('data-path', entry.path)
            row.setAttribute('title', entry.path)
            var icon = el('span', 'nn-file-icon')
            icon.innerHTML = UI.icon(filesIconName(entry), 14)
            icon.setAttribute('aria-hidden', 'true')
            row.appendChild(icon)
            row.appendChild(el('span', 'nn-file-name', filesBaseName(entry.path)))
            row.appendChild(el('span', 'nn-file-size', filesFmtBytes(entry.size)))
            if (entry.uncited || (entry.sidecar && entry.sidecar.exists === false)) {
              var warn = el('span', 'nn-badge-warning', '!')
              warn.setAttribute(
                'title',
                entry.uncited ? 'Not cited by any knowledge unit or change' : 'No sidecar',
              )
              row.appendChild(warn)
            }
            function open() {
              selectFile(entry.path)
            }
            row.addEventListener('click', open)
            row.addEventListener('keydown', function (ev) {
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault()
                open()
              }
            })
            tree.appendChild(row)
          })
          group.appendChild(tree)
        }
        sidebar.appendChild(group)
      })

      if (!anyGroup) sidebar.appendChild(el('p', 'nn-files-empty', 'No files match this filter.'))
    }

    /* ---- workspace dashboard ---------------------------------------------- */

    function renderDashboard() {
      if (!detail) return
      detail.innerHTML = ''
      var dash = el('div', 'nn-files-dashboard')

      var kpis = el('div', 'nn-files-kpis')
      function kpi(label, value, sub) {
        kpis.appendChild(kpiCard(label, value, sub))
      }
      kpi('Files', String(stats.totalFiles || inventory.length), 'indexed in this workspace')
      kpi('Footprint', filesFmtBytes(stats.totalBytes || 0), 'total bytes on disk')
      kpi(
        'Source coverage',
        filesPct(stats.sourceCoverageRate),
        (stats.uncitedSourceCount || 0) + ' uncited',
      )
      kpi(
        'Sidecars',
        String(
          (stats.sidecarMissingCount || 0) +
            (stats.sidecarInvalidCount || 0) +
            (stats.sidecarMismatchCount || 0),
        ),
        'missing, invalid or stale',
      )
      dash.appendChild(kpis)

      var byCategory = stats.storageByCategory || {}
      var segments = el('div', 'nn-storage-bar')
      var legend = el('div', 'nn-storage-legend')
      var palette = ['#3b82f6', '#8b5cf6', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444']
      FILES_CATEGORIES.forEach(function (cat, i) {
        var bytes = byCategory[cat.id] || 0
        if (!bytes) return
        var pct = stats.totalBytes ? (bytes / stats.totalBytes) * 100 : 0
        var seg = el('div', 'nn-storage-segment')
        seg.style.width = pct.toFixed(2) + '%'
        seg.style.background = palette[i % palette.length]
        seg.setAttribute('title', cat.title + ': ' + filesFmtBytes(bytes))
        segments.appendChild(seg)
        var item = el('span', 'nn-storage-legend-item')
        var dot = el('span', 'nn-storage-legend-dot')
        dot.style.background = palette[i % palette.length]
        item.appendChild(dot)
        item.appendChild(el('span', null, cat.title + ' ' + filesFmtBytes(bytes)))
        legend.appendChild(item)
      })
      var storageWrap = el('div', 'nn-storage-bar-wrap')
      storageWrap.appendChild(el('h3', 'nn-files-section-title', 'Storage distribution'))
      storageWrap.appendChild(segments)
      storageWrap.appendChild(legend)
      dash.appendChild(storageWrap)

      if (origins.length) {
        var table = doc.createElement('table')
        table.className = 'nn-origins-table'
        // Origin rows are filesystem facts, not knowledge-unit references, so
        // the Ku tree guard's exemption marker applies to the whole table.
        table.setAttribute('data-ku-exempt', '1')
        var thead = doc.createElement('thead')
        var hr = doc.createElement('tr')
        ;['Origin', 'State', 'Files'].forEach(function (h) {
          hr.appendChild(el('th', null, h))
        })
        thead.appendChild(hr)
        table.appendChild(thead)
        var tbody = doc.createElement('tbody')
        origins.forEach(function (o) {
          var tr = doc.createElement('tr')
          var tdOrigin = doc.createElement('td')
          tdOrigin.appendChild(el('code', null, String(o.alias || o.id)))
          if (o.origin) tdOrigin.appendChild(el('span', null, ' ' + String(o.origin)))
          tr.appendChild(tdOrigin)
          var tdState = doc.createElement('td')
          tdState.appendChild(el('span', 'nn-origin-state-dot ' + (o.state || 'adhoc')))
          tdState.appendChild(el('span', null, ' ' + String(o.state || 'adhoc')))
          tr.appendChild(tdState)
          tr.appendChild(el('td', null, String((o.files || []).length)))
          tbody.appendChild(tr)
        })
        table.appendChild(tbody)
        var originsWrap = el('div', 'nn-files-origins')
        originsWrap.appendChild(el('h3', 'nn-files-section-title', 'Origins'))
        originsWrap.appendChild(table)
        dash.appendChild(originsWrap)
      }

      var alerts = el('div', 'nn-files-alerts')
      function alert(count, one, many) {
        if (!count) return
        var card = el('div', 'nn-integrity-alert')
        card.appendChild(el('strong', null, String(count)))
        card.appendChild(el('span', null, ' ' + (count === 1 ? one : many)))
        alerts.appendChild(card)
      }
      alert(
        stats.uncitedSourceCount,
        'source file is never cited by a knowledge unit or a change',
        'source files are never cited by a knowledge unit or a change',
      )
      alert(stats.sidecarMissingCount, 'file has no sidecar', 'files have no sidecar')
      alert(
        stats.sidecarInvalidCount,
        'sidecar has an invalid frontmatter',
        'sidecars have an invalid frontmatter',
      )
      alert(
        stats.sidecarMismatchCount,
        'sidecar digest no longer matches its file',
        'sidecar digests no longer match their file',
      )
      if (alerts.childNodes.length) {
        var alertsWrap = el('div', 'nn-files-section')
        alertsWrap.appendChild(el('h3', 'nn-files-section-title', 'Integrity signals'))
        alertsWrap.appendChild(alerts)
        dash.appendChild(alertsWrap)
      }

      detail.appendChild(dash)
    }

    /* ---- per-file detail -------------------------------------------------- */

    function renderFileDetail(entry) {
      if (!detail) return
      detail.innerHTML = ''
      var card = el('div', 'nn-file-detail-card')

      var crumb = el('div', 'nn-file-detail-breadcrumb')
      var back = doc.createElement('a')
      back.setAttribute('href', '#files')
      back.textContent = 'Workspace overview'
      back.addEventListener('click', function (ev) {
        ev.preventDefault()
        selectFile('')
      })
      crumb.appendChild(back)
      crumb.appendChild(el('span', null, ' / ' + entry.path))
      card.appendChild(crumb)

      var header = el('div', 'nn-file-detail-header')
      header.appendChild(el('h2', 'nn-file-detail-title', filesBaseName(entry.path)))
      header.appendChild(
        el('span', 'nn-badge', FILES_CATEGORY_LABEL[entry.category] || entry.category),
      )
      card.appendChild(header)
      card.appendChild(el('p', 'nn-file-detail-path', entry.path))

      var attrs = el('div', 'nn-file-attrs-grid')
      function attr(label, value, extra) {
        var cell = el('div', 'nn-file-attr')
        cell.appendChild(el('span', 'nn-file-attr-label', label))
        var val = el('span', 'nn-file-attr-value', value)
        if (extra) val.appendChild(extra)
        cell.appendChild(val)
        attrs.appendChild(cell)
      }
      attr('Size', filesFmtBytes(entry.size))
      attr('Type', String(entry.mimeType || ''))
      attr('Modified', entry.mtime ? String(entry.mtime) : '\u2014')
      var copy = doc.createElement('button')
      copy.type = 'button'
      copy.className = 'nn-hash-copy'
      copy.textContent = String(entry.sha256 || '').slice(0, 16)
      copy.setAttribute('title', 'Copy full SHA-256')
      copy.addEventListener('click', function () {
        var text = String(entry.sha256 || '')
        var view = doc.defaultView
        copyTextToClipboard(doc, text).then(function (ok) {
          if (ok) {
            copy.textContent = 'copied'
            if (view && view.setTimeout) {
              view.setTimeout(function () {
                copy.textContent = text.slice(0, 16)
              }, 1200)
            }
          }
        })
      })
      attr('SHA-256', '', copy)
      card.appendChild(attrs)

      // The derived producer of this file (issue #1534): which run and step wrote it, the
      // digest its record pinned, and whether the bytes on disk still match. A file no
      // record names says so, instead of showing an empty block a reader has to interpret.
      var derivedArtifact = derivedByPath[entry.path]
      if (derivedArtifact) {
        var prod = el('div', 'nn-file-section')
        prod.appendChild(el('h3', 'nn-files-section-title', 'Produced by'))
        prod.setAttribute('data-artifact-lineage', derivedArtifact.origin)
        var producer = derivedArtifact.produced_by
        if (producer && producer.run) {
          var runLine = el('p', 'nn-file-derived-line')
          runLine.appendChild(el('span', 'nn-file-derived-run', producer.run))
          if (producer.step) {
            runLine.appendChild(el('span', 'nn-file-derived-sep', ' \u00b7 '))
            runLine.appendChild(el('span', 'nn-file-derived-step', producer.step))
          }
          prod.appendChild(runLine)
        } else if (derivedArtifact.origin === 'change') {
          prod.appendChild(
            el('p', 'nn-file-derived-line', 'Recorded by an applied produce_artifact change.'),
          )
        } else {
          prod.appendChild(
            el(
              'p',
              'nn-file-derived-line',
              'No record names a producer for this file; record how it was produced.',
            ),
          )
        }
        if (derivedArtifact.status)
          prod.appendChild(el('p', 'nn-file-derived-status', 'Status: ' + derivedArtifact.status))
        if (derivedArtifact.recorded_hash) {
          prod.appendChild(
            el(
              'p',
              'nn-file-derived-hash',
              'Recorded digest: ' + String(derivedArtifact.recorded_hash).slice(0, 16),
            ),
          )
        }
        if (derivedArtifact.stale) {
          var stale = el('p', 'nn-file-derived-stale', 'Stale: the file changed after it was recorded.')
          stale.setAttribute('role', 'status')
          prod.appendChild(stale)
        }
        card.appendChild(prod)
      }

      if (entry.sidecar) {
        var side = el('div', 'nn-file-section')
        side.appendChild(el('h3', 'nn-files-section-title', 'Sidecar'))
        var status = el('p', 'nn-file-sidecar-status')
        if (!entry.sidecar.exists) {
          status.textContent = 'No sidecar for this file.'
        } else if (!entry.sidecar.valid) {
          status.textContent =
            'Sidecar is not valid: ' + String(entry.sidecar.error || 'unknown error')
        } else {
          status.textContent =
            'Sidecar ' +
            String(entry.sidecar.path || '') +
            (entry.sidecar.sha256Matches === false
              ? ' — digest does not match the file (stale sidecar).'
              : ' — digest matches the file.')
        }
        side.appendChild(status)
        card.appendChild(side)
      }

      var citedUnits = unitsByPath[entry.path] || []
      var citedChanges = changesByPath[entry.path] || []
      var citSection = el('div', 'nn-file-section')
      citSection.appendChild(
        el('h3', 'nn-files-section-title', 'Knowledge units (' + String(citedUnits.length) + ')'),
      )
      if (citedUnits.length) {
        var list = el('div', 'nn-lineage-units')
        citedUnits.forEach(function (uid) {
          list.appendChild(kuBadge(uid))
        })
        citSection.appendChild(list)
      } else {
        citSection.appendChild(
          el(
            'p',
            'nn-file-hint',
            citedChanges.length
              ? 'No knowledge unit cites this file directly; the changes below reference it.'
              : 'No knowledge unit cites this file, and no change uses it as evidence.',
          ),
        )
      }
      card.appendChild(citSection)

      if (citedChanges.length) {
        var changeSection = el('div', 'nn-file-section')
        changeSection.appendChild(
          el('h3', 'nn-files-section-title', 'Changes (' + String(citedChanges.length) + ')'),
        )
        var changeList = el('div', 'nn-lineage-units')
        citedChanges.forEach(function (csId) {
          changeList.appendChild(similarBadge('change', csId))
        })
        changeSection.appendChild(changeList)
        card.appendChild(changeSection)
      }

      var line = lineage[entry.path]
      if (line) {
        var tiers = el('div', 'nn-lineage-tier')
        tiers.appendChild(el('h3', 'nn-lineage-tier-title', 'Reverse lineage'))
        var chain = el('div', 'nn-lineage-units')
        ;(line.unitIds || []).forEach(function (uid) {
          chain.appendChild(kuBadge(uid))
        })
        tiers.appendChild(chain)
        if ((line.changesetIds || []).length) {
          tiers.appendChild(el('p', 'nn-lineage-sub', 'Changes: ' + line.changesetIds.join(', ')))
        }
        if ((line.sourcePaths || []).length) {
          tiers.appendChild(
            el('p', 'nn-lineage-sub', 'Original files: ' + line.sourcePaths.join(', ')),
          )
        }
        card.appendChild(tiers)
      }

      var actions = el('div', 'nn-file-actions')
      var openBtn = doc.createElement('button')
      openBtn.type = 'button'
      openBtn.className = 'nn-btn nn-btn-secondary'
      openBtn.textContent = 'Open / Preview'
      openBtn.addEventListener('click', function () {
        openPreview(entry)
      })
      actions.appendChild(openBtn)
      card.appendChild(actions)

      detail.appendChild(card)
    }

    /* ---- pipeline view ---------------------------------------------------- */

    /**
     * The one-line producer summary of a derived artifact: who produced it, and where it
     * stands. A file no record names says so instead of pretending to have a producer.
     */
    function artifactSub(a) {
      var who =
        a.produced_by && a.produced_by.run
          ? a.produced_by.run + (a.produced_by.step ? ' · ' + a.produced_by.step : '')
          : a.origin === 'change'
            ? 'recorded by a change'
            : 'unrecorded'
      return (a.status ? a.status + ' · ' : '') + who
    }

    function renderPipeline() {
      if (!pipeline) return
      pipeline.innerHTML = ''
      var sourcesStage = inventory.filter(function (f) {
        return f.category === 'source'
      })
      var artifactsStage = inventory.filter(function (f) {
        return f.category === 'artifact'
      })
      var unitSet = {}
      Object.keys(unitsByPath).forEach(function (p) {
        unitsByPath[p].forEach(function (uid) {
          unitSet[uid] = true
        })
      })
      Object.keys(lineage).forEach(function (k) {
        ;(lineage[k].unitIds || []).forEach(function (uid) {
          unitSet[uid] = true
        })
      })
      var unitIds = Object.keys(unitSet).sort()
      // Changes come from the domain's own changeset records; lineage only adds
      // the highlighting, so the column is never empty when changes exist.
      var changeRecords = Array.isArray(opts.changes) ? opts.changes : []
      var changeNode = {}
      changeRecords.forEach(function (cs) {
        var path = String((cs && cs.path) || '')
        var id = path
          .split('/')
          .pop()
          .replace(/_changes_NN\.md$/i, '')
        if (id)
          changeNode[id] = { name: (cs && cs.title) || id, sub: (cs && cs.status) || 'changeset' }
      })
      Object.keys(lineage).forEach(function (k) {
        ;(lineage[k].changesetIds || []).forEach(function (id) {
          if (!changeNode[id]) changeNode[id] = { name: id, sub: 'changeset' }
        })
      })
      var changeIds = Object.keys(changeNode).sort()

      var content = {
        origins: origins.map(function (o) {
          return {
            id: 'origin:' + o.id,
            name: o.alias || o.id,
            sub: (o.files || []).length + ' files · ' + (o.state || 'adhoc'),
          }
        }),
        sources: sourcesStage.map(function (f) {
          return {
            id: 'file:' + f.path,
            name: filesBaseName(f.path),
            sub: FILES_CATEGORY_LABEL[f.category] + ' · ' + filesFmtBytes(f.size),
          }
        }),
        changes: changeIds.map(function (id) {
          return { id: 'change:' + id, name: changeNode[id].name, sub: changeNode[id].sub }
        }),
        units: unitIds.map(function (id) {
          var target = elementsById[id]
          return {
            id: 'unit:' + id,
            unitId: id,
            name: (target && (target.name || target.slug)) || id,
            sub: 'knowledge unit',
          }
        }),
        artifacts: artifactsStage.map(function (f) {
          var derived = derivedByPath[f.path]
          // The column says who produced the file and where it stands, which is the one
          // thing a person opens this view to read. Size is the fallback for a file no
          // record names, so the column is never blank.
          return {
            id: 'file:' + f.path,
            name: filesBaseName(f.path),
            sub: derived ? artifactSub(derived) : filesFmtBytes(f.size),
            badge: derived && derived.stale ? 'stale' : '',
          }
        }),
      }

      FILES_PIPELINE_STAGES.forEach(function (stage) {
        // The Origins column exists only when something declares an origin.
        if (stage.id === 'origins' && !origins.length) return
        var col = el('div', 'nn-pipeline-stage')
        var head = el('div', 'nn-pipeline-stage-head')
        head.appendChild(el('span', null, stage.title))
        head.appendChild(el('span', 'nn-category-badge', String(content[stage.id].length)))
        col.appendChild(head)
        var nodes = el('div', 'nn-pipeline-nodes')
        content[stage.id].forEach(function (item) {
          nodes.appendChild(pipelineNode(stage.id, item))
        })
        col.appendChild(nodes)
        pipeline.appendChild(col)
      })

      // Clicking the empty area of the flow clears the pinned selection.
      pipeline.onclick = function (ev) {
        if (ev && ev.target === pipeline) clearPipelineSelection()
      }
    }

    function pipelineNode(stageId, item) {
      var node = el('div', 'nn-pipeline-node')
      node.setAttribute('data-node', item.id)
      node.setAttribute('role', 'button')
      node.setAttribute('tabindex', '0')
      node.setAttribute('aria-pressed', 'false')
      node.setAttribute('title', item.name + ' \u2014 ' + item.sub)
      // A stale artifact is marked on the node itself: the one state a person must see
      // without opening the file.
      if (item.badge === 'stale') node.setAttribute('data-artifact-stale', 'true')
      // Units use the official console badge; every other stage is not a KU and
      // gets the matching non-unit badge.
      var badge =
        stageId === 'units' && item.unitId
          ? kuBadge(item.unitId)
          : similarBadge(stageId, item.name, item.sub)
      node.appendChild(badge)
      node.addEventListener('click', function (ev) {
        // Badge affordances (kebab, actions, change pip) belong to the KU
        // framework: do not swallow them, and do not select on their click.
        var target = ev && ev.target
        if (
          target &&
          typeof target.closest === 'function' &&
          target.closest(
            '[data-ku-more], .nn-ku-more, [data-ku-action], .nn-ku-action, .nn-ku-change-pip, [data-nn-component="ku-change-pip"]',
          )
        ) {
          return
        }
        selectPipelineNode(item.id)
      })
      node.addEventListener('keydown', function (ev) {
        var key = ev && ev.key
        if (key !== 'Enter' && key !== ' ' && key !== 'Spacebar') return
        var target = ev && ev.target
        if (
          target &&
          typeof target.closest === 'function' &&
          target.closest(
            '[data-ku-more], .nn-ku-more, [data-ku-action], .nn-ku-action, .nn-ku-change-pip, [data-nn-component="ku-change-pip"]',
          )
        ) {
          return
        }
        if (ev.preventDefault) ev.preventDefault()
        selectPipelineNode(item.id)
      })
      return node
    }

    // Selection replaces the old hover trace: a click pins the node and its
    // connected chain; clicking the same node (or the empty column area) clears.
    function selectPipelineNode(nodeId) {
      state.pipelineSelected = state.pipelineSelected === nodeId ? '' : nodeId
      syncPipelineSelection()
      // A file node keeps its explorer detail in sync with the pinned node.
      var path = nodeId.indexOf('file:') === 0 ? nodeId.slice(5) : ''
      if (state.pipelineSelected && path && byPath[path]) selectFile(path)
    }

    function clearPipelineSelection() {
      state.pipelineSelected = ''
      syncPipelineSelection()
    }

    function syncPipelineSelection() {
      if (!pipeline) return
      if (state.pipelineSelected) highlight(state.pipelineSelected)
      else clearHighlight()
      var nodes = pipeline.querySelectorAll('.nn-pipeline-node')
      ;[].slice.call(nodes).forEach(function (node) {
        var on = node.getAttribute('data-node') === state.pipelineSelected
        node.classList.toggle('nn-pipeline-selected', on)
        node.setAttribute('aria-pressed', on ? 'true' : 'false')
      })
    }

    // Selection tracing: a source lights up the units that cite it, the changes
    // that use it as evidence, and the artifacts whose reverse lineage points
    // back at it. Tracing works bidirectionally from any stage (origins, sources,
    // changes, units, artifacts). Everything else dims.
    function connectedTo(nodeId) {
      var out = {}
      out[nodeId] = true

      if (nodeId.indexOf('file:') === 0) {
        var path = nodeId.slice(5)
        lightOrigins(out, path)
        var units = unitsByPath[path] || []
        units.forEach(function (uid) {
          out['unit:' + uid] = true
        })
        ;(changesByPath[path] || []).forEach(function (csId) {
          out['change:' + csId] = true
        })
        if (lineage[path]) {
          var entry = lineage[path]
          ;(entry.sourcePaths || []).forEach(function (sp) {
            out['file:' + sp] = true
            lightOrigins(out, sp)
          })
          ;(entry.unitIds || []).forEach(function (uid) {
            out['unit:' + uid] = true
          })
          ;(entry.changesetIds || []).forEach(function (csId) {
            out['change:' + csId] = true
          })
        }
        Object.keys(lineage).forEach(function (artifactPath) {
          var entry = lineage[artifactPath]
          var hit =
            (entry.sourcePaths || []).indexOf(path) >= 0 ||
            (entry.unitIds || []).some(function (uid) {
              return units.indexOf(uid) >= 0
            })
          if (hit) {
            out['file:' + artifactPath] = true
            ;(entry.changesetIds || []).forEach(function (id) {
              out['change:' + id] = true
            })
          }
        })
      } else if (nodeId.indexOf('unit:') === 0) {
        var uid = nodeId.slice(5)
        Object.keys(unitsByPath).forEach(function (p) {
          if ((unitsByPath[p] || []).indexOf(uid) >= 0) {
            out['file:' + p] = true
            lightOrigins(out, p)
            ;(changesByPath[p] || []).forEach(function (csId) {
              out['change:' + csId] = true
            })
          }
        })
        var targetEl = elementsById[uid]
        if (targetEl && Array.isArray(targetEl.history)) {
          targetEl.history.forEach(function (h) {
            if (h.batch) out['change:' + h.batch.replace(/_changes_NN$/, '')] = true
          })
        }
        Object.keys(lineage).forEach(function (artifactPath) {
          var entry = lineage[artifactPath]
          if ((entry.unitIds || []).indexOf(uid) >= 0) {
            out['file:' + artifactPath] = true
            ;(entry.changesetIds || []).forEach(function (id) {
              out['change:' + id] = true
            })
          }
        })
      } else if (nodeId.indexOf('change:') === 0) {
        var csId = nodeId.slice(7)
        Object.keys(changesByPath).forEach(function (p) {
          if ((changesByPath[p] || []).indexOf(csId) >= 0) {
            out['file:' + p] = true
            lightOrigins(out, p)
            ;(unitsByPath[p] || []).forEach(function (uid) {
              out['unit:' + uid] = true
            })
          }
        })
        Object.keys(lineage).forEach(function (artifactPath) {
          var entry = lineage[artifactPath]
          if ((entry.changesetIds || []).indexOf(csId) >= 0) {
            out['file:' + artifactPath] = true
          }
        })
      } else if (nodeId.indexOf('origin:') === 0) {
        var originId = nodeId.slice(7)
        inventory.forEach(function (f) {
          if ((originIdsByPath[f.path] || []).indexOf(originId) >= 0) {
            out['file:' + f.path] = true
            ;(unitsByPath[f.path] || []).forEach(function (uid) {
              out['unit:' + uid] = true
            })
            ;(changesByPath[f.path] || []).forEach(function (csId) {
              out['change:' + csId] = true
            })
          }
        })
      }

      return out
    }

    function highlight(nodeId) {
      var keep = connectedTo(nodeId)
      var nodes = pipeline.querySelectorAll('.nn-pipeline-node')
      ;[].slice.call(nodes).forEach(function (node) {
        var id = node.getAttribute('data-node')
        var isSelected = id === nodeId
        var isConnected = !!keep[id]
        node.classList.toggle('nn-pipeline-highlight', isSelected)
        node.classList.toggle('nn-pipeline-connected', isConnected && !isSelected)
        node.classList.toggle('dimmed', !isConnected)
        if (isSelected) {
          node.style.order = '-2'
        } else if (isConnected) {
          node.style.order = '-1'
        } else {
          node.style.order = '0'
        }
      })
      // Reset scroll to top on all stages so elevated items are immediately visible
      var cols = pipeline.querySelectorAll('.nn-pipeline-nodes')
      ;[].slice.call(cols).forEach(function (col) {
        col.scrollTop = 0
      })
    }

    function clearHighlight() {
      var nodes = pipeline.querySelectorAll('.nn-pipeline-node')
      ;[].slice.call(nodes).forEach(function (node) {
        node.classList.remove('dimmed')
        node.classList.remove('nn-pipeline-highlight')
        node.classList.remove('nn-pipeline-connected')
        node.style.order = ''
      })
    }

    /* ---- preview dialog --------------------------------------------------- */

    function openPreview(entry) {
      if (!dialog) return
      var title = doc.getElementById('nn-file-preview-title')
      var badge = doc.getElementById('nn-file-preview-badge')
      var size = doc.getElementById('nn-file-preview-size')
      var body = doc.getElementById('nn-file-preview-body')
      if (title) title.textContent = filesBaseName(entry.path)
      if (badge) badge.textContent = FILES_CATEGORY_LABEL[entry.category] || entry.category
      if (size) size.textContent = filesFmtBytes(entry.size)
      if (!body) return
      body.innerHTML = ''

      var mime = String(entry.mimeType || '')
      var truncated = entry.snippetTruncated === true
      if (typeof entry.snippet === 'string' && mime.indexOf('image/') !== 0) {
        var pre = el('pre', 'nn-file-preview-code')
        var code = doc.createElement('code')
        // textContent: file content is never parsed as markup (XSS invariant).
        code.textContent = entry.snippet
        pre.appendChild(code)
        body.appendChild(pre)
        if (truncated) {
          body.appendChild(
            el(
              'p',
              'nn-file-preview-note',
              'Preview truncated. The complete file stays in the workspace.',
            ),
          )
        }
      } else {
        var card = el('div', 'nn-file-binary-card')
        card.appendChild(el('p', null, 'This file is not inlined in the console payload.'))
        card.appendChild(el('p', 'nn-file-attr-value', 'SHA-256: ' + String(entry.sha256 || '')))
        card.appendChild(el('p', 'nn-file-attr-value', 'Workspace path: ' + entry.path))
        body.appendChild(card)
      }

      var copyBtn = doc.getElementById('nn-file-preview-copy')
      if (copyBtn) {
        copyBtn.onclick = function () {
          if (typeof entry.snippet === 'string') {
            copyTextToClipboard(doc, entry.snippet)
          }
        }
      }
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', 'open')
    }

    function closePreview() {
      if (!dialog) return
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }

    if (dialog && !dialog.getAttribute('data-nn-bound')) {
      dialog.setAttribute('data-nn-bound', '1')
      var closeBtn = doc.getElementById('nn-file-preview-close')
      var dismissBtn = doc.getElementById('nn-file-preview-dismiss')
      if (closeBtn) closeBtn.addEventListener('click', closePreview)
      if (dismissBtn) dismissBtn.addEventListener('click', closePreview)
      dialog.addEventListener('click', function (ev) {
        if (ev.target === dialog) closePreview()
      })
    }

    /* ---- state ------------------------------------------------------------ */

    function setMode(mode) {
      state.mode = mode === 'pipeline' ? 'pipeline' : 'explorer'
      if (explorerBtn) explorerBtn.classList.toggle('active', state.mode === 'explorer')
      if (pipelineBtn) pipelineBtn.classList.toggle('active', state.mode === 'pipeline')
      if (split) split.style.display = state.mode === 'explorer' ? 'flex' : 'none'
      if (pipeline) pipeline.style.display = state.mode === 'pipeline' ? 'flex' : 'none'
      if (statPill) {
        statPill.textContent =
          state.mode === 'explorer'
            ? String(inventory.length) + ' files'
            : String(FILES_PIPELINE_STAGES.length) + ' stages'
      }
    }

    function selectFile(path) {
      state.selected = path && byPath[path] ? path : ''
      if (customHost && typeof opts.onPath === 'function') opts.onPath(state.selected)
      if (state.selected) {
        renderFileDetail(byPath[state.selected])
        if (!customHost) {
          try {
            if (doc.location) doc.location.hash = buildViewHash('files', parseViewHash(doc.location.hash).q, doc.location.hash, { path: state.selected })
          } catch {
            /* file:// may refuse hash writes */
          }
        }
      } else {
        renderDashboard()
        if (!customHost) {
          try {
            if (doc.location) doc.location.hash = buildViewHash('files', parseViewHash(doc.location.hash).q, doc.location.hash, { path: '' })
          } catch {
            /* ignore */
          }
        }
      }
      renderSidebar()
    }

    if (explorerBtn)
      explorerBtn.addEventListener('click', function () {
        setMode('explorer')
      })
    if (pipelineBtn)
      pipelineBtn.addEventListener('click', function () {
        setMode('pipeline')
      })

    renderSidebar()
    renderDashboard()
    renderPipeline()
    setMode('explorer')

    // Deep link: #files&path=<encoded workspace path>
    function hashPath() {
      return parseViewHash(doc.location ? doc.location.hash : '').path || ''
    }

    var onHashPath = function () {
      var wanted = hashPath()
      if (wanted && byPath[wanted]) {
        if (wanted !== state.selected) selectFile(wanted)
        return
      }
      if (!wanted && state.selected && /^#files(?![&\w])/.test(String(doc.location.hash || ''))) {
        selectFile('')
      }
    }
    if (doc.defaultView) doc.defaultView.addEventListener('nn:hashchange', onHashPath)

    var initial = hashPath()
    if (initial && byPath[initial]) selectFile(initial)
  }

  // One Changes tab: Unsent on top (the only change signal a model view carries),
  // the applied history below. The history reads the payload `changes` collection.
  function renderReviewTab(doc, state, config, onRefresh, container) {
    var host =
      container ||
      (doc && typeof doc.getElementById === 'function' ? doc.getElementById('nn-tab-review') : null)
    var inDialog = !!container
    if (!host) return
    host.innerHTML = ''

    var drafts = state && state.store ? state.store.drafts() : []
    var changes = state && Array.isArray(state.changes) ? state.changes : []
    var byId = elementsByIdOf(state)
    var root = el(
      'div',
      inDialog ? 'nn-review-tab-content' : 'nn-review-tab-content p-6 max-w-5xl mx-auto',
    )
    if (!root) return

    var head = el(
      'section',
      'nn-review-head flex justify-between items-center mb-6 pb-4 border-b border-base-200',
    )
    if (head) {
      var titleWrap = el('div')
      if (!inDialog)
        titleWrap.appendChild(el('h2', 'text-2xl font-bold tracking-tight', UI.COPY.changes))
      var count = el(
        'p',
        'nn-review-count text-sm opacity-70 mt-1',
        drafts.length + (drafts.length === 1 ? ' pending change' : ' pending changes'),
      )
      if (count) titleWrap.appendChild(count)
      var staleCount = drafts.filter(function (d) {
        return Review.isTargetChanged(d, byId) && !Review.isAlreadyApplied(d, byId)
      }).length
      if (staleCount > 0) {
        var staleNote = el(
          'p',
          'nn-review-stale text-sm mt-1',
          staleCount +
            (staleCount === 1 ? ' unsent change targets' : ' unsent changes target') +
            ' an element that changed since it was written: review before exporting.',
        )
        if (staleNote) {
          staleNote.setAttribute('data-nn', 'stale-drafts')
          staleNote.style.color = '#b45309'
          titleWrap.appendChild(staleNote)
        }
      }
      head.appendChild(titleWrap)

      if (drafts.length > 0 && !inDialog) {
        var exportBtn = el(
          'button',
          'nn-btn nn-tab-export-btn btn btn-primary btn-sm flex items-center gap-2 shadow-sm',
          'Export changes',
        )
        if (exportBtn) {
          exportBtn.setAttribute('type', 'button')
          if (typeof nnIcons !== 'undefined' && typeof nnIcons.getSvg === 'function') {
            exportBtn.innerHTML =
              nnIcons.getSvg('download', { size: 14 }) + '<span>Export changes</span>'
          }
          exportBtn.addEventListener('click', function () {
            openExportModal(doc, state)
          })
          head.appendChild(exportBtn)
        }
      }
      root.appendChild(head)
    }

    function goTo(rawElementId) {
      if (inDialog) {
        var dialog = host.closest('dialog')
        if (dialog && typeof dialog.close === 'function') dialog.close()
        else if (dialog) dialog.removeAttribute('open')
      }
      var elRec = findElementForTarget(state && state.elements, rawElementId)
      focusElementCard(doc, elRec ? elRec.id : rawElementId)
    }

    // Revert an applied update_field: one unsent change on the same element and
    // field, from the current value back to the change's `from` (or a clear).
    function revertChange(entry) {
      if (!state || !state.store || !entry) return
      var elRec = findElementForTarget(state.elements, entry.target)
      var field = entry.field || targetFieldOf(entry.target)
      if (!elRec || !field) return
      var current =
        field === 'name'
          ? elRec.name
          : field === 'description'
            ? elRec.description
            : elRec.fields
              ? elRec.fields[field]
              : undefined
      var draft = {
        element_id: elRec.id,
        concept: elRec.concept,
        element: elRec.name,
        kind: 'correction',
        field: field,
        original: current,
        proposed: entry.from != null ? entry.from : '',
        base_hash: elRec.hash,
      }
      // A domain element's id is already `<model>@<slug>`: hand the store its parts so
      // the draft's address matches the unit exactly, as saveDraft does.
      if (elRec.modelId && elRec.slug) {
        draft.knowledge_id = elRec.modelId
        draft.element_slug = elRec.slug
      }
      state.store.addDraft(draft)
      if (typeof onRefresh === 'function') onRefresh()
    }

    function openSource(source) {
      openSourceCitation(doc, source)
    }

    var unsent = el('section', 'nn-changes-unsent mb-8')
    if (unsent) {
      unsent.appendChild(el('h3', 'text-lg font-semibold mb-2', UI.COPY.unsent))
      if (drafts.length > 0) {
        var banner = el('div', 'nn-changes-banner alert alert-info text-sm mb-3', UI.COPY.banner)
        if (banner) {
          banner.setAttribute('data-nn', 'publication-banner')
          unsent.appendChild(banner)
        }
        unsent.appendChild(
          UI.DraftList(
            { drafts: drafts, byId: byId },
            {
              doc: doc,
              titleOf: function (d) {
                return stepRequestLabel(state, d)
              },
              isTargetChanged: Review.isTargetChanged,
              onDelete: function (id) {
                if (state && state.store) state.store.removeDraft(id)
                if (typeof onRefresh === 'function') onRefresh()
              },
              onGoTo: goTo,
              onCitation: openSource,
              userOf: userNamed,
              renderAvatar: renderAvatar,
            },
          ),
        )
      } else {
        var note = el('p', 'nn-changes-banner-note text-sm opacity-70 mb-3', UI.COPY.bannerShort)
        if (note) note.setAttribute('data-nn', 'publication-note')
        unsent.appendChild(note)
        unsent.appendChild(
          el(
            'div',
            'empty-state nn-review-empty text-sm p-4 rounded-lg',
            'No unsent changes. Edit an element to record one.',
          ),
        )
      }
      root.appendChild(unsent)
    }

    // The dialog lists what is about to be copied; the applied history is the Changes tab's.
    var applied = inDialog ? null : el('section', 'nn-changes-applied')
    if (applied) {
      applied.appendChild(el('h3', 'text-lg font-semibold mb-2', UI.COPY.applied))
      var history = UI.ChangeHistory(
        { changes: changes, byId: byId },
        { doc: doc, onGoTo: goTo, onRevert: revertChange, onCitation: openSource, userOf: userNamed, renderAvatar: renderAvatar },
      )
      if (history && history.children.length > 0) {
        applied.appendChild(history)
      } else {
        applied.appendChild(
          el(
            'div',
            'empty-state nn-review-empty text-sm p-4 rounded-lg',
            'No applied changes yet.',
          ),
        )
      }
      root.appendChild(applied)
    }

    host.appendChild(root)
  }

  function focusElementCard(doc, elementId) {
    if (!doc || !elementId) return
    // A scoped console has no explorer to focus a card in.
    if (doc.documentElement && doc.documentElement.hasAttribute('data-nn-scope')) return
    // 1. Open the Navigator on the element: its canonical address is the one link form.
    var tabsNav = doc.getElementById('nn-view-tabs')
    if (tabsNav) {
      var navigatorBtn = tabsNav.querySelector('.nn-view-tab[data-tab="navigator"]')
      var openTab = navigatorBtn || tabsNav.querySelector('.nn-view-tab')
      if (openTab && typeof openTab.click === 'function') openTab.click()
    }
    var state = doc.__nnConsoleState
    var target = findElementForTarget(state && state.elements, elementId)
    var win = doc.defaultView
    if (navigatorBtn && target && !doc.getElementById('el-' + String(target.id)) && win) {
      var address = canonicalElementAddress(
        target,
        consoleMeta && (consoleMeta.modelId || consoleMeta.model),
      )
      if (address) {
        win.location.hash = '#' + address
        if (typeof win.dispatchEvent === 'function' && typeof win.HashChangeEvent === 'function') {
          win.dispatchEvent(new win.HashChangeEvent('hashchange'))
        }
      }
    }
    // 2. Find card by id (cards carry the `el-` prefixed domId, matching `#el-` hrefs)
    var card = doc.getElementById('el-' + String(elementId))
    // The card can sit in a page the progressive render window has not mounted yet:
    // mount that one page first, then focus and scroll it. A card the current view
    // does not carry at all leaves the DOM untouched (stale link, wrong view).
    if (!card) {
      var content = doc.getElementById('nn-content')
      var cardWindow = content && content.__nnCardWindow
      if (
        cardWindow &&
        typeof cardWindow.revealElement === 'function' &&
        cardWindow.revealElement(elementId)
      ) {
        card = doc.getElementById('el-' + String(elementId))
      }
    }
    if (card) {
      if (typeof card.setOpen === 'function' && card.getAttribute('data-open') === 'false') {
        card.setOpen(true)
      }
      if (typeof card.scrollIntoView === 'function') {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      card.classList.add('nn-highlight')
      setTimeout(function () {
        card.classList.remove('nn-highlight')
      }, 2500)
    }
  }

  // Build a name->element lookup used by the reference-popup need so field
  // values that match an element name render as pills (opens a detail dialog).
  function buildRefsByName(elements) {
    var refs = {}
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (e && e.name) refs[e.name] = e
    })
    return refs
  }

  function renderRefDialog(doc, element) {
    if (!doc || !element) return
    var dialog = doc.getElementById('nn-ref-dialog')
    if (!dialog || typeof dialog.showModal !== 'function') return
    dialog.innerHTML = ''
    var head = el('div', 'nn-ref-head')
    var h = el('h2', null, String(element.name || 'Element'))
    var close = el('button', 'nn-ref-close', '×')
    if (close) {
      close.setAttribute('type', 'button')
      close.setAttribute('aria-label', 'Close')
      close.addEventListener('click', function () {
        if (typeof dialog.close === 'function') dialog.close()
      })
    }
    if (head && h) head.appendChild(h)
    if (head && close) head.appendChild(close)
    var body = el('div', 'nn-ref-body')
    var refModel = element.modelId || ''
    var tag =
      UI && typeof UI.Ku === 'function'
        ? UI.Ku(
            'section',
            {
              model: refModel,
              concept: element.concept || 'Element',
              label: String(element.concept || 'Element'),
            },
            { doc: doc },
          )
        : el('span', 'nn-ref-tag', String(element.concept || 'Element'))
    if (body && tag) body.appendChild(tag)
    if (body && element.description) {
      var p = el('p', 'nn-ref-desc', element.description)
      if (p) body.appendChild(p)
    }
    if (body && isObject(element.fields)) {
      var dl = el('dl', 'nn-ref-fields')
      Object.keys(element.fields).forEach(function (k) {
        if (!dl || k === 'sources' || k === 'source') return
        var dt = el('dt', null, null)
        if (UI && typeof UI.Ku === 'function') {
          dt.appendChild(
            UI.Ku(
              'field',
              { family: refModel, model: refModel, concept: element.concept, name: k, label: k },
              { doc: doc },
            ),
          )
        } else {
          dt.textContent = k
        }
        var dd = el('dd', null, null)
        if (UI && typeof UI.Ku === 'function') {
          dd.appendChild(
            UI.Ku(
              'value',
              { model: refModel, element: element.id, field: k, label: String(element.fields[k]) },
              { doc: doc },
            ),
          )
        } else {
          dd.textContent = String(element.fields[k])
        }
        dl.appendChild(dt)
        dl.appendChild(dd)
      })
      if (dl.children.length) body.appendChild(dl)
    }
    dialog.appendChild(head)
    dialog.appendChild(body)
    dialog.showModal()
  }

  // ---- Media preview (lightbox) --------------------------------------------
  // The editor has a NodeMedia gallery with a lightbox; the console only showed
  // an inline thumbnail. Collect the image fields of an element and open them in
  // one dialog with prev/next, using the native <dialog> element.

  var IMAGE_REF_RE = /\.(png|jpe?g|gif|webp|svg|avif|bmp)(?:[?#]|$)/i

  function isImageRefValue(v) {
    if (typeof v !== 'string') return false
    var s = v.trim().toLowerCase()
    if (!s) return false
    if (s.indexOf('data:image/') === 0 || s.indexOf('blob:') === 0) return true
    return IMAGE_REF_RE.test(s)
  }

  // The image thumbnail and the image fields of a card open the media lightbox.
  function wireCardMedia(doc, card, element, hexColor) {
    var mediaItems = collectMediaItems(element)
    var thumbEl = card.querySelector('.nn-card-thumb')
    if (thumbEl && thumbEl.classList && thumbEl.classList.contains('nn-card-thumb--concept')) {
      thumbEl.style.color = hexColor
      thumbEl.style.borderColor =
        'color-mix(in srgb, ' + hexColor + ' 38%, var(--nn-border, #e5e5e5))'
      thumbEl.style.backgroundColor = 'color-mix(in srgb, ' + hexColor + ' 12%, #ffffff)'
    }
    if (mediaItems.length && thumbEl && thumbEl.tagName === 'IMG') {
      thumbEl.classList.add('nn-card-thumb--zoom')
      thumbEl.setAttribute('role', 'button')
      thumbEl.setAttribute('tabindex', '0')
      thumbEl.setAttribute('title', 'View media preview')
      thumbEl.setAttribute('aria-label', 'View media preview')
      thumbEl.addEventListener('click', function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation()
        renderMediaDialog(doc, mediaItems, 0)
      })
      thumbEl.addEventListener('keydown', function (ev) {
        if (ev && (ev.key === 'Enter' || ev.key === ' ')) {
          if (ev.preventDefault) ev.preventDefault()
          renderMediaDialog(doc, mediaItems, 0)
        }
      })
    }
    if (mediaItems.length) {
      card.addEventListener('click', function (ev) {
        var t = ev && ev.target
        if (t && typeof t.closest === 'function') {
          var fImg = t.closest('.nn-field-image')
          if (fImg) {
            if (ev.stopPropagation) ev.stopPropagation()
            renderMediaDialog(doc, mediaItems, 0)
          }
        }
      })
    }
  }

  function collectMediaItems(element) {
    var items = []
    var fields = element && isObject(element.fields) ? element.fields : {}
    Object.keys(fields).forEach(function (name) {
      var val = fields[name]
      var list = Array.isArray(val) ? val : [val]
      list.forEach(function (v) {
        if (isImageRefValue(v)) items.push({ name: name, value: String(v) })
      })
    })
    return items
  }

  function renderMediaDialog(doc, items, start) {
    if (!doc || !Array.isArray(items) || !items.length) return
    var dialog = doc.getElementById('nn-media-dialog')
    if (!dialog) {
      dialog = doc.createElement('dialog')
      dialog.id = 'nn-media-dialog'
      dialog.setAttribute('aria-label', 'Media preview')
      if (doc.body) doc.body.appendChild(dialog)
    }
    var index = typeof start === 'number' && start >= 0 && start < items.length ? start : 0

    function render() {
      dialog.innerHTML = ''
      var item = items[index] || { name: '', value: '' }
      var head = el('div', 'nn-ref-head')
      var h = el('h2', null, item.name || 'Media')
      var close = el('button', 'nn-ref-close', '×')
      if (close) {
        close.setAttribute('type', 'button')
        close.setAttribute('aria-label', 'Close')
        close.addEventListener('click', function () {
          if (typeof dialog.close === 'function') dialog.close()
        })
      }
      if (head && h) head.appendChild(h)
      if (head && close) head.appendChild(close)

      var body = el('div', 'nn-media-body')
      var img = doc.createElement('img')
      var rawSrc = String(item.value || '')
      var normMatch = rawSrc
        .replace(/\\/g, '/')
        .match(/^.+?\/((?:sources|kNNowledge|assets|evidence)\/.+)$/)
      img.setAttribute('src', normMatch ? normMatch[1] : rawSrc)
      img.setAttribute('alt', item.name || '')
      img.className = 'nn-media-image'
      img.addEventListener('error', function () {
        var cur = img.getAttribute('src') || ''
        var relMatch = !img.getAttribute('data-retried') && cur.match(/^.+?(\bsources\/.+)$/)
        if (relMatch) {
          img.setAttribute('data-retried', '1')
          img.setAttribute('src', relMatch[1])
        }
      })
      if (body) body.appendChild(img)

      var bar = el('div', 'nn-media-bar')
      if (items.length > 1 && bar) {
        var prev = el('button', 'nn-media-nav', '‹')
        prev.setAttribute('type', 'button')
        prev.setAttribute('aria-label', 'Previous media')
        if (index === 0) prev.setAttribute('disabled', 'disabled')
        prev.addEventListener('click', function () {
          if (index > 0) {
            index -= 1
            render()
          }
        })
        var counter = el('span', 'nn-media-count', index + 1 + ' / ' + items.length)
        var next = el('button', 'nn-media-nav', '›')
        next.setAttribute('type', 'button')
        next.setAttribute('aria-label', 'Next media')
        if (index === items.length - 1) next.setAttribute('disabled', 'disabled')
        next.addEventListener('click', function () {
          if (index < items.length - 1) {
            index += 1
            render()
          }
        })
        bar.appendChild(prev)
        bar.appendChild(counter)
        bar.appendChild(next)
      }
      var dl = doc.createElement('a')
      dl.className = 'nn-media-download'
      dl.setAttribute('href', item.value)
      dl.setAttribute('download', '')
      dl.textContent = 'Open / download'
      if (bar) bar.appendChild(dl)
      if (body) body.appendChild(bar)

      dialog.appendChild(head)
      dialog.appendChild(body)
    }

    if (!dialog.__innfoMediaKeys) {
      dialog.__innfoMediaKeys = true
      dialog.addEventListener('keydown', function (e) {
        if (!e) return
        if (e.key === 'ArrowLeft' && index > 0) {
          index -= 1
          render()
        } else if (e.key === 'ArrowRight' && index < items.length - 1) {
          index += 1
          render()
        }
      })
    }
    render()
    try {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', 'open')
    } catch {
      dialog.setAttribute('open', 'open')
    }
  }

  // Read-only field-detail dialog, opened by double-clicking a table cell
  // (parity with the editor's FieldDetailModal). Renders the full value with the
  // type-aware FieldValue renderer.
  function renderFieldDetailDialog(doc, field) {
    if (!doc || !field) return
    var dialog = doc.getElementById('nn-field-dialog')
    if (!dialog) {
      dialog = doc.createElement('dialog')
      dialog.id = 'nn-field-dialog'
      dialog.setAttribute('aria-label', 'Field detail')
      if (doc.body) doc.body.appendChild(dialog)
    }
    dialog.innerHTML = ''
    var head = el('div', 'nn-ref-head')
    var h = el('h2', null, String(field.name || 'Field'))
    var close = el('button', 'nn-ref-close', '×')
    if (close) {
      close.setAttribute('type', 'button')
      close.setAttribute('aria-label', 'Close')
      close.addEventListener('click', function () {
        if (typeof dialog.close === 'function') dialog.close()
      })
    }
    if (head && h) head.appendChild(h)
    if (head && close) head.appendChild(close)
    var body = el('div', 'nn-field-detail-body')
    if (field.elementName)
      body.appendChild(el('p', 'nn-field-detail-meta', String(field.elementName)))
    var valueNode =
      UI && typeof UI.FieldValue === 'function'
        ? UI.FieldValue({ value: field.value, type: field.type, name: field.name }, { doc: doc })
        : null
    if (UI && typeof UI.Ku === 'function' && field.model && field.element) {
      var detailUnit = UI.Ku(
        'value',
        {
          model: field.model,
          element: field.element,
          field: field.name,
          label: displayCellText(field.value),
          vtype: field.type,
        },
        { doc: doc, valueNode: valueNode || undefined },
      )
      body.appendChild(detailUnit)
    } else if (valueNode) {
      body.appendChild(valueNode)
    } else {
      var textVal = displayCellText(field.value)
      body.appendChild(el('pre', 'nn-field-detail-value', textVal !== '' ? textVal : '(empty)'))
    }
    dialog.appendChild(head)
    dialog.appendChild(body)
    try {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', 'open')
    } catch {
      dialog.setAttribute('open', 'open')
    }
  }

  // Lightweight metamodel map: concepts as circular nodes, matrices as edges.
  // Hand-built SVG (no Mermaid dependency) so it ships inside the single-file,
  // offline console bundle.
  function metamodelConceptNames(schema, elements) {
    if (schema && Array.isArray(schema.concepts) && schema.concepts.length) {
      return schema.concepts
        .map(function (c) {
          return typeof c === 'string' ? c : c && c.name
        })
        .filter(Boolean)
    }
    var seen = {}
    var out = []
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (e && e.concept && !seen[e.concept]) {
        seen[e.concept] = true
        out.push(e.concept)
      }
    })
    return out
  }

  // ---- Summary tab: the domaiNN at a glance -------------------------------------

  function fieldHasValue(value) {
    if (value === null || value === undefined) return false
    if (typeof value === 'string') return value.trim() !== ''
    if (Array.isArray(value)) return value.length > 0
    return true
  }

  function pct(part, whole) {
    return whole > 0 ? Math.round((part / whole) * 100) : 0
  }

  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : many)
  }

  // Declared vs filled fields over a set of elements. A field counts as declared
  // when the schema lists it for the element's concept.
  function fieldFill(elements, schema) {
    var declared = {}
    ;(schema && Array.isArray(schema.fields) ? schema.fields : []).forEach(function (f) {
      if (!f || !f.concept || !f.name) return
      ;(declared[f.concept] = declared[f.concept] || []).push(f.name)
    })
    var total = 0
    var filled = 0
    elements.forEach(function (e) {
      var names = declared[e.concept] || []
      var values = (e && e.fields) || {}
      total += names.length
      names.forEach(function (n) {
        if (fieldHasValue(values[n])) filled++
      })
    })
    return { total: total, filled: filled }
  }

  // A concept name that opens Knowledge filtered by that concept.
  function conceptLink(doc, concept, label) {
    var a = el('a', 'nn-concept-link', label || concept)
    a.setAttribute('href', '#explorer')
    a.setAttribute('data-concept', concept)
    a.addEventListener('click', function (event) {
      if (event && event.preventDefault) event.preventDefault()
      revealInKnowledge(doc, formatFacetToken('concept', concept))
    })
    return a
  }

  // A concept as the console's own concept badge: clicking its name opens the concept
  // window (the badge's details panel, the same one its ⋮ opens).
  function conceptBadge(doc, modelId, concept, schema) {
    var holder = el('span', 'nn-summary-concept-ref')
    holder.setAttribute('data-concept', concept)
    var meta = conceptMetaOf(schema && schema.concepts, concept)
    var isBlueprint = modelId && modelId.startsWith('specs/')
    var kind = isBlueprint ? 'concept' : 'section'
    var ref = isBlueprint
      ? {
          family: modelId.slice(6),
          concept: concept,
          label: concept,
          index: meta.index,
          color: meta.color,
        }
      : { model: modelId, concept: concept, label: concept, index: meta.index, color: meta.color }
    var badge = UI.Ku(kind, ref, { doc: doc })
    holder.appendChild(badge)
    var unit = holder.querySelector('.nn-ku')
    if (unit) {
      unit.style.cursor = 'pointer'
      unit.addEventListener('click', function () {
        openConceptWindow(holder)
      })
    }
    return holder
  }

  function openConceptWindow(holder) {
    var more = holder && holder.querySelector('[data-ku-more]')
    if (more && typeof more.click === 'function') more.click()
  }

  // Helper to determine the scoped console file path for an instance model
  function scopedConsoleHref(m) {
    var stem = ''
    if (m.filePath) {
      stem = m.filePath
        .replace(/\\/g, '/')
        .split('/')
        .pop()
        .replace(/\.[^/.]+$/, '')
        .replace(/_NN$/, '')
      if (m.family && stem.endsWith('_' + m.family)) {
        stem = stem.slice(0, -(m.family.length + 1))
      }
    }
    if (!stem && m.storage && m.storage.slug) {
      stem = m.storage.slug
    }
    if (!stem && m.id) {
      stem = m.id.split('/').pop()
    }
    return 'artifacts/' + stem + '_console/' + stem + '_console.html'
  }

  function rootElementOf(m, elements) {
    var mId = m.id
    var rootConcept = m.storage && m.storage.concept
    var rootSlug = m.storage && m.storage.slug
    for (var i = 0; i < elements.length; i++) {
      var el = elements[i]
      if (el && el.modelId === mId) {
        if (rootConcept && el.concept === rootConcept) return el
        if (rootSlug && el.slug === rootSlug) return el
      }
    }
    for (var j = 0; j < elements.length; j++) {
      if (elements[j] && elements[j].modelId === mId) return elements[j]
    }
    return null
  }

  function queuedAcceptDraftFor(doc, modelId) {
    var st = (doc && doc.__nnConsoleState) || activeState
    var drafts = st && st.store && typeof st.store.drafts === 'function' ? st.store.drafts() : []
    var want = String(modelId || '')
    for (var i = 0; i < drafts.length; i++) {
      var d = drafts[i]
      if (
        d &&
        d.kind === 'accept_warnings' &&
        String(d.target || d.knowledge_id || '') === want
      ) {
        return d
      }
    }
    return null
  }

  function openAcceptWarningsModal(doc, meta, item) {
    if (!doc || !doc.body || !item) return
    var st = (doc && doc.__nnConsoleState) || activeState
    if (!st || !st.store || typeof st.store.addDraft !== 'function') return
    var prev = doc.getElementById('nn-accept-warnings-modal')
    if (prev && prev.parentNode) prev.parentNode.removeChild(prev)

    var dialog = el('dialog', 'nn-export-modal nn-accept-warnings-modal')
    dialog.id = 'nn-accept-warnings-modal'
    dialog.setAttribute('aria-modal', 'true')
    var content = el('div', 'nn-modal-content')
    var header = el('div', 'nn-modal-header')
    header.appendChild(el('h2', '', 'Accept lineage warnings — ' + (item.title || item.id)))
    var closeBtn = el('button', 'nn-modal-close', '×')
    closeBtn.setAttribute('type', 'button')
    closeBtn.setAttribute('aria-label', 'Close')
    header.appendChild(closeBtn)
    content.appendChild(header)

    var body = el('div', 'nn-modal-body')
    body.appendChild(
      el(
        'p',
        'text-sm opacity-80 mb-3',
        'Records an accept_warnings change for "' +
          item.id +
          '". Only existing counts are acknowledged; any growth re-surfaces as a live warning.',
      ),
    )
    var existing = queuedAcceptDraftFor(doc, item.id)
    var selected = {}
    var codeList = Object.keys((item && item.codes) || {})
    codeList.forEach(function (c) {
      selected[c] = existing && Array.isArray(existing.codes) ? existing.codes.indexOf(c) !== -1 : true
    })

    var codesWrap = el('div', 'nn-accept-codes mb-3')
    codeList.forEach(function (code) {
      var label = el('label', 'nn-accept-code-item flex items-center gap-2 mb-1')
      var cb = el('input')
      cb.setAttribute('type', 'checkbox')
      cb.setAttribute('value', code)
      cb.checked = !!selected[code]
      cb.addEventListener('change', function () {
        selected[code] = cb.checked
      })
      label.appendChild(cb)
      label.appendChild(
        doc.createTextNode(code + ' (' + String(item.codes[code] || 0) + ')'),
      )
      codesWrap.appendChild(label)
    })
    body.appendChild(codesWrap)

    var reasonLabel = el('label', 'block text-sm font-semibold mb-1', 'Reason (notes)')
    reasonLabel.setAttribute('for', 'nn-accept-reason')
    body.appendChild(reasonLabel)
    var reasonInput = el('textarea', 'nn-accept-reason w-full')
    reasonInput.id = 'nn-accept-reason'
    reasonInput.setAttribute('rows', '3')
    reasonInput.setAttribute(
      'placeholder',
      'e.g. Imported historical model; content reviewed and accepted.',
    )
    reasonInput.value =
      (existing && (existing.notes || existing.comment)) ||
      'Reviewed lineage warnings in console; accepted at current snapshot.'
    body.appendChild(reasonInput)

    var errorEl = el('p', 'nn-accept-error text-sm mt-2')
    errorEl.style.color = '#b91c1c'
    errorEl.style.display = 'none'
    body.appendChild(errorEl)
    content.appendChild(body)

    var footer = el('div', 'nn-modal-footer flex justify-end gap-2')
    var cancelBtn = el('button', 'nn-btn btn btn-ghost btn-sm', 'Cancel')
    cancelBtn.setAttribute('type', 'button')
    var confirmBtn = el('button', 'nn-btn btn btn-primary btn-sm', 'Record acceptance')
    confirmBtn.setAttribute('type', 'button')
    confirmBtn.setAttribute('data-nn-action', 'confirm-accept-warnings')
    footer.appendChild(cancelBtn)
    footer.appendChild(confirmBtn)
    content.appendChild(footer)
    dialog.appendChild(content)
    doc.body.appendChild(dialog)

    function closeDialog() {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close()
      if (dialog.parentNode) dialog.parentNode.removeChild(dialog)
    }
    closeBtn.addEventListener('click', closeDialog)
    cancelBtn.addEventListener('click', closeDialog)
    confirmBtn.addEventListener('click', function () {
      var chosen = codeList.filter(function (c) {
        return !!selected[c]
      })
      var notes = String(reasonInput.value || '').trim()
      if (chosen.length === 0) {
        errorEl.textContent = 'Select at least one warning code.'
        errorEl.style.display = 'block'
        return
      }
      if (!notes) {
        errorEl.textContent = 'Enter a reason explaining the acceptance.'
        errorEl.style.display = 'block'
        return
      }
      st.store.addDraft({
        kind: 'accept_warnings',
        target: item.id,
        knowledge_id: item.id,
        codes: chosen,
        notes: notes,
      })
      closeDialog()
      if (typeof st.onDraftsChanged === 'function') st.onDraftsChanged()
      var ctrl = st.controller || null
      if (ctrl && typeof ctrl.refresh === 'function') ctrl.refresh()
      renderSummaryView(doc, st.model, st.schema, meta)
    })

    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', 'open')
  }

  function renderInstanceRow(doc, m, elements, schema, meta) {
    var row = el('div', 'nn-summary-instance-row')
    row.setAttribute('data-model', m.id)
    var ownCount = elements.filter(function (e) {
      return e.modelId === m.id
    }).length
    var rootEl = rootElementOf(m, elements)
    var status =
      rootEl && (rootEl.status || (rootEl.fields && (rootEl.fields.status || rootEl.fields.state)))

    var idCol = el('div', 'nn-summary-instance-id-col')
    var code = el('code', 'nn-summary-instance-id', m.id)
    idCol.appendChild(code)
    if (m.title && m.title !== m.id && m.title !== (m.storage && m.storage.slug)) {
      idCol.appendChild(el('span', 'nn-summary-instance-title', m.title))
    }
    row.appendChild(idCol)

    var metaCol = el('div', 'nn-summary-instance-meta-col')
    metaCol.appendChild(
      el('span', 'nn-summary-instance-elements', plural(ownCount, 'element', 'elements')),
    )
    if (status) {
      var statusBadge = el('span', 'nn-summary-instance-status', String(status))
      statusBadge.setAttribute('data-status', String(status).toLowerCase())
      metaCol.appendChild(statusBadge)
    }
    if (m.storage && m.storage.placement === 'PLACEMENT_MISMATCH') {
      var placementWarn = el('span', 'nn-summary-instance-warning-badge', 'PLACEMENT_MISMATCH')
      metaCol.appendChild(placementWarn)
    }
    if (m.lineageWarnings && m.lineageWarnings.total > 0) {
      var lwBadge = el(
        'span',
        'nn-summary-instance-warning-badge nn-lineage-badge',
        String(m.lineageWarnings.total) +
          (m.lineageWarnings.total === 1 ? ' lineage warning' : ' lineage warnings'),
      )
      metaCol.appendChild(lwBadge)
    }
    row.appendChild(metaCol)

    var actionsCol = el('div', 'nn-summary-instance-actions')
    if (m.lineageWarnings && m.lineageWarnings.total > 0) {
      var queuedInst = queuedAcceptDraftFor(doc, m.id)
      var acceptInstBtn = el(
        'button',
        'nn-summary-instance-open nn-accept-warnings-btn',
        queuedInst ? 'Acceptance queued' : 'Accept warnings',
      )
      acceptInstBtn.setAttribute('type', 'button')
      acceptInstBtn.setAttribute('data-nn-action', 'accept-warnings')
      acceptInstBtn.setAttribute('data-model-id', m.id)
      acceptInstBtn.addEventListener('click', function () {
        openAcceptWarningsModal(doc, meta, {
          id: m.id,
          title: m.title || m.id,
          codes: m.lineageWarnings.codes || {},
        })
      })
      actionsCol.appendChild(acceptInstBtn)
    }
    var openBtn = el('button', 'nn-summary-instance-open', 'Knowledge')
    openBtn.setAttribute('type', 'button')
    openBtn.setAttribute('title', 'Open in Knowledge')
    openBtn.addEventListener('click', function () {
      revealInKnowledge(doc, formatFacetToken('model', m.id))
    })
    actionsCol.appendChild(openBtn)

    var consoleLink = el('a', 'nn-summary-instance-link', 'Console')
    consoleLink.setAttribute('href', scopedConsoleHref(m))
    consoleLink.setAttribute('title', 'Open scoped console')
    actionsCol.appendChild(consoleLink)
    row.appendChild(actionsCol)

    return row
  }

  // Each model card: title, bluepriNNt, size, completeness and a stacked bar of its
  // elements by concept (CSS segments; the card still reads without them).
  function renderSummaryModelCard(doc, m, elements, schema, meta) {
    var own = elements.filter(function (e) {
      return e.modelId === m.id
    })
    var byConcept = {}
    own.forEach(function (e) {
      byConcept[e.concept] = (byConcept[e.concept] || 0) + 1
    })
    var concepts = Object.keys(byConcept)
    var fill = fieldFill(own, schema)
    var card = el('article', 'nn-summary-model')
    card.setAttribute('data-model', m.id)
    var head = el('header', 'nn-summary-model-head')
    head.appendChild(el('h3', 'nn-summary-model-title', m.title || m.id))
    head.appendChild(el('span', 'nn-summary-model-blueprint', m.blueprint || ''))
    card.appendChild(head)

    var holdsDistributed = (m.conceptNames || []).some(function (cName) {
      var cDef = ((schema && schema.concepts) || []).find(function (c) {
        return c && c.name === cName
      })
      return (
        cDef &&
        cDef.storage &&
        (cDef.storage === 'distributed' || cDef.storage.mode === 'distributed')
      )
    })
    var isMixed = (m.storage && m.storage.problem === 'mixed') || holdsDistributed
    if (isMixed) {
      var warnBox = el('div', 'nn-summary-model-warning')
      warnBox.appendChild(el('span', 'nn-warning-icon', '⚠'))
      warnBox.appendChild(el('span', 'nn-summary-warning-text', 'Holds distributed elements (mixed storage)'))
      card.appendChild(warnBox)
    }
    if (m.lineageWarnings && m.lineageWarnings.total > 0) {
      var lineageWarnBox = el('div', 'nn-summary-model-warning nn-summary-lineage-warning')
      lineageWarnBox.appendChild(el('span', 'nn-warning-icon', '⚠'))
      lineageWarnBox.appendChild(
        el(
          'span',
          'nn-summary-warning-text',
          String(m.lineageWarnings.total) +
            (m.lineageWarnings.total === 1 ? ' lineage warning' : ' lineage warnings'),
        ),
      )
      var queuedCard = queuedAcceptDraftFor(doc, m.id)
      var acceptCardBtn = el(
        'button',
        'nn-summary-instance-open nn-accept-warnings-btn nn-summary-warning-action',
        queuedCard ? 'Acceptance queued' : 'Accept warnings',
      )
      acceptCardBtn.setAttribute('type', 'button')
      acceptCardBtn.setAttribute('data-nn-action', 'accept-warnings')
      acceptCardBtn.setAttribute('data-model-id', m.id)
      acceptCardBtn.addEventListener('click', function () {
        openAcceptWarningsModal(doc, meta, {
          id: m.id,
          title: m.title || m.id,
          codes: m.lineageWarnings.codes || {},
        })
      })
      lineageWarnBox.appendChild(acceptCardBtn)
      card.appendChild(lineageWarnBox)
    }

    card.appendChild(
      el(
        'p',
        'nn-summary-model-stats',
        plural(own.length, 'element', 'elements') +
          ' · ' +
          plural(concepts.length, 'concept', 'concepts') +
          ' · ' +
          pct(fill.filled, fill.total) +
          '% fields filled',
      ),
    )
    var chartHost = el('div', 'nn-summary-model-chart')
    card.appendChild(chartHost)
    // Every concept the model's bluepriNNt declares, the empty ones too, then any
    // concept that only appears in the data.
    var listed = (Array.isArray(m.declaredConcepts) ? m.declaredConcepts.slice() : []).filter(
      function (c, i, all) {
        return all.indexOf(c) === i
      },
    )
    concepts.forEach(function (c) {
      if (listed.indexOf(c) < 0) listed.push(c)
    })
    var legend = el('ul', 'nn-summary-model-legend')
    listed.forEach(function (c) {
      var li = el('li')
      li.setAttribute('data-concept', c)
      var dot = el('span', 'nn-summary-dot')
      dot.style.background = conceptMetaOf(schema && schema.concepts, c).hexColor
      li.appendChild(dot)
      li.appendChild(conceptBadge(doc, m.id, c, schema))
      li.appendChild(el('span', 'nn-summary-count', String(byConcept[c] || 0)))
      legend.appendChild(li)
    })
    card.appendChild(legend)
    var open = el('button', 'nn-summary-model-open', 'Open in Knowledge')
    open.setAttribute('type', 'button')
    open.addEventListener('click', function () {
      revealInKnowledge(doc, formatFacetToken('model', m.id))
    })
    card.appendChild(open)
    if (concepts.length && own.length) {
      chartHost.innerHTML = ''
      var barWrap = el('div', 'nn-summary-bar-track')
      barWrap.style.display = 'flex'
      barWrap.style.height = '18px'
      barWrap.style.borderRadius = '4px'
      barWrap.style.overflow = 'hidden'
      barWrap.style.margin = '4px 0'
      concepts.forEach(function (c) {
        var count = byConcept[c] || 0
        if (!count) return
        var pct = (count / own.length) * 100
        var seg = el('span', 'nn-summary-bar-seg')
        seg.style.width = pct + '%'
        seg.style.height = '100%'
        seg.style.background = conceptMetaOf(schema && schema.concepts, c).hexColor
        seg.style.cursor = 'pointer'
        seg.setAttribute('title', c + ': ' + count)
        seg.setAttribute('data-concept', c)
        seg.addEventListener('click', function () {
          var row = legend.querySelector('li[data-concept="' + String(c).replace(/"/g, '') + '"]')
          openConceptWindow(row)
        })
        barWrap.appendChild(seg)
      })
      chartHost.appendChild(barWrap)
    }
    return card
  }

  function renderSummaryView(doc, model, schema, meta) {
    // Only into the panel of the built-in tab: a panel with this id that some other
    // shell or view owns is left alone.
    if (!summaryModels(meta).length) return
    var host = doc.getElementById('nn-tab-domain')
    if (!host) return
    host.innerHTML = ''
    var models = summaryModels(meta)
    // Elements counts domain content. A derived document — the changes ledger, a procedure
    // catalog — is scaffolding the exporter fabricates, so counting its elements makes the
    // number follow the change history instead of the model (#948).
    var derivedModelIds = {}
    models.forEach(function (m) {
      if (m && m.ownership === 'derived') derivedModelIds[String(m.id)] = true
    })
    var allElements = model && Array.isArray(model.elements) ? model.elements : []
    var elements = allElements.filter(function (e) {
      return e && e.modelId !== 'changes' && !derivedModelIds[String(e.modelId)]
    })
    var derivedElements = allElements.length - elements.length
    var conceptNames = metamodelConceptNames(schema, elements)
    var changes = model && Array.isArray(model.changes) ? model.changes : []
    var pending = changes.filter(function (c) {
      return c && c.status === 'proposed'
    }).length
    var fill = fieldFill(elements, schema)
    var domain = (meta && meta.domain) || {}

    // One classification for every view. A derived catalog (procedures, sources, the changes
    // ledger) is scaffolding, so it is a record and never a "model" a person authored; an
    // instance collection is content; a run is a record too, even though it is distributed.
    // Before this the overview counted 29 models where 10 are content, and 11 instances
    // where 5 are. The same split the Navigator uses, so the numbers finally agree.
    var split = classifyModels(models)
    var records = split.records
    var instanceModels = records.concat(split.collections)
    var compactModels = split.content

    // Distributed concepts declared in schema or present on instance models
    var schemaConcepts = schema && Array.isArray(schema.concepts) ? schema.concepts : []
    var declaredDistributed = schemaConcepts.filter(function (c) {
      return c && c.storage && (c.storage === 'distributed' || c.storage.mode === 'distributed')
    })
    var distConceptByName = {}
    declaredDistributed.forEach(function (c) {
      distConceptByName[c.name] = c
    })
    instanceModels.forEach(function (m) {
      var cName = m.storage && m.storage.concept
      if (cName && !distConceptByName[cName]) {
        distConceptByName[cName] = { name: cName, storage: { mode: 'distributed' } }
      }
    })
    var allDistConceptNames = Object.keys(distConceptByName)

    // A group title is a concept, so it is the concept badge. It sits inside a <summary>, so a
    // click on it opens the concept and must not also fold the group.
    function groupConceptBadge(cName) {
      var holder = el('span', 'nn-summary-group-title')
      holder.appendChild(conceptBadge(doc, conceptHome(cName), cName, schema))
      holder.addEventListener('click', function (ev) {
        ev.preventDefault()
      })
      return holder
    }

    // The model a concept belongs to, for its badge address: compact models first,
    // then the bluepriNNt that declares it. A concept has no owning instance.
    function conceptHome(c) {
      for (var i = 0; i < compactModels.length; i++) {
        var mm = compactModels[i]
        if ((mm.conceptNames || []).indexOf(c) >= 0) return mm.id
      }
      for (var j = 0; j < compactModels.length; j++) {
        var mm2 = compactModels[j]
        if ((mm2.declaredConcepts || []).indexOf(c) >= 0) return mm2.id
      }
      var cObj = schemaConcepts.find(function (x) {
        return (
          x &&
          (x.name === c || String(x.name || '').toLowerCase() === String(c || '').toLowerCase())
        )
      })
      if (cObj && cObj.declaredBy && (cObj.declaredBy.family || cObj.declaredBy.name)) {
        return 'specs/' + (cObj.declaredBy.family || cObj.declaredBy.name)
      }
      return (meta && (meta.modelId || meta.model)) || ''
    }

    var root = el('div', 'nn-summary')
    if (domain.title) root.appendChild(el('h2', 'nn-summary-title', domain.title))

    var kpis = el('div', 'nn-files-kpis nn-summary-kpis')
    kpis.appendChild(kpiCard('Models', String(compactModels.length), 'structural documents'))

    var instanceCounts = {}
    instanceModels.forEach(function (m) {
      var c = (m.storage && m.storage.concept) || 'Unknown'
      instanceCounts[c] = (instanceCounts[c] || 0) + 1
    })
    var instanceSubParts = []
    allDistConceptNames.forEach(function (cName) {
      if (instanceCounts[cName]) {
        instanceSubParts.push(cName + ' ' + instanceCounts[cName])
      }
    })
    Object.keys(instanceCounts).forEach(function (c) {
      if (allDistConceptNames.indexOf(c) === -1) {
        instanceSubParts.push(c + ' ' + instanceCounts[c])
      }
    })
    var instanceSub = instanceSubParts.length ? instanceSubParts.join(' · ') : '0 instances'
    kpis.appendChild(kpiCard('Instances', String(instanceModels.length), instanceSub))

    kpis.appendChild(kpiCard('Concepts', String(conceptNames.length), 'types of card'))
    kpis.appendChild(
      kpiCard(
        'Elements',
        String(elements.length),
        derivedElements > 0 ? derivedElements + ' in derived documents' : 'cards of content models',
      ),
    )
    kpis.appendChild(
      kpiCard('Sources', String(Number(domain.sourceCount) || 0), 'documents the models cite'),
    )
    kpis.appendChild(kpiCard('Pending changes', String(pending), 'proposed, not yet applied'))
    kpis.appendChild(
      kpiCard(
        'Fields filled',
        pct(fill.filled, fill.total) + '%',
        fill.filled + ' of ' + fill.total,
      ),
    )
    root.appendChild(kpis)

    // What to look at: the gaps a newcomer should know about, each a link.
    var hints = []
    var counts = {}
    elements.forEach(function (e) {
      counts[e.concept] = (counts[e.concept] || 0) + 1
    })
    var empty = conceptNames.filter(function (c) {
      return !counts[c]
    })
    if (empty.length === 1) hints.push({ concepts: empty, text: ' has no elements yet.' })
    else if (empty.length > 1) hints.push({ concepts: empty, text: ' have no elements yet.' })
    conceptNames.forEach(function (c) {
      if (!counts[c]) return
      var f = fieldFill(
        elements.filter(function (e) {
          return e.concept === c
        }),
        schema,
      )
      var p = pct(f.filled, f.total)
      if (f.total > 0 && p < 50)
        hints.push({ concepts: [c], text: ': only ' + p + '% of its fields are filled.' })
    })
    if (pending)
      hints.push({ text: plural(pending, 'change is', 'changes are') + ' waiting for review.' })
    if (hints.length) {
      var attention = el('section', 'nn-summary-attention')
      attention.appendChild(el('h3', null, 'What to look at'))
      var list = el('ul')
      hints.forEach(function (h) {
        var li = el('li')
        ;(h.concepts || []).forEach(function (c, i) {
          if (i) li.appendChild(doc.createTextNode(i === h.concepts.length - 1 ? ' and ' : ', '))
          li.appendChild(conceptBadge(doc, conceptHome(c), c, schema))
        })
        li.appendChild(doc.createTextNode(h.text))
        list.appendChild(li)
      })
      attention.appendChild(list)
      root.appendChild(attention)
    }

    // Two sections when distributed concepts or instance models exist, single section when none or scoped
    var isScoped =
      meta &&
      meta.consoleScope &&
      Array.isArray(meta.consoleScope.models) &&
      meta.consoleScope.models.length > 0
    var hasDistributedSection =
      (allDistConceptNames.length > 0 || instanceModels.length > 0) && !isScoped

    if (!hasDistributedSection) {
      // Single group shows no sections
      if (compactModels.length > 0) {
        root.appendChild(el('h3', 'nn-summary-section', 'Models'))
        var grid = el('div', 'nn-summary-models')
        root.appendChild(grid)
        compactModels.forEach(function (m) {
          grid.appendChild(renderSummaryModelCard(doc, m, elements, schema))
        })
      } else if (instanceModels.length > 0) {
        var instContainer = el('div', 'nn-summary-instances')
        root.appendChild(instContainer)
        instanceModels.forEach(function (m) {
          instContainer.appendChild(renderInstanceRow(doc, m, elements, schema))
        })
      }
    } else {
      // Section 1: MODELS
      if (compactModels.length > 0) {
        var modelsHead = el('div', 'nn-summary-section-head')
        modelsHead.appendChild(el('h3', 'nn-summary-section', 'Models'))
        modelsHead.appendChild(
          el(
            'span',
            'nn-summary-section-meta',
            plural(compactModels.length, 'structural document', 'structural documents'),
          ),
        )
        root.appendChild(modelsHead)
        var compactGrid = el('div', 'nn-summary-models')
        root.appendChild(compactGrid)
        compactModels.forEach(function (m) {
          compactGrid.appendChild(renderSummaryModelCard(doc, m, elements, schema, meta))
        })
      }

      // Section 2: INSTANCE MODELS
      var instHead = el('div', 'nn-summary-section-head')
      instHead.appendChild(el('h3', 'nn-summary-section', 'Instance Models'))
      instHead.appendChild(
        el(
          'span',
          'nn-summary-section-meta',
          plural(instanceModels.length, 'document', 'documents') +
            ' · ' +
            plural(allDistConceptNames.length, 'distributed concept', 'distributed concepts'),
        ),
      )
      root.appendChild(instHead)

      var instHost = el('div', 'nn-summary-instances')
      root.appendChild(instHost)

      // Unplaced detection
      var parentInstanceIds = new Set(
        instanceModels.map(function (m) {
          return m.id
        }),
      )
      instanceModels.forEach(function (m) {
        if (m.storage && m.storage.slug) parentInstanceIds.add(m.storage.slug)
      })

      function checkUnplaced(m) {
        if (!m.storage || m.storage.kind !== 'instance') return false
        if (m.storage.placement === 'PLACEMENT_MISMATCH') return true
        var cDef = distConceptByName[m.storage.concept]
        if (cDef && cDef.storage && cDef.storage.container) {
          if (!m.storage.container || !parentInstanceIds.has(m.storage.container)) return true
        }
        return false
      }

      var unplaced = instanceModels.filter(checkUnplaced)
      var placed = instanceModels.filter(function (m) {
        return !checkUnplaced(m)
      })

      // Hierarchy: Root concepts (no container)
      var rootConcepts = allDistConceptNames.filter(function (cName) {
        var cDef = distConceptByName[cName]
        return !(cDef && cDef.storage && cDef.storage.container)
      })

      rootConcepts.forEach(function (rcName) {
        var rcDef = distConceptByName[rcName]
        var rcInstances = placed.filter(function (m) {
          return m.storage && m.storage.concept === rcName
        })
        var bpName =
          (rcDef && rcDef.declaredBy && (rcDef.declaredBy.name || rcDef.declaredBy.family)) ||
          (rcInstances[0] && rcInstances[0].blueprint) ||
          ''

        var group = el('details', 'nn-summary-instance-group')
        if (rcInstances.length > 0) group.setAttribute('open', '')

        var summary = el('summary', 'nn-summary-instance-group-head')
        summary.appendChild(groupConceptBadge(rcName))
        summary.appendChild(
          el('span', 'nn-summary-group-count', plural(rcInstances.length, 'instance', 'instances')),
        )
        if (bpName) summary.appendChild(el('span', 'nn-summary-group-blueprint', bpName))
        group.appendChild(summary)

        rcInstances.forEach(function (inst) {
          var box = el('div', 'nn-summary-instance-box')
          box.appendChild(renderInstanceRow(doc, inst, elements, schema, meta))

          // Check for child concepts nested under this concept
          allDistConceptNames.forEach(function (childCName) {
            var childDef = distConceptByName[childCName]
            if (childDef && childDef.storage && childDef.storage.container === rcName) {
              var childInstances = placed.filter(function (cm) {
                return (
                  cm.storage &&
                  cm.storage.concept === childCName &&
                  (cm.storage.container === inst.id ||
                    cm.storage.container === (inst.storage && inst.storage.slug))
                )
              })
              if (childInstances.length > 0) {
                var childGroup = el(
                  'details',
                  'nn-summary-instance-group nn-summary-instance-group--nested',
                )
                childGroup.setAttribute('open', '')
                var childSummary = el('summary', 'nn-summary-instance-group-head')
                childSummary.appendChild(groupConceptBadge(childCName))
                childSummary.appendChild(
                  el('span', 'nn-summary-group-container', 'container: ' + rcName),
                )
                childSummary.appendChild(
                  el(
                    'span',
                    'nn-summary-group-count',
                    plural(childInstances.length, 'instance', 'instances'),
                  ),
                )
                childGroup.appendChild(childSummary)
                childInstances.forEach(function (cInst) {
                  childGroup.appendChild(renderInstanceRow(doc, cInst, elements, schema, meta))
                })
                box.appendChild(childGroup)
              }
            }
          })
          group.appendChild(box)
        })

        instHost.appendChild(group)
      })

      // Unplaced instances group with a warning
      if (unplaced.length > 0) {
        var warnGroup = el(
          'details',
          'nn-summary-instance-group nn-summary-instance-group--warning',
        )
        warnGroup.setAttribute('open', '')
        var warnSummary = el('summary', 'nn-summary-instance-group-head')
        warnSummary.appendChild(el('span', 'nn-summary-group-warning-icon', '⚠'))
        warnSummary.appendChild(el('span', 'nn-summary-group-title', 'Unplaced instances'))
        warnSummary.appendChild(
          el('span', 'nn-summary-group-count', plural(unplaced.length, 'instance', 'instances')),
        )
        warnGroup.appendChild(warnSummary)
        unplaced.forEach(function (uInst) {
          warnGroup.appendChild(renderInstanceRow(doc, uInst, elements, schema, meta))
        })
        instHost.appendChild(warnGroup)
      }
    }

    // Blueprint procedures: the first page a person sees after installing a blueprint must
    // name the procedures that tell them how to start. The exporter aggregates the model's
    // parent_spec catalog here (schema.procedures), so they exist even before any run or
    // procedure graph does.
    var bpProcedures = (Array.isArray(schema && schema.procedures) ? schema.procedures : []).filter(
      function (p) {
        return p && p.status !== 'shadowed'
      },
    )
    if (bpProcedures.length) {
      var bpSection = el('section', 'nn-summary-procedures')
      bpSection.setAttribute('data-nn-summary-procedures', '')
      bpSection.appendChild(el('h3', 'nn-summary-section', 'Blueprint procedures'))
      var bpList = el('ul', 'nn-summary-procedure-list')
      bpProcedures
        .slice()
        .sort(function (a, b) {
          var aGuide = a.guide || a.id === 'usage'
          var bGuide = b.guide || b.id === 'usage'
          if (aGuide === bGuide) return 0
          return aGuide ? -1 : 1
        })
        .forEach(function (p) {
          var li = el('li', 'nn-summary-procedure')
          li.setAttribute('data-procedure-id', p.id || '')
          li.appendChild(el('span', 'nn-summary-procedure-name', p.name || p.id || p.path || ''))
          if (p.path) li.appendChild(el('code', 'nn-summary-procedure-path', p.path))
          var by = String(p.source || '')
          if (by.indexOf('bluepriNNt:') === 0) by = by.slice('bluepriNNt:'.length)
          if (by) li.appendChild(el('span', 'nn-summary-procedure-source', by))
          bpList.appendChild(li)
        })
      bpSection.appendChild(bpList)
      root.appendChild(bpSection)
    }

    host.appendChild(root)
  }

  // ---- Versions tab: which bluepriNNts, whether they are current, what is installed ----

  var VERSION_STATUS = {
    current: ['Up to date', 'ok'],
    'upgrade-available': ['Update available', 'warn'],
    ahead: ['Newer than the catalog', 'info'],
    unlisted: ['Not in the cogNNitive catalog', 'info'],
    unpinned: ['No version pinned', 'warn'],
    unknown: ['Not checked (catalog unavailable)', 'muted'],
  }

  function versionStatusLabel(row) {
    var entry = VERSION_STATUS[row.status] || VERSION_STATUS.unknown
    var gap = row.status === 'upgrade-available' && row.gap ? ' (' + row.gap + ')' : ''
    return { text: entry[0] + gap, tone: entry[1] }
  }

  function versionOrigin(row) {
    if (row.status === 'unlisted') return 'Local bluepriNNt'
    if (row.status === 'unknown' || row.status === 'unpinned') return '—'
    return 'Published by cogNNitive'
  }

  // The iNNfo spec files spell a version V_0-6-1; every release number is 0.6.1.
  // Shown one way in the tab, the stored value is untouched.
  var VERSION_COLUMNS = { Version: 1, Pinned: 1, Latest: 1 }
  function versionText(raw) {
    var m = /^V_(\d+)-(\d+)-(\d+)$/.exec(String(raw))
    return m ? m[1] + '.' + m[2] + '.' + m[3] : String(raw)
  }

  function versionsTable(cls, headers, rows) {
    var table = el('table', 'nn-versions-table ' + cls)
    // Software versions, not kNNowledge: no cell is an addressable unit.
    table.setAttribute('data-ku-exempt', '1')
    var thead = el('thead')
    var htr = el('tr')
    headers.forEach(function (h) {
      htr.appendChild(el('th', null, h))
    })
    thead.appendChild(htr)
    table.appendChild(thead)
    var tbody = el('tbody')
    rows.forEach(function (cells) {
      var tr = el('tr')
      cells.forEach(function (cell, i) {
        if (cell && cell.nodeType) {
          var td = el('td')
          td.appendChild(cell)
          tr.appendChild(td)
        } else {
          var text = cell == null || cell === '' ? '—' : String(cell)
          if (VERSION_COLUMNS[headers[i]]) text = versionText(text)
          tr.appendChild(el('td', null, text))
        }
      })
      tbody.appendChild(tr)
    })
    table.appendChild(tbody)
    return table
  }

  var INSTALL_SCOPE_TEXT = {
    domain: "This domaiNN's own installation (.agents/bootstrap-state.json in the domaiNN).",
    user: 'The installation of the user who exported this console (~/.agents/bootstrap-state.json).',
    file: 'The installation record given at export time.',
  }


  // ---- Users tab: who curates this domaiNN and how to add them ---------------------
  // Users are ordinary kNNowledge elements of the core `users` bluepriNNt (concept
  // `User`: slug = username, name = display name, role, avatar, steward_of). An empty
  // tab explains the model and hands over a prompt to paste into the AI, because the
  // console does not create users by itself.
  var USERS_ADD_PROMPT =
    'Create the users of this domaiNN as a kNNowledge document of the users bluepriNNt ' +
    '(one User element per person, slug = username). For each user set role ' +
    '(admin or member), steward_of (the document ids, model@element addresses or ' +
    'blueprint:<name> they curate) and, optionally, a domaiNN-relative avatar path to a ' +
    'PNG, JPEG, GIF or WebP image of at most 48 KB. Use the nn-innfo skill and the ' +
    'users blueprint spec; do not edit the console or the tokens by hand.'

  function renderUsersView(doc, meta, model, elements, options) {
    var host = doc.getElementById('nn-tab-users')
    if (!host) return
    host.innerHTML = ''
    var root = el('div', 'nn-users-view')
    var users = usersOf(Array.isArray(elements) ? elements : [])
    if (!users.length) {
      var empty = el('section', 'nn-users-empty')
      empty.appendChild(el('h3', null, 'No users yet'))
      empty.appendChild(
        el(
          'p',
          'nn-users-hint',
          'A domaiNN declares its users as ordinary kNNowledge: one User element per person in a ' +
            'document of the core users bluepriNNt. The console uses them for the reviewer identity, ' +
            'attribution on changes and runs, avatars, stewardship and the My content filter. ' +
            'Users are declarative only: they grant and enforce nothing.',
        ),
      )
      var how = el('ul', 'nn-users-how')
      ;[
        'Add a document of the users bluepriNNt to this domaiNN (kNNNowledge/users_NN.md) with one User element per person.',
        'Each User takes a slug (the username), a display name, an optional role (admin or member) and steward_of: the parts of the domaiNN it curates.',
        'An avatar is optional: a domaiNN-relative path to a small PNG, JPEG, GIF or WebP image (at most 48 KB). Without one the card shows the User icon.',
        'Export the console again to see the users here and pick one in the top bar.',
      ].forEach(function (line) {
        how.appendChild(el('li', null, line))
      })
      empty.appendChild(how)
      empty.appendChild(
        el(
          'p',
          'nn-users-hint',
          'Ask the AI to create them for you. Paste this prompt into your AI session:',
        ),
      )
      var pre = el('pre', 'nn-users-prompt', USERS_ADD_PROMPT)
      pre.setAttribute('data-nn', 'users-prompt')
      empty.appendChild(pre)
      root.appendChild(empty)
      host.appendChild(root)
      return
    }
    root.appendChild(
      el('p', 'nn-users-hint', users.length + (users.length === 1 ? ' user' : ' users') + ' in this domaiNN.'),
    )
    var listedUsers = {}
    users.forEach(function (user) {
      listedUsers[user.username] = true
    })
    var userElements = (Array.isArray(elements) ? elements : []).filter(function (element) {
      var username = String((element && (element.slug || element.id)) || '').trim()
      return element && element.concept === 'User' && listedUsers[username]
    })
    var modelId = String((userElements[0] && userElements[0].modelId) || '')
    var sheets = el('div', 'nn-users-sheets')
    root.appendChild(sheets)
    var userOptions = options || {}
    mountElementCards(
      doc,
      userElements,
      userOptions.drafts || [],
      userOptions.refs,
      userOptions.concepts || [],
      userOptions.schema || {},
      userOptions.incomingById || {},
      null,
      userOptions.actions,
      modelId,
      userOptions.referenceIndex,
      userOptions.sortState || { key: '', dir: 'asc' },
      { target: sheets, universe: userElements, query: '', scopeConcepts: ['User'] },
    )
    host.appendChild(root)
  }

  function renderVersionsView(doc, meta) {
    if (!(meta && meta.versions && typeof meta.versions === 'object')) return
    var host = doc.getElementById('nn-tab-versions')
    if (!host) return
    host.innerHTML = ''
    var versions = (meta && meta.versions) || {}
    var root = el('div', 'nn-versions')
    var checked = meta && meta.generated ? String(meta.generated).slice(0, 10) : ''
    root.appendChild(
      el(
        'p',
        'nn-versions-checked',
        (checked ? 'Checked on ' + checked + ', when this console was exported. ' : '') +
          'The console never goes online: export it again to refresh these versions.',
      ),
    )

    var bp = el('section', 'nn-versions-section nn-versions-blueprints')
    bp.appendChild(el('h3', null, 'BluepriNNts used by this domaiNN'))
    bp.appendChild(
      el(
        'p',
        'nn-versions-hint',
        'Each model follows a bluepriNNt. "Pinned" is the version the model declares; "Latest" is the newest one cogNNitive publishes.',
      ),
    )
    var blueprints = Array.isArray(versions.blueprints) ? versions.blueprints : []
    var titleById = {}
    ;(meta && Array.isArray(meta.models) ? meta.models : []).forEach(function (m) {
      if (m && m.id) titleById[m.id] = m.title || m.id
    })
    bp.appendChild(
      versionsTable(
        'nn-versions-blueprints-table',
        ['BluepriNNt', 'Used by', 'Pinned', 'Latest', 'Status', 'Origin'],
        blueprints.map(function (row) {
          var label = versionStatusLabel(row)
          var badge = el('span', 'nn-versions-status nn-versions-status--' + label.tone, label.text)
          var usedBy = (row.models || []).map(function (id) {
            return titleById[id] || id
          })
          return [row.name, usedBy.join(', '), row.pinned, row.adopted, badge, versionOrigin(row)]
        }),
      ),
    )
    if (versions.catalog === 'unavailable') {
      bp.appendChild(
        el(
          'p',
          'nn-versions-hint',
          'The bluepriNNt catalog could not be read at export time, so no version was checked.',
        ),
      )
    }
    if (
      blueprints.some(function (row) {
        return row.status === 'upgrade-available'
      })
    ) {
      bp.appendChild(
        el(
          'p',
          'nn-versions-hint',
          'To move a model to a newer bluepriNNt, use the nn-update skill.',
        ),
      )
    }
    root.appendChild(bp)

    var inst = el('section', 'nn-versions-section nn-versions-installation')
    inst.appendChild(el('h3', null, 'Installed cogNNitive'))
    var record = versions.installation
    if (record && Array.isArray(record.components) && record.components.length) {
      inst.appendChild(el('p', 'nn-versions-hint', INSTALL_SCOPE_TEXT[record.scope] || ''))
      inst.appendChild(
        versionsTable(
          'nn-versions-installation-table',
          ['Component', 'Name', 'Version', 'Updated'],
          record.components.map(function (c) {
            return [c.kind, c.name, c.version, c.updatedAt]
          }),
        ),
      )
    } else {
      inst.appendChild(
        el(
          'p',
          'nn-versions-hint',
          'No installation record was found when this console was exported.',
        ),
      )
    }
    var check = el('p', 'nn-versions-hint')
    check.appendChild(
      doc.createTextNode(
        'Newer skills, MCP server and console versions cannot be checked offline. Run ',
      ),
    )
    check.appendChild(el('code', null, 'node skills-manager.js status'))
    check.appendChild(doc.createTextNode(' to compare with the latest cogNNitive release.'))
    inst.appendChild(check)
    root.appendChild(inst)

    var about = el('section', 'nn-versions-section nn-versions-about')
    about.appendChild(el('h3', null, 'About this domaiNN'))
    about.innerHTML += vocabularyLegendHtml() + upgradeContractNoteHtml()
    root.appendChild(about)
    host.appendChild(root)
  }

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

  // Citation detail dialog (Console Citation Icons / Tanda C). Reuses the
  // nn-ref-dialog markup/classes so no second stylesheet is needed. Unlike
  // renderRefDialog, it creates #nn-citation-dialog and appends it to
  // <body> when the shell does not already declare it, so old shells (built
  // before this change) still work once the runtime is updated.
  // The summary carries no source content, so the dialog shows where a citation points
  // (path, anchor) and a copy-prompt that sends the agent to read it. `subject` names the
  // element the citation belongs to; an entry's own `changeId` names the change.
  function citationPrompt(entry, subject) {
    var anchor = entry.anchor ? ' at anchor "' + entry.anchor + '"' : ''
    var owner = entry.changeId
      ? 'cited by change ' + entry.changeId
      : subject
        ? 'cited by "' + subject + '"'
        : 'cited in this domaiNN'
    return (
      'Read the source this console cites (' + owner + '): "' + entry.path + '"' + anchor + '. ' +
      'Use the nn-mcp resolve_sources tool for that path and anchor, then tell me what that unit says.'
    )
  }

  function renderCitationDialog(doc, fieldName, entries, subject) {
    if (!doc || !Array.isArray(entries)) return
    var dialog = doc.getElementById('nn-citation-dialog')
    if (!dialog) {
      dialog = doc.createElement('dialog')
      dialog.id = 'nn-citation-dialog'
      dialog.setAttribute('aria-label', 'Citation details')
      var host = doc.body
      if (host) host.appendChild(dialog)
    }
    if (typeof dialog.showModal !== 'function') return
    dialog.innerHTML = ''

    var head = el('div', 'nn-ref-head')
    var h = el('h2', null, 'Citations: ' + String(fieldName || ''))
    var close = el('button', 'nn-ref-close', '×')
    if (close) {
      close.setAttribute('type', 'button')
      close.setAttribute('aria-label', 'Close')
      close.addEventListener('click', function () {
        if (typeof dialog.close === 'function') dialog.close()
      })
    }
    if (head && h) head.appendChild(h)
    if (head && close) head.appendChild(close)

    var body = el('div', 'nn-ref-body')
    entries.forEach(function (entry) {
      if (!entry || !body) return
      var variantKey = entry.error
        ? 'error'
        : Object.prototype.hasOwnProperty.call(CITATION_ORIGIN_LABELS, entry.origin)
          ? entry.origin
          : 'document'
      var labelText = CITATION_ORIGIN_LABELS[variantKey] || variantKey
      var tagText = labelText + (entry.author ? ' · ' + entry.author : '')
      var tag =
        UI && typeof UI.Ku === 'function'
          ? UI.Ku(
              'source',
              { path: entry.path || entry.href || 'citation', label: tagText },
              { doc: doc },
            )
          : el('span', 'nn-ref-tag', tagText)
      var card = el('article', 'nn-cite-card')
      if (card) card.setAttribute('data-origin', variantKey)
      var head = el('div', 'nn-cite-head')
      if (head && tag) head.appendChild(tag)
      var prov = el('span', 'nn-cite-prov', labelText)
      if (
        prov &&
        typeof nnIcons !== 'undefined' &&
        nnIcons &&
        typeof nnIcons.getSvg === 'function'
      ) {
        prov.insertAdjacentHTML('afterbegin', nnIcons.getSvg('cite-' + variantKey, { size: 13 }))
      }
      if (head && prov) head.appendChild(prov)
      // An `unchecked` entry (a change source nothing has resolved) claims no status.
      var status = entry.unchecked
        ? null
        : el(
            'span',
            'nn-cite-status' + (entry.error ? ' is-bad' : ''),
            entry.error ? 'unresolved' : 'resolved',
          )
      if (head && status) head.appendChild(status)
      if (card && head) card.appendChild(head)
      // The card goes into the list first; its children are appended below.
      if (card) body.appendChild(card)

      var dl = el('dl', 'nn-ref-fields nn-cite-meta')
      function addField(label, value) {
        if (!dl) return
        if (value === null || value === undefined || value === '') return
        var dt = el('dt', null, label)
        var dd = el('dd', null, String(value))
        if (dt) dl.appendChild(dt)
        if (dd) dl.appendChild(dd)
      }
      addField('Anchor', entry.anchor)
      addField('Version', entry.version)
      addField('SHA-256', entry.sha256)
      addField('Error', entry.error)
      addField('Path', entry.path)
      if (dl && dl.children.length && card) card.appendChild(dl)

      if (entry.href && !entry.error && card) {
        var openHref =
          UI && typeof UI.safeHref === 'function'
            ? UI.safeHref(entry.href)
            : safeSourceHref(entry.href)
        var openLink = openHref ? el('a', 'nn-cite-open', 'Open original') : null
        if (openLink) {
          openLink.setAttribute('href', openHref)
          openLink.setAttribute('target', '_blank')
          openLink.setAttribute('rel', 'noopener noreferrer')
          card.appendChild(openLink)
        }
      }

      // `decision` and `unknown` are not files: nothing to read.
      if (entry.path && entry.path !== 'decision' && entry.path !== 'unknown' && card) {
        var copy = el('button', 'nn-cite-copy', 'Copy prompt')
        if (copy) {
          copy.setAttribute('type', 'button')
          copy.setAttribute('title', 'Copy a prompt that asks the agent to read this source')
          copy.addEventListener('click', function () {
            copyTextToClipboard(doc, citationPrompt(entry, subject)).then(function () {
              copy.textContent = 'Copied'
            })
          })
          card.appendChild(copy)
        }
      }
    })

    dialog.appendChild(head)
    dialog.appendChild(body)
    dialog.showModal()
  }

  // Generic readable-document renderer for a chain of elements (concept-agnostic).
  // `chain` is an array of tree nodes (from buildTree/chainOf) with .el/.fields.
  // The first element is treated as the root; the rest are rendered as steps.
  function renderDocument(doc, chain, opts) {
    if (!doc || !chain) return
    var host = doc.getElementById('nn-doc')
    if (!host) return
    var append = opts && opts.append
    if (!append) host.innerHTML = ''
    var colorOf = opts && opts.colorOf ? opts.colorOf : null
    var iconOf = opts && opts.iconOf ? opts.iconOf : null
    chain.forEach(function (step, i) {
      var isRoot = i === 0
      var block = el(isRoot ? 'article' : 'section', isRoot ? 'doc-root' : 'doc-step')
      if (!block) return
      var h = el(isRoot ? 'h2' : 'h3', null, null)
      var col = colorOf ? colorOf(step.el.concept, step.el) : null
      var iconName = step.fields && step.fields.step_type ? step.fields.step_type : null
      var svg = iconOf ? iconOf(iconName) : ''
      if (col) h.style.color = col
      var iconSpan = el('span', 'doc-icon', null)
      if (iconSpan) iconSpan.innerHTML = svg || (isRoot ? '◆' : '·')
      h.appendChild(iconSpan)
      var docModel = (opts && opts.modelId) || step.el.modelId || ''
      if (UI && typeof UI.Ku === 'function') {
        var docUnit = UI.Ku(
          'element',
          {
            model: docModel,
            id: step.el.slug || step.el.id,
            label: String(step.el.name || (isRoot ? 'Root' : 'Step')),
          },
          { doc: doc },
        )
        h.appendChild(docUnit)
      } else {
        h.appendChild(doc.createTextNode(' ' + String(step.el.name || (isRoot ? 'Root' : 'Step'))))
      }
      block.appendChild(h)
      if (step.el.description) {
        var p = el('p', 'desc', step.el.description)
        if (p) block.appendChild(p)
      }
      if (!isRoot && isObject(step.fields)) {
        var dl = el('dl', 'doc-fields', null)
        Object.keys(step.fields).forEach(function (k) {
          if (k === 'parent' || k === 'next') return
          var dt = el('dt', null, null)
          var dd = el('dd', null, null)
          if (UI && typeof UI.Ku === 'function') {
            dt.appendChild(
              UI.Ku(
                'field',
                { family: docModel, model: docModel, concept: step.el.concept, name: k, label: k },
                { doc: doc },
              ),
            )
            dd.appendChild(
              UI.Ku(
                'value',
                {
                  model: docModel,
                  element: step.el.slug || step.el.id,
                  field: k,
                  label: String(step.fields[k]),
                },
                { doc: doc },
              ),
            )
          } else {
            dt.textContent = k
            dd.textContent = String(step.fields[k])
          }
          dl.appendChild(dt)
          dl.appendChild(dd)
        })
        if (dl && dl.children.length) block.appendChild(dl)
      }
      host.appendChild(block)
    })
  }

  // Renders the generic document view: builds the tree from all elements,
  // picks roots that have children (procedures/trees), and renders each chain.
  function renderDocumentView(doc, elements, concepts, modelId) {
    var host = doc.getElementById('nn-doc')
    if (!host) return
    var visuals = typeof self !== 'undefined' && self.nnVisuals ? self.nnVisuals : null
    var conceptColorByName = {}
    ;(Array.isArray(concepts) ? concepts : []).forEach(function (c) {
      if (c && c.name) conceptColorByName[c.name] = c.color
    })
    function colorOf(conceptName) {
      var colorName = conceptColorByName[conceptName]
      if (colorName && visuals && typeof visuals.getHexColor === 'function') {
        return visuals.getHexColor(colorName)
      }
      return '#171717'
    }
    function iconOf(iconName) {
      if (iconName && visuals && typeof visuals.iconSvg === 'function') {
        return visuals.iconSvg(iconName, 14)
      }
      return ''
    }
    var tree = buildTree(elements)
    var roots = tree.roots.filter(function (r) {
      return r.children && r.children.length > 0
    })
    if (!roots.length) {
      host.innerHTML = ''
      return
    }
    roots.forEach(function (root) {
      renderDocument(doc, chainOf(root), {
        colorOf: colorOf,
        iconOf: iconOf,
        append: true,
        modelId: modelId || (elements[0] && elements[0].modelId) || '',
      })
    })
  }

  function ensureFeedbackUi(doc, state) {
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return null
    var config = parseConfig(slotText(active, 'nn-config'))
    if (!hasNeed(config, 'feedback-export')) return null

    var existing = active.querySelector('[data-nn-feedback-root]')
    if (existing) return existing

    var root = active.createElement('div')
    root.setAttribute('data-nn-feedback-root', '')

    // The modal shell and its list are styled by nn-ui.css (the stylesheet of
    // record) and by the shared dialog classes in the kit: no per-render <style>
    // and no second visual language to keep in sync.

    // Banner
    var banner = active.createElement('header')
    banner.id = 'nn-feedback-banner'
    banner.setAttribute('aria-label', 'Console review banner')

    var title = active.createElement('strong')
    title.textContent = state ? state.modelTitle : 'iNNfo Console'
    banner.appendChild(title)

    var version = active.createElement('span')
    version.className = 'nn-banner-version'
    version.textContent = ' ' + (state ? state.modelVersion : '')
    banner.appendChild(version)

    var draftsBadge = active.createElement('span')
    draftsBadge.className = 'nn-banner-drafts'
    draftsBadge.setAttribute('data-nn', 'draft-count')
    draftsBadge.textContent = ' unsent: 0'
    banner.appendChild(draftsBadge)

    root.appendChild(banner)

    // Modal: shared dialog chrome (head/body/actions) + one change sheet per
    // unsent draft inside it. The root keeps its OWN class, never .nn-edit-modal:
    // that class identifies the element edit dialog, and the export dialog is in
    // the DOM from boot, so sharing it would hijack every global
    // querySelector('.nn-edit-modal').
    var modal = active.createElement('dialog')
    modal.id = 'nn-feedback-modal'
    modal.className = 'nn-export-modal'
    modal.setAttribute('aria-label', 'Changes')
    modal.innerHTML =
      '<header class="nn-export-head">' +
      '<h2>Copy changes</h2>' +
      '<span class="nn-export-count" data-nn="draft-badge"></span>' +
      '<button class="nn-export-close" data-nn="close" type="button" aria-label="Close">\u00d7</button>' +
      '</header>' +
      '<div class="nn-export-tabs" role="tablist" aria-label="Copy and review">' +
      '<button class="nn-export-tab" id="nn-export-tab-send" type="button" role="tab" data-nn="export-tab" data-nn-tab-value="send" aria-controls="nn-export-panel-send">Copy</button>' +
      '<button class="nn-export-tab" id="nn-export-tab-review" type="button" role="tab" data-nn="export-tab" data-nn-tab-value="review" aria-controls="nn-export-panel-review">Review what you copy</button>' +
      '</div>' +
      '<div class="nn-export-body">' +
      '<section class="nn-export-panel" id="nn-export-panel-send" role="tabpanel" aria-labelledby="nn-export-tab-send" data-nn="export-panel">' +
      '<p class="nn-export-flow" data-nn="export-flow"><span data-nn="handoff-context"></span>' + UI.COPY.exportFlow + '</p>' +
      '<div class="nn-export-reviewer" data-nn="reviewer-slot"></div>' +
      '<p class="nn-export-flow nn-export-copy-success" data-nn="copy-success" role="status" hidden></p>' +
      '<details class="nn-export-more-options">' +
      '<summary>Other ways to hand off</summary>' +
      '<div class="nn-export-more-actions">' +
      '<button class="nn-export-btn" type="button" data-nn-export-option="copy-changeset">Copy changeset</button>' +
      '<button class="nn-export-btn" type="button" data-nn-export-option="download-changeset">Download changeset .md</button>' +
      '<button class="nn-export-btn" type="button" data-nn-export-option="save-to-changes">Save Changes</button>' +
      '<button class="nn-export-btn" type="button" data-nn-export-option="copy-agent-prompt">Copy prompt</button>' +
      '</div>' +
      '</details>' +
      '</section>' +
      '<section class="nn-export-panel" id="nn-export-panel-review" role="tabpanel" aria-labelledby="nn-export-tab-review" data-nn="export-panel">' +
      '<div class="nn-change-sheets" data-nn="preview"></div>' +
      '<div data-nn="errors" style="display: none;"></div>' +
      '<details class="nn-modal-details">' +
      '<summary>View the generated change &amp; prompt</summary>' +
      '<h4>Change document (_changes_NN.md)</h4>' +
      '<textarea data-nn="changeset-preview" readonly></textarea>' +
      '<h4>Instructions</h4>' +
      '<pre data-nn="instructions"></pre>' +
      '<h4>Agent prompt</h4>' +
      '<pre data-nn="agent-prompt"></pre>' +
      '</details>' +
      '</section>' +
      '</div>' +
      '<footer class="nn-export-actions">' +
      '<button class="nn-export-btn nn-export-inspect-btn" data-nn="inspect-drafts" type="button" style="display: none;">Review changes</button>' +
      '<button class="nn-export-btn nn-export-discard" data-nn="discard-all" type="button">Discard Changes</button>' +
      '<span class="nn-export-spacer"></span>' +
      '<span data-nn="copy-status" role="status" aria-live="polite"></span>' +
      '<button class="nn-export-btn nn-export-primary" data-nn="send" type="button" title="Copy the pending changes and save this console file to attach to your AI agent">' +
      '<span data-nn="send-label">Copy changes</span>' +
      '</button>' +
      '</footer>'

    var reviewerSlot = modal.querySelector('[data-nn="reviewer-slot"]')
    var reviewerChip = buildReviewerChip(active)
    var reviewerInput = reviewerChip && reviewerChip.querySelector('input')
    if (reviewerSlot && reviewerChip && reviewerInput) {
      reviewerInput.id = 'nn-export-identifier'
      reviewerInput.setAttribute('data-nn', 'identifier')
      reviewerSlot.appendChild(reviewerChip)
    }

    var inspectDraftsBtn = modal.querySelector('[data-nn="inspect-drafts"]')
    if (inspectDraftsBtn) {
      inspectDraftsBtn.addEventListener('click', function () {
        if (typeof modal.close === 'function') {
          try {
            modal.close()
          } catch {
            modal.removeAttribute('open')
          }
        } else {
          modal.removeAttribute('open')
        }
        var currentState = active.__nnConsoleState || state
        if (currentState && currentState.tabs && typeof currentState.tabs.select === 'function') {
          currentState.tabs.select('navigator', true)
        }
        var sBox = active.getElementById('nn-search')
        if (sBox) sBox.value = 'is:draft'
        if (currentState && typeof currentState.applyFilterQuery === 'function') {
          currentState.applyFilterQuery('is:draft')
        } else if (active.location) {
          active.location.hash = '#explorer&q=is%3Adraft'
        }
      })
    }

    offerUsers(modal.querySelector('[data-nn="identifier"]'))
    root.appendChild(modal)

    // Single-header layout: the feedback controls live inside the top navbar
    // (no second application header). Fall back to the body top for shells
    // that ship no navbar.
    var navbar = active.querySelector ? active.querySelector('.nn-navbar') : null
    if (navbar) {
      navbar.appendChild(root)
    } else if (active.body) {
      active.body.insertBefore(root, active.body.firstChild)
    }

    return root
  }

  var CHANGES_VERSION_MISSING =
    'The console payload carries no changes bluepriNNt version; regenerate the console.'

  function formatChangesetValue(val) {
    if (val === undefined || val === null) return '""'
    var str = typeof val === 'object' ? JSON.stringify(val) : String(val)
    if (
      str.indexOf('"') !== -1 ||
      str.indexOf('\n') !== -1 ||
      str.indexOf(':') !== -1 ||
      str.indexOf(' ') !== -1
    ) {
      return JSON.stringify(str)
    }
    return str
  }

  // Builds the `## NN Change` blocks of one draft, addressed the way `apply_change`
  // resolves them: `<file stem>@<element slug>[&field]`. The draft carries
  // `knowledge_id` (the knowledge document's file stem) and `element_slug`;
  // `fallbackModel` only covers drafts that lack them. A `kind: 'new'` draft with
  // filled fields yields the `add_element` block plus ONE `set_fields` block (one
  // `update_field` when a single field is filled; a change carries no inline `fields`).
  function oneLine(v) {
    return String(v).replace(new RegExp('[\\r\\n\\u2028\\u2029]+', 'g'), ' ').trim()
  }

  // A one-line JSON value: JSON.stringify escapes CR/LF, and U+2028/U+2029 (which
  // it leaves raw) are escaped too, so no value can open a second line.
  function jsonLine(value) {
    var sep = [String.fromCharCode(0x2028), String.fromCharCode(0x2029)]
    return JSON.stringify(value).split(sep[0]).join('\\u2028').split(sep[1]).join('\\u2029')
  }

  /**
   * The canonical address a draft names, derived once so the summary table and the
   * normative changeset cannot disagree. The payload's element records are the authority
   * — each carries its own `modelId` and immutable `slug` — so a draft that records an
   * `element_id` but no `element_slug` (what the console UI itself does) still resolves.
   * A draft nothing resolves yields NO element part: the old `elem`/`unit` placeholders
   * looked like addresses an agent could apply, and pointed at nothing. `elementFound`
   * reports whether the slug came from a payload record or only from the draft's own text.
   */
  function draftIdentity(draft, fallbackModel, elements) {
    var d = isObject(draft) ? draft : {}
    var list = Array.isArray(elements) ? elements : []
    var elementId = String(d.element_id || '')
    var at = elementId.indexOf('@')
    var idModel = at > 0 ? elementId.slice(0, at) : ''
    var idSlug = at > 0 ? elementId.slice(at + 1).split('&')[0] : ''
    // A caller may hand over a ready-made canonical address instead of the parts.
    var address = String(d.address || '')
    var addressAt = address.indexOf('@')
    var addressModel = addressAt > 0 ? address.slice(0, addressAt) : ''
    var addressRest = addressAt > 0 ? address.slice(addressAt + 1) : ''
    var addressAmp = addressRest.indexOf('&')
    var addressSlug = addressAmp === -1 ? addressRest : addressRest.slice(0, addressAmp)
    var addressField = addressAmp === -1 ? '' : addressRest.slice(addressAmp + 1)
    var wantedSlug = String(d.element_slug || addressSlug || '')
    var rec = null
    var i
    if (elementId) {
      for (i = 0; i < list.length && !rec; i++) {
        if (list[i] && String(list[i].id || '') === elementId) rec = list[i]
      }
    }
    // A `new` draft creates its element, so it names a slug nothing holds yet: matching the
    // slug against the payload would graft it onto another model's element of the same name
    // (every run numbers its Step Requests q-001, q-002 ...) and mis-address the export.
    if (!rec && wantedSlug && d.kind !== 'new') {
      for (i = 0; i < list.length && !rec; i++) {
        var e = list[i]
        if (!e || String(e.slug || '') !== wantedSlug) continue
        if (idModel && e.modelId && String(e.modelId) !== idModel) continue
        rec = e
      }
    }
    if (!rec && elementId) rec = findElementForTarget(list, elementId)
    var model =
      (rec && rec.modelId) || idModel || addressModel || d.knowledge_id || fallbackModel || 'model'
    var slug = (rec && rec.slug) || wantedSlug || idSlug || ''
    var field = d.field || addressField
    return {
      model: oneLine(model),
      element: slug ? oneLine(slug) : '',
      field: field ? oneLine(field) : '',
      // Whether the payload actually holds the element this draft names. A slug the payload
      // does not carry still reaches the target verbatim (the console must not rewrite what
      // the reviewer typed), so callers get the fact instead of re-scanning `elements`.
      elementFound: !!rec,
    }
  }

  /** The operations that address one element, so their target must name one that exists. */
  function isElementScopedOp(op) {
    return (
      op === 'update_field' ||
      op === 'update_element_text' ||
      op === 'remove_element' ||
      op === 'rename_element' ||
      op === 'update_matrix_cell'
    )
  }

  // Why a draft cannot be exported as an applicable change, or '' when it can. Only the
  // operations that address one element are checked: a model-level comment/verdict has
  // no element by design.
  function draftTargetProblem(identity, op) {
    if (identity.element) return ''
    if (isElementScopedOp(op)) {
      return 'no element slug resolves for this draft, so its target names no element'
    }
    return ''
  }

  // Why an element-scoped draft names an element this console holds no record of, or '' when it
  // does. A changeset addressing a nonexistent element is rejected by `apply_change`, and the
  // reviewer only finds out after copying the export. Only a model the payload lists in
  // `meta.models` is checked: that list is what proves the payload carries the model's full
  // element set, so an absent record is real absence and never a partial payload. A `kind: 'new'`
  // draft creates its element (`add_element`), and a draft that resolves no element at all is
  // already reported by `draftTargetProblem`.
  function draftElementProblem(identity, op, coveredModels) {
    if (!isElementScopedOp(op)) return ''
    if (!identity.element || identity.elementFound) return ''
    var ids = Array.isArray(coveredModels) ? coveredModels : []
    if (ids.indexOf(identity.model) === -1) return ''
    return (
      'element `' +
      identity.element +
      '` is not one of the elements this console holds for `' +
      identity.model +
      '`, so `apply_change` rejects this target'
    )
  }

  /** A model's record in the console meta `models[]`, or null when it lists none by that id. */
  function modelRecordOf(meta, modelId) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    for (var i = 0; i < models.length; i++) {
      if (models[i] && String(models[i].id || '') === String(modelId)) return models[i]
    }
    return null
  }

  /**
   * The ids of the models a payload's `meta.models` lists. Only those models are known to carry
   * their full element set in the payload, which is what lets an absent element record prove
   * absence instead of a partial payload.
   */
  function coveredModelIdsOf(meta) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    return models.map(function (m) {
      return String((m && m.id) || '')
    })
  }

  // ---- What is pending, and what one Send carries ----
  //
  // A `run_start` / `run_handoff` is an ACTION (the agent must start or answer a run);
  // everything else is a CHANGE to the model. That split exists only to label the one
  // button — it is never a decision the person has to make, because the file carries both.

  function isPendingAction(draft) {
    return Boolean(draft && (draft.kind === 'run_start' || draft.kind === 'run_handoff'))
  }

  /** What a Step Request draft does, in the words of the step's button. */
  var STEP_REQUEST_WHAT = { start: 'started', fail: 'failed', wait: 'waiting' }

  /**
   * "Confirm invoice facts: done": the step a pending Step Request answers and what it
   * records, or '' for a draft that is not one. The step's name comes from the payload's
   * procedure graphs through the run (or, for a run the person is starting, through the
   * run_start draft that names its procedure); the slug stands in when neither is known.
   */
  function stepRequestLabel(state, draft) {
    var request = UI && typeof UI.stepRequestOfDraft === 'function' ? UI.stepRequestOfDraft(draft) : null
    if (!request || !request.step) return ''
    var graphs = (state && Array.isArray(state.procedureGraphs) && state.procedureGraphs) || []
    var runId = String(draft.knowledge_id || '')
    var entry = null
    graphs.forEach(function (candidate) {
      var runs = (candidate && Array.isArray(candidate.runs) && candidate.runs) || []
      if (
        !entry &&
        runs.some(function (run) {
          return run && String(run.id) === runId
        })
      )
        entry = candidate
    })
    if (!entry) {
      var started = (state && state.store && typeof state.store.drafts === 'function'
        ? state.store.drafts()
        : []
      ).filter(function (d) {
        return d && d.kind === 'run_start' && String(d.run) === runId && d.procedure
      })[0]
      if (started) {
        var wanted = String(started.procedure)
        graphs.forEach(function (candidate) {
          var file = String(candidate && candidate.file)
          if (!entry && file && (file === wanted || wanted.slice(-file.length) === file || file.slice(-wanted.length) === wanted))
            entry = candidate
        })
      }
    }
    var step = entry && entry.graph && entry.graph.steps && entry.graph.steps[request.step]
    var what =
      request.action === 'complete'
        ? request.requested_outcome || 'done'
        : STEP_REQUEST_WHAT[request.action] || String(request.action || 'requested')
    return ((step && step.name) || request.step) + ': ' + what
  }

  /** One line per pending item: the preview of what Send will carry. */
  function pendingItemLabel(draft, elements, fallbackModel, state) {
    var d = isObject(draft) ? draft : {}
    var stepAnswer = stepRequestLabel(state, d)
    if (stepAnswer) return 'answer step ' + oneLine(stepAnswer)
    if (d.kind === 'run_start') return 'start run ' + oneLine(d.procedure || 'a procedure')
    if (d.kind === 'run_handoff') return 'answer run ' + oneLine(d.run || 'a run')
    if (d.kind === 'domain_alert_ack') return 'acknowledge a local diagnostic in ' + oneLine(d.target || 'this domaiNN')
    var identity = draftIdentity(d, fallbackModel, elements)
    var address = identity.model + (identity.element ? '@' + identity.element : '')
    if (d.kind === 'new') {
      return 'add ' + oneLine(d.concept || 'element') + ' ' + oneLine(d.element || '')
    }
    if (d.kind === 'delete') return 'delete ' + address
    if (d.kind === 'verdict') return 'record a verdict on ' + address
    if (d.kind === 'accept_warnings') {
      return 'accept warnings on ' + oneLine(d.target || d.knowledge_id || identity.model)
    }
    if (d.matrix) return 'change a matrix cell in ' + oneLine(d.matrix)
    var field = identity.field && identity.field !== '__name' ? identity.field : ''
    return 'change ' + address + (field ? '&' + field : '')
  }

  /** "Copy 2 changes + 1 action" — the label of the one export action. */
  function pendingSendLabel(changes, actions) {
    if (!changes && !actions) return 'Nothing to copy'
    var parts = []
    if (changes) parts.push(changes + (changes === 1 ? ' change' : ' changes'))
    if (actions) parts.push(actions + (actions === 1 ? ' action' : ' actions'))
    return 'Copy ' + parts.join(' + ')
  }

  /**
   * The whole pending set, summarised once: the counts, the label of the Send button, and
   * one line per item for the preview. Every surface (header, review dialog, run banner)
   * reads this, so the label and the file can never disagree about what is being sent.
   */
  function pendingSummaryOf(state) {
    var drafts =
      state && state.store && typeof state.store.drafts === 'function' ? state.store.drafts() : []
    var elements = state && Array.isArray(state.elements) ? state.elements : []
    var fallbackModel =
      (state && (state.modelId || (state.meta && (state.meta.modelId || state.meta.model)))) || ''
    var items = drafts.map(function (draft) {
      return {
        kind: isPendingAction(draft) ? 'action' : 'change',
        label: pendingItemLabel(draft, elements, fallbackModel, state),
      }
    })
    var actions = items.filter(function (item) {
      return item.kind === 'action'
    }).length
    var changes = items.length - actions
    return {
      changes: changes,
      actions: actions,
      total: items.length,
      items: items,
      label: pendingSendLabel(changes, actions),
    }
  }

  /**
   * Why this pending set cannot be sent as-is, or '' when it can. Sending a file the agent
   * would reject is the failure this guards: the reason is shown instead of the file.
   */
  function pendingBlockingProblem(state) {
    var drafts =
      state && state.store && typeof state.store.drafts === 'function' ? state.store.drafts() : []
    if (!drafts.length) return ''
    return (
      verdictDraftProblem(drafts) ||
      acceptWarningsDraftProblem(drafts) ||
      absentElementProblem(
        drafts,
        state && state.modelId,
        state && state.elements,
        coveredModelIdsOf(state && state.meta),
      ) ||
      ''
    )
  }

  // The one plan a draft becomes: its blocks, the canonical target they share, and the
  // reason it cannot be applied as-is ('' when it can). `draftToChanges` is the block list
  // of this same plan, so a caller that also renders a summary reads the identical target.
  // `coveredModels` (optional) names the models this console covers; the element-existence
  // check reads it, because only a covered model's payload is known to hold every element.
  function draftPlan(draft, index, fallbackModel, author, elements, coveredModels) {
    var d = isObject(draft) ? draft : {}
    // A run request is not a model change: the owner's agent starts the run (import_console).
    if (d.kind === 'run_start' || d.kind === 'run_handoff')
      return { id: '', model: '', blocks: [], target: '', problem: '' }
    var id = oneLine(d.id || 'c-' + String(index + 1).padStart(2, '0'))
    var identity = draftIdentity(d, fallbackModel, elements)
    var model = identity.model
    if (d.kind === 'domain_alert_ack') {
      var ackTarget = oneLine(d.target || d.address || fallbackModel || '')
      var ackNotes = 'Domain diagnostic acknowledgement: ' + encodeURIComponent(String(d.fingerprint || ''))
      var ackBlock = [
        '## NN Change: ' + id,
        'op:: comment',
        'target:: ' + ackTarget,
        'notes:: ' + formatChangesetValue(ackNotes),
        'evidence:: decision',
      ].join('\n')
      return {
        id: id,
        model: ackTarget,
        blocks: [ackBlock],
        items: [{ id: id, op: 'comment', target: ackTarget, notes: ackNotes, evidence: 'decision' }],
        target: ackTarget,
        problem: '',
      }
    }
    // A verdict is not a mutation: it records a human decision on a gate. It carries no
    // evidence (its authority is the changeset frontmatter) and never a base_hash.
    if (d.kind === 'accept_warnings' || d.op === 'accept_warnings') {
      var acceptTarget = oneLine(d.target || d.knowledge_id || model || 'model')
      var acceptCodes = Array.isArray(d.codes)
        ? d.codes.map(oneLine).filter(Boolean)
        : []
      var acceptChangeIds = Array.isArray(d.change_ids)
        ? d.change_ids.map(oneLine).filter(Boolean)
        : []
      var acceptNotes = d.notes != null ? oneLine(d.notes) : d.comment != null ? oneLine(d.comment) : ''
      var acceptEv = d.evidence || d.sources || d.source || 'decision'
      if (Array.isArray(acceptEv)) acceptEv = acceptEv.join(', ')
      var acceptLines = [
        '## NN Change: ' + id,
        'op:: accept_warnings',
        'target:: ' + acceptTarget,
        'codes:: [' + acceptCodes.join(', ') + ']',
      ]
      if (acceptChangeIds.length > 0) {
        acceptLines.push('change_ids:: [' + acceptChangeIds.join(', ') + ']')
      }
      acceptLines.push('author:: ' + oneLine(author || 'reviewer'))
      if (acceptNotes) acceptLines.push('notes:: ' + formatChangesetValue(acceptNotes))
      acceptLines.push('evidence:: ' + oneLine(acceptEv))
      return {
        id: id,
        model: acceptTarget,
        blocks: [acceptLines.join('\n')],
        items: [
          {
            id: id,
            op: 'accept_warnings',
            target: acceptTarget,
            codes: acceptCodes,
            change_ids: acceptChangeIds.length > 0 ? acceptChangeIds : '',
            notes: acceptNotes,
            evidence: oneLine(acceptEv),
            author: oneLine(author || 'reviewer'),
          },
        ],
        target: acceptTarget,
        problem: '',
        elementProblem: '',
      }
    }
    if (d.kind === 'verdict' || d.op === 'review_gate') {
      var gate = oneLine(d.gate || 'script')
      var verdict = oneLine(d.verdict || 'approved')
      var reviewedHash = oneLine(d.reviewed_hash || '')
      var planHash = d.plan_hash ? oneLine(d.plan_hash) : ''
      if (gate === 'budget' && !planHash) planHash = reviewedHash
      // A scene verdict targets `<file stem>@<scene slug>`; a budget verdict targets the
      // episode model itself (there is no element_slug).
      var verdictTarget = oneLine(
        d.target ||
          (identity.element
            ? model + '@' + identity.element
            : d.knowledge_id || fallbackModel || 'model'),
      )
      var verdictLines = [
        '## NN Change: ' + id,
        'op:: review_gate',
        'target:: ' + verdictTarget,
        'gate:: ' + gate,
        'verdict:: ' + verdict,
        'reviewed_hash:: ' + reviewedHash,
      ]
      if (planHash) verdictLines.push('plan_hash:: ' + planHash)
      if (d.notes) verdictLines.push('notes:: ' + oneLine(d.notes))
      return {
        id: id,
        model: model,
        blocks: [verdictLines.join('\n')],
        // The proposal item the seal covers: the same fields the engine reads from the
        // document, empty where the draft left them out.
        items: [
          {
            id: id,
            op: 'review_gate',
            target: verdictTarget,
            gate: gate,
            verdict: verdict,
            reviewed_hash: reviewedHash,
            plan_hash: planHash,
            notes: d.notes ? oneLine(d.notes) : '',
          },
        ],
        target: verdictTarget,
        problem: '',
      }
    }
    // The element part of a target is always the element slug: never the display name
    // or an element id. It is '' when the draft names no element this payload holds, so
    // the target stays visibly incomplete instead of pointing at a placeholder.
    var elementTarget = identity.element
    var elementPart = elementTarget ? '@' + elementTarget : ''
    var matrixName = d.matrix != null && d.matrix !== '' ? oneLine(d.matrix) : ''
    var isMatrix = !!matrixName
    var canUpdate =
      (!!d.field && d.proposed !== undefined) || (isMatrix && d.proposed !== undefined)
    var isRename = !isMatrix && canUpdate && String(d.field).toLowerCase() === 'name'
    var isProse = !isMatrix && canUpdate && String(d.field).toLowerCase() === 'description'
    var op = isMatrix ? 'update_matrix_cell' : 'update_field'
    var target = isMatrix
      ? model + '@' + matrixName + '&' + oneLine(d.row) + '&' + oneLine(d.col)
      : model + elementPart + (identity.field ? '&' + identity.field : '')
    if (isRename) {
      // Element display name is identity, not a field — the engine rejects
      // update_field on &name (PRECONDITION_FAILED). Emit rename_element.
      op = 'rename_element'
      target = model + elementPart
    } else if (isProse) {
      op = 'update_element_text'
      target = model + elementPart
    } else if (d.kind === 'delete') {
      op = 'remove_element'
      target = model + elementPart
    } else if (d.kind === 'new') {
      if (d.concept && d.element) {
        // A new element is addressed by its concept; the engine reads name/fields below.
        op = 'add_element'
        target = model + '@' + oneLine(d.concept)
      } else {
        op = 'comment'
      }
    } else if (d.kind === 'comment' || !canUpdate) {
      op = 'comment'
    }
    var problem = ''
    var elementProblem = ''
    if (!matrixName) {
      // A matrix-cell draft addresses a matrix coordinate (`model@matrix&row&col`), not an
      // element unit: its element is the matrix definition, which lives in the payload's
      // `matrices`, never in `elements`. It names a complete target by construction, so
      // neither the element-slug nor the element-record problem applies to it.
      problem = draftTargetProblem(identity, op)
      elementProblem = draftElementProblem(identity, op, coveredModels)
      if (!problem) problem = elementProblem
    }
    // Every branch below returns this same plan. `problem` is everything the prompt reports;
    // `elementProblem` is only the provable-absence finding, which is what the modal export
    // refuses on: it is the one class where the payload itself contradicts the draft.
    var plan = {
      id: id,
      model: model,
      target: target,
      problem: problem,
      elementProblem: elementProblem,
      // The proposal item the seal covers, built from the SAME locals as the lines above
      // and below, so the sealed fields and the printed document cannot drift apart.
      items: [
        {
          id: id,
          op: op,
          target: target,
          evidence: oneLine(ev),
          base_hash:
            (op === 'update_field' ||
              op === 'update_element_text' ||
              op === 'remove_element' ||
              op === 'rename_element') &&
            d.base_hash
              ? oneLine(d.base_hash)
              : '',
          from:
            d.original !== undefined && op !== 'add_element' ? oneLine(formatChangesetValue(d.original)) : '',
          to:
            d.proposed !== undefined &&
            (op === 'update_field' ||
              op === 'update_element_text' ||
              op === 'update_matrix_cell')
              ? oneLine(formatChangesetValue(d.proposed))
              : '',
          name:
            op === 'rename_element' || op === 'add_element'
              ? oneLine(formatChangesetValue(op === 'rename_element' ? d.proposed : d.element))
              : '',
          concept: op === 'add_element' ? oneLine(d.concept) : '',
          notes: d.comment ? oneLine(formatChangesetValue(d.comment)) : '',
          author: oneLine(author || 'reviewer'),
        },
      ],
    }

    var lines = []
    lines.push('## NN Change: ' + id)
    lines.push('op:: ' + op)
    lines.push('target:: ' + target)
    // C: every change carries mandatory evidence. A draft may name a citation; a
    // reviewer correction that names none is an explicit `decision`.
    var ev = d.evidence || d.sources || d.source || 'decision'
    if (Array.isArray(ev)) ev = ev.join(', ')
    lines.push('evidence:: ' + oneLine(ev))
    // The engine rejects the change if the element's content hash moved on since the draft.
    if (
      (op === 'update_field' ||
        op === 'update_element_text' ||
        op === 'remove_element' ||
        op === 'rename_element') &&
      d.base_hash
    ) {
      lines.push('base_hash:: ' + oneLine(d.base_hash))
    }
    if (op === 'rename_element') {
      if (d.original !== undefined) lines.push('from:: ' + formatChangesetValue(d.original))
      lines.push('name:: ' + formatChangesetValue(d.proposed))
    } else if (op === 'update_field' || op === 'update_element_text') {
      if (d.original !== undefined) lines.push('from:: ' + formatChangesetValue(d.original))
      lines.push('to:: ' + formatChangesetValue(d.proposed))
    } else if (op === 'update_matrix_cell') {
      if (d.original !== undefined && d.original !== '')
        lines.push('from:: ' + formatChangesetValue(d.original))
      lines.push('to:: ' + formatChangesetValue(d.proposed))
    } else if (op === 'add_element') {
      lines.push('concept:: ' + oneLine(d.concept))
      lines.push('name:: ' + formatChangesetValue(d.element))
    }
    // Every exported block names its author so a field citing the applied change
    // resolves to a human author. `oneLine` folds CR/LF/U+2028 so a name cannot
    // inject a second `key:: value` line.
    lines.push('author:: ' + oneLine(author || 'reviewer'))
    if (d.comment) {
      lines.push('notes:: ' + formatChangesetValue(d.comment))
    }
    if (op !== 'add_element') return Object.assign({}, plan, { blocks: [lines.join('\n')] })
    // A caller that already holds the element's fields as one JSON value (the procedure
    // runner builds its `Step Run` that way) emits them verbatim: `apply_change`
    // writes `to` in the same `add_element` mutation, so element and values are one change.
    if (!isObject(d.proposed)) {
      if (typeof d.proposed === 'string' && d.proposed.trim() !== '') {
        // The payload is already one JSON object (`apply_change` parses `to` as JSON). It
        // must reach the file as JSON, not quoted a second time, or the parser's
        // quote-stripping unwraps the object back into a string.
        var raw = d.proposed.trim()
        var asJson = null
        try {
          asJson = JSON.parse(raw)
        } catch {
          asJson = null
        }
        lines.push('to:: ' + (isObject(asJson) ? jsonLine(asJson) : formatChangesetValue(raw)))
        return Object.assign({}, plan, { blocks: [lines.join('\n')] })
      }
      return Object.assign({}, plan, { blocks: [lines.join('\n')] })
    }
    if (Object.keys(d.proposed).length === 0)
      return Object.assign({}, plan, { blocks: [lines.join('\n')] })
    // A change carries no inline fields. The filled fields share the draft's one
    // evidence, so they are set by ONE `set_fields` (a single field stays an
    // `update_field`), with no `from`: the fields do not exist yet.
    var slug = oneLine(d.element_slug || slugify(d.element || '') || 'elem')
    var blocks = [lines.join('\n')]
    var filled = Object.keys(d.proposed).sort()
    var filledTarget = model + '@' + slug
    if (filled.length > 1) {
      var payload = {}
      filled.forEach(function (field) {
        var v = d.proposed[field]
        payload[oneLine(field)] =
          v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
      })
      blocks.push(
        [
          '## NN Change: ' + id + '-fields',
          'op:: set_fields',
          'target:: ' + filledTarget,
          'evidence:: ' + oneLine(ev),
          'to:: ' + jsonLine(payload),
          'author:: ' + oneLine(author || 'reviewer'),
        ].join('\n'),
      )
      return Object.assign({}, plan, {
        blocks: blocks,
        target: filledTarget,
        problem: '',
      })
    }
    filled.forEach(function (field) {
      blocks.push(
        [
          '## NN Change: ' + id + '-' + slugify(field),
          'op:: update_field',
          'target:: ' + filledTarget + '&' + oneLine(field),
          'evidence:: ' + oneLine(ev),
          'to:: ' + formatChangesetValue(d.proposed[field]),
          'author:: ' + oneLine(author || 'reviewer'),
        ].join('\n'),
      )
    })
    return Object.assign({}, plan, { blocks: blocks, target: filledTarget, problem: '' })
  }

  // The blocks of one draft; the plan's own target is what the summary table shows.
  function draftToChanges(draft, index, fallbackModel, author, elements, coveredModels) {
    return draftPlan(draft, index, fallbackModel, author, elements, coveredModels).blocks
  }

  /**
   * The first draft whose target names an element the payload itself says does not exist, as a
   * sentence, or null. The modal export refuses on it rather than hand over a file
   * `apply_change` rejects atomically: a rejection that only surfaces after the reviewer pasted
   * the document is far from the draft that caused it. Only this finding refuses, because it is
   * the one the payload proves; every other plan problem reaches the prompt's
   * `## Blocking Problems`, where the reader can still correct the draft before copying.
   */
  function absentElementProblem(drafts, fallbackModel, elements, coveredModels) {
    for (var i = 0; i < drafts.length; i++) {
      var plan = draftPlan(drafts[i], i, fallbackModel, '', elements, coveredModels)
      if (!plan.elementProblem) continue
      var id = plan.id || 'c-' + String(i + 1).padStart(2, '0')
      return 'change "' + id + '" cannot be applied: ' + plan.elementProblem
    }
    return null
  }

  /** The first reason an accept_warnings draft cannot be exported, or null. */
  function acceptWarningsDraftProblem(drafts) {
    for (var i = 0; i < drafts.length; i++) {
      var d = drafts[i]
      if (!d || (d.kind !== 'accept_warnings' && d.op !== 'accept_warnings')) continue
      var id = d.id || 'c-' + String(i + 1).padStart(2, '0')
      if (!d.target && !d.knowledge_id) return 'accept_warnings change "' + id + '" requires target'
      if (!Array.isArray(d.codes) || d.codes.length === 0) {
        return 'accept_warnings change "' + id + '" requires codes'
      }
      var notes = d.notes != null ? d.notes : d.comment
      if (!notes || String(notes).trim() === '') {
        return 'accept_warnings change "' + id + '" requires notes'
      }
    }
    return null
  }

  /** The first reason a verdict draft cannot be exported, or null. */
  function verdictDraftProblem(drafts) {
    for (var i = 0; i < drafts.length; i++) {
      var d = drafts[i]
      if (!d || (d.kind !== 'verdict' && d.op !== 'review_gate')) continue
      var id = d.id || 'c-' + String(i + 1).padStart(2, '0')
      if (!d.reviewed_hash) return 'review_gate change "' + id + '" requires reviewed_hash'
      if (d.gate === 'preview' && !d.plan_hash) {
        return 'preview verdict "' + id + '" requires plan_hash (the scene slice hash)'
      }
      if (d.gate === 'budget' && !(d.plan_hash || d.reviewed_hash)) {
        return 'budget verdict "' + id + '" requires the episode plan hash'
      }
    }
    return null
  }

  /** Build a verdict draft the view hands to the store (console-side validation only). */
  function verdictDraft(input) {
    var d = isObject(input) ? input : {}
    return {
      kind: 'verdict',
      id: d.id,
      gate: String(d.gate || 'script'),
      target: String(d.target || d.knowledge_id || ''),
      verdict: String(d.verdict || 'approved'),
      reviewed_hash: String(d.reviewed_hash || ''),
      plan_hash: d.plan_hash ? String(d.plan_hash) : '',
      notes: d.notes ? String(d.notes) : '',
    }
  }

  // ---- Console seal (UP-19) -------------------------------------------------------
  //
  // A `origin: console` / `author_kind: human` changeset is only a human verdict if a
  // console sealed it. The page carries, in its nn-model meta, the domaiNN's `consoleSecret`
  // (export-console.mjs keeps one per domaiNN in `.cognnitive/console-secret`); the seal is an HMAC-SHA-256 (RFC 2104) under that secret
  // over the immutable proposal fields, implemented here in portable JS (no WebCrypto, so
  // the same bytes come out in a page, a worker and a node test).
  var CONSOLE_SEAL_ANCHOR = 'nn-console-seal:v1'
  var CONSOLE_ITEM_KEYS = [
    'id',
    'op',
    'target',
    'gate',
    'verdict',
    'reviewed_hash',
    'plan_hash',
    'notes',
    'evidence',
    'from',
    'to',
    'name',
    'concept',
    'base_hash',
    'author',
    'codes',
    'change_ids',
  ]
  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
    0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
    0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
    0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
    0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
    0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
    0xc67178f2,
  ]

  function utf8Bytes(text) {
    var out = []
    var s = String(text == null ? '' : text)
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i)
      if (c < 0x80) out.push(c)
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63))
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        var d = s.charCodeAt(++i)
        if (d >= 0xdc00 && d <= 0xdfff) {
          var cp = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00)
          out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63))
        } else {
          out.push(0xef, 0xbf, 0xbd)
          i--
        }
      } else if (c >= 0xd800 && c <= 0xdfff) out.push(0xef, 0xbf, 0xbd)
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
    }
    return out
  }

  function bytesToHex(bytes) {
    var hex = ''
    for (var i = 0; i < bytes.length; i++) hex += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16)
    return hex
  }

  function rotr32(n, x) {
    return (x >>> n) | (x << (32 - n))
  }

  /** SHA-256 of a raw byte array, as a 64-char hex string. */
  function sha256Hex(bytes) {
    var len = bytes.length
    var padded = new Uint8Array((((len + 8) >> 6) << 6) + 64)
    padded.set(bytes)
    padded[len] = 0x80
    var view = new DataView(padded.buffer)
    view.setUint32(padded.length - 4, len * 8, false)
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
    var W = new Int32Array(64)
    for (var i = 0; i < padded.length; i += 64) {
      for (var t = 0; t < 16; t++) W[t] = view.getInt32(i + t * 4, false)
      for (t = 16; t < 64; t++) {
        var s0 = rotr32(7, W[t - 15]) ^ rotr32(18, W[t - 15]) ^ (W[t - 15] >>> 3)
        var s1 = rotr32(17, W[t - 2]) ^ rotr32(19, W[t - 2]) ^ (W[t - 2] >>> 10)
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7]
      for (t = 0; t < 64; t++) {
        var S1 = rotr32(6, e) ^ rotr32(11, e) ^ rotr32(25, e)
        var ch = (e & f) ^ (~e & g)
        var t1 = (h + S1 + ch + SHA256_K[t] + W[t]) | 0
        var S0 = rotr32(2, a) ^ rotr32(13, a) ^ rotr32(22, a)
        var maj = (a & b) ^ (a & c) ^ (b & c)
        var t2 = (S0 + maj) | 0
        h = g
        g = f
        f = e
        e = (d + t1) | 0
        d = c
        c = b
        b = a
        a = (t1 + t2) | 0
      }
      H = [
        (H[0] + a) | 0,
        (H[1] + b) | 0,
        (H[2] + c) | 0,
        (H[3] + d) | 0,
        (H[4] + e) | 0,
        (H[5] + f) | 0,
        (H[6] + g) | 0,
        (H[7] + h) | 0,
      ]
    }
    return H.map(function (x) {
      return (x >>> 0).toString(16).padStart(8, '0')
    }).join('')
  }

  /** HMAC-SHA-256 (RFC 2104) of `message` under `key`, both UTF-8, as hex. */
  function hmacSha256Hex(key, message) {
    var keyBytes = utf8Bytes(key)
    var block = new Uint8Array(64)
    if (keyBytes.length > 64) {
      var digestBytes = []
      var longKeyHex = sha256Hex(new Uint8Array(keyBytes))
      for (var k = 0; k < 64; k += 2) digestBytes.push(parseInt(longKeyHex.slice(k, k + 2), 16))
      keyBytes = digestBytes
    }
    block.set(keyBytes)
    var msg = utf8Bytes(message)
    var inner = new Uint8Array(64 + msg.length)
    for (var i = 0; i < 64; i++) inner[i] = block[i] ^ 0x36
    inner.set(msg, 64)
    var innerHex = sha256Hex(inner)
    var outer = new Uint8Array(96)
    for (i = 0; i < 64; i++) outer[i] = block[i] ^ 0x5c
    for (i = 0; i < 32; i++) outer[64 + i] = parseInt(innerHex.slice(i * 2, i * 2 + 2), 16)
    return sha256Hex(outer)
  }

  function canonicalConsoleItem(item) {
    var d = isObject(item) ? item : {}
    return CONSOLE_ITEM_KEYS.map(function (key) {
      var val = d[key]
      if (val === undefined || val === null) return ''
      return Array.isArray(val) ? JSON.stringify(val) : String(val)
    })
  }

  function consoleChangesetPayload(input) {
    return JSON.stringify([
      CONSOLE_SEAL_ANCHOR,
      String(input.nonce == null ? '' : input.nonce).trim(),
      String(input.authorKind == null ? '' : input.authorKind).trim(),
      String(input.origin == null ? '' : input.origin).trim(),
      String(input.reviewer == null ? '' : input.reviewer).trim(),
      (Array.isArray(input.changes) ? input.changes : []).map(canonicalConsoleItem),
    ])
  }

  function consoleSnapshotPayload(input) {
    return JSON.stringify([
      CONSOLE_SEAL_ANCHOR.replace('seal', 'snapshot'),
      String(input.nonce == null ? '' : input.nonce).trim(),
      String(input.domainId == null ? '' : input.domainId).trim(),
      String(input.reviewer == null ? '' : input.reviewer).trim(),
      input.drafts,
    ])
  }

  /** The `{ nonce, secret }` a payload's nn-model meta carries ('' when absent). */
  function consoleIdentityOf(meta) {
    var m = isObject(meta) ? meta : {}
    var secret = typeof m.consoleSecret === 'string' ? m.consoleSecret.trim().toLowerCase() : ''
    var nonce = typeof m.consoleNonce === 'string' ? m.consoleNonce.trim() : ''
    if (!nonce && secret) {
      nonce = deriveConsoleNonce(m.domainId, modelHashesOfMeta(m))
    }
    return { nonce: nonce, secret: secret }
  }

  function modelHashesOfMeta(meta) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    return models
      .map(function (m) {
        return m && typeof m.sha256 === 'string' ? m.sha256.trim() : ''
      })
      .filter(Boolean)
      .sort()
  }

  /** Deterministic console nonce: which console (domain + model hashes), never who. */
  function deriveConsoleNonce(domainId, modelHashes) {
    var domain = String(domainId == null ? '' : domainId).trim()
    var seed = domain
      ? domain + '|' + (Array.isArray(modelHashes) ? modelHashes.join(',') : '')
      : 'console'
    return sha256Hex(utf8Bytes('nn-console-nonce:v1:' + seed)).slice(0, 32)
  }

  /**
   * The markdown block of one run request, or [] for any other draft. The console and the
   * importer share this shape: the direct save writes it, import_console reads it back.
   */
  function runRequestBlocksOf(draft, index) {
    if (!draft || (draft.kind !== 'run_start' && draft.kind !== 'run_handoff')) return []
    var id = oneLine(draft.id || 'r-' + String(index + 1).padStart(2, '0'))
    var lines = [RUN_REQUEST_BLOCK + ': ' + id, 'kind:: ' + draft.kind]
    if (draft.kind === 'run_start') {
      lines.push('procedure:: ' + oneLine(draft.procedure || ''))
      if (draft.params && typeof draft.params === 'object')
        lines.push('params:: ' + JSON.stringify(draft.params))
      if (nonEmptyString(draft.run)) lines.push('run:: ' + oneLine(draft.run))
      if (nonEmptyString(draft.path)) lines.push('path:: ' + oneLine(draft.path))
      if (nonEmptyString(draft.caller)) lines.push('caller:: ' + oneLine(draft.caller))
      if (nonEmptyString(draft.created_at))
        lines.push('created_at:: ' + oneLine(draft.created_at))
    } else {
      lines.push('run:: ' + oneLine(draft.run || ''))
      lines.push('choice:: ' + oneLine(draft.choice || ''))
    }
    return [lines.join('\n')]
  }

  function serializeChangesetMarkdown(meta, drafts, fallbackModel, elements) {
    // The stamped version is the changes bluepriNNt version the payload was built
    // against (core's canonical registry); composeExport refuses to export without it.
    var title = meta.title || meta.source_knowledge || 'Proposed Changes'
    var author = meta.author || 'reviewer'
    var lines = [
      '---',
      'spec_version: "V_0-4-0"',
      'level: 3',
      'parent_spec:',
      '  name: changes',
      '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"',
      'blueprint_version: ' + JSON.stringify(String(meta.changesBlueprintVersion)),
      'status: proposed',
      'title: ' + JSON.stringify(title),
      'author: ' + JSON.stringify(author),
    ]
    // A file carrying a verdict needs the human markers the engine checks.
    var hasVerdict = drafts.some(function (d) {
      return d && (d.kind === 'verdict' || d.op === 'review_gate')
    })
    if (hasVerdict) {
      lines.push('author_kind: human', 'origin: console', 'reviewer: ' + JSON.stringify(author))
    }
    lines.push('---', '', '# NN index', '', '* [[Change]]', '', '# NN Change', '')
    var modelName = fallbackModel || meta.source_knowledge || 'model'
    var includeRunRequests =
      Boolean(meta && meta.modelId === RUN_REQUESTS_MODEL) ||
      Boolean(meta && meta.includeRunRequests)
    var blocks = []
    drafts.forEach(function (d, i) {
      blocks = blocks.concat(draftToChanges(d, i, modelName, author, elements))
      // A run request is not a change: only a direct save's dedicated run-requests group
      // emits NN Run Request blocks, so downloaded and imported model changesets stay untouched.
      if (includeRunRequests) blocks = blocks.concat(runRequestBlocksOf(d, i))
    })
    lines.push(blocks.join('\n\n'))
    lines.push('')
    var text = lines.join('\n')
    // A human console decision carries the seal of THIS console (UP-19): without it, a
    // file claiming `origin: console` reads as written outside the console.
    var identity = consoleIdentityOf(meta)
    if (hasVerdict && identity.secret) {
      var seal = hmacSha256Hex(
        identity.secret,
        consoleChangesetPayload({
          nonce: identity.nonce,
          authorKind: 'human',
          origin: 'console',
          reviewer: author,
          changes: collectChangeItems(drafts, modelName, author, elements),
        }),
      )
      var fmBlock = [
        // Never the secret itself: a changeset is committed and shared, and the engine
        // verifies against the domaiNN's own copy, not one the file carries.
        'console_nonce: ' + JSON.stringify(identity.nonce),
        'console_seal: ' + JSON.stringify(seal),
      ].join('\n')
      text = text.replace(/\n---\n/, '\n' + fmBlock + '\n---\n')
    }
    return text
  }

  /**
   * The proposal items a changeset is made of, in the shape the seal covers: the same
   * `draftToChanges` output the document prints, minus run requests (which are not changes).
   */
  function collectChangeItems(drafts, modelName, author, elements) {
    var items = []
    drafts.forEach(function (d, i) {
      if (d && (d.kind === 'run_start' || d.kind === 'run_handoff')) return
      var plan = draftPlan(d, i, modelName, author, elements)
      if (plan && Array.isArray(plan.items)) items = items.concat(plan.items)
    })
    return items
  }

  /**
   * Programmatic entry point for the changeset document. It is the same composer the download
   * uses, with the fields under the names the tests and `window.nnConsole` already call them, so
   * there is one set of checks (reviewer, blueprint version, verdicts, absent elements) and one
   * serializer behind both.
   */
  function composeChangesetExport(state, identifier) {
    var out = composeExport(state, identifier)
    if (!out.ok) return out
    return {
      ok: true,
      text: out.changesetText,
      filename: out.changesetFilename,
      items: out.items,
    }
  }

  /**
   * The fields of a console's state that the changeset export reads, derived from the payload
   * meta alone. Boot builds its state from this, and composeSavedExport rebuilds it from a
   * saved console's slots, so the download and an agent's import share one derivation.
   * `scope` names a scoped console's view: `{ view, label }`, or null for the whole domain.
   */
  function exportStateOf(meta, scope) {
    meta = isObject(meta) ? meta : {}
    var baseTitle = String(meta.title || meta.model || 'Model')
    var baseId = String(meta.modelId || meta.model || meta.title || 'model')
    var scopedTitle = scope ? baseTitle + ' - ' + scope.label : baseTitle
    return {
      modelTitle: scopedTitle,
      // The displayed version comes from the domain meta `models[]` (D4), with no fallback.
      modelVersion: domainModelVersion(meta),
      artifactName: String(meta.title || 'console') + '_console.html',
      modelId: meta.modelId || meta.model || meta.title || 'model',
      modelSlug: scope
        ? modelSlugOf({
            modelSlug: meta.knowledge_slug || meta.modelSlug,
            modelId: baseId,
            modelTitle: baseTitle,
          }) +
          '-' +
          scope.view
        : meta.knowledge_slug || meta.modelSlug || meta.workspaceId || undefined,
      sourceSha256:
        (Array.isArray(meta.models) &&
          meta.models.length === 1 &&
          meta.models[0] &&
          meta.models[0].sha256) ||
        meta.sha256 ||
        meta.source_sha256,
      // The changeset title comes from meta.title; a scoped export names its view there.
      meta: scope ? Object.assign({}, meta, { title: scopedTitle }) : meta,
    }
  }

  /**
   * The change document of a SAVED console, computed from its slots without a page:
   * `input.meta` is the decoded nn-model payload meta, `input.drafts` the nn-drafts list,
   * `input.reviewer` who signs it and `input.exportedAt` the save time (a stable filename).
   * It is composeExport over the state boot would have built, so the bytes match the one
   * the review dialog shows.
   */
  function composeSavedExport(input) {
    var i = isObject(input) ? input : {}
    var meta = isObject(i.meta) ? i.meta : {}
    var view = consoleScopeOf(meta)
    var state = exportStateOf(meta, view ? { view: view, label: view } : null)
    var drafts = Array.isArray(i.drafts) ? i.drafts : []
    state.store = {
      drafts: function () {
        return drafts
      },
    }
    if (nonEmptyString(i.exportedAt)) state.exportedAt = i.exportedAt
    // A saved console's slots carry its elements; when the caller supplies them the target
    // addresses resolve exactly as they do in the live page.
    if (Array.isArray(i.elements)) state.elements = i.elements
    return composeExport(state, nonEmptyString(i.reviewer) ? i.reviewer : DEFAULT_REVIEWER_NAME)
  }

  /**
   * The changeset document of the console state as it is right now (not of a saved file):
   * the same bytes the review dialog's preview and the download carry, plus the pending run
   * requests (so Copy/Download hands over everything pending in one .md). The reviewer name
   * comes from the argument, else the stored reviewer; the placeholder is refused. Accepts
   * either the live state object or the console document (a sheet beside the console holds a
   * store of its own: the document is resolved to the state console booted, or the last one
   * active, with the sheet's own drafts travelling on `__nnSheetDrafts`).
   */
  function composePendingChangeset(state, identifier) {
    if (state && typeof state.getElementById === 'function') {
      // A document: the booted state lives on it; the sheet's own drafts travel on
      // `state.__nnSheetDrafts` (set by the caller that owns them).
      var docState = state.__nnConsoleState || activeState || {}
      if (Array.isArray(state.__nnSheetDrafts)) {
        var sheetDrafts = state.__nnSheetDrafts.slice()
        docState = Object.assign({}, docState, {
          store: {
            drafts: function () {
              return sheetDrafts.slice()
            },
          },
        })
      }
      state = docState
    }
    var current =
      state || (typeof document !== 'undefined' && document.__nnConsoleState) || activeState || {}
    var id = identifier && String(identifier).trim() ? String(identifier).trim() : getReviewerName()
    // This one changeset carries the run requests too, so Copy/Download hands over everything
    // pending in the same .md (the review dialog's download stays model changes only).
    var withMeta = Object.assign({}, current, {
      meta: Object.assign({}, current && current.meta, { includeRunRequests: true }),
    })
    return composeExport(withMeta, id)
  }

  /**
   * Copies the pending changeset .md to the clipboard, the same bytes the review dialog's
   * download carries. opts: { identifier, onStatus(message) }. Returns a promise when the
   * clipboard is asynchronous, otherwise { ok, text, filename, items }.
   */
  function copyPendingChangeset(doc, state, opts) {
    var o = opts || {}
    var active = doc || (typeof document !== 'undefined' ? document : null)
    var composed = composePendingChangeset(state, o.identifier)
    function announce(msg) {
      if (typeof o.onStatus === 'function') o.onStatus(msg)
      else if (active) showToast(active, msg, /fail|error|cannot|nothing/i.test(msg) ? 'error' : 'success')
    }
    if (!composed.ok) {
      announce('Nothing to copy: ' + (composed.errors || []).join(' '))
      return { ok: false, errors: composed.errors || [] }
    }
    var text = composed.changesetText
    var win = (active && active.defaultView) || (typeof window !== 'undefined' ? window : null)
    var clip = win && win.navigator && win.navigator.clipboard
    if (clip && typeof clip.writeText === 'function') {
      return clip.writeText(text).then(
        function () {
          announce(
            'Copied. Now paste it into your AI agent chat; reload this console after the agent confirms.',
          )
          return { ok: true, text: text, filename: composed.changesetFilename, items: composed.items }
        },
        function () {
          var ok = execCopyFallback(active, text)
          announce(
            ok
              ? 'Copied the changeset to the clipboard.'
              : 'Copy failed. Select the text and press Ctrl+C.',
          )
          return { ok: ok, text: text, filename: composed.changesetFilename, items: composed.items }
        },
      )
    }
    var ok = execCopyFallback(active, text)
    announce(
      ok ? 'Copied the changeset to the clipboard.' : 'Copy failed. Select the text and press Ctrl+C.',
    )
    return { ok: ok, text: text, filename: composed.changesetFilename, items: composed.items }
  }

  /**
   * Downloads the pending changeset .md as a file, the same bytes copyPendingChangeset
   * puts on the clipboard. opts: { identifier, onStatus(message) }.
   */
  function downloadPendingChangeset(doc, state, opts) {
    var o = opts || {}
    var active = doc || (typeof document !== 'undefined' ? document : null)
    var composed = composePendingChangeset(state, o.identifier)
    function announce(msg) {
      if (typeof o.onStatus === 'function') o.onStatus(msg)
      else if (active) showToast(active, msg, /fail|error|cannot|nothing/i.test(msg) ? 'error' : 'success')
    }
    if (!composed.ok) {
      announce('Nothing to download: ' + (composed.errors || []).join(' '))
      return { ok: false, errors: composed.errors || [] }
    }
    if (active && active.body && typeof Blob !== 'undefined') {
      var blob = new Blob([composed.changesetText], { type: 'text/markdown;charset=utf-8' })
      var url = URL.createObjectURL(blob)
      var anchor = active.createElement('a')
      anchor.href = url
      anchor.download = composed.changesetFilename
      active.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(function () {
        URL.revokeObjectURL(url)
      }, 1000)
    }
    announce('Downloaded ' + composed.changesetFilename + '.')
    return { ok: true, filename: composed.changesetFilename, items: composed.items }
  }

  function composeExport(state, identifier) {
    var reviewer =
      identifier && String(identifier).trim() ? String(identifier).trim() : getReviewerName()
    var drafts = state && state.store ? state.store.drafts() : []
    var model = state && state.modelTitle ? state.modelTitle : 'Model'
    var reviewerSlug = slugify(reviewer) || 'reviewer'

    var exportMeta = Object.assign({}, (state && state.meta) || {}, {
      source_knowledge: model,
      artifact: (state && state.artifactName) || model + '_console.html',
      artifact_version: CONSOLE_VERSION,
      exported_at: (state && state.exportedAt) || new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
      author: reviewer,
      feedback_slug: reviewerSlug,
      viewer: 'nn-console@' + CONSOLE_VERSION,
    })
    if (!nonEmptyString(exportMeta.changesBlueprintVersion)) {
      return { ok: false, errors: [CHANGES_VERSION_MISSING] }
    }
    if (state && (state.sourceSha256 || (state.meta && state.meta.sha256))) {
      exportMeta.source_sha256 = state.sourceSha256 || state.meta.sha256
    }
    // The console's own identity travels with the export: the nonce names which console,
    // the secret (from the payload meta) is what seals a human verdict.
    var consoleIdentity = consoleIdentityOf(state && state.meta)
    if (consoleIdentity.nonce) exportMeta.consoleNonce = consoleIdentity.nonce
    if (consoleIdentity.secret) exportMeta.consoleSecret = consoleIdentity.secret

    if (!reviewer || reviewer === DEFAULT_REVIEWER_NAME) {
      return { ok: false, errors: ['Reviewer identifier is required.'] }
    }
    var verdictProblem = verdictDraftProblem(drafts)
    if (verdictProblem) {
      return { ok: false, errors: [verdictProblem] }
    }
    var acceptProblem = acceptWarningsDraftProblem(drafts)
    if (acceptProblem) {
      return { ok: false, errors: [acceptProblem] }
    }
    var blockingProblem = absentElementProblem(
      drafts,
      state && state.modelId,
      state && state.elements,
      coveredModelIdsOf(state && state.meta),
    )
    if (blockingProblem) {
      return { ok: false, errors: [blockingProblem] }
    }

    var stamp = changesetStampOf(
      state && state.exportedAt ? new Date(state.exportedAt) : new Date(),
    )
    var changesetMd = serializeChangesetMarkdown(
      exportMeta,
      drafts,
      state && state.modelId,
      state && state.elements,
    )
    var modelSlug = modelSlugOf(state)
    var changesetFilename = modelSlug + '_' + reviewerSlug + '_' + stamp + '_changes_NN.md'

    return {
      ok: true,
      changesetText: changesetMd,
      changesetFilename: changesetFilename,
      items: drafts.length,
    }
  }

  function renderErrors(doc, errors) {
    var errorContainer = doc.querySelector('#nn-feedback-modal [data-nn="errors"]')
    if (!errorContainer) return
    if (!errors || !errors.length) {
      errorContainer.innerHTML = ''
      errorContainer.style.display = 'none'
      return
    }
    errorContainer.innerHTML =
      '<strong>Validation errors:</strong><ul>' +
      errors
        .map(function (e) {
          return '<li>' + escapeHtml(e) + '</li>'
        })
        .join('') +
      '</ul>'
    errorContainer.style.display = 'block'
  }

  function downloadChangesetExport(doc, state) {
    var identifierInput = doc.querySelector('#nn-feedback-modal [data-nn="identifier"]')
    var identifier =
      identifierInput && identifierInput.value ? String(identifierInput.value).trim() : ''
    var composed = composeExport(state, identifier)
    if (!composed.ok) {
      renderErrors(doc, composed.errors)
      return composed
    }
    renderErrors(doc, [])
    var blob = new Blob([composed.changesetText], { type: 'text/markdown;charset=utf-8' })
    var url = URL.createObjectURL(blob)
    var anchor = doc.createElement('a')
    anchor.href = url
    anchor.download = composed.changesetFilename
    doc.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(function () {
      URL.revokeObjectURL(url)
    }, 1000)
    return { ok: true, filename: composed.changesetFilename, items: composed.items }
  }

  function copyChangesetPrompt(doc, state) {
    var modal = doc.getElementById('nn-feedback-modal')
    state = state || (doc && doc.__nnConsoleState) || activeState || {}
    var status = modal && modal.querySelector('[data-nn="copy-status"]')
    var textarea = modal && modal.querySelector('[data-nn="changeset-preview"]')
    function announce(msg) {
      if (status) status.textContent = msg
    }
    var composed = composeExport(state, _readIdentifier(modal))
    if (!composed.ok) {
      announce('Cannot copy: fix the validation errors first.')
      return composed
    }
    // The clipboard receives exactly the changeset bytes the download would
    // contain — never a wrapper prompt.
    var changesetText = composed.changesetText
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        navigator.clipboard.writeText(changesetText).then(
          function () {
            announce('Copied changeset to clipboard.')
          },
          function () {
            announce(fallbackCopy(doc, textarea, changesetText))
          },
        )
        return composed
      }
      announce(fallbackCopy(doc, textarea, changesetText))
    } catch {
      announce('Copy failed. Select the text and press Ctrl+C.')
    }
    return composed
  }

  function copyTextToClipboard(doc, text) {
    var win = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null)
    var nav =
      typeof navigator !== 'undefined' && navigator.clipboard
        ? navigator
        : win && win.navigator
          ? win.navigator
          : typeof navigator !== 'undefined'
            ? navigator
            : null
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      return nav.clipboard.writeText(text).then(
        function () {
          return true
        },
        function () {
          return execCopyFallback(doc, text)
        },
      )
    }
    return Promise.resolve(execCopyFallback(doc, text))
  }

  function execCopyFallback(doc, text) {
    if (!doc || !doc.body) return false
    var ta = doc.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    ta.style.top = '0'
    doc.body.appendChild(ta)
    ta.focus()
    ta.select()
    var ok = false
    try {
      ok = typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false
    } catch {
      ok = false
    }
    ta.remove()
    return !!ok
  }

  function composeAgentPrompt(state) {
    state =
      state || (typeof document !== 'undefined' && document.__nnConsoleState) || activeState || {}
    var meta = isObject(state && state.meta) ? state.meta : {}
    var models = Array.isArray(meta.models) ? meta.models : []
    var elements = state && state.elements
    var drafts = state && state.store ? state.store.drafts() : []
    var domainOrModel = (state && state.modelTitle) || 'Domain Model'
    // Only a resolved version is stated. A console covering several models has no single
    // version, and a fallback here reads to the agent as the domain's real one.
    var version = state && state.modelVersion ? String(state.modelVersion) : ''
    var reviewer = getReviewerName()

    // One plan per draft: the summary table and the normative changeset below are the same
    // resolution, so they cannot disagree about a target. The covered model ids are what makes
    // an absent element record prove absence instead of a partial payload.
    var coveredModelIds = coveredModelIdsOf(meta)
    var plans = drafts.map(function (d, i) {
      return draftPlan(d, i, state && state.modelId, reviewer, elements, coveredModelIds)
    })
    var targetAddresses = []
    var targetModels = []
    var problems = []
    plans.forEach(function (plan, i) {
      // A run request carries no target to resolve: it is an action the agent performs, so
      // it contributes no address and can never be a blocking problem.
      if (plan.target && targetAddresses.indexOf(plan.target) === -1) {
        targetAddresses.push(plan.target)
      }
      var record = modelRecordOf(meta, plan.model)
      if (record && targetModels.indexOf(plan.model) === -1) targetModels.push(plan.model)
      var label = '- `' + (plan.id || 'c-' + String(i + 1).padStart(2, '0')) + '`: '
      if (plan.problem) problems.push(label + plan.problem)
      var isProvisionalRequest = drafts[i] && drafts[i].kind === 'new' &&
        drafts[i].concept === 'Step Request' && drafts.some(function (d) {
          return d && d.kind === 'run_start' && d.run && String(d.run) === String(plan.model)
        })
      if (plan.target && models.length > 0 && !record && !isProvisionalRequest) {
        // The console lists its own models: a target outside that list is a change no
        // reader of this console can resolve, and `apply_change` rejects it.
        problems.push(
          label +
            'model `' +
            plan.model +
            '` is not one of the models this console covers, so the target resolves to nothing',
        )
      }
    })

    var lines = []
    lines.push('# AI Agent Instructions: Apply Domain Console Changeset')
    lines.push('')
    lines.push('## Target Domain & Entity')
    lines.push('- **Domain / Model**: ' + domainOrModel)
    // The declared `workspace_id` is the domain's own identity, readable in its
    // `domaiNN_NN.md`.
    if (nonEmptyString(meta.workspaceId))
      lines.push('- **Workspace ID**: `' + meta.workspaceId + '`')
    // `meta.domainId` is not fabricated: it is the console's own identity. The exporter
    // stamps the base and the shell appends the scope to key its draft store
    // (`draftStoreId`), and by design it is never written into the domain documents. So it
    // is emitted as what it is — the console scope — and never as the domain's identity.
    if (nonEmptyString(meta.domainId)) {
      lines.push(
        '- **Console Scope**: `' +
          draftStoreId(meta.domainId, consoleScopeMeta(meta)) +
          '` — the id this console keys its draft store by; it identifies the console, not the domain',
      )
    }
    // The copy that exported this console: the same domaiNN is often open in several folders.
    if (state && state.origin && nonEmptyString(state.origin.root)) {
      lines.push(
        '- **Console Copy**: ' + copyBadgeText(state.origin) + ' — exported from `' + state.origin.root + '`',
      )
    }
    if (version) {
      lines.push('- **Version**: ' + version)
    } else if (models.length > 1) {
      lines.push(
        '- **Version**: not available — this console covers ' +
          models.length +
          " models, so it has no single version; use each target model's own `knowledge_version`",
      )
    }
    if (targetModels.length > 0) {
      lines.push('- **Target Models**:')
      targetModels.forEach(function (id) {
        var record = modelRecordOf(meta, id) || {}
        var file =
          record.filePath && String(record.filePath).charAt(0) !== '<'
            ? String(record.filePath)
            : ''
        var at = file ? ' — `' + file + '`' : ''
        var atVersion = record.version ? ' (' + record.version + ')' : ''
        lines.push('  - `' + id + '`' + at + atVersion)
      })
    }
    if (targetAddresses.length > 0) {
      lines.push('- **Target Canonical Addresses**:')
      targetAddresses.forEach(function (addr) {
        lines.push('  - `' + addr + '`')
      })
    }
    lines.push('')

    if (problems.length > 0) {
      lines.push('## Blocking Problems')
      lines.push(
        'These drafts name a target this console cannot resolve, so the changeset below cannot be applied as it stands:',
      )
      problems.forEach(function (line) {
        lines.push(line)
      })
      lines.push('')
    }

    lines.push(
      '## Changeset Summary (' +
        drafts.length +
        ' modification' +
        (drafts.length === 1 ? '' : 's') +
        ')',
    )
    if (drafts.length === 0) {
      lines.push(
        'No pending modifications recorded in the console snapshot. Domain state is current.',
      )
    } else {
      lines.push('| Kind | Target Address | Field | Proposed / Details | Notes |')
      lines.push('| :--- | :--- | :--- | :--- | :--- |')
      drafts.forEach(function (d, i) {
        var plan = plans[i] || {}
        // A run request has no target to resolve: its row names the procedure it starts, so
        // the table never reports the action as a change the agent could not place.
        var addr = isPendingAction(d)
          ? plan.target || d.procedure || d.run || '-'
          : plan.target || '(unresolved)'
        var field = plan.field || d.field || '-'
        var proposed =
          d.proposed !== undefined ? formatChangesetValue(d.proposed) : d.comment || '-'
        var note =
          d.comment && d.proposed !== undefined ? String(d.comment).replace(/\n/g, ' ') : '-'
        lines.push(
          '| `' +
            d.kind +
            '` | `' +
            addr +
            '` | `' +
            field +
            '` | ' +
            proposed +
            ' | ' +
            note +
            ' |',
        )
      })
    }
    lines.push('')

    // The placeholder names nobody: the engine refuses a changeset signed by it
    // (GATE_REVIEWER_REQUIRED), so no changeset is embedded until a name is set (#606).
    var unnamed = !reviewer || reviewer === DEFAULT_REVIEWER_NAME
    var exportMeta = {
      source_knowledge: domainOrModel,
      title: 'Review Changes: ' + domainOrModel,
      author: reviewer,
      changesBlueprintVersion: meta.changesBlueprintVersion || 'V_0-1-0',
      includeRunRequests: true,
    }
    // A run request is not a change, but it is still sent: its own group is the file the
    // agent reads to start the procedure (saveChangesToDomain writes it the same way), so the
    // serializer has to emit NN Run Request blocks for it — and a pending set made only of
    // run requests would otherwise embed a document whose body holds no block at all.
    if (drafts.length > 0 && drafts.every(isPendingAction)) {
      exportMeta.modelId = RUN_REQUESTS_MODEL
    }
    if (unnamed && drafts.length > 0) {
      lines.push('### Normative Changeset Document')
      lines.push(
        'Not included: no reviewer name is set. Type your reviewer name in the console header, then copy this prompt again.',
      )
      lines.push('')
    }
    try {
      var changesetDoc = unnamed
        ? ''
        : serializeChangesetMarkdown(exportMeta, drafts, state && state.modelId, elements)
      if (changesetDoc && drafts.length > 0) {
        lines.push('### Normative Changeset Document (`_changes_NN.md`)')
        lines.push('```markdown')
        lines.push(changesetDoc.trim())
        lines.push('```')
        lines.push('')
      }
    } catch {
      /* ignore if markdown generation fails */
    }

    // The steps a domain workspace actually has: `apply_change` applies the document and
    // regenerates the console, and `regenerate_console` rebuilds it alone. A domain has no
    // package.json, `scripts/` or npm build, so naming one would send the agent nowhere.
    lines.push('## Actionable Instructions for AI Assistant')
    if (drafts.some(function (d) { return d && d.kind === 'run_start' })) {
      lines.push('Pass the changeset document above to import_console as changeset with apply and consume: it starts each NN Run Request under its run id, writes the Step Requests and consumes them in order, and replaying it is safe. When the saved console file is available, pass it as path instead.')
      lines.push('')
    }
    lines.push(
      '1. Inspect and validate the requested modifications against the target domain blueprints and schemas.',
    )
    lines.push(
      "2. Save the document above as a `_changes_NN.md` file and pass its path to the `nn-mcp` tool `apply_change` (`changeset`), or edit the target model's document in the domain directly.",
    )
    lines.push(
      "   - Preserve each element's canonical address and `base_hash`: a hash that moved on rejects the change.",
    )
    lines.push(
      '3. If you edited the documents directly, regenerate the console with `regenerate_console`; `apply_change` already regenerates it for the domain it applied to.',
    )
    lines.push(
      '4. Report every skipped change and its reason. If something was skipped, ask for a new export that carries only the skipped changes.',
    )

    return lines.join('\n')
  }

  function copyAgentPrompt(doc, state) {
    var active = doc || (typeof document !== 'undefined' ? document : null)
    state = state || (active && active.__nnConsoleState) || activeState || {}
    var promptText = composeAgentPrompt(state)
    var draftsCount = state && state.store ? state.store.drafts().length : 0

    return copyTextToClipboard(active, promptText).then(function (ok) {
      if (ok) {
        showToast(active, 'Copied! Prompt for AI agent is ready in clipboard.', 'success')
      } else {
        showToast(active, 'Copy failed. Select the text and copy manually.', 'error')
      }
      return { ok: !!ok, prompt: promptText, items: draftsCount }
    })
  }

  function downloadFallback(doc, htmlContent, filename, draftsCount) {
    if (doc && doc.createElement && typeof Blob !== 'undefined') {
      var blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' })
      var url =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(blob)
          : ''
      if (url) {
        var anchor = doc.createElement('a')
        anchor.href = url
        anchor.download = filename
        if (doc.body) doc.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        setTimeout(function () {
          URL.revokeObjectURL(url)
        }, 1000)
      }
    }
    showToast(doc, 'Sent: ' + filename + ' — attach it to your reply', 'success')
    return {
      ok: true,
      method: 'download',
      filename: filename,
      html: htmlContent,
      draftsCount: draftsCount,
    }
  }

  // The UI state a snapshot (and a reload) carries: what the person is looking at right now.
  // `savedUiState` is the fallback for a tab the live page cannot report.
  function liveUiState(active, state, savedUiState) {
    var saved = isObject(savedUiState) ? savedUiState : {}
    var searchEl = active.getElementById('nn-search')
    return {
      activeTab:
        state && state.tabs && typeof state.tabs.current === 'function'
          ? state.tabs.current()
          : saved.activeTab || 'explorer',
      searchQuery: searchEl ? searchEl.value : (state && state.activeSearchQuery) || '',
      reviewer: getReviewerName(),
      selectedElementId: (state && state.focusedElementId) || null,
      savedAt: new Date().toISOString(),
    }
  }

  // Writes a plain-JSON data slot, creating it right after the model slot when the page (an
  // older shell, or a console never saved) had none.
  function writeJsonSlot(active, id, text) {
    var slot = active.getElementById(id)
    if (!slot) {
      var anchor = active.getElementById('nn-model')
      if (!anchor || !anchor.parentNode) return false
      slot = active.createElement('script')
      slot.setAttribute('type', 'application/json')
      slot.id = id
      anchor.parentNode.insertBefore(slot, anchor.nextSibling)
    }
    slot.textContent = '\n' + text + '\n'
    return true
  }

  // The nn-drafts slot: plain JSON an agent reads directly.
  function writeDraftsSlot(active, json) {
    return writeJsonSlot(active, 'nn-drafts', json)
  }

  function saveSnapshot(doc, state, options) {
    var opts = options || {}
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return Promise.resolve({ ok: false, error: 'Document unavailable' })
    state = state || (active && active.__nnConsoleState) || activeState || {}

    // 1. Synchronize state into the slots: the model (compressed) into nn-model, the
    // drafts and UI state (plain JSON an agent reads directly) into nn-drafts. The model
    // always starts from the decoded payload, never from the compressed slot text.
    var modelSlot = active.getElementById('nn-model')
    if (!modelSlot) {
      return Promise.resolve({ ok: false, error: 'Element #nn-model not found' })
    }

    var currentModel
    var savedDrafts
    try {
      currentModel = JSON.parse(modelSlotText(active) || '{}')
      savedDrafts = parseDraftsSlot(slotText(active, 'nn-drafts'))
    } catch (err) {
      return Promise.resolve({ ok: false, error: (err && err.message) || String(err) })
    }
    if (!isObject(currentModel)) {
      return Promise.resolve({
        ok: false,
        error: 'nn-console: the nn-model slot must decode to a JSON object',
      })
    }
    var savedUiState = isObject(savedDrafts.uiState) ? savedDrafts.uiState : {}

    var drafts =
      state && state.store
        ? state.store.drafts()
        : Array.isArray(savedDrafts.drafts)
          ? savedDrafts.drafts
          : []
    currentModel.meta = Object.assign({}, currentModel.meta || {}, (state && state.meta) || {})
    if (state && Array.isArray(state.elements))
      currentModel.elements = state.elements.map(withoutRuntimeKeys)
    if (state && Array.isArray(state.matrices)) currentModel.matrices = state.matrices
    if (state && Array.isArray(state.changes)) currentModel.changes = state.changes

    var uiState = liveUiState(active, state, savedUiState)
    // Seal the pending set with this console's secret, so `import_console` can tell a saved
    // console's drafts from a slot edited outside it (UP-19).
    var snapshotIdentity = consoleIdentityOf(currentModel.meta)
    if (snapshotIdentity.secret) {
      uiState.consoleNonce = snapshotIdentity.nonce
      uiState.consoleSecret = snapshotIdentity.secret
      uiState.consoleSeal = hmacSha256Hex(
        snapshotIdentity.secret,
        consoleSnapshotPayload({
          nonce: snapshotIdentity.nonce,
          domainId: (currentModel.meta && currentModel.meta.domainId) || '',
          reviewer: uiState.reviewer || '',
          drafts: drafts,
        }),
      )
    }

    var modelJson = JSON.stringify(currentModel)
    var draftsJson = JSON.stringify({ drafts: drafts, uiState: uiState }).replace(/</g, '\\u003c')

    return encodeModelText(modelJson).then(
      function (encoded) {
        modelSlot.textContent = '\n' + encoded + '\n'
        if (decodedModels) decodedModels.set(active, modelJson)
        writeDraftsSlot(active, draftsJson)
        return writeSnapshot(active, state, opts, drafts)
      },
      function (err) {
        return { ok: false, error: (err && err.message) || String(err) }
      },
    )
  }

  /**
   * The ONE export action: everything pending leaves in a single file — the console
   * itself, with its pending model changes AND run requests inside it. `import_console`
   * already reads that one file for both, so no pending work ever needs a second path.
   * A pending set the agent would reject is never written: the review dialog opens with
   * the reason instead.
   */
  function sendPending(doc, state) {
    var active = doc || (typeof document !== 'undefined' ? document : null)
    var current = state || (active && active.__nnConsoleState) || activeState || {}
    // Nothing pending is nothing to send: the button is disabled, and the API refuses
    // the same call so a programmatic click can never write an empty-console file.
    if (pendingSummaryOf(current).total === 0) return { ok: false, reason: 'nothing-to-send' }
    var problem = pendingBlockingProblem(current)
    if (problem) {
      var modal =
        active && active.getElementById ? active.getElementById('nn-feedback-modal') : null
      if (modal) {
        openExportModal(active, current)
        renderErrors(active, [problem])
      } else if (active) {
        showToast(active, problem, 'error')
      }
      return { ok: false, errors: [problem] }
    }
    // The file must name who sent it, or import_console refuses it: ask once, keep the answer.
    if (active && getReviewerName() === DEFAULT_REVIEWER_NAME) {
      return askReviewerName(active).then(function (name) {
        return name ? saveSnapshot(active, current) : { ok: false, reason: 'cancelled' }
      })
    }
    return saveSnapshot(active, current)
  }

  /**
   * The drafts of a direct save, grouped by the changeset each one belongs to: one group per
   * model, plus one group for the run requests (a run start or a handoff), which belong to no
   * model at all. A run request is an ACTION, not a mutation, but it still travels to
   * `changes/` so the person can keep working without the agent in front of them; see
   * `RUN_REQUESTS_MODEL` for the name that group's changeset is filed under. One changeset
   * per model means a verdict on one episode never travels in another episode's file (UP-12).
   */
  function changeGroupsOf(state) {
    var drafts =
      state && state.store && typeof state.store.drafts === 'function' ? state.store.drafts() : []
    var order = []
    var byModel = {}
    drafts.forEach(function (d) {
      if (!d) return
      var model
      if (isPendingAction(d)) {
        model = RUN_REQUESTS_MODEL
      } else {
        // A verdict names its subject in `target` (model or model@element); every other draft
        // resolves through its element address.
        var target = d.kind === 'verdict' && nonEmptyString(d.target) ? oneLine(d.target) : ''
        model = target
          ? target.split('@')[0]
          : draftIdentity(d, state && state.modelId, state && state.elements).model
      }
      if (!byModel[model]) {
        byModel[model] = []
        order.push(model)
      }
      byModel[model].push(d)
    })
    return order.map(function (model) {
      return { model: model, drafts: byModel[model], runRequests: model === RUN_REQUESTS_MODEL }
    })
  }

  /** Whether this page can write into a domaiNN folder, and why not when it cannot. */
  function directSaveSupport(state, win) {
    var w = win || (typeof window !== 'undefined' ? window : null)
    if (!(state && state.meta && nonEmptyString(state.meta.workspaceId))) {
      return {
        available: false,
        reason: 'This console carries no workspace id (a scoped view): use Send instead.',
      }
    }
    if (!w || typeof w.showDirectoryPicker !== 'function' || !w.nnFsa) {
      return {
        available: false,
        reason: 'Needs a browser with File System Access (Chrome or Edge): use Send instead.',
      }
    }
    return { available: true, reason: '' }
  }

  function compactStampOf(date) {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  }

  // The two texts offered after a direct save: a phrase for the user's AI agent, and a note
  // for whoever administers the domaiNN when the user cannot reach an agent.
  function savedChangesTexts(files, workspaceId) {
    var where = files.join(', ')
    var domain = nonEmptyString(workspaceId) ? ' (domaiNN ' + workspaceId + ')' : ''
    return {
      agent: 'Apply the changeset' + (files.length > 1 ? 's ' : ' ') + where,
      admin: 'I have saved changes in ' + where + domain + '. They are pending to be applied.',
    }
  }

  // Stays on screen (unlike a toast) until dismissed: the user needs time to copy a text.
  function showSavedChangesNotice(doc, files, texts) {
    if (!doc || !doc.body || typeof doc.createElement !== 'function') return null
    var old = doc.querySelector('[data-nn="saved-changes"]')
    if (old && old.parentNode) old.parentNode.removeChild(old)
    var box = doc.createElement('div')
    box.setAttribute('data-nn', 'saved-changes')
    box.setAttribute('role', 'status')
    box.style.cssText =
      'position:fixed;right:16px;bottom:64px;z-index:10000;width:380px;max-width:calc(100vw - 32px);' +
      'padding:14px 16px;border-radius:6px;background:#171717;color:#ffffff;font-size:13px;' +
      'box-shadow:0 10px 30px rgba(0,0,0,.25);font-family:var(--nn-font, sans-serif);line-height:1.4;'
    function line(text, weight) {
      var p = doc.createElement('div')
      p.style.cssText = 'margin:0 0 8px;' + (weight ? 'font-weight:' + weight + ';' : '')
      p.textContent = text
      return p
    }
    function copyRow(label, key, text) {
      var row = doc.createElement('div')
      row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:0 0 6px;'
      var btn = doc.createElement('button')
      btn.type = 'button'
      btn.setAttribute('data-nn', key)
      btn.textContent = label
      btn.title = text
      btn.style.cssText =
        'flex:none;padding:4px 10px;border-radius:4px;border:1px solid #ffffff55;' +
        'background:transparent;color:#ffffff;font:inherit;cursor:pointer;'
      btn.addEventListener('click', function () {
        copyTextToClipboard(doc, text).then(function (ok) {
          showToast(doc, ok ? 'Copied!' : 'Copy failed. Select the text and copy manually.', ok ? 'success' : 'error')
        })
      })
      var preview = doc.createElement('span')
      preview.style.cssText = 'opacity:.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
      preview.textContent = text
      row.appendChild(btn)
      row.appendChild(preview)
      return row
    }
    box.appendChild(line('Changes saved in ' + files.join(', '), '600'))
    box.appendChild(line('Paste this to your AI agent, or send the second text to your administrator.'))
    box.appendChild(copyRow('Copy for agent', 'copy-agent-phrase', texts.agent))
    box.appendChild(copyRow('Copy for admin', 'copy-admin-text', texts.admin))
    var close = doc.createElement('button')
    close.type = 'button'
    close.setAttribute('data-nn', 'close')
    close.setAttribute('aria-label', 'Dismiss')
    close.textContent = '×'
    close.style.cssText =
      'position:absolute;top:6px;right:8px;background:none;border:0;color:#ffffff;font-size:18px;cursor:pointer;'
    close.addEventListener('click', function () {
      if (box.parentNode) box.parentNode.removeChild(box)
    })
    box.appendChild(close)
    doc.body.appendChild(box)
    return box
  }

  /**
   * Writes the pending model changes straight into the connected domaiNN's `changes/`
   * folder through nn-fsa, one sealed changeset per model, and drops the drafts it wrote.
   * The folder is asked for once (the handle is remembered per workspace) and must be the
   * domaiNN this console was exported from. Every group is composed before anything is
   * written, so a refused group writes nothing at all. Run starts and handoffs are written
   * too, in their own changeset under `RUN_REQUESTS_MODEL`, so a procedure can be advanced
   * with no agent in front of the person.
   * opts: { win, store, reviewer, now } — injectable for tests.
   */
  function saveChangesToDomain(doc, state, opts) {
    var o = opts || {}
    var active = doc || null
    var current = state || (active && active.__nnConsoleState) || activeState || {}
    var win =
      o.win || (active && active.defaultView) || (typeof window !== 'undefined' ? window : null)
    function fail(reason, message) {
      if (message) showToast(active, message, 'error')
      return Promise.resolve({ ok: false, reason: reason, message: message || '' })
    }

    var support = directSaveSupport(current, win)
    if (!support.available) {
      var unavailable =
        !current.meta || !nonEmptyString(current.meta.workspaceId) ? 'no-workspace' : 'fsa-unavailable'
      return fail(unavailable, support.reason)
    }
    var groups = changeGroupsOf(current)
    if (!groups.length) return fail('nothing-to-save', 'No model change is pending.')
    var problem = pendingBlockingProblem(current)
    if (problem) return fail('blocked', problem)

    var reviewer = nonEmptyString(o.reviewer) ? String(o.reviewer).trim() : getReviewerName()
    var composed = groups.map(function (g) {
      var scoped = Object.assign({}, current, {
        store: {
          drafts: function () {
            return g.drafts.slice()
          },
        },
      })
      // A run-request changeset is filed under its own model id, or the runner cannot tell
      // which procedure it asks for from the file name alone.
      if (g.runRequests) {
        scoped = Object.assign({}, scoped, {
          modelId: RUN_REQUESTS_MODEL,
          meta: Object.assign({}, current.meta, { modelId: RUN_REQUESTS_MODEL }),
        })
      }
      return composeChangesetExport(scoped, reviewer)
    })
    for (var i = 0; i < composed.length; i++) {
      if (!composed[i].ok) return fail('refused', (composed[i].errors || []).join(' '))
    }

    var store = o.store || null
    if (!store && typeof win.nnFsa.createIndexedDbStore === 'function') {
      try {
        store = win.nnFsa.createIndexedDbStore(null)
      } catch {
        store = null
      }
    }
    var writer = win.nnFsa.createWriter({ win: win, store: store })
    var workspaceId = String(current.meta.workspaceId)
    var base = (typeof o.now === 'function' ? o.now() : new Date()).getTime()

    return Promise.resolve(writer.restore(workspaceId))
      .then(function (handle) {
        return handle ? { ok: true } : writer.connect(workspaceId)
      })
      .then(function (connected) {
        if (!connected || !connected.ok) {
          var reason = (connected && connected.reason) || 'aborted'
          if (reason === 'aborted') return { ok: false, reason: reason }
          return fail(reason, connectFailureMessage(reason, connected && connected.found, workspaceId))
        }
        var written = []
        // Sequential: a failure stops the run, and only what was written is dropped.
        return groups
          .reduce(function (chain, g, index) {
            return chain.then(function (stop) {
              if (stop) return stop
              return writer
                .writeChangeset({
                  workspaceId: workspaceId,
                  reviewer: reviewer,
                  // One second apart: the file name carries the stamp, and wx never overwrites.
                  stamp: compactStampOf(new Date(base + index * 1000)),
                  text: composed[index].text,
                })
                .then(function (res) {
                  if (!res || !res.ok) return res || { ok: false, reason: 'write-failed' }
                  written.push({ model: g.model, filename: res.filename, drafts: g.drafts })
                  return null
                })
            })
          }, Promise.resolve(null))
          .then(function (stop) {
            var ids = []
            written.forEach(function (w) {
              w.drafts.forEach(function (d) {
                if (d && d.id) ids.push(d.id)
              })
            })
            if (ids.length && current.store && typeof current.store.clearDrafts === 'function') {
              current.store.clearDrafts(ids)
            }
            if (ids.length && typeof current.refreshUi === 'function') current.refreshUi()
            var files = written.map(function (w) {
              return 'changes/' + w.filename
            })
            if (stop) {
              var msg =
                'Saved ' +
                written.length +
                ' of ' +
                groups.length +
                ' changesets; the next one failed (' +
                (stop.reason || 'write-failed') +
                ').'
              showToast(active, msg, 'error')
              return { ok: false, reason: stop.reason || 'write-failed', files: files }
            }
            var texts = savedChangesTexts(files, workspaceId)
            showSavedChangesNotice(active, files, texts)
            return { ok: true, files: files, texts: texts }
          })
      })
  }

  // The `_concept*` decoration boot puts on each element (rail colour and slot) is
  // runtime-only: it is recomputed on every boot and never belongs in the saved model.
  function withoutRuntimeKeys(element) {
    if (!isObject(element)) return element
    var out = {}
    Object.keys(element).forEach(function (key) {
      if (key.indexOf('_concept') !== 0) out[key] = element[key]
    })
    return out
  }

  // The page as exported, captured once per document before the first boot renders into
  // it: a save writes this shell plus the current slots, never the rendered screen, which
  // the next boot rebuilds from nn-model anyway.
  var exportedShells = typeof WeakMap === 'function' ? new WeakMap() : null

  function captureExportedShell(active) {
    if (!exportedShells || !active || !active.documentElement) return
    if (exportedShells.has(active)) return
    exportedShells.set(active, active.documentElement.cloneNode(true))
  }

  // The data slots (non-executable scripts with an id) of the live document, written into
  // a copy of the exported shell; a slot the shell lacks (nn-drafts created by a save) goes
  // right after the slot that precedes it.
  function shellWithSlots(active) {
    var shell = exportedShells && exportedShells.get(active)
    if (!shell) return null
    var out = shell.cloneNode(true)
    out.removeAttribute('data-nn-console-booted')
    var previous = null
    Array.prototype.forEach.call(active.querySelectorAll('script[id][type]'), function (slot) {
      if (/javascript|module/i.test(slot.getAttribute('type') || '')) return
      var target = null
      Array.prototype.some.call(out.querySelectorAll('script[id]'), function (candidate) {
        if (candidate.id === slot.id) target = candidate
        return target !== null
      })
      if (target) {
        target.textContent = slot.textContent
      } else if (previous && previous.parentNode) {
        target = slot.cloneNode(true)
        previous.parentNode.insertBefore(target, previous.nextSibling)
      }
      if (target) previous = target
    })
    return out
  }

  // The file the console was opened from, when it was opened from disk. A `file:` page has
  // no writable handle for its own URL, but its NAME is what the save dialog must propose:
  // that is what makes the person overwrite this console instead of creating another one.
  function openedFileName(win) {
    var loc = win && win.location
    if (!loc || loc.protocol !== 'file:') return ''
    var path = String(loc.pathname || '')
    var name = path.slice(path.lastIndexOf('/') + 1)
    try {
      name = decodeURIComponent(name)
    } catch {
      /* a malformed escape keeps the raw name */
    }
    return /\.html?$/i.test(name) ? name : ''
  }

  // A separate database from the connected-folder handles: a snapshot is a file, never a
  // folder, and one entry exists per domaiNN and file name (nn-fsa `snapshotKey`).
  var SNAPSHOT_DB = 'nn-console-snapshot'

  function snapshotStore(win) {
    var api = win && win.nnFsa
    if (!api || typeof api.createIndexedDbStore !== 'function') return null
    try {
      return api.createIndexedDbStore(null, SNAPSHOT_DB)
    } catch {
      return null
    }
  }

  function consoleSnapshotKey(win, state, name) {
    var api = win && win.nnFsa
    if (!api || typeof api.snapshotKey !== 'function') return ''
    return api.snapshotKey({
      domainId: (state && state.meta && state.meta.domainId) || '',
      name: name,
    })
  }

  // The one save that asks: File System Access creates a handle only through a dialog. The
  // handle is remembered afterwards, so this runs at most once per console and file name.
  function writeThroughPicker(active, drafts, htmlContent, suggestedName, win, store, key) {
    return win
      .showSaveFilePicker({
        id: 'nn-console-snapshot',
        suggestedName: suggestedName,
        types: [
          {
            description: 'HTML Document',
            accept: { 'text/html': ['.html', '.htm'] },
          },
        ],
      })
      .then(
        function (handle) {
          return handle.createWritable().then(function (writable) {
            return writable.write(htmlContent).then(function () {
              return writable.close().then(function () {
                return rememberHandle(store, key, handle).then(function () {
                  showToast(
                    active,
                    'Sent: ' + (handle.name || suggestedName) + ' — attach it to your reply',
                    'success',
                  )
                  return {
                    ok: true,
                    method: 'file-system-access',
                    inPlace: true,
                    filename: handle.name || suggestedName,
                    html: htmlContent,
                    draftsCount: drafts.length,
                  }
                })
              })
            })
          })
        },
        function (err) {
          if (err && (err.name === 'AbortError' || err.code === 20)) {
            return { ok: false, aborted: true }
          }
          return downloadFallback(active, htmlContent, suggestedName, drafts.length)
        },
      )
  }

  function rememberHandle(store, key, handle) {
    if (!store || !key) return Promise.resolve()
    try {
      return Promise.resolve(store.set(key, handle)).then(
        function () {},
        function () {},
      )
    } catch {
      return Promise.resolve()
    }
  }

  // Serializes the exported shell with the (already synchronized) slots and writes it in
  // place through the File System Access API, or downloads it when that API is unavailable.
  // "In place" means the file this console was opened from: the first save picks it, its
  // handle is remembered, and every later save overwrites it with no dialog at all.
  function writeSnapshot(active, state, opts, drafts) {
    // 2. Serializes the document: the exported shell when boot captured one, else the
    // live document without its boot marker.
    var rootEl = active.documentElement
    var shell = shellWithSlots(active)
    var htmlContent
    if (shell) {
      htmlContent = '<!DOCTYPE html>\n' + shell.outerHTML
    } else {
      var hadBooted = rootEl ? rootEl.getAttribute('data-nn-console-booted') : null
      if (rootEl && hadBooted !== null) rootEl.removeAttribute('data-nn-console-booted')
      htmlContent = '<!DOCTYPE html>\n' + (rootEl ? rootEl.outerHTML : '')
      if (rootEl && hadBooted !== null) rootEl.setAttribute('data-nn-console-booted', hadBooted)
    }

    var win = (active && active.defaultView) || (typeof window !== 'undefined' ? window : null)

    // 3. The opened file's own name first: a title-derived name would create a second
    // console beside the one the person is looking at, which is the bug this avoids.
    var suggestedName =
      openedFileName(win) ||
      (opts && opts.suggestedName) ||
      (state && state.artifactName) ||
      (state && state.meta && state.meta.domainId ? state.meta.domainId + '_console.html' : '') ||
      (active.title ? slugify(active.title) + '.html' : '') ||
      'domaiNN_console.html'

    if (!suggestedName.endsWith('.html') && !suggestedName.endsWith('.htm')) {
      suggestedName += '.html'
    }

    var canUsePicker =
      win && typeof win.showSaveFilePicker === 'function' && opts.forceDownload !== true
    if (!canUsePicker) {
      return Promise.resolve(downloadFallback(active, htmlContent, suggestedName, drafts.length))
    }

    var store = snapshotStore(win)
    var key = consoleSnapshotKey(win, state, suggestedName)
    var fsa = win.nnFsa
    if (store && key && fsa && typeof fsa.saveToRememberedFile === 'function') {
      return fsa
        .saveToRememberedFile({ store: store, key: key, text: htmlContent })
        .then(function (saved) {
          if (!saved || !saved.ok) {
            return writeThroughPicker(active, drafts, htmlContent, suggestedName, win, store, key)
          }
          showToast(active, 'Saved in place: ' + (saved.filename || suggestedName), 'success')
          return {
            ok: true,
            method: 'file-system-access',
            inPlace: true,
            filename: saved.filename || suggestedName,
            html: htmlContent,
            draftsCount: drafts.length,
          }
        })
    }

    return writeThroughPicker(active, drafts, htmlContent, suggestedName, win, store, key)
  }

  /**
   * The one header control's menu, in the order a person needs it: send the file, copy
   * the prompt when a file cannot be attached, then read what will be sent. Each entry
   * carries its icon and the line that says what it produces, so the choice never rests
   * on an internal artifact name.
   */
  function menuIconSvg(name) {
    var svg = UI && typeof UI.icon === 'function' ? UI.icon(name, 14) : ''
    if (svg) return svg
    var icons =
      typeof nnIcons !== 'undefined' && nnIcons && typeof nnIcons.getSvg === 'function'
        ? nnIcons
        : null
    if (icons) return icons.getSvg(name, { size: 14 }) || ''
    return ''
  }

  function exportMenuItemsOf(summary, hasBlockingProblem, direct) {
    var pending = summary.total > 0
    var changes = summary.changes > 0
    var canWrite = Boolean(direct && direct.available)
    // A changeset names its author. Say so beside the item instead of refusing after the
    // click, which is where the person used to learn the field existed at all.
    var identifierProblem = reviewerIdentifierProblem()
    var items = [
      {
        key: 'copy-changeset',
        label: 'Copy changeset',
        icon: menuIconSvg('clipboard-copy'),
        help: !pending
          ? 'Nothing is pending: add a change or request a run first.'
          : hasBlockingProblem
            ? 'Blocked: a pending change would be rejected on apply. Review it first.'
            : 'Put the pending changeset .md (changes and run requests) on the clipboard to paste to your AI assistant.',
        disabled: !pending || Boolean(hasBlockingProblem) || Boolean(identifierProblem),
      },
      {
        key: 'download-changeset',
        label: 'Download changeset .md',
        icon: menuIconSvg('download'),
        help: !pending
          ? 'Nothing is pending: add a change or request a run first.'
          : hasBlockingProblem
            ? 'Blocked: a pending change would be rejected on apply. Review it first.'
            : 'Save the pending changeset .md as a file to attach or keep.',
        disabled: !pending || Boolean(hasBlockingProblem) || Boolean(identifierProblem),
      },
      {
        key: 'save-to-changes',
        label: 'Save Changes',
        icon: menuIconSvg('folder-check'),
        help: !canWrite
          ? (direct && direct.reason) || 'Direct save is not available here: use Send instead.'
          : identifierProblem
            ? identifierProblem
            : !changes
              ? 'No model change is pending.'
              : hasBlockingProblem
                ? 'Blocked: a pending change would be rejected on apply. Review it first.'
                : 'Write the changes straight into the domaiNN folder, one file per model: nothing to attach or paste.',
        disabled: !canWrite || !changes || Boolean(hasBlockingProblem) || Boolean(identifierProblem),
      },
      {
        key: 'send',
        label: 'Send',
        icon: menuIconSvg('upload'),
        help: !pending
          ? 'Nothing is pending: add a change or request a run first.'
          : hasBlockingProblem
            ? 'Blocked: a pending change would be rejected on apply. Review it first.'
            : 'Write this console, with ' +
              pendingSendLabel(summary.changes, summary.actions).replace(/^Send /, '') +
              ', as the one file the agent imports.',
        disabled: !pending || Boolean(hasBlockingProblem),
      },
      {
        key: 'copy-agent-prompt',
        label: 'Copy prompt',
        icon: menuIconSvg('sparkles'),
        help: 'Fallback for when you cannot attach a file: instructions plus the change document, for your agent.',
        disabled: false,
      },
      {
        key: 'review',
        label: 'Review what you copy · ' + summary.total,
        icon: menuIconSvg('review'),
        help: 'Read-only list of what will be copied, with per-item discard and the generated change document.',
        disabled: false,
      },
    ]
    return items
  }

  // ---- The connected domaiNN folder: panel and "Reload from disk" ---------------------

  // The console file a domaiNN's `regenerate_console` writes at the folder root.
  var CONSOLE_FILE = 'domaiNN_console.html'

  // Data slots a boot reads and a reload replaces together: swapping only the model would
  // pair new elements with the old schema, config and view facts.
  var RELOAD_SLOTS = ['nn-config', 'nn-schema', 'nn-model', 'nn-view-data']

  // The writer and handle store of the page's File System Access layer, or null.
  var folderStores = typeof WeakMap === 'function' ? new WeakMap() : null

  function domainFolderOf(win, store) {
    var fsa = win && win.nnFsa
    if (!fsa || typeof fsa.createWriter !== 'function') return null
    var backing = store || (folderStores && folderStores.get(win)) || null
    if (!backing && typeof fsa.createIndexedDbStore === 'function') {
      // One store (one IndexedDB connection) per page: the panel is mounted on every refresh.
      try {
        backing = fsa.createIndexedDbStore(null)
        if (folderStores) folderStores.set(win, backing)
      } catch {
        backing = null
      }
    }
    return { fsa: fsa, store: backing, writer: fsa.createWriter({ win: win, store: backing }) }
  }

  // What to tell the person when connecting the domaiNN folder did not work.
  function connectFailureMessage(reason, found, workspaceId) {
    if (reason === 'workspace-mismatch') {
      return (
        'That folder is another domaiNN (' +
        (found || 'no workspace_id') +
        '): pick the folder of ' +
        workspaceId +
        '.'
      )
    }
    return 'Could not connect the domaiNN folder (' + reason + ').'
  }

  var RELOAD_FAILURES = {
    'no-folder': 'No domaiNN folder is connected: connect it first.',
    'permission-denied':
      'The browser did not give access to the domaiNN folder. Use Re-authorize and confirm the prompt; your drafts are untouched.',
    'not-found':
      CONSOLE_FILE +
      ' is not in the connected folder. Ask your agent to regenerate the console; your drafts are untouched.',
    unreadable: CONSOLE_FILE + ' could not be read; your drafts are untouched.',
  }

  // The text of every executable script, in document order. Data slots (a non-JavaScript
  // type) and styles are not code, and a runtime-injected style must never count.
  function executableScriptsOf(root) {
    var out = []
    Array.prototype.forEach.call(root.querySelectorAll('script'), function (script) {
      var type = String(script.getAttribute('type') || '')
        .trim()
        .toLowerCase()
      if (type !== '' && !/javascript|module/.test(type)) return
      out.push(script.textContent || '')
    })
    return out
  }

  // Whether the file on disk carries different console code (bundle, views, app code) than
  // the page that is open: a reload swaps data only, so such a file must be reopened.
  function consoleCodeChanged(active, parsed) {
    var shell = exportedShells && exportedShells.get(active)
    var open = executableScriptsOf(shell || active.documentElement)
    var disk = executableScriptsOf(parsed)
    if (open.length !== disk.length) return true
    return open.some(function (text, index) {
      return text !== disk[index]
    })
  }

  // A note the panel keeps after a reload that found newer code, so the hint outlives the toast.
  var reloadNotes = typeof WeakMap === 'function' ? new WeakMap() : null

  /**
   * Replaces what this page shows with the console file on disk, without reopening it.
   *
   * Reads domaiNN_console.html from the connected folder, validates it completely, and
   * only then swaps every data slot the boot reads and boots again. Drafts survive
   * (localStorage, plus the nn-drafts slot written from the live store first); the active
   * tab, the search text and the selected element are kept as far as they still exist.
   * Newer console code (bundle, views, apps) is NOT loaded: that needs a reopen, and the
   * result says so (`codeChanged`). Every failure shows a toast and changes nothing.
   *
   * opts: { win, store } — injectable for tests.
   */
  function reloadFromDisk(doc, state, opts) {
    var o = opts || {}
    var active = doc || (typeof document !== 'undefined' ? document : null)
    var current = state || (active && active.__nnConsoleState) || activeState || {}
    var win = o.win || (active && active.defaultView) || null
    function fail(reason, message) {
      if (message) showToast(active, message, 'error')
      return { ok: false, reason: reason, message: message || '' }
    }
    if (!active) return Promise.resolve({ ok: false, reason: 'no-document', message: '' })
    if (!(current.meta && nonEmptyString(current.meta.workspaceId))) {
      return Promise.resolve(
        fail('no-workspace', 'This console carries no workspace id: it cannot be reloaded from a folder.'),
      )
    }
    var folder = win && typeof win.showDirectoryPicker === 'function' ? domainFolderOf(win, o.store) : null
    if (!folder) {
      return Promise.resolve(
        fail('fsa-unavailable', 'Reload from disk needs a browser with File System Access (Chrome or Edge).'),
      )
    }
    var workspaceId = String(current.meta.workspaceId)

    return folder.writer
      .readRootFile(workspaceId, CONSOLE_FILE)
      .then(function (read) {
        if (!read.ok) {
          return fail(read.reason, RELOAD_FAILURES[read.reason] || RELOAD_FAILURES.unreadable)
        }
        var Parser = win.DOMParser || (typeof DOMParser !== 'undefined' ? DOMParser : null)
        var parsed = Parser ? new Parser().parseFromString(read.text, 'text/html') : null
        if (!parsed || !parsed.getElementById('nn-model') || !parsed.getElementById('nn-config')) {
          return fail('unreadable', CONSOLE_FILE + ' is not a console file; your drafts are untouched.')
        }
        return decodeModelText(slotText(parsed, 'nn-model')).then(function (modelText) {
          var elementCount
          try {
            // Everything the boot parses is parsed here first: a bad file must fail now,
            // before the live page is touched.
            parseConfig(slotText(parsed, 'nn-config'))
            parseViewData(slotText(parsed, 'nn-view-data'))
            var slots = parseSlots(slotText(parsed, 'nn-schema'), modelText)
            var meta = isObject(slots.model.meta) ? slots.model.meta : {}
            if (nonEmptyString(meta.workspaceId) && String(meta.workspaceId) !== workspaceId) {
              return fail(
                'workspace-mismatch',
                CONSOLE_FILE + ' belongs to another domaiNN (' + meta.workspaceId + '); nothing changed.',
              )
            }
            elementCount = Array.isArray(slots.model.elements) ? slots.model.elements.length : 0
          } catch (err) {
            return fail(
              'unreadable',
              CONSOLE_FILE + ' could not be read (' + ((err && err.message) || err) + '); your drafts are untouched.',
            )
          }

          var codeChanged = consoleCodeChanged(active, parsed)
          var savedDrafts = parseDraftsSlot(slotText(active, 'nn-drafts'))
          var uiState = liveUiState(active, current, isObject(savedDrafts.uiState) ? savedDrafts.uiState : {})
          // The live drafts go into the slot the next boot seeds its store from, so a
          // browser without storage keeps them too and a cleared draft is never revived.
          writeDraftsSlot(
            active,
            JSON.stringify({ drafts: current.store ? current.store.drafts() : [], uiState: uiState }).replace(
              /</g,
              '\\u003c',
            ),
          )
          // What the page held before, so a failed boot can put it back.
          var previousModelText = decodedModels && decodedModels.has(active) ? decodedModels.get(active) : null
          var previousSlots = RELOAD_SLOTS.map(function (id) {
            var slot = active.getElementById(id)
            return { id: id, existed: !!slot, text: slot ? slot.textContent : '' }
          })
          RELOAD_SLOTS.forEach(function (id) {
            var text = slotText(parsed, id)
            var slot = active.getElementById(id)
            // The model keeps its own slot type; a data slot the open page lacks is created.
            if (slot) slot.textContent = text === '' ? '' : '\n' + text + '\n'
            else if (text !== '') writeJsonSlot(active, id, text)
          })

          var booted
          try {
            booted = boot(active, { modelText: modelText })
          } catch (err) {
            booted = { ok: false, error: err }
          }
          if (!booted || booted.ok === false) {
            var why = booted && booted.error && booted.error.message ? ' (' + booted.error.message + ')' : ''
            // Put the previous slots back and start the previous state again, so the page
            // is not left on new data with a broken boot.
            var restored = true
            try {
              previousSlots.forEach(function (prev) {
                var slot = active.getElementById(prev.id)
                if (prev.existed) {
                  if (slot) slot.textContent = prev.text
                  else writeJsonSlot(active, prev.id, prev.text)
                } else if (slot && slot.parentNode) {
                  slot.parentNode.removeChild(slot)
                }
              })
              var again = boot(active, previousModelText === null ? undefined : { modelText: previousModelText })
              if (!again || again.ok === false) restored = false
            } catch (restoreErr) {
              restored = false
            }
            return fail(
              'boot-failed',
              'The reloaded console could not start' +
                why +
                (restored
                  ? '. The previous version is back and your drafts are kept.'
                  : '. Your drafts are kept: reopen the file.'),
            )
          }
          if (reloadNotes) {
            if (codeChanged) {
              reloadNotes.set(
                active,
                'The file on disk carries newer console code. Reopen it to use that code.',
              )
            } else {
              reloadNotes.delete(active)
            }
          }
          showToast(
            active,
            'Reloaded from disk: ' +
              elementCount +
              ' elements.' +
              (codeChanged ? ' The file has newer console code: reopen it to use that.' : ''),
          )
          return { ok: true, elements: elementCount, codeChanged: codeChanged }
        })
      })
      .catch(function (err) {
        return fail('unreadable', 'Reload failed (' + ((err && err.message) || err) + '); your drafts are untouched.')
      })
  }

  function folderButton(active, label, role, onClick) {
    var button = active.createElement('button')
    button.type = 'button'
    button.className = 'btn btn-sm'
    button.setAttribute('data-role', role)
    button.textContent = label
    button.addEventListener('click', onClick)
    return button
  }

  // Remove the previous panel's listener when the actions are mounted again.
  var folderPanelOff = typeof WeakMap === 'function' ? new WeakMap() : null

  /**
   * The domaiNN folder panel: status, Connect, Re-authorize, Disconnect and Reload from
   * disk. It never prompts by itself; every button is a click. It repaints on the page's
   * domain-folder event, which an app panel announces too, so both always agree.
   *
   * opts: { win, store } — injectable for tests. Returns null when the console has no
   * workspace id (a scoped view), where there is no folder to show.
   */
  function buildFolderPanel(doc, state, opts) {
    var o = opts || {}
    var active = doc || (typeof document !== 'undefined' ? document : null)
    var current = state || (active && active.__nnConsoleState) || {}
    var win = o.win || (active && active.defaultView) || null
    if (!active || !(current.meta && nonEmptyString(current.meta.workspaceId))) return null
    var workspaceId = String(current.meta.workspaceId)
    var folder = win ? domainFolderOf(win, o.store) : null
    var canPick = !!(win && typeof win.showDirectoryPicker === 'function' && folder)

    var panel = active.createElement('div')
    panel.className = 'nn-folder-access'
    panel.setAttribute('data-nn', 'folder-access')
    var title = active.createElement('div')
    title.className = 'nn-folder-access-title'
    title.textContent = 'domaiNN folder'
    var status = active.createElement('div')
    status.className = 'nn-folder-access-status'
    var actions = active.createElement('div')
    actions.className = 'nn-folder-access-actions'
    var note = active.createElement('p')
    note.className = 'nn-folder-access-note'
    var msg = active.createElement('p')
    msg.className = 'nn-folder-access-msg'
    msg.setAttribute('role', 'status')
    ;[title, status, actions, note, msg].forEach(function (node) {
      panel.appendChild(node)
    })

    function say(text) {
      msg.textContent = text || ''
    }
    function changed() {
      if (folder && folder.fsa.announceDomainFolderChange) folder.fsa.announceDomainFolderChange(win)
      else repaint()
    }
    // Runs a click action; an unexpected failure shows in the panel and never throws.
    function act(work) {
      return Promise.resolve()
        .then(work)
        .catch(function (err) {
          say(String((err && err.message) || err))
        })
    }

    function repaint() {
      var describe = folder
        ? folder.fsa.describeDomainFolder(folder.writer, workspaceId)
        : Promise.resolve({ connected: false, name: '', permission: null })
      return describe.then(function (info) {
        status.textContent = info.connected ? 'Connected: ' + info.name : 'Not connected'
        status.setAttribute('data-connected', info.connected ? 'true' : 'false')
        actions.innerHTML = ''
        if (!canPick) {
          say('This browser cannot access folders (File System Access: Chrome or Edge).')
          return
        }
        if (!info.connected) {
          actions.appendChild(
            folderButton(active, 'Connect domaiNN folder', 'connect', function () {
              return act(function () {
                return folder.writer.connect(workspaceId).then(function (res) {
                  if (res && res.ok) {
                    say('')
                    return changed()
                  }
                  if (res && res.reason === 'aborted') return
                  say(connectFailureMessage(res && res.reason, res && res.found, workspaceId))
                })
              })
            }),
          )
        } else {
          if (info.permission !== 'granted') {
            note.textContent = 'The browser asks you to confirm access again.'
            actions.appendChild(
              folderButton(active, 'Re-authorize', 'reauthorize', function () {
                return act(function () {
                  return folder.writer.restore(workspaceId).then(function (handle) {
                    if (!handle) return changed()
                    return folder.fsa.ensurePermission(handle).then(function (permission) {
                      say(permission === 'granted' ? '' : 'Access was not granted.')
                      return changed()
                    })
                  })
                })
              }),
            )
          }
          var reload = folderButton(active, 'Reload from disk', 'reload', function () {
            return act(function () {
              return reloadFromDisk(active, active.__nnConsoleState || current, { win: win, store: folder.store })
            })
          })
          reload.title = 'Re-read ' + CONSOLE_FILE + ' from the folder. Drafts are kept.'
          actions.appendChild(reload)
          actions.appendChild(
            folderButton(active, 'Disconnect', 'disconnect', function () {
              return act(function () {
                return folder.fsa.forgetDomainFolder(folder.store, workspaceId).then(function (res) {
                  say(
                    res && res.ok
                      ? 'Disconnected. Save to changes/ will ask for the folder again.'
                      : 'Could not disconnect the folder.',
                  )
                  return changed()
                })
              })
            }),
          )
        }
        if (info.connected && info.permission === 'granted') note.textContent = ''
        var stored = reloadNotes && reloadNotes.get(active)
        if (stored) note.textContent = stored
      })
    }

    repaint()
    if (folder && typeof folder.fsa.onDomainFolderChange === 'function') {
      var off = folder.fsa.onDomainFolderChange(win, function () {
        if (!active.contains(panel)) return off()
        repaint()
      })
      var previous = folderPanelOff && folderPanelOff.get(active)
      if (previous) previous()
      if (folderPanelOff) folderPanelOff.set(active, off)
    }
    return panel
  }

  function mountNavbarActions(doc, state) {
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return null
    // A console that does not declare the export need gets no export surface at all:
    // the header action IS the export.
    var config = parseConfig(slotText(active, 'nn-config'))
    if (!hasNeed(config, 'feedback-export')) return null
    var target = active.getElementById('nn-navbar-actions')
    if (!target) {
      // The artifact shell always carries a navbar; a shell without one still gets the
      // actions, in the banner the export surface already owns.
      var host =
        (active.querySelector && active.querySelector('.nn-navbar')) ||
        active.getElementById('nn-feedback-banner') ||
        active.body
      if (host) {
        target = active.createElement('div')
        target.id = 'nn-navbar-actions'
        target.className = 'nn-navbar-actions'
        host.appendChild(target)
      }
    }
    if (!target || !UI || typeof UI.TopBarActions !== 'function') return null
    var newElementButton = active.querySelector('[data-nn="new-element"]')
    if (newElementButton && newElementButton.parentNode === target)
      target.removeChild(newElementButton)
    target.innerHTML = ''
    var summary = pendingSummaryOf(state)
    var blocking = pendingBlockingProblem(state)
    var actionsEl = UI.TopBarActions(
      {
        draftsCount: summary.total,
        sendLabel: summary.label,
        menuItems: exportMenuItemsOf(summary, blocking, directSaveSupport(state, active.defaultView)),
      },
      {
        doc: active,
        beforeItems: function () {
          return buildReviewerMenuField(active)
        },
        onSelect: function (key) {
          if (key === 'save-to-changes') saveChangesToDomain(active, state)
          else if (key === 'send') sendPending(active, state)
          else if (key === 'copy-agent-prompt') copyAgentPrompt(active, state)
          else if (key === 'review') openExportModal(active, state)
          else if (key === 'copy-changeset') copyPendingChangeset(active, state, { identifier: getReviewerName() })
          else if (key === 'download-changeset')
            downloadPendingChangeset(active, state, { identifier: getReviewerName() })
        },
        onOpenModal: function () {
          return openExportModal(active, state, { startTab: 'send' })
        },
      },
    )
    var identity = buildNavbarIdentity(active)
    if (identity) target.appendChild(identity)
    if (actionsEl) {
      // Save Changes and the domaiNN folder are ONE section: saving needs a folder, and the
      // folder row only means something as the second half of the save. They are wrapped in
      // a single `nn-actions-menu-section` so the menu reads them as one block instead of two
      // sibling entries. The panel stays a sibling of the button (a button may not nest
      // interactive controls), inside the wrapper the layout carries the grouping.
      var menu = actionsEl.querySelector('.nn-navbar-actions-menu')
      var saveItem = menu ? menu.querySelector('[data-nn-menu="save-to-changes"]') : null
      var folderPanel = menu ? buildFolderPanel(active, state) : null
      if (folderPanel) {
        folderPanel.classList.add('nn-actions-menu-folder')
        var section = active.createElement('div')
        section.className = 'nn-actions-menu-section'
        section.setAttribute('data-nn', 'save-section')
        if (saveItem && saveItem.parentNode) {
          saveItem.parentNode.insertBefore(section, saveItem)
          section.appendChild(saveItem)
          section.appendChild(folderPanel)
        } else {
          section.appendChild(folderPanel)
          menu.insertBefore(section, menu.firstChild)
        }
      }
      target.appendChild(actionsEl)
    }
    var exportOptions = active.querySelector('#nn-feedback-modal .nn-export-more-actions')
    if (exportOptions) {
      var previousSection = exportOptions.querySelector('[data-nn="save-section"]')
      if (previousSection) {
        var previousSave = previousSection.querySelector('[data-nn-export-option="save-to-changes"]')
        if (previousSave) exportOptions.insertBefore(previousSave, previousSection)
        previousSection.remove()
      }
      var saveItem = exportOptions.querySelector('[data-nn-export-option="save-to-changes"]')
      var folderPanel = buildFolderPanel(active, state)
      if (folderPanel && saveItem) {
        folderPanel.classList.add('nn-actions-menu-folder')
        var section = active.createElement('div')
        section.className = 'nn-actions-menu-section'
        section.setAttribute('data-nn', 'save-section')
        exportOptions.insertBefore(section, saveItem)
        section.appendChild(saveItem)
        section.appendChild(folderPanel)
      }
    }
    // The one Changes entry keeps its id: it is the menu's read-only review link, not a
    // second export control beside the action.
    var reviewItem = target.querySelector('[data-nn-menu="review"]')
    if (reviewItem) {
      reviewItem.id = 'nn-feedback-open'
      reviewItem.setAttribute('data-nn-bound', '1')
    }
    // Keep creation actions in the application header; moving this button into the
    // export dialog makes it look like part of the send/review workflow.
    if (newElementButton && newElementButton.parentNode !== target) {
      var navbar = active.querySelector('.nn-navbar')
      if (navbar) navbar.appendChild(newElementButton)
    }
    applyUnsentSignal(active, summary.total)
    return target
  }

  // A change `sources` value is a path plus an optional `#anchor`. Nothing resolves it
  // here, so the entry is marked `unchecked` and the dialog claims no status for it.
  function openSourceCitation(doc, source) {
    renderCitationDialog(doc, 'sources', [UI.citationOfEvidence(source, 'sources')])
  }

  // Renders the pending changes as change sheets — one ElementCard per draft,
  // collapsed except the newest — and refreshes the modal's counts.
  // The reviewer identifier belongs where Save already is. Save composes a changeset, and
  // a changeset without a real author is refused at the end of the click; the field that
  // refusal asks for used to live only in the header and the Review dialog, so the menu
  // could reject work with nowhere to sign it. The menu now carries the field, and the
  // items that need it say so before they are pressed.
  function reviewerIdentifierProblem() {
    var name = getReviewerName()
    return !name || name === DEFAULT_REVIEWER_NAME
      ? 'Set your reviewer identifier above: a change must name who proposed it.'
      : ''
  }

  // The identity a person sees top right (#1637): the chosen user's avatar beside a field
  // that offers the domaiNN users and still takes free text. The header chip lives in
  // #nn-feedback-banner, which the shell hides, so this is the visible one. Only a domaiNN
  // that declares users gets it; every other console keeps the field inside the menu.
  function buildNavbarIdentity(doc) {
    if (!doc || !consoleUsers.length) return null
    var box = doc.createElement('label')
    box.className = 'nn-navbar-identity'
    box.setAttribute('data-nn', 'navbar-identity')
    box.setAttribute('title', 'Who is reviewing: pick a user of this domaiNN or type a name')
    var input = offerUsers(doc.createElement('input'))
    input.type = 'text'
    input.className = 'nn-navbar-identity-input'
    input.setAttribute('aria-label', 'Your user')
    input.placeholder = 'Who are you?'
    function paint() {
      var name = getReviewerName()
      input.value = name === DEFAULT_REVIEWER_NAME ? '' : name
      var old = box.querySelector('.nn-avatar')
      if (old) old.remove()
      var user = input.value ? userNamed(input.value) : null
      if (user) box.insertBefore(renderAvatar(doc, user, 22), input)
    }
    input.addEventListener('change', function () {
      setReviewerName(input.value)
      paint()
      var st = doc.__nnConsoleState
      if (st && typeof st.refreshUi === 'function') st.refreshUi()
    })
    box.appendChild(input)
    paint()
    return box
  }

  // The inline field the menu renders above Save: one place to sign, next to the item
  // that needs the signature. It writes the same stored identifier the header chip and the
  // Review dialog read, so the three never disagree.
  function buildReviewerMenuField(doc) {
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return null
    var field = active.createElement('div')
    field.className = 'nn-actions-menu-reviewer'
    field.setAttribute('data-nn', 'reviewer-menu-field')

    var label = active.createElement('label')
    label.className = 'nn-actions-menu-reviewer-label'
    label.setAttribute('for', 'nn-menu-reviewer-name')
    label.textContent = 'Reviewer'
    var input = active.createElement('input')
    input.id = 'nn-menu-reviewer-name'
    input.className = 'nn-actions-menu-reviewer-input'
    input.type = 'text'
    input.setAttribute('data-nn', 'reviewer-menu-input')
    offerUsers(input)
    input.setAttribute('aria-label', 'Reviewer identifier')
    input.placeholder = 'your name'
    var current = getReviewerName()
    input.value = current === DEFAULT_REVIEWER_NAME ? '' : current
    input.addEventListener('change', function () {
      setReviewerName(input.value)
      input.value = getReviewerName() === DEFAULT_REVIEWER_NAME ? '' : getReviewerName()
      // A full repaint re-mounts this field, so the only state to settle here is the one
      // that repaint reads: the stored identifier. The dialog's own field follows it.
      var modalInput = active.querySelector('#nn-feedback-modal [data-nn="identifier"]')
      if (modalInput && input.value) modalInput.value = input.value
      var st = active.__nnConsoleState
      if (st && typeof st.refreshUi === 'function') st.refreshUi()
    })
    field.appendChild(label)
    field.appendChild(input)
    return field
  }

  function updateExportPreview(doc, state) {
    var modal = doc.getElementById('nn-feedback-modal')
    if (!modal) return { ok: false }
    var identifierInput = modal.querySelector('[data-nn="identifier"]')
    var identifier =
      identifierInput && identifierInput.value ? String(identifierInput.value).trim() : ''
    var drafts = state && state.store ? state.store.drafts() : []
    var byId = elementsByIdOf(state)
    var modelId = (state && state.meta && (state.meta.modelId || state.meta.model)) || ''

    var badge = modal.querySelector('[data-nn="draft-badge"]')
    if (badge) {
      badge.textContent = drafts.length + ' unsent'
      badge.style.display = drafts.length ? '' : 'none'
    }
    var reviewTab = modal.querySelector('[data-nn-tab-value="review"]')
    if (reviewTab) reviewTab.textContent = 'Review what you copy · ' + drafts.length
    var countLabel = modal.querySelector('[data-nn="draft-count"]')
    if (countLabel) {
      countLabel.textContent = drafts.length
        ? drafts.length + ' of ' + drafts.length + ' selected'
        : ''
    }
    var instructions = modal.querySelector('[data-nn="instructions"]')
    if (instructions) {
      instructions.textContent =
        'Review ' +
        drafts.length +
        ' pending item(s), then press Copy: the copy carries them all and the agent imports it once.'
    }

    var preview = modal.querySelector('[data-nn="preview"]')
    if (preview)
      renderReviewTab(
        doc,
        state,
        null,
        function () {
          if (state && typeof state.refreshUi === 'function') state.refreshUi()
          updateExportPreview(doc, state)
        },
        preview,
      )

    // The change document is composed for the read-only details and for the fallback
    // copy; it requires an identifier, so a console without one simply shows no document
    // instead of an error about the other action.
    var hasIdentifier = Boolean(identifier) && identifier !== DEFAULT_REVIEWER_NAME
    var composed = hasIdentifier ? composeExport(state, identifier) : { ok: false, errors: [] }
    var textarea = modal.querySelector('[data-nn="changeset-preview"]')
    if (composed.ok && textarea) textarea.value = composed.changesetText
    else if (textarea) textarea.value = ''

    // Send is gated on the pending set and on a problem the agent would reject — never on
    // the identifier, which only the change document needs.
    var blocking = pendingBlockingProblem(state)
    renderErrors(doc, blocking ? [blocking] : [])
    var summary = pendingSummaryOf(state)
    var sendBtn = modal.querySelector('[data-nn="send"]')
    if (sendBtn) {
      var sendLabel = modal.querySelector('[data-nn="send-label"]')
      if (sendLabel) sendLabel.textContent = summary.label
      else sendBtn.textContent = summary.label
      sendBtn.disabled = summary.total === 0 || Boolean(blocking)
    }
    var inspectBtn = modal.querySelector('[data-nn="inspect-drafts"]')
    if (inspectBtn) {
      var hasElementDrafts = drafts.some(function (d) {
        return !!(d && d.element_id)
      })
      inspectBtn.style.display = hasElementDrafts ? '' : 'none'
    }
    return composed
  }

  var REVIEWER_REQUIRED_MESSAGE = 'Enter your name to send'

  /** Says on the dialog's Reviewer field why Copy did not run, and puts the cursor there. */
  function showReviewerRequired(modal, input) {
    var slot = modal.querySelector('[data-nn="reviewer-slot"]')
    var note = modal.querySelector('[data-nn="reviewer-required"]')
    if (!note && slot) {
      note = modal.ownerDocument.createElement('p')
      note.className = 'nn-edit-error nn-export-reviewer-required'
      note.setAttribute('data-nn', 'reviewer-required')
      note.setAttribute('role', 'alert')
      note.id = 'nn-export-reviewer-required'
      note.textContent = REVIEWER_REQUIRED_MESSAGE
      slot.appendChild(note)
    }
    if (note) note.hidden = false
    if (input) {
      input.setAttribute('aria-invalid', 'true')
      input.setAttribute('aria-describedby', 'nn-export-reviewer-required')
      if (typeof input.focus === 'function') input.focus()
    }
  }

  function clearReviewerRequired(modal, input) {
    var note = modal.querySelector('[data-nn="reviewer-required"]')
    if (note) note.hidden = true
    if (input) {
      input.removeAttribute('aria-invalid')
      input.removeAttribute('aria-describedby')
    }
  }

  function _readIdentifier(modal) {
    var input = modal && modal.querySelector('[data-nn="identifier"]')
    return input && input.value ? String(input.value) : ''
  }

  function fallbackCopy(doc, textarea, text) {
    try {
      if (textarea) {
        textarea.value = text
        if (typeof textarea.select === 'function') textarea.select()
      }
      var ok = typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false
      if (ok) return 'Copied changeset to clipboard.'
      return 'Select the changeset and press Ctrl+C to copy.'
    } catch {
      return 'Copy failed. Select the changeset and press Ctrl+C.'
    }
  }

  function openExportModal(doc, state, options) {
    var opts = options || {}
    state = state || (doc && doc.__nnConsoleState) || activeState || null
    var modal = doc.getElementById('nn-feedback-modal') || doc.getElementById('nn-export-modal')
    if (!modal) {
      sendPending(doc, state)
      return
    }
    var statusMessage = modal.querySelector('[data-nn="copy-success"]')
    if (statusMessage) statusMessage.hidden = true
    var identifierInput = modal.querySelector('[data-nn="identifier"]')
    clearReviewerRequired(modal, identifierInput)
    var agentPrompt = modal.querySelector('[data-nn="agent-prompt"]')
    // One message: what brought the person here, then the one thing to do about it.
    var handoffContext = modal.querySelector('[data-nn="handoff-context"]')
    if (handoffContext) handoffContext.textContent = opts.handoffLead ? opts.handoffLead + ' ' : ''

    // One held exported_at per modal opening, so download and copy emit
    // byte-identical JSON.
    if (state) state.exportedAt = new Date().toISOString().replace(/\.\d+Z$/, 'Z')

    if (identifierInput) {
      var storedName = getReviewerName()
      identifierInput.value = storedName === DEFAULT_REVIEWER_NAME ? '' : storedName
    }
    if (agentPrompt) {
      // The preview is the prompt the export writes, byte for byte: one composer, so the modal
      // and the file cannot disagree about what the agent is told.
      agentPrompt.textContent = composeAgentPrompt(state)
    }

    updateExportPreview(doc, state)

    function selectExportTab(value) {
      var tabs = modal.querySelectorAll('[data-nn="export-tab"]')
      var panels = modal.querySelectorAll('[data-nn="export-panel"]')
      tabs.forEach(function (tab) {
        var selected = tab.getAttribute('data-nn-tab-value') === value
        tab.setAttribute('aria-selected', selected ? 'true' : 'false')
        tab.tabIndex = selected ? 0 : -1
      })
      panels.forEach(function (panel) {
        var selected = panel.id === 'nn-export-panel-' + value
        panel.hidden = !selected
      })
    }
    var exportTabs = modal.querySelectorAll('[data-nn="export-tab"]')
    exportTabs.forEach(function (tab) {
      if (tab.getAttribute('data-nn-bound')) return
      tab.setAttribute('data-nn-bound', '1')
      tab.addEventListener('click', function () {
        selectExportTab(tab.getAttribute('data-nn-tab-value'))
      })
      tab.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return
        ev.preventDefault()
        var next = tab.getAttribute('data-nn-tab-value') === 'send' ? 'review' : 'send'
        selectExportTab(next)
        var nextTab = modal.querySelector('[data-nn-tab-value="' + next + '"]')
        if (nextTab) nextTab.focus()
      })
    })
    selectExportTab(opts.handoffLead || opts.startTab === 'send' ? 'send' : 'review')
    modal.querySelectorAll('[data-nn-export-option]').forEach(function (button) {
      if (button.getAttribute('data-nn-bound')) return
      button.setAttribute('data-nn-bound', '1')
      button.addEventListener('click', function () {
        var option = button.getAttribute('data-nn-export-option')
        if (option === 'copy-changeset')
          copyPendingChangeset(doc, state, { identifier: getReviewerName() })
        else if (option === 'download-changeset')
          downloadPendingChangeset(doc, state, { identifier: getReviewerName() })
        else if (option === 'save-to-changes') saveChangesToDomain(doc, state)
        else if (option === 'copy-agent-prompt') copyAgentPrompt(doc, state)
      })
    })

    function closeModal() {
      if (typeof modal.close === 'function') {
        try {
          if (modal.open) modal.close()
          else modal.removeAttribute('open')
        } catch {
          modal.removeAttribute('open')
        }
      } else modal.removeAttribute('open')
    }

    if (typeof modal.showModal === 'function') {
      if (!modal.open) modal.showModal()
    } else {
      modal.setAttribute('open', 'open')
    }

    var closeBtn = modal.querySelector('[data-nn="close"]')
    if (closeBtn && !closeBtn.getAttribute('data-nn-bound')) {
      closeBtn.setAttribute('data-nn-bound', '1')
      closeBtn.addEventListener('click', function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation()
        closeModal()
      })
    }
    if (!modal.getAttribute('data-nn-dismiss-bound')) {
      modal.setAttribute('data-nn-dismiss-bound', '1')
      modal.addEventListener('click', function (ev) {
        if (ev && ev.target === modal) closeModal()
      })
      modal.addEventListener('cancel', function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault()
        closeModal()
      })
    }

    if (identifierInput && !identifierInput.getAttribute('data-nn-bound')) {
      identifierInput.setAttribute('data-nn-bound', '1')
      identifierInput.addEventListener('input', function () {
        clearReviewerRequired(modal, identifierInput)
        updateExportPreview(doc, state)
      })
    }

    var sendBtn = modal.querySelector('[data-nn="send"]')
    if (sendBtn && !sendBtn.getAttribute('data-nn-bound')) {
      sendBtn.setAttribute('data-nn-bound', '1')
      sendBtn.addEventListener('click', function () {
        var identifier =
          identifierInput && identifierInput.value ? String(identifierInput.value).trim() : ''
        // A change must name who proposed it, so the copy waits for a name: the one typed here,
        // else the one already known (the header user). With neither, the dialog stays open and
        // says why on the field, instead of closing on a copy the agent would refuse.
        var named = identifier && identifier.toLowerCase() !== DEFAULT_REVIEWER_NAME
        if (!named && getReviewerName() === DEFAULT_REVIEWER_NAME) {
          // The name field lives on the Copy tab: show it, or the press looks ignored.
          selectExportTab('send')
          showReviewerRequired(modal, identifierInput)
          return
        }
        if (named) setReviewerName(identifier)
        closeModal()
        // The dialog closes with the press, so the result is said where the person still is:
        // the console's own toast.
        Promise.resolve(
          copyPendingChangeset(doc, state, {
            identifier: identifier || getReviewerName(),
          }),
        ).then(function (res) {
          if (res && res.ok) {
            saveSnapshot(doc, state)
          }
        })
      })
    }
    // Nothing is copied by opening the dialog: its Copy button is the one way to copy, so a
    // "copied" message never appears before a copy, and the clipboard is never overwritten
    // by a dialog the person only opened to read.

    // Discard Changes: the store already supports a bulk clear; the confirmation is
    // the only new bit, because the drafts are gone for good.
    var discardAllBtn = modal.querySelector('[data-nn="discard-all"]')
    if (discardAllBtn && !discardAllBtn.getAttribute('data-nn-bound')) {
      discardAllBtn.setAttribute('data-nn-bound', '1')
      discardAllBtn.addEventListener('click', function () {
        var pending = state && state.store ? state.store.drafts() : []
        if (!pending.length) return
        var win = doc.defaultView || (typeof window !== 'undefined' ? window : null)
        if (win && typeof win.confirm === 'function') {
          var ok = win.confirm(
            'Discard ' + pending.length + ' unsent change(s)? This cannot be undone.',
          )
          if (!ok) return
        }
        var ids = pending
          .map(function (d) {
            return d && d.id
          })
          .filter(Boolean)
        if (state && state.store && typeof state.store.clearDrafts === 'function') {
          state.store.clearDrafts(ids)
        }
        if (state && typeof state.refreshUi === 'function') state.refreshUi()
        updateExportPreview(doc, state)
      })
    }

    // The dialog's Send closes first, so the saved document never bakes in an open
    // dialog; the header's Send writes without opening anything.
  }

  // Listeners a boot adds to the document/window, removed when the same
  // document boots again so a re-boot never doubles them.
  var bootTeardowns = typeof WeakMap === 'function' ? new WeakMap() : null

  function boot(doc, opts) {
    // The element cards render during this boot, so the page's sheet configuration is
    // installed before the first card is built: the registry the export handed over and
    // the hook through which the tab shell lends a sheet the facades a view mounts with.
    sheetOptionsProvider = {
      sheets: opts.sheets || defaultSheetRegistry,
      // Filled by the tab shell (it owns the editable facades): a sheet calls the resolver
      // this returns, and gets the same store, propose and modal a view mounts with.
      registerSheetContext: function () {
        return function () {
          return sheetFacadeResolver ? sheetFacadeResolver() : null
        }
      },
    }
    var registry = (opts && opts.registry) || defaultViewRegistry
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return { ok: false, reason: 'no-document' }
    captureExportedShell(active)
    if (active.documentElement) {
      active.documentElement.setAttribute('data-nn-console-booted', 'true')
    }
    var cleanups = []
    if (bootTeardowns) {
      var previous = bootTeardowns.get(active)
      if (previous) previous()
      bootTeardowns.set(active, function () {
        cleanups.forEach(function (fn) {
          fn()
        })
        cleanups = []
      })
    }
    function listen(target, type, fn) {
      target.addEventListener(type, fn)
      cleanups.push(function () {
        target.removeEventListener(type, fn)
      })
    }

    // A console left open in a background tab must cost nothing. The class is the
    // single switch the stylesheet hangs `animation-play-state: paused` on, and it
    // parks every permanent `animation: ... infinite` (dock attention blink, ping,
    // skeleton, spinners) that would otherwise repaint a huge document forever.
    var rootEl = active.documentElement
    var activeWindow = active.defaultView
    if (rootEl && rootEl.classList && typeof rootEl.classList.toggle === 'function') {
      var applyPaused = function () {
        rootEl.classList.toggle('nn-paused', !!active.hidden)
      }
      applyPaused()
      if (activeWindow && activeWindow.addEventListener)
        listen(activeWindow, 'visibilitychange', applyPaused)
    }
    var config = parseConfig(slotText(active, 'nn-config'))
    // The nn-model slot is compressed: autoBoot decodes it before this synchronous boot,
    // and a caller that decoded it itself passes the JSON text as `opts.modelText`.
    if (opts && typeof opts.modelText === 'string' && decodedModels)
      decodedModels.set(active, opts.modelText)
    var modelText =
      opts && typeof opts.modelText === 'string' ? opts.modelText : modelSlotText(active)
    var slots = parseSlots(slotText(active, 'nn-schema'), modelText)
    var viewData = parseViewData(slotText(active, 'nn-view-data'))
    // A sheet opened on a card reads the same payload a view mounts with.
    sheetOptionsProvider.payload = { schema: slots.schema, model: slots.model, viewData: viewData }
    var savedDrafts = parseDraftsSlot(slotText(active, 'nn-drafts'))
    // Wire the procedure fold when the export shipped one, so a view can project a run from
    // the drafts it holds. Absent slot: views fall back to the exported state.
    if (
      typeof nnProcedureCore !== 'undefined' &&
      nnProcedureCore &&
      typeof nnProcedureCore.useFromDocument === 'function'
    ) {
      nnProcedureCore.useFromDocument(active)
    }
    var uiState = isObject(savedDrafts.uiState) ? savedDrafts.uiState : null
    var schema = slots.schema
    var model = slots.model
    var meta = isObject(model.meta) ? model.meta : {}
    var consoleScope = consoleScopeMeta(meta)
    var origin = originOfDocument(active)
    if (consoleScope.readOnly && active.documentElement) {
      active.documentElement.setAttribute('data-nn-readonly', 'true')
    }
    // Change A: install the model-ownership resolver so a `derived` model's units
    // offer no edit pencil (ui-kit unitEditability). Keyed by model id and title.
    var ownershipByModel = {}
    var modelList = Array.isArray(meta.models) ? meta.models : []
    if (consoleScope.models.length > 0) {
      var wantedModels = consoleScope.models.map(function (m) {
        return m.toLowerCase()
      })
      modelList = modelList.filter(function (mm) {
        if (!mm) return false
        var key = String(
          mm.id != null ? mm.id : mm.slug != null ? mm.slug : mm.title || '',
        ).toLowerCase()
        return wantedModels.indexOf(key) !== -1
      })
      // Every downstream consumer (picker, reference index, banner) sees the scope.
      meta.models = modelList
    }
    modelList.forEach(function (mm) {
      if (!mm) return
      if (mm.id != null) ownershipByModel[String(mm.id)] = mm.ownership || 'authored'
      if (mm.title != null) ownershipByModel[String(mm.title)] = mm.ownership || 'authored'
    })
    if (typeof UI.setModelOwnership === 'function') {
      UI.setModelOwnership(function (id) {
        return ownershipByModel[String(id)]
      })
    }
    // The console's reference index: `collections` is the `collection(C)` slot the
    // exporter filled from the domain index, `meta.models` carries the titles. A
    // field storing an address renders the target's title from here. A standalone
    // console exported without the index slot falls back to the elements it
    // already holds, addressed the compact way (`<model-id>@<slug>`).
    var elements = Array.isArray(model.elements) ? model.elements : []
    installConsoleIdentity(active, meta, elements, schema)
    var payloadCollections = isObject(model.collections) ? model.collections : {}
    if (!Object.keys(payloadCollections).length)
      payloadCollections = collectionsFromElements(elements, meta)
    var referenceIndex =
      UI && typeof UI.buildReferenceIndex === 'function'
        ? UI.buildReferenceIndex({
            models: modelList,
            collections: payloadCollections,
            elements: elements,
          })
        : null
    var matrices = Array.isArray(model.matrices) ? model.matrices : []
    var concepts = (Array.isArray(schema.concepts) ? schema.concepts.slice() : []).map(
      function (c) {
        return typeof c === 'string' ? { name: c } : c
      },
    )
    var seenBootConceptNames = {}
    concepts.forEach(function (c) {
      if (c && c.name) seenBootConceptNames[c.name] = true
    })
    elements.forEach(function (e) {
      if (e && typeof e.concept === 'string' && e.concept && !seenBootConceptNames[e.concept]) {
        seenBootConceptNames[e.concept] = true
        concepts.push({ name: e.concept })
      }
    })

    var scopedView = consoleScopeOf(meta)
    var scopedDef = scopedView
      ? registry.list().filter(function (v) {
          return v.id === scopedView
        })[0]
      : null
    if (scopedView) {
      // The search toolbar and concept rail only serve the explorer, which a
      // scoped console does not show. Removed, not hidden: their CSS would override [hidden].
      ;['nn-rail'].forEach(function (id) {
        var node = active.getElementById(id)
        if (node && node.parentNode) node.parentNode.removeChild(node)
      })
      var scopedToolbar = active.querySelector('.nn-toolbar')
      if (scopedToolbar && scopedToolbar.parentNode)
        scopedToolbar.parentNode.removeChild(scopedToolbar)
      if (active.documentElement) active.documentElement.setAttribute('data-nn-scope', scopedView)
    }
    var baseId = String(meta.modelId || meta.model || meta.title || 'model')

    var state = Object.assign(
      exportStateOf(
        meta,
        scopedView ? { view: scopedView, label: scopedDef ? scopedDef.title : scopedView } : null,
      ),
      {
        elements: elements,
        // The domain's changesets, newest first (export-console sorts them): the
        // Changes tab's applied history.
        changes: Array.isArray(model.changes) ? model.changes : [],
        // The procedures and their runs: a pending Step Request is labelled by its step.
        procedureGraphs: Array.isArray(model.procedureGraphs) ? model.procedureGraphs : [],
        // Reference rendering/autocomplete index (collections + model titles).
        referenceIndex: referenceIndex,
        collections: payloadCollections,
        schema: schema,
        concepts: concepts,
        // The copy that exported this console; null for an artifact or a --no-origin export.
        origin: origin,
        store: Review.createDraftStore(
          safeLocalStorage(),
          // A domain console keys its drafts by the stable domain id, never by content, and by
          // the copy that exported it, so two copies of one domaiNN never share drafts.
          draftStoreKey(
            String(meta.domainId || baseId) +
              (scopedView ? '::view:' + scopedView : '') +
              (consoleScope.models.length > 0 ? '::models:' + consoleScope.models.join(',') : ''),
            origin,
          ),
          {
            initialDrafts: Array.isArray(savedDrafts.drafts) ? savedDrafts.drafts : [],
            onError: function (err) {
              notifyStoreError(active, err)
            },
            // Another tab changed the drafts: repaint from the merged store.
            onRemoteChange: function () {
              state.refreshUi()
            },
          },
        ),
      },
    )
    // Drafts the payload shows as settled are dropped before anything paints: the header's
    // pending count reads the store on its first frame, and the review controller that used
    // to do this is only created after the first (slow) paint.
    Review.purgeSettledDrafts(state.store, elements, payloadRunsOf(model))
    state.refreshUi = function () {
      refresh(activeSearchQuery)
      refreshDraftCounts()
    }
    cleanups.push(function () {
      if (state.store && typeof state.store.destroy === 'function') state.store.destroy()
      setUnloadGuard(activeWindow, false)
    })
    if (state.store && state.store.persistent === false) {
      showToast(
        active,
        'Browser storage is unavailable: drafts are kept in memory and will be lost on reload. Export your changes before leaving.',
      )
    }

    var counts = {}
    elements.forEach(function (e) {
      if (e && e.concept) counts[e.concept] = (counts[e.concept] || 0) + 1
    })

    var refs = hasNeed(config, 'reference-popup') ? buildRefsByName(elements) : null
    var activeSearchQuery = ''
    var focusId = null
    if (uiState) {
      if (uiState.reviewer) {
        setReviewerName(uiState.reviewer)
      }
      if (uiState.searchQuery) {
        activeSearchQuery = String(uiState.searchQuery)
      }
      if (uiState.selectedElementId) {
        focusId = String(uiState.selectedElementId)
      }
    }
    // Model Explorer view mode ('cards' | 'table') and the table sort state.
    var explorerView = 'sheets'
    var initialHashState = parseViewHash(active.location ? active.location.hash : '')
    var sortState = { key: initialHashState.sort, dir: initialHashState.dir }

    function draftCountsOf(currentDrafts) {
      var byConcept = {}
      currentDrafts.forEach(function (d) {
        if (d) {
          var c = d.concept || (d.target && d.target.concept)
          if (c) byConcept[c] = (byConcept[c] || 0) + 1
        }
      })
      return byConcept
    }

    // Click-throughs add a facet instead of toggling it: clicking a chip or a
    // knowledge pill twice must not silently drop the filter.
    function addFacetToken(key, val) {
      var search = active.getElementById('nn-search')
      var current = activeSearchQuery !== undefined ? activeSearchQuery : search ? search.value : ''
      var present = parseFilterQuery(current).operators.some(function (op) {
        return op.key === key && String(op.val).toLowerCase() === String(val).toLowerCase()
      })
      if (present) return
      var token = formatFacetToken(key, val)
      var next = current ? String(current).trim() + ' ' + token : token
      applyFilterQuery(next)
    }

    var cardActions = {
      onTag: function (tag) {
        addFacetToken('tags', tag)
      },
      isKnowledgeBound: function (value) {
        return !!resolveKnowledgeModel(meta, value)
      },
      onKnowledge: function (value) {
        var bound = resolveKnowledgeModel(meta, value)
        if (bound) addFacetToken('model', String(bound.id || bound.filePath))
      },
      // A reference link opens the instance it addresses: its first element card in
      // this console, or the model facet when the target is not loaded here.
      onReference: function (address) {
        var model = String(address || '').split('@')[0]
        var first = null
        for (var i = 0; i < elements.length; i++) {
          var e = elements[i]
          if (e && String(e.modelId || '') === model) {
            first = e
            break
          }
        }
        if (first) {
          focusElementCard(active, first.id)
          return
        }
        if (resolveKnowledgeModel(meta, model)) addFacetToken('model', model)
      },
    }

    // Lightweight update after a draft is saved: refreshes only the draft-count
    // surfaces and leaves the mounted element cards (and their focus) intact.
    var draftListeners = []
    function subscribeDrafts(fn, onError) {
      var entry = { fn: fn, onError: onError }
      draftListeners.push(entry)
      return function () {
        draftListeners = draftListeners.filter(function (l) {
          return l !== entry
        })
      }
    }
    // A destroyed or re-booted console must never call its views again.
    cleanups.push(function () {
      draftListeners = []
    })

    // Knowledge shows content; Structure shows the models whose blueprint declares a
    // `nature` collection. Both halves are slices of `meta.models[]`, so a blueprint is
    // classified once, in its frontmatter, and the console keeps no list of its own.
    function structureTabActive() {
      return !!(tabs && typeof tabs.current === 'function' && tabs.current() === STRUCTURE_VIEW_ID)
    }

    function scopedModelsOf(structural) {
      var list = Array.isArray(meta.models) ? meta.models : []
      if (!list.length) return null
      return list.filter(function (m) {
        return !!m && Boolean(m.structure) === structural
      })
    }

    function modelIdSetOf(models) {
      var set = {}
      ;(Array.isArray(models) ? models : []).forEach(function (m) {
        var id = String((m && (m.id || m.filePath)) || '')
        if (id) set[id] = true
      })
      return set
    }

    // The element concepts a run-recording blueprint declares, ceded to the view that
    // owns them. The concept stays model-scoped: `storage.kind` is a placement rule (a
    // compact Procedure Run and a distributed Step Run can live in one model, and
    // the step-status table is the useful case), so it cannot decide ownership. The model
    // in the payload carries both facts this needs: its declared `nature.role` and its
    // `conceptNames`. Selecting by the declared role keeps this view free of any domaiNN
    // or blueprint literal, so a blueprint that starts declaring the role is picked up
    // without an edit here. Returns null when no such model exists, in which case
    // Knowledge keeps rendering every content card instead of guessing which types drop.
    var RUN_ROLE = 'procedure-run'
    function executionTypeSet() {
      var list = meta && Array.isArray(meta.models) ? meta.models : []
      var concepts = {}
      var found = false
      list.forEach(function (m) {
        if (!m || String(m.role || '') !== RUN_ROLE) return
        found = true
        ;(Array.isArray(m.conceptNames) ? m.conceptNames : []).forEach(function (c) {
          if (c) concepts[String(c)] = true
        })
      })
      if (!found) return null
      return Object.keys(concepts).length ? concepts : null
    }

    function updateDraftSurfaces() {
      var currentDrafts = state.store.drafts()
      var n = currentDrafts.length
      var bannerCount = active.querySelector('.nn-banner-drafts')
      if (bannerCount) bannerCount.textContent = ' unsent: ' + n
      var dockCount = active.querySelector('#nn-review-dock .nn-dock-drafts')
      if (dockCount) dockCount.textContent = 'Unsent: ' + n
      var dialog = active.getElementById('nn-feedback-modal')
      if (dialog && dialog.hasAttribute('open')) updateExportPreview(active, state)
      updateTabBadges(active, state)
      mountNavbarActions(active, state)
      applyUnsentSignal(active, n)
      setUnloadGuard(activeWindow, n > 0)
      renderReviewTab(active, state, config, function () {
        refresh(activeSearchQuery)
      })
      renderSummaryView(active, model, schema, meta)
    }

    // A listener may propose or remove drafts, which re-enters this function.
    // Nested notifications are coalesced: at most one extra full pass runs,
    // and a last surfaces-only pass guarantees the counts show the final state.
    var refreshingDrafts = false
    var refreshQueued = false
    function refreshDraftCounts() {
      if (refreshingDrafts) {
        refreshQueued = true
        return
      }
      refreshingDrafts = true
      try {
        var extra = 0
        do {
          refreshQueued = false
          updateDraftSurfaces()
          draftListeners.slice().forEach(function (entry) {
            try {
              entry.fn()
            } catch (err) {
              // A listener must not break the host's draft surfaces; the
              // owning view reports it in the view error notice.
              if (entry.onError) entry.onError(err)
            }
          })
        } while (refreshQueued && ++extra <= 1)
        if (refreshQueued) updateDraftSurfaces()
      } finally {
        refreshingDrafts = false
        refreshQueued = false
      }
    }

    // keepTab: the caller already chose the tab (hash navigation), so a
    // changed query must not switch to Explorer.
    var pendingHashWrite = null
    cleanups.push(function () {
      if (pendingHashWrite !== null && active.defaultView) active.defaultView.clearTimeout(pendingHashWrite)
    })
    function refresh(query, keepTab, debounceHash) {
      var queryChanged = query !== undefined && query !== activeSearchQuery
      if (query !== undefined) activeSearchQuery = query
      var currentDrafts = state.store.drafts()
      var draftCountsByConcept = draftCountsOf(currentDrafts)

      var draftsById = {}
      currentDrafts.forEach(function (d) {
        if (d && d.element_id) draftsById[d.element_id] = true
      })
      var filterCtx = {
        draftsById: draftsById,
        reviewed:
          state.store && typeof state.store.reviewed === 'function' ? state.store.reviewed() : {},
        schema: state.schema,
      }

      // The tab picks the half of the domaiNN this render belongs to: Knowledge the
      // content models, Structure the declared collections. Only a model the payload
      // positively classifies is moved between the views; an element whose model is
      // absent from `meta.models[]` stays where it is instead of vanishing.
      //
      // An element belongs to the view that owns its model, because that is the same
      // declaration (`natureOfBlueprint`, CORE_BLUEPRINT_NATURE in nn-core: sources,
      // artifacts and procedures are `catalog`; changes, runs and sidecar are
      // `members`). The issue's 36 header-only shells were the Procedure Run and
      // Step Run elements of `runs` and the change-sheet elements of `changes`:
      // a card with no body, because the view that owns them is Structure.
      var structuralTab = structureTabActive()
      var railModels = scopedModelsOf(structuralTab)
      var excludedIds = null
      if (Array.isArray(meta.models) && meta.models.length) {
        excludedIds = modelIdSetOf(scopedModelsOf(!structuralTab))
      }
      // Structure owns the execution concepts, so only Knowledge cedes them.
      var executionTypes = scopedView || structuralTab ? null : executionTypeSet()
      var visibleElements = elements
      if (executionTypes || excludedIds) {
        visibleElements = elements.filter(function (e) {
          if (!e) return false
          var owner = String(e.modelId || e.modelFile || '')
          if (owner && excludedIds && excludedIds[owner]) return false
          return !(executionTypes && executionTypes[String(e.concept || '')])
        })
      }

      emptyStateUniverse = visibleElements
      emptyStateQuery = activeSearchQuery || ''
      emptyStateFilterCtx = filterCtx
      emptyStateOnChange = function (nextQuery) {
        var sBox = active.getElementById('nn-search')
        if (sBox) sBox.value = nextQuery
        refresh(nextQuery)
      }
      var filteredElements = filterElements(visibleElements, activeSearchQuery || '', filterCtx)
      lastFilteredElements = filteredElements
      lastFilterCtx = filterCtx
      lastVisibleElements = visibleElements
      lastRailModels = railModels
      var filterMeta = {
        query: activeSearchQuery || '',
        sort: { key: sortState.key || '', dir: sortState.dir || 'asc' },
        total: visibleElements.length,
        matched: filteredElements.length,
      }
      if (tabs && typeof tabs.notifyFilter === 'function') {
        tabs.notifyFilter(filteredElements, activeSearchQuery || '', filterMeta, filterCtx)
      }
      if (scopedView === 'explorer' && elements.length) {
        renderExplorerToolbar(active, explorerView, function (mode) {
          if (mode === explorerView) return
          explorerView = mode
          refresh(activeSearchQuery)
        })
      }
      var incomingById = incomingRelationsMap(elements)
      if (scopedView === 'explorer' && explorerView === 'table') {
        mountElementTable(
          active,
          filteredElements,
          currentDrafts,
          concepts,
          sortState,
          schema,
          function (key) {
            if (sortState.key === key) sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc'
            else {
              sortState.key = key
              sortState.dir = 'asc'
            }
            refresh(activeSearchQuery)
          },
          (meta && (meta.modelId || meta.model)) || '',
        )
      } else if (scopedView === 'explorer' && explorerView === 'badges') {
        mountElementBadges(
          active,
          filteredElements,
          currentDrafts,
          concepts,
          refs,
          (meta && (meta.modelId || meta.model)) || '',
          sortState,
        )
      } else if (scopedView === 'explorer' && explorerView === 'cards') {
        mountElementMiniCards(
          active,
          filteredElements,
          currentDrafts,
          concepts,
          refs,
          incomingById,
          cardActions,
          (meta && (meta.modelId || meta.model)) || '',
          sortState,
        )
      } else if (scopedView === 'explorer') {
        mountElementCards(
          active,
          filteredElements,
          currentDrafts,
          refs,
          concepts,
          schema,
          incomingById,
          focusId,
          cardActions,
          (meta && (meta.modelId || meta.model)) || '',
          state.referenceIndex,
          sortState,
        )
        focusId = null
      }
      renderActiveFilterBar()
      renderBanner(
        active,
        meta,
        config.needs,
        currentDrafts.length,
        function () {
          refresh(activeSearchQuery)
        },
        state,
      )
      mountNavbarActions(active, state)
      applyUnsentSignal(active, currentDrafts.length)
      setUnloadGuard(activeWindow, currentDrafts.length > 0)
      if (!scopedView) {
        renderConceptGuide(
          active,
          activeGuideConcept(activeSearchQuery, concepts),
          schema,
          matrices,
          counts,
          (meta && (meta.modelId || meta.model)) || '',
        )
      }

      // Document overview tree remains hidden while filtering elements so filtered cards are immediately visible
      var docHost = active.getElementById('nn-doc')
      if (docHost) {
        docHost.style.display = activeSearchQuery ? 'none' : ''
      }

      renderReviewTab(active, state, config, function () {
        refresh(activeSearchQuery)
      })
      renderSummaryView(active, model, schema, meta)
      updateTabBadges(active, state)

      var hist =
        active.defaultView && active.defaultView.history
          ? active.defaultView.history
          : typeof history !== 'undefined'
            ? history
            : null
      if (hist && hist.replaceState && active.location) {
        function writeHash() {
          pendingHashWrite = null
          var shownTab = tabs ? tabs.current() || tabs.hashTab() : ''
          var activeCfg = tabs && typeof tabs.activeFilterConfig === 'function' ? tabs.activeFilterConfig() : null
          var isSortableTab =
            shownTab === 'explorer' ||
            shownTab === STRUCTURE_VIEW_ID ||
            Boolean(activeCfg && activeCfg.sortable !== false)
          var sortUpdates = isSortableTab ? { sort: sortState.key, dir: sortState.key ? sortState.dir : '' } : null
          var nextHash = buildViewHash(shownTab, activeSearchQuery, active.location.hash, sortUpdates)
          if (activeSearchQuery || parseViewHash(active.location.hash).q || (isSortableTab && (sortState.key || parseViewHash(active.location.hash).sort))) {
            if (nextHash !== active.location.hash) {
              try {
                hist.replaceState(null, '', nextHash || active.location.pathname + active.location.search)
              } catch {
                // ignore history errors in iframe or restricted file:// contexts
              }
            }
          }
        }
        if (pendingHashWrite !== null) active.defaultView.clearTimeout(pendingHashWrite)
        pendingHashWrite = null
        if (debounceHash && active.location.protocol === 'file:' && active.defaultView)
          pendingHashWrite = active.defaultView.setTimeout(writeHash, 250)
        else writeHash()
      }

      var content = active.getElementById('nn-content') || active.getElementById('content')
      if (content) {
        var Evt =
          (active.defaultView && active.defaultView.CustomEvent) ||
          (typeof CustomEvent !== 'undefined' ? CustomEvent : null)
        if (Evt) {
          active.dispatchEvent(new Evt('nn:rendered', { detail: { root: content } }))
        }
      }
    }

    if (hasNeed(config, 'feedback-export')) {
      ensureFeedbackUi(active, state)
    }

    var initialQuery = ''
    if (
      !scopedView &&
      typeof active.location !== 'undefined' &&
      active.location &&
      active.location.hash
    ) {
      initialQuery = parseViewHash(active.location.hash).q
    }
    if (!initialQuery && uiState && uiState.searchQuery) {
      initialQuery = String(uiState.searchQuery)
    }
    // A deep link may turn My content on for this session (#1637): read once at
    // boot, never persisted. The filter is an ordinary query clause.
    if (!scopedView && hashParam(active, 'mine') === '1') {
      var linkedMineUser = chosenUsernameNow()
      if (linkedMineUser) initialQuery = withMyContent(initialQuery, linkedMineUser)
    }

    var searchBox = active.getElementById('nn-search')
    if (searchBox && initialQuery) {
      searchBox.value = initialQuery
    }

    // Tabs are built once, before the first refresh, and never remounted.
    var lastFilteredElements = []
    var lastVisibleElements = elements
    var lastRailModels = null
    var lastFilterCtx = { draftsById: {}, reviewed: {}, schema: schema }

    function applyFilterQuery(nextQuery) {
      var sBox = active.getElementById('nn-search')
      if (sBox) sBox.value = nextQuery
      refresh(nextQuery)
    }
    state.applyFilterQuery = applyFilterQuery

    function renderActiveFilterBar() {
      var activeCfg = tabs && typeof tabs.activeFilterConfig === 'function' ? tabs.activeFilterConfig() : null
      var barElements = activeCfg && Array.isArray(activeCfg.elements) ? activeCfg.elements : lastVisibleElements
      var barModels =
        activeCfg && Array.isArray(activeCfg.models)
          ? activeCfg.models
          : Array.isArray(lastRailModels)
            ? lastRailModels
            : meta && Array.isArray(meta.models)
              ? meta.models
              : []
      var barState = Object.assign({}, state, {
        elements: barElements,
        meta: Object.assign({}, state.meta, { models: barModels }),
      })
      var matched = activeSearchQuery
        ? filterElements(barElements, activeSearchQuery, lastFilterCtx).length
        : barElements.length
      renderFilterBar(
        active,
        barState,
        applyFilterQuery,
        activeSearchQuery,
        sortState,
        function (nextKey, nextDir) {
          if (nextKey === null) {
            sortState.key = ''
            sortState.dir = 'asc'
          } else {
            sortState.key = nextKey
            if (nextDir) sortState.dir = nextDir
            else if (!sortState.dir) sortState.dir = 'asc'
          }
          refresh(activeSearchQuery)
        },
        {
          allElements: elements,
          refs: refs,
          filterCtx: lastFilterCtx,
          totalCount: barElements.length,
          matchedCount: matched,
          scope: activeCfg && activeCfg.scope ? activeCfg.scope : null,
          promote: activeCfg && Array.isArray(activeCfg.promote) ? activeCfg.promote : [],
          sortable: activeCfg ? activeCfg.sortable !== false : true,
          hierarchy: activeCfg && activeCfg.hierarchy ? activeCfg.hierarchy : null,
          activeTab: tabs && typeof tabs.current === 'function' ? tabs.current() : '',
          onHierarchyChange: function () {
            refresh(activeSearchQuery)
          },
        },
      )
    }

    var tabs = mountTabs(active, {
      getQuery: function () {
        return activeSearchQuery
      },
      getSort: function () {
        return { key: sortState.key || '', dir: sortState.dir || 'asc' }
      },
      getFilterCtx: function () {
        return lastFilterCtx
      },
      setQuery: applyFilterQuery,
      onFilterConfigChange: function () {
        renderActiveFilterBar()
      },
      getFilteredElements: function () {
        return lastFilteredElements
      },
      registry: registry,

      getController: function () {
        return state.controller
      },
      subscribe: subscribeDrafts,
      onDraftsChanged: refreshDraftCounts,
      config: config,
      schema: schema,
      model: model,
      meta: meta,
      viewData: viewData,
      state: state,
      onRefresh: function () {
        refresh(activeSearchQuery)
      },
    })

    if (tabs) {
      state.tabs = tabs
      cleanups.push(tabs.destroy)
    }
    renderNavbarIdentity(active, meta)
    mountNavbarActions(active, state)
    active.__nnConsoleState = state
    activeState = state
    refresh(initialQuery, !!(tabs && tabs.hashTab()))

    if (uiState && uiState.activeTab && tabs) {
      var hasHashTab =
        typeof active.location !== 'undefined' && active.location && active.location.hash
          ? parseViewHash(active.location.hash).tab
          : ''
      if (!hasHashTab && typeof tabs.select === 'function') {
        tabs.select(uiState.activeTab)
      }
    }

    // C3: the controller builds the toggle into the (now rendered) banner and
    // listens for nn:rendered; created after the first paint so the banner
    // rebuild does not drop the toggle.
    // (C): create the controller whenever the domain is proposable OR exportable; it
    // gates its own decorations. Without this, a proposable domain without an export
    // surface would get no edit anchors at all.
    if (
      hasNeed(config, 'feedback-export') ||
      !!(meta && typeof meta.modelId === 'string' && meta.modelId.trim() && elements.length > 0)
    ) {
      state.controller = Review.createReviewController(active, {
        meta: meta,
        elements: elements,
        // The runs the payload holds: drafts the agent already imported are dropped on load.
        runs: payloadRunsOf(model),
        sheetForElement: function (element) {
          return elementSheetMount(active, element, incomingRelationsMap(elements))
        },
        needs: config.needs,
        store: state.store,
        schema: schema,
        referenceIndex: referenceIndex,
        getReviewer: getReviewerName,
        copyText: function (text) {
          return copyTextToClipboard(active, text)
        },
        userOf: userNamed,
        renderAvatar: renderAvatar,
        stewardsOf: function (element) {
          return stewardsOf(element, consoleUsers, consoleElements)
        },
        onDraftsChanged: refreshDraftCounts,
        // Change C: clicking a change's evidence opens the in-domain unit it points
        // at, or the citation dialog when it is an external file.
        onEvidence: function (citeData) {
          var entry = citeData && citeData.entry ? citeData.entry : null
          var ev = String(
            entry
              ? entry.path || ''
              : typeof citeData === 'string'
                ? citeData
                : (citeData && citeData.value) || '',
          ).trim()
          var at = ev.indexOf('@')
          var target = at === -1 ? ev : ev.slice(0, at)
          var list = Array.isArray(elements) ? elements : []
          var match = null
          if (target) {
            for (var i = 0; i < list.length; i++) {
              var cand = list[i]
              if (
                cand &&
                (cand.modelFile === target ||
                  cand.modelId === target ||
                  cand.canonicalUnit === target)
              ) {
                match = cand
                break
              }
            }
          }
          if (match) {
            focusElementCard(active, match.id)
            return
          }
          renderCitationDialog(active, 'evidence', [
            entry || UI.citationOfEvidence(ev, 'evidence'),
          ])
        },
      })
    }

    // DQ6 facts for the info panel: only what the runtime actually knows. Never
    // fabricated: if a count is not available, the row is omitted.
    function unitFacts(desc) {
      var facts = {}
      if (!desc) return facts
      var list = Array.isArray(elements) ? elements : []
      var kind = desc.kind
      if (kind === 'concept' || kind === 'section') {
        var used = list.filter(function (el) {
          return el && String(el.concept || '') === String(desc.label || '')
        }).length
        if (used) facts['Used by'] = used + (used === 1 ? ' element' : ' elements')
      } else if (kind === 'field') {
        var withField = list.filter(function (el) {
          return el && el.fields && el.fields[desc.label] != null
        }).length
        if (withField) facts['Used by'] = withField + (withField === 1 ? ' element' : ' elements')
      } else if (kind === 'document') {
        facts['Elements'] = String(list.length)
      } else if (kind === 'domain') {
        var models = meta && Array.isArray(meta.models) ? meta.models.length : 0
        if (models > 1) facts['Models'] = String(models)
      } else if (kind === 'matrix') {
        var defs = schema && Array.isArray(schema.matrices) ? schema.matrices : []
        var mdef = defs.filter(function (m) {
          return m && String(m.name || '') === String(desc.label || '')
        })[0]
        if (mdef) {
          var rows = Array.isArray(mdef.rows) ? mdef.rows.length : 0
          var cols = Array.isArray(mdef.cols) ? mdef.cols.length : 0
          if (rows && cols) facts['Cells'] = String(rows * cols)
        }
      }
      return facts
    }

    // Ku actions are delegated once per document, never per component.
    if (UI && typeof UI.createKu === 'function' && !state.kuDelegation) {
      state.kuDelegation = UI.createKu({
        doc: active,
        onAction: function (action, descriptor) {
          if (action === 'reveal') {
            revealUnit(descriptor)
            return
          }
          var handled = false
          var ctrl = state.controller
          if (ctrl && typeof ctrl.handleKuAction === 'function') {
            handled = ctrl.handleKuAction(action === 'changes' ? 'info' : action, descriptor)
          }
          if (!handled && (action === 'info' || action === 'changes')) {
            var withFacts = Object.assign({}, descriptor, {
              facts: Object.assign(
                {},
                (descriptor && descriptor.facts) || {},
                unitFacts(descriptor),
              ),
            })
            var panel = UI.KuInfoPanel(withFacts, {
              onReveal: function () {
                revealUnit(descriptor)
              },
            })
            if (active.body) active.body.appendChild(panel)
            if (panel && typeof panel.showModal === 'function') panel.showModal()
            else if (panel) panel.setAttribute('open', 'true')
          }
        },
      })
    }

    // The first view mounts here, after the initial search had its say.
    if (tabs) tabs.activateInitial()

    if (hasNeed(config, 'document-view')) {
      var hasProcTab = !!(
        tabs &&
        Array.isArray(tabs.tabs) &&
        tabs.tabs.some(function (t) {
          return t && t.id === 'procedure'
        })
      )
      var docElements = hasProcTab
        ? Array.isArray(elements)
          ? elements.filter(function (e) {
              return !e || e.concept !== 'Work'
            })
          : []
        : elements
      renderDocumentView(
        active,
        docElements,
        concepts,
        (meta && (meta.modelId || meta.model)) || '',
      )
    }
    renderMatrices(active, matrices, concepts, (meta && (meta.modelId || meta.model)) || '')
    // Files lives in Navigator; only a standalone Files console keeps its own panel.
    if (consoleScopeOf(meta) === 'files') {
      renderFilesTab(active, model && model.files, {
        elements: elements,
        changes: model && Array.isArray(model.changes) ? model.changes : [],
        onReveal: function (descriptor) {
          revealUnit(descriptor)
        },
      })
    }
    renderMetamodelView(active, schema, matrices, elements)
    renderSummaryView(active, model, schema, meta)
    renderUsersView(active, meta, model, elements, {
      drafts: state.store.drafts(),
      refs: refs,
      concepts: concepts,
      schema: schema,
      incomingById: incomingRelationsMap(elements),
      actions: cardActions,
      referenceIndex: referenceIndex,
      sortState: sortState,
    })
    renderVersionsView(active, meta)
    renderMapView(active, model, schema, meta)

    var searchBox = active.getElementById('nn-search')
    if (searchBox) {
      listen(searchBox, 'input', function (event) {
        refresh(event.target && event.target.value ? event.target.value : '', false, true)
      })
    }

    if (hasNeed(config, 'feedback-export')) {
      var exportBtn =
        active.getElementById('nn-feedback-open') || active.getElementById('nn-export-open')
      if (exportBtn && !exportBtn.getAttribute('data-nn-bound')) {
        exportBtn.setAttribute('data-nn-bound', '1')
        exportBtn.addEventListener('click', function () {
          openExportModal(active, state)
        })
      }
    }

    // "Reveal in context": navigate via the unit's canonical address in Navigator.
    function revealUnit(desc) {
      var address = String((desc && desc.address) || '')
      if (address && active.location) {
        var nextHash = '#' + address
        if (String(active.location.hash || '') === nextHash) onHash()
        else active.location.hash = nextHash
        return true
      }
      var box = active.getElementById('nn-search')
      if (box) box.value = address
      refresh(address)
      return false
    }

    function onHash() {
      if (active.defaultView) active.defaultView.dispatchEvent(new active.defaultView.Event('nn:hashchange'))
      var raw = String(active.location ? active.location.hash || '' : '').replace(/^#/, '')
      var parsed = parseViewHash(active.location ? active.location.hash : '')
      var activeCfg = tabs && typeof tabs.activeFilterConfig === 'function' ? tabs.activeFilterConfig() : null
      var isSortableHash =
        parsed.tab === 'explorer' ||
        parsed.tab === STRUCTURE_VIEW_ID ||
        parsed.tab === 'unified-explorer' ||
        parsed.tab === 'navigator' ||
        Boolean(activeCfg && activeCfg.sortable !== false)
      var sortChanged = isSortableHash && (parsed.sort !== sortState.key || parsed.dir !== sortState.dir)
      if (sortChanged) { sortState.key = parsed.sort; sortState.dir = parsed.dir }
      if (!scopedView && (parsed.q !== activeSearchQuery || sortChanged)) {
        // Back/forward to an entry with a different query: follow it.
        var box = active.getElementById('nn-search')
        if (box) box.value = parsed.q
        refresh(parsed.q, true)
      }
      if (!raw) return
      var target = active.getElementById(raw)
      if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView()
    }
    if (typeof active.defaultView !== 'undefined' && active.defaultView) {
      listen(active.defaultView, 'hashchange', onHash)
    } else if (typeof window !== 'undefined' && window.addEventListener) {
      listen(window, 'hashchange', onHash)
    }
    onHash()

    if (consoleScope.readOnly) applyReadOnlyControls(active)

    return {
      ok: true,
      needs: config.needs,
      elements: elements.length,
      controller: state.controller,
      registry: registry,
      state: state,
      scope: consoleScope,
    }
  }

  // Decodes the compressed nn-model slot, then runs the synchronous boot. A browser
  // without DecompressionStream (or a corrupt slot) gets a visible message, never a
  // blank page.
  function decodeAndBoot(doc) {
    return decodeModelSlot(doc)
      .then(function (modelText) {
        return boot(doc, { modelText: modelText })
      })
      .catch(function (err) {
        showBootError(doc, err)
        if (typeof console !== 'undefined' && console.warn)
          console.warn('nn-console boot failed', err)
        return { ok: false, reason: 'boot-failed', error: err }
      })
  }

  // The self-boot of this page, once autoBoot started it: resolves to the boot result.
  var autoBooted = null
  function whenBooted() {
    return autoBooted || Promise.resolve(null)
  }

  function autoBoot() {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.__innfoNoAutoBoot) return
      if (typeof document === 'undefined' || !document.getElementById) return
      if (
        document.documentElement &&
        document.documentElement.getAttribute('data-nn-console-booted') === 'true'
      )
        return
      if (!document.getElementById('nn-config')) return
      if (document.documentElement) {
        document.documentElement.setAttribute('data-nn-console-booted', 'true')
      }
      if (document.readyState === 'loading') {
        autoBooted = new Promise(function (resolve) {
          document.addEventListener('DOMContentLoaded', function () {
            resolve(decodeAndBoot(document))
          })
        })
      } else {
        autoBooted = decodeAndBoot(document)
      }
    } catch (err) {
      if (typeof console !== 'undefined' && console.warn)
        console.warn('nn-console boot failed', err)
    }
  }

  autoBoot()

  var PUBLIC_API = {
    version: CONSOLE_VERSION,
    CONSOLE_VERSION: CONSOLE_VERSION,
    REVIEWER_STORAGE_KEY: REVIEWER_STORAGE_KEY,
    ITEM_KINDS: ITEM_KINDS,
    slugify: slugify,
    slugifyReviewer: slugifyReviewer,
    changesetStampOf: changesetStampOf,
    hmacSha256Hex: hmacSha256Hex,
    sha256Hex: sha256Hex,
    consoleIdentityOf: consoleIdentityOf,
    consoleChangesetPayload: consoleChangesetPayload,
    consoleScopeMeta: consoleScopeMeta,
    draftStoreId: draftStoreId,
    getReviewerName: getReviewerName,
    setReviewerName: setReviewerName,
    usersOf: usersOf,
    userNamed: userNamed,
    renderAvatar: renderAvatar,
    stewardsOf: stewardsOf,
    stewardsOfAddress: stewardsOfAddress,
    parseConfig: parseConfig,
    hasNeed: hasNeed,
    parseSlots: parseSlots,
    decodeModelText: decodeModelText,
    encodeModelText: encodeModelText,
    decodeModelSlot: decodeModelSlot,
    decodeAndBoot: decodeAndBoot,
    whenBooted: whenBooted,
    showBootError: showBootError,
    resolveElementId: resolveElementId,
    filterElements: filterElements,
    buildRefsByName: buildRefsByName,
    renderRefDialog: renderRefDialog,
    renderCitationDialog: renderCitationDialog,
    renderBanner: renderBanner,
    renderNavbarIdentity: renderNavbarIdentity,
    safeSourceHref: safeSourceHref,
    parseOriginSlot: parseOriginSlot,
    copyBadgeText: copyBadgeText,
    draftStoreKey: draftStoreKey,
    openedElsewhere: openedElsewhere,
    renderFilterBar: renderFilterBar,
    renderRail: renderRail,
    renderErrors: renderErrors,
    mountElementTable: mountElementTable,
    parseViewHash: parseViewHash,
    buildViewHash: buildViewHash,
    mountElementBadges: mountElementBadges,
    mountElementMiniCards: mountElementMiniCards,
    mountElementCards: mountElementCards,
    renderExplorerToolbar: renderExplorerToolbar,
    sortElements: sortElements,
    sortTableElements: sortTableElements,
    renderMediaDialog: renderMediaDialog,
    renderFieldDetailDialog: renderFieldDetailDialog,
    renderMetamodelView: renderMetamodelView,
    incomingRelationsMap: incomingRelationsMap,
    renderDocument: renderDocument,
    renderDocumentView: renderDocumentView,
    buildTree: buildTree,
    resolveParentId: resolveParentId,
    resolveAxisParent: resolveAxisParent,
    inferHierarchyAxes: inferHierarchyAxes,
    chainOf: chainOf,
    compileChartSeries: compileChartSeries,
    monthAxis: monthAxis,
    renderChart: renderChart,
    renderGraph: renderGraph,
    renderCharts: renderCharts,
    renderTimelineGrid: renderTimelineGrid,
    createViewRegistry: createViewRegistry,
    createSheetRegistry: createSheetRegistry,
    registerSheet: defaultSheetRegistry.register,
    sheetRegistrar: defaultSheetRegistry.registrar,
    defaultSheetRegistry: defaultSheetRegistry,
    elementSheetMount: elementSheetMount,
    registerView: defaultViewRegistry.register,
    viewRegistrar: defaultViewRegistry.registrar,
    mountTabs: mountTabs,
    updateTabBadges: updateTabBadges,
    renderReviewTab: renderReviewTab,
    focusElementCard: focusElementCard,
    openInNavigator: openInNavigator,
    formatNavigatorHash: formatNavigatorHash,
    ensureFeedbackUi: ensureFeedbackUi,
    composeExport: composeExport,
    composeSavedExport: composeSavedExport,
    exportStateOf: exportStateOf,
    composeChangesetExport: composeChangesetExport,
    verdictDraft: verdictDraft,
    downloadChangesetExport: downloadChangesetExport,
    copyChangesetPrompt: copyChangesetPrompt,
    openExportReview: openExportModal,
    composePendingChangeset: composePendingChangeset,
    copyPendingChangeset: copyPendingChangeset,
    downloadPendingChangeset: downloadPendingChangeset,
    copyTextToClipboard: copyTextToClipboard,
    saveSnapshot: saveSnapshot,
    sendPending: sendPending,
    changeGroupsOf: changeGroupsOf,
    saveChangesToDomain: saveChangesToDomain,
    reloadFromDisk: reloadFromDisk,
    buildFolderPanel: buildFolderPanel,
    savedChangesTexts: savedChangesTexts,
    exportMenuItemsOf: exportMenuItemsOf,
    // What the one Send action would carry right now: counts, label, and one line per
    // item. A host shell (and the run banner) reads it instead of re-deriving the split.
    pendingSummary: function () {
      var doc = typeof document !== 'undefined' ? document : null
      return pendingSummaryOf((doc && doc.__nnConsoleState) || activeState || {})
    },
    // The same summary for a caller that already holds the drafts (a scoped view has no
    // console state of its own): the label and the preview lines stay identical.
    summarizePending: function (drafts) {
      var list = Array.isArray(drafts) ? drafts : []
      return pendingSummaryOf({
        store: {
          drafts: function () {
            return list
          },
        },
      })
    },
    copyAgentPrompt: copyAgentPrompt,
    composeAgentPrompt: composeAgentPrompt,
    mountNavbarActions: mountNavbarActions,
    boot: boot,
    fieldDefOf: fieldDefOf,
    resolveKnowledgeModel: resolveKnowledgeModel,
  }

  return PUBLIC_API
})
