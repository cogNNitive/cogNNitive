/* global module: writable */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./ui-kit.js'))
  } else {
    root.nnReview = factory(root.nnUI)
  }
})(typeof self !== 'undefined' ? self : this, function (UI) {
  'use strict'

  // D5: the kit is a hard dependency; fail loudly rather than degrade silently.
  if (!UI) throw new Error('nnUI missing: load ui-kit.js first')

  var STORE_PREFIX = 'nn-console:v4:'
  var STORE_VERSION = 4
  var BASE_HASH_PATTERN = /^[0-9a-f]{16}$/
  // `run_start` asks the domain owner's agent to start a procedure run: { procedure, params,
  // run?, path? }. It targets no element, and the changeset export skips it (import_console
  // starts the run through procedure_start).
  // `run_handoff` is the person's final choice for a completed run: { run, choice }. It
  // targets no element either, and the changeset export skips it (import_console records it).
  var ITEM_KINDS = ['correction', 'comment', 'new', 'delete', 'verdict', 'accept_warnings', 'domain_alert_ack', 'run_start', 'run_handoff']
  var HANDOFF_CHOICES = ['administrator', 'agent']
  var RUN_SLUG = /^[a-z0-9][a-z0-9-]*$/
  // `<run-id>@<step-slug>`: the Step Run row that called a run.
  var CALLER_ADDRESS = /^[a-z0-9][a-z0-9-]*@[a-z0-9][a-z0-9-]*$/
  // A verdict is a decision on a gate, not a mutation: it carries the gate, its outcome and
  // the hash of the content that was reviewed, never a `base_hash`.
  var VERDICTS = ['approved', 'needs-change']

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
  }

  // The definition governing a matrix cell: the matrix definition of the same name.
  // A domaiNN can aggregate two blueprints that declare a matrix with the same
  // name, so the cell's target concept breaks the tie; a definition that names no
  // target never wins over one that names the cell's.
  function matrixCellDef(schema, matrix, col, target) {
    if (!schema) return null
    var want = String(matrix).toLowerCase()
    var defs = (Array.isArray(schema.matrices) ? schema.matrices : []).filter(function (d) {
      return d && String(d.name).toLowerCase() === want
    })
    if (defs.length <= 1) return defs[0] || null
    var targetKey = String(target == null ? '' : target).toLowerCase()
    if (targetKey) {
      var byTarget = defs.filter(function (d) {
        return String(d.target == null ? '' : d.target).toLowerCase() === targetKey
      })
      if (byTarget.length) return byTarget[0]
    }
    return defs[0]
  }

  // Declared definition of a field, keyed by (concept, field) so two concepts that
  // share a field name keep their own type/options. Case-insensitive on both parts.
  function fieldDefOf(schema, concept, field) {
    var fields = schema && Array.isArray(schema.fields) ? schema.fields : []
    var c = String(concept == null ? '' : concept).toLowerCase()
    var n = String(field == null ? '' : field).toLowerCase()
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i]
      if (
        f &&
        String(f.concept == null ? '' : f.concept).toLowerCase() === c &&
        String(f.name == null ? '' : f.name).toLowerCase() === n
      ) {
        return f
      }
    }
    return null
  }

  // The field value as written in the document: a console file rebases media paths
  // for display and keeps the document text in el.rawFields.
  function docFieldValue(el, key) {
    if (el && isObject(el.rawFields) && Object.prototype.hasOwnProperty.call(el.rawFields, key)) {
      return el.rawFields[key]
    }
    if (el && Array.isArray(el.fields)) {
      var match = el.fields.find(function (f) {
        return f && f.name === key
      })
      if (match) return match.value
    }
    return el && el.fields ? el.fields[key] : undefined
  }

  function deepCopy(value) {
    return JSON.parse(JSON.stringify(value))
  }

  function nextDraftId(drafts) {
    var max = 0
    ;(Array.isArray(drafts) ? drafts : []).forEach(function (d) {
      var m = /^fb-(\d+)$/.exec(String((d && d.id) || ''))
      if (m && Number(m[1]) > max) max = Number(m[1])
    })
    return 'fb-' + String(max + 1).padStart(3, '0')
  }

  function normalizeDraft(raw, id, modelId) {
    var d = isObject(raw) ? raw : {}
    var draft = {
      id: id || (typeof d.id === 'string' ? d.id : ''),
      element_id: d.element_id != null ? String(d.element_id) : '',
      concept: d.concept != null ? String(d.concept) : '',
      element: d.element != null ? String(d.element) : '',
      base_hash: d.base_hash != null ? String(d.base_hash) : '',
      kind: ITEM_KINDS.indexOf(d.kind) !== -1 ? d.kind : 'comment',
      created_at: d.created_at != null ? String(d.created_at) : null,
    }
    // Engine address of the target (file stem + element slug), captured with the draft
    // so a changeset export does not have to guess it from display titles.
    if (d.knowledge_id != null && d.knowledge_id !== '') draft.knowledge_id = String(d.knowledge_id)
    if (d.element_slug != null && d.element_slug !== '') draft.element_slug = String(d.element_slug)
    // Matrix-cell drafts target a matrix coordinate, not an element unit.
    if (d.matrix != null && d.matrix !== '') draft.matrix = String(d.matrix)
    if (d.row != null && d.row !== '') draft.row = String(d.row)
    if (d.col != null && d.col !== '') draft.col = String(d.col)
    if (d.target != null && d.target !== '') draft.target = String(d.target)
    if (Array.isArray(d.codes)) draft.codes = d.codes.map(String)
    if (Array.isArray(d.change_ids)) draft.change_ids = d.change_ids.map(String)
    if (d.field !== undefined && d.field !== null) draft.field = String(d.field)
    if (d.original !== undefined) draft.original = d.original
    if (d.proposed !== undefined) draft.proposed = d.proposed
    if (d.comment !== undefined && d.comment !== null) draft.comment = String(d.comment)
    // Verdict keys: the gate, its outcome, the reviewed content hash and, for a preview or
    // budget approval, the plan slice hash the reviewer saw.
    if (d.gate != null && d.gate !== '') draft.gate = String(d.gate)
    if (d.verdict != null && d.verdict !== '') draft.verdict = String(d.verdict)
    if (d.reviewed_hash != null && d.reviewed_hash !== '') draft.reviewed_hash = String(d.reviewed_hash)
    if (d.plan_hash != null && d.plan_hash !== '') draft.plan_hash = String(d.plan_hash)
    if (d.notes != null && d.notes !== '') draft.notes = String(d.notes)
    if (d.sources !== undefined && d.sources !== null) {
      draft.sources = Array.isArray(d.sources) ? deepCopy(d.sources) : d.sources
    }
    // Run request keys: the procedure (id or domain-relative path), its slot values, and an
    // optional run slug and resolution scope.
    if (d.procedure != null && d.procedure !== '') draft.procedure = String(d.procedure)
    if (isObject(d.params)) draft.params = deepCopy(d.params)
    if (d.run != null && d.run !== '') draft.run = String(d.run)
    if (d.path != null && d.path !== '') draft.path = String(d.path)
    // The Step Run row (`<run-id>@<step-slug>`) of the run that called this one.
    if (d.caller != null && d.caller !== '') draft.caller = String(d.caller)
    if (d.choice != null && d.choice !== '') draft.choice = String(d.choice)
    // Canonical unit address of the target: `<model>@<slug>`, plus `&<field>` when the draft
    // edits one field. A record that predates the field is derived from its own keys, so the
    // decoration can match exactly instead of guessing by suffix.
    var fieldPart = d.field && d.field !== '__name' ? '&' + String(d.field) : ''
    if (d.kind === 'accept_warnings') {
      draft.address = String(d.target || d.knowledge_id || d.address || '')
    } else if (d.kind === 'domain_alert_ack') {
      draft.address = String(d.target || d.address || '')
      if (d.fingerprint != null) draft.fingerprint = String(d.fingerprint)
    } else if (d.address != null && d.address !== '') {
      draft.address = String(d.address)
    } else if (
      d.knowledge_id != null &&
      d.element_slug != null &&
      d.knowledge_id !== '' &&
      d.element_slug !== ''
    ) {
      draft.address = String(d.knowledge_id) + '@' + String(d.element_slug) + fieldPart
    } else if (d.element_id != null && d.element_id !== '') {
      // A domain export's element id is already `<model>@<slug>`: never prefix it twice.
      var elementId = String(d.element_id)
      var model = modelId != null && elementId.indexOf('@') === -1 ? String(modelId) : ''
      draft.address = (model ? model + '@' : '') + elementId + fieldPart
    }
    return draft
  }

  function createMemoryStorage() {
    var map = {}
    return {
      getItem: function (k) {
        return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null
      },
      setItem: function (k, v) {
        map[k] = String(v)
      },
      removeItem: function (k) {
        delete map[k]
      },
    }
  }

  function resolveStorage(storage) {
    if (!storage) return { storage: createMemoryStorage(), persistent: false }
    try {
      storage.getItem(STORE_PREFIX + '__probe__')
      return { storage: storage, persistent: true }
    } catch {
      return { storage: createMemoryStorage(), persistent: false }
    }
  }

  // Options: `onError(err)` is called when a write fails (the draft stays in memory
  // only); `onRemoteChange()` is called after another tab changed this store.
  // The store is keyed by the console's stable store key only (the domain id for a
  // domain console, `::view:<id>` for a standalone view). It records no model or
  // domain version: staleness is per draft (`base_hash`), never at the store level.
  function createDraftStore(storage, modelId, options) {
    var opts = isObject(options) ? options : {}
    var resolved = resolveStorage(storage)
    var backing = resolved.storage
    var persistent = resolved.persistent
    var key = STORE_PREFIX + String(modelId == null ? '' : modelId)

    function emptyState() {
      return {
        v: STORE_VERSION,
        modelId: modelId,
        drafts: [],
      }
    }

    function read() {
      var raw
      try {
        raw = backing.getItem(key)
      } catch {
        return emptyState()
      }
      if (!raw) return emptyState()
      var parsed
      try {
        parsed = JSON.parse(raw)
      } catch {
        return emptyState()
      }
      if (!isObject(parsed) || parsed.v !== STORE_VERSION) {
        return emptyState()
      }
      if (String(parsed.modelId) !== String(modelId)) {
        return emptyState()
      }
      var drafts = Array.isArray(parsed.drafts)
        ? parsed.drafts.map(function (d) {
            return normalizeDraft(d, null, modelId)
          })
        : []
      return {
        v: STORE_VERSION,
        modelId: modelId,
        drafts: drafts,
      }
    }

    // A failed write is reported, and the in-memory state then runs ahead of storage:
    // until a write succeeds again, mutations build on memory rather than on a re-read
    // that would silently drop the unsaved drafts.
    var memoryAhead = false

    function write(next) {
      try {
        backing.setItem(key, JSON.stringify(next))
        memoryAhead = false
      } catch (err) {
        memoryAhead = true
        if (typeof opts.onError === 'function') opts.onError(err)
      }
    }

    var state = read()
    if (opts.initialDrafts && Array.isArray(opts.initialDrafts) && opts.initialDrafts.length > 0) {
      var indexById = {}
      state.drafts.forEach(function (d, i) {
        if (d && d.id) indexById[d.id] = i
      })
      var modified = false
      opts.initialDrafts.forEach(function (d) {
        var norm = normalizeDraft(d, null, modelId)
        if (!norm) return
        if (norm.id && indexById[norm.id] !== undefined) {
          state.drafts[indexById[norm.id]] = norm
          modified = true
        } else {
          state.drafts.push(norm)
          if (norm.id) indexById[norm.id] = state.drafts.length - 1
          modified = true
        }
      })
      if (modified) {
        write(state)
      }
    }

    // Read-merge-write: every mutation starts from what storage holds now, so a draft
    // saved in another tab since our last read is kept instead of overwritten.
    function mutate(change) {
      if (!memoryAhead) state = read()
      var result = change(state)
      write(state)
      return result
    }

    var onStorage = null
    var listenTarget = typeof window !== 'undefined' && window && window.addEventListener ? window : null
    // A foreign write forces a re-read and a re-render, and a domain console is big
    // enough that this is the most expensive thing the store can trigger. The first
    // event still notifies synchronously (consumers depend on it); the ones that
    // follow are dropped until the next frame, so a burst costs one re-render. A tab
    // nobody is looking at defers the whole thing until it is visible again.
    var remoteSuppressed = false
    var remoteDeferred = false

    function releaseRemote() {
      remoteSuppressed = false
    }

    function scheduleRemoteChange() {
      if (typeof opts.onRemoteChange === 'function') opts.onRemoteChange()
      if (remoteSuppressed) return
      remoteSuppressed = true
      if (typeof listenTarget.requestAnimationFrame === 'function') {
        listenTarget.requestAnimationFrame(releaseRemote)
      } else {
        listenTarget.setTimeout(releaseRemote, 16)
      }
    }

    function flushRemoteChange() {
      if (!remoteDeferred) return
      if (listenTarget.document && listenTarget.document.hidden) return
      remoteDeferred = false
      scheduleRemoteChange()
    }

    if (listenTarget && persistent) {
      onStorage = function (event) {
        if (event && event.key !== null && event.key !== undefined && event.key !== key) return
        if (memoryAhead) return
        state = read()
        if (listenTarget.document && listenTarget.document.hidden) {
          remoteDeferred = true
          return
        }
        scheduleRemoteChange()
      }
      listenTarget.addEventListener('storage', onStorage)
      listenTarget.addEventListener('visibilitychange', flushRemoteChange)
    }

    return {
      persistent: persistent,
      key: key,
      drafts: function () {
        return deepCopy(state.drafts)
      },
      addDraft: function (input) {
        var raw = isObject(input) ? input : {}
        var isMatrix = raw.matrix != null && raw.matrix !== '' && raw.row != null && raw.col != null
        if (raw.kind === 'new') {
          // A new element has no target in the model yet: it is addressed by its
          // model, concept and name instead of an element id and hash.
          var missing = ['knowledge_id', 'concept', 'element'].filter(function (key) {
            return raw[key] == null || raw[key] === ''
          })
          if (missing.length) {
            throw new TypeError('nnReview.createDraftStore: new draft requires ' + missing.join(', '))
          }
        } else if (raw.kind === 'verdict') {
          // The target is the scene, addressed by its model and slug; the content hash it
          // reviews is `reviewed_hash`, so `base_hash` is neither needed nor meaningful.
          var noVerdict = ['knowledge_id', 'element_slug', 'gate', 'verdict', 'reviewed_hash'].filter(function (key) {
            return raw[key] == null || raw[key] === ''
          })
          if (noVerdict.length) {
            throw new TypeError('nnReview.createDraftStore: verdict draft requires ' + noVerdict.join(', '))
          }
          if (VERDICTS.indexOf(String(raw.verdict)) === -1) {
            throw new TypeError('nnReview.createDraftStore: verdict must be one of ' + VERDICTS.join(', '))
          }
        } else if (raw.kind === 'accept_warnings') {
          var acceptTarget = raw.target || raw.knowledge_id
          if (!acceptTarget || String(acceptTarget).trim() === '') {
            throw new TypeError('nnReview.createDraftStore: accept_warnings draft requires target')
          }
          if (!Array.isArray(raw.codes) || raw.codes.length === 0) {
            throw new TypeError('nnReview.createDraftStore: accept_warnings draft requires codes')
          }
          var acceptNotes = raw.notes != null ? raw.notes : raw.comment
          if (!acceptNotes || String(acceptNotes).trim() === '') {
            throw new TypeError('nnReview.createDraftStore: accept_warnings draft requires notes')
          }
        } else if (raw.kind === 'domain_alert_ack') {
          if (!raw.target || String(raw.target).trim() === '') {
            throw new TypeError('nnReview.createDraftStore: domain_alert_ack draft requires target')
          }
          if (!raw.fingerprint || String(raw.fingerprint).trim() === '') {
            throw new TypeError('nnReview.createDraftStore: domain_alert_ack draft requires fingerprint')
          }
        } else if (raw.kind === 'run_start') {
          if (raw.procedure == null || String(raw.procedure).trim() === '') {
            throw new TypeError('nnReview.createDraftStore: run_start draft requires procedure')
          }
          if (raw.params != null && !isObject(raw.params)) {
            throw new TypeError('nnReview.createDraftStore: run_start params must be an object')
          }
          if (raw.run != null && raw.run !== '' && !RUN_SLUG.test(String(raw.run))) {
            throw new TypeError('nnReview.createDraftStore: run_start run must be a lowercase slug')
          }
          if (raw.caller != null && raw.caller !== '' && !CALLER_ADDRESS.test(String(raw.caller))) {
            throw new TypeError(
              'nnReview.createDraftStore: run_start caller must be a <run-id>@<step-slug> address',
            )
          }
        } else if (raw.kind === 'run_handoff') {
          if (raw.run == null || !RUN_SLUG.test(String(raw.run))) {
            throw new TypeError('nnReview.createDraftStore: run_handoff draft requires a run slug')
          }
          if (HANDOFF_CHOICES.indexOf(String(raw.choice)) === -1) {
            throw new TypeError(
              'nnReview.createDraftStore: run_handoff choice must be one of ' +
                HANDOFF_CHOICES.join(', '),
            )
          }
        } else if (raw.kind !== 'domain_alert_ack' && !isMatrix && (!raw.element_id || !raw.base_hash)) {
          throw new TypeError('nnReview.createDraftStore: element_id and base_hash required')
        }
        return deepCopy(
          mutate(function (s) {
            // A verdict is THE decision on one (model, scene, gate): a later one
            // replaces it in place and keeps its id, so a re-export after a failed
            // apply carries each decision once (#606).
            if (raw.kind === 'verdict') {
              for (var i = 0; i < s.drafts.length; i++) {
                var prev = s.drafts[i]
                if (
                  prev &&
                  prev.kind === 'verdict' &&
                  prev.knowledge_id === String(raw.knowledge_id) &&
                  prev.element_slug === String(raw.element_slug) &&
                  prev.gate === String(raw.gate)
                ) {
                  var replaced = normalizeDraft(raw, prev.id, modelId)
                  s.drafts[i] = replaced
                  return replaced
                }
              }
            }
            // An accept_warnings draft replaces any prior unsent acceptance for the same model.
            if (raw.kind === 'accept_warnings') {
              var wantTarget = String(raw.target || raw.knowledge_id)
              for (var aw = 0; aw < s.drafts.length; aw++) {
                var prevAw = s.drafts[aw]
                if (
                  prevAw &&
                  prevAw.kind === 'accept_warnings' &&
                  String(prevAw.target || prevAw.knowledge_id || '') === wantTarget
                ) {
                  var updatedAw = normalizeDraft(raw, prevAw.id, modelId)
                  s.drafts[aw] = updatedAw
                  return updatedAw
                }
              }
            }
            // A run is handed off once: choosing again replaces the earlier choice in place.
            if (raw.kind === 'run_handoff') {
              for (var h = 0; h < s.drafts.length; h++) {
                var held = s.drafts[h]
                if (held && held.kind === 'run_handoff' && held.run === String(raw.run)) {
                  var rechosen = normalizeDraft(raw, held.id, modelId)
                  s.drafts[h] = rechosen
                  return rechosen
                }
              }
            }
            var draft = normalizeDraft(raw, raw.id || nextDraftId(s.drafts), modelId)
            s.drafts.push(draft)
            return draft
          }),
        )
      },
      removeDraft: function (id) {
        return deepCopy(
          mutate(function (s) {
            s.drafts = s.drafts.filter(function (d) {
              return d && d.id !== id
            })
            return s.drafts
          }),
        )
      },
      // Removes the given drafts (all of them without arguments), e.g. once exported.
      clearDrafts: function (ids) {
        var drop = Array.isArray(ids) ? ids : null
        mutate(function (s) {
          s.drafts = drop
            ? s.drafts.filter(function (d) {
                return d && drop.indexOf(d.id) === -1
              })
            : []
        })
      },
      destroy: function () {
        if (listenTarget && onStorage) listenTarget.removeEventListener('storage', onStorage)
        if (listenTarget && persistent) listenTarget.removeEventListener('visibilitychange', flushRemoteChange)
        onStorage = null
        remoteDeferred = false
      },
    }
  }

  function isTargetChanged(draft, elementsById) {
    var d = isObject(draft) ? draft : {}
    var byId = isObject(elementsById) ? elementsById : {}
    // A proposed new element has no target in the model yet, so it cannot be stale.
    if (d.kind === 'new') return false
    // A verdict's authorisation is `reviewed_hash`, checked by the engine against the
    // content it is applied to; there is no element `base_hash` to compare here.
    if (d.kind === 'verdict') return false
    // An accept_warnings decision targets a model, never an element hash.
    if (d.kind === 'accept_warnings') return false
    // A run request targets no element.
    if (d.kind === 'run_start' || d.kind === 'run_handoff') return false
    // Matrix-cell drafts have no element hash to compare against.
    if (d.matrix) return false
    var el = byId[d.element_id]
    if (!el) return true
    return el.hash !== d.base_hash
  }

  function currentFieldValue(el, field) {
    if (!isObject(el) || field === undefined || field === null) return undefined
    var key = String(field)
    if (el.fields && isObject(el.fields) && el.fields[key] !== undefined) return docFieldValue(el, key)
    if (key === 'name') return el.name
    if (key === 'description') return el.description
    return el[key]
  }

  // A stale draft whose proposed value already equals the element's current
  // value has nothing to review: the change was applied out-of-band (e.g. an
  // engine-side changeset). An empty proposed value on a field the element no
  // longer has is the applied clear. Such drafts are removed from the store when
  // the console loads, instead of the misleading 'target changed'.
  function isAlreadyApplied(draft, elementsById) {
    var d = isObject(draft) ? draft : {}
    if (d.proposed === undefined || d.proposed === null) return false
    var byId = isObject(elementsById) ? elementsById : {}
    var el = byId[d.element_id]
    if (!el) return false
    if (!isTargetChanged(d, byId)) return false
    var current = currentFieldValue(el, d.field)
    if (String(d.proposed) === '') return current === undefined || current === null
    if (current === undefined || current === null) return false
    return String(current) === String(d.proposed)
  }

  // A run request the agent already holds. A saved console keeps its drafts in the browser
  // after import_console wrote them, so the regenerated console shows the same request twice:
  // as the run's own row and as a pending draft. `runsById` is the payload's runs; a draft is
  // imported when its run exists (run_start), the run holds a row of the same name, action and
  // step (Step Request) or the run records its handoff (run_handoff). A row of that name with
  // other content is a conflict the person resolves, so it stays.
  function isAlreadyImported(draft, runsById) {
    var d = isObject(draft) ? draft : {}
    var runs = isObject(runsById) ? runsById : {}
    if (d.kind === 'run_start') return !!(d.run && runs[d.run])
    if (d.kind === 'run_handoff') return !!(d.run && runs[d.run] && runs[d.run].handoff)
    if (d.kind !== 'new' || d.concept !== 'Step Request') return false
    var run = runs[d.knowledge_id]
    var name = d.element_slug || d.element
    var row = run && isObject(run.requests) && name ? run.requests[name] : null
    if (!isObject(row)) return false
    var fields
    try {
      fields = typeof d.proposed === 'string' ? JSON.parse(d.proposed) : d.proposed
    } catch (e) {
      return false
    }
    if (!isObject(fields)) return false
    function same(a, b) {
      var left = a === undefined || a === null || a === '' ? '' : String(a).trim()
      var right = b === undefined || b === null || b === '' ? '' : String(b).trim()
      return left === right
    }
    return (
      same(fields.action, row.action) &&
      same(fields.step, row.step) &&
      same(fields.base_seq, row.baseSeq)
    )
  }

  // How many of a concept's elements currently carry a change that lives only in
  // this console (an unsent local draft). This is the rail's progress readout now
  // that the reviewed marks are gone.
  function progressByConcept(elements, drafts) {
    var list = Array.isArray(elements) ? elements : []
    var draftList = Array.isArray(drafts) ? drafts : []
    var out = {}
    list.forEach(function (el) {
      if (!el || !el.concept) return
      if (!out[el.concept]) out[el.concept] = { total: 0, pending: 0 }
      out[el.concept].total++
    })
    draftList.forEach(function (d) {
      if (!d) return
      var concept = d.concept || (d.target && d.target.concept)
      if (!concept || !out[concept]) return
      out[concept].pending++
    })
    return out
  }

  // Unsent counts per element, read ONLY from the browser draft store. Applied,
  // proposed and conflict changes never decorate a model view: they live in the
  // Changes tab.
  function unsentCountsByElement(drafts) {
    var counts = {}
    ;(Array.isArray(drafts) ? drafts : []).forEach(function (d) {
      if (!d || !d.element_id) return
      var id = String(d.element_id)
      counts[id] = (counts[id] || 0) + 1
    })
    return counts
  }

  function canReview(meta, elements, needs) {
    var m = isObject(meta) ? meta : {}
    var list = Array.isArray(elements) ? elements : []
    var declared = Array.isArray(needs) ? needs.indexOf('feedback-export') !== -1 : false
    if (!declared) return false
    if (typeof m.modelId !== 'string' || !m.modelId.trim()) return false
    if (list.length === 0) return false
    var allHashed = list.every(function (el) {
      return el && typeof el.hash === 'string' && BASE_HASH_PATTERN.test(el.hash)
    })
    return allHashed
  }

  /**
   * (C) The predicate is SPLIT by what each condition protects:
   *  - `canPropose`: a draft can be RECORDED and later applied (the model is
   *    addressable and every element carries a `base_hash` precondition). It does
   *    NOT depend on the export surface: drafts are local, and applying them lives
   *    outside the console (the MCP owns `propose_changeset` / `apply_change`).
   *  - `canReview` (= canExport): additionally needs the `feedback-export` surface
   *    that produces the `_changes_NN.md` artifact.
   */
  function canPropose(meta, elements) {
    var m = isObject(meta) ? meta : {}
    var list = Array.isArray(elements) ? elements : []
    if (typeof m.modelId !== 'string' || !m.modelId.trim()) return false
    if (list.length === 0) return false
    return list.every(function (el) {
      return el && typeof el.hash === 'string' && BASE_HASH_PATTERN.test(el.hash)
    })
  }

  // The payload groups resolved citations by field (`{ field: [citation] }`), but
  // UI.EditModal renders a flat list of `{ origin, source }`. Flatten and
  // map here so the modal's "Citations" section renders.
  function flattenCitations(citations) {
    if (Array.isArray(citations)) return citations
    if (!isObject(citations)) return []
    var out = []
    Object.keys(citations).forEach(function (field) {
      var list = citations[field]
      if (!Array.isArray(list)) return
      list.forEach(function (c) {
        if (!isObject(c)) return
        out.push({
          field: field,
          origin: c.error ? 'error' : (c.origin || 'document'),
          source: c.anchor ? String(c.path || '') + ' \u2192 ' + c.anchor : String(c.path || c.source || ''),
          exists: c.exists,
          error: c.error,
        })
      })
    })
    return out
  }

  // ---- Review controller (Slice 2) ----

  function makeEl(doc, tag, cls, text) {
    var node = doc.createElement(tag)
    if (cls) node.className = cls
    if (text != null) node.textContent = String(text)
    return node
  }

  /** The elements of a payload by id, by slug and by the bare id after `<model>@`. */
  function indexElementsById(elements) {
    var byId = {}
    ;(Array.isArray(elements) ? elements : []).forEach(function (el) {
      if (!el) return
      if (el.id) byId[el.id] = el
      if (el.slug && !byId[el.slug]) byId[el.slug] = el
      if (typeof el.id === 'string') {
        var at = el.id.indexOf('@')
        if (at !== -1) {
          var bare = el.id.slice(at + 1)
          if (!byId[bare]) byId[bare] = el
        }
      }
    })
    return byId
  }

  /**
   * Drop the drafts the console can already see were settled: a field draft whose value now
   * equals the element's current value, or an empty proposed value on a field the element no
   * longer has, and a run request the agent already imported (the run, its request row or its
   * handoff is in the payload). Every other draft stays Unsent until the reviewer discards it.
   * Boot calls it before the header paints, so the pending count is right on the first frame.
   */
  function purgeSettledDrafts(store, elements, runs) {
    if (!store || typeof store.drafts !== 'function' || typeof store.clearDrafts !== 'function') {
      return
    }
    var elementsById = indexElementsById(elements)
    var runsById = {}
    ;(Array.isArray(runs) ? runs : []).forEach(function (r) {
      if (r && r.id) runsById[r.id] = r
    })
    var ids = store
      .drafts()
      .filter(function (d) {
        return isAlreadyApplied(d, elementsById) || isAlreadyImported(d, runsById)
      })
      .map(function (d) {
        return d && d.id
      })
      .filter(Boolean)
    if (ids.length) store.clearDrafts(ids)
  }

  function createReviewController(doc, opts) {
    var options = isObject(opts) ? opts : {}
    var meta = isObject(options.meta) ? options.meta : {}
    var elements = Array.isArray(options.elements) ? options.elements : []
    var needs = Array.isArray(options.needs) ? options.needs : []
    var store = options.store
    var runsById = {}
    ;(Array.isArray(options.runs) ? options.runs : []).forEach(function (r) {
      if (r && r.id) runsById[r.id] = r
    })
    var elementsById = {}
    function indexElement(el) {
      if (!el) return
      if (el.id) elementsById[el.id] = el
      if (el.slug && !elementsById[el.slug]) elementsById[el.slug] = el
      if (typeof el.id === 'string') {
        var at = el.id.indexOf('@')
        if (at !== -1) {
          var bare = el.id.slice(at + 1)
          if (!elementsById[bare]) elementsById[bare] = el
        }
      }
    }
    elements.forEach(indexElement)

    function resolveElement(id, modelId) {
      if (!id) return null
      if (elementsById[id]) return elementsById[id]
      if (modelId && elementsById[modelId + '@' + id]) return elementsById[modelId + '@' + id]
      if (typeof id === 'string') {
        var at = id.indexOf('@')
        if (at !== -1 && elementsById[id.slice(at + 1)]) return elementsById[id.slice(at + 1)]
      }
      return null
    }

    // No review mode: an edit only ever creates a draft, so there is nothing to
    // "arm". Decoration and the edit affordance are always live; the changeset bar
    // is driven by the DRAFTS (see syncChangesetBar), not by a mode switch.
    var enabled = true
    var openPopover = null
    var modalStack = []
    var lastAnchor = null
    var toastEl = null
    var toastTimer = null

    // TOAST_TIMEOUT_MS: how long the "Change recorded" toast lingers before it
    // fades out on its own. It is dismissable at any time.
    var TOAST_TIMEOUT_MS = 8000

    function dismissToast() {
      if (toastTimer) {
        clearTimeout(toastTimer)
        toastTimer = null
      }
      if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl)
      toastEl = null
    }

    // One toast at a time: a second recorded change restarts the message rather
    // than stacking a queue. It says three things only — recorded, not applied,
    // export to apply — and never mentions where the change is stored.
    function showChangeToast() {
      if (typeof UI.Toast !== 'function' || !doc.body) return
      dismissToast()
      toastEl = UI.Toast(
        {
          title: UI.COPY.toastTitle,
          body: UI.COPY.toastBody,
        },
        { doc: doc, onClose: dismissToast },
      )
      doc.body.appendChild(toastEl)
      toastTimer = setTimeout(dismissToast, TOAST_TIMEOUT_MS)
    }

    function html() {
      return doc.documentElement
    }

    function closePopover() {
      if (openPopover && openPopover.parentNode) openPopover.parentNode.removeChild(openPopover)
      if (modalStack.length > 0) {
        openPopover = modalStack.pop()
        if (openPopover && typeof openPopover.focus === 'function') {
          openPopover.focus()
        }
      } else {
        openPopover = null
      }
    }

    function closeAllPopovers() {
      if (openPopover && openPopover.parentNode) openPopover.parentNode.removeChild(openPopover)
      openPopover = null
      while (modalStack.length > 0) {
        var m = modalStack.pop()
        if (m && m.parentNode) m.parentNode.removeChild(m)
      }
    }

    function valueKeyOf(v) {
      return String(v == null ? '' : v).trim().toLowerCase()
    }

    // Effective tags = own `tags` Field values plus inherited concept-level
    // values, de-duplicated case-insensitively (mirrors the console runtime).
    function effectiveTagsOf(el) {
      var out = []
      if (el && Array.isArray(el.tags)) {
        out = out.concat(el.tags)
      } else if (el && el.fields && el.fields.tags != null) {
        var own = el.fields.tags
        out = out.concat(Array.isArray(own) ? own : [own])
      }
      if (el && el.inherited && el.inherited.tags) {
        var iv = el.inherited.tags.value
        if (iv != null) out = out.concat(Array.isArray(iv) ? iv : [iv])
      }
      var seen = {}
      return out.filter(function (t) {
        var k = valueKeyOf(t)
        if (!k || seen[k]) return false
        seen[k] = true
        return true
      })
    }

    function saveDraft(anchorData, payload) {
      if (!store) return null
      // A `new` draft that names its own concept and fields is a whole new instance, not a
      // field write on an existing element: the procedure runner records its
      // `Execution Event` this way, and such a target is not in `elementsById` at all.
      // It supplies everything the draft needs, so it never consults the element index.
      if (payload.kind === 'new' && typeof payload.concept === 'string' && payload.concept !== '' && typeof payload.element === 'string' && payload.element !== '') {
        var fresh = {
          kind: 'new',
          // The caller owns the address: a `new` draft's target model is whatever the view
          // is naming (a run id, not the domain), and the element index cannot know it.
          knowledge_id: anchorData.knowledge_id || anchorData.modelId || meta.modelId,
          concept: payload.concept,
          element: payload.element,
        }
        if (payload.element_slug) fresh.element_slug = payload.element_slug
        if (payload.proposed !== undefined) fresh.proposed = payload.proposed
        if (payload.comment !== undefined && payload.comment !== null) {
          fresh.comment = String(payload.comment)
        }
        var savedFresh = store.addDraft(fresh)
        showChangeToast()
        refreshCount()
        return savedFresh
      }
      if (payload.kind === 'accept_warnings') {
        var acceptTargetId = String(
          payload.target || anchorData.modelId || anchorData.knowledge_id || meta.modelId || '',
        )
        var acceptDraft = {
          kind: 'accept_warnings',
          target: acceptTargetId,
          knowledge_id: acceptTargetId,
          codes: Array.isArray(payload.codes) ? payload.codes.slice() : [],
          notes: String(payload.notes || payload.comment || ''),
        }
        if (Array.isArray(payload.change_ids) && payload.change_ids.length > 0) {
          acceptDraft.change_ids = payload.change_ids.slice()
        }
        var savedAccept = store.addDraft(acceptDraft)
        showChangeToast()
        refreshCount()
        return savedAccept
      }
      if (anchorData.matrixCell) {
        var matrixDraft = {
          matrix: anchorData.matrix,
          row: anchorData.row,
          col: anchorData.col,
          element: anchorData.matrix,
          kind: payload.kind,
          // The owning model, not the domain: the changeset target must resolve in
          // apply_change. Falls back to the domain id only for legacy anchors.
          knowledge_id: anchorData.modelId || meta.modelId,
          original: anchorData.original,
        }
        if (payload.proposed !== undefined) matrixDraft.proposed = payload.proposed
        if (payload.comment !== undefined && payload.comment !== null) {
          matrixDraft.comment = String(payload.comment)
        }
        var savedMatrix = store.addDraft(matrixDraft)
        showChangeToast()
        refreshCount()
        return savedMatrix
      }
      var el = elementsById[anchorData.elementId]
      if (!el) return null
      // A verdict targets a scene and records a gate decision. It carries no `base_hash`:
      // its authority is the reviewed content hash the payload published.
      if (payload.kind === 'verdict') {
        var verdictDraft = {
          element_id: anchorData.elementId,
          concept: el.concept,
          element: el.name || el.id,
          kind: 'verdict',
          knowledge_id: el.modelId || meta.modelId,
          element_slug: el.slug,
          gate: payload.gate,
          verdict: payload.verdict,
          reviewed_hash: payload.reviewed_hash,
        }
        if (payload.plan_hash) verdictDraft.plan_hash = payload.plan_hash
        if (payload.notes) verdictDraft.notes = String(payload.notes)
        var savedVerdict = store.addDraft(verdictDraft)
        showChangeToast()
        refreshCount()
        return savedVerdict
      }
      var draft = {
        element_id: anchorData.elementId,
        concept: el.concept,
        element: el.name || el.id,
        base_hash: el.hash,
        kind: payload.kind,
        knowledge_id: el.modelId || meta.modelId,
        element_slug: el.slug,
      }
      if (payload.field !== undefined || anchorData.field) {
        draft.field = payload.field !== undefined ? payload.field : anchorData.field
        draft.original =
          payload.original !== undefined
            ? payload.original
            : docFieldValue(el, anchorData.field)
        if (payload.proposed !== undefined) draft.proposed = payload.proposed
      }
      if (payload.comment !== undefined && payload.comment !== null) {
        draft.comment = String(payload.comment)
      }
      // Canonical unit address of the draft target: the element badge, or that badge plus
      // `&<field>` when the draft edits one field. `__name` targets the element itself.
      draft.address = elementAddress(el)
      if (draft.field && draft.field !== '__name' && draft.address) {
        draft.address += '&' + draft.field
      }
      var saved = store.addDraft(draft)
      showChangeToast()
      refreshCount()
      return saved
    }

    // The host owns every draft-count surface (banner, Review tab badge,
    // pending text) and updates them through onDraftsChanged without
    // remounting the cards; decorations are re-applied here.
    function refreshCount() {
      if (typeof options.onDraftsChanged === 'function') options.onDraftsChanged()
      applyDecorations()
    }

    // Resolve an anchor to a KU-modal target. Returns null when the anchor is
    // not modal-editable (card comments, tag/relation proposals use popovers
    // or immediate comment drafts instead).
    // Candidates are the collection members of the field's `target_concepts`, from
    // the console reference index (`collections` + model titles). A reference may
    // cross models: that is what the address grammar is for. Each candidate carries
    // its title for display and its address as the value.
    function referenceCandidates(def) {
      var allowed = def && Array.isArray(def.target_concepts) ? def.target_concepts : []
      var index = options.referenceIndex
      if (!index || typeof UI.referenceCandidates !== 'function') return []
      return UI.referenceCandidates(index, allowed, '')
    }

    // The element's canonical address: `<model-id>@<slug>`.
    function elementAddress(e) {
      if (!e) return ''
      var model = String(e.modelId || meta.modelId || '')
      var slug = String(e.slug || e.id || '')
      return model && slug ? model + '@' + slug : slug
    }

    function kuModalTarget(anchorData) {
      // Matrix cells are edited through the same modal, addressed by coordinate.
      if (anchorData.matrixCell) {
        if (typeof UI.EditModal !== 'function') return null
        var cellDef = matrixCellDef(options.schema, anchorData.matrix, anchorData.col, anchorData.target)
        var cellValues = cellDef && Array.isArray(cellDef.values) ? cellDef.values : null
        var cellWidget = cellDef ? String(cellDef.widgetType || cellDef.widget || '') : ''
        var cellType = 'string'
        var cellValue = anchorData.original
        if (cellWidget === 'boolean') {
          cellType = 'boolean'
          // Any filled cell (a declared value, X, true) reads as checked.
          cellValue = anchorData.original !== '' && anchorData.original !== '-' && anchorData.original !== 'false'
        } else if (
          (cellWidget === 'set' || cellWidget === 'scale' || cellWidget === 'cycle') &&
          cellValues &&
          cellValues.length
        ) {
          cellType = 'select'
        }
        return {
          title: 'Edit ' + anchorData.matrix + ' → ' + anchorData.row + ' × ' + anchorData.col,
          fieldName: '__cell',
          type: cellType,
          options: cellType === 'select' ? cellValues : undefined,
          value: cellValue,
          draftField: '__cell',
          original: anchorData.original,
          citations: [],
          history: [],
        }
      }
      var el = resolveElement(anchorData.elementId, anchorData.modelId)
      if (!el || typeof UI.EditModal !== 'function') return null
      var base = {
        citations: flattenCitations(el.citations),
        history: Array.isArray(el.history) ? el.history : [],
      }
      if (anchorData.relRetarget) {
        var relTargetEl = resolveElement(anchorData.relTarget, anchorData.modelId)
        return {
          title: 'Retarget ' + (el.name || anchorData.elementId) + ' \u2192 ' + anchorData.relField,
          fieldName: anchorData.relField,
          type: 'reference',
          // The stored value is the address of the related element, shown by title
          // in the field and in the autocomplete.
          value: relTargetEl ? elementAddress(relTargetEl) : anchorData.relTarget,
          candidates: referenceCandidates(fieldDefOf(options.schema, el.concept, anchorData.relField)),
          modelId: el.modelId || meta.modelId,
          draftField: anchorData.relField,
          original: anchorData.relTarget,
          citations: base.citations,
          history: base.history,
        }
      }
      var field = anchorData.field
      if (!field) {
        return {
          title: el.name || anchorData.elementId,
          fieldName: null,
          value: null,
          citations: base.citations,
          history: base.history,
          modelId: el.modelId || meta.modelId,
        }
      }
      if (field === '__name') {
        return {
          title: 'Edit ' + (el.name || anchorData.elementId) + ' \u2192 name',
          fieldName: 'name',
          type: 'string',
          value: el.name,
          draftField: 'name',
          original: el.name,
          citations: base.citations,
          history: base.history,
        }
      }
      if (field === '__description') {
        return {
          title: 'Edit ' + (el.name || anchorData.elementId) + ' \u2192 description',
          fieldName: 'description',
          type: 'markdown',
          value: el.description,
          draftField: 'description',
          original: el.description,
          citations: base.citations,
          history: base.history,
        }
      }
      var fieldVal = docFieldValue(el, field)
      var schemaField = fieldDefOf(options.schema, el.concept, field)
      var fieldType =
        schemaField && schemaField.type
          ? schemaField.type
          : typeof fieldVal === 'number'
            ? 'number'
            : typeof fieldVal === 'boolean'
              ? 'boolean'
              : 'string'
      // Schema-declared string lists use the shared chip editor; untyped
      // containers retain the comment-only safety boundary.
      var editableList = schemaField && schemaField.multiple &&
        (fieldVal == null || typeof fieldVal === 'string' ||
          (Array.isArray(fieldVal) && fieldVal.every(function (v) { return typeof v === 'string' })))
      var valueIsContainer = !editableList && fieldVal !== null && typeof fieldVal === 'object'
      return {
        title: 'Edit ' + (el.name || anchorData.elementId) + ' \u2192 ' + field,
        fieldName: field,
        type: fieldType,
        value: fieldVal,
        valueCommentOnly: valueIsContainer,
        multiple: Boolean(schemaField && schemaField.multiple),
        options: schemaField ? schemaField.options : undefined,
        target_concepts: schemaField ? schemaField.target_concepts : undefined,
        candidates:
          schemaField && (schemaField.type === 'reference' || fieldType === 'reference')
            ? referenceCandidates(schemaField)
            : undefined,
        // The model the edit belongs to: a target inside it is written relative (`@slug`).
        modelId: el.modelId || meta.modelId,
        draftField: field,
        original: fieldVal,
        citations: base.citations.filter(function (c) {
          return !c.field || c.field === field
        }),
        history: base.history,
      }
    }

    // Incoming/outgoing relations for an element, for the modal's Connections
    // Sankey. Outgoing come from the element's own relations; incoming are the
    // relations of every other element that target it.
    function connectionsFor(el) {
      if (!el) return { center: '', incoming: [], outgoing: [] }
      var outgoing = []
      ;(Array.isArray(el.relations) ? el.relations : []).forEach(function (r) {
        if (!r) return
        var t = elementsById[r.target]
        outgoing.push({ id: r.target, label: r.targetLabel || (t && t.name) || r.target, field: r.field })
      })
      var incoming = []
      Object.keys(elementsById).forEach(function (id) {
        var other = elementsById[id]
        if (!other || id === el.id) return
        ;(Array.isArray(other.relations) ? other.relations : []).forEach(function (r) {
          if (r && r.target === el.id) {
            incoming.push({ id: other.id, label: other.name || other.id, field: r.field })
          }
        })
      })
      return { center: el.name || el.id || '', incoming: incoming, outgoing: outgoing }
    }

    function openModalFor(anchorData, target) {
      var targetEl = resolveElement(anchorData.elementId, anchorData.modelId)
      var modalTitle = target.title
      if (anchorData.info) {
        if (anchorData.field) {
          modalTitle = (targetEl ? (targetEl.name || anchorData.elementId) : anchorData.elementId) + ' \u2192 ' + anchorData.field
        } else if (targetEl) {
          modalTitle = targetEl.name || anchorData.elementId
        }
      }
      var modal = UI.EditModal(
        {
          title: modalTitle,
          element: targetEl,
          elementId: anchorData.elementId,
          concept: targetEl && targetEl.concept,
          fieldName: target.fieldName,
          type: target.type,
          value: target.value,
          options: target.options,
          candidates: target.candidates,
          modelId: target.modelId,
          history: target.history,
          historyOmitted: !!(meta && meta.changesOmitted),
          isComment: !!target.isComment,
          structure: !!target.structure,
          reviewer: typeof options.getReviewer === 'function' ? String(options.getReviewer() || '') : '',
          warning: (function () {
            var hasHash = !!(targetEl && typeof targetEl.hash === 'string' && BASE_HASH_PATTERN.test(targetEl.hash))
            if (targetEl && !hasHash) {
              return (
                'This element has no hash, so a proposal against it cannot be applied: ' +
                'the apply engine cannot verify the base_hash precondition.'
              )
            }
            return ''
          })(),
          commentOnly: !!target.commentOnly,
          valueCommentOnly: !!target.valueCommentOnly,
          multiple: !!target.multiple,
          connections: connectionsFor(targetEl),
          startTab: anchorData.startTab || (anchorData.info ? 'view' : (anchorData.edit ? 'edit' : 'view')),
        },
        {
          doc: doc,
          byId: elementsById,
          sheet:
            targetEl && typeof options.sheetForElement === 'function'
              ? options.sheetForElement(targetEl)
              : undefined,
          copyText: typeof options.copyText === 'function' ? options.copyText : undefined,
          onEvidence:
            typeof options.onEvidence === 'function' ? options.onEvidence : undefined,
          userOf: options.userOf,
          renderAvatar: options.renderAvatar,
          stewardsOf: options.stewardsOf,
          onSave: function (res) {
            if (res.isComment || target.commentOnly) {
              // Defence in depth: the kit already blocks an empty comment.
              if (String(res.comment == null ? '' : res.comment).trim() === '') return
              saveDraft(anchorData, { kind: 'comment', comment: res.comment })
            } else {
              saveDraft(anchorData, {
                kind: 'correction',
                field: target.draftField,
                original: target.original,
                proposed: res.proposed,
                comment: res.comment,
              })
            }
            closePopover()
          },
          onCancel: function () {
            closePopover()
            if (!openPopover && lastAnchor && typeof lastAnchor.focus === 'function') {
              lastAnchor.focus()
            }
          },
        },
      )
      // Which unit this modal is for: the contract a host or a test reads instead of
      // inferring it from the title or the DOM order.
      modal.setAttribute('data-nn-element-id', String(anchorData.elementId == null ? '' : anchorData.elementId))
      if (anchorData.field) modal.setAttribute('data-nn-field', String(anchorData.field))
      if (modalStack.length > 0) {
        modal.classList.add('nn-modal-nested')
        modal.setAttribute('data-nested-modal', 'true')
      }
      doc.body.appendChild(modal)
      openPopover = modal
      if (typeof modal.showModal === 'function') {
        modal.showModal()
      } else {
        modal.setAttribute('open', 'open')
      }
    }

    // Entry point for registered views: opens the one shared edit modal. With
    // anchorData.comment it opens in comment mode (an element-level comment
    // when there is no field). Returns false when the anchor has no modal.
    function openEdit(anchorData) {
      // Validate first: an invalid call must not close the open popover or
      // move the focus anchor.
      var target = kuModalTarget(anchorData)
      var el = resolveElement(anchorData.elementId, anchorData.modelId)
      if (!target && anchorData.comment && el) {
        target = {
          title: 'Comment on ' + (el.name || anchorData.elementId),
          fieldName: 'comment',
          type: 'string',
          value: '',
          commentOnly: true,
          citations: [],
          history: [],
        }
      }
      if (!target) return false
      // A field the exporter derived (a run's step and dates) is in no document, so a value
      // proposal against it could never apply: the modal stays open for comments only.
      if (
        el &&
        target.fieldName &&
        !target.commentOnly &&
        Array.isArray(el.derivedFields) &&
        el.derivedFields.indexOf(target.fieldName) >= 0
      ) {
        target = Object.assign({}, target, { commentOnly: true })
      }
      // Cancel returns focus to whatever had it when the view asked; focus
      // inside the modal being replaced does not count.
      var focused = doc.activeElement
      if (openPopover && focused && openPopover.contains(focused)) focused = lastAnchor

      if (openPopover) {
        if (openPopover.tagName === 'DIALOG') {
          modalStack.push(openPopover)
        } else if (openPopover.parentNode) {
          openPopover.parentNode.removeChild(openPopover)
          openPopover = null
        }
      }

      lastAnchor = focused && focused !== doc.body ? focused : null
      if (anchorData.comment) {
        target = Object.assign({}, target, { isComment: true })
        // A comment on the whole element has no value to propose: the modal is
        // comment-only. A field comment keeps the Propose/Comment toggle.
        if (!target.fieldName) target = Object.assign({}, target, { commentOnly: true })
      }
      if (anchorData.structure) target = Object.assign({}, target, { structure: true })
      openModalFor(anchorData, target)
      return true
    }

    // Info entry point: the same single modal, opened on the Lineage
    // tab. Available in both review modes (it is not a review control).
    function openInfo(anchorData) {
      return openEdit(Object.assign({}, anchorData, { info: true }))
    }

    // Adding a tag is one word typed in place: the "+ tag" button turns into a small
    // input. Enter (or leaving the field with a word in it) proposes the tag, Escape
    // cancels. It used to open the element's modal, which has no list editor.
    function startTagAdd(add, anchorData) {
      closePopover()
      lastAnchor = add
      if (!add.parentNode) return
      var input = makeEl(doc, 'input', 'nn-tag-input')
      input.setAttribute('type', 'text')
      input.setAttribute('aria-label', 'New tag')
      input.setAttribute('placeholder', 'tag')
      input.setAttribute('data-nn-ctl', 'tag-input')
      input.setAttribute('data-nn-review-ctl', '1')
      var done = false
      function finish(commit) {
        if (done) return
        done = true
        var text = String(input.value || '').trim()
        if (commit && text) {
          var elTag = resolveElement(anchorData.elementId, anchorData.modelId)
          var cur = effectiveTagsOf(elTag)
          var known = cur.some(function (t) {
            return valueKeyOf(t) === valueKeyOf(text)
          })
          if (!known) {
            // The draft re-renders the card, which drops this input with it.
            saveDraft(anchorData, {
              kind: 'correction',
              field: 'tags',
              original: cur,
              proposed: cur.concat([text]),
            })
            return
          }
        }
        if (input.parentNode) input.parentNode.replaceChild(add, input)
      }
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          if (ev.preventDefault) ev.preventDefault()
          finish(true)
        } else if (ev.key === 'Escape') {
          if (ev.preventDefault) ev.preventDefault()
          finish(false)
          if (typeof add.focus === 'function') add.focus()
        }
      })
      input.addEventListener('blur', function () {
        finish(true)
      })
      add.parentNode.replaceChild(input, add)
      if (typeof input.focus === 'function') input.focus()
    }

    function openFor(anchor, anchorData) {
      closePopover()
      lastAnchor = anchor
      // Tag membership is a `correction` on the `tags` Field carrying the full
      // new array (applied as `update_field`), never a comment draft.
      if (anchorData.tagRemove) {
        var elTag = resolveElement(anchorData.elementId, anchorData.modelId)
        var curTags = effectiveTagsOf(elTag)
        var nextTags = curTags.filter(function (t) {
          return valueKeyOf(t) !== valueKeyOf(anchorData.tagRemove)
        })
        saveDraft(anchorData, {
          kind: 'correction',
          field: 'tags',
          original: curTags,
          proposed: nextTags,
        })
        return
      }
      if (anchorData.relUnlink) {
        saveDraft(anchorData, {
          kind: 'comment',
          field: 'relations',
          comment:
            'Propose unlinking ' + anchorData.relField + ' \u2192 ' + anchorData.relUnlink,
        })
        return
      }

      var target = kuModalTarget(anchorData)
      if (target) {
        openModalFor(anchorData, target)
        return
      }

      var kinds = anchorData.field ? ['comment', 'correction'] : ['comment', 'delete']
      if (anchorData.tagAdd) kinds = ['correction']
      if (anchorData.relAdd) kinds = ['comment']
      var activeKind = kinds[0]
      var data = {
        kinds: kinds,
        label: anchorData.tagAdd
          ? 'Propose tag'
          : anchorData.relAdd
            ? 'Propose relation'
            : anchorData.field
              ? 'Annotate field'
              : 'Annotate element',
      }
      var targetEl = resolveElement(anchorData.elementId, anchorData.modelId)
      if (anchorData.field && targetEl) {
        data.original = docFieldValue(targetEl, anchorData.field)
      }
      var pop = UI.AnnotationPopover(data, {
        doc: doc,
        onSave: function () {
          var ta = pop.querySelector('textarea')
          var text = ta ? ta.value : ''
          if (anchorData.tagAdd) {
            var elTagAdd = elementsById[anchorData.elementId]
            var curAdd = effectiveTagsOf(elTagAdd)
            var nextAdd = curAdd.concat([text])
            saveDraft(anchorData, {
              kind: 'correction',
              field: 'tags',
              original: curAdd,
              proposed: nextAdd,
            })
          } else if (anchorData.relAdd) {
            saveDraft(anchorData, {
              kind: 'comment',
              field: 'relations',
              comment: 'Propose relation: ' + text,
            })
          } else if (activeKind === 'delete') {
            saveDraft(anchorData, { kind: 'delete' })
          } else if (anchorData.field && activeKind === 'correction' && ta) {
            saveDraft(anchorData, { kind: 'correction', proposed: ta.value })
          } else if (ta) {
            saveDraft(anchorData, { kind: 'comment', comment: ta.value })
          }
          closePopover()
        },
        onCancel: function () {
          closePopover()
          if (lastAnchor && typeof lastAnchor.focus === 'function') lastAnchor.focus()
        },
      })
      // The kit adds a correction textarea when a correction is offered; for a
      // card we still need a comment box, and both kinds reuse the same input.
      if (!anchorData.field) {
        var ta = doc.createElement('textarea')
        ta.className = 'nn-popover-comment'
        var saveBtn = pop.querySelector('.nn-popover-save')
        pop.insertBefore(ta, saveBtn)
      }
      Array.prototype.forEach.call(pop.querySelectorAll('.nn-popover-kind'), function (b) {
        b.addEventListener('click', function () {
          activeKind = b.getAttribute('data-kind')
        })
      })
      anchor.parentNode.insertBefore(pop, anchor.nextSibling)
      openPopover = pop
      var focusable = pop.querySelector('textarea, button')
      if (focusable && typeof focusable.focus === 'function') focusable.focus()
    }

    function annotateControl(anchorData, label) {
      var b =
        typeof UI.EditAnchor === 'function'
          ? UI.EditAnchor({ label: label || 'Annotate', icon: anchorData.field ? 'pencil' : 'message-square' })
          : makeEl(doc, 'button', 'nn-review-anchor', label || '+')
      b.setAttribute('data-nn-review-ctl', '1')
      b.setAttribute('data-nn-ctl', anchorData.field ? 'field-anchor' : 'card-anchor')
      if (anchorData.field) b.setAttribute('data-field', String(anchorData.field))
      b.setAttribute('type', 'button')
      b.setAttribute('aria-label', anchorData.field ? 'Annotate field' : 'Annotate element')
      b.addEventListener('click', function () {
        openFor(b, anchorData)
      })
      return b
    }

    // Pencils for name / description / marker KUs. They reuse openFor with a
    // virtual field so every editable KU funnels into the same KU modal.
    function kuEditControl(anchorData, label) {
      var b =
        typeof UI.EditAnchor === 'function'
          ? UI.EditAnchor({ label: label })
          : makeEl(doc, 'button', 'nn-review-anchor', '\u270e')
      b.setAttribute('data-nn-review-ctl', '1')
      b.setAttribute('data-nn-ctl', anchorData.ctl || 'ku-anchor')
      b.setAttribute('type', 'button')
      b.setAttribute('aria-label', label)
      b.setAttribute('title', label)
      b.addEventListener('click', function () {
        openFor(b, anchorData)
      })
      return b
    }

    // ---- New element (kind: 'new' draft) ----

    function schemaConcepts() {
      var list = options.schema && Array.isArray(options.schema.concepts) ? options.schema.concepts : []
      return list
        .map(function (c) {
          return typeof c === 'string' ? { name: c } : c
        })
        .filter(function (c) {
          return c && c.name
        })
    }

    // Fields the schema declares on one concept, from the flattened list the
    // payload carries (the same source the edit modal reads).
    function declaredFieldsOf(concept) {
      var all = options.schema && Array.isArray(options.schema.fields) ? options.schema.fields : []
      var key = String(concept).toLowerCase()
      return all.filter(function (f) {
        return f && f.name && String(f.concept == null ? '' : f.concept).toLowerCase() === key
      })
    }

    function openNew() {
      var concepts = schemaConcepts()
      if (!concepts.length || typeof UI.NewElementModal !== 'function') return false
      if (openPopover) {
        if (openPopover.tagName === 'DIALOG') {
          modalStack.push(openPopover)
        } else if (openPopover.parentNode) {
          openPopover.parentNode.removeChild(openPopover)
          openPopover = null
        }
      }
      var modal = UI.NewElementModal(
        {
          concepts: concepts.map(function (c) {
            return { name: c.name, fields: declaredFieldsOf(c.name) }
          }),
          candidates: elements,
          // meta.models[].id is the model id a changeset target resolves; in a domain
          // console meta.modelId is only the folder name.
          models: Array.isArray(meta.models) ? meta.models : [],
          defaultModel: meta.modelId,
        },
        {
          doc: doc,
          onSave: function (res) {
            if (!store) return
            var draft = {
              kind: 'new',
              knowledge_id: res.modelId || meta.modelId,
              concept: res.concept,
              element: res.name,
            }
            if (Object.keys(res.fields).length) draft.proposed = res.fields
            store.addDraft(draft)
            showChangeToast()
            refreshCount()
            closePopover()
          },
          onCancel: function () {
            closePopover()
          },
        },
      )
      doc.body.appendChild(modal)
      openPopover = modal
      if (typeof modal.showModal === 'function') modal.showModal()
      else modal.setAttribute('open', 'open')
      return true
    }

    function buildNewElementButton() {
      // Element creation is an application action; keep it in the navbar, outside
      // the focused send/review dialog.
      var host = doc.getElementById('nn-navbar-actions')
      if (!host || !store || !canReview(meta, elements, needs)) return null
      var existing = doc.querySelector('[data-nn="new-element"]')
      if (existing) return existing
      if (!schemaConcepts().length) return null
      var b = makeEl(doc, 'button', 'nn-new-element nn-navbar-action-btn', '+ New element')
      b.setAttribute('data-nn', 'new-element')
      b.setAttribute('aria-label', 'New element')
      b.setAttribute('type', 'button')
      b.addEventListener('click', openNew)
      host.appendChild(b)
      return b
    }

    function onKeydown(event) {
      if (!enabled) return
      if (!event) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      var target = event.target
      var tag = target && target.tagName ? String(target.tagName).toLowerCase() : ''
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if (target && target.isContentEditable) return
      if (openPopover || (modalStack && modalStack.length)) return

      var visible = []
      Array.prototype.forEach.call(
        doc.querySelectorAll('[data-nn-component="element-card"][data-element-id]'),
        function (card) {
          if (card.hidden) return
          visible.push(card)
        },
      )
      if (!visible.length) return

      var current = doc.activeElement
      // Focus may sit on a control INSIDE a card (a tag anchor, a pencil, the "+"),
      // so resolve the card by containment, not by identity.
      var idx = -1
      for (var vi = 0; vi < visible.length; vi++) {
        if (visible[vi] === current || (current && visible[vi].contains && visible[vi].contains(current))) {
          idx = vi
          break
        }
      }
      if (event.key === 'j') {
        if (typeof event.preventDefault === 'function') event.preventDefault()
        var next = visible[idx < 0 ? 0 : Math.min(idx + 1, visible.length - 1)]
        if (next && typeof next.focus === 'function') next.focus()
      } else if (event.key === 'k') {
        if (typeof event.preventDefault === 'function') event.preventDefault()
        var prev = visible[idx <= 0 ? 0 : idx - 1]
        if (prev && typeof prev.focus === 'function') prev.focus()
      } else if (event.key === 'c') {
        if (typeof event.preventDefault === 'function') event.preventDefault()
        var focused = idx >= 0 ? visible[idx] : visible[0]
        var fieldRow = focused.querySelector('[data-nn-ctl="field-anchor"]')
        if (
          fieldRow &&
          document.activeElement &&
          document.activeElement.closest &&
          document.activeElement.closest('[data-ku-kind="value"]')
        ) {
          fieldRow.dispatchEvent(new Event('click', { bubbles: true }))
        } else {
          // The card-level annotate popover was retired: `c` opens the shared KU
          // modal in comment mode for the focused element.
          openEdit({ elementId: focused.getAttribute('data-element-id'), comment: true })
        }
      }
    }

    function ensureCardFocusable(card) {
      if (!card.getAttribute('tabindex')) card.setAttribute('tabindex', '-1')
    }

    // The proposal ANCHORS on a card (tag and relation controls) are gated by
    // `canPropose`; this is the "anchor" half of the split.
    function decorateCardAnchors(card) {
      var elId = card.getAttribute('data-element-id')
      // The element-name and description pencils used to be inserted INSIDE the badge
      // and the description block, so they were permanently visible. Editing now lives
      // in the badge's own `+` flyout: no permanent affordance on the card.
      decorateTagRow(card, elId)
      decorateRelList(card, elId)
    }

    // Tags are not KUs (no sub-ID, no modal): membership is proposed with
    // +/x controls that record comment drafts. Marker chips keep pencils.
    function decorateTagRow(card, elId) {
      var row = card.querySelector('[data-nn-component="tag-row"]')
      if (!row) {
        // The card shows no row for an untagged element; the "+ tag" control still
        // needs one, and it goes away again when review mode is disabled.
        var cardBody = card.querySelector('.nn-card-body')
        if (!cardBody || typeof UI.TagRow !== 'function') return
        row = UI.TagRow({ tags: [] }, { doc: doc })
        row.setAttribute('data-nn-review-ctl', '1')
        var relList = cardBody.querySelector('[data-nn-component="rel-list"]')
        var refChild = relList && relList.parentNode === cardBody ? relList : null
        cardBody.insertBefore(row, refChild)
      }
      Array.prototype.forEach.call(row.querySelectorAll('.nn-tag'), function (tag) {
        if (tag.querySelector('[data-nn-ctl="tag-remove"]')) return
        var name = tag.getAttribute('data-tag') || tag.textContent
        var x = makeEl(doc, 'button', 'nn-tag-remove', '\u00d7')
        x.setAttribute('data-nn-review-ctl', '1')
        x.setAttribute('data-nn-ctl', 'tag-remove')
        x.setAttribute('type', 'button')
        x.setAttribute('aria-label', 'Propose removing tag ' + name)
        x.setAttribute('title', 'Propose removing tag ' + name)
        x.addEventListener('click', function () {
          openFor(x, { elementId: elId, tagRemove: name })
        })
        tag.appendChild(x)
      })
      if (!row.querySelector('[data-nn-ctl="tag-add"]')) {
        var add = makeEl(doc, 'button', 'nn-tag-add', '+ tag')
        add.setAttribute('data-nn-review-ctl', '1')
        add.setAttribute('data-nn-ctl', 'tag-add')
        add.setAttribute('type', 'button')
        add.setAttribute('aria-label', 'Propose a new tag')
        add.addEventListener('click', function () {
          startTagAdd(add, { elementId: elId, tagAdd: true })
        })
        row.appendChild(add)
      }
    }

    // Relations are reference-KUs: pencil = retarget (KU modal with a
    // reference widget), x = unlink proposal, link = navigate (kit-owned).
    function decorateRelList(card, elId) {
      var list = card.querySelector('[data-nn-component="rel-list"]')
      if (!list) return
      Array.prototype.forEach.call(
        list.querySelectorAll('.nn-rel-row'),
        function (rowItem) {
          var field = rowItem.getAttribute('data-rel-field') || 'related'
          var target = rowItem.getAttribute('data-rel-target') || ''
          if (!rowItem.querySelector('[data-nn-ctl="rel-retarget"]')) {
            var re = kuEditControl(
              { elementId: elId, relRetarget: true, relField: field, relTarget: target, ctl: 'rel-retarget' },
              'Retarget relation ' + field,
            )
            rowItem.appendChild(re)
          }
          if (!rowItem.querySelector('[data-nn-ctl="rel-unlink"]')) {
            var un = makeEl(doc, 'button', 'nn-rel-act danger', '\u00d7')
            un.setAttribute('data-nn-review-ctl', '1')
            un.setAttribute('data-nn-ctl', 'rel-unlink')
            un.setAttribute('type', 'button')
            un.setAttribute('aria-label', 'Propose unlinking ' + field)
            un.setAttribute('title', 'Propose unlinking ' + field)
            un.addEventListener('click', function () {
              openFor(un, { elementId: elId, relUnlink: target, relField: field })
            })
            rowItem.appendChild(un)
          }
        },
      )
      if (!card.querySelector('[data-nn-ctl="rel-add"]')) {
        var add = makeEl(doc, 'button', 'nn-rel-add', '+ relation')
        add.setAttribute('data-nn-review-ctl', '1')
        add.setAttribute('data-nn-ctl', 'rel-add')
        add.setAttribute('type', 'button')
        add.setAttribute('aria-label', 'Propose a new relation')
        add.addEventListener('click', function () {
          openFor(add, { elementId: elId, relAdd: true })
        })
        list.appendChild(add)
      }
    }

    function decorateFieldRow() {
        // The pencil in a value row used to be appended INSIDE the badge, so it was
        // permanently visible. Editing now lives in that badge's own `+` flyout.
      }

    // Matrix cells are not element units: each editable cell carries an anchor
    // that proposes an `update_matrix_cell` draft (row × col coordinate).
    function decorateMatrixCell(td) {
      if (!enabled || td.querySelector('[data-nn-ctl="matrix-cell-anchor"]')) return
      var anchorData = {
        matrixCell: true,
        matrix: td.getAttribute('data-matrix'),
        target: td.getAttribute('data-matrix-target') || '',
        row: td.getAttribute('data-row'),
        col: td.getAttribute('data-col'),
        original: td.getAttribute('data-cell-raw') || '',
        // The model that owns the matrix (the draft's D5 target model part).
        modelId: td.getAttribute('data-matrix-model') || '',
        field: '__cell',
        ctl: 'matrix-cell-anchor',
      }
      var b = kuEditControl(
        anchorData,
        'Edit matrix cell ' + anchorData.row + ' \u00d7 ' + anchorData.col,
      )
      b.setAttribute('data-field', '__cell')
      td.appendChild(b)
    }

    // Pending-change pip: a count badge on the unit it targets, visible in both
    // review modes (it reflects stored drafts). Counts are keyed by canonical
    // address; the DOM update itself is owned by the kit (nnUI.setUnitChanges).
    function decorateChangePips(root) {
      if (!store || typeof store.drafts !== 'function') return
      if (!UI || typeof UI.setUnitChanges !== 'function') return
      var host = root || doc
      if (!host.querySelectorAll) return
      var drafts = store.drafts() || []
      // Every draft carries its canonical address (normalizeDraft derives one for records
      // that predate the field), so decoration is an exact match. A suffix scan attributed a
      // draft to another element — or another model's row — whenever two addresses shared a
      // tail, which is worse than painting nothing.
      var counts = {}
      drafts.forEach(function (d) {
        if (!d || !d.address) return
        counts[d.address] = (counts[d.address] || 0) + 1
      })
      UI.setUnitChanges(host, counts, {
        onChanges: function (address) {
          if (typeof openInfo === 'function') openInfo(anchorFromDescriptor({ address: address }))
        },
      })
    }

    // ONE change signal per row: the Unsent marker, read ONLY from the browser
    // draft store. Applied, proposed and conflict changes never decorate a model
    // view. Decoration is capability-free (it reflects state, never a proposal),
    // so it runs however the console boots.
    function decorateChangeState(root) {
      var scope = root || doc
      if (!scope || !scope.querySelectorAll) return
      var countsByEl = unsentCountsByElement(store ? store.drafts() : [])
      Array.prototype.forEach.call(
        // A change sheet is a change record, not a model row: it renders its own
        // state and must never receive the per-element Unsent decoration too.
        scope.querySelectorAll(
          '[data-nn-component="element-card"][data-element-id]:not([data-nn-change-sheet])',
        ),
        function (card) {
          ensureCardFocusable(card)
          var elId = card.getAttribute('data-element-id')
          var count = countsByEl[elId] || 0
          var head = card.querySelector('.nn-card-head') || card
          var host = head.querySelector('[data-nn-change-state]')
          if (!count) {
            if (host && host.parentNode) host.parentNode.removeChild(host)
            return
          }
          if (!host) {
            host = makeEl(doc, 'span', 'nn-review-badges')
            host.setAttribute('data-nn-change-state', '')
            head.appendChild(host)
          }
          host.innerHTML = ''
          if (typeof UI.StatusBadge !== 'function') return
          var badge = UI.StatusBadge({
            status: 'local',
            count: count,
            label: typeof UI.statusLabel === 'function' ? UI.statusLabel('local') : 'Unsent',
            title: count + ' unsent',
          })
          badge.classList.add('nn-change-state')
          host.appendChild(badge)
        },
      )
    }

    function decorateRailProgress() {
      if (!doc.querySelectorAll || !store) return
      // The rail readout is the change, not a review mark: pending drafts per concept
      // WITHIN the model the row belongs to. A row nested in a model's <details> must
      // report that model's elements, never the domaiNN-wide total.
      // ponytail: a draft addressed only by concept (no element binding) still counts
      // in every model declaring that concept; scope by element_id when that shows.
      var drafts = store.drafts()
      var global = progressByConcept(elements, drafts)
      var byModel = {}
      Array.prototype.forEach.call(
        doc.querySelectorAll('.nn-rail-item, [data-scope-facet="concept"] .nn-facet-item[data-concept], [data-key]'),
        function (btn) {
          var key = btn.getAttribute('data-concept') || btn.getAttribute('data-key')
          if (!key || key === '__all') return
          var entry = global[key]
          var owner = btn.closest ? btn.closest('details') : null
          var summary = owner ? owner.querySelector('summary[data-model]') : null
          var mid = summary ? summary.getAttribute('data-model') : null
          if (mid) {
            if (!Object.prototype.hasOwnProperty.call(byModel, mid)) {
              byModel[mid] = progressByConcept(
                (Array.isArray(elements) ? elements : []).filter(function (el) {
                  return el && String(el.modelId || el.modelFile || '') === mid
                }),
                drafts,
              )
            }
            entry = byModel[mid][key]
          }
          if (!entry) return
          var existing = btn.querySelector('[data-nn-component="rail-progress"]')
          if (existing) existing.parentNode.removeChild(existing)
          // The readout reports a change, not a total: with nothing pending it would
          // only repeat the count badge beside it (`Video 1` followed by `0/1`), so it
          // is dropped entirely while there is nothing to show.
          if (!entry.pending) return
          btn.appendChild(
            UI.RailProgress({
              total: entry.total,
              pending: entry.pending,
            }),
          )
        },
      )
    }

    // The changeset bar is STATE-driven: it appears when there is at least one draft
    // and hides when there is none. There is no mode to enter or leave.
    function syncChangesetBar() {
      var dock = doc.getElementById('nn-review-dock')
      if (!dock) return
      var count = store && typeof store.drafts === 'function' ? store.drafts().length : 0
      if (count > 0) {
        dock.style.removeProperty('display')
        dock.setAttribute('data-visible', 'true')
      } else {
        dock.style.setProperty('display', 'none', 'important')
        dock.removeAttribute('data-visible')
      }
    }

    function applyDecorations() {
      // State decoration is capability-free: the change-state badge and the change
      // pips reflect state, not proposals, and are always shown (there is no mode).
      // The rail progress readout is the exception — it only appears while a row has
      // something pending, because it reports a change and not a total.
      decorateChangeState()
      decorateChangePips()
      syncChangesetBar()
      if (!enabled) return
      decorateRailProgress()
      // (C): the edit ANCHORS need a PROPOSABLE domain (modelId + every element has a
      // base_hash). The export surface is gated separately, by canReview.
      if (!canPropose(meta, elements)) return
      decorateAnchors(doc)
    }

    // One malformed node must never abort the whole decoration pass: a throw
    // here used to leave every later target (matrix cells in particular)
    // undecorated. Each node is decorated in isolation; failures are logged.
    function safeDecorate(fn) {
      return function (node) {
        try {
          fn(node)
        } catch (err) {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('nn review: skipped decorating a node', err)
          }
        }
      }
    }

    // Proposal anchors (tag/relation controls, matrix-cell anchors): the caller gates
    // these on `canPropose`, the edit half of the split.
    function decorateAnchors(root) {
      if (!enabled) return
      var host = root || doc
      if (!host || !host.querySelectorAll) return
      Array.prototype.forEach.call(
        host.querySelectorAll('[data-nn-component="element-card"][data-element-id]'),
        safeDecorate(decorateCardAnchors),
      )
      Array.prototype.forEach.call(
        host.querySelectorAll('[data-ku-kind="value"][data-field]'),
        safeDecorate(decorateFieldRow),
      )
      Array.prototype.forEach.call(
        host.querySelectorAll('td[data-matrix][data-row][data-col]'),
        safeDecorate(decorateMatrixCell),
      )
    }

    // Retained public name: decorating an element covers its change-state signal
    // and its proposal anchors (the state + anchor halves together).
    function decorate(root) {
      if (!enabled) return
      decorateChangeState(root)
      decorateAnchors(root)
    }

    function onRendered(event) {
      var root = event && event.detail ? event.detail.root : null
      // No review mode and no Edit-structure switch: there is no mode to enter, so
      // the export surface controls are installed unconditionally. Adding the same
      // listener twice is a no-op, so a re-render stays idempotent.
      if (canReview(meta, elements, needs)) {
        buildNewElementButton()
        if (doc.addEventListener) doc.addEventListener('keydown', onKeydown)
      }
      decorateCounter()
      // State decoration has always been unconditional; the CAPABILITY gate
      // applies to the edit anchors (where a proposal starts).
      decorateChangeState()
      decorateChangePips(root || doc)
      if (enabled) {
        decorateRailProgress()
      }
      if (enabled && canPropose(meta, elements)) {
        decorateAnchors(root || doc)
      }
    }

    function enable() {
      enabled = true
      if (html()) html().setAttribute('data-nn-review', 'on')
      if (doc.addEventListener) doc.addEventListener('keydown', onKeydown)
      applyDecorations()
      var dock = doc.getElementById('nn-review-dock')
      if (dock) {
        dock.style.removeProperty('display')
        dock.setAttribute('data-visible', 'true')
        dock.classList.add('active', 'nn-dock-blinking')
        if (dock._blinkTimer) clearTimeout(dock._blinkTimer)
        dock._blinkTimer = setTimeout(function () {
          dock.classList.remove('nn-dock-blinking')
          dock._blinkTimer = null
        }, 5000)
      }
    }

    function disable() {
      enabled = false
      closePopover()
      dismissToast()
      if (doc.removeEventListener) doc.removeEventListener('keydown', onKeydown)
      if (html()) {
        html().removeAttribute('data-nn-review')
        html().removeAttribute('data-nn-structure')
      }
      var dock = doc.getElementById('nn-review-dock')
      if (dock) {
        dock.style.setProperty('display', 'none', 'important')
        dock.removeAttribute('data-visible')
        dock.classList.remove('active', 'nn-dock-blinking')
        if (dock._blinkTimer) {
          clearTimeout(dock._blinkTimer)
          dock._blinkTimer = null
        }
      }
      Array.prototype.forEach.call(doc.querySelectorAll('[data-nn-review-ctl]'), function (n) {
        if (n.parentNode) n.parentNode.removeChild(n)
      })
      Array.prototype.forEach.call(
        doc.querySelectorAll('[data-nn-component="rail-progress"]'),
        function (n) {
          if (n.parentNode) n.parentNode.removeChild(n)
        },
      )
    }

    function destroy() {
      disable()
      if (doc.removeEventListener) doc.removeEventListener('nn:rendered', onRendered)
    }

    // A11y: the draft counter is a polite live region (C13).
    function decorateCounter() {
      var counter = doc.querySelector('[data-nn="draft-count"]')
      if (counter) {
        counter.setAttribute('role', 'status')
        counter.setAttribute('aria-live', 'polite')
      }
    }

    function anchorFromDescriptor(descriptor) {
      var address = String((descriptor && descriptor.address) || '')
      var at = address.indexOf('@')
      var model = at === -1 ? address : address.slice(0, at)
      var rest = at === -1 ? '' : address.slice(at + 1)
      var segs = rest.split('&')
      var unit = segs[0] || ''
      var subs = segs.slice(1)
      if (!unit) return { elementId: '', modelId: model }
      if (unit.indexOf('concept:') === 0) {
        return { elementId: null, modelId: model, concept: unit.slice('concept:'.length), field: subs[0] }
      }
      if (subs.length === 2) {
        return { elementId: unit, modelId: model, field: '__cell', row: subs[0], col: subs[1] }
      }
      if (subs.length === 1) {
        return { elementId: unit, modelId: model, field: subs[0] }
      }
      return { elementId: unit, modelId: model, field: null }
    }

    // One descriptor-driven entry point for every Ku action. `Ku` never knows
    // about review mode; the delegated listener forwards here and this function
    // decides whether the action is legal right now.
    function handleKuAction(action, descriptor) {
      if (!descriptor) return false
      var anchorData = anchorFromDescriptor(descriptor)
      if (action === 'info') {
        return openInfo(anchorData)
      }
      if (action !== 'edit') return false
      if (!enabled) return false
      if (descriptor.editability === 'structure') {
        if (!html() || html().getAttribute('data-nn-structure') !== 'on') return false
        return openEdit(Object.assign({}, anchorData, { comment: true, structure: true }))
      }
      if (descriptor.editability === 'none') return false
      return openEdit(anchorData)
    }

    // On load, drop the drafts the console can already see were applied: a field
    // draft whose value now equals the element's current value, or an empty
    // proposed value on a field the element no longer has, and a run request the agent
    // already imported (the run, its request row or its handoff is in the payload).
    // Every other draft stays Unsent until the reviewer discards it.
    purgeSettledDrafts(store, elements, options.runs)

    /* no review-mode toggle: there is no mode */
    if (doc.addEventListener) doc.addEventListener('nn:rendered', onRendered)
    // One initial pass: covers the render that preceded the controller's creation.
    // With the model viewer retired (SCS) no second render follows boot, so the
    // initial paint must be decorated completely (badges, info actions, pips),
    // not just badges + counter.
    onRendered({ detail: { root: doc.getElementById('nn-content') || doc } })

    return {
      enable: enable,
      disable: disable,
      decorate: decorate,
      openEdit: openEdit,
      handleKuAction: handleKuAction,
      openNew: openNew,
      propose: saveDraft,
      // Re-renders the host's count surfaces and re-applies decorations after
      // the store changed outside saveDraft (e.g. a draft removed by a view).
      refresh: refreshCount,
      destroy: destroy,
      isEnabled: function () {
        return enabled
      },
    }
  }

  return {
    STORE_PREFIX: STORE_PREFIX,
    STORE_VERSION: STORE_VERSION,
    createDraftStore: createDraftStore,
    createReviewController: createReviewController,
    fieldDefOf: fieldDefOf,
    matrixCellDef: matrixCellDef,
    isTargetChanged: isTargetChanged,
    isAlreadyApplied: isAlreadyApplied,
    isAlreadyImported: isAlreadyImported,
    purgeSettledDrafts: purgeSettledDrafts,
    progressByConcept: progressByConcept,
    canReview: canReview,
    flattenCitations: flattenCitations,
  }
})
