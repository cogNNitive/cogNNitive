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

