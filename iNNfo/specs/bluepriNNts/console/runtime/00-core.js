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

  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : many || one + 's')
  }

  // A model id as any record spells it: a ledger may name a document by its path.
  function modelKey(id) {
    return String(id || '')
      .replace(/\\/g, '/')
      .replace(/^(?:\.\/)?kNNowledge\//, '')
      .replace(/(?:_NN)?\.md$/, '')
  }

  // How many elements each concept has, anywhere in the payload: the one count behind
  // "this concept has no elements" and the schema's box headers.
  function conceptElementCounts(elements) {
    var counts = {}
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (e && e.concept) counts[e.concept] = (counts[e.concept] || 0) + 1
    })
    return counts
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
      id === 'explorer' ||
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

