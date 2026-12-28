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

