/* global module: writable */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory()
  } else {
    root.nnProcedureCore = factory()
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict'

  /*
   * The procedure fold, in the browser.
   *
   * `foldRun` is the same pure function nn-core runs at export time: given a graph and a
   * run model it returns the run's state, deriving nothing else. The console needs it live
   * so a view can answer "what would this run look like if the drafts I am holding were
   * applied?", which is a projection over the state it already has, not new truth.
   *
   * Projections apply directly over the RunModel (Step Run rows, Run Artifact rows and Step Requests).
   *
   * The implementation is provided canonically by `nn-procedure-fold.generated.js` inside
   * `nn-console.bundle.js` (`globalThis.nnProcedureFold`).
   */

  var CORE_VERSION = '0.3.0'

  var fold = null
  var wired = false

  /** The console wiring hands the real nn-core fold in once, at boot. */
  function use(impl) {
    if (impl && typeof impl.foldRun === 'function') fold = impl.foldRun
    return typeof fold === 'function'
  }

  /**
   * Discovers the fold module either from canonical globals (nnProcedureFold / __nnFoldModule)
   * or, as a fallback, from any inline slot.
   */
  function useFromDocument(doc) {
    if (wired && available()) return true
    var mod =
      (typeof nnProcedureFold !== 'undefined' && nnProcedureFold) ||
      (typeof window !== 'undefined' && (window.nnProcedureFold || window.__nnFoldModule)) ||
      (typeof globalThis !== 'undefined' &&
        (globalThis.nnProcedureFold || globalThis.__nnFoldModule)) ||
      (doc &&
        doc.defaultView &&
        (doc.defaultView.nnProcedureFold || doc.defaultView.__nnFoldModule))
    if (mod && typeof mod.foldRun === 'function') {
      wired = true
      return use(mod)
    }
    if (!doc || typeof doc.getElementById !== 'function') return false
    var el = doc.getElementById('nn-procedure-core')
    var source = el && el.textContent ? el.textContent.trim() : ''
    if (!source) return false
    try {
      var code = source
      if (source.startsWith('"')) {
        try {
          var parsed = JSON.parse(source)
          if (typeof parsed === 'string') code = parsed
        } catch {
          code = source
        }
      }
      var factory = new Function(
        code +
          '\n; return (typeof nnProcedureFold !== "undefined" ? nnProcedureFold : typeof __nnFoldModule !== "undefined" ? __nnFoldModule : null)',
      )
      var res = use(factory())
      if (res) wired = true
      return res
    } catch {
      return false
    }
  }

  function available() {
    return typeof fold === 'function'
  }

  // Auto-wire on initialization if nnProcedureFold is in global scope
  var initialMod =
    (typeof nnProcedureFold !== 'undefined' && nnProcedureFold) ||
    (typeof window !== 'undefined' && (window.nnProcedureFold || window.__nnFoldModule)) ||
    (typeof globalThis !== 'undefined' && (globalThis.nnProcedureFold || globalThis.__nnFoldModule))
  if (initialMod && typeof initialMod.foldRun === 'function') {
    fold = initialMod.foldRun
    wired = true
  }

  function rowOf(row) {
    var out = {
      status: row.status || 'pending',
      attempt: row.attempt || 0,
      inputs: row.inputs || {},
    }
    if (row.outcome !== undefined) out.outcome = row.outcome
    if (row.next !== undefined) out.next = row.next
    if (row.waitingOn !== undefined) out.waitingOn = row.waitingOn
    if (row.failure !== undefined) out.failure = row.failure
    return out
  }

  function cloneRunModel(base) {
    var out = {
      state: (base && base.state) || 'open',
      seq: (base && base.seq) || 0,
      procedure: (base && base.procedure) || '',
      defRev: (base && base.defRev) || null,
      params: Object.assign({}, base && base.params),
      steps: {},
      artifacts: {},
      inputs: Object.assign({}, base && base.inputs),
      attempts: Object.assign({}, base && base.attempts),
    }
    if (base && base.steps) {
      Object.keys(base.steps).forEach(function (k) {
        out.steps[k] = rowOf(base.steps[k])
      })
    }
    if (base && base.artifacts) {
      Object.keys(base.artifacts).forEach(function (k) {
        out.artifacts[k] = Object.assign({}, base.artifacts[k])
      })
    }
    return out
  }

  function nextStepOf(graph, stepSlug, outcome) {
    if (!graph || !graph.steps || !graph.steps[stepSlug]) return undefined
    var def = graph.steps[stepSlug]
    var nextList = Array.isArray(def.next) ? def.next : []
    if (outcome && Array.isArray(def.edges)) {
      for (var i = 0; i < def.edges.length; i++) {
        var guard = def.edges[i].guard
        if (guard && guard.kind === 'outcome' && guard.token === outcome) return def.edges[i].to
      }
    }
    if (graph.edges && outcome) {
      for (var j = 0; j < graph.edges.length; j++) {
        var edge = graph.edges[j]
        if (
          edge &&
          edge.from === stepSlug &&
          edge.guard &&
          edge.guard.kind === 'outcome' &&
          edge.guard.token === outcome
        ) {
          return edge.to
        }
      }
    }
    if (nextList.length === 1) return nextList[0]
    return undefined
  }

  /**
   * Projects a RunModel directly by applying draft Step Requests or state updates onto it.
   */
  function projectModel(baseModel, requests, graph) {
    var model = cloneRunModel(baseModel)
    var reqs = Array.isArray(requests) ? requests : []
    reqs.forEach(function (r) {
      if (!r) return
      if (r.step) {
        var cur = model.steps[r.step] || { status: 'pending', attempt: 0, inputs: {} }
        if (r.action === 'complete') {
          var done = Object.assign({}, cur, { status: 'done' })
          if (r.outcome !== undefined) done.outcome = r.outcome
          var nxt = r.next || nextStepOf(graph, r.step, r.outcome)
          if (nxt) done.next = nxt
          model.steps[r.step] = done
        } else if (r.action === 'fail') {
          model.steps[r.step] = Object.assign({}, cur, {
            status: 'failed',
            failure: r.value || '',
          })
        } else if (r.action === 'wait') {
          model.steps[r.step] = Object.assign({}, cur, {
            status: 'waiting',
            waitingOn: r.value || '',
          })
        } else if (r.action === 'start') {
          model.steps[r.step] = Object.assign({}, cur, {
            status: 'active',
            attempt: (cur.attempt || 0) + 1,
          })
        }
      }
      if (r.artifact) {
        var prior = model.artifacts[r.artifact] || { kind: 'file' }
        var art = Object.assign({}, prior)
        if (r.action === 'produce' || r.status === 'produced') art.status = 'produced'
        else if (r.action === 'validate' || r.status === 'validated') art.status = 'validated'
        else if (r.action === 'reject' || r.status === 'rejected') art.status = 'rejected'
        if (r.value !== undefined) art.value = r.value
        model.artifacts[r.artifact] = art
      }
    })
    return model
  }

  /**
   * The state a run would have if its pending Step Requests were applied on top of what it
   * already recorded. `null` when no fold is wired, so a caller can tell "no projection" from
   * "projected the same state".
   */
  function project(run, pending, opts) {
    if (!run || !run.graph || !available()) return null
    return fold(run.graph, projectModel(run.model, pending, run.graph), opts || {})
  }

  if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
    useFromDocument(document)
  }

  return {
    version: CORE_VERSION,
    CORE_VERSION: CORE_VERSION,
    use: use,
    useFromDocument: useFromDocument,
    available: available,
    cloneRunModel: cloneRunModel,
    projectModel: projectModel,
    project: project,
  }
})
