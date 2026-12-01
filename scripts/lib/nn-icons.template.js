/*! __NN_ICONS_HEADER__ */
// @ts-nocheck -- template: the ICONS map is substituted and window.nnIcons is assigned at render time
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory()
  } else {
    root.nnIcons = factory()
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict'

  /* @nn-icons-map */

  function getIconPaths(name) {
    var key = String(name || '')
      .toLowerCase()
      .trim()
    // No placeholder substitution: an unknown name is invalid data, and the
    // compiler refuses it (INVALID_ICON). Drawing a generic glyph here would hide
    // that, which is exactly the two-list design this catalog replaced.
    return ICONS[key] || ''
  }

  // The name lands in a class attribute: keep only slug characters.
  function safeClassName(name) {
    return (
      String(name || '')
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '') || 'default'
    )
  }

  // Every icon instance used to inline its own path tree: ~3 nodes each, and a real
  // domain console mounts ~25k icons, so that alone was 13% of the page's DOM. One
  // <symbol> per icon name is mounted once per document and each instance is a single
  // <use> pointing at it. Stroke/fill inherit from the instance, so the look is equal.
  var SPRITE_ID = 'nn-icon-sprite'
  var spriteDocs = typeof WeakMap === 'function' ? new WeakMap() : null
  var spriteSingle = null

  function symbolId(name) {
    return 'nn-i-' + safeClassName(name)
  }

  function spriteOf(doc) {
    if (!doc || typeof doc.createElementNS !== 'function') return null
    if (spriteDocs) {
      var known = spriteDocs.get(doc)
      if (known) return known
    } else if (spriteSingle && spriteSingle.doc === doc) {
      return spriteSingle
    }
    var host = doc.getElementById ? doc.getElementById(SPRITE_ID) : null
    if (!host) {
      var root = doc.body || doc.documentElement
      if (!root) return null
      host = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
      host.setAttribute('id', SPRITE_ID)
      host.setAttribute('aria-hidden', 'true')
      host.setAttribute('focusable', 'false')
      host.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden')
      root.insertBefore(host, root.firstChild)
    }
    var entry = { host: host, names: {}, doc: doc }
    var mounted = host.getElementsByTagName('symbol')
    for (var i = 0; i < mounted.length; i++) entry.names[mounted[i].getAttribute('id')] = true
    if (spriteDocs) spriteDocs.set(doc, entry)
    else spriteSingle = entry
    return entry
  }

  function ensureSymbol(doc, name) {
    var sprite = spriteOf(doc)
    if (!sprite) return null
    var id = symbolId(name)
    if (!sprite.names[id]) {
      var sym = doc.createElementNS('http://www.w3.org/2000/svg', 'symbol')
      sym.setAttribute('id', id)
      sym.setAttribute('viewBox', '0 0 24 24')
      sym.innerHTML = getIconPaths(name)
      sprite.host.appendChild(sym)
      sprite.names[id] = true
    }
    return id
  }

  function iconInner(name, doc) {
    var id = ensureSymbol(doc, name)
    return id ? '<use href="#' + id + '"></use>' : getIconPaths(name)
  }

  function getSvg(name, options) {
    var opts = options || {}
    var size = opts.size || 16
    var cls = opts.class || opts.className || ''
    var strokeWidth = opts.strokeWidth || 2
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null)
    var inner = iconInner(name, doc)
    return (
      '<svg class="lucide lucide-' +
      safeClassName(name) +
      (cls ? ' ' + cls : '') +
      '" width="' +
      size +
      '" height="' +
      size +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
      strokeWidth +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      inner +
      '</svg>'
    )
  }

  function Icon(props) {
    var p = props || {}
    var size = p.size || 16
    var cls = p.class || p.className || ''
    var strokeWidth = p.strokeWidth || 2
    var doc = p.doc || (typeof document !== 'undefined' ? document : null)
    var inner = iconInner(p.name, doc)
    if (typeof window !== 'undefined' && window.html) {
      return window.html`<svg class=${'lucide lucide-' + safeClassName(p.name) + (cls ? ' ' + cls : '')} width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${strokeWidth} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: inner }}></svg>`
    }
    return getSvg(p.name, p)
  }

  return {
    ICONS: ICONS,
    getIconPaths: getIconPaths,
    getSvg: getSvg,
    Icon: Icon,
  }
})
