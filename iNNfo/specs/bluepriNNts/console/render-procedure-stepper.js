/* global module: writable */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory()
  } else {
    root.nnProcedureStepper = factory()
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict'

  /*
   * Procedure runner view. It shows what nn-core derived at export time: `payload.model.
   * procedureGraphs` holds one entry per procedure document, with the graph from
   * `procedureGraph` and every run of the domaiNN (`runs/<run>/`) folded by `foldRun`.
   *
   * A person runs the HUMAN steps from here (decide, complete, fail, ask for a new run). Each
   * answer is a draft (a `Step Request`, or a `run_start`), never a write to the run: the
   * console travels as a standalone file, the person saves it with the drafts inside and sends
   * it back, and the domain owner's agent imports it (`import_console`). Until then the view
   * projects the run "as if my answers were applied" with the same `foldRun` (the
   * `nnProcedureCore` slot), so the run visibly advances and every answer can be undone.
   * Engine and agent steps never run in the browser: the view says so.
   */

  var GLOBAL =
    typeof self !== 'undefined'
      ? self
      : typeof window !== 'undefined'
        ? window
        : typeof globalThis !== 'undefined'
          ? globalThis
          : this

  var RENDERER_VERSION = '0.4.0'

  // The console draws icons from `nnIcons`, which renders each path once into a per-document
  // sprite and every instance as a `<use>`. `nnVisuals.iconSvg` was the older path and the
  // console no longer populates it, so a view that kept calling it drew nothing at all.
  // Looked up the same way nn-runtime does (`typeof nnIcons !== 'undefined'`), because the
  // sprite hangs off the document; a missing `document` falls back to inline paths.
  function vIcon(name, size) {
    var icons = typeof nnIcons !== 'undefined' ? nnIcons : GLOBAL.nnIcons
    if (icons && typeof icons.getSvg === 'function') return icons.getSvg(name, { size: size || 14 })
    return ''
  }

  var TERMINAL_RUN = { completed: true, failed: true, cancelled: true }

  /*
   * Definition vs run. The two scopes are told apart by shape, not by hue: a definition is a
   * solid border in the console's primary colour with a document icon, a run is a dotted
   * neutral border with a play icon and italic titles. Colour is left to the status, which only
   * a run has (`statusTone`): one icon and one semantic tone per status, drawn by `StatusMark`.
   */
  var SCOPE_ICON = { definition: 'file-text', run: 'circle-play' }

  var STATUS_TONES = {
    pending: { icon: 'circle-dashed', tone: 'pending' },
    draft: { icon: 'circle-dashed', tone: 'pending' },
    expected: { icon: 'circle-dashed', tone: 'pending' },
    // A run that is `open` is in progress: the run sheet's own words for `active`.
    open: { icon: 'loader', tone: 'active' },
    active: { icon: 'loader', tone: 'active' },
    current: { icon: 'loader', tone: 'active' },
    paused: { icon: 'triangle-alert', tone: 'attention' },
    drift: { icon: 'triangle-alert', tone: 'attention' },
    crashed: { icon: 'circle-x', tone: 'danger' },
    waiting: { icon: 'user-round', tone: 'waiting' },
    handoff: { icon: 'user-round', tone: 'waiting' },
    drifted: { icon: 'triangle-alert', tone: 'attention' },
    stale: { icon: 'triangle-alert', tone: 'attention' },
    blocked: { icon: 'circle-x', tone: 'danger' },
    failed: { icon: 'circle-x', tone: 'danger' },
    rejected: { icon: 'circle-x', tone: 'danger' },
    cancelled: { icon: 'circle-x', tone: 'muted' },
    validated: { icon: 'circle-check', tone: 'success' },
    produced: { icon: 'circle-check', tone: 'success' },
    done: { icon: 'circle-check', tone: 'success' },
    completed: { icon: 'circle-check', tone: 'success' },
    delivered: { icon: 'circle-check', tone: 'success' },
  }

  /** The icon and tone of a status, or null for one that says nothing (a definition's steps). */
  function statusTone(status) {
    var t = STATUS_TONES[status]
    return t ? { icon: t.icon, tone: t.tone } : null
  }

  /** The 13px icon that follows a status; the tone is a data attribute the stylesheet colours. */
  function buildStatusMark(doc, status, label) {
    var t = statusTone(status)
    if (!t) return null
    var mark = makeNode(doc, 'span', 'proc-status-mark')
    var words = label || String(status).replace(/_/g, ' ')
    mark.setAttribute('data-status-mark', String(status))
    mark.setAttribute('data-status-tone', t.tone)
    mark.setAttribute('data-status-icon', t.icon)
    mark.setAttribute('role', 'img')
    mark.setAttribute('title', words)
    mark.setAttribute('aria-label', words)
    mark.innerHTML = vIcon(t.icon, 13)
    return mark
  }

  function buildScopeIcon(doc, scope) {
    var ico = makeNode(doc, 'span', 'proc-scope-icon')
    ico.setAttribute('data-scope-icon', SCOPE_ICON[scope])
    ico.setAttribute('aria-hidden', 'true')
    ico.innerHTML = vIcon(SCOPE_ICON[scope], 13)
    return ico
  }

  /** The chip that says which scope is on screen: its icon, then the words. */
  function buildScopeChip(doc, scope, text, extraClass) {
    var chip = makeNode(doc, 'span', 'proc-scope-chip' + (extraClass ? ' ' + extraClass : ''))
    chip.setAttribute('data-proc-scope-chip', scope)
    chip.setAttribute('data-scope-icon', SCOPE_ICON[scope])
    chip.appendChild(buildScopeIcon(doc, scope))
    chip.appendChild(makeNode(doc, 'span', 'proc-scope-label', text))
    return chip
  }

  var MARK_SYMBOLS = {
    done: '✓',
    failed: '✕',
    waiting: '◍',
    pending: '○',
    active: '▶',
    definition: '·',
    off_path: '—',
  }

  /** The slot types a start form can draw: the editor's own field types. */
  var START_TYPES = [
    'string',
    'number',
    'boolean',
    'select',
    'multiselect',
    'reference',
    'markdown',
    'markdown_inline',
  ]

  /** The sentence an engine or agent step shows: the browser never runs it (S2). */
  var SYSTEM_STEP_NOTE =
    'Nothing to do here: your AI agent carries out this step.'

  /**
   * The summary of the instruction an agent step offers. The top bar's Copy is what sends a
   * person's requests (a run request included); this instruction only resumes an agent that
   * is already working on the step, so it is never what starts anything.
   */
  var AGENT_INSTRUCTION_SUMMARY = 'Agent instruction (only to resume this step)'

  /** Said under SYSTEM_STEP_NOTE when the console can send: which Copy does the sending. */
  var SYSTEM_STEP_SEND_NOTE =
    ' Press Copy in the top bar to send your requests to the agent; the instruction below is only for resuming it.'

  // ---- Pure helpers (exported for tests) ----

  /** A `{name}` placeholder in prose, a command or a path. */
  var SLOT_RE = /\{([A-Za-z_][\w-]*)\}/g

  /** The slot values of a run as strings; `{run}` is the built-in run id. */
  function slotValuesOf(run) {
    var out = {}
    var params = run && run.params && typeof run.params === 'object' ? run.params : {}
    Object.keys(params).forEach(function (k) {
      if (params[k] !== undefined && params[k] !== null) out[k] = String(params[k])
    })
    if (run && run.id) out.run = String(run.id)
    return out
  }

  /**
   * Replaces every `{name}` with the run's value. A placeholder with no value (the definition,
   * or a slot the run never set) is shown as `‹name›`, never as raw braces that read like a
   * broken template.
   */
  function fillSlots(text, values) {
    if (text === undefined || text === null) return ''
    var v = values || {}
    return String(text).replace(SLOT_RE, function (whole, name) {
      return Object.prototype.hasOwnProperty.call(v, name) ? v[name] : '‹' + name + '›'
    })
  }

  /** A hash shown short (8 characters); the full value stays in the title. */
  function shortHash(value) {
    var s = String(value == null ? '' : value)
    return /^[0-9a-f]{12,}$/i.test(s) ? s.slice(0, 8) : s
  }

  var MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

  /** An ISO time as "19 Dec 2026, 04:28 UTC" (always UTC, so it reads the same everywhere). */
  function plainTimestamp(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || ''))
    if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return String(iso || '')
    return Number(m[3]) + ' ' + MONTH_NAMES[Number(m[2]) - 1] + ' ' + m[1] + ', ' + m[4] + ':' + m[5] + ' UTC'
  }

  /** "approve" -> "Approve", "needs-change" -> "Needs change". */
  function labelOfToken(token) {
    var s = String(token || '').replace(/[-_]+/g, ' ')
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s
  }

  function isSystemStep(step) {
    return !!step && (step.executor === 'engine' || step.executor === 'agent')
  }

  function isHumanStep(step) {
    return !!step && step.executor === 'human'
  }

  /** The proposed fields of a draft, parsed. */
  function draftFields(d) {
    var fields = d && d.proposed
    if (typeof fields === 'string') {
      try {
        fields = JSON.parse(fields)
      } catch {
        return null
      }
    }
    return fields && typeof fields === 'object' ? fields : null
  }

  /** The unsent Step Requests a draft list holds for one run, oldest first. */
  function draftRequestsFor(drafts, runId) {
    var out = []
    ;(Array.isArray(drafts) ? drafts : []).forEach(function (d) {
      if (!d || d.concept !== 'Step Request') return
      if (String(d.knowledge_id) !== String(runId)) return
      var fields = draftFields(d)
      if (!fields) return
      out.push({
        id: d.element_slug || d.element || 'draft',
        draftId: d.id,
        action: fields.action,
        status: fields.status || 'pending',
        step: fields.step,
        baseSeq: fields.base_seq,
        outcome: fields.requested_outcome,
        value: fields.requested_value,
        isDraft: true,
      })
    })
    return out
  }

  /** The recorded requests of a run, in slug order. */
  function recordedRequestsOf(run) {
    if (!run || !run.requests || typeof run.requests !== 'object') return []
    return Object.keys(run.requests)
      .sort()
      .map(function (id) {
        var row = run.requests[id] || {}
        return {
          id: id,
          action: row.action,
          status: row.status,
          step: row.step,
          baseSeq: row.baseSeq,
          outcome: row.outcome,
          value: row.value,
          reason: row.reason,
          at: row.at,
        }
      })
      .filter(function (r) {
        return r && r.action && r.status
      })
  }

  /**
   * The run as it would be with these unsent requests applied: the same nn-core fold the
   * exporter ran, over the recorded rows plus the unsent requests. Null when no fold is wired
   * (a console exported without the slot), so a caller can tell "no projection" apart.
   */
  function projectRun(core, graph, run, requests) {
    if (!core || typeof core.project !== 'function' || !graph || !run) return null
    if (typeof core.available === 'function' && !core.available()) return null
    if (!Array.isArray(requests) || !requests.length) return null
    try {
      return core.project(
        { graph: graph, model: run.model },
        requests,
        run.defRev ? { defRev: run.defRev } : {},
      )
    } catch {
      return null
    }
  }

  var INBOX_RANK = { waiting: 0, active: 1, pending: 2, handoff: 3 }

  /**
   * A completed run a person took part in (a human step done on its path) whose final
   * handoff nobody chose yet, neither recorded by an import nor drafted here: its last turn is
   * theirs.
   */
  function awaitsHandoff(entry, run, drafts) {
    var state = run && run.state
    if (!state || state.status !== 'completed' || run.handoff) return false
    var human = (state.path || []).some(function (slug) {
      var row = state.steps && state.steps[slug]
      return isHumanStep(entry.graph.steps[slug]) && !!row && row.status === 'done'
    })
    if (!human) return false
    return !(Array.isArray(drafts) ? drafts : []).some(function (d) {
      return d && d.kind === 'run_handoff' && String(d.run) === String(run.id)
    })
  }

  /**
   * "Your turn": every open run whose current step is a human step nobody answered yet,
   * neither recorded nor drafted, then every completed run waiting on the person's handoff.
   * Waiting steps first, then active, then not started, then handoffs; ties by procedure
   * file, then run id.
   */
  function inboxOf(entries, drafts) {
    var items = []
    ;(Array.isArray(entries) ? entries : []).forEach(function (entry) {
      if (!entry || !entry.graph) return
      ;(Array.isArray(entry.runs) ? entry.runs : []).forEach(function (run) {
        var state = run && run.state
        if (awaitsHandoff(entry, run, drafts)) {
          items.push({
            entry: entry,
            run: run,
            step: '',
            stepName: 'Hand off this run',
            status: 'handoff',
            question: 'The run is complete. Choose what happens with its result.',
          })
          return
        }
        if (!state || run.closed || TERMINAL_RUN[state.status] || state.drift || state.paused)
          return
        var slug = state.currentStep
        var step = slug ? entry.graph.steps[slug] : null
        if (!isHumanStep(step)) return
        var answered = recordedRequestsOf(run)
          .concat(draftRequestsFor(drafts, run.id))
          .some(function (r) {
            return r.status === 'pending' && r.step === slug
          })
        if (answered) return
        var row = state.steps && state.steps[slug]
        var status = row ? row.status : 'pending'
        var values = slotValuesOf(run)
        items.push({
          entry: entry,
          run: run,
          step: slug,
          stepName: step.name || slug,
          status: status,
          question: step.decision ? fillSlots(step.decision, values) : '',
        })
      })
    })
    items.sort(function (a, b) {
      var ra = INBOX_RANK[a.status] !== undefined ? INBOX_RANK[a.status] : 3
      var rb = INBOX_RANK[b.status] !== undefined ? INBOX_RANK[b.status] : 3
      if (ra !== rb) return ra - rb
      if (a.entry.file !== b.entry.file) return a.entry.file < b.entry.file ? -1 : 1
      return String(a.run.id) < String(b.run.id) ? -1 : String(a.run.id) > String(b.run.id) ? 1 : 0
    })
    return items
  }

  // ---- The step definition: what a Work element says, drawn the same on every surface ----
  // The Step sheet (procedures/assets/console-sheet-step.js) and the plain card of a page
  // without that sheet both draw a step with `renderStepDefinition`. What a run adds (the
  // state, the answer, the request) is the view's, and never part of the definition.

  /** The id the bluepriNNt's step sheet registers under: its file is `console-sheet-step.js`. */
  var STEP_SHEET_ID = 'step'

  function makeNode(doc, tag, className, text) {
    var n = doc.createElement(tag)
    if (className) n.className = className
    if (text !== undefined && text !== null) n.textContent = String(text)
    return n
  }

  /**
   * The label of the edge `from -> to`, written on the step that branches (`next:: [bind → @x]`):
   * its outcome token, or '' when the edge carries no outcome label.
   */
  function outcomeTokenOn(steps, from, to) {
    var edges = (steps[from] && steps[from].edges) || []
    for (var i = 0; i < edges.length; i++)
      if (edges[i].to === to && edges[i].guard && edges[i].guard.kind === 'outcome')
        return edges[i].guard.token
    return ''
  }

  /** The text of an edge label that is not an outcome: the artifact it waits on, or ''. */
  function artifactLabelOn(steps, from, to) {
    var edges = (steps[from] && steps[from].edges) || []
    for (var i = 0; i < edges.length; i++)
      if (edges[i].to === to && edges[i].guard && edges[i].guard.kind === 'artifact')
        return edges[i].guard.artifact + ' validated'
    return ''
  }

  /**
   * The artifact a `[[artifact]] validated` guard waits on, by its readable name: the declared
   * name of the artifact (the guard names it by slug or by name), else its slug as words.
   * '' when the condition is not an artifact guard.
   */
  function artifactGuardName(condition, artifacts) {
    var m = /^(?:\[\[([^\]]+)\]\]|@([\w-]+))\s+validated$/.exec(String(condition || '').trim())
    if (!m) return ''
    var ref = (m[1] || m[2]).trim()
    var defs = artifacts || {}
    if (defs[ref] && defs[ref].name) return defs[ref].name
    var named = Object.keys(defs).filter(function (k) {
      return String(defs[k].name || '').toLowerCase() === ref.toLowerCase()
    })[0]
    if (named) return defs[named].name
    return ref
      .replace(/[-_]+/g, ' ')
      .replace(/(^|\s)\S/g, function (c) {
        return c.toUpperCase()
      })
  }

  /** A condition a person can read: an artifact guard as a sentence, anything else as written. */
  function guardSentence(condition, artifacts) {
    var name = artifactGuardName(condition, artifacts)
    return name ? 'when ' + name + ' is validated' : String(condition || '')
  }

  /** A step as a target a person can click to select it; plain text when nothing selects. */
  function stepTarget(doc, steps, slug, onSelectStep) {
    var label = (steps[slug] && steps[slug].name) || slug
    if (typeof onSelectStep !== 'function' || !steps[slug]) return doc.createTextNode(label)
    var b = makeNode(doc, 'button', 'ptv-step-target', label)
    b.setAttribute('type', 'button')
    b.setAttribute('data-step-target', slug)
    b.addEventListener('click', function () {
      onSelectStep(slug)
    })
    return b
  }

  // A `step-roles matrix` row names its step the way the procedure graph resolves a
  // reference: by slug first, then by element name (case-insensitive).
  function rolesIn(matrices, file, step) {
    var mx = null
    ;(matrices || []).forEach(function (m) {
      if (m && m.name === 'step-roles matrix' && (!m.modelFile || m.modelFile === file))
        mx = mx || m
    })
    if (!mx) return []
    var cells = mx.cells || {}
    var labels = Object.keys(cells)
    var key = labels.filter(function (l) {
      return l === step.slug
    })[0]
    if (key === undefined) {
      var name = String(step.name || '').toLowerCase()
      key = labels.filter(function (l) {
        return name && l.toLowerCase() === name
      })[0]
    }
    var row = key === undefined ? null : cells[key]
    if (!row) return []
    return (mx.cols || [])
      .filter(function (c) {
        return row[c]
      })
      .map(function (c) {
        return { label: c, value: row[c] }
      })
  }

  /**
   * Prose as Markdown, with every element name of the model it mentions as a reference pill
   * that opens that element. Without the UI kit the prose stays plain text, pills included.
   */
  function proseKit(doc, model, schema, openRef) {
    var byName = {}
    ;(model && Array.isArray(model.elements) ? model.elements : []).forEach(function (el) {
      if (el && el.name) byName[el.name] = el
    })
    var concepts = (schema && schema.concepts) || []
    var modelId = (model && model.meta && model.meta.modelId) || ''

    function refPill(target, label) {
      var UI = GLOBAL.nnUI
      if (UI && typeof UI.Ku === 'function' && target.id) {
        var cMeta = null
        concepts.forEach(function (x) {
          if (x && x.name === target.concept) cMeta = x
        })
        var pill = UI.Ku(
          'element',
          {
            model: modelId,
            id: target.id,
            label: target.name || label,
            concept: target.concept,
            color: cMeta && cMeta.color,
          },
          { doc: doc },
        )
        var badge = pill.querySelector('[data-nn-component="ku-unit"]')
        if (badge) {
          badge.setAttribute('role', 'button')
          badge.setAttribute('tabindex', '0')
          badge.addEventListener('click', function (ev) {
            if (ev && ev.preventDefault) ev.preventDefault()
            openRef(target)
          })
        }
        return pill
      }
      var b = makeNode(doc, 'button', 'chip-ref', label)
      b.setAttribute('type', 'button')
      b.addEventListener('click', function () {
        openRef(target)
      })
      return b
    }

    function appendWithKuPills(hostEl, rawText) {
      var text = String(rawText == null ? '' : rawText)
      var names = Object.keys(byName)
        .filter(function (n) {
          return n && n.length >= 3
        })
        .sort(function (a, b) {
          return b.length - a.length
        })
      if (!names.length) {
        hostEl.appendChild(doc.createTextNode(text))
        return
      }
      var re = new RegExp(
        '(' +
          names
            .map(function (n) {
              return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            })
            .join('|') +
          ')',
        'g',
      )
      var last = 0
      var match
      while ((match = re.exec(text)) !== null) {
        if (match.index > last)
          hostEl.appendChild(doc.createTextNode(text.slice(last, match.index)))
        hostEl.appendChild(refPill(byName[match[0]], match[0]))
        last = re.lastIndex
      }
      if (last < text.length) hostEl.appendChild(doc.createTextNode(text.slice(last)))
    }

    function appendMarkdown(hostEl, rawText, plainOnly) {
      var UI = GLOBAL.nnUI
      if (!UI || typeof UI.Markdown !== 'function') {
        appendWithKuPills(hostEl, rawText)
        return
      }
      var markdown = UI.Markdown(rawText, { doc: doc })
      function decorate(node) {
        if (node.nodeType === 3) {
          var fragment = doc.createDocumentFragment()
          appendWithKuPills(fragment, node.nodeValue)
          node.parentNode.replaceChild(fragment, node)
          return
        }
        if (/^(CODE|PRE|A|BUTTON)$/.test(node.tagName || '')) return
        Array.prototype.slice.call(node.childNodes || []).forEach(decorate)
      }
      if (!plainOnly) decorate(markdown)
      hostEl.appendChild(markdown)
    }

    return { appendMarkdown: appendMarkdown }
  }

  /** The step's instructions as Markdown, run parameters filled in. */
  function stepInstructions(doc, model, schema, step, values) {
    var box = makeNode(doc, 'div', 'proc-step-instructions')
    box.setAttribute('data-proc-instructions', '')
    proseKit(doc, model, schema, function (element) {
      var rt = doc.defaultView && doc.defaultView.nnConsole
      if (rt && typeof rt.renderRefDialog === 'function') rt.renderRefDialog(doc, element)
    }).appendMarkdown(box, fillSlots(step.instructions, values), true)
    return box
  }

  /**
   * The documents a person reads to answer a step: its declared inputs and every
   * `@artifact` its instructions name, in that order.
   */
  function reviewSlugsOf(step, artifacts) {
    var slugs = (Array.isArray(step.inputs) ? step.inputs : []).slice()
    String(step.instructions || '').replace(/@([A-Za-z0-9][\w-]*)/g, function (whole, slug) {
      if (slugs.indexOf(slug) === -1) slugs.push(slug)
      return whole
    })
    return slugs.filter(function (slug) {
      return !!(artifacts && artifacts[slug])
    })
  }

  /** The documents to read before answering, inline: the text the export carries, or why not. */
  function reviewDocuments(doc, model, schema, run, artifacts, slugs) {
    var box = makeNode(doc, 'div', 'proc-review-docs')
    box.setAttribute('data-proc-review-docs', '')
    box.appendChild(makeNode(doc, 'div', 'ptv-fact-k', 'Read before answering'))
    slugs.forEach(function (slug) {
      var def = artifacts[slug] || {}
      var embed = run.embeds && run.embeds[slug]
      var item = makeNode(doc, 'details', 'proc-embed')
      item.setAttribute('data-proc-embed', slug)
      if (slugs.length === 1) item.setAttribute('open', '')
      var path = (embed && embed.path) || ''
      item.appendChild(
        makeNode(doc, 'summary', 'proc-embed-title', (def.name || slug) + (path ? ' · ' + path : '')),
      )
      if (embed && embed.text !== undefined) {
        if (/\.md$/i.test(path)) {
          var md = makeNode(doc, 'div', 'proc-artifact-view-body proc-embed-markdown')
          proseKit(doc, model, schema, function () {}).appendMarkdown(md, embed.text, true)
          item.appendChild(md)
        } else {
          item.appendChild(
            makeNode(doc, 'pre', 'proc-artifact-view-body', embed.text || '(empty file)'),
          )
        }
      } else if (embed && embed.data !== undefined && embed.kind === 'image') {
        var img = makeNode(doc, 'img', 'proc-embed-image')
        img.setAttribute('alt', path)
        img.setAttribute('src', 'data:' + embed.mime + ';base64,' + embed.data)
        item.appendChild(img)
      } else {
        item.appendChild(
          makeNode(
            doc,
            'div',
            'proc-artifact-remote',
            embed
              ? 'This file is not carried inside the console: open ' + path + ' in the domain folder, or ask your agent to show it.'
              : 'Not produced yet, or not exported. Ask your agent to show it, then reload this console.',
          ),
        )
      }
      box.appendChild(item)
    })
    return box
  }

  /** Artifact names in a labeled row: what a step reads or writes, with no run to report on. */
  function artifactNamesRow(doc, artifacts, openArtifact, values, runState) {
    return function (hostEl, label, slugs) {
      if (!Array.isArray(slugs) || !slugs.length) return
      var row = makeNode(doc, 'div', 'proc-artifact-row')
      row.setAttribute('data-proc-artifact-row', label.toLowerCase())
      row.appendChild(makeNode(doc, 'div', 'proc-artifact-row-label', label))
      var list = makeNode(doc, 'div', 'proc-artifact-list')
      slugs.forEach(function (slug) {
        var slot = /^\{([^{}]+)\}$/.exec(slug)
        if (slot) {
          var value = values && values[slot[1]]
          var parameter = makeNode(doc, 'span', 'proc-artifact')
          parameter.setAttribute('data-proc-parameter', slot[1])
          parameter.textContent = slot[1] + ': ' + (value || 'Not provided')
          list.appendChild(parameter)
          return
        }
        var open = typeof openArtifact === 'function' ? openArtifact(slug) : null
        var chip = makeNode(doc, open ? 'button' : 'div', 'proc-artifact')
        chip.setAttribute('data-proc-artifact', slug)
        if (open) {
          chip.setAttribute('type', 'button')
          chip.classList.add('proc-artifact-link')
          chip.setAttribute('title', 'Open this artifact in the Navigator')
          chip.addEventListener('click', open)
        }
        var ui = GLOBAL.nnUI
        if (ui && typeof ui.Ku === 'function') {
          var ku = ui.Ku('element', { id: slug, label: (artifacts[slug] || {}).name || slug, concept: 'Artifact' }, { doc: doc })
          var more = ku.querySelector('[data-ku-more]')
          var actions = ku.querySelector('.nn-ku-actions')
          if (more) more.remove()
          if (actions) actions.remove()
          chip.appendChild(ku)
        } else {
          chip.appendChild(makeNode(doc, 'span', 'proc-artifact-name', (artifacts[slug] || {}).name || slug))
        }
        var recorded = runState && runState.artifacts && runState.artifacts[slug]
        if (recorded) {
          chip.appendChild(makeNode(doc, 'span', 'proc-artifact-state', [recorded.status || 'recorded', recorded.value].filter(Boolean).join(' · ')))
        } else if (runState) {
          chip.appendChild(makeNode(doc, 'span', 'proc-artifact-state', 'Not recorded'))
        }
        list.appendChild(chip)
      })
      row.appendChild(list)
      hostEl.appendChild(row)
    }
  }

  /**
   * What a step defines, in reading order: its kind, its question, its description, what it
   * produces and reads, where it branches, who holds it, and its command. `o.artifactRow`
   * draws the inputs and outputs (the view passes its live chips; the default is names).
   */
  /**
   * The procedure entry a `call` names: the entry of the caller's folder whose Procedure
   * element has that slug (issue #1502). A slot, an unknown slug, or a slug two entries of
   * the folder share resolves to nothing: an ambiguous call names no procedure.
   */
  function procedureEntryForCall(entries, call, callerFile) {
    var wanted = String(call || '')
    if (!wanted || /^\{[^{}]+\}$/.test(wanted)) return null
    var dir = String(callerFile || '').replace(/[^/]*$/, '')
    var list = Array.isArray(entries) ? entries : []
    // `<package>/<slug>` names a procedure another bluepriNNt package ships, whatever the
    // caller's folder; a bare slug names a document of the caller's own folder.
    var qualified = /\.md$/i.test(wanted) ? null : /^([^/{}\s]+)\/([^/{}\s]+)$/.exec(wanted)
    var found = null
    for (var i = 0; i < list.length; i++) {
      var entry = list[i]
      var proc = entry && entry.graph && entry.graph.procedure
      if (!proc) continue
      if (qualified) {
        var origin = entry.origin || {}
        if (proc.slug !== qualified[2] || origin.kind !== 'blueprint' || origin.blueprint !== qualified[1]) continue
      } else {
        if (proc.slug !== wanted) continue
        if (String(entry.file || '').replace(/[^/]*$/, '') !== dir) continue
      }
      if (found) return null
      found = entry
    }
    return found
  }

  /**
   * The procedure's own inputs, derived from its step graph (issue #1532): the artifacts its
   * steps read and no step of the procedure produces, then the parameter slots a run supplies.
   * The header declares neither, so the sweep keeps the two sides one derivation.
   */
  function derivedInputsOf(entry) {
    var graph = (entry && entry.graph) || {}
    var steps = graph.steps || {}
    var artifacts = graph.artifacts || {}
    var produced = {}
    var consumed = {}
    Object.keys(steps).forEach(function (slug) {
      var step = steps[slug] || {}
      ;(step.outputs || []).forEach(function (a) {
        produced[a] = true
      })
      ;(step.inputs || []).forEach(function (a) {
        consumed[a] = true
      })
    })
    var slugs = []
    Object.keys(consumed).forEach(function (slug) {
      if (!produced[slug] && slugs.indexOf(slug) === -1) slugs.push(slug)
    })
    var items = slugs.map(function (slug) {
      return { slug: slug, name: (artifacts[slug] || {}).name || slug }
    })
    ;(graph.slots || []).forEach(function (slot) {
      items.push({ slug: slot, name: slot, slot: true })
    })
    return { artifacts: slugs, slots: (graph.slots || []).slice(), items: items }
  }

  /**
   * The artifacts the procedure outputs, derived from its step graph (issue #1532), in the
   * order its steps declare them: a final output no step of the procedure consumes, and an
   * intermediate handoff one step produces and another reads.
   */
  function derivedOutputsOf(entry) {
    var graph = (entry && entry.graph) || {}
    var steps = graph.steps || {}
    var artifacts = graph.artifacts || {}
    var consumed = {}
    Object.keys(steps).forEach(function (slug) {
      ;((steps[slug] || {}).inputs || []).forEach(function (a) {
        consumed[a] = true
      })
    })
    var items = []
    var final = []
    var handoffs = []
    Object.keys(steps).forEach(function (slug) {
      ;((steps[slug] || {}).outputs || []).forEach(function (a) {
        if (
          items.some(function (i) {
            return i.slug === a
          })
        )
          return
        var isHandoff = !!consumed[a]
        ;(isHandoff ? handoffs : final).push(a)
        items.push({ slug: a, name: (artifacts[a] || {}).name || a, final: !isHandoff })
      })
    })
    return { final: final, handoffs: handoffs, items: items }
  }

  /**
   * The step a person followed a "Calls:" chip from, until they ask for a run of the procedure
   * it opened: `{ file, caller }`, `caller` being `<run-id>@<step-slug>`. The sheet that opens
   * is a different mount, so the hand-over lives here, in the page. A run asked for anywhere
   * else carries no caller.
   */
  var followedCall = null

  function rememberFollowedCall(file, runId, stepSlug) {
    followedCall = file && runId && stepSlug ? { file: file, caller: runId + '@' + stepSlug } : null
  }

  /** The caller held in page memory for a run requested for `file`, or undefined; used once. */
  function takeFollowedCall(file) {
    var held = followedCall
    followedCall = null
    return held && held.file === file ? held.caller : undefined
  }

  /** `#<address>?k=v&…` as `{ address, params }`; the legacy `#navigator&k=v` form too. */
  function splitNavigatorHash(hash, doc) {
    var raw = String(hash || '').replace(/^#/, '')
    var q = raw.indexOf('?')
    var amp = raw.indexOf('&')
    var split = q !== -1 ? q : amp
    var host = (doc && doc.defaultView) || GLOBAL
    var Params = host.URLSearchParams || GLOBAL.URLSearchParams
    return {
      address: split === -1 ? raw : raw.slice(0, split),
      params: new Params(split === -1 ? '' : raw.slice(split + 1)),
    }
  }

  /** The slug of the Procedure Run `token` names (its id, `<model>@<id>` or slug), or ''. */
  function runSlugNamedBy(model, token) {
    token = String(token || '')
    if (!token) return ''
    var elements = (model && Array.isArray(model.elements) && model.elements) || []
    for (var i = 0; i < elements.length; i++) {
      var el = elements[i]
      if (!el || el.concept !== 'Procedure Run') continue
      if (
        String(el.id) === token ||
        String(el.modelId || '') + '@' + String(el.id) === token ||
        (el.slug && String(el.slug) === token)
      )
        return String(el.slug || '')
    }
    return ''
  }

  /**
   * The `<run-id>@<step-slug>` a page address names when that step of that run, in this
   * payload, calls the procedure of `file`; otherwise undefined. A guess is never returned:
   * the run, the step and the call must all be there. The run is named by `run=`, by the
   * address (`#<run>@<run>?step=`), or by the legacy runner link
   * `#navigator&focus=<run>&element=<run>@<run>&step=` through `element=` or `focus=`.
   */
  function callerNamedByHash(doc, model, hash, file) {
    var at = splitNavigatorHash(hash, doc)
    var stepSlug = at.params.get('step')
    if (!stepSlug) return undefined
    var runId = ''
    var named = [at.params.get('run'), at.address, at.params.get('element'), at.params.get('focus')]
    for (var i = 0; i < named.length && !runId; i++) {
      var token = named[i]
      runId = runSlugNamedBy(model, token) || (token && runInPayload(model, token) ? String(token) : '')
    }
    var found = runId ? runInPayload(model, runId) : null
    var step = found && found.entry.graph && found.entry.graph.steps && found.entry.graph.steps[stepSlug]
    if (!step || !step.call) return undefined
    var called = procedureEntryForCall(model.procedureGraphs, step.call, found.entry.file)
    return called && called.file === file ? runId + '@' + stepSlug : undefined
  }

  /**
   * The caller to put on a run requested for `file`: the Calls chip followed in this page
   * lifetime, or else the calling step the page address still names. The address survives a
   * reload and the procedure modal, which the chip click held in memory does not: it is either
   * the `from=` of the called procedure's address, or the address of the calling step itself
   * when the called procedure opens over it.
   */
  function callerForRun(doc, model, file) {
    var held = takeFollowedCall(file)
    if (held) return held
    var hash = doc && doc.location ? doc.location.hash : ''
    if (!hash) return undefined
    var from = splitNavigatorHash(hash, doc).params.get('from')
    return (from && callerNamedByHash(doc, model, from, file)) || callerNamedByHash(doc, model, hash, file)
  }

  /**
   * The step's call as the called Procedure's Knowledge Unit badge: a click opens that
   * Procedure's sheet in the Navigator. A slot call names the slot; an unresolved slug
   * stays plain text.
   */
  function callFact(doc, o) {
    var call = o.step && o.step.call
    if (!call) return null
    var fact = makeNode(doc, 'div', 'exec-step-fact exec-step-call-fact')
    fact.setAttribute('data-proc-call', call)
    fact.appendChild(doc.createTextNode('Calls: '))
    var slot = /^\{([^{}]+)\}$/.exec(call)
    var model = o.model || {}
    var entry = slot ? null : procedureEntryForCall(model.procedureGraphs, call, o.file)
    var procEl = entry ? findElementForProcedure(model, entry) : null
    var UI = GLOBAL.nnUI
    if (procEl && UI && typeof UI.Ku === 'function') {
      var unit = UI.Ku(
        'element',
        {
          model: procEl.modelId || '',
          id: procEl.id,
          label: procEl.name || entry.title || call,
          concept: 'Procedure',
        },
        { doc: doc },
      )
      var badge = unit.querySelector('[data-nn-component="ku-unit"]')
      if (badge) {
        badge.setAttribute('role', 'button')
        badge.setAttribute('tabindex', '0')
        badge.setAttribute('data-proc-call-target', entry.file)
        badge.addEventListener('click', function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault()
          rememberFollowedCall(entry.file, o.runId, o.step && o.step.slug)
          navigateToElementInConsole(doc, model, procEl)
        })
      }
      fact.appendChild(unit)
    } else {
      fact.appendChild(doc.createTextNode(slot ? slot[1] : call))
    }
    return fact
  }

  function renderStepDefinition(o) {
    var doc = o.doc
    var step = o.step
    var steps = o.steps || {}
    var vals = o.values || {}
    var node = makeNode(doc, 'div', 'proc-step-definition')
    node.setAttribute('data-proc-step-definition', step.slug || '')

    var head = makeNode(doc, 'div', 'exec-step-head')
    var type = makeNode(doc, 'span', 'step-type-pill pill-' + (step.stepType || 'task'))
    type.innerHTML = vIcon(step.stepType || 'task', 14) + ' '
    type.appendChild(doc.createTextNode((step.stepType || 'task').toUpperCase()))
    head.appendChild(type)
    if (isSystemStep(step)) {
      var sys = makeNode(doc, 'span', 'step-system-pill', 'Runs on the system')
      sys.setAttribute('data-proc-system', step.executor)
      head.appendChild(sys)
    } else if (step.executor) {
      head.appendChild(
        makeNode(
          doc,
          'span',
          'step-executor-pill',
          step.executor === 'human' ? 'Your step' : 'Executor: ' + step.executor,
        ),
      )
    }
    node.appendChild(head)

    // The step's name is already on screen (the step toggle, the card head), so the
    // definition opens with its question, description or body instead of repeating it.
    if (step.decision) {
      node.appendChild(makeNode(doc, 'p', 'exec-step-question', fillSlots(step.decision, vals)))
    }
    if (o.description) {
      var desc = makeNode(doc, 'div', 'exec-step-desc')
      o.prose.appendMarkdown(desc, fillSlots(o.description, vals))
      node.appendChild(desc)
    }

    var facts = makeNode(doc, 'div', 'exec-step-facts')
    var calls = callFact(doc, o)
    if (calls) facts.appendChild(calls)
    var artifactRow =
      o.artifactRow || artifactNamesRow(doc, o.artifacts || {}, o.openArtifact, vals, o.runState)
    artifactRow(facts, 'Inputs', step.inputs)
    artifactRow(facts, 'Outputs', step.outputs)
    if (facts.children.length) node.appendChild(facts)

    var next = Array.isArray(step.next) ? step.next : []
    // One line per declared edge: two labels may lead to the same step, so a line is an edge,
    // never a target. A graph without edges (an older payload) falls back to its targets.
    var declared = Array.isArray(step.edges) && step.edges.length ? step.edges : null
    if (declared ? declared.length === 1 : next.length === 1) {
      var nextFact = makeNode(doc, 'div', 'exec-step-fact exec-step-next', 'Next: ')
      nextFact.appendChild(stepTarget(doc, steps, declared ? declared[0].to : next[0], o.onSelectStep))
      node.appendChild(nextFact)
    }
    if (declared ? declared.length > 1 : next.length > 1) {
      var branches = makeNode(doc, 'div', 'branch-outcomes')
      ;(declared || next.map(function (t) { return { to: t, guard: null } })).forEach(function (edge) {
        var guard = edge.guard || {}
        var tok = guard.kind === 'outcome' ? guard.token : declared ? '' : outcomeTokenOn(steps, step.slug, edge.to)
        var art =
          guard.kind === 'artifact'
            ? guard.artifact + ' validated'
            : declared
              ? ''
              : artifactLabelOn(steps, step.slug, edge.to)
        var outcome = makeNode(
          doc,
          'div',
          'branch-outcome',
          (tok ? labelOfToken(tok) : (art && guardSentence('@' + art, o.artifacts)) || 'Otherwise') +
            ' → ',
        )
        outcome.appendChild(stepTarget(doc, steps, edge.to, o.onSelectStep))
        branches.appendChild(outcome)
      })
      node.appendChild(branches)
    }

    var raci = rolesIn(o.matrices, o.file, step)
    if (raci.length) {
      var raciBox = makeNode(doc, 'div', 'exec-raci-box')
      raciBox.appendChild(makeNode(doc, 'div', 'exec-box-title', 'Governance & Roles (RACI)'))
      raci.forEach(function (r) {
        raciBox.appendChild(makeNode(doc, 'span', 'raci-item', r.value + ' ' + r.label))
      })
      node.appendChild(raciBox)
    }

    if (step.command) {
      var details = makeNode(doc, 'details', 'proc-details proc-step-command')
      details.appendChild(makeNode(doc, 'summary', 'proc-details-summary', 'Details'))
      details.appendChild(
        makeNode(doc, 'div', 'exec-step-fact', 'Command: ' + fillSlots(step.command, vals)),
      )
      node.appendChild(details)
    }
    return { node: node, head: head }
  }

  /** The Artifact element a step names by slug, preferring the one in the procedure's own file. */
  function artifactElementOf(model, file, slug) {
    var found = null
    ;((model && model.elements) || []).forEach(function (el) {
      if (!el || el.concept !== 'Artifact' || el.slug !== slug) return
      if (!found || el.modelFile === file) found = el
    })
    return found
  }

  /**
   * The graph step a Work element stands for, found in the procedure graph of its own
   * document. An export without that graph (or a Work element outside a procedure) still has
   * the element's fields, which name the same kind, executor, condition, question and command.
   */
  function stepOfElement(model, element) {
    var entries = model && Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []
    for (var i = 0; i < entries.length; i++) {
      var graph = entries[i] && entries[i].graph
      if (entries[i].file === element.modelFile && graph && graph.steps && graph.steps[element.slug])
        return {
          step: graph.steps[element.slug],
          steps: graph.steps,
          artifacts: graph.artifacts || {},
          file: entries[i].file,
        }
    }
    var f = element.fields && typeof element.fields === 'object' ? element.fields : {}
    return {
      step: {
        slug: element.slug,
        name: element.name,
        stepType: f.step_type,
        executor: f.executor,
        decision: f.decision,
        command: f.command,
        next: [],
        inputs: [],
        outputs: [],
      },
      steps: {},
      artifacts: {},
      file: element.modelFile,
    }
  }

  /**
   * The Step sheet: mounted by the console for any Work element card, through the
   * bluepriNNt's `console-sheet-step.js`. The Procedure view hands it the run's slot values
   * in `viewData`, so a description reads the run's own words.
   */
  function mountStepSheet(ctx) {
    var doc = ctx.doc || ctx.container.ownerDocument
    var element = ctx.unitData || {}
    var page = ctx.payload || {}
    var model = page.model || {}
    var found = stepOfElement(model, element)
    var rt = GLOBAL.nnConsole
    var openRef = function (target) {
      if (rt && typeof rt.renderRefDialog === 'function') rt.renderRefDialog(doc, target)
    }
    // Inside a procedure view the step is selected in place; on the step's own page its
    // transitions open the target step element instead of staying plain text.
    var inProcedureView = !!(ctx.viewData && typeof ctx.viewData.onSelectStep === 'function')
    var openStepElement = function (slug) {
      var target = null
      ;((model && model.elements) || []).forEach(function (cand) {
        if (cand && cand.slug === slug && cand.modelFile === found.file && !target) target = cand
      })
      if (target) navigateToElementInConsole(doc, model, target)
    }
    var drawn = renderStepDefinition({
      doc: doc,
      step: found.step,
      steps: found.steps,
      artifacts: found.artifacts,
      file: found.file,
      matrices: Array.isArray(model.matrices) ? model.matrices : [],
      model: model,
      description: element.description,
      values: (ctx.viewData && ctx.viewData.values) || {},
      runState: ctx.viewData && ctx.viewData.runState,
      runId: ctx.viewData && ctx.viewData.runId,
      onSelectStep: inProcedureView ? ctx.viewData.onSelectStep : openStepElement,
      openArtifact: function (slug) {
        var artifact = artifactElementOf(model, found.file, slug)
        return artifact
          ? function () {
              navigateToElementInConsole(doc, model, artifact, ctx.viewData && ctx.viewData.runId ? { run: ctx.viewData.runId } : null)
            }
          : null
      },
      prose: proseKit(doc, model, page.schema, openRef),
    })
    if (!inProcedureView) {
      var where = buildStepContext(doc, model, found, element)
      if (where) ctx.container.appendChild(where)
    }
    ctx.container.appendChild(drawn.node)
    return {}
  }

  /**
   * "Step 2 of 14 in <Procedure>": where a step element sits in its procedure, with a link to
   * the procedure. Null when the export holds no graph for the step's document.
   */
  function buildStepContext(doc, model, found, element) {
    var entries = model && Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []
    var entry = null
    entries.forEach(function (cand) {
      if (cand && cand.file === found.file && cand.graph && !entry) entry = cand
    })
    if (!entry) return null
    var order = spineOrderOf(entry.graph)
    var index = order.indexOf(element.slug)
    if (index < 0) return null
    var node = makeNode(doc, 'div', 'ptv-step-context')
    node.appendChild(
      makeNode(doc, 'span', 'ptv-step-context-pos', 'Step ' + (index + 1) + ' of ' + order.length + ' in '),
    )
    var procEl = findElementForProcedure(model, entry)
    var label = procedureNameOf(model, entry)
    if (procEl) {
      var link = makeNode(doc, 'button', 'ptv-link-btn', label)
      link.type = 'button'
      link.setAttribute('data-step-context-procedure', '')
      link.addEventListener('click', function () {
        navigateToElementInConsole(doc, model, procEl)
      })
      node.appendChild(link)
    } else {
      node.appendChild(makeNode(doc, 'span', 'ptv-step-context-name', label))
    }
    return node
  }

  /**
   * The ONE Send dialog. It opens whenever the person's turn ends and the next step belongs
   * to the agent (after a human answer leads to a system step, or when the run is complete
   * and waits on a handoff choice), and from a run sheet, so the person sees, before they
   * leave the console, what to hand over. Two actions, no menu:
   *   - Copy: puts the pending changeset .md (changes + run requests) on the clipboard;
   *   - Download: writes the same .md as a file for an e-mail attachment.
   * It writes nothing to the domaiNN: the agent imports what the person pastes or attaches.
   * Returns the dialog element so callers (and tests) can inspect it.
   */
  function openSendHandoff(doc, host, options) {
    var opts = options || {}
    var rt = (host && host.nnConsole) || GLOBAL.nnConsole
    // In the full console, procedure handoff is a contextual entry point into the
    // same review-and-send dialog used by the header. Keep the standalone fallback
    // below for an isolated runner that has no export-review controller.
    if (
      rt &&
      typeof rt.openExportReview === 'function' &&
      doc.getElementById('nn-feedback-modal')
    ) {
      if (Array.isArray(opts.drafts)) doc.__nnSheetDrafts = opts.drafts.slice()
      rt.openExportReview(doc, undefined, { handoffLead: opts.lead || '' })
      return doc.getElementById('nn-feedback-modal') || doc.getElementById('nn-export-modal')
    }
    var existing = doc.querySelector && doc.querySelector('dialog[data-proc-send-handoff]')
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing)
    // In a booted console the dialog reads the live console state; in a standalone run sheet
    // (not inside the console chrome) the drafts come from the sheet's own store, passed in.
    if (Array.isArray(opts.drafts) && doc) doc.__nnSheetDrafts = opts.drafts.slice()
    var composedState = doc
    var dialog = makeNode(doc, 'dialog', 'nn-edit-modal proc-send-handoff')
    dialog.setAttribute('data-proc-send-handoff', '')
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    dialog.setAttribute('aria-label', 'Copy your changes to continue')
    var titleId = 'proc-send-dialog-title'
    var head = makeNode(doc, 'div', 'nn-edit-modal-head')
    var title = makeNode(doc, 'h2', null, 'Copy your changes to continue')
    title.id = titleId
    dialog.setAttribute('aria-labelledby', titleId)
    head.appendChild(title)
    var x = makeNode(doc, 'button', 'nn-edit-modal-close', '\u00d7')
    x.type = 'button'
    x.setAttribute('aria-label', 'Close dialog')
    x.addEventListener('click', function () { dismiss() })
    head.appendChild(x)
    dialog.appendChild(head)

    var body = makeNode(doc, 'div', 'nn-edit-modal-body proc-send-handoff-body')
    var lead =
      opts.lead ||
      'Your human task is complete. Copy your changes and paste them into your AI agent, or give the saved console file to someone with access to this domain.'
    body.appendChild(makeNode(doc, 'p', null, lead))
    if (opts.prompt) {
      var promptLabel = makeNode(doc, 'label', 'proc-send-prompt-label', 'Prompt for the agent')
      var prompt = makeNode(doc, 'textarea', 'proc-send-prompt', String(opts.prompt))
      prompt.setAttribute('readonly', '')
      prompt.setAttribute('data-proc-agent-prompt', '')
      promptLabel.appendChild(prompt)
      body.appendChild(promptLabel)
      var copyPrompt = makeNode(doc, 'button', 'nn-edit-btn nn-edit-btn-secondary', 'Copy agent prompt')
      copyPrompt.type = 'button'
      copyPrompt.setAttribute('data-proc-agent-prompt-copy', '')
      copyPrompt.addEventListener('click', function () {
        var clipboard = host && host.navigator && host.navigator.clipboard
        if (clipboard && typeof clipboard.writeText === 'function') {
          clipboard.writeText(prompt.value).then(
            function () { status.textContent = 'Copied the agent prompt.' },
            function () { prompt.focus(); prompt.select(); status.textContent = 'Select the prompt and press Ctrl+C.' },
          )
        } else {
          prompt.focus()
          prompt.select()
          status.textContent = 'Select the prompt and press Ctrl+C.'
        }
      })
      body.appendChild(copyPrompt)
    }
    var summary = null
    if (rt && typeof rt.pendingSummary === 'function') {
      try {
        summary = Array.isArray(opts.drafts)
          ? rt.summarizePending(opts.drafts)
          : rt.pendingSummary()
      } catch (e) {
        summary = null
      }
    }
    if (summary && summary.items && summary.items.length) {
      var list = makeNode(doc, 'ul', 'proc-send-list')
      summary.items.forEach(function (item) {
        var li = makeNode(doc, 'li', null, item.label)
        li.setAttribute('data-nn-pending-kind', item.kind)
        list.appendChild(li)
      })
      body.appendChild(list)
    } else if (summary && summary.total === 0 && opts.empty) {
      body.appendChild(makeNode(doc, 'p', 'proc-hint', 'Nothing is pending to send.'))
    }
    var status = makeNode(doc, 'div', 'proc-hint proc-send-status', '')
    status.setAttribute('role', 'status')
    status.setAttribute('aria-live', 'polite')
    status.setAttribute('data-proc-send-status', '')
    body.appendChild(status)
    dialog.appendChild(body)

    var actions = makeNode(doc, 'div', 'nn-edit-modal-actions proc-send-actions')
    var copy = makeNode(doc, 'button', 'nn-edit-btn nn-edit-btn-save', 'Copy changeset')
    copy.type = 'button'
    copy.setAttribute('data-proc-send-copy', '')
    copy.title = 'Put the pending changeset .md on the clipboard to paste to your AI assistant'
    copy.addEventListener('click', function () {
      if (!rt || typeof rt.copyPendingChangeset !== 'function') {
        status.textContent = 'Copy is not available in this console.'
        return
      }
      var res = rt.copyPendingChangeset(doc, composedState, {
        identifier:
          typeof rt.getReviewerName === 'function' ? rt.getReviewerName() : undefined,
      })
      if (res && typeof res.then === 'function') {
        res.then(
          function (out) {
            status.textContent =
              (out && out.ok === false && out.errors && out.errors.join(' ')) ||
              'Copied the changeset to the clipboard.'
          },
          function () {
            status.textContent = 'Copy failed. Select the text and press Ctrl+C.'
          },
        )
      } else if (res && res.ok === false) {
        status.textContent = (res.errors || []).join(' ') || 'Nothing to copy.'
      } else {
        status.textContent = 'Copied the changeset to the clipboard.'
      }
    })
    actions.appendChild(copy)

    var download = makeNode(doc, 'button', 'nn-edit-btn nn-edit-btn-secondary', 'Download .md')
    download.type = 'button'
    download.setAttribute('data-proc-send-download', '')
    download.title = 'Save the pending changeset .md as a file to attach or keep'
    download.addEventListener('click', function () {
      if (!rt || typeof rt.downloadPendingChangeset !== 'function') {
        status.textContent = 'Download is not available in this console.'
        return
      }
      var res = rt.downloadPendingChangeset(doc, composedState, {
        identifier:
          typeof rt.getReviewerName === 'function' ? rt.getReviewerName() : undefined,
      })
      if (res && typeof res.then === 'function') {
        res.then(
          function (out) {
            status.textContent =
              (out && out.ok === false && out.errors && out.errors.join(' ')) ||
              'Downloaded ' + ((out && out.filename) || 'the changeset') + '.'
          },
          function () {
            status.textContent = 'Download failed.'
          },
        )
      } else if (res && res.ok === false) {
        status.textContent = (res.errors || []).join(' ') || 'Nothing to download.'
      } else {
        status.textContent = 'Downloaded ' + ((res && res.filename) || 'the changeset') + '.'
      }
    })
    actions.appendChild(download)

    var discard = makeNode(doc, 'button', 'nn-edit-btn nn-edit-btn-secondary', 'Discard changes')
    discard.type = 'button'
    discard.setAttribute('data-proc-send-discard', '')
    discard.addEventListener('click', function () {
      var state = doc.__nnConsoleState
      var store = state && state.store
      if (!store || typeof store.drafts !== 'function' || typeof store.clearDrafts !== 'function') {
        status.textContent = 'Discard is not available in this console.'
        return
      }
      var drafts = store.drafts()
      if (!drafts.length) { status.textContent = 'Nothing is pending to discard.'; return }
      if (host && typeof host.confirm === 'function' && !host.confirm('Discard all ' + drafts.length + ' unsent changes and actions? This cannot be undone.')) return
      store.clearDrafts(drafts.map(function (d) { return d.id }).filter(Boolean))
      delete doc.__nnSheetDrafts
      dismiss()
      if (typeof state.refreshUi === 'function') state.refreshUi()
    })
    actions.appendChild(discard)

    if (rt && typeof rt.sendPending === 'function') {
      var sendFile = makeNode(doc, 'button', 'nn-edit-btn nn-edit-btn-secondary', 'Send console file')
      sendFile.type = 'button'
      sendFile.setAttribute('data-proc-send-file', '')
      sendFile.title = 'Save this console, with every pending answer inside, as the one file the agent imports (import_console)'
      sendFile.addEventListener('click', function () {
        dismiss()
        try {
          Promise.resolve(rt.sendPending(doc, undefined)).then(function () {}, function () {})
        } catch (e) {
          /* ignore */
        }
      })
      actions.appendChild(sendFile)
    }
    if (rt && typeof rt.openExportReview === 'function') {
      var review = makeNode(doc, 'button', 'nn-edit-btn nn-edit-btn-secondary', 'Review changes')
      review.type = 'button'
      review.setAttribute('data-proc-send-review', '')
      review.title = 'Read-only list of what will be sent, with per-item discard'
      review.addEventListener('click', function () {
        dismiss()
        try {
          rt.openExportReview(doc, undefined)
        } catch (e) {
          /* ignore */
        }
      })
      actions.appendChild(review)
    }
    var close = makeNode(doc, 'button', 'nn-edit-btn nn-edit-btn-cancel', 'Close')
    close.type = 'button'
    close.setAttribute('data-proc-send-close', '')
    close.addEventListener('click', function () { dismiss() })
    actions.appendChild(close)
    dialog.appendChild(actions)

    function dismiss() {
      if (typeof dialog.close === 'function') {
        try {
          if (dialog.open) dialog.close()
          else dialog.removeAttribute('open')
        } catch (e) {
          dialog.removeAttribute('open')
        }
      } else dialog.removeAttribute('open')
      if (dialog.parentNode) dialog.parentNode.removeChild(dialog)
    }
    dialog.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return
      ev.preventDefault()
      dismiss()
    })
    dialog.addEventListener('click', function (ev) {
      if (ev.target === dialog) dismiss()
    })
    dialog.addEventListener('close', function () {
      if (dialog.parentNode) dialog.parentNode.removeChild(dialog)
    })
    ;(doc.body || doc.documentElement).appendChild(dialog)
    try {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', 'open')
    } catch (e) {
      dialog.setAttribute('open', 'open')
    }
    if (typeof copy.focus === 'function') {
      try {
        copy.focus()
      } catch (e) {
        /* ignore */
      }
    }
    return dialog
  }


  function mount(container, payload, viewCtx) {
    if (!container || typeof container.querySelector !== 'function') {
      return { ok: false, reason: 'no-container' }
    }
    // `document` is shadowed with the container's own document, so every element below
    // stays inside this view's DOM tree.
    var document =
      container.ownerDocument || (typeof globalThis !== 'undefined' ? globalThis.document : null)
    var host = (document && document.defaultView) || GLOBAL
    var schema = (payload && payload.schema) || {}
    var model = (payload && payload.model) || {}
    var elements = Array.isArray(model.elements) ? model.elements : []
    var matrices = Array.isArray(model.matrices) ? model.matrices : []
    var meta = model.meta || {}
    var entries = Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []

    // The console hands an editable view a `store` facade when a human may propose. A
    // console without it is read-only: the view renders, and offers no write.
    var store =
      viewCtx && viewCtx.store && typeof viewCtx.store.propose === 'function' ? viewCtx.store : null

    var runtime = host.nnConsole || GLOBAL.nnConsole
    if (!runtime) {
      container.innerHTML =
        '<div class="nn-empty-state"><p>Procedure runtime is not available.</p></div>'
      return {
        ok: false,
        unmount: function () {
          container.innerHTML = ''
        },
      }
    }

    var concepts = (schema.concepts || []).slice()

    function make(tag, className, text) {
      var n = document.createElement(tag)
      if (className) n.className = className
      if (text !== undefined && text !== null) n.textContent = String(text)
      return n
    }

    function button(className, text, onClick, attrs) {
      var b = make('button', className, text)
      b.setAttribute('type', 'button')
      Object.keys(attrs || {}).forEach(function (k) {
        b.setAttribute(k, attrs[k])
      })
      if (onClick) b.addEventListener('click', onClick)
      return b
    }

    function core() {
      var c = host.nnProcedureCore || GLOBAL.nnProcedureCore
      if (
        c &&
        typeof c.useFromDocument === 'function' &&
        typeof c.available === 'function' &&
        !c.available()
      ) {
        c.useFromDocument(document)
      }
      return c && typeof c.project === 'function' ? c : null
    }

    function allDrafts() {
      if (!store || typeof store.drafts !== 'function') return []
      var list = store.drafts()
      return Array.isArray(list) ? list : []
    }

    container.innerHTML = ''
    var root = make('div', 'nn-procedure-view')
    container.appendChild(root)

    var runCount = entries.reduce(function (n, e) {
      return n + (Array.isArray(e.runs) ? e.runs.length : 0)
    }, 0)
    // The counts moved onto the view tabs; the strip keeps only the defect notice, and it
    // stays out of the layout entirely when there is nothing to report.
    var strip = make('div', 'proc-structure-strip')
    var defectsEl = make('div', 'proc-structure-defects')
    strip.appendChild(defectsEl)
    root.appendChild(strip)

    if (entries.length === 0) {
      root.appendChild(make('div', 'empty-state', 'No procedures in this export.'))
      return {
        ok: true,
        procedures: 0,
        steps: 0,
        matrices: matrices.length,
        unmount: function () {
          container.innerHTML = ''
        },
      }
    }

    var responseHost = make('div', 'proc-response-host')
    root.appendChild(responseHost)
    var inboxHost = make('div', 'proc-inbox-host')
    root.appendChild(inboxHost)
    var tabsHost = make('div', 'proc-tabs')
    var body = make('div', 'proc-body')
    root.appendChild(body)

    var active = entries[0]
    var activeRun = null
    var selectedStep = null
    var activeTab = 'flow'
    var procedureView = 'procedures'
    var procedurePage = 'definition'
    var procedureTreeSearch = ''
    var procedureTreeExpanded = {}
    var procedurePickerOpen = false
    var pickerSeq = 0
    var allRunsSearch = ''
    var allRunsFilter = 'all'
    var allRunsSort = { key: '', dir: 'asc' }
    var runFilter = 'all'
    var runSearch = ''
    var runTableSort = { key: '', dir: 'asc' }
    // The modal that requests a new run, while it is open. It lives outside `body`, so a
    // render() (a draft changed elsewhere) never wipes what the person is typing.
    var startDialog = null
    var savedNote = null
    var actionError = ''
    // What the person wrote for a step's outputs, by run, step and artifact: render() rebuilds
    // the DOM, and an unsent deliverable must survive it.
    var outputDrafts = {}

    // A procedure opens on its Definition. A run is only selected when the person (or the
    // inbox) names one.
    function selectEntry(entry, run) {
      active = entry
      activeRun = run || null
      selectedStep = null
      procedurePage = 'definition'
      runSearch = ''
      runTableSort = { key: '', dir: 'asc' }
      closeStartForm()
    }

    function stepsOf(entry) {
      return entry && entry.graph && entry.graph.steps ? entry.graph.steps : {}
    }

    // ---- Requests: what a person asked the runner to record ----
    // A request is intent, never state (runs spec, "Requests, not writes"). The view
    // reads the `Step Request` rows the run model holds and the drafts this console holds, and
    // shows what happened to each one. Only procedure_record consumes a request.
    function requestsOf(run) {
      return recordedRequestsOf(run)
    }

    function draftRequestsOf(run) {
      if (!store || !run) return []
      return draftRequestsFor(allDrafts(), run.id)
    }

    /** The pending request for one step, if a person already asked for something there. */
    function pendingRequestFor(run, step) {
      var inRun = requestsOf(run).filter(function (r) {
        return r.status === 'pending' && r.step === step
      })[0]
      if (inRun) return inRun
      var inDrafts = draftRequestsOf(run).filter(function (r) {
        return r.status === 'pending' && r.step === step
      })[0]
      return inDrafts || null
    }

    /** The run as the person's unsent answers would leave it, or null when nothing is unsent. */
    function projectedStateOf(entry, run) {
      if (!run || !entry || !entry.graph) return null
      var drafts = draftRequestsOf(run)
      if (!drafts.length) return null
      return projectRun(core(), entry.graph, run, drafts)
    }

    /** The state every part of the view reads: the projection when there is one. */
    function viewState() {
      if (!activeRun) return null
      return projectedStateOf(active, activeRun) || activeRun.state || null
    }

    function stepName(slug) {
      var s = stepsOf(active)[slug]
      return s ? s.name || slug : slug
    }

    function values() {
      return slotValuesOf(activeRun)
    }

    function elementOf(slug) {
      for (var i = 0; i < elements.length; i++) {
        var el = elements[i]
        if (el && el.slug === slug && el.modelFile === active.file) return el
      }
      return null
    }

    // ---- Blueprint procedure catalog (parent + includes): `usage` first, shadowed ones hidden ----
    /** The exported definition document a catalog procedure points at, when this export has it. */
    function entryForProcedure(p) {
      var key = String((p && p.id) || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
      if (!key) return null
      for (var i = 0; i < entries.length; i++) {
        var hay = (String(entries[i].file || '') + ' ' + String(entries[i].title || ''))
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
        if (hay.indexOf(key) !== -1) return entries[i]
      }
      return null
    }

    function renderBlueprintList(hostEl) {
      var list = Array.isArray(schema.procedures)
        ? schema.procedures.filter(function (p) {
            return p && p.status !== 'shadowed'
          })
        : []
      if (!list.length) return
      list.sort(function (a, b) {
        var aGuide = a.guide || a.id === 'usage'
        var bGuide = b.guide || b.id === 'usage'
        if (aGuide === bGuide) return 0
        return aGuide ? -1 : 1
      })
      var listEl = make('div', 'proc-blueprint-list')
      listEl.setAttribute('data-nn-procedures', 'blueprint')
      listEl.appendChild(make('span', 'proc-blueprint-label', 'In the bluepriNNt'))
      list.forEach(function (p) {
        // A pill that looks selectable must select something: when this export carries the
        // definition document, clicking opens it; when it does not, the pill is a plain label
        // instead of a dead control.
        var target = entryForProcedure(p)
        var item = make(
          'span',
          'proc-blueprint-item' +
            (p.guide || p.id === 'usage' ? ' proc-blueprint-usage' : '') +
            (target ? ' is-link' : ' is-orphan'),
          p.id === 'usage' ? 'Getting started' : p.name || p.id,
        )
        item.setAttribute('data-procedure-id', p.id)
        if (target) {
          var open = function () {
            selectEntry(target)
            render()
          }
          item.setAttribute('role', 'button')
          item.setAttribute('tabindex', '0')
          item.addEventListener('click', open)
          item.addEventListener('keydown', function (ev) {
            if (ev && (ev.key === 'Enter' || ev.key === ' ')) {
              if (ev.preventDefault) ev.preventDefault()
              open()
            }
          })
        } else {
          item.setAttribute(
            'title',
            'Listed by the bluepriNNt; this export carries no definition document for it.',
          )
        }
        listEl.appendChild(item)
      })
      hostEl.appendChild(listEl)
    }

    // ---- Reference pills ----
    function openRef(element) {
      var rt = host.nnConsole || GLOBAL.nnConsole
      if (rt && typeof rt.renderRefDialog === 'function') rt.renderRefDialog(document, element)
    }

    var prose = proseKit(document, model, schema, openRef)

    function appendMarkdown(hostEl, rawText, plainOnly) {
      prose.appendMarkdown(hostEl, rawText, plainOnly)
    }

    // ---- Pending answer notice: sending lives solely in the header ----
    function reviewerName() {
      var name =
        runtime && typeof runtime.getReviewerName === 'function' ? runtime.getReviewerName() : ''
      return name && name !== 'reviewer' ? name : ''
    }

    // A scoped view holds its drafts itself, so the pending preview list is built from
    // those via the runtime's shared summary helper.
    function pendingSummary() {
      var drafts = allDrafts()
      if (runtime && typeof runtime.summarizePending === 'function')
        return runtime.summarizePending(drafts)
      return null
    }

    function renderResponseBar() {
      responseHost.innerHTML = ''
      if (!store) return
      var summary = pendingSummary()
      var count = summary ? summary.total : allDrafts().length
      if (!count && !savedNote) return
      var bar = make('section', 'proc-response')
      bar.setAttribute('data-proc-response', '')
      responseHost.appendChild(bar)
      if (!count && savedNote) {
        bar.appendChild(make('div', 'proc-response-saved', savedNote))
        return
      }
      var text = make('div', 'proc-response-text')
      text.appendChild(
        make(
          'strong',
          null,
          count === 1 ? '1 answer not sent yet' : count + ' answers not sent yet',
        ),
      )
      text.appendChild(
        make(
          'span',
          'proc-response-hint',
          'Use Send in the header: one file carries this answer and everything else pending. Attach that file to your reply.',
        ),
      )
      bar.appendChild(text)

      // One line per pending item — including the model changes — so pressing Send in the
      // header never carries something the person has not seen.
      if (summary && summary.items && summary.items.length) {
        var list = make('ul', 'proc-response-list')
        list.setAttribute('data-proc-pending-list', '')
        summary.items.forEach(function (item) {
          var li = make('li', null, item.label)
          li.setAttribute('data-nn-pending-kind', item.kind)
          list.appendChild(li)
        })
        bar.appendChild(list)
      }

      var nameRow = make('div', 'proc-response-name')
      var current = reviewerName()
      var nameField = make('input', 'proc-response-name-input')
      nameField.setAttribute('type', 'text')
      nameField.setAttribute('data-proc-reviewer', '')
      nameField.setAttribute('aria-label', 'Your name')
      nameField.setAttribute('placeholder', 'Your name')
      nameField.value = current
      var syncReviewer = function () {
        if (runtime && typeof runtime.setReviewerName === 'function')
          runtime.setReviewerName(nameField.value)
      }
      nameField.addEventListener('change', syncReviewer)
      nameField.addEventListener('input', syncReviewer)
      nameRow.appendChild(make('label', 'proc-response-name-label', 'Answering as'))
      nameRow.appendChild(nameField)
      bar.appendChild(nameRow)

      if (savedNote) {
        var note = make('div', 'proc-response-saved', savedNote)
        note.setAttribute('data-proc-saved-note', '')
        bar.appendChild(note)
      }
    }

    // ---- "Your turn": runs waiting on a person (S9) ----
    function renderInbox() {
      inboxHost.innerHTML = ''
      if (!store) return
      var items = inboxOf(entries, allDrafts())
      if (!items.length) return
      var box = make('section', 'proc-inbox')
      box.setAttribute('data-proc-inbox', '')
      var head = make('div', 'proc-inbox-head')
      head.appendChild(make('span', 'proc-inbox-title', 'Your turn'))
      head.appendChild(make('span', 'proc-inbox-count', String(items.length)))
      box.appendChild(head)
      var list = make('ul', 'proc-inbox-list')
      items.forEach(function (item) {
        var li = make('li', 'proc-inbox-item' + (item.run === activeRun ? ' active' : ''))
        li.setAttribute('data-proc-inbox-item', '')
        li.setAttribute('data-run-id', item.run.id)
        li.setAttribute('data-step', item.step)
        var open = button('proc-inbox-open', null, function () {
          selectEntry(item.entry, item.run)
          render()
        })
        open.appendChild(make('span', 'proc-inbox-step', item.stepName))
        open.appendChild(
          make(
            'span',
            'proc-inbox-run',
            (item.entry.title || item.entry.file) + ' · ' + item.run.id,
          ),
        )
        if (item.question) open.appendChild(make('span', 'proc-inbox-question', item.question))
        li.appendChild(open)
        list.appendChild(li)
      })
      box.appendChild(list)
      inboxHost.appendChild(box)
    }

    // ---- Tabs: one per procedure document ----
    function renderTabs(hostEl) {
      var target = hostEl || tabsHost
      target.innerHTML = ''
      if (entries.length <= 1) return
      entries.forEach(function (entry) {
        target.appendChild(
          button(
            'proc-tab' + (entry === active ? ' active' : ''),
            entry.title || entry.file,
            function () {
              selectEntry(entry)
              render()
            },
          ),
        )
      })
    }

    function renderDiagnostics() {
      defectsEl.innerHTML = ''
      var list =
        active.graph && Array.isArray(active.graph.diagnostics) ? active.graph.diagnostics : []
      list.forEach(function (d) {
        var item = make('div', 'proc-defect-item', d.code + ': ' + d.detail)
        item.setAttribute('data-defect-kind', d.code)
        item.setAttribute('data-severity', d.severity)
        defectsEl.appendChild(item)
      })
    }

    // ---- Ficha: the Procedure header of the active document ----
    // A procedure document holds exactly one `Procedure` element, its header; a document
    // without one is malformed and the validator reports it, so the ficha shows nothing.
    function renderFicha(hostEl) {
      var header = null
      elements.forEach(function (el) {
        if (el && el.concept === 'Procedure' && el.modelFile === active.file) header = header || el
      })
      if (!header) return
      var f = header.fields || {}
      var ficha = make('div', 'proc-ficha')
      if (f.summary) ficha.appendChild(make('div', 'proc-ficha-summary', f.summary))
      ;[['category', 'Category']].forEach(function (pair) {
        if (f[pair[0]])
          ficha.appendChild(make('div', 'proc-ficha-' + pair[0], pair[1] + ': ' + f[pair[0]]))
      })
      hostEl.appendChild(ficha)
    }

    function procedureChoices() {
      const here = []
      const upstream = []
      entries.forEach(function (entry) {
        here.push({ entry: entry, label: entry.title || entry.file })
      })
      var listed = Array.isArray(schema.procedures)
        ? schema.procedures.filter(function (p) {
            return p && p.status !== 'shadowed'
          })
        : []
      listed.forEach(function (p) {
        var target = entryForProcedure(p)
        var scope = p.def && p.def.scope ? String(p.def.scope) : 'an upstream package'
        if (target) return
        var name = p.id === 'usage' ? 'Getting started' : p.name || p.id
        upstream.push({ label: name + ' - ' + scope })
      })
      return { here: here, upstream: upstream }
    }

    function procedureTreeModel() {
      var children = {}
      var parents = {}
      entries.forEach(function (entry) {
        children[entry.file] = []
      })
      entries.forEach(function (entry) {
        var steps = (entry.graph && entry.graph.steps) || {}
        Object.keys(steps).forEach(function (slug) {
          var targetName = steps[slug] && steps[slug].call
          if (!targetName || /^\{[^{}]+\}$/.test(String(targetName))) return
          var target = entryForCall(targetName, entry)
          if (!target || target === entry) return
          if (children[entry.file].indexOf(target) === -1) children[entry.file].push(target)
          parents[target.file] = true
        })
      })
      var roots = entries.filter(function (entry) {
        return !parents[entry.file]
      })
      var reachable = {}
      function mark(entry, path) {
        if (!entry || path[entry.file]) return
        reachable[entry.file] = true
        var nextPath = Object.assign({}, path)
        nextPath[entry.file] = true
        ;(children[entry.file] || []).forEach(function (child) {
          mark(child, nextPath)
        })
      }
      roots.forEach(function (entry) {
        mark(entry, {})
      })
      entries.forEach(function (entry) {
        // A closed call cycle has no natural root; expose its first unseen definition as one.
        if (!reachable[entry.file]) {
          roots.push(entry)
          mark(entry, {})
        }
      })
      return { children: children, roots: roots }
    }

    function procedureTreeMatches(entry, query, tree, path) {
      if (!query) return true
      if (String(entry.title || entry.file).toLowerCase().indexOf(query) !== -1) return true
      if (path[entry.file]) return false
      var nextPath = Object.assign({}, path)
      nextPath[entry.file] = true
      return (tree.children[entry.file] || []).some(function (child) {
        return procedureTreeMatches(child, query, tree, nextPath)
      })
    }

    // The origin the export recorded for a procedure document (`procedureOriginOf`): the
    // domaiNN's own document, a bluepriNNt the domaiNN owns, or an installed package. An entry
    // without one claims no origin, so nothing is drawn rather than a guess.
    function procedureOriginBadge(entry) {
      var origin = entry && entry.origin
      if (!origin || typeof origin !== 'object') return null
      var kind, text, title
      if (origin.kind === 'domain') {
        kind = 'domain'
        text = 'domaiNN'
        title = 'Procedure document of this domaiNN'
      } else if (origin.kind === 'blueprint' && origin.blueprint) {
        kind = origin.installed ? 'installed' : 'blueprint'
        text = origin.installed ? origin.blueprint + ' · installed' : String(origin.blueprint)
        title = origin.installed
          ? 'Defined by the installed bluepriNNt package ' +
            origin.blueprint +
            (origin.version ? ' ' + origin.version : '')
          : 'Defined by the bluepriNNt ' + origin.blueprint + ', owned by this domaiNN'
      } else return null
      var badge = make('span', 'proc-origin-badge proc-origin-' + kind, text)
      badge.setAttribute('data-procedure-origin', kind)
      badge.setAttribute('title', title)
      return badge
    }

    function renderProcedureTreeEntry(entry, treeHost, tree, query, path, depth) {
      var node = make('div', 'proc-tree-node')
      node.setAttribute('data-procedure-tree-item', entry.file)
      node.style.setProperty('--proc-tree-depth', String(depth))
      var row = make('div', 'proc-tree-row')
      var children = tree.children[entry.file] || []
      var expanded = Boolean(query) || procedureTreeExpanded[entry.file] === true
      if (children.length) {
        row.appendChild(
          button(
            'proc-tree-disclosure',
            expanded ? '▾' : '▸',
            function () {
              procedureTreeExpanded[entry.file] = !expanded
              renderProcedureTree()
            },
            {
              'aria-label': (expanded ? 'Collapse ' : 'Expand ') + (entry.title || entry.file),
              'aria-expanded': String(expanded),
            },
          ),
        )
      } else row.appendChild(make('span', 'proc-tree-spacer', ''))
      row.appendChild(
        button(
          'proc-tree-select' + (entry === active ? ' active' : ''),
          procedureDisplayName(entry),
          function () {
            procedureView = 'procedures'
            procedurePickerOpen = false
            selectEntry(entry)
            render()
          },
          {
            'data-procedure-tree-select': entry.file,
            'aria-current': entry === active ? 'page' : 'false',
          },
        ),
      )
      var originBadge = procedureOriginBadge(entry)
      if (originBadge) row.appendChild(originBadge)
      node.appendChild(row)
      if (children.length && expanded) {
        var nextPath = Object.assign({}, path)
        nextPath[entry.file] = true
        var childList = make('div', 'proc-tree-children')
        children
          .filter(function (child) {
            return procedureTreeMatches(child, query, tree, nextPath)
          })
          .forEach(function (child) {
            if (nextPath[child.file]) {
              var cycle = make(
                'div',
                'proc-tree-cycle',
                (child.title || child.file) + ' · already listed above',
              )
              cycle.setAttribute('data-procedure-cycle-reference', child.file)
              childList.appendChild(cycle)
            } else {
              childList.appendChild(
                renderProcedureTreeEntry(child, treeHost, tree, query, nextPath, depth + 1),
              )
            }
          })
        node.appendChild(childList)
      }
      return node
    }

    var procedureTreeHost = null
    function renderProcedureTree() {
      if (!procedureTreeHost) return
      procedureTreeHost.innerHTML = ''
      var tree = procedureTreeModel()
      var query = procedureTreeSearch.trim().toLowerCase()
      var roots = tree.roots.filter(function (entry) {
        return procedureTreeMatches(entry, query, tree, {})
      })
      roots.forEach(function (entry) {
        procedureTreeHost.appendChild(renderProcedureTreeEntry(entry, procedureTreeHost, tree, query, {}, 0))
      })
      if (!roots.length)
        procedureTreeHost.appendChild(make('div', 'proc-tree-empty', 'No procedures match this search.'))
    }

    // A procedure's human name: its title when the export carries one, else the file name
    // without the blueprint prefix and the _NN.md suffix, so the picker reads like a name
    // and not like a path.
    function procedureDisplayName(entry) {
      if (!entry) return ''
      var raw = String(entry.title || entry.file || '')
      // An export often stores the file address as the title too. A value that still looks
      // like an address is reduced to its last segment so the picker reads as a name.
      var looksLikePath = /::|\.md$|\//.test(raw)
      if (!looksLikePath) return raw
      var base = raw.indexOf('::') >= 0 ? raw.slice(raw.indexOf('::') + 2) : raw
      base = base.slice(base.lastIndexOf('/') + 1)
      base = base.replace(/_NN\.md$/, '').replace(/\.md$/, '')
      return base.replace(/_/g, ' ').replace(/^\w/, function (ch) { return ch.toUpperCase() })
    }

    // The picker: a collapsed row names the active procedure; opening it drops a
    // full-width panel with the tree and its search over the runner.
    // procedurePickerOpen survives a render so filtering the tree does not collapse it.
    function renderProcedureNavigator(hostEl) {
      var picker = make('div', 'proc-picker')
      picker.setAttribute('data-procedure-picker', '')
      picker.setAttribute('data-open', String(procedurePickerOpen))

      var trigger = make('button', 'proc-picker-trigger')
      trigger.setAttribute('type', 'button')
      trigger.setAttribute('aria-expanded', String(procedurePickerOpen))
      trigger.setAttribute('aria-controls', panelId)
      trigger.setAttribute('data-procedure-picker-trigger', '')
      var caret = make('span', 'proc-picker-caret')
      caret.innerHTML = vIcon('chevron-down', 16)
      trigger.appendChild(caret)
      var activeLabel = make('span', 'proc-picker-label', procedureDisplayName(active))
      // The picker is the one place that names the selected procedure now, so it carries the
      // same hook the removed page title used to expose.
      activeLabel.setAttribute('data-procedure-title', '')
      trigger.appendChild(activeLabel)
      trigger.addEventListener('click', function () {
        procedurePickerOpen = !procedurePickerOpen
        picker.setAttribute('data-open', String(procedurePickerOpen))
        trigger.setAttribute('aria-expanded', String(procedurePickerOpen))
        panel.hidden = !procedurePickerOpen
        if (procedurePickerOpen) search.focus()
      })

      var panel = make('div', 'proc-picker-panel')
      // The view renders into a host page it does not own, so it carries no id: a shared
      // counter keeps aria-controls pointing at this instance's panel only.
      var panelId = 'proc-picker-panel-' + ++pickerSeq
      panel.setAttribute('data-procedure-picker-panel', '')
      panel.hidden = !procedurePickerOpen
      var nav = make('aside', 'proc-navigator')
      nav.setAttribute('aria-label', 'Procedure definitions')
      nav.setAttribute('data-procedure-tree', '')
      nav.appendChild(make('h2', 'proc-navigator-title', 'Procedures'))
      var search = make('input', 'proc-navigator-search')
      search.type = 'search'
      search.value = procedureTreeSearch
      search.placeholder = 'Find a procedure'
      search.setAttribute('aria-label', 'Find a procedure')
      search.setAttribute('data-procedure-tree-search', '')
      nav.appendChild(search)
      procedureTreeHost = make('div', 'proc-tree')
      nav.appendChild(procedureTreeHost)
      search.addEventListener('input', function () {
        procedureTreeSearch = search.value
        renderProcedureTree()
      })
      renderProcedureTree()
      panel.appendChild(nav)
      picker.appendChild(trigger)
      picker.appendChild(panel)
      hostEl.appendChild(picker)
    }
    function renderProcedureModeTabs(hostEl) {
      var bar = make('nav', 'proc-mode-tabs')
      bar.setAttribute('aria-label', 'Procedure views')
      // The counters sit on the tabs that own the lists, replacing the old summary strip:
      // Procedures counts the definitions, Runs counts every run in the export.
      ;[
        { id: 'procedures', label: 'Procedures', count: entries.length },
        { id: 'runs', label: 'Runs', count: runCount },
      ].forEach(function (view) {
        var selected = procedureView === view.id
        var tab = button(
          'proc-mode-tab' + (selected ? ' active' : ''),
          view.label,
          function () {
            procedureView = view.id
            render()
          },
          { 'data-procedure-mode': view.id, 'aria-pressed': String(selected) },
        )
        var count = make('span', 'proc-mode-count', String(view.count))
        count.setAttribute('data-procedure-mode-count', view.id)
        tab.appendChild(count)
        bar.appendChild(tab)
      })
      hostEl.appendChild(bar)
    }

    function renderProcedurePageTabs(hostEl) {
      var nav = make('nav', 'proc-page-tabs')
      nav.setAttribute('aria-label', 'Selected procedure')
      ;[
        { id: 'definition', label: 'Steps & flow' },
        {
          id: 'runs',
          label: 'Runs' + (active.runs && active.runs.length ? ' (' + active.runs.length + ')' : ''),
        },
      ].forEach(function (page) {
        var selected = procedurePage === page.id
        nav.appendChild(
          button(
            'proc-page-tab' + (selected ? ' active' : ''),
            page.label,
            function () {
              procedurePage = page.id
              render()
            },
            { 'data-procedure-page': page.id, 'aria-pressed': String(selected) },
          ),
        )
      })
      hostEl.appendChild(nav)
    }

    // scope narrows the table to one procedure: the same rows, columns and pick action,
    // pre-filtered. Without it the table covers every procedure in the export.
    function renderAllRuns(hostEl, scope) {
      var scopedEntry = scope && scope.entry ? scope.entry : null
      var view = make('section', 'proc-all-runs')
      view.setAttribute('data-all-runs', '')
      if (!scopedEntry) {
        view.appendChild(make('h1', 'proc-all-runs-title', 'Runs'))
        view.appendChild(
          make('p', 'proc-all-runs-help', 'Browse and open runs across every procedure.'),
        )
      }
      var search = make('input', 'proc-all-runs-search')
      search.type = 'search'
      search.value = allRunsSearch
      search.placeholder = 'Search runs'
      search.setAttribute('aria-label', 'Search all runs')
      search.setAttribute('data-all-runs-search', '')
      view.appendChild(search)
      var tableHost = make('div', 'proc-all-runs-table')
      view.appendChild(tableHost)

      function refresh() {
        var owners = {}
        var rows = []
        ;(scopedEntry ? [scopedEntry] : entries).forEach(function (entry) {
          ;(Array.isArray(entry.runs) ? entry.runs : []).forEach(function (run) {
            owners[String(run.id || '')] = { entry: entry, run: run }
            var state = run.state || {}
            var seq = run.seq !== undefined ? run.seq : run.model && run.model.seq
            rows.push({
              id: String(run.id || ''),
              name: runLabel(run, entry),
              concept: 'Execution',
              modelId: String(meta.modelId || meta.model || ''),
              fields: {
                procedure: entry.title || entry.file,
                status: statusLabel(run),
                status_code: runStatus(run),
                current_step: state.currentStep || '',
                started: runStamp(run) || run.id,
                seq: seq === undefined || seq === null ? '' : String(seq),
                waiting_for: waitsOnMe(run, entry) ? 'Your turn' : '',
              },
            })
          })
        })
        var filtered = runtime.filterElements(rows, allRunsSearch, { schema: schema })
        runtime.mountElementTable(
          document,
          filtered,
          [],
          concepts,
          allRunsSort,
          schema,
          function (key) {
            if (allRunsSort.key === key) allRunsSort.dir = allRunsSort.dir === 'asc' ? 'desc' : 'asc'
            else {
              allRunsSort.key = key
              allRunsSort.dir = 'asc'
            }
            refresh()
          },
          String(meta.modelId || meta.model || ''),
          {
            target: tableHost,
            actionLabel: 'Open',
            actionClass: 'proc-all-execution-open',
            actionAttributes: function (element) {
              return {
                'data-all-run-open': element.id,
                'data-run-id': element.id,
                'aria-label': 'Open run ' + element.id,
              }
            },
            onPick: function (element) {
              var owner = owners[String(element.id)]
              if (!owner) return
              procedureView = 'procedures'
              selectEntry(owner.entry, owner.run)
              render()
            },
          },
        )
        if (!rows.length) tableHost.appendChild(make('div', 'proc-runs-empty', 'No runs recorded yet.'))
      }

      search.addEventListener('input', function () {
        allRunsSearch = search.value
        refresh()
      })
      refresh()
      hostEl.appendChild(view)
    }

    function startBlockedReason() {
      if (!store) return 'This console is read-only, so it cannot hold a run request.'
      if (!active.graph) {
        return (
          'This export carries no definition document for ' +
          (active.title || active.file) +
          ', so there is nothing to request a run of.'
        )
      }
      return ''
    }
    function startRunButton(className) {
      const reason = startBlockedReason()
      const b = button(
        className + ' proc-start-run',
        'Start a run',
        function () {
          openStartForm()
        },
        { 'data-proc-start-run': '' },
      )
      if (reason) {
        b.disabled = true
        b.setAttribute('aria-disabled', 'true')
        b.setAttribute('data-proc-start-blocked', reason)
        b.setAttribute('title', reason)
      }
      return b
    }
    function startBlockedNote(hostEl) {
      const reason = startBlockedReason()
      if (!reason) return
      hostEl.appendChild(make('span', 'proc-start-blocked', reason))
    }

    // ---- Runs of the active procedure: filters, list, "Start a run" ----
    function runStatus(run) {
      return run.state ? run.state.status : 'unknown'
    }

    function waitsOnMe(run, entry) {
      return inboxOf([entry || active], allDrafts()).some(function (i) {
        return i.run === run
      })
    }

    /** The status in words; a run whose state the export does not carry says so. */
    function statusLabel(run) {
      return run.state && run.state.status
        ? labelOfToken(run.state.status)
        : 'State not recorded in this export'
    }

    /** "20261204T0930" in a run id -> "2026-12-04 09:30"; empty when the id carries no stamp. */
    function runStamp(run) {
      var m = /(\d{4})(\d{2})(\d{2})t(\d{2})(\d{2})/i.exec(String(run.id || ''))
      return m ? m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5] : ''
    }

    /** What the person reads on the chip: the procedure and when it started, else the run id. */
    function runLabel(run, entry) {
      var stamp = runStamp(run)
      var owner = entry || active
      return stamp ? (owner.title || owner.file) + ' · ' + stamp : run.id
    }

    var FILTERS = [
      ['all', 'All'],
      ['mine', 'Waiting for me'],
      ['open', 'In progress'],
      ['closed', 'Closed'],
    ]

    function passesFilter(run, which) {
      var filter = which || runFilter
      var closed = run.closed || TERMINAL_RUN[runStatus(run)]
      if (filter === 'closed') return !!closed
      if (filter === 'open') return !closed
      if (filter === 'mine') return waitsOnMe(run)
      return true
    }

    function runStartDrafts() {
      return allDrafts().filter(function (d) {
        return d && d.kind === 'run_start' && d.procedure === active.file
      })
    }

    function removeDraft(id) {
      if (store && typeof store.remove === 'function' && id !== undefined) store.remove(id)
      savedNote = null
      render()
    }

    function renderRunList(hostEl) {
      var runs = Array.isArray(active.runs) ? active.runs : []
      var bar = make('div', 'proc-runs')
      // Three jobs, three places: the head holds the filter and the one action, the list below
      // is the choice between the definition and a run. They used to wrap as one row of chips.
      var head = make('div', 'proc-runs-head')
      head.appendChild(make('span', 'proc-runs-label', 'Runs'))
      if (runs.length) {
        var filters = make('div', 'proc-run-filters')
        FILTERS.forEach(function (f) {
          var count = runs.filter(function (run) {
            return passesFilter(run, f[0])
          }).length
          var filterBtn = button(
            'proc-run-filter' + (runFilter === f[0] ? ' active' : ''),
            f[1],
            function () {
              runFilter = f[0]
              render()
            },
            { 'data-proc-filter': f[0] },
          )
          filterBtn.appendChild(make('span', 'proc-run-filter-count', ' ' + count))
          filters.appendChild(filterBtn)
        })
        head.appendChild(filters)
      }
      bar.appendChild(head)
      var list = make('div', 'proc-run-list')
      var definitionButton = button(
        'proc-run proc-run-definition' + (activeRun ? '' : ' active'),
        'Definition',
        function () {
          activeRun = null
          selectedStep = null
          render()
        },
      )
      definitionButton.insertBefore(buildScopeIcon(document, 'definition'), definitionButton.firstChild)
      list.appendChild(definitionButton)
      var visibleRuns = runs.filter(function (run) {
        return passesFilter(run)
      })
      if (runs.length) {
        var search = make('input', 'proc-runs-search')
        search.type = 'search'
        search.value = runSearch
        search.placeholder = 'Filter runs'
        search.setAttribute('aria-label', 'Filter runs for this procedure')
        search.setAttribute('data-proc-runs-search', '')
        list.appendChild(search)
        var tableHost = make('div', 'proc-runs-table')
        tableHost.setAttribute('data-proc-runs-table', '')
        list.appendChild(tableHost)

        function refreshRunTable() {
          var rows = visibleRuns.map(function (run) {
            var state = run.state || {}
            var seq = run.seq !== undefined ? run.seq : run.model && run.model.seq
            return {
              id: String(run.id || ''),
              name: runLabel(run),
              concept: 'Execution',
              modelId: String(meta.modelId || meta.model || ''),
              fields: {
                procedure: active.file,
                status: statusLabel(run),
                status_code: runStatus(run),
                current_step: state.currentStep || '',
                started: runStamp(run) || run.id,
                seq: seq === undefined || seq === null ? '' : String(seq),
                waiting_for: waitsOnMe(run) ? 'Your turn' : '',
              },
            }
          })
          var filteredRows = runtime.filterElements(rows, runSearch, { schema: schema })
          runtime.mountElementTable(
            document,
            filteredRows,
            [],
            concepts,
            runTableSort,
            schema,
            function (key) {
              if (runTableSort.key === key)
                runTableSort.dir = runTableSort.dir === 'asc' ? 'desc' : 'asc'
              else {
                runTableSort.key = key
                runTableSort.dir = 'asc'
              }
              refreshRunTable()
            },
            String(meta.modelId || meta.model || ''),
            {
              target: tableHost,
              actionLabel: 'Open',
              actionClass: 'proc-run proc-run-table-open',
              selectedId: activeRun && activeRun.id,
              actionAttributes: function (element) {
                var matching = runs.filter(function (run) {
                  return String(run.id) === String(element.id)
                })[0]
                return {
                  'data-proc-execution-open': element.id,
                  'data-run-id': element.id,
                  'data-status': element.fields.status_code,
                  'aria-label': matching
                    ? 'Open ' + runLabel(matching) + ', ' + statusLabel(matching)
                    : 'Open execution ' + element.id,
                }
              },
              onPick: function (element) {
                var selected = runs.filter(function (run) {
                  return String(run.id) === String(element.id)
                })[0]
                if (!selected) return
                activeRun = selected
                selectedStep = null
                render()
              },
            },
          )
          // The table is generic, so each run row is dressed after it mounts: the play icon
          // before the action, the status mark after it.
          Array.prototype.forEach.call(
            tableHost.querySelectorAll('[data-proc-execution-open]'),
            function (openBtn) {
              if (openBtn.querySelector('[data-scope-icon]')) return
              openBtn.insertBefore(buildScopeIcon(document, 'run'), openBtn.firstChild)
              var rowMark = buildStatusMark(document, openBtn.getAttribute('data-status'))
              if (rowMark) openBtn.appendChild(rowMark)
            },
          )
        }

        search.addEventListener('input', function () {
          runSearch = search.value
          refreshRunTable()
        })
        refreshRunTable()
      }
      runStartDrafts().forEach(function (d) {
        var chip = make('span', 'proc-run proc-run-requested')
        chip.setAttribute('data-proc-run-request', d.id || '')
        chip.appendChild(
          make('span', null, 'New run · Requested · starts when you send your response'),
        )
        chip.appendChild(
          button(
            'proc-undo',
            'Undo',
            function () {
              removeDraft(d.id)
            },
            { 'data-proc-undo': d.id || '' },
          ),
        )
        list.appendChild(chip)
      })
      if (!runs.length) list.appendChild(make('span', 'proc-runs-empty', 'No run recorded yet.'))
      else if (!visibleRuns.length) list.appendChild(make('span', 'proc-runs-empty', 'No run matches.'))
      // The filter also owns the selection: a panel that keeps showing the run the list just
      // hid is the same lie as a filter that does not filter.
      if (activeRun && !passesFilter(activeRun)) {
        activeRun = null
        selectedStep = null
      }
      bar.appendChild(list)
      hostEl.appendChild(bar)
    }

    /** The slots a run of the active procedure needs, from its frontmatter declaration. */
    function slotsOfActive() {
      var declared = Array.isArray(active.slots) ? active.slots : []
      var names = {}
      declared.forEach(function (s) {
        if (s && s.name) names[s.name] = true
      })
      // A placeholder the frontmatter never declared still needs a value.
      var extra = (active.graph && Array.isArray(active.graph.slots) ? active.graph.slots : [])
        .filter(function (n) {
          return n !== 'run' && !names[n]
        })
        .map(function (n) {
          return { name: n, kind: 'value', required: true }
        })
      return declared.concat(extra)
    }

    function startUI() {
      return host.nnUI || GLOBAL.nnUI
    }

    /** The input widget for a slot: the editor's own widget for a typed one, plain text otherwise. */
    function startWidget(slot, options) {
      var ui = startUI()
      var value = slot.default
      if (!slot.type || !ui) {
        var plain = make('input', 'proc-start-input')
        plain.setAttribute('type', 'text')
        plain.setAttribute('name', slot.name)
        if (value !== undefined) plain.value = value
        return plain
      }
      var opts = { doc: document }
      if (slot.type === 'number') {
        var number = ui.FieldNumberWidget(value, opts)
        number.step = 'any'
        return number
      }
      if (slot.type === 'boolean') return ui.FieldBooleanWidget(value, opts)
      if (slot.type === 'select') return ui.FieldSelectWidget(value, options, opts)
      if (slot.type === 'multiselect') return ui.FieldMultiSelectWidget(value, options, opts)
      if (slot.type === 'reference') {
        var index = ui.buildReferenceIndex({
          models: meta.models,
          collections: model.collections,
          elements: elements,
        })
        return ui.FieldReferenceWidget(value, index.list, opts)
      }
      if (slot.type === 'markdown' || slot.type === 'markdown_inline')
        return ui.FieldMarkdownWidget(value, opts)
      return ui.FieldStringWidget(value, opts)
    }

    /** What a slot's widget holds, as the typed JSON value the run records; undefined when empty. */
    function startValue(widget, slot) {
      if (slot.type === 'boolean') {
        var checkbox = widget.querySelector('input')
        return checkbox ? checkbox.checked : undefined
      }
      if (slot.type === 'multiselect') {
        var selected = Array.from(widget.querySelectorAll('input:checked'), function (input) {
          return input.value
        })
        return selected.length ? selected : undefined
      }
      var control = slot.type === 'reference' ? widget.querySelector('input') : widget
      var raw = control && String(control.value == null ? '' : control.value).trim()
      if (!raw) return undefined
      if (slot.type === 'number') return Number.isFinite(Number(raw)) ? Number(raw) : undefined
      if (slot.output) {
        var slug = raw
          .normalize('NFKD')
          .toLowerCase()
          .replace(/[̀-ͯ]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
        return slug ? slot.output.directory + '/' + slug + slot.output.suffix : undefined
      }
      return raw
    }

    /** True when a file or procedure of this export already sits at the path (case-insensitive). */
    function pathExistsInExport(path) {
      var lower = path.toLowerCase()
      var files = model.files && Array.isArray(model.files.inventory) ? model.files.inventory : []
      return (
        files.some(function (f) {
          return f && typeof f.path === 'string' && f.path.toLowerCase() === lower
        }) ||
        entries.some(function (entry) {
          return entry.file.toLowerCase() === lower
        })
      )
    }

    function renderStartForm(hostEl) {
      var form = make('form', 'proc-start-form')
      form.setAttribute('data-proc-start-form', '')
      var slots = slotsOfActive()
      var blocked = slots.filter(function (s) {
        return s.kind !== 'value' && s.required && s.default === undefined
      })
      var fields = Object.create(null)
      var inventory =
        model.files && Array.isArray(model.files.inventory) ? model.files.inventory : []
      var missingSources = false
      slots.forEach(function (s) {
        if (s.kind !== 'value') return
        if (s.type && (START_TYPES.indexOf(s.type) === -1 || !startUI())) {
          // A type this console cannot draw: the person cannot supply it here.
          if (s.required) blocked.push(s)
          return
        }
        var row = make('div', 'proc-start-field')
        var label = make(
          'span',
          'proc-start-label',
          (s.label || labelOfToken(s.name)) + (s.required ? '' : ' (optional)'),
        )
        row.appendChild(label)
        if (s.description) row.appendChild(make('small', 'proc-start-note', s.description))
        var files =
          s.source === 'markdown-files'
            ? inventory.filter(function (f) {
                return (
                  f &&
                  typeof f.path === 'string' &&
                  /\.md$/i.test(f.path) &&
                  !/_NN\.md$/i.test(f.path)
                )
              })
            : null
        var options = files
          ? files.map(function (f) {
              return f.path
            })
          : s.options
        var input = startWidget(s, options)
        input.setAttribute('data-proc-slot', s.name)
        input.setAttribute('aria-label', label.textContent)
        if (s.type !== 'multiselect')
          Array.from(input.querySelectorAll('input')).forEach(function (control) {
            control.setAttribute('aria-label', label.textContent)
          })
        fields[s.name] = { input: input, slot: s, options: options }
        row.appendChild(input)
        if (files) {
          var preview = make('details', 'proc-start-preview')
          preview.appendChild(make('summary', null, 'View excerpt'))
          var excerpt = make('pre', null)
          preview.appendChild(excerpt)
          row.appendChild(preview)
          var showExcerpt = function () {
            var file = files.find(function (f) {
              return f.path === input.value
            })
            preview.hidden = !file
            excerpt.textContent =
              file && file.snippet
                ? file.snippet + (file.snippetTruncated ? '…' : '')
                : 'No excerpt was included in this export.'
          }
          input.addEventListener('change', showExcerpt)
          showExcerpt()
          if (!files.length) {
            if (s.required) missingSources = true
            input.disabled = true
            row.appendChild(
              make(
                'p',
                'proc-start-note',
                'No compatible files were exported. Add a Markdown brief under sources/ and export again with files included.',
              ),
            )
          }
        }
        if (s.output) {
          var destination = make('p', 'proc-start-note')
          destination.setAttribute('aria-live', 'polite')
          var showDestination = function () {
            var path = startValue(input, s)
            destination.textContent = path
              ? 'Destination once the procedure runs: ' + path
              : 'Enter a name to see the destination.'
          }
          input.addEventListener('input', showDestination)
          showDestination()
          row.appendChild(destination)
        }
        form.appendChild(row)
      })
      if (!slots.length)
        form.appendChild(make('div', 'proc-start-note', 'This procedure needs no values to start.'))
      if (blocked.length) {
        form.appendChild(
          make(
            'div',
            'proc-start-note',
            'Only the domain owner can start this procedure: it needs ' +
              blocked
                .map(function (s) {
                  return s.name
                })
                .join(', ') +
              ', which this form cannot provide.',
          ),
        )
      }
      var err = make('div', 'proc-action-error')
      var submit = button('proc-start-submit', 'Request the run', null, {
        'data-proc-start-submit': '',
      })
      submit.setAttribute('type', 'submit')
      if (blocked.length || missingSources) submit.disabled = true
      form.addEventListener('submit', function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault()
        err.textContent = ''
        if (blocked.length || missingSources) return
        var params = Object.create(null)
        var missing = []
        var conflicts = []
        Object.keys(fields).forEach(function (name) {
          var field = fields[name]
          var v = startValue(field.input, field.slot)
          if (
            field.slot.type === 'select' &&
            v !== undefined &&
            Array.isArray(field.options) &&
            field.options.indexOf(v) === -1
          )
            v = undefined
          // The export cannot see files created since, so this only catches what it knows;
          // the procedure itself must still check before it writes.
          if (field.slot.output && v && pathExistsInExport(v)) conflicts.push(v)
          if (v !== undefined) params[name] = v
          else if (field.slot.required) missing.push(field.slot.label || name)
        })
        if (conflicts.length) {
          err.textContent = 'Choose a different name: ' + conflicts.join(', ') + ' already exists.'
          return
        }
        if (missing.length) {
          err.textContent = 'Fill in ' + missing.join(', ') + ' to request the run.'
          return
        }
        try {
          // The draft names the procedure the way `procedure_start` resolves it: a
          // domain-relative document path. The bare file stem (the deliverable's own name) is
          // neither a procedure id nor a path, so the agent reads it as PROCEDURE_NOT_FOUND.
          var startCaller = callerForRun(document, model, active.file)
          store.propose({
            kind: 'run_start',
            procedure: active.file,
            params: { ...params },
            ...(startCaller ? { caller: startCaller } : {}),
          })
        } catch (e) {
          err.textContent =
            'The console refused this request: ' + String(e && e.message ? e.message : e)
          return
        }
        closeStartForm()
        savedNote = null
        render()
      })
      form.appendChild(err)
      var actions = make('div', 'proc-start-actions')
      actions.appendChild(submit)
      actions.appendChild(button('proc-start-cancel', 'Cancel', closeStartForm))
      form.appendChild(actions)
      hostEl.appendChild(form)
    }

    /** Close the start dialog, if one is open, and hand the focus back to "Start a run". */
    function closeStartForm() {
      if (!startDialog) return
      var dialog = startDialog
      startDialog = null
      try {
        if (typeof dialog.close === 'function' && dialog.hasAttribute('open')) dialog.close()
      } catch (e) {
        // jsdom-style environments: the attribute below is the whole state.
      }
      dialog.removeAttribute('open')
      if (dialog.parentNode) dialog.parentNode.removeChild(dialog)
      var again = root.querySelector('[data-proc-start-run]')
      if (again && typeof again.focus === 'function') again.focus()
    }

    /** Request a new run in a modal <dialog> that holds the typed start form. */
    function openStartForm() {
      if (startBlockedReason()) return
      closeStartForm()
      var dialog = make('dialog', 'nn-edit-modal proc-start-dialog')
      dialog.setAttribute('data-proc-start-dialog', '')
      dialog.setAttribute('role', 'dialog')
      dialog.setAttribute('aria-modal', 'true')
      var head = make('div', 'nn-edit-modal-head')
      var title = make('h2', 'proc-start-title', 'Request a new run of ' + (active.title || active.file))
      head.appendChild(title)
      head.appendChild(
        button('nn-edit-modal-close', '×', closeStartForm, { 'aria-label': 'Close dialog' }),
      )
      dialog.setAttribute('aria-label', title.textContent)
      dialog.appendChild(head)
      var bodyEl = make('div', 'nn-edit-modal-body proc-start-dialog-body')
      renderStartForm(bodyEl)
      dialog.appendChild(bodyEl)
      dialog.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Escape') return
        ev.preventDefault()
        closeStartForm()
      })
      dialog.addEventListener('click', function (ev) {
        if (ev.target === dialog) closeStartForm()
      })
      // A native close (the browser's own Escape) still clears the state.
      dialog.addEventListener('close', function () {
        if (startDialog === dialog) closeStartForm()
      })
      startDialog = dialog
      root.appendChild(dialog)
      try {
        if (typeof dialog.showModal === 'function') dialog.showModal()
        else dialog.setAttribute('open', 'open')
      } catch (e) {
        dialog.setAttribute('open', 'open')
      }
      var first = bodyEl.querySelector('input, select, textarea, button')
      if (first && typeof first.focus === 'function') first.focus()
    }

    /**
     * The loop back-edges of the graph: an edge into a step still open on the depth-first
     * walk from the start (a revise step returning to its review). The layout skips them, so
     * a loop never pushes its decision below the steps it branches to.
     */
    function backEdgesOf(graph) {
      var steps = graph.steps
      var back = {}
      var state = {}
      function visit(s) {
        state[s] = 'open'
        ;(steps[s].next || []).forEach(function (t) {
          if (!steps[t]) return
          if (state[t] === 'open') back[s + '>' + t] = true
          else if (state[t] === undefined) visit(t)
        })
        state[s] = 'done'
      }
      if (graph.start && steps[graph.start]) visit(graph.start)
      return back
    }

    // ---- Graph layout: a step's layer is its longest distance from the start, loops aside ----
    function layersOf(graph) {
      var steps = graph.steps
      var order = Object.keys(steps)
      var back = backEdgesOf(graph)
      var layer = {}
      var queue = graph.start ? [graph.start] : []
      if (graph.start) layer[graph.start] = 0
      var guard = order.length * order.length + 1
      while (queue.length && guard-- > 0) {
        var s = queue.shift()
        steps[s].next.forEach(function (t) {
          if (back[s + '>' + t]) return
          if (layer[t] === undefined || layer[t] < layer[s] + 1) {
            // A cycle never settles; its depth is capped at the step count.
            if (layer[s] + 1 >= order.length) return
            layer[t] = layer[s] + 1
            queue.push(t)
          }
        })
      }
      var max = -1
      order.forEach(function (s) {
        if (layer[s] !== undefined && layer[s] > max) max = layer[s]
      })
      order.forEach(function (s) {
        if (layer[s] === undefined) layer[s] = ++max
      })
      var rows = []
      order.forEach(function (s) {
        ;(rows[layer[s]] = rows[layer[s]] || []).push(s)
      })
      var banded = rows.filter(Boolean)
      /**
       * Lanes: a step keeps the lane of the first step that leads to it, so one branch runs
       * down a straight rail instead of drifting toward the middle on every layer. A
       * convergence takes the rail of its lowest predecessor -- the run arrives by one of
       * them, never both, so the two rails meeting is the whole story.
       */
      var lane = {}
      var lanes = 0
      banded.forEach(function (row) {
        var used = {}
        row.forEach(function (slug) {
          var from = order.filter(function (s) {
            return lane[s] !== undefined && (steps[s].next || []).indexOf(slug) !== -1
          })
          var pick
          from.forEach(function (s) {
            if (pick === undefined || lane[s] < pick) pick = lane[s]
          })
          if (pick === undefined || used[pick]) {
            pick = 0
            while (used[pick]) pick++
          }
          lane[slug] = pick
          used[pick] = true
          if (pick + 1 > lanes) lanes = pick + 1
        })
      })
      return { layer: layer, rows: banded, lane: lane, lanes: lanes }
    }

    function stepStatusIn(state, slug) {
      if (!activeRun || !state) return 'definition'
      var st = state.steps[slug]
      return st ? st.status : 'pending'
    }

    function stepStatus(slug) {
      return stepStatusIn(viewState(), slug)
    }

    /** True when the projection moved this step away from what the run recorded. */
    function isProjected(slug) {
      var projected = activeRun ? projectedStateOf(active, activeRun) : null
      if (!projected || !activeRun.state) return false
      if (stepStatusIn(projected, slug) !== stepStatusIn(activeRun.state, slug)) return true
      return slug === projected.currentStep && slug !== activeRun.state.currentStep
    }

    /** The outcome token on the edge `from -> to`, or '' when it has none. */
    function outcomeTokenOf(from, to) {
      return outcomeTokenOn(stepsOf(active), from, to)
    }

    /**
     * Picks a step for the card. The active step is followed (no pin), so the card moves on
     * when the Runner does; any other step is a manual inspection that stays put.
     */
    function selectStep(slug) {
      var state = viewState()
      selectedStep =
        state && !TERMINAL_RUN[state.status] && state.currentStep === slug ? null : slug
      render()
    }

    /** What the edge `slug -> t` looks like in the flow node list (`buildNativeGraph`). */
    function edgeFacts(state, current, slug, t) {
      var graph = active.graph
      var tStatus = stepStatus(t)
      var stepState = state && state.steps && state.steps[slug]
      var isTaken =
        (stepState && stepState.next === t) ||
        (isProjected(slug) &&
          stepStatus(slug) === 'done' &&
          ((stepState && stepState.next === t) || t === current))
      var token = ''
      if (graph.steps[slug].next.length > 1) {
        // The token alone: every branch target has its own column, so two never share a spot.
        token = outcomeTokenOf(slug, t) || artifactLabelOn(graph.steps, slug, t)
      }
      return {
        status: tStatus,
        taken: !!isTaken,
        off: tStatus === 'off_path',
        projected: isProjected(t) || (isProjected(slug) && !!isTaken),
        token: token,
      }
    }

    /** The sentence a screen reader gets for the whole graph (the chart itself is hidden). */
    function graphSummary(state, current) {
      var graph = active.graph
      var slugs = Object.keys(graph.steps)
      var branches = slugs.filter(function (s) {
        return graph.steps[s].next.length > 1
      }).length
      var text =
        'Procedure flow graph: ' +
        slugs.length +
        ' steps' +
        (branches ? ', ' + branches + (branches === 1 ? ' branch point' : ' branch points') : '') +
        '.'
      if (state && current && graph.steps[current]) {
        text += ' Current step: ' + stepName(current) + ' (' + stepStatus(current) + ').'
      } else if (!activeRun) {
        text += ' The definition, no run selected.'
      }
      return (
        text +
        ' Use the arrow keys to move between connected steps and Enter or Space to open the' +
        ' focused step. The same steps are listed below as a list.'
      )
    }

    /** One step said in words: the live-region text for the focused node. */
    function announceStep(slug) {
      var step = active.graph.steps[slug]
      var status = stepStatus(slug)
      var out = step.next.filter(function (t) {
        return !!active.graph.steps[t]
      })
      return (
        stepName(slug) +
        ', ' +
        (step.stepType || 'task') +
        ' step' +
        (step.executor ? ', ' + step.executor : '') +
        (status !== 'definition' ? ', ' + status : '') +
        (out.length ? '. Leads to ' + out.map(stepName).join(', ') : '. Last step') +
        '.'
      )
    }

    // ---- Flow graph ----
    // One renderer: the step list the DOM draws (`.dag-node`, data-step, data-status,
    // data-layer, current/selected, role=button, arrow keys, Enter/Space). It used to share
    // this job with a chart drawn through the shared chart API, which after the ECharts
    // removal left behind a second, unmaintained layout path: `renderChart` only accepts a
    // Chart.js config now, so the old ECharts option it was handed threw, and the throw
    // escaped the whole view mount. The graph node is also a real element here, which is
    // what lets the same vertical rhythm apply to it and to the timeline row (S7).
    var graphFocusSlug = null
    var refocusGraph = false

    /** Nodes get as wide as the host allows, up to the native 200, down to a readable 84. */
    function flowGeometry(lay, widthPx, steps) {
      var widest = lay.rows.reduce(function (n, r) {
        return Math.max(n, r.length)
      }, 1)
      // A branch keeps its rail for the whole flow, so the rails -- not the longest layer --
      // are what the boxes have to fit across.
      var slots = Math.max(widest, lay.lanes || 1)
      var nodeW = Math.max(84, Math.min(200, Math.floor(widthPx / slots) - 10))
      var compact = nodeW < 140
      // The box has to hold the whole step name. Instead of cutting the name by a made-up
      // characters-per-line ratio, wrap it and let the tallest name set the height of every
      // box: rows stay aligned and no name is ever truncated on a short procedure.
      var titleSize = compact ? 11 : 13
      var inner = nodeW - 16
      var perLine = Math.max(8, Math.floor(inner / (titleSize * 0.54)))
      var lines = 1
      Object.keys(steps || {}).forEach(function (slug) {
        var name = String((steps[slug] && steps[slug].name) || slug)
        var need = Math.ceil(name.length / perLine)
        if (need > lines) lines = need
      })
      lines = Math.max(1, Math.min(4, lines))
      var subLineH = 15
      var titleLineH = 18
      var nodeH = 9 + lines * titleLineH + subLineH + 9
      var rowH = nodeH + 30
      var pos = {}
      lay.rows.forEach(function (row, r) {
        row.forEach(function (slug) {
          var lane = lay.lane && lay.lane[slug] !== undefined ? lay.lane[slug] : 0
          pos[slug] = { x: 0.5 + (lane - (slots - 1) / 2) / slots, y: r }
        })
      })
      return {
        nodeW: nodeW,
        nodeH: nodeH,
        lines: lines,
        compact: compact,
        pos: pos,
        rows: lay.rows.length,
        rowH: rowH,
        height: lay.rows.length * rowH,
      }
    }

    function reducedMotion() {
      return !!(host.matchMedia && host.matchMedia('(prefers-reduced-motion: reduce)').matches)
    }

    /** The current step pulses, whatever its status, unless motion is reduced. */
    function pulseOf(current) {
      return reducedMotion() || !current ? 'off' : 'on'
    }

    /**
     * The flow graph: the walk as a list of buttons, so a step reads whole and every node is a
     * real element the DOM and the CSS can address. It keeps the node contract the svg had --
     * `.dag-node`, data-step, data-status, data-layer, current/selected, role=button,
     * Enter/Space -- so nothing downstream can tell them apart, and the step name is never cut.
     *
     * The arrow keys move a focus ring over the graph without selecting anything, and Ctrl+Enter
     * or Space opens the step under it: walking the flow must not be a navigation. The focused
     * node is published as `data-focused` on the group, which is what the keyboard tests read.
     */
    function buildNativeGraph(lay, current) {
      var graph = active.graph
      var state = viewState()
      var box = document.createElement('div')
      box.setAttribute('class', 'dag-canvas dag-list')
      box.setAttribute('data-proc-graph', '')
      box.setAttribute('data-pulse', pulseOf(current))
      box.setAttribute('role', 'group')
      box.setAttribute('tabindex', '0')
      box.setAttribute('aria-label', graphSummary(state, current))
      var live = document.createElement('div')
      live.setAttribute('class', 'dag-live')
      live.setAttribute('aria-live', 'polite')
      live.setAttribute('aria-atomic', 'true')
      var firstStep = current || graph.start || Object.keys(graph.steps)[0]
      var setFocus = function (slug) {
        if (!slug || !graph.steps[slug]) return
        graphFocusSlug = slug
        box.setAttribute('data-focused', slug)
        nodes[slug].setAttribute('tabindex', '0')
        live.textContent = announceStep(slug)
      }
      var nodes = {}
      lay.rows.forEach(function (row, layer) {
        var rowEl = document.createElement('div')
        rowEl.setAttribute('class', 'dag-layer')
        row.forEach(function (slug) {
          var step = graph.steps[slug]
          var status = stepStatus(slug)
          var node = document.createElement('button')
          node.setAttribute('type', 'button')
          node.setAttribute(
            'class',
            'dag-node ' +
              status +
              (step.stepType === 'decision' ? ' decision' : '') +
              (slug === current ? ' current' : '') +
              (isProjected(slug) ? ' projected' : '') +
              (slug === selectedStep ? ' selected' : ''),
          )
          node.setAttribute('data-step', slug)
          node.setAttribute('data-status', status)
          node.setAttribute('data-layer', String(layer))
          node.setAttribute('aria-label', announceStep(slug))
          nodes[slug] = node
          node.addEventListener('click', function () {
            selectStep(slug)
          })
          // jsdom does not turn Enter on a button into a click, so the key is handled here
          // exactly as it was for the svg.
          node.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
              if (ev.preventDefault) ev.preventDefault()
              selectStep(slug)
            }
          })
          var dot = document.createElement('span')
          dot.setAttribute('class', 'node-dot')
          node.appendChild(dot)
          var text = document.createElement('span')
          text.setAttribute('class', 'node-text')
          var sub = document.createElement('span')
          sub.setAttribute('class', 'node-sub')
          sub.textContent =
            (step.stepType || 'task').toUpperCase() +
            (step.executor ? ' · ' + step.executor : '') +
            (status !== 'definition' ? ' · ' + status : '')
          var title = document.createElement('span')
          title.setAttribute('class', 'node-title')
          title.textContent = step.name || slug
          text.appendChild(sub)
          text.appendChild(title)
          node.appendChild(text)
          var stepMark = buildStatusMark(document, status)
          if (stepMark) {
            node.appendChild(stepMark)
            node.className += ' has-status-mark'
          }
          rowEl.appendChild(node)
        })
        box.appendChild(rowEl)
      })
      box.appendChild(live)
      box.addEventListener('focus', function () {
        setFocus(graphFocusSlug && graph.steps[graphFocusSlug] ? graphFocusSlug : firstStep)
      })
      box.addEventListener('keydown', function (ev) {
        var k = ev.key
        var slug = graphFocusSlug || firstStep
        var target = null
        if (k === 'ArrowDown') {
          target = (graph.steps[slug].next || []).filter(function (t) {
            return !!graph.steps[t]
          })[0]
        } else if (k === 'ArrowUp') {
          target = Object.keys(graph.steps).filter(function (s) {
            return (graph.steps[s].next || []).indexOf(slug) !== -1
          })[0]
        } else if (k === 'ArrowRight' || k === 'ArrowLeft') {
          var row =
            lay.rows.filter(function (r) {
              return r.indexOf(slug) !== -1
            })[0] || []
          target = row[row.indexOf(slug) + (k === 'ArrowRight' ? 1 : -1)]
        } else {
          return
        }
        if (ev.preventDefault) ev.preventDefault()
        setFocus(target)
      })
      if (refocusGraph) {
        refocusGraph = false
        var back = graphFocusSlug && nodes[graphFocusSlug] ? nodes[graphFocusSlug] : null
        if (back && back.focus) back.focus()
      }
      return box
    }

    /**
     * The graph's own key. Four marks carry the whole drawing: the rail the run walked, the
     * rail it did not take, a step two branches reach, and the run's cursor.
     */
    function flowLegend() {
      var box = make('div', 'dag-legend')
      ;[
        ['taken', 'walked'],
        ['off', 'not taken'],
        ['join', '2 in · takes 1'],
        ['ref', 'HEAD · def_rev'],
      ].forEach(function (pair) {
        var item = make('span', 'dag-legend-item')
        item.appendChild(make('span', 'dag-legend-swatch ' + pair[0]))
        item.appendChild(make('span', 'dag-legend-label', pair[1]))
        box.appendChild(item)
      })
      return box
    }

    function renderGraph(hostEl) {
      var graph = active.graph
      var state = viewState()
      var lay = layersOf(graph)
      var current = state ? state.currentStep : null
      var col = make('div', 'exec-dag-col flowcard card')
      var head = make('div', 'col-head exec-col-header')
      head.innerHTML = '<span>' + vIcon('workflow', 14) + ' Flow</span>'
      head.appendChild(
        make('span', 'count-badge count', Object.keys(graph.steps).length + ' steps'),
      )
      // The definition revision the run is pinned to, as a tag: a run that moved past it says
      // so here, in the same place Git shows a ref, instead of in a paragraph further down.
      var defRev = graph.defRev
      if (defRev) {
        var drift = state && state.drift
        head.appendChild(
          make(
            'span',
            'proc-flow-refs' + (drift ? ' drifted' : ''),
            'def_rev ' + defRev + (drift ? ' \u2192 ' + drift.current : ''),
          ),
        )
      }
      col.appendChild(head)
      var view = make('div', 'exec-dag-view graphbox')
      col.appendChild(view)
      var hint = make(
        'div',
        'rail-hint hint',
        !activeRun
          ? 'The shape of the procedure. It stays visible on every tab.'
          : 'The selected node is the one that opens below. It stays visible on every tab.',
      )
      col.appendChild(hint)
      hostEl.appendChild(col)
      view.appendChild(buildNativeGraph(lay, current))
      col.insertBefore(flowLegend(), hint)
    }

    // ---- Step card ----
    function guardText(guard) {
      if (!guard || guard.kind === 'none') return 'always'
      if (guard.kind === 'outcome') return 'outcome == ' + guard.token
      if (guard.kind === 'artifact')
        return guard.artifact + ' validated (' + (guard.holds ? 'holds' : 'not yet') + ')'
      return guard.text
    }

    function embedOf(slug) {
      return activeRun && activeRun.embeds && activeRun.embeds[slug] ? activeRun.embeds[slug] : null
    }

    /**
     * One artifact as a chip: its name, the state the fold gave it, the step that produced it,
     * and a way to read it. The file travels inside the console when it fit; otherwise it is
     * on the domain owner's machine and the chip says so.
     */
    function artifactChip(slug) {
      var def = active.graph.artifacts[slug] || {}
      var state = viewState()
      var st = state ? state.artifacts[slug] : null
      var chip = make('div', 'proc-artifact')
      chip.setAttribute('data-proc-artifact', slug)
      if (st) chip.setAttribute('data-status', st.status)
      var top = make('div', 'proc-artifact-top')
      top.appendChild(make('span', 'proc-artifact-name', def.name || slug))
      var artifactMark = st ? buildStatusMark(document, st.status) : null
      if (artifactMark) top.appendChild(artifactMark)
      if (st) {
        var stateEl = make(
          'span',
          'proc-artifact-state',
          st.status + (st.rev ? ' · rev ' + shortHash(st.rev) : ''),
        )
        if (st.rev) stateEl.setAttribute('title', 'rev ' + st.rev)
        top.appendChild(stateEl)
      }
      chip.appendChild(top)

      var links = make('div', 'proc-artifact-links')
      var producer = (def.producers || [])[0] || (st && st.step) || null
      if (producer && stepsOf(active)[producer]) {
        links.appendChild(
          button('proc-artifact-producer', 'produced by ' + stepName(producer), function () {
            selectedStep = producer
            render()
          }),
        )
      }
      var path = filePathOf(slug, def)
      var embed = embedOf(slug)
      // An artifact the run has not produced yet has no file to open: offering one invites a
      // click that can only fail. The name and the state already say it is still expected.
      var exists = st && st.status !== 'expected' && st.status !== 'not_required'
      if (path && exists) {
        var hasContent = embed && (embed.text !== undefined || embed.data !== undefined)
        var open = button('proc-artifact-open', 'Open ' + path, function () {
          if (hasContent) showArtifact(def, path, embed)
          else openArtifactFile(path, open)
        })
        open.setAttribute(
          'title',
          hasContent ? 'Open ' + path : 'Open ' + path + ' from the domain folder',
        )
        links.appendChild(open)
        if (embed && embed.omitted)
          links.appendChild(
            make('span', 'proc-artifact-remote', "Available on the domain owner's machine"),
          )
      } else if (path) {
        links.appendChild(make('span', 'proc-artifact-pending', 'not produced yet'))
      }
      if (links.children.length) chip.appendChild(links)
      return chip
    }

    /** The file an artifact names, when its `verify` points at one. */
    function verifyPathOf(def) {
      if (!def || typeof def.verify !== 'string') return ''
      var m = /^file:\s*(.+)$/.exec(def.verify.trim())
      return m ? m[1].trim() : ''
    }

    /** The artifact's file for this run: the path the run recorded, else its resolved verify. */
    function filePathOf(slug, def) {
      var embed = embedOf(slug)
      if (embed && embed.path) return embed.path
      var row =
        activeRun && activeRun.model && activeRun.model.artifacts
          ? activeRun.model.artifacts[slug]
          : null
      if (row && typeof row.value === 'string' && row.value && (!row.kind || row.kind === 'file'))
        return row.value
      var path = verifyPathOf(def)
      return path ? fillSlots(path, values()) : ''
    }

    /**
     * Opens the artifact's file from the domain folder. The console is static HTML, so it
     * cannot read a local path on its own: it opens the domain folder once through the same
     * picker the changeset writer uses, then reads and shows that one file. This is the domain
     * owner's path; a recipient reads the copy embedded at export time.
     */
    function openArtifactFile(path, btn) {
      // The page this view is mounted in owns the picker, not whatever global the module was
      // first loaded under: a view can be mounted into a different document.
      var fsa = host.nnFsa
      var rt = host.nnConsole
      var writer = null
      if (fsa && typeof fsa.createWriter === 'function') {
        writer = fsa.createWriter({ win: host })
      } else if (rt && typeof rt.fsaWriter === 'function') {
        writer = rt.fsaWriter()
      }
      if (!writer || typeof writer.connect !== 'function') {
        btn.textContent = 'Open ' + path + ' — folder access is not available in this browser'
        btn.disabled = true
        return
      }
      btn.disabled = true
      btn.textContent = 'Opening ' + path + '…'
      writer
        .connect(meta.domainId)
        .then(function (res) {
          if (!res || !res.ok) {
            btn.textContent = 'Open ' + path + ' — ' + ((res && res.reason) || 'failed')
            btn.disabled = false
            return
          }
          return readDomainFile(res.handle, path).then(function (text) {
            // The chip already knows which artifact this is; deriving it from the file name
            // would guess (a file `draft.md` can back an artifact named `draft-doc`).
            showArtifact(defOfArtifact(btn) || null, path, { kind: 'text', text: text })
            btn.textContent = 'Open ' + path
            btn.disabled = false
          })
        })
        .catch(function () {
          btn.textContent = 'Open ' + path + ' — could not read it'
          btn.disabled = false
        })
    }

    /** The artifact definition the chip that owns this button was built for. */
    function defOfArtifact(btn) {
      var chip = btn.parentNode
      while (chip && chip.getAttribute && !chip.getAttribute('data-proc-artifact'))
        chip = chip.parentNode
      var slug = chip && chip.getAttribute && chip.getAttribute('data-proc-artifact')
      return slug && active.graph.artifacts ? active.graph.artifacts[slug] : null
    }

    /** Reads one file under the connected domain folder, by its `/`-separated path. */
    function readDomainFile(handle, path) {
      var parts = String(path)
        .split('/')
        .filter(function (p) {
          return p && p !== '.'
        })
      var name = parts.pop()
      // The chain must thread the resolved directory through, not close over a mutated var:
      // a `var` in a `.then` callback reads its final value, so every hop would look at the
      // last path segment.
      var dir = parts.reduce(function (p, segment) {
        return p.then(function (d) {
          return d.getDirectoryHandle(segment)
        })
      }, Promise.resolve(handle))
      return dir
        .then(function (d) {
          return d.getFileHandle(name)
        })
        .then(function (f) {
          return f.getFile()
        })
        .then(function (file) {
          return file.text()
        })
    }

    /** A blob URL for embedded media: the console's CSP allows `blob:` media, not `data:`. */
    function blobUrlOf(embed) {
      try {
        var bin = host.atob(embed.data)
        var bytes = new Uint8Array(bin.length)
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
        var blob = new host.Blob([bytes], { type: embed.mime || 'application/octet-stream' })
        return host.URL.createObjectURL(blob)
      } catch {
        return ''
      }
    }

    /** The embedded content itself: text, Markdown, an image or a player. */
    function embedBody(embed, path) {
      if (embed.text !== undefined) {
        if (/\.md$/i.test(path)) {
          var md = make('div', 'proc-artifact-view-body proc-embed-markdown')
          appendMarkdown(md, embed.text, true)
          return md
        }
        return make(
          'pre',
          'proc-artifact-view-body',
          embed.text === '' ? '(empty file)' : embed.text,
        )
      }
      if (embed.data !== undefined && embed.kind === 'image') {
        var img = make('img', 'proc-embed-image')
        img.setAttribute('alt', path)
        img.setAttribute('src', 'data:' + embed.mime + ';base64,' + embed.data)
        return img
      }
      if (embed.data !== undefined && (embed.kind === 'audio' || embed.kind === 'video')) {
        var player = make(embed.kind, 'proc-embed-media')
        player.setAttribute('controls', '')
        var url = blobUrlOf(embed)
        if (url) player.setAttribute('src', url)
        return player
      }
      return make(
        'div',
        'proc-artifact-remote',
        embed.omitted === 'too-large' || embed.omitted === 'budget'
          ? "Too large to travel in this console: available on the domain owner's machine."
          : "Available on the domain owner's machine.",
      )
    }

    /** Shows the file's content in a modal dialog: it reads, it never writes. */
    function showArtifact(def, path, embed) {
      var panel = container.querySelector('.proc-artifact-view')
      if (!panel) {
        panel = make('dialog', 'proc-artifact-view')
        root.appendChild(panel)
      }
      panel.innerHTML = ''
      var head = make('div', 'proc-artifact-view-head')
      head.appendChild(make('span', 'proc-artifact-view-title', (def && def.name) || path))
      head.appendChild(
        button('proc-artifact-view-close', 'Close', function () {
          if (typeof panel.close === 'function' && panel.open) panel.close()
          panel.remove()
        }),
      )
      panel.appendChild(head)
      panel.appendChild(make('div', 'proc-artifact-view-path', path))
      panel.appendChild(embedBody(embed || { kind: 'text', text: '' }, path))
      if (typeof panel.showModal === 'function' && !panel.open) panel.showModal()
      if (panel.scrollIntoView) {
        try {
          panel.scrollIntoView({ block: 'nearest' })
        } catch {
          /* jsdom */
        }
      }
    }

    /**
     * A labeled row of artifact chips. A step with no artifacts prints nothing, so the card
     * never shows an empty "Inputs:" line that reads like a missing value.
     */
    function renderArtifactRow(hostEl, label, slugs) {
      if (!Array.isArray(slugs) || !slugs.length) return
      var row = make('div', 'proc-artifact-row')
      row.setAttribute('data-proc-artifact-row', label.toLowerCase())
      row.appendChild(make('div', 'proc-artifact-row-label', label))
      var list = make('div', 'proc-artifact-list')
      slugs.forEach(function (slug) {
        list.appendChild(artifactChip(slug))
      })
      row.appendChild(list)
      hostEl.appendChild(row)
    }

    /** What the person reviews, shown in the card: the step's inputs that travel inline. */
    function renderReviewMaterial(card, step) {
      var slugs = Array.isArray(step.inputs) ? step.inputs : []
      slugs.forEach(function (slug) {
        var embed = embedOf(slug)
        if (!embed) return
        var def = active.graph.artifacts[slug] || {}
        var box = make('details', 'proc-embed')
        box.setAttribute('data-proc-embed', slug)
        if (embed.text !== undefined || embed.data !== undefined) box.setAttribute('open', '')
        box.appendChild(
          make('summary', 'proc-embed-title', (def.name || slug) + ' · ' + embed.path),
        )
        box.appendChild(embedBody(embed, embed.path))
        card.appendChild(box)
      })
    }

    /** Command and similar technical facts: collapsed, for whoever needs them. */
    function detailsBox(cls) {
      var d = make('details', 'proc-details' + (cls ? ' ' + cls : ''))
      d.appendChild(make('summary', 'proc-details-summary', 'Details'))
      return d
    }

    function renderStepCard(hostEl) {
      var graph = active.graph
      var state = viewState()
      if (activeRun && !selectedStep && state && TERMINAL_RUN[state.status]) {
        renderRunSummary(hostEl, state)
        return
      }
      var slug =
        selectedStep || (state && state.currentStep) || graph.start || Object.keys(graph.steps)[0]
      if (!slug || !graph.steps[slug]) {
        hostEl.appendChild(make('div', 'empty-state', 'No steps in this procedure.'))
        return
      }
      var step = graph.steps[slug]
      var status = stepStatus(slug)
      var badge = make(
        'span',
        'step-state-badge state-' + status,
        status === 'definition' ? 'Definition' : status,
      )
      var card = stepSheetCard(slug, badge)
      var viaSheet = !!card
      if (!card) card = stepPlainCard(slug, step, badge)
      card.setAttribute('data-step', slug)
      renderStepRun(card, slug, step, state, viaSheet)
      hostEl.appendChild(card)
    }

    /**
     * The open step as its Work element card, the way every surface opens an element: the
     * bluepriNNt's Step sheet leads and the element's fields are the Generic tab. Null when
     * the page has no sheet for Work (or no UI kit): the view then draws its plain card.
     */
    function stepSheetCard(slug, badge) {
      var UI = GLOBAL.nnUI
      var el = elementOf(slug)
      if (!el || !UI || typeof UI.ElementCard !== 'function') return null
      if (!runtime || typeof runtime.elementSheetMount !== 'function') return null
      // The sheet reads the run's slot values from its own viewData entry.
      var viewData = {}
      viewData[STEP_SHEET_ID] = { values: values() }
      var sheet = runtime.elementSheetMount(document, el, null, {
        payload: { schema: schema, model: model, viewData: viewData },
      })
      if (!sheet) return null
      var fields = el.fields && typeof el.fields === 'object' ? el.fields : {}
      var card = UI.ElementCard(
        {
          id: el.id,
          name: el.name,
          conceptId: el.concept,
          description: el.description,
          fields: Object.keys(fields).map(function (k) {
            return { name: k, value: fields[k] }
          }),
          relations: el.relations || [],
          citations: el.citations,
        },
        {
          doc: document,
          modelId: el.modelId || meta.modelId || '',
          collapsible: false,
          open: true,
          head: [badge],
          sheet: sheet,
        },
      )
      card.classList.add('exec-step-card')
      return card
    }

    /** The plain card: the same definition, on a page with no Step sheet to draw it. */
    function stepPlainCard(slug, step, badge) {
      var card = make('article', 'exec-step-card nn-card')
      card.setAttribute('data-nn-component', 'element-card')
      var el = elementOf(slug)
      var drawn = renderStepDefinition({
        doc: document,
        step: step,
        steps: stepsOf(active),
        artifacts: active.graph.artifacts || {},
        file: active.file,
        matrices: matrices,
        model: model,
        description: el && el.description,
        values: values(),
        prose: prose,
        artifactRow: renderArtifactRow,
      })
      drawn.head.appendChild(badge)
      card.appendChild(drawn.node)
      return card
    }

    /**
     * What the run adds to the open step, below its definition and never inside a sheet tab:
     * a tab switch never hides the answer. `liveArtifacts` adds the run's artifact chips when
     * the definition above drew only their names (the sheet).
     */
    function renderStepRun(card, slug, step, state, liveArtifacts) {
      var st = state ? state.steps[slug] : null
      var status = stepStatus(slug)
      var running = activeRun && state && !TERMINAL_RUN[state.status]
      // The step the person's unsent answer led to: the export itself is still at the previous one.
      var previewOnly =
        running &&
        !!activeRun.state &&
        slug === state.currentStep &&
        slug !== activeRun.state.currentStep
      var run = make('div', 'exec-step-run')
      if (
        !previewOnly &&
        isSystemStep(step) &&
        running &&
        status !== 'done' &&
        status !== 'off_path'
      ) {
        var note = make('div', 'proc-system-note', SYSTEM_STEP_NOTE + (store ? SYSTEM_STEP_SEND_NOTE : ''))
        note.setAttribute('data-proc-system-note', '')
        run.appendChild(note)
      }
      if (activeRun) renderReviewMaterial(run, step)

      var facts = make('div', 'exec-step-facts')
      function fact(label, value, hostFacts) {
        if (value === undefined || value === null || value === '') return
        ;(hostFacts || facts).appendChild(make('div', 'exec-step-fact', label + ': ' + value))
      }
      if (activeRun && liveArtifacts) {
        renderArtifactRow(facts, 'Inputs', step.inputs)
        renderArtifactRow(facts, 'Outputs', step.outputs)
      }
      if (st) {
        fact('Waiting on', st.waitingOn)
        fact('Failure', st.failure)
        if (st.outcome || st.next)
          fact('Outcome', (st.outcome || '—') + (st.next ? ' → ' + stepName(st.next) : ''))
      }
      if (facts.children.length) run.appendChild(facts)

      if (activeRun) renderDecided(run, slug)
      if (activeRun && slug === (activeRun.state && activeRun.state.currentStep)) {
        renderActions(run, activeRun.state)
      } else if (previewOnly) {
        renderPreviewHandoff(run)
      }
      renderRequestBox(run, slug)
      renderCall(run, step)
      if (st && st.attempt) {
        var details = detailsBox()
        fact('Attempt', String(st.attempt), details)
        run.appendChild(details)
      }
      if (run.children.length) card.appendChild(run)
    }

    /**
     * What a step reached only through the person's unsent answers shows instead of actions:
     * nothing here can be completed until the Runner has recorded the answer before it.
     * Sending lives solely in the header control; this view carries no second send button.
     */
    function renderPreviewHandoff(card) {
      var handoff = make('div', 'proc-actions proc-preview-handoff')
      handoff.setAttribute('data-proc-preview-handoff', '')
      handoff.appendChild(make('strong', null, 'Next action: copy your changes'))
      handoff.appendChild(
        make(
          'p',
          null,
          'Your human task is complete. Copy your changes and paste them into your AI agent, or give the saved console file to the people responsible for this domain before the agent or processor continues. Preview only: the Runner has not confirmed the previous answer, so there is nothing to complete on this step yet.',
        ),
      )
      var lead = 'Your human task is complete.'
      var reviewLink = make('a', 'proc-action proc-preview-send-link', 'Review changes')
      reviewLink.href = '#send-changes'
      reviewLink.setAttribute('data-proc-preview-send-link', '')
      reviewLink.setAttribute('aria-haspopup', 'dialog')
      reviewLink.addEventListener('click', function (event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        openSendHandoff(card.ownerDocument, host, { lead: lead })
      })
      handoff.appendChild(reviewLink)
      var sendButton = make('button', 'proc-action proc-preview-send-button', 'Copy changes')
      sendButton.type = 'button'
      sendButton.setAttribute('data-proc-preview-send-button', '')
      sendButton.setAttribute('aria-haspopup', 'dialog')
      sendButton.addEventListener('click', function () {
        openSendHandoff(card.ownerDocument, host, { lead: lead })
      })
      handoff.appendChild(sendButton)
      card.appendChild(handoff)
    }

    /** "Decided: approve · not sent yet", with Undo, on a step the person answered. */
    function renderDecided(card, slug) {
      var mine = draftRequestsOf(activeRun).filter(function (r) {
        return r.step === slug
      })
      mine.forEach(function (r) {
        var box = make('div', 'proc-decided')
        box.setAttribute('data-proc-decided', r.action)
        var what =
          r.action === 'complete'
            ? r.outcome
              ? 'Decided: ' + r.outcome
              : 'Marked as done'
            : r.action === 'fail'
              ? 'Failed: ' + (r.value || '')
              : r.action === 'wait'
                ? 'Waiting on: ' + (r.value || '')
                : 'Asked to start'
        box.appendChild(make('span', 'proc-decided-what', what))
        box.appendChild(make('span', 'proc-decided-state', 'not sent yet'))
        if (r.action === 'complete' && r.value)
          box.appendChild(make('span', 'proc-decided-reason', r.value))
        box.appendChild(
          button(
            'proc-undo',
            'Undo',
            function () {
              removeDraft(r.draftId)
            },
            { 'data-proc-undo': r.draftId || '' },
          ),
        )
        card.appendChild(box)
      })
    }

    /**
     * The request a person made on this step, and what became of it. A step with no request
     * prints nothing. The badge is the answer the runner gave: pending means nobody consumed
     * it, done means the action landed, stale and rejected carry the reason.
     */
    function renderRequestBox(card, slug) {
      var mine = requestsOf(activeRun).filter(function (r) {
        return r.step === slug
      })
      if (!mine.length) return
      var box = make('div', 'proc-request-box')
      box.setAttribute('data-proc-request', slug)
      mine.forEach(function (r) {
        var row = make('div', 'proc-request')
        row.setAttribute('data-proc-request-status', r.status)
        var head = make('div', 'proc-request-head')
        head.appendChild(make('span', 'proc-request-action', r.action))
        head.appendChild(make('span', 'proc-request-status status-' + r.status, r.status))
        row.appendChild(head)
        var bits = []
        if (r.value) bits.push(r.value)
        if (r.outcome) bits.push('outcome ' + r.outcome)
        if (r.baseSeq !== undefined) bits.push('seq ' + r.baseSeq)
        if (r.reason) bits.push(r.reason)
        if (bits.length) row.appendChild(make('div', 'proc-request-detail', bits.join(' · ')))
        box.appendChild(row)
      })
      card.appendChild(box)
    }

    // ---- Call steps: a step that runs another procedure ----
    /** The exported procedure a `call` names: a document file name of the caller's folder. */
    // A call names the called document's Procedure slug, resolved in the caller's folder.
    function entryForCall(target, callerEntry) {
      return procedureEntryForCall(entries, target, (callerEntry || active || {}).file)
    }

    function renderCall(card, step) {
      if (!step.call) return
      var box = make('div', 'exec-step-call')
      box.setAttribute('data-proc-call', step.call)
      box.appendChild(make('span', 'exec-step-call-label', 'Calls: '))
      var slot = /^\{([^{}]+)\}$/.exec(step.call)
      var target = slot ? null : entryForCall(step.call)
      if (target) {
        box.appendChild(
          button(
            'exec-step-call-link',
            target.title || target.file,
            function () {
              rememberFollowedCall(target.file, activeRun && activeRun.id, step.slug)
              selectEntry(target)
              render()
            },
            { 'data-proc-call-target': target.file },
          ),
        )
      } else {
        box.appendChild(make('span', 'exec-step-call-target', slot ? slot[1] : step.call))
      }
      card.appendChild(box)
    }

    // ---- Closed run: what came out of it ----
    function runDates(run) {
      var stamps = []
      var steps = (run.model && run.model.steps) || {}
      Object.keys(steps).forEach(function (s) {
        if (steps[s] && steps[s].claimedAt) stamps.push(String(steps[s].claimedAt))
      })
      stamps.sort()
      return stamps.length ? { first: stamps[0], last: stamps[stamps.length - 1] } : null
    }

    function dateText(iso) {
      var d = new Date(iso)
      if (isNaN(d.getTime())) return String(iso)
      return d
        .toISOString()
        .replace('T', ' ')
        .replace(/:\d\d\.\d+Z$|:\d\dZ$/, ' UTC')
    }

    function renderRunSummary(hostEl, state) {
      var card = make('article', 'exec-step-card nn-card proc-run-summary')
      card.setAttribute('data-proc-run-summary', state.status)
      var head = make('div', 'exec-step-head')
      head.appendChild(
        make('span', 'step-state-badge state-' + state.status, labelOfToken(state.status)),
      )
      card.appendChild(head)
      card.appendChild(make('h2', 'exec-step-title', 'Run ' + activeRun.id + ' · ' + state.status))
      var facts = make('div', 'exec-step-facts')
      var decisions = state.path
        .map(function (slug) {
          var row = state.steps[slug]
          return row && row.outcome ? stepName(slug) + ': ' + row.outcome : ''
        })
        .filter(Boolean)
      if (decisions.length)
        facts.appendChild(
          make(
            'div',
            'exec-step-fact proc-summary-decisions',
            'Decisions: ' + decisions.join(' · '),
          ),
        )
      facts.appendChild(
        make('div', 'exec-step-fact', 'Path: ' + state.path.map(stepName).join(' → ')),
      )
      var params = slotValuesOf(activeRun)
      var keys = Object.keys(params).filter(function (k) {
        return k !== 'run'
      })
      if (keys.length)
        facts.appendChild(
          make(
            'div',
            'exec-step-fact',
            'Values: ' +
              keys
                .map(function (k) {
                  return k + ' = ' + params[k]
                })
                .join(', '),
          ),
        )
      var dates = runDates(activeRun)
      if (dates) {
        facts.appendChild(make('div', 'exec-step-fact', 'Started: ' + dateText(dates.first)))
        facts.appendChild(make('div', 'exec-step-fact', 'Last step: ' + dateText(dates.last)))
      }
      card.appendChild(facts)
      var produced = Object.keys(state.artifacts).filter(function (slug) {
        var a = state.artifacts[slug]
        return a && a.status !== 'expected' && a.status !== 'not_required'
      })
      renderArtifactRow(card, 'Artifacts', produced)
      hostEl.appendChild(card)
      if (state.status === 'completed' && store) renderHandoff(hostEl)
    }

    // ---- Final handoff of a completed run (a DRAFT, like every answer) ----
    var HANDOFF_CHOICES = [
      ['administrator', 'Send to the administrator'],
      ['agent', 'Register with the agent'],
    ]

    function handoffDraftOf(run) {
      return (
        allDrafts().filter(function (d) {
          return d && d.kind === 'run_handoff' && d.run === run.id
        })[0] || null
      )
    }

    /** The ready-to-paste prompt for the person's AI agent. It says only what import_console does. */
    function handoffAgentPrompt(runId) {
      return [
        'Import the cogNNitive console I saved, with the import_console MCP tool and apply set to true, so the final handoff of run "' +
          runId +
          '" is registered.',
        'The saved console HTML file is at: (write the path of the saved file here)',
        'It carries one draft: { "kind": "run_handoff", "run": "' +
          runId +
          '", "choice": "agent" } (Register with the agent).',
        'import_console with apply records that choice once beside the run (runs/' +
          runId +
          '/handoff.json, which procedure_state shows as handoff). It adds nothing to the models of the domaiNN and does nothing else with the run.',
        'The outputs written in this run are private to it, under runs/' +
          runId +
          '/outputs/. After the choice is recorded, publish them where the procedure declares them (the location of each output artifact). If that folder holds nothing, there is nothing to publish.',
        'Then tell me what import_console returned for the handoff, including any refusal (for example RUN_NOT_COMPLETED or HANDOFF_CONFLICT). If it asks who signs the changes, ask me for my name.',
      ].join('\n\n')
    }

    var handoffDialog = null

    /**
     * Guidance for a handoff choice, in the console's own modal (a <dialog> with the kit's
     * nn-edit-modal classes). It explains what the person does next and writes nothing: the
     * choice itself is the `run_handoff` draft. Escape and Close dismiss it, and focus returns
     * to the handoff card the modal was opened from.
     */
    function openHandoffDialog(choice) {
      var entry = HANDOFF_CHOICES.filter(function (c) {
        return c[0] === choice
      })[0]
      if (!entry || !activeRun) return
      if (handoffDialog && handoffDialog.parentNode)
        handoffDialog.parentNode.removeChild(handoffDialog)
      var dialog = make('dialog', 'nn-edit-modal proc-handoff-dialog')
      handoffDialog = dialog
      dialog.setAttribute('data-proc-handoff-dialog', choice)
      dialog.setAttribute('role', 'dialog')
      dialog.setAttribute('aria-modal', 'true')
      dialog.setAttribute('aria-labelledby', 'proc-handoff-dialog-title')

      function restoreFocus() {
        var target =
          container.querySelector('[data-proc-handoff-open]') ||
          container.querySelector('[data-proc-handoff]')
        if (!target) return
        if (!/^(button|a|input)$/i.test(target.tagName)) target.setAttribute('tabindex', '-1')
        if (typeof target.focus === 'function') target.focus()
      }
      function dismiss() {
        if (!dialog.hasAttribute('open')) return
        if (typeof dialog.close === 'function') dialog.close()
        dialog.removeAttribute('open')
        restoreFocus()
      }
      dialog.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Escape') return
        ev.preventDefault()
        dismiss()
      })
      dialog.addEventListener('click', function (ev) {
        if (ev.target === dialog) dismiss()
      })
      // A native close (for example the browser's own Escape) still returns the focus.
      dialog.addEventListener('close', function () {
        if (dialog.hasAttribute('open')) return
        restoreFocus()
      })

      var head = make('div', 'nn-edit-modal-head')
      var title = make('h2', null, entry[1])
      title.id = 'proc-handoff-dialog-title'
      head.appendChild(title)
      var x = button('nn-edit-modal-close', '×', dismiss, { 'aria-label': 'Close dialog' })
      head.appendChild(x)
      dialog.appendChild(head)

      var bodyEl = make('div', 'nn-edit-modal-body proc-handoff-dialog-body')
      var copyBtn = null
      if (choice === 'administrator') {
        bodyEl.appendChild(
          make(
            'p',
            null,
            'Your choice is recorded as an answer in this console. Nothing has been sent yet. To hand this run to the administrator:',
          ),
        )
        var steps = make('ol', 'proc-handoff-steps')
        steps.appendChild(
          make(
            'li',
            null,
            'Press Copy in the top bar: it copies your answer and your choice and saves the console file.',
          ),
        )
        steps.appendChild(
          make(
            'li',
            null,
            'Send or share the saved HTML file with the cogNNitive administrator, by whatever means you use.',
          ),
        )
        bodyEl.appendChild(steps)
        bodyEl.appendChild(
          make(
            'p',
            'proc-hint',
            'When the administrator imports the saved file, your choice is recorded with the run. Nothing else is added to the domaiNN.',
          ),
        )
        bodyEl.appendChild(
          make(
            'p',
            'proc-hint',
            'The outputs written in this run stay private to it, under runs/' +
              activeRun.id +
              '/outputs/: they travel with the run to the administrator.',
          ),
        )
      } else {
        bodyEl.appendChild(
          make(
            'p',
            null,
            'Your choice is recorded as an answer in this console. Nothing has been sent yet. To register this run with your AI agent:',
          ),
        )
        var agentSteps = make('ol', 'proc-handoff-steps')
        agentSteps.appendChild(
          make(
            'li',
            null,
            'Press Copy in the top bar: it copies your answer and your choice and saves the console file.',
          ),
        )
        agentSteps.appendChild(
          make(
            'li',
            null,
            'Copy the prompt below and paste it to your AI agent, filling in where you saved the file.',
          ),
        )
        bodyEl.appendChild(agentSteps)
        var area = make('textarea', 'proc-handoff-prompt')
        area.value = handoffAgentPrompt(activeRun.id)
        area.readOnly = true
        area.setAttribute('rows', '10')
        area.setAttribute('aria-label', 'Prompt for the AI agent')
        area.setAttribute('data-proc-handoff-prompt', '')
        bodyEl.appendChild(area)
        var status = make('div', 'proc-hint')
        status.setAttribute('role', 'status')
        status.setAttribute('aria-live', 'polite')
        status.setAttribute('data-proc-handoff-status', '')
        bodyEl.appendChild(status)
        var selectToCopy = function () {
          area.focus()
          area.select()
          if (typeof area.setSelectionRange === 'function')
            area.setSelectionRange(0, area.value.length)
          var ok = false
          try {
            ok = typeof document.execCommand === 'function' && document.execCommand('copy') === true
          } catch (e) {
            ok = false
          }
          status.textContent = ok
            ? 'Copied to the clipboard.'
            : 'Select and copy: the prompt is selected, press Ctrl+C (Cmd+C on a Mac).'
        }
        copyBtn = button(
          'nn-edit-btn nn-edit-btn-save',
          'Copy prompt',
          function () {
            var win = document.defaultView || GLOBAL
            var clip = win.navigator && win.navigator.clipboard
            if (clip && typeof clip.writeText === 'function') {
              var pending
              try {
                pending = Promise.resolve(clip.writeText(area.value))
              } catch (e) {
                pending = Promise.reject(e)
              }
              pending.then(function () {
                status.textContent = 'Copied to the clipboard.'
              }, selectToCopy)
            } else {
              selectToCopy()
            }
          },
          { 'data-proc-handoff-copy': '' },
        )
      }
      dialog.appendChild(bodyEl)

      var actions = make('div', 'nn-edit-modal-actions')
      if (copyBtn) actions.appendChild(copyBtn)
      var rtHandoff = runtime && typeof runtime.copyPendingChangeset === 'function' ? runtime : null
      if (rtHandoff) {
        var handoffStatus = bodyEl.querySelector('[data-proc-handoff-status]')
        var say = function (msg) {
          if (handoffStatus) handoffStatus.textContent = msg
        }
        actions.appendChild(
          button(
            'nn-edit-btn nn-edit-btn-secondary',
            'Copy changeset',
            function () {
              var res = rtHandoff.copyPendingChangeset(document, undefined, { onStatus: say })
              if (res && typeof res.then === 'function') res.then(function () {}, function () {
                say('Copy failed. Select the text and press Ctrl+C.')
              })
            },
            { 'data-proc-handoff-copy-changeset': '' },
          ),
        )
        actions.appendChild(
          button(
            'nn-edit-btn nn-edit-btn-secondary',
            'Download .md',
            function () {
              var res = rtHandoff.downloadPendingChangeset(document, undefined, { onStatus: say })
              if (res && typeof res.then === 'function') res.then(function () {}, function () {
                say('Download failed.')
              })
            },
            { 'data-proc-handoff-download-changeset': '' },
          ),
        )
      }
      actions.appendChild(
        button('nn-edit-btn nn-edit-btn-cancel', 'Close', dismiss, {
          'data-proc-handoff-close': '',
        }),
      )
      dialog.appendChild(actions)

      ;(document.body || container).appendChild(dialog)
      try {
        if (typeof dialog.showModal === 'function') dialog.showModal()
        else dialog.setAttribute('open', 'open')
      } catch (e) {
        dialog.setAttribute('open', 'open')
      }
      var first = copyBtn || actions.lastChild
      if (first && typeof first.focus === 'function') first.focus()
    }

    /**
     * The run is complete: the person chooses what happens to its result. The choice is one
     * draft; nothing is written until the saved response is imported, and what is recorded is
     * the choice itself. Each choice also opens a modal that says what to do next (guidance
     * only: it writes nothing).
     */
    function renderHandoff(hostEl) {
      var box = make('section', 'exec-step-card nn-card proc-handoff')
      box.setAttribute('data-proc-handoff', activeRun.id)
      box.appendChild(make('h3', 'exec-step-title', 'Hand off this run'))
      var recorded = activeRun.handoff
      var draft = handoffDraftOf(activeRun)
      if (recorded) {
        // An import already recorded the choice: it is done, and it is never offered again.
        var done = HANDOFF_CHOICES.filter(function (c) {
          return c[0] === recorded.choice
        })[0]
        box.appendChild(
          make(
            'div',
            'exec-step-fact',
            'Handed off: ' +
              (done ? done[1] : recorded.choice) +
              ' (recorded by ' +
              recorded.by +
              ', ' +
              dateText(recorded.at) +
              ').',
          ),
        )
      } else if (draft) {
        var label = HANDOFF_CHOICES.filter(function (c) {
          return c[0] === draft.choice
        })[0]
        var chosen = make('div', 'exec-step-fact')
        chosen.appendChild(
          make(
            'span',
            null,
            'Your choice: ' + (label ? label[1] : draft.choice) + ' (not sent yet). ',
          ),
        )
        chosen.appendChild(
          button(
            'proc-undo',
            'Undo',
            function () {
              removeDraft(draft.id)
            },
            { 'data-proc-undo': draft.id || '' },
          ),
        )
        chosen.appendChild(
          button(
            'proc-response-secondary',
            'Show instructions',
            function () {
              openHandoffDialog(draft.choice)
            },
            {
              'data-proc-handoff-open': draft.choice,
              'aria-label': 'Show instructions for: ' + (label ? label[1] : draft.choice),
            },
          ),
        )
        box.appendChild(chosen)
        box.appendChild(make('div', 'proc-hint', 'Send to carry your choice with the rest of it.'))
      } else {
        box.appendChild(
          make(
            'div',
            'proc-hint',
            'This run is complete. Choose what happens with its result. Nothing is added to the domaiNN until you send and the owner of the domaiNN imports the file.',
          ),
        )
        var actions = make('div', 'proc-actions')
        HANDOFF_CHOICES.forEach(function (c) {
          actions.appendChild(
            button(
              'proc-action',
              c[1],
              function () {
                try {
                  store.propose({ kind: 'run_handoff', run: activeRun.id, choice: c[0] })
                } catch (e) {
                  savedNote =
                    'The console refused this choice: ' + String(e && e.message ? e.message : e)
                }
                render()
                if (handoffDraftOf(activeRun)) openHandoffDialog(c[0])
              },
              { 'data-proc-handoff-choice': c[0] },
            ),
          )
        })
        box.appendChild(actions)
      }
      hostEl.appendChild(box)
    }

    // ---- Actions a human may record (a DRAFT, never an apply) ----
    // This mirrors what `procedure_record` would accept for the step the fold points at.
    // It is a client-side guard only: it stops a draft that `apply_change` would reject.
    // `finish` and `cancel` are absent on purpose — closing a run needs `close_model`,
    // which a console draft cannot emit.
    var ACTION_LABEL = {
      start: 'Start this step',
      wait: 'Mark waiting',
      complete: 'Mark as done',
      fail: 'Fail step',
      pause: 'Pause run',
      resume: 'Resume run',
      rebase: 'Rebase onto current definition',
    }

    function allowedActionsOf(state, run) {
      if (!state || run.closed || TERMINAL_RUN[state.status]) return []
      if (state.drift) return ['rebase']
      if (state.paused) return ['resume']
      var out = []
      var current = state.currentStep
      if (current && stepsOf(active)[current]) {
        var status = state.steps[current] ? state.steps[current].status : 'pending'
        if (status === 'active' || status === 'waiting') {
          if (status === 'active') out.push('wait')
          out.push('complete', 'fail')
        }
        if (status !== 'active' && status !== 'waiting') out.push('start')
      }
      if (!state.paused) out.push('pause')
      return out
    }

    /** The next free request id on a run: never reuses one a draft or the run holds. */
    function nextRequestId(run) {
      var max = 0
      requestsOf(run)
        .concat(draftRequestsOf(run))
        .forEach(function (r) {
          var m = /^q-(\d+)$/.exec(String(r.id))
          if (m) max = Math.max(max, Number(m[1]))
        })
      return 'q-' + String(max + 1).padStart(3, '0')
    }

    /**
     * Records a `Step Request` for the runner to consume. This is a proposal, not a write to
     * the run: the row is intent, and only `procedure_record` acts on it. The `base_seq` pins
     * the state the person saw, so a request that arrives late is marked stale, not applied.
     */
    function runRequest(run, fields) {
      var name = nextRequestId(run)
      return store.propose({
        kind: 'new',
        knowledge_id: run.id,
        concept: 'Step Request',
        element: name,
        proposed: JSON.stringify(fields),
        element_slug: name,
      })
    }

    /** The outcome choices a branching step offers, one per guard that can be evaluated. */
    function outcomeChoices(state) {
      var targets = Array.isArray(state.allowedNext) ? state.allowedNext : []
      var choices = []
      targets.forEach(function (t) {
        if (!t.guard || t.guard.kind !== 'outcome') return
        choices.push({ outcome: t.guard.token, next: t.to, label: labelOfToken(t.guard.token) })
      })
      return choices
    }

    /** The run's write counter: the seq a request pins, 0 when the export carried none. */
    function runSeq() {
      if (activeRun && typeof activeRun.seq === 'number') return activeRun.seq
      if (activeRun && activeRun.model && typeof activeRun.model.seq === 'number')
        return activeRun.model.seq
      return 0
    }

    /**
     * Records the person's request. `startFirst` is for a manual step the Runner has not started
     * yet: the answer is then two requests saved together, the start and the completion, so
     * one response is enough. A refused completion takes its start back; nothing is left unsent.
     */
    function recordAction(action, state, errorEl, pickedOutcome, hostEl, startFirst) {
      actionError = ''
      if (errorEl) errorEl.textContent = ''
      var step = state.currentStep
      var fields = {
        status: 'pending',
        action: action,
        step: step,
        base_seq: runSeq(),
      }
      var field =
        hostEl && hostEl.querySelector ? hostEl.querySelector('[data-proc-request-value]') : null
      var given = field && field.value ? String(field.value).trim() : ''
      if (action === 'fail' || action === 'wait') {
        // The value the runner needs (who it waits on, why it failed) comes from the note
        // field. A missing one refuses the request instead of sending a blank one.
        if (!given) {
          if (errorEl)
            errorEl.textContent =
              action === 'wait'
                ? 'A waiting step names who or what it waits on: write it in the note.'
                : 'A failed step names why it failed: write it in the note.'
          if (field && field.focus) field.focus()
          return
        }
        fields.requested_value = given
      }
      if (action === 'complete') {
        var targets = Array.isArray(state.allowedNext) ? state.allowedNext : []
        if (targets.length > 1) {
          if (!pickedOutcome) {
            if (errorEl)
              errorEl.textContent =
                'This step branches: choose which branch the outcome takes before completing it.'
            return
          }
          var chosen = outcomeChoices(state).filter(function (c) {
            return c.outcome === pickedOutcome
          })[0]
          if (!chosen) {
            if (errorEl)
              errorEl.textContent =
                '"' + pickedOutcome + '" does not select a known branch of this step.'
            return
          }
          fields.requested_outcome = chosen.outcome
        }
        // The note travels with the decision: it stays on the request row as its reason.
        if (given) fields.requested_value = given
        // The template's fields the person filled travel with the completion, so the runner
        // records them as the run inputs the next step reads.
        var captured =
          hostEl && hostEl.querySelectorAll
            ? Array.prototype.slice.call(
                hostEl.querySelectorAll('[data-proc-capture-field]'),
              )
            : []
        if (captured.length) {
          var missing = captured.filter(function (f) {
            return !String(f.value || '').trim()
          })
          if (missing.length) {
            if (errorEl)
              errorEl.textContent =
                'Fill every template field before completing: ' +
                missing
                  .map(function (f) {
                    return f.getAttribute('data-proc-capture-field')
                  })
                  .join(', ') +
                '.'
            return
          }
          fields.requested_inputs = JSON.stringify(
            captured.reduce(function (acc, f) {
              acc[f.getAttribute('data-proc-capture-field')] = f.value
              return acc
            }, {}),
          )
        }
        // The deliverables travel on the completion only, never on its start.
        var outs = requestedOutputsOf(state, step)
        if (outs.error) {
          if (errorEl) errorEl.textContent = outs.error
          return
        }
        if (outs.value) fields.requested_outputs = outs.value
      }
      var saved, startDraft
      try {
        if (startFirst) {
          startDraft = runRequest(activeRun, {
            status: 'pending',
            action: 'start',
            step: step,
            base_seq: fields.base_seq,
          })
        }
        saved = runRequest(activeRun, fields)
        if (!saved && startDraft) store.remove(startDraft.id)
      } catch (err) {
        if (startDraft) store.remove(startDraft.id)
        // The console refuses the proposal (a read-only export, a malformed draft). Say
        // so here: an exception thrown under a click is invisible otherwise, and the
        // person is left wondering why nothing happened.
        actionError =
          'The console refused this request: ' + String(err && err.message ? err.message : err)
        if (errorEl) errorEl.textContent = actionError
        return
      }
      if (!saved) {
        actionError = 'The console did not accept this request.'
        if (errorEl) errorEl.textContent = actionError
        return
      }
      var edges = Array.isArray(state.allowedNext) ? state.allowedNext : []
      var edge = pickedOutcome
        ? edges.filter(function (candidate) {
            return candidate.guard && candidate.guard.kind === 'outcome' && candidate.guard.token === pickedOutcome
          })[0]
        : edges.length === 1 ? edges[0] : null
      var next = edge && stepsOf(active)[edge.to]
      // The person's turn ends when the run moves to an agent or processor, and when their step
      // closes the walk: either way the agent continues only once the changes are sent.
      var handoff =
        action === 'complete' &&
        isHumanStep(stepsOf(active)[step]) &&
        (!edges.length || (next && isSystemStep(next)))
      selectedStep = null
      savedNote = null
      render()
      if (handoff)
        openSendHandoff(
          document,
          host,
          store && typeof store.drafts === 'function' ? { drafts: store.drafts() } : undefined,
        )
    }

    // ---- Capture: the template fields a run asks its person for ----
    /**
     * The capture form of a template run. The exporter puts `template` and `instance` on the
     * run (captureTemplateOf); `captureFields` turns them into the list of fields to ask for.
     * Each rendered input is one field of the instance element, and the typed value travels
     * on the completion as `requested_value` so the runner records it as the run input.
     */
    function renderCaptureFields(box, state, run) {
      var plan = captureFields(run)
      if (!plan || !plan.filter.length) return
      var form = make('div', 'proc-capture-form')
      form.setAttribute('data-proc-capture-fields', plan.element)
      form.appendChild(make('div', 'proc-actions-title', 'Template fields'))
      plan.filter.forEach(function (name) {
        var row = make('label', 'proc-capture-row')
        row.setAttribute('data-proc-capture-row', name)
        row.appendChild(make('span', 'proc-capture-label', name))
        var input = make('input', 'proc-capture-input')
        input.type = 'text'
        input.setAttribute('data-proc-capture-field', name)
        input.setAttribute('aria-label', name)
        var rowValues = (run.model && run.model.inputs) || {}
        var slug = name
          .replace(/[^A-Za-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .toLowerCase()
        if (rowValues[slug] && rowValues[slug].value) input.value = rowValues[slug].value
        row.appendChild(input)
        form.appendChild(row)
      })
      box.appendChild(form)
    }

    // ---- Private run outputs: the deliverable a person writes for their step ----
    // The completion carries it as `requested_outputs` (runs spec): the runner stores it
    // under runs/<run>/outputs/ and validates it. Only `file` outputs can travel this way.
    var OUTPUT_MAX_BYTES = 256 * 1024

    function utf8Length(text) {
      var s = String(text)
      var n = 0
      for (var i = 0; i < s.length; i++) {
        var c = s.charCodeAt(i)
        if (c < 0x80) n += 1
        else if (c < 0x800) n += 2
        else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
          n += 4
          i++
        } else n += 3
      }
      return n
    }

    function outputDefOf(slug) {
      var defs = (active.graph && active.graph.artifacts) || {}
      return defs[slug] || null
    }

    function outputLabelOf(slug) {
      var def = outputDefOf(slug)
      return (def && def.name) || slug
    }

    /** The declared file outputs of a step that this step has not validated yet. */
    function pendingOutputsOf(state, slug) {
      var step = stepsOf(active)[slug]
      var rows = (state && state.artifacts) || {}
      return ((step && step.outputs) || []).filter(function (a) {
        var def = outputDefOf(a)
        if (!def || (def.kind && def.kind !== 'file')) return false
        var row = rows[a]
        return !(row && row.status === 'validated' && row.step === slug)
      })
    }

    function outputKey(step, artifact) {
      return [activeRun ? activeRun.id : '', step, artifact].join('\u0000')
    }

    function outputDraftOf(step, artifact) {
      return outputDrafts[outputKey(step, artifact)] || { text: '', name: '' }
    }

    function setOutputDraft(step, artifact, patch) {
      var key = outputKey(step, artifact)
      var cur = outputDrafts[key] || { text: '', name: '' }
      outputDrafts[key] = {
        text: patch.text !== undefined ? patch.text : cur.text,
        name: patch.name !== undefined ? patch.name : cur.name,
      }
    }

    /** The required outputs of the step still empty: they block the completion. */
    function missingOutputsOf(state, step) {
      return pendingOutputsOf(state, step).filter(function (a) {
        var def = outputDefOf(a)
        return def.required !== false && !outputDraftOf(step, a).text.trim()
      })
    }

    /**
     * The `requested_outputs` value of a completion: the one-line JSON of the non-empty
     * outputs, or an error that refuses the request. No output written means no field.
     */
    function requestedOutputsOf(state, step) {
      var missing = missingOutputsOf(state, step)
      if (missing.length) {
        return {
          error:
            'Write or load the required deliverable before completing: ' +
            missing.map(outputLabelOf).join(', ') +
            '.',
        }
      }
      var map = {}
      var any = false
      var tooBig = []
      pendingOutputsOf(state, step).forEach(function (a) {
        var draft = outputDraftOf(step, a)
        if (!draft.text.trim()) return
        if (utf8Length(draft.text) > OUTPUT_MAX_BYTES) tooBig.push(outputLabelOf(a))
        var entry = {}
        var name = draft.name.trim()
        if (name) entry.name = name
        entry.text = draft.text
        map[a] = entry
        any = true
      })
      if (tooBig.length) {
        return {
          error:
            'A deliverable is larger than 256 KiB and cannot be sent from the console: ' +
            tooBig.join(', ') +
            '. Shorten it, or ask your agent to record it.',
        }
      }
      return { value: any ? JSON.stringify(map) : null }
    }

    /**
     * One editor per output the step still has to produce: the text, a text file to load it
     * from, and an optional file name. What is typed lives in `outputDrafts`; `onChange` lets
     * the caller enable the completion once every required output has text.
     */
    function renderOutputEditors(hostEl, state, step, errorEl, onChange) {
      pendingOutputsOf(state, step).forEach(function (a) {
        var def = outputDefOf(a)
        var draft = outputDraftOf(step, a)
        var label = outputLabelOf(a)
        var box = make('div', 'proc-output proc-start-field')
        box.setAttribute('data-proc-output-box', a)
        box.appendChild(
          make(
            'div',
            'proc-start-label',
            'Your deliverable: ' + label + (def.required === false ? ' (optional)' : ''),
          ),
        )
        var area = make('textarea', 'proc-action-value proc-output-text')
        area.setAttribute('rows', '6')
        area.setAttribute('data-proc-output', a)
        area.setAttribute('aria-label', 'Your deliverable: ' + label)
        area.setAttribute('placeholder', 'Write the deliverable here, or load a text file.')
        area.value = draft.text
        area.addEventListener('input', function () {
          setOutputDraft(step, a, { text: area.value })
          onChange()
        })
        box.appendChild(area)

        var row = make('div', 'proc-output-file-row')
        var pickLabel = make('label', 'proc-output-file')
        pickLabel.appendChild(make('span', null, 'Load a text file '))
        var picker = make('input')
        picker.type = 'file'
        picker.setAttribute('accept', '.md,.txt,.csv,.json,.yaml,.yml,text/*')
        picker.setAttribute('data-proc-output-file', a)
        pickLabel.appendChild(picker)
        row.appendChild(pickLabel)
        var nameInput = make('input', 'proc-action-value proc-output-name')
        nameInput.type = 'text'
        nameInput.value = draft.name
        nameInput.setAttribute('data-proc-output-name', a)
        nameInput.setAttribute('aria-label', 'File name (optional) for ' + label)
        nameInput.setAttribute('placeholder', 'File name (optional), for example ' + a + '.md')
        nameInput.addEventListener('input', function () {
          setOutputDraft(step, a, { name: nameInput.value })
        })
        row.appendChild(nameInput)
        box.appendChild(row)

        picker.addEventListener('change', function () {
          var file = picker.files && picker.files[0]
          if (!file) return
          if (typeof file.size === 'number' && file.size > OUTPUT_MAX_BYTES) {
            if (errorEl)
              errorEl.textContent =
                'The file "' +
                file.name +
                '" is larger than 256 KiB and cannot be sent from the console.'
            return
          }
          var win = document.defaultView || GLOBAL
          var Reader = win && win.FileReader
          if (typeof Reader !== 'function') {
            if (errorEl)
              errorEl.textContent =
                'This browser cannot read the file here: paste its text instead.'
            return
          }
          var reader = new Reader()
          reader.onload = function () {
            var text = String(reader.result || '')
            area.value = text
            nameInput.value = file.name || ''
            setOutputDraft(step, a, { text: text, name: nameInput.value })
            if (errorEl) errorEl.textContent = ''
            onChange()
          }
          reader.onerror = function () {
            if (errorEl) errorEl.textContent = 'The file "' + file.name + '" could not be read.'
          }
          reader.readAsText(file)
        })
        hostEl.appendChild(box)
      })
    }

    function renderActions(hostEl, state) {
      if (!store) return
      var list = allowedActionsOf(state, activeRun)
      if (!list.length) return
      var box = make('div', 'proc-actions')
      var err = make('div', 'proc-action-error', actionError)

      // A step a person already asked about shows the ask: a second request on the same step
      // would be a second intent for one decision. An unsent answer is shown (and undone) by
      // the "Decided" line above; a recorded one waits for the agent.
      var waiting = state.currentStep ? pendingRequestFor(activeRun, state.currentStep) : null
      if (waiting) {
        var msg = waiting.isDraft
          ? 'Your answer on this step is not sent yet. Press Copy in the top bar to hand it to your AI agent.'
          : 'Waiting for the agent: a "' +
            waiting.action +
            '" request on this step is pending. It acts on procedure_record.'
        var note = make('div', 'proc-action-waiting', msg)
        note.setAttribute('data-proc-waiting', waiting.action)
        box.appendChild(note)
        hostEl.appendChild(box)
        return
      }

      // Only the actions a request can carry: the queue never closes a run.
      // A manual step (`executor: human`) allows a person to ask for `start`.
      var stepDef = state.currentStep ? stepsOf(active)[state.currentStep] : null
      var isManual = isHumanStep(stepDef)
      var askable = list.filter(function (a) {
        if (a === 'start') return isManual
        return a === 'wait' || a === 'complete' || a === 'fail'
      })
      if (!askable.length || isSystemStep(stepDef)) {
        var hint = make('details', 'proc-agent-hint')
        hint.setAttribute('data-proc-agent-hint', '')
        hint.appendChild(make('summary', null, AGENT_INSTRUCTION_SUMMARY))
        var instruction = agentInstruction(state)
        var pre = make('pre', 'proc-agent-hint-text', instruction)
        hint.appendChild(pre)
        hint.appendChild(
          button('proc-copy', 'Copy', function () {
            copyText(instruction)
          }),
        )
        box.appendChild(hint)
        hostEl.appendChild(box)
        return
      }
      box.appendChild(make('div', 'proc-actions-title', 'Your answer'))

      var targets = Array.isArray(state.allowedNext) ? state.allowedNext : []
      // A manual step not started yet is answered in one go: the start travels with the answer.
      var startFirst =
        askable.indexOf('start') !== -1 &&
        (outcomeChoices(state).length > 1 ||
          ((!stepDef.stepType || stepDef.stepType === 'task' || stepDef.stepType === 'decision') &&
            targets.length <= 1))
      var completes = startFirst || askable.indexOf('complete') !== -1
      var choices = completes ? outcomeChoices(state) : []
      // The completion waits for every required deliverable: these buttons stay disabled
      // until each one has text, and the hint names what is missing.
      var gated = []
      var outputHint = make('div', 'proc-hint proc-output-hint')
      outputHint.setAttribute('data-proc-output-hint', '')
      outputHint.setAttribute('aria-live', 'polite')
      var syncOutputs = function () {
        var missing = missingOutputsOf(state, state.currentStep)
        gated.forEach(function (b) {
          b.disabled = missing.length > 0
        })
        outputHint.textContent = missing.length
          ? 'Write or load the required deliverable before completing: ' +
            missing.map(outputLabelOf).join(', ') +
            '.'
          : ''
      }
      if (completes && pendingOutputsOf(state, state.currentStep).length) {
        renderOutputEditors(box, state, state.currentStep, err, syncOutputs)
        box.appendChild(outputHint)
      }
      // A run that renders a template collects its instance fields here: the step the
      // procedure calls "capture" is where the person fills what the template substitutes.
      if (completes) renderCaptureFields(box, state, activeRun)
      var primary = make('div', 'proc-branches')
      if (choices.length > 1) {
        // One primary button per branch: the person answers the question in one click.
        choices.forEach(function (c) {
          var b = button(
            'proc-action proc-branch-choice',
            c.label,
            function () {
              recordAction('complete', state, err, c.outcome, box, startFirst)
            },
            { 'data-proc-action': 'complete', 'data-proc-outcome': c.outcome },
          )
          b.setAttribute('title', c.label + ' → ' + stepName(c.next))
          gated.push(b)
          primary.appendChild(b)
        })
      } else if (completes && targets.length <= 1) {
        var done = button(
          'proc-action proc-branch-choice',
          ACTION_LABEL.complete,
          function () {
            recordAction('complete', state, err, '', box, startFirst)
          },
          { 'data-proc-action': 'complete' },
        )
        gated.push(done)
        primary.appendChild(done)
      }
      syncOutputs()
      if (!startFirst && askable.indexOf('start') !== -1) {
        primary.appendChild(
          button(
            'proc-action proc-branch-choice',
            ACTION_LABEL.start,
            function () {
              recordAction('start', state, err, '', box)
            },
            { 'data-proc-action': 'start' },
          ),
        )
      }
      if (primary.children.length) box.appendChild(primary)

      if (askable.indexOf('wait') !== -1 || askable.indexOf('fail') !== -1 || choices.length) {
        var valueField = make('textarea', 'proc-action-value')
        valueField.setAttribute('rows', '2')
        valueField.setAttribute('data-proc-request-value', '')
        valueField.setAttribute('data-proc-reason', '')
        valueField.setAttribute('aria-label', 'Note')
        valueField.setAttribute(
          'placeholder',
          'Add a note (optional; required to fail or to mark waiting)',
        )
        box.appendChild(valueField)
      }

      var secondary = make('div', 'proc-actions-secondary')
      ;['wait', 'fail'].forEach(function (action) {
        if (askable.indexOf(action) === -1) return
        secondary.appendChild(
          button(
            'proc-action proc-action-secondary',
            ACTION_LABEL[action],
            function () {
              recordAction(action, state, err, '', box)
            },
            { 'data-proc-action': action },
          ),
        )
      })
      if (secondary.children.length) box.appendChild(secondary)
      box.appendChild(err)
      hostEl.appendChild(box)
    }

    function copyText(text) {
      try {
        var nav = host.navigator
        if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
          var p = nav.clipboard.writeText(text)
          if (p && typeof p.catch === 'function') p.catch(function () {})
        }
      } catch {
        /* the instruction stays visible to copy by hand */
      }
    }

    /** The runner call that records the next fact of this run, for the domain owner's agent. */
    function agentInstruction(state) {
      var ref = JSON.stringify({ run: activeRun.id })
      return (
        'Next action (agent): procedure_state ' +
        ref +
        ' lists the allowed actions; procedure_record ' +
        ref.slice(0, -1) +
        ', "action": …} records ' +
        (state.drift
          ? 'the rebase onto the new definition.'
          : state.currentStep
            ? 'the next fact of step ' + stepName(state.currentStep) + '.'
            : 'the terminal event.')
      )
    }

    // ---- Run panel ----
    function renderRunPanel(hostEl, headShown) {
      var col = make('div', 'exec-log-col')
      hostEl.appendChild(col)
      var panel = make('div', 'proc-run-state')
      col.appendChild(panel)
      if (!activeRun) {
        panel.appendChild(
          make(
            'p',
            null,
            'No run selected: this is the procedure definition.' +
              (store ? ' Use "Start a run" to request one.' : ''),
          ),
        )
        return
      }
      var recorded = activeRun.state
      // The run bar above already names the run, its status, its current step and the path
      // travelled. Only the degenerate path (the export carries no definition) has no bar,
      // and there this head is the only thing that says which run is on screen.
      if (!headShown) {
        panel.appendChild(
          make(
            'div',
            'proc-run-title',
            'Run ' + activeRun.id + (activeRun.closed ? ' (closed)' : ''),
          ),
        )
      }
      if (!recorded) {
        panel.appendChild(
          make(
            'p',
            null,
            'The definition of this procedure is not in this export; its state cannot be folded here.',
          ),
        )
        renderRequestQueue(col)
        return
      }
      var state = viewState()
      var projected = state !== recorded
      if (!headShown && projected) {
        var pending = make(
          'div',
          'proc-run-projected',
          'Showing the run with your answers applied. They are not sent yet.',
        )
        pending.setAttribute('data-proc-projected', '')
        panel.appendChild(pending)
      }
      if (state.blockedBy)
        panel.appendChild(make('div', 'proc-run-blocked', 'Blocked: ' + state.blockedBy))
      if (state.crashed)
        panel.appendChild(
          make(
            'div',
            'proc-run-crashed',
            'An engine step started and never reported: the run crashed.',
          ),
        )
      if (state.paused) panel.appendChild(make('div', 'proc-run-paused', 'Paused.'))
      if (state.drift) {
        panel.appendChild(
          make(
            'div',
            'proc-run-drift',
            'Definition changed: the run is pinned to ' +
              state.drift.pinned +
              ', the procedure is now ' +
              state.drift.current +
              '.',
          ),
        )
      }
      if (state.stale.length)
        panel.appendChild(
          make('div', 'proc-run-stale', 'Stale artifacts: ' + state.stale.join(', ')),
        )
      if (state.reopened.length)
        panel.appendChild(
          make(
            'div',
            'proc-run-reopened',
            'Reopened steps: ' + state.reopened.map(stepName).join(', '),
          ),
        )
      var artifactSlugs = Object.keys(state.artifacts).filter(function (slug) {
        // Only the artifacts this procedure declares: a stray row is not part of the run.
        return !active.graph || !active.graph.artifacts || active.graph.artifacts[slug]
      })
      if (artifactSlugs.length) {
        var artBox = make('div', 'proc-run-artifacts')
        artBox.appendChild(make('div', 'proc-run-artifacts-label', 'Artifacts'))
        var artList = make('div', 'proc-artifact-list')
        artifactSlugs.forEach(function (slug) {
          artList.appendChild(artifactChip(slug))
        })
        artBox.appendChild(artList)
        panel.appendChild(artBox)
      }
      var details = detailsBox('proc-run-details')
      // "Allowed next" is what the step's guards permit, which is meaningless when the fold
      // says the run cannot advance. A blocked step would read as if its branches were open.
      // It is the one line that answers "what happens next", so it stays outside the fold.
      var allowedEl = null
      if (
        state.allowedNext.length &&
        !state.blockedBy &&
        !state.drift &&
        !TERMINAL_RUN[state.status]
      ) {
        allowedEl = make(
          'div',
          'proc-run-allowed',
          'Allowed next: ' +
            state.allowedNext
              .map(function (tr) {
                return stepName(tr.to) + ' (' + guardText(tr.guard) + ')'
              })
              .join(', '),
        )
      }
      details.appendChild(make('div', 'proc-run-seq', 'Run seq: ' + runSeq()))
      // The path travelled is reference material, not a headline: it grows with the run and
      // used to push the status badge off the bar.
      details.appendChild(
        make('div', 'proc-run-path', 'Path: ' + state.path.map(stepName).join(' → ')),
      )
      if (!activeRun.closed && !TERMINAL_RUN[recorded.status]) {
        details.appendChild(make('div', 'proc-run-next', agentInstruction(recorded)))
      }
      if (allowedEl) panel.appendChild(allowedEl)
      panel.appendChild(details)
      renderRequestQueue(col)
    }

    /**
     * The queue of requests on this run, oldest first, with the status the runner gave each
     * one. It is the same list `procedure_pending` returns: an agent drains it, a person reads
     * what happened to what they asked for.
     */
    function renderRequestQueue(hostEl) {
      var all = requestsOf(activeRun)
      if (!all.length) return
      var box = make('div', 'proc-run-requests')
      hostEl.appendChild(make('div', 'exec-col-header', 'Requests'))
      all.forEach(function (r) {
        var item = make('div', 'request-item status-' + r.status)
        item.setAttribute('data-proc-request-id', r.id)
        item.setAttribute('data-proc-request-status', r.status)
        var text = make('div', 'request-text')
        text.appendChild(make('span', 'request-kind', r.action))
        item.appendChild(text)
        item.appendChild(make('span', 'request-status status-' + r.status, r.status))
        var bits = []
        if (r.step) bits.push(stepName(r.step))
        if (r.value) bits.push(r.value)
        if (r.outcome) bits.push('outcome ' + r.outcome)
        if (r.baseSeq !== undefined) bits.push('seq ' + r.baseSeq)
        if (bits.length) item.appendChild(make('div', 'request-detail', bits.join(' · ')))
        if (r.reason) item.appendChild(make('div', 'request-reason', r.reason))
        box.appendChild(item)
      })
      hostEl.appendChild(box)
    }

    // ---- Artifacts panel (Tab 'artifacts') ----
    function renderArtifactPanel(hostEl) {
      var pad = make('div', 'pad')
      var artMap = (active.graph && active.graph.artifacts) || {}
      var slugs = Object.keys(artMap)
      var state = viewState()
      var table = make('table', 'proc-artifacts-table')
      var thead = make('thead')
      var htr = make('tr')
      ;['Artifact', 'Produced by', 'State', 'File'].forEach(function (h) {
        htr.appendChild(make('th', null, h))
      })
      thead.appendChild(htr)
      table.appendChild(thead)
      var tbody = make('tbody')
      slugs.forEach(function (slug) {
        var def = artMap[slug] || {}
        var st = state && state.artifacts ? state.artifacts[slug] : null
        var tr = make('tr')
        tr.setAttribute('data-proc-artifact-item', slug)
        var td1 = make('td')
        td1.appendChild(artifactChip(slug))
        tr.appendChild(td1)
        var td2 = make('td', 'dim')
        var producer = (def.producers || [])[0] || (st && st.step) || '—'
        td2.textContent =
          producer !== '—' && stepsOf(active)[producer] ? stepName(producer) : producer
        tr.appendChild(td2)
        var td3 = make('td')
        var status = st ? st.status : 'expected'
        var artifactBadge = make(
          'span',
          'badge ' + (status === 'validated' || status === 'produced' ? 'done' : status),
          status,
        )
        var artifactTableMark = st ? buildStatusMark(document, status) : null
        if (artifactTableMark) artifactBadge.insertBefore(artifactTableMark, artifactBadge.firstChild)
        td3.appendChild(artifactBadge)
        tr.appendChild(td3)
        var td4 = make('td', 'mono dim')
        td4.textContent =
          filePathOf(slug, def) || fillSlots(def.path || def.verify || '—', values())
        tr.appendChild(td4)
        tbody.appendChild(tr)
      })
      table.appendChild(tbody)
      pad.appendChild(table)
      if (slugs.length) {
        var artBox = make('div', 'proc-run-artifacts')
        artBox.appendChild(make('div', 'proc-run-artifacts-label', 'Artifacts'))
        var artList = make('div', 'proc-artifact-list')
        slugs.forEach(function (slug) {
          artList.appendChild(artifactChip(slug))
        })
        artBox.appendChild(artList)
        pad.appendChild(artBox)
      }
      hostEl.appendChild(pad)
    }

    // ---- BDE Run Bar ----
    function renderBdeRunBar(hostEl) {
      var bar = make('div', 'proc-runbar proc-run-state-bar')
      var stepsCount = Object.keys(stepsOf(active)).length
      var artCount = Object.keys((active.graph && active.graph.artifacts) || {}).length
      var defRev = (active.graph && active.graph.defRev) || 'v1'
      if (!activeRun) {
        bar.appendChild(make('span', 'mono id proc-run-title', active.file))
        bar.appendChild(buildScopeChip(document, 'definition', 'Definition', 'proc-run-status'))
        bar.appendChild(make('span', 'sep'))
        bar.appendChild(
          make(
            'span',
            'path proc-run-path',
            stepsCount + ' steps · ' + artCount + ' artifacts · pinned ' + defRev,
          ),
        )
        bar.appendChild(make('span', 'spacer'))
        bar.appendChild(
          make(
            'span',
            'mono faint',
            'No run selected: this is the procedure definition.' +
              (store ? ' Use "Start a run" to request one.' : ''),
          ),
        )
        hostEl.appendChild(bar)
        return
      }
      var recorded = activeRun.state
      bar.appendChild(
        buildScopeChip(
          document,
          'run',
          'Run ' + activeRun.id + (activeRun.closed ? ' (closed)' : ''),
          'mono id proc-run-title',
        ),
      )
      if (!recorded) {
        var unknownBadge = make('span', 'badge pending proc-run-status', 'pending')
        unknownBadge.insertBefore(buildStatusMark(document, 'pending'), unknownBadge.firstChild)
        bar.appendChild(unknownBadge)
        bar.appendChild(make('span', 'spacer'))
        bar.appendChild(make('span', 'mono faint', 'The definition is not in this export.'))
        hostEl.appendChild(bar)
        return
      }
      var state = viewState()
      var projected = state !== recorded
      var statusBadge = make(
        'span',
        'badge ' + state.status + ' proc-run-status',
        'Status: ' + state.status,
      )
      var barMark = buildStatusMark(document, state.status)
      if (barMark) statusBadge.insertBefore(barMark, statusBadge.firstChild)
      bar.appendChild(statusBadge)
      bar.appendChild(make('span', 'sep'))
      var progress = runProgressOf(active.graph, state)
      bar.appendChild(
        make(
          'span',
          'proc-run-current',
          progress.line + (progress.counts ? ' · ' + progress.counts : ''),
        ),
      )
      bar.appendChild(make('span', 'sep'))
      if (projected) {
        var pending = make(
          'span',
          'badge warning proc-run-projected',
          'Showing the run with your answers applied. They are not sent yet.',
        )
        pending.setAttribute('data-proc-projected', '')
        bar.appendChild(pending)
      }
      if (state.drift) {
        bar.appendChild(
          make(
            'span',
            'proc-run-drift note warn',
            'Definition changed: the run is pinned to ' +
              state.drift.pinned +
              ', the procedure is now ' +
              state.drift.current +
              '.',
          ),
        )
      }
      bar.appendChild(make('span', 'spacer'))
      bar.appendChild(make('span', 'mono faint proc-run-seq', 'Run seq: ' + runSeq()))
      hostEl.appendChild(bar)
    }

    // ---- BDE Tab Bar ----
    function renderBdeTabBar(hostEl) {
      var bar = make('div', 'proc-tabbar tabbar')
      bar.setAttribute('role', 'tablist')
      var tabs = [
        { id: 'flow', label: 'Flow' },
        { id: 'requests', label: 'Requests', count: requestsOf(activeRun).length },
        {
          id: 'artifacts',
          label: 'Artifacts',
          count: Object.keys((active.graph && active.graph.artifacts) || {}).length,
        },
      ]
      tabs.forEach(function (t) {
        var isOn = activeTab === t.id
        var btn = button(
          'proc-tab-btn' + (isOn ? ' on' : ''),
          t.label,
          function () {
            activeTab = t.id
            render()
          },
          {
            'data-tab': t.id,
            role: 'tab',
            'aria-selected': isOn ? 'true' : 'false',
            // A tablist is one tab stop: the arrows move between tabs. No ids: the view
            // must be mountable twice on one page (`no global ids` in its test).
            tabindex: isOn ? '0' : '-1',
          },
        )
        if (t.count !== undefined && t.count > 0) {
          btn.appendChild(make('span', 'faint count', ' ' + t.count))
        }
        if (t.id === 'requests' && !activeRun) {
          btn.hidden = true
        }
        bar.appendChild(btn)
      })
      bar.addEventListener('keydown', function (ev) {
        var key = ev && ev.key
        if (key !== 'ArrowRight' && key !== 'ArrowLeft' && key !== 'Home' && key !== 'End') return
        var items = Array.prototype.filter.call(bar.children, function (el) {
          return el && !el.hidden
        })
        var at = items.indexOf(document.activeElement)
        if (at < 0) return
        if (ev.preventDefault) ev.preventDefault()
        var nextIdx
        if (key === 'Home') nextIdx = 0
        else if (key === 'End') nextIdx = items.length - 1
        else if (key === 'ArrowRight') nextIdx = (at + 1) % items.length
        else nextIdx = (at - 1 + items.length) % items.length
        if (items[nextIdx] && items[nextIdx].focus) items[nextIdx].focus()
      })
      hostEl.appendChild(bar)
    }

    // ---- BDE Panels (Flow, Steps, Requests, Artifacts) ----
    function renderBdePanels(hostEl) {
      if (!activeRun && activeTab === 'requests') activeTab = 'flow'
      var graph = active.graph
      var state = viewState()
      var steps = graph && graph.steps ? graph.steps : {}
      var stepKeys = Object.keys(steps)
      var current = state ? state.currentStep : null
      var def = !activeRun

      // Panel 1: Flow
      var pFlow = make(
        'section',
        'proc-panel panel panel-flow' + (activeTab === 'flow' ? ' on' : ''),
      )
      pFlow.setAttribute('data-tab-panel', 'flow')
      pFlow.setAttribute('role', 'tabpanel')
      var padFlow = make('div', 'pad')
      var branches = stepKeys.some(function (slug) {
        return Array.isArray(steps[slug].next) && steps[slug].next.length > 1
      })
      var noteFlow = make(
        'div',
        'proc-flow-note path',
        def
          ? 'The document as defined: each step with its instructions. No run state, no executed sequence.'
          : branches
            ? 'Steps in the order of progress. The branches and where each one leads are drawn in the flow graph.'
            : 'A straight chain with no branches, in the order of progress.',
      )
      padFlow.appendChild(noteFlow)
      if (activeRun && state) {
        var flowProgress = runProgressOf(graph, state)
        if (flowProgress.counts) {
          var progressLine = make('div', 'proc-flow-progress', flowProgress.counts)
          progressLine.setAttribute('data-proc-progress', '')
          padFlow.appendChild(progressLine)
        }
      }

      var stepperBox = make('div', 'proc-stepper')
      // One row per step: a marker, a toggle and, for the open step, its card in place. The
      // accordion keeps a single step open so the graph, the timeline and the card agree.
      var shown = selectedStep || (state ? state.currentStep : null) || graph.start || stepKeys[0]
      if (!shown || !steps[shown]) shown = stepKeys[0]
      spineOrderOf(graph).forEach(function (slug, index) {
        var s = steps[slug]
        var st = def || !state ? 'definition' : progressStatusOf(slug, state)
        var expanded = slug === shown
        var row = make('div', 'doc-step' + (expanded ? ' on' : ''))
        row.setAttribute('data-step', slug)
        var marker = make('span', 'proc-timeline-marker ' + st)
        marker.appendChild(make('span', 'proc-timeline-dot'))
        marker.appendChild(make('span', 'proc-timeline-number', String(index + 1).padStart(2, '0')))
        row.appendChild(marker)
        var content = make('div', 'proc-timeline-content')
        var toggle = button(
          'proc-step-toggle',
          s.name || slug,
          function () {
            selectedStep = slug
            render()
          },
          { 'aria-expanded': String(expanded), 'data-proc-step-toggle': slug },
        )
        var toggleBadge = make('span', 'badge ' + st, st)
        var toggleMark = buildStatusMark(document, st)
        if (toggleMark) toggleBadge.insertBefore(toggleMark, toggleBadge.firstChild)
        toggle.appendChild(toggleBadge)
        content.appendChild(toggle)
        row.appendChild(content)
        if (expanded) {
          var detail = make('div', 'proc-detail-card detail')
          renderStepCard(detail)
          content.appendChild(detail)
        }
        stepperBox.appendChild(row)
      })
      padFlow.appendChild(stepperBox)
      pFlow.appendChild(padFlow)
      hostEl.appendChild(pFlow)

      // Panel 3: Requests
      var pReqs = make(
        'section',
        'proc-panel panel panel-requests' + (activeTab === 'requests' ? ' on' : ''),
      )
      pReqs.setAttribute('data-tab-panel', 'requests')
      pReqs.setAttribute('role', 'tabpanel')
      var padReqs = make('div', 'pad')
      renderRequestQueue(padReqs)
      pReqs.appendChild(padReqs)
      hostEl.appendChild(pReqs)

      // Panel 4: Artifacts
      var pArts = make(
        'section',
        'proc-panel panel panel-artifacts' + (activeTab === 'artifacts' ? ' on' : ''),
      )
      pArts.setAttribute('data-tab-panel', 'artifacts')
      pArts.setAttribute('role', 'tabpanel')
      renderArtifactPanel(pArts)
      hostEl.appendChild(pArts)
    }

    // ---- Persistent Rail (Flow DAG) ----
    // The graph keeps the column; the step card lives in the timeline row it belongs to, so
    // the person reads a step beside the graph instead of in a second scroll box.
    function renderBdeRail(hostEl) {
      renderGraph(hostEl)
    }

    // ---- Render ----
    function render() {
      const focusedNow = document.activeElement
      if (focusedNow && focusedNow.hasAttribute && focusedNow.hasAttribute('data-proc-graph'))
        refocusGraph = true
      renderResponseBar()
      renderInbox()
      renderTabs()
      renderDiagnostics()
      body.innerHTML = ''
      renderProcedureModeTabs(body)
      if (procedureView === 'runs') {
        renderAllRuns(body)
        return
      }
      // One column: the picker sits above the runner at full width, and the selected
      // procedure's content owns the rest of the row.
      const workspace = make('div', 'proc-explorer proc-explorer-stacked')
      renderProcedureNavigator(workspace)
      const content = make('main', 'proc-explorer-content')
      // The picker above already names the selected procedure, so the page starts with the
      // action instead of repeating the title.
      const top = make('div', 'proc-top')
      const actions = make('div', 'proc-run-action')
      actions.appendChild(startRunButton('btn btn-sm'))
      top.appendChild(actions)
      content.appendChild(top)
      // The workspace joins the document before its pages render: the element table measures
      // its host, and a detached one mounts empty.
      workspace.appendChild(content)
      body.appendChild(workspace)
      // Steps & flow and this procedure's runs are two pages of one selection. The
      // runs page is the same table as the global one, narrowed to this procedure.
      renderProcedurePageTabs(content)
      if (procedurePage === 'runs') {
        renderAllRuns(content, { entry: active })
        return
      }
      renderFicha(content)
      if (!active.graph) {
        const ws0 = make('div', 'exec-workspace')
        content.appendChild(ws0)
        ws0.appendChild(
          make('div', 'empty-state', 'The definition of ' + active.file + ' is not in this export.'),
        )
        const nav0 = make('div', 'proc-nav nav')
        renderBlueprintList(nav0)
        renderRunList(nav0)
        startBlockedNote(nav0)
        ws0.appendChild(nav0)
        if (activeRun) renderRunPanel(ws0)
        workspace.appendChild(content)
        body.appendChild(workspace)
        return
      }
      const ws = make('div', 'exec-workspace proc-bde-layout')
      content.appendChild(ws)
      const rail = make('aside', 'proc-rail rail')
      renderBdeRail(rail)
      const main = make('div', 'proc-main main')
      main.setAttribute('data-proc-scope', activeRun ? 'run' : 'definition')
      const nav = make('div', 'proc-nav nav')
      renderBlueprintList(nav)
      renderRunList(nav)
      startBlockedNote(nav)
      main.appendChild(nav)
      renderBdeRunBar(main)
      renderBdeTabBar(main)
      renderBdePanels(main)
      renderRunPanel(main, true)
      ws.appendChild(main)
      ws.appendChild(rail)
      workspace.appendChild(content)
      body.appendChild(workspace)
    }

    // The console opens on the Definition of the first procedure; the inbox above it lists the
    // runs that wait on this person and opens one on click.
    selectEntry(active)
    render()

    // Drafts change outside this view too (the Changes modal removes one): follow them.
    var unsubscribe = null
    if (store && typeof store.onChange === 'function') {
      try {
        unsubscribe = store.onChange(function () {
          render()
        })
      } catch {
        unsubscribe = null
      }
    }

    return {
      ok: true,
      procedures: entries.length,
      steps: Object.keys(stepsOf(active)).length,
      matrices: matrices.length,
      unmount: function () {
        if (typeof unsubscribe === 'function') unsubscribe()
        container.innerHTML = ''
      },
    }
  }

  // ---- Shared Spine & Custom Sheets (Procedure Definition + Procedure Run) ----
  // Both custom sheets (`console-sheet-procedure-card.js` and
  // `console-sheet-procedure-run.js`) render through this single engine so
  // Definition and Run share the exact 3-column spine/list/step anatomy and
  // look identical inside the Procedures view and inside Knowledge cards.

  var SPINE_ROW = 44
  var SPINE_RAIL_W = 168
  var SPINE_SVG_NS = 'http://www.w3.org/2000/svg'
  var SPINE_ICONS = {
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />',
    bot: '<path d="M12 8V4H8" /><rect width="16" height="12" x="4" y="8" rx="2" /><path d="M2 14h2" /><path d="M20 14h2" /><path d="M15 13v2" /><path d="M9 13v2" />',
    cpu: '<path d="M12 20v2" /><path d="M12 2v2" /><path d="M17 20v2" /><path d="M17 2v2" /><path d="M2 12h2" /><path d="M2 17h2" /><path d="M2 7h2" /><path d="M20 12h2" /><path d="M20 17h2" /><path d="M20 7h2" /><path d="M7 20v2" /><path d="M7 2v2" /><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="8" y="8" width="8" height="8" rx="1" />',
    question: '<circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><path d="M12 17h.01" />',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />',
    gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" />',
  }
  // The two columns say different things, and each draws its glyph bare (no round badge nor
  // diamond around it): the list row shows who runs the step (human, robot or engine) and
  // the rail node shows what the step IS (decision, call or task).
  var SPINE_ACTOR_GLYPH = { human: 'user', agent: 'bot', engine: 'cpu' }
  function spineNatureGlyph(step) {
    var t = String((step && step.stepType) || '').trim().toLowerCase()
    if (t === 'decision') return 'question'
    if (step && step.call) return 'link'
    return 'gear'
  }
  var SHEET_HANDOFF_CHOICES = [
    ['administrator', 'Send to the administrator'],
    ['agent', 'Register with the agent'],
  ]
  var SHEET_ACTION_LABELS = {
    start: 'Start this step',
    wait: 'Mark waiting',
    complete: 'Mark as done',
    fail: 'Fail step',
  }
  var SHEET_OUTPUT_MAX_BYTES = 256 * 1024

  function spineActorOf(step) {
    var e = step && step.executor ? String(step.executor) : 'agent'
    return e === 'human' || e === 'engine' ? e : 'agent'
  }

  function spineHumanName(slug, fallback) {
    var name = fallback || slug
    var a = String(slug || '')
      .replace(/[-_]+/g, ' ')
      .toLowerCase()
    var b = String(name || '')
      .replace(/\s+/g, ' ')
      .toLowerCase()
    if (!a || a !== b) return name
    return String(name)
      .toLowerCase()
      .replace(/^./, function (c) {
        return c.toUpperCase()
      })
  }

  function spineShortProcName(file) {
    var base = String(file || '')
      .split('/')
      .pop()
      .replace(/\.md$/i, '')
    base = base.replace(/_procedures_NN$/i, '').replace(/_procedures$/i, '')
    base = base.replace(/_/g, ' ').trim()
    return base ? base.charAt(0).toUpperCase() + base.slice(1) : ''
  }

  /**
   * The rows of the spine: a topological order of the steps the start reaches, so every
   * forward edge points down. The first successor of a step follows it directly (its branch
   * stays on the trunk) and a join comes after every branch that reaches it. Steps the start
   * does not reach follow, in declaration order.
   */
  function spineOrderOf(graph) {
    var steps = (graph && graph.steps) || {}
    var back = spineBackEdges(graph)
    var seen = {}
    var post = []
    function walk(slug) {
      if (!slug || seen[slug] || !steps[slug]) return
      seen[slug] = true
      ;(steps[slug].next || [])
        .slice()
        .reverse()
        .forEach(function (t) {
          if (!back[slug + '>' + t]) walk(t)
        })
      post.push(slug)
    }
    walk(graph && graph.start)
    var out = post.reverse()
    Object.keys(steps).forEach(function (k) {
      if (!seen[k]) out.push(k)
    })
    return out
  }

  /**
   * The status of one step as a person reads it: the current step shows as `current` unless
   * it is waiting on a person or failed. One derivation for the timeline, the run bar and the
   * run sheet header, so they never disagree about where the run stands.
   */
  function progressStatusOf(slug, state) {
    if (!state) return 'pending'
    var row = state.steps && state.steps[slug]
    var raw = row ? row.status : 'pending'
    if (!TERMINAL_RUN[state.status] && state.currentStep === slug) {
      return raw === 'waiting' || raw === 'failed' ? raw : 'current'
    }
    return raw
  }

  /**
   * The progress of a run along the procedure spine: the 1-based position of the current step,
   * its name, and how many steps are done, in progress and still pending. The same derivation
   * the agent banner uses (`step n/total` in `procedure-banner.ts`), so the chat and the console
   * count the steps the same way.
   */
  function runProgressOf(graph, state) {
    var order = graph ? spineOrderOf(graph) : []
    var steps = (graph && graph.steps) || {}
    var total = order.length
    if (!state) {
      return {
        order: order,
        total: total,
        index: 0,
        current: '',
        currentName: '',
        done: 0,
        inProgress: 0,
        remaining: 0,
        offPath: 0,
        line: '',
        counts: '',
      }
    }
    var terminal = !!TERMINAL_RUN[state.status]
    var current = !terminal && state.currentStep && steps[state.currentStep] ? state.currentStep : ''
    var done = 0
    var inProgress = 0
    var remaining = 0
    var offPath = 0
    order.forEach(function (slug) {
      var st = progressStatusOf(slug, state)
      if (st === 'done') done++
      else if (st === 'pending') remaining++
      else if (st === 'off_path') offPath++
      else if (st === 'current' || st === 'active' || st === 'waiting' || st === 'failed')
        inProgress++
    })
    var index = current ? order.indexOf(current) + 1 : 0
    var name = current ? steps[current].name || current : ''
    var line = current
      ? 'Step ' + index + ' of ' + total + ' · ' + name
      : terminal
        ? done + ' of ' + total + ' done'
        : 'No current step'
    return {
      order: order,
      total: total,
      index: index,
      current: current,
      currentName: name,
      done: done,
      inProgress: inProgress,
      remaining: remaining,
      offPath: offPath,
      line: line,
      counts: done + ' done · ' + inProgress + ' in progress · ' + remaining + ' remaining',
    }
  }

  function spineBackEdges(graph) {
    var steps = (graph && graph.steps) || {}
    var state = {}
    var back = {}
    function visit(s) {
      state[s] = 'open'
      ;(steps[s].next || []).forEach(function (t) {
        if (!steps[t]) return
        if (state[t] === 'open') back[s + '>' + t] = true
        else if (state[t] === undefined) visit(t)
      })
      state[s] = 'done'
    }
    Object.keys(steps).forEach(function (s) {
      if (state[s] === undefined) visit(s)
    })
    return back
  }

  /**
   * The lane of every row. The first successor of a step stays in its lane; each further
   * successor opens a new lane to the right, which it keeps until its branch ends or joins; a
   * join returns to the lowest lane of the branches that reach it.
   */
  function spineLanesOf(graph, order) {
    var steps = (graph && graph.steps) || {}
    var back = spineBackEdges(graph)
    var rowOf = {}
    order.forEach(function (slug, i) {
      rowOf[slug] = i
    })
    function forward(slug) {
      return (steps[slug].next || []).filter(function (t) {
        return steps[t] && !back[slug + '>' + t]
      })
    }
    var lane = {}
    var width = 1
    // A lane is taken at row i by a branch that is still running (an edge leaves it for a row
    // below i) and, below the fork, by any step standing in it.
    function free(l, i, forkRow) {
      return order.every(function (s) {
        if (rowOf[s] >= i || lane[s] !== l) return true
        if (rowOf[s] > forkRow) return false
        return !forward(s).some(function (t) {
          return rowOf[t] > i
        })
      })
    }
    order.forEach(function (slug, i) {
      var preds = order.filter(function (p) {
        return rowOf[p] < i && forward(p).indexOf(slug) >= 0
      })
      var pick = 0
      if (preds.length === 1) {
        var p = preds[0]
        pick = lane[p]
        if (forward(p)[0] !== slug) {
          pick = lane[p] + 1
          while (!free(pick, i, rowOf[p])) pick++
        }
      } else if (preds.length > 1) {
        pick = Math.min.apply(
          null,
          preds.map(function (p) {
            return lane[p]
          }),
        )
      } else {
        while (!free(pick, i, i)) pick++
      }
      lane[slug] = pick
      if (pick + 1 > width) width = pick + 1
    })
    return { lane: lane, width: width }
  }

  function spineSvgIcon(doc, name, size) {
    var svg = doc.createElementNS(SPINE_SVG_NS, 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('width', String(size || 20))
    svg.setAttribute('height', String(size || 20))
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '2')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    svg.setAttribute('aria-hidden', 'true')
    svg.innerHTML = SPINE_ICONS[name] || SPINE_ICONS.cpu
    return svg
  }

  function sheetResolveStore(ctx) {
    if (ctx && ctx.store && typeof ctx.store.propose === 'function') return ctx.store
    if (
      ctx &&
      ctx.viewData &&
      ctx.viewData.store &&
      typeof ctx.viewData.store.propose === 'function'
    ) {
      return ctx.viewData.store
    }
    return null
  }

  function sheetResolveCore(doc) {
    var host = (doc && doc.defaultView) || GLOBAL
    var c = (host && host.nnProcedureCore) || GLOBAL.nnProcedureCore
    if (
      c &&
      typeof c.useFromDocument === 'function' &&
      typeof c.available === 'function' &&
      !c.available()
    ) {
      c.useFromDocument(doc)
    }
    return c && typeof c.project === 'function' ? c : null
  }

  function sheetUtf8Length(text) {
    var s = String(text)
    var n = 0
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i)
      if (c < 0x80) n += 1
      else if (c < 0x800) n += 2
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        n += 4
        i++
      } else n += 3
    }
    return n
  }

  /**
   * What a run of this procedure needs to start: its slots (the header's, plus any the graph
   * names) as `slots`, the defaults they already have as `params`, and `missing`, the
   * required ones nobody has a value for yet.
   */
  function startValuesOf(entry) {
    var slots = Array.isArray(entry && entry.slots) ? entry.slots.slice() : []
    ;((entry && entry.graph && entry.graph.slots) || []).forEach(function (name) {
      if (
        name !== 'run' &&
        !slots.some(function (slot) {
          return slot && slot.name === name
        })
      ) {
        slots.push({ name: name, kind: 'value', required: true })
      }
    })
    var params = {}
    slots.forEach(function (slot) {
      if (slot && slot.name && slot.default !== undefined) params[slot.name] = slot.default
    })
    var missing = slots.filter(function (slot) {
      return slot && slot.required && slot.default === undefined
    })
    return { slots: slots, params: params, missing: missing }
  }

  function sheetProcedurePath(file) {
    var s = String(file || '')
    var path = s.replace(/^.*?(?=procedures\/)/, '')
    if (!path || path === s) {
      var base = s.split('/').pop()
      if (base && !/^procedures\//.test(s)) {
        // Keep the full relative path if it is already under kNNowledge/ or another folder,
        // unless procedures/ is present inside it.
        if (s.indexOf('procedures/') >= 0) path = s.slice(s.indexOf('procedures/'))
        else path = s || 'procedures/' + base
      }
    }
    return path
  }

  /**
   * What a `run_start` draft names for this procedure: the domain-relative document path
   * for a domaiNN procedure, or the qualified `<package>/<slug>` call `procedure_start`
   * resolves into the installed package floor for a blueprint procedure. Passing the bare
   * `procedures/...` path of a package procedure would name the domaiNN scope instead.
   */
  function sheetProcedureRef(entry, file) {
    var s = String(file || '')
    var origin = entry && entry.origin
    var pkg = origin && origin.kind === 'blueprint' ? String(origin.blueprint || '') : ''
    if (!pkg) {
      var m = /^bluepriNNt:([^/]+)\//.exec(s)
      if (m) pkg = m[1]
    }
    var slug = entry && entry.graph && entry.graph.procedure && entry.graph.procedure.slug
    if (pkg && slug) return pkg + '/' + slug
    return sheetProcedurePath(s)
  }

  function findProcedureEntryForUnit(model, unit, viewData) {
    if (viewData && viewData.entry) return viewData.entry
    var entries = model && Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []
    if (!entries.length || !unit) return null
    for (var i = 0; i < entries.length; i++) {
      if (unit.modelFile && entries[i].file === unit.modelFile) return entries[i]
    }
    var targetSlug = String(unit.slug || '').toLowerCase()
    var targetName = String(unit.name || '').toLowerCase()
    for (var j = 0; j < entries.length; j++) {
      if (targetName && String(entries[j].title || '').toLowerCase() === targetName)
        return entries[j]
      if (targetSlug && String(entries[j].file || '').toLowerCase().indexOf(targetSlug) >= 0)
        return entries[j]
    }
    return null
  }

  function findRunForUnit(model, unit, viewData) {
    if (viewData && viewData.entry && viewData.run) {
      return { entry: viewData.entry, run: viewData.run }
    }
    var entries = model && Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []
    if (!entries.length || !unit) return null
    var slug = String(unit.slug || '')
    var name = String(unit.name || '')
    var file = String(unit.modelFile || '')
    for (var i = 0; i < entries.length; i++) {
      var runs = Array.isArray(entries[i].runs) ? entries[i].runs : []
      for (var j = 0; j < runs.length; j++) {
        var r = runs[j]
        if (!r) continue
        if (
          (slug && String(r.id) === slug) ||
          (file && r.file === file) ||
          (name && String(r.id) === name)
        ) {
          return { entry: entries[i], run: r }
        }
      }
    }
    return null
  }

  function sheetGrid(doc, fields, keys) {
    var list = makeNode(doc, 'dl', 'nn-params-grid')
    keys.forEach(function (key) {
      var raw = fields[key] === undefined || fields[key] === null ? '' : String(fields[key])
      list.appendChild(makeNode(doc, 'dt', 'nn-section-label', key))
      var value = makeNode(doc, 'dd', 'nn-cascade-value', raw)
      if (/[/\\]/.test(raw) || raw.length > 50) value.classList.add('nn-scene-sheet-token')
      list.appendChild(value)
    })
    return list
  }

  function renderUiFieldRows(doc, host, unit, schema, fields, keys) {
    var ui = (host && host.nnUI) || GLOBAL.nnUI
    if (!ui || typeof ui.FieldRow !== 'function') {
      return sheetGrid(doc, fields, keys)
    }
    var schemaFields = schema && Array.isArray(schema.fields) ? schema.fields : []
    function typeOfField(name) {
      for (var i = 0; i < schemaFields.length; i++) {
        var f = schemaFields[i]
        if (f && f.name === name && (!f.concept || f.concept === unit.concept)) return f.type
      }
      return undefined
    }
    var modelId = unit.modelId || ''
    var wrap = makeNode(doc, 'div', 'nn-card-fields ptv-ui-fields')
    keys.forEach(function (key) {
      var raw = fields[key]
      if (raw === undefined || raw === null || String(raw).trim() === '') return
      var row = ui.FieldRow(
        {
          name: key,
          value: raw,
          type: typeOfField(key),
          model: modelId || 'model',
          element: unit.id || unit.slug || 'unit',
        },
        { doc: doc, modelId: modelId || 'model', element: unit.id || unit.slug || 'unit' },
      )
      wrap.appendChild(row)
    })
    return wrap
  }

  function renderUiMarkdown(doc, host, text) {
    var ui = (host && host.nnUI) || GLOBAL.nnUI
    if (ui && typeof ui.Markdown === 'function') {
      return ui.Markdown(text, { doc: doc })
    }
    var p = makeNode(doc, 'p', 'nn-narration', text)
    p.style.whiteSpace = 'pre-wrap'
    return p
  }

  function sheetNonEmpty(fields, keys) {
    return keys.filter(function (k) {
      var v = fields[k]
      return v !== undefined && v !== null && String(v).trim() !== ''
    })
  }

  /**
   * Shared 3-column Spine + Step List + Selected Step Panel used by both the Procedure
   * custom sheet (definition mode) and the Procedure Run custom sheet (run mode).
   */
  /** The last step the run walked, for a run with no current step (closed, or projected to its end). */
  function lastWalkedOf(state, steps) {
    var path = (state && Array.isArray(state.path) && state.path) || []
    for (var i = path.length - 1; i >= 0; i--) if (steps[path[i]]) return path[i]
    return null
  }

  var SPINE_ACTOR_LABEL = { agent: 'Agent', human: 'Human', engine: 'System' }

  /** The key to the diagram: who carries a step out, and the decision diamond. */
  function buildSpineLegend(doc) {
    var legend = makeNode(doc, 'div', 'ptv-legend')
    legend.setAttribute('aria-label', 'Legend')
    Object.keys(SPINE_ACTOR_LABEL).forEach(function (actor) {
      var item = makeNode(doc, 'span', 'ptv-legend-item')
      item.setAttribute('data-legend', actor)
      var ico = makeNode(doc, 'span', 'ptv-ico ' + actor)
      ico.appendChild(spineSvgIcon(doc, SPINE_ACTOR_GLYPH[actor], 14))
      item.appendChild(ico)
      item.appendChild(doc.createTextNode(SPINE_ACTOR_LABEL[actor]))
      legend.appendChild(item)
    })
    var decision = makeNode(doc, 'span', 'ptv-legend-item')
    decision.setAttribute('data-legend', 'decision')
    decision.appendChild(makeNode(doc, 'span', 'ptv-legend-diamond', '\u25C7'))
    decision.appendChild(doc.createTextNode('Decision'))
    legend.appendChild(decision)
    return legend
  }

  function renderSpineWorkspace(opts) {
    var doc = opts.doc
    var host = (doc && doc.defaultView) || GLOBAL
    var entry = opts.entry
    var run = opts.run || null
    var state = opts.state || null
    var dimOff = opts.dimOff !== false
    var selected = opts.selected || null
    var onSelectStep = opts.onSelect || function () {}
    function onSelect(slug) {
      writeStepToHash(doc, slug)
      onSelectStep(slug)
    }
    var model = opts.model || {}
    var schema = opts.schema || {}
    var elements = Array.isArray(model.elements) ? model.elements : []
    var graph = entry && entry.graph ? entry.graph : null
    var steps = (graph && graph.steps) || {}
    var order = graph ? spineOrderOf(graph) : []
    var card = makeNode(doc, 'div', 'ptv-card')
    card.setAttribute('data-proc-scope', run ? 'run' : 'definition')
    var body = makeNode(doc, 'div', 'ptv-body')
    card.appendChild(body)

    if (!graph) {
      body.appendChild(
        makeNode(
          doc,
          'div',
          'empty-state',
          'The definition of ' + ((entry && entry.file) || 'this procedure') + ' is not in this export.',
        ),
      )
      return card
    }
    if (!order.length) {
      body.appendChild(makeNode(doc, 'div', 'empty-state', 'This procedure has no steps.'))
      return card
    }

    card.insertBefore(buildSpineLegend(doc), body)
    var lanes = spineLanesOf(graph, order)
    var walked = {}
    if (state && Array.isArray(state.path)) {
      state.path.forEach(function (s) {
        walked[s] = true
      })
    }

    function statusOf(slug) {
      if (!run) return 'definition'
      if (state && state.currentStep === slug && !TERMINAL_RUN[state.status]) {
        var row = state.steps && state.steps[slug]
        if (row && (row.status === 'waiting' || row.status === 'failed')) return row.status
        return 'current'
      }
      if (state && state.steps && state.steps[slug]) return state.steps[slug].status
      return 'pending'
    }

    function offPathOf(slug) {
      return statusOf(slug) === 'off_path'
    }

    var rail = makeNode(doc, 'div', 'ptv-rail')
    var list = makeNode(doc, 'div', 'ptv-list')
    var panel = makeNode(doc, 'div', 'ptv-panel')
    body.style.gridTemplateColumns = SPINE_RAIL_W + 'px minmax(0,1fr) minmax(0,1fr)'

    var yOf = {}
    var rowOf = {}
    order.forEach(function (slug, i) {
      yOf[slug] = i * SPINE_ROW + SPINE_ROW / 2
      rowOf[slug] = i
    })
    var back = spineBackEdges(graph)
    var laneOf = function (slug) {
      return lanes.lane[slug] || 0
    }

    // How each forward edge is routed. A step-to-step edge stays a line or an S-curve; an edge
    // that skips rows leaves its lane at the fork (or enters the target's lane at the join), and
    // one that would run through steps of its own lane bulges to the right of them.
    var edges = []
    var arcs = []
    Object.keys(steps).forEach(function (from) {
      ;(steps[from].next || []).forEach(function (to) {
        if (!steps[to] || back[from + '>' + to]) return
        var a = rowOf[from]
        var b = rowOf[to]
        var edge = { from: from, to: to, kind: 'line' }
        if (a === undefined || b === undefined) return
        if (b - a === 1) {
          edge.kind = laneOf(from) === laneOf(to) ? 'line' : 'curve'
        } else if (b > a + 1 && laneOf(from) !== laneOf(to)) {
          edge.kind = laneOf(from) < laneOf(to) ? 'fork' : 'join'
        } else if (b > a + 1) {
          var rel = laneOf(from)
          var blocked = false
          for (var r = a + 1; r < b; r++) {
            var lr = laneOf(order[r])
            if (lr === laneOf(from)) blocked = true
            if (lr > rel) rel = lr
          }
          if (blocked) {
            var stack = arcs.filter(function (o) {
              return o.a < b && a < o.b
            }).length
            edge.kind = 'arc'
            edge.lane = rel
            edge.stack = stack
            arcs.push({ a: a, b: b })
          }
        }
        edges.push(edge)
      })
    })

    var laneGap = lanes.width > 1 ? Math.min(24, Math.floor((SPINE_RAIL_W - 68) / (lanes.width - 1))) : 24
    var reach = (lanes.width - 1) * laneGap
    edges.forEach(function (e) {
      if (e.kind === 'arc') {
        e.bulge = e.lane * laneGap + 16 + 6 * e.stack
        if (e.bulge > reach) reach = e.bulge
      }
    })
    var centre = SPINE_RAIL_W / 2 - reach / 2
    function xOf(slug) {
      return centre + laneOf(slug) * laneGap
    }

    var totalH = order.length * SPINE_ROW
    var svg = doc.createElementNS(SPINE_SVG_NS, 'svg')
    svg.setAttribute('viewBox', '0 0 ' + SPINE_RAIL_W + ' ' + totalH)
    svg.setAttribute('height', String(totalH))
    svg.setAttribute('width', String(SPINE_RAIL_W))
    rail.appendChild(svg)

    function edgePath(e) {
      var x1 = xOf(e.from)
      var y1 = yOf[e.from]
      var x2 = xOf(e.to)
      var y2 = yOf[e.to]
      var h = SPINE_ROW
      if (e.kind === 'line') return 'M ' + x1 + ' ' + y1 + ' L ' + x2 + ' ' + y2
      if (e.kind === 'curve') {
        var my = (y1 + y2) / 2
        return 'M ' + x1 + ' ' + y1 + ' C ' + x1 + ' ' + my + ', ' + x2 + ' ' + my + ', ' + x2 + ' ' + y2
      }
      if (e.kind === 'fork') {
        return (
          'M ' + x1 + ' ' + y1 + ' C ' + x1 + ' ' + (y1 + h / 2) + ', ' + x2 + ' ' + (y1 + h / 2) + ', ' + x2 + ' ' + (y1 + h) + ' L ' + x2 + ' ' + y2
        )
      }
      if (e.kind === 'join') {
        return (
          'M ' + x1 + ' ' + y1 + ' L ' + x1 + ' ' + (y2 - h) + ' C ' + x1 + ' ' + (y2 - h / 2) + ', ' + x2 + ' ' + (y2 - h / 2) + ', ' + x2 + ' ' + y2
        )
      }
      var xb = centre + e.bulge
      var cx = x1 + ((xb - x1) * 4) / 3
      return 'M ' + x1 + ' ' + y1 + ' C ' + cx + ' ' + y1 + ', ' + cx + ' ' + y2 + ', ' + x2 + ' ' + y2
    }

    edges.forEach(function (e) {
      var taken = !run ? true : !!walked[e.from] && !!walked[e.to]
      var offPath = run && (offPathOf(e.from) || offPathOf(e.to))
      var p = doc.createElementNS(SPINE_SVG_NS, 'path')
      p.setAttribute('d', edgePath(e))
      p.setAttribute('data-edge', e.from + '>' + e.to)
      p.setAttribute('fill', 'none')
      p.setAttribute(
        'stroke',
        run && taken ? 'var(--nn-status-applied, #16a34a)' : 'var(--nn-muted, #a1a1aa)',
      )
      p.setAttribute('stroke-width', run && taken ? '2' : '1.5')
      p.setAttribute(
        'stroke-opacity',
        !run ? '0.55' : taken ? '1' : offPath ? (dimOff ? '0.3' : '0.08') : '0.55',
      )
      p.setAttribute('stroke-linecap', 'round')
      if (run && !taken) p.setAttribute('stroke-dasharray', '3 3')
      svg.appendChild(p)
    })

    Object.keys(back).forEach(function (key) {
      var parts = key.split('>')
      var from = parts[0]
      var to = parts[1]
      if (yOf[from] === undefined || yOf[to] === undefined) return
      var taken = !run ? false : !!walked[from]
      var x = xOf(from)
      var y1 = yOf[from]
      var y2 = yOf[to]
      var xr = x - 16
      var d =
        'M ' + x + ' ' + y1 + ' C ' + xr + ' ' + (y1 - 6) + ', ' + xr + ' ' + (y2 + 6) + ', ' + x + ' ' + y2
      var p = doc.createElementNS(SPINE_SVG_NS, 'path')
      p.setAttribute('d', d)
      p.setAttribute('data-edge', key)
      p.setAttribute('fill', 'none')
      p.setAttribute(
        'stroke',
        taken ? 'var(--nn-concept-5, #ec4899)' : 'var(--nn-muted, #a1a1aa)',
      )
      p.setAttribute('stroke-width', '1.8')
      p.setAttribute('stroke-dasharray', '4 3')
      p.setAttribute('stroke-opacity', !run ? '0.55' : taken ? '0.95' : dimOff ? '0.25' : '0')
      svg.appendChild(p)
    })

    order.forEach(function (slug) {
      var step = steps[slug]
      var st = statusOf(slug)
      var x = xOf(slug)
      var y = yOf[slug]
      var actor = spineActorOf(step)
      var colour =
        actor === 'human'
          ? 'var(--nn-concept-7, #f97316)'
          : actor === 'engine'
            ? 'var(--nn-concept-1, #3b82f6)'
            : 'var(--nn-concept-2, #8b5cf6)'
      // Only a step the run left behind is dimmed; one still ahead is hollow, not faded.
      var off = !!run && st === 'off_path'
      var hollow = off || (!!run && st === 'pending')
      var nature = spineNatureGlyph(step)
      var g = doc.createElementNS(SPINE_SVG_NS, 'g')
      g.setAttribute('data-step', slug)
      g.setAttribute('data-lane', String(laneOf(slug)))
      g.setAttribute('data-nature', nature)
      if (off) g.setAttribute('opacity', dimOff ? '0.5' : '0.14')
      if (run && state && state.currentStep === slug && !TERMINAL_RUN[state.status]) {
        g.setAttribute('class', 'ptv-cur')
      }
      var shape
      if (step.stepType === 'decision') {
        shape = doc.createElementNS(SPINE_SVG_NS, 'rect')
        shape.setAttribute('x', String(x - 8.5))
        shape.setAttribute('y', String(y - 8.5))
        shape.setAttribute('width', '17')
        shape.setAttribute('height', '17')
        shape.setAttribute('rx', '2')
        shape.setAttribute('transform', 'rotate(45 ' + x + ' ' + y + ')')
      } else {
        shape = doc.createElementNS(SPINE_SVG_NS, 'circle')
        shape.setAttribute('cx', String(x))
        shape.setAttribute('cy', String(y))
        shape.setAttribute('r', '12')
      }
      shape.setAttribute('fill', hollow ? 'var(--nn-surface, #fff)' : colour)
      shape.setAttribute('stroke', colour)
      shape.setAttribute('stroke-width', '2.4')
      g.appendChild(shape)
      // The node is the glyph: the nature icon sits on the plain circle/diamond, no second shape.
      var glyph = doc.createElementNS(SPINE_SVG_NS, 'g')
      glyph.setAttribute('class', 'ptv-glyph')
      glyph.setAttribute('transform', 'translate(' + (x - 6.5) + ' ' + (y - 6.5) + ') scale(0.54)')
      glyph.setAttribute('fill', 'none')
      glyph.setAttribute('stroke', hollow ? colour : 'var(--nn-surface, #fff)')
      glyph.setAttribute('stroke-width', '2.4')
      glyph.setAttribute('stroke-linecap', 'round')
      glyph.setAttribute('stroke-linejoin', 'round')
      glyph.innerHTML = SPINE_ICONS[nature] || SPINE_ICONS.gear
      g.appendChild(glyph)
      svg.appendChild(g)
    })

    rail.style.height = totalH + 'px'

    var focus =
      selected && steps[selected]
        ? selected
        : state && state.currentStep && steps[state.currentStep]
          ? state.currentStep
          : lastWalkedOf(state, steps) || order[0]

    order.forEach(function (slug, i) {
      var step = steps[slug]
      var st = statusOf(slug)
      var isCurrent = !!(run && state && state.currentStep === slug && !TERMINAL_RUN[state.status])
      var dim = !!run && dimOff && st === 'off_path'
      var row = makeNode(
        doc,
        'button',
        'ptv-row' + (slug === focus ? ' sel' : '') + (dim ? ' ptv-dim' : ''),
      )
      row.setAttribute('type', 'button')
      row.setAttribute('data-step', slug)
      row.setAttribute('data-status', st)
      row.style.height = SPINE_ROW + 'px'
      row.appendChild(makeNode(doc, 'span', 'ptv-num', String(i + 1).padStart(2, '0')))
      var actor = spineActorOf(step)
      var ico = makeNode(doc, 'span', 'ptv-ico ' + actor)
      ico.setAttribute('data-actor', actor)
      ico.appendChild(spineSvgIcon(doc, SPINE_ACTOR_GLYPH[actor] || 'cpu', 20))
      row.appendChild(ico)
      var nameWrap = makeNode(doc, 'span', 'ptv-name')
      var callTarget = step.call
        ? procedureEntryForCall(model.procedureGraphs, step.call, entry.file)
        : null
      if (callTarget) {
        var targetEl = findElementForProcedure(model, callTarget)
        var targetUI = (host && host.nnUI) || GLOBAL.nnUI
        var targetLabel = (targetEl && targetEl.name) || callTarget.title || step.call
        var badgeNode = null
        if (targetEl && targetUI && typeof targetUI.Ku === 'function') {
          var unit = targetUI.Ku(
            'element',
            {
              model: targetEl.modelId || '',
              id: targetEl.id,
              label: targetLabel,
              concept: 'Procedure',
            },
            { doc: doc },
          )
          badgeNode = unit.querySelector('[data-nn-component="ku-unit"]') || unit
          badgeNode.setAttribute('role', 'link')
          badgeNode.setAttribute('tabindex', '0')
          badgeNode.setAttribute('data-proc-call-target', callTarget.file)
          badgeNode.addEventListener('click', function (ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation()
            navigateToElementInConsole(doc, model, targetEl)
          })
          nameWrap.appendChild(badgeNode)
        } else {
          nameWrap.appendChild(makeNode(doc, 'span', 'ptv-name-text ptv-call-name', targetLabel))
        }
      } else {
        nameWrap.appendChild(makeNode(doc, 'span', 'ptv-name-text', spineHumanName(slug, step.name)))
      }
      // A run step carries the same status mark as everywhere else; a definition's steps carry
      // none. The done check keeps its historical class.
      var spineMark = run ? buildStatusMark(doc, st) : null
      if (spineMark) {
        if (st === 'done') spineMark.className += ' ptv-done-mark'
        nameWrap.appendChild(spineMark)
      }
      if (isCurrent) {
        nameWrap.appendChild(makeNode(doc, 'span', 'ptv-cur-mark', 'CURRENT'))
        if (isHumanStep(step) && opts.waitingForHuman) {
          nameWrap.appendChild(makeNode(doc, 'span', 'ptv-turn-mark', 'YOUR TURN'))
        }
      }
      row.appendChild(nameWrap)
      row.addEventListener('click', function () {
        onSelect(slug)
      })
      list.appendChild(row)
    })
    list.style.height = totalH + 'px'

    body.appendChild(rail)
    body.appendChild(list)
    body.appendChild(panel)

    function elementOfStep(slug) {
      var found = null
      elements.forEach(function (cand) {
        if (cand && cand.slug === slug && (!entry.file || cand.modelFile === entry.file)) found = cand
      })
      return found
    }

    function buildStepCard(el) {
      var rt = (host && host.nnConsole) || GLOBAL.nnConsole
      var ui = (host && host.nnUI) || GLOBAL.nnUI
      if (!el || !rt || typeof rt.elementSheetMount !== 'function') return null
      if (!ui || typeof ui.ElementCard !== 'function') return null
      var values = slotValuesOf(run)
      var sheet = rt.elementSheetMount(doc, el, null, {
        payload: {
          schema: schema,
          model: model,
          viewData: { step: { values: values, onSelectStep: onSelect, runState: state, runId: run && run.id } },
        },
      })
      if (!sheet) return null
      var fields = el.fields && typeof el.fields === 'object' ? el.fields : {}
      return ui.ElementCard(
        {
          id: el.id,
          name: el.name,
          conceptId: el.concept,
          description: el.description,
          fields: Object.keys(fields).map(function (k) {
            return { name: k, value: fields[k] }
          }),
          relations: el.relations || [],
          citations: el.citations,
        },
        { doc: doc, modelId: el.modelId || '', collapsible: false, open: true, head: [], sheet: sheet },
      )
    }

    var focusStep = steps[focus]
    if (focusStep) {
      panel.setAttribute('data-step-panel', focus)
      var focusStatus = statusOf(focus)
      var el = elementOfStep(focus)
      var badge = makeNode(
        doc,
        'span',
        'ptv-badge ' + focusStatus,
        focusStatus === 'definition' ? 'in definition' : focusStatus,
      )
      var focusMark = run ? buildStatusMark(doc, focusStatus) : null
      if (focusMark) badge.insertBefore(focusMark, badge.firstChild)

      // The panel's own head: which step, who carries it out, where it stands, and the way to
      // its element. The element card below it keeps only the step's content.
      var head = makeNode(doc, 'div', 'ptv-panel-head ptv-step-head')
      head.appendChild(makeNode(doc, 'h2', 'ptv-panel-title', spineHumanName(focus, focusStep.name)))
      var focusActor = spineActorOf(focusStep)
      var actorTag = makeNode(doc, 'span', 'ptv-step-actor')
      actorTag.setAttribute('data-actor', focusActor)
      actorTag.appendChild(spineSvgIcon(doc, SPINE_ACTOR_GLYPH[focusActor] || 'cpu', 14))
      actorTag.appendChild(doc.createTextNode(SPINE_ACTOR_LABEL[focusActor]))
      head.appendChild(actorTag)
      head.appendChild(badge)
      if (el) {
        var openBtn = makeNode(doc, 'button', 'ptv-open-element', 'Open element \u2197')
        openBtn.setAttribute('type', 'button')
        openBtn.setAttribute('title', 'Open this step as an element')
        openBtn.addEventListener('click', function () {
          if (!navigateToElementInConsole(doc, model, el)) {
            var rt = (host && host.nnConsole) || GLOBAL.nnConsole
            if (rt && typeof rt.focusElementCard === 'function') rt.focusElementCard(doc, el.id || el.slug)
          }
        })
        head.appendChild(openBtn)
      }
      panel.appendChild(head)

      if (typeof opts.renderBeforeStepCard === 'function') {
        opts.renderBeforeStepCard(panel, focusStep, focus, state, focusStatus)
      }
      var stepCardEl = buildStepCard(el)
      if (stepCardEl) {
        stepCardEl.classList.add('ptv-step-card', 'ptv-step-card--compact')
        stepCardEl.setAttribute('data-step', focus)
        panel.appendChild(stepCardEl)
      } else if (!panel.querySelector('[data-proc-instructions]')) {
        if (focusStep.instructions) {
          panel.appendChild(
            stepInstructions(doc, model, schema, focusStep, run ? slotValuesOf(run) : {}),
          )
        } else {
          panel.appendChild(
            makeNode(doc, 'p', 'ptv-muted ptv-panel-empty', 'This step carries no instructions.'),
          )
        }
      }

      if (typeof opts.renderAfterStepCard === 'function') {
        opts.renderAfterStepCard(panel, focusStep, focus, state, focusStatus)
      }
    }

    return card
  }

  /**
   * Writes the step a person picked into the Navigator hash (`&step=<slug>`), so the address
   * is a deep link to that step. It replaces the entry: picking steps adds no history.
   */
  function writeStepToHash(doc, slug) {
    var loc = doc && doc.location
    var hist = doc && doc.defaultView && doc.defaultView.history
    if (!loc || !hist || typeof hist.replaceState !== 'function') return
    var hash = String(loc.hash || '')
    if (/^#navigator(&|$)/.test(hash)) {
      var params = new URLSearchParams(hash.replace(/^#navigator&?/, ''))
      params.set('step', slug)
      hist.replaceState(null, '', '#navigator&' + params.toString())
      return
    }
    if (hash && hash !== '#') {
      var qIdx = hash.indexOf('?')
      var base = qIdx === -1 ? hash : hash.slice(0, qIdx)
      var qParams = new URLSearchParams(qIdx === -1 ? '' : hash.slice(qIdx + 1))
      qParams.set('step', slug)
      hist.replaceState(null, '', base + '?' + qParams.toString().replace(/\+/g, '%20'))
    }
  }

  /** The Navigator target that opens `el`: its model, concept and address, plus `extra`. */
  function navigatorTargetFor(doc, model, el, extra) {
    var meta = (model && model.meta) || {}
    var focus = el.modelId || ''
    if (!focus && el.id && String(el.id).indexOf('@') > 0) {
      focus = String(el.id).split('@')[0]
    }
    if (!focus && Array.isArray(meta.models) && el.modelFile) {
      for (var i = 0; i < meta.models.length; i++) {
        if (meta.models[i] && meta.models[i].file === el.modelFile) {
          focus = meta.models[i].id
          break
        }
      }
    }
    if (!focus) focus = meta.modelId || meta.model || 'model'
    return Object.assign(
      {
        focus: focus,
        concept: el.concept,
        element: el.id,
        from: doc.location ? doc.location.hash : '',
      },
      extra || {},
    )
  }

  /** Resolves the model id of an element and navigates to it in the generic Navigator. */
  function navigateToElementInConsole(doc, model, el, extra) {
    if (!doc || !el) return false
    var host = (doc && doc.defaultView) || GLOBAL
    var rt = (host && host.nnConsole) || GLOBAL.nnConsole
    if (!rt || typeof rt.openInNavigator !== 'function') return false
    return rt.openInNavigator(doc, navigatorTargetFor(doc, model, el, extra))
  }

  function findElementForProcedure(model, entry) {
    var elements = (model && Array.isArray(model.elements) && model.elements) || []
    if (!entry) return null
    for (var i = 0; i < elements.length; i++) {
      var el = elements[i]
      if (el && el.concept === 'Procedure' && el.modelFile === entry.file) return el
    }
    return null
  }

  /**
   * The name a person knows a procedure by: its element name ("Process Supplier Invoice"), not
   * the title of the document it sits in, which several procedures share ("Administrative
   * Scenario"). Falls back to the document title, then to the file's short name.
   */
  function procedureNameOf(model, entry) {
    if (!entry) return ''
    var el = findElementForProcedure(model, entry)
    return (el && el.name) || entry.title || spineShortProcName(entry.file) || String(entry.file || '')
  }

  /** "20261204T0930" in a run id -> "2026-12-04 09:30"; empty when the id carries no stamp. */
  function runStartStampOf(run) {
    var m = /(\d{4})(\d{2})(\d{2})t(\d{2})(\d{2})/i.exec(String((run && run.id) || ''))
    return m ? m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5] : ''
  }

  /**
   * The Navigator hash that lists the runs of one procedure: the `Procedure Run` concept, its
   * `procedure` field set to the procedure file, as a table, the most recently changed first.
   */
  function procedureRunsHref(file) {
    var query = 'concept:"Procedure Run" procedure:"' + String(file || '') + '"'
    return (
      '#navigator&q=' + encodeURIComponent(query) + '&mode=table&sort=updated_at&dir=desc'
    )
  }

  function findElementForRun(model, run) {
    var elements = (model && Array.isArray(model.elements) && model.elements) || []
    if (!run) return null
    for (var i = 0; i < elements.length; i++) {
      var el = elements[i]
      if (
        el &&
        el.concept === 'Procedure Run' &&
        (String(el.slug) === String(run.id) || (run.file && el.modelFile === run.file))
      ) {
        return el
      }
    }
    return null
  }

  /**
   * Run-to-run links (runs V_0-11-0). A run header may hold `caller`, `<run-id>@<step-slug>`: the
   * Step Run row of the run that called it. Both directions are computed from the payload's runs;
   * nothing is stored on the calling run.
   */
  function runInPayload(model, id) {
    var entries = (model && Array.isArray(model.procedureGraphs) && model.procedureGraphs) || []
    for (var i = 0; i < entries.length; i++) {
      var runs = Array.isArray(entries[i].runs) ? entries[i].runs : []
      for (var j = 0; j < runs.length; j++) {
        if (runs[j] && String(runs[j].id) === String(id)) return { entry: entries[i], run: runs[j] }
      }
    }
    return null
  }

  function runsCalledFrom(model, runId, stepSlug) {
    var address = String(runId) + '@' + String(stepSlug)
    var entries = (model && Array.isArray(model.procedureGraphs) && model.procedureGraphs) || []
    var out = []
    entries.forEach(function (entry) {
      ;(Array.isArray(entry.runs) ? entry.runs : []).forEach(function (run) {
        if (run && run.caller === address) out.push({ entry: entry, run: run })
      })
    })
    return out
  }

  /**
   * A link that opens a run in the Navigator, at a step when one is given. It is a real anchor
   * on the console's own hash form (so it can be copied or opened in a new tab); a plain click
   * navigates in place.
   */
  function runLinkButton(doc, model, run, stepSlug, label) {
    var link = makeNode(doc, 'a', 'ptv-link-btn', label)
    link.setAttribute('data-run-link', run.id)
    if (stepSlug) link.setAttribute('data-run-link-step', stepSlug)
    var host = (doc && doc.defaultView) || GLOBAL
    var rt = (host && host.nnConsole) || GLOBAL.nnConsole
    var extra = stepSlug ? { step: stepSlug } : null
    var el = findElementForRun(model, run)
    var target = el ? navigatorTargetFor(doc, model, el, extra) : null
    link.setAttribute(
      'href',
      target && rt && typeof rt.formatNavigatorHash === 'function' ? rt.formatNavigatorHash(target) : '#',
    )
    link.addEventListener('click', function (ev) {
      var went = el ? navigateToElementInConsole(doc, model, el, extra) : false
      if ((went || !target) && ev && typeof ev.preventDefault === 'function') ev.preventDefault()
    })
    return link
  }

  /** Whether a run is still going: not completed, failed or cancelled. */
  function runIsOpen(run) {
    var st = run && run.state
    return !!st && !run.closed && !TERMINAL_RUN[st.status]
  }

  /**
   * Whose turn a called run is waiting on, as far as its data says: the person (a human step)
   * or the agent. Empty for a run that is over, paused, out of date or without a current step.
   */
  function calledTurnLabel(entry, run) {
    var st = run && run.state
    if (!runIsOpen(run) || st.paused || st.drift || st.crashed) return ''
    var step = entry && entry.graph && entry.graph.steps && entry.graph.steps[st.currentStep]
    if (isHumanStep(step)) return 'Your turn'
    return isSystemStep(step) ? "Agent's turn" : ''
  }

  /** "Called by <address>": a link when the calling run is in the payload, plain text otherwise. */
  function callerFactOf(doc, model, run) {
    var caller = run && run.caller
    if (!caller) return null
    var at = String(caller).indexOf('@')
    var callerRunId = at > 0 ? String(caller).slice(0, at) : String(caller)
    var callerStep = at > 0 ? String(caller).slice(at + 1) : ''
    var fact = makeNode(doc, 'div', 'ptv-fact ptv-run-caller')
    fact.setAttribute('data-run-caller', String(caller))
    fact.appendChild(makeNode(doc, 'div', 'ptv-fact-k', 'Called by'))
    var value = makeNode(doc, 'div', 'ptv-fact-v')
    var found = at > 0 ? runInPayload(model, callerRunId) : null
    if (found) {
      value.appendChild(runLinkButton(doc, model, found.run, callerStep, String(caller)))
    } else {
      value.appendChild(doc.createTextNode(String(caller)))
    }
    fact.appendChild(value)
    return fact
  }

  /** The runs of the payload that this step of this run called, each as a link that opens it. */
  function calledRunsFactOf(doc, model, run, step, stepSlug) {
    if (!run || !step || !step.call) return null
    var called = runsCalledFrom(model, run.id, stepSlug)
    if (!called.length) return null
    var fact = makeNode(doc, 'div', 'ptv-fact ptv-called-runs')
    fact.setAttribute('data-called-runs', String(run.id) + '@' + String(stepSlug))
    fact.appendChild(makeNode(doc, 'div', 'ptv-fact-k', 'Called runs'))
    var value = makeNode(doc, 'div', 'ptv-fact-v')
    called.forEach(function (c) {
      var line = makeNode(doc, 'div', 'ptv-called-run')
      line.appendChild(runLinkButton(doc, model, c.run, '', c.run.id))
      // What the run is, its status and whose turn it is, so the calling step shows whether
      // its call is done and who has to move.
      var procEl = findElementForProcedure(model, c.entry)
      var bits = [(procEl && procEl.name) || c.entry.title || '', sheetRunStatusLabel(c.run)]
      bits.push(calledTurnLabel(c.entry, c.run))
      line.appendChild(
        makeNode(
          doc,
          'span',
          'ptv-called-status',
          bits
            .filter(Boolean)
            .map(function (b) {
              return ' \u00b7 ' + b
            })
            .join(''),
        ),
      )
      value.appendChild(line)
    })
    fact.appendChild(value)
    return fact
  }

  function sheetRunStatusCode(run) {
    var st = run && run.state
    if (!st) return 'unknown'
    if (st.drift) return 'drift'
    if (st.paused) return 'paused'
    if (st.crashed) return 'crashed'
    return st.status || 'open'
  }

  function sheetRunStatusLabel(run) {
    var code = sheetRunStatusCode(run)
    var labels = {
      open: 'Open',
      completed: 'Completed',
      failed: 'Failed',
      cancelled: 'Cancelled',
      paused: 'Paused',
      drift: 'Needs rebase',
      crashed: 'Crashed',
      unknown: 'Unknown',
    }
    return labels[code] || code
  }

  /**
   * Custom sheet for `Procedure` (`procedures/assets/console-sheet-procedure-card.js`).
   * Main tab: Flow (spine diagram + step list + selected Step + Run).
   * Additional first-class sections (in the same `.nn-sheet-tabs` strip before the ⓘ Generic icon):
   *   - Runs (N): generic element table filtered to this procedure's runs
   *   - Overview: summary prose, inputs/outputs, category and additional fields
   */
  function mountProcedureSheet(ctx) {
    var doc = ctx.doc || ctx.container.ownerDocument
    var host = (doc && doc.defaultView) || GLOBAL
    var unit = ctx.unitData || {}
    var fields = unit.fields || {}
    var page = ctx.payload || {}
    var model = page.model || {}
    var schema = page.schema || {}
    var meta = model.meta || {}
    var viewData = ctx.viewData || {}
    var store = sheetResolveStore(ctx)
    var entry = findProcedureEntryForUnit(model, unit, viewData)
    var selectedStep = viewData.focusStep || null
    var noticeText = ''

    ctx.container.innerHTML = ''
    var root = makeNode(doc, 'div', 'nn-proc-sheet')
    root.setAttribute('data-proc-sheet', 'procedure')
    ctx.container.appendChild(root)

    function startRun() {
      if (!store || typeof store.propose !== 'function') {
        noticeText = 'This export is read-only: ask the domain owner to start the run.'
        render()
        return
      }
      var file = (entry && entry.file) || unit.modelFile || ''
      var path = sheetProcedureRef(entry, file)
      var caller = callerForRun(doc, model, file)
      var start = startValuesOf(entry)
      var missingSlots = start.missing
      var params = start.params
      if (missingSlots.length) {
        var dialog = makeNode(doc, 'dialog', 'nn-edit-modal proc-start-dialog')
        dialog.setAttribute('data-proc-sheet-start', '')
        dialog.appendChild(makeNode(doc, 'h2', null, 'Start ' + (unit.name || 'procedure')))
        var inputs = Object.create(null)
        missingSlots.forEach(function (slot) {
          var label = makeNode(doc, 'label', 'proc-start-field', slot.label || slot.name)
          var input = makeNode(doc, 'input', 'proc-start-input')
          input.type = 'text'
          input.required = true
          input.name = slot.name
          label.appendChild(input)
          dialog.appendChild(label)
          inputs[slot.name] = input
        })
        var submit = makeNode(doc, 'button', 'proc-start-submit', 'Start procedure')
        submit.type = 'button'
        submit.addEventListener('click', function () {
          var incomplete = missingSlots.some(function (slot) { return !inputs[slot.name].value.trim() })
          if (incomplete) {
            noticeText = 'Fill in all required start values.'
            return
          }
          missingSlots.forEach(function (slot) { params[slot.name] = inputs[slot.name].value.trim() })
          if (dialog.parentNode) dialog.parentNode.removeChild(dialog)
          submitRun(params, path, caller)
        })
        dialog.appendChild(submit)
        var cancel = makeNode(doc, 'button', 'proc-start-cancel', 'Cancel')
        cancel.type = 'button'
        cancel.addEventListener('click', function () { if (dialog.parentNode) dialog.parentNode.removeChild(dialog) })
        dialog.appendChild(cancel)
        doc.body.appendChild(dialog)
        if (typeof dialog.showModal === 'function') dialog.showModal()
        else dialog.setAttribute('open', '')
        return
      }
      submitRun(params, path, caller)
    }

    function submitRun(params, path, caller) {
      try {
        var id = 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12)
        store.propose({
          kind: 'run_start',
          procedure: path,
          params: params,
          run: id,
          ...(caller ? { caller: caller } : {}),
        })
        noticeText = ''
      } catch (err) {
        noticeText =
          'Could not request the run: ' + (err && err.message ? err.message : String(err))
      }
      render()
      if (!noticeText && isSystemStep(entry.graph.steps[entry.graph.start])) {
        var firstStep = entry.graph.steps[entry.graph.start]
        var firstStepElement = (model.elements || []).find(function (el) {
          return el && el.modelFile === entry.file && el.slug === entry.graph.start
        })
        var taskText = firstStepElement && firstStepElement.description
        var prompt = [
          'Start the requested procedure run from the attached/pasted console changeset.',
          'Procedure: ' + (unit.name || path) + ' (' + path + ')',
          'Active task: 1. ' + (firstStep.name || entry.graph.start),
          'Executor: ' + firstStep.executor,
          'Task instructions:',
          taskText || 'Follow the task definition in the procedure.',
          'Use the run_start request and its supplied values from the changeset, then carry out this task and record the result in the run.',
        ].join('\n\n')
        openSendHandoff(doc, host, { drafts: store.drafts(), prompt: prompt, lead: 'Run requested.' })
      }
    }

    function makeRunButton() {
      var btn = makeNode(doc, 'button', 'ptv-run', 'Run')
      btn.setAttribute('type', 'button')
      btn.setAttribute('data-ptv-run', '')
      btn.title = 'Ask the domain owner to start a run of this procedure'
      if (!entry || !entry.graph) {
        btn.disabled = true
        btn.title = 'No procedure graph is in this export'
      } else {
        btn.addEventListener('click', startRun)
      }
      return btn
    }

    function renderOverview(target) {
      target.innerHTML = ''
      var text = function (v) {
        return v === undefined || v === null ? '' : String(v)
      }
      var ui = host.nnUI || GLOBAL.nnUI
      var wrap = makeNode(doc, 'div', 'ptv-overview')

      // Lead: the procedure's own prose, read as a paragraph rather than a field.
      var summaryText = text(fields.summary).trim()
      var descText = text(unit.description).trim()
      if (summaryText || descText) {
        var lead = makeNode(doc, 'div', 'ptv-overview-lead')
        if (summaryText) lead.appendChild(renderUiMarkdown(doc, host, summaryText))
        if (descText && descText !== summaryText) lead.appendChild(renderUiMarkdown(doc, host, descText))
        wrap.appendChild(lead)
      }

      // Facts: the shape of the flow and how often it ran, at a glance.
      var graphSteps = entry && entry.graph ? entry.graph.steps || {} : null
      var categoryText = text(fields.category).trim()
      if (graphSteps || categoryText) {
        var facts = makeNode(doc, 'div', 'ptv-overview-facts')
        function fact(label, value) {
          var tile = makeNode(doc, 'div', 'ptv-overview-fact')
          tile.appendChild(makeNode(doc, 'span', 'ptv-overview-fact-value', String(value)))
          tile.appendChild(makeNode(doc, 'span', 'ptv-overview-fact-label', label))
          facts.appendChild(tile)
        }
        if (graphSteps) {
          var slugs = Object.keys(graphSteps)
          var humans = slugs.filter(function (s) {
            return graphSteps[s] && graphSteps[s].executor === 'human'
          }).length
          var decisions = slugs.filter(function (s) {
            return graphSteps[s] && graphSteps[s].decision
          }).length
          fact('Steps', slugs.length)
          fact('Human steps', humans)
          fact('Decisions', decisions)
          fact('Runs', entry && Array.isArray(entry.runs) ? entry.runs.length : 0)
        }
        if (categoryText) {
          var cat = makeNode(doc, 'div', 'ptv-overview-fact ptv-overview-fact--tag')
          if (ui && typeof ui.TagRow === 'function') {
            cat.appendChild(ui.TagRow({ tags: [categoryText] }, { doc: doc }))
          } else {
            cat.appendChild(makeNode(doc, 'span', 'ptv-overview-fact-value', categoryText))
          }
          cat.appendChild(makeNode(doc, 'span', 'ptv-overview-fact-label', 'Category'))
          facts.appendChild(cat)
        }
        wrap.appendChild(facts)
      }

      // Contract: what goes in, what comes out — side by side, read left to right. Both sides are
      // derived from the step graph (nn-core `procedureGraph`), never declared in the header.
      var derivedIn = derivedInputsOf(entry)
      var derivedOut = derivedOutputsOf(entry)
      if (derivedIn.items.length || derivedOut.items.length) {
        var io = makeNode(doc, 'div', 'ptv-overview-io')
        if (derivedIn.items.length)
          io.appendChild(ioColumn('inputs', 'Inputs', derivedIn.items, false))
        if (derivedIn.items.length && derivedOut.items.length)
          io.appendChild(makeNode(doc, 'span', 'ptv-overview-io-arrow', '→'))
        if (derivedOut.items.length) {
          var outCol = ioColumn('outputs', 'Outputs', derivedOut.items, true)
          if (derivedOut.handoffs.length)
            outCol.appendChild(
              makeNode(
                doc,
                'p',
                'ptv-overview-io-note',
                'Includes ' +
                  derivedOut.handoffs.length +
                  ' intermediate handoff' +
                  (derivedOut.handoffs.length === 1 ? '' : 's') +
                  ' a later step reads.',
              ),
            )
          io.appendChild(outCol)
        }
        wrap.appendChild(io)
      }

      /** One side of the contract: the derived chips, in the order the steps declare them. */
      function ioColumn(key, heading, items, isOutput) {
        var col = makeNode(doc, 'section', 'ptv-overview-io-col')
        col.setAttribute('data-ptv-io', key)
        col.appendChild(makeNode(doc, 'h4', 'ptv-overview-heading', heading))
        var list = makeNode(doc, 'div', 'proc-artifact-list ptv-overview-io-list')
        items.forEach(function (item) {
          var chip = makeNode(doc, 'div', 'proc-artifact')
          chip.setAttribute('data-proc-artifact', item.slug)
          if (item.slot) chip.setAttribute('data-proc-slot', item.slug)
          if (isOutput) chip.setAttribute('data-proc-final', item.final ? 'final' : 'handoff')
          chip.appendChild(makeNode(doc, 'span', 'proc-artifact-name', item.name || item.slug))
          if (isOutput)
            chip.appendChild(
              makeNode(doc, 'span', 'proc-artifact-state', item.final ? 'final' : 'handoff'),
            )
          list.appendChild(chip)
        })
        col.appendChild(list)
        return col
      }

      // Anything else the bluepriNNt declares, in the console's own field rows.
      var placed = {
        summary: true,
        short_name: true,
        sources: true,
        source: true,
        category: true,
      }
      var rest = Object.keys(fields).filter(function (k) {
        return !placed[k] && text(fields[k]).trim() !== ''
      })
      if (rest.length) {
        var otherBlock = makeNode(doc, 'section', 'ptv-overview-more')
        otherBlock.appendChild(makeNode(doc, 'h4', 'ptv-overview-heading', 'More fields'))
        otherBlock.appendChild(renderUiFieldRows(doc, host, unit, schema, fields, rest))
        wrap.appendChild(otherBlock)
      }

      if (!wrap.children.length) {
        wrap.appendChild(makeNode(doc, 'p', 'empty-state', 'No overview fields recorded.'))
      }
      target.appendChild(wrap)
    }

    function renderProcedureRuns(target) {
      target.innerHTML = ''
      var runs = entry && Array.isArray(entry.runs) ? entry.runs : []
      var wrap = makeNode(doc, 'section', 'ptv-proc-runs-section')
      wrap.setAttribute('data-procedure-runs', '')
      if (!runs.length) {
        var emptyBox = makeNode(doc, 'div', 'empty-state ptv-empty-runs')
        emptyBox.appendChild(
          makeNode(
            doc,
            'p',
            null,
            unsentRuns
              ? unsentRuns + (unsentRuns === 1 ? ' run is' : ' runs are') + ' prepared here and not sent yet.'
              : 'No runs recorded for this procedure yet.',
          ),
        )
        emptyBox.appendChild(makeRunButton())
        wrap.appendChild(emptyBox)
        target.appendChild(wrap)
        return
      }
      // The runs are elements of the `Procedure Run` concept, so their list is the Navigator
      // filtered to this procedure, newest first. Status, seq, current_step and the dates are
      // fields of those elements (the exporter derives the last three), so the filtered table
      // shows and sorts them like any other and this section keeps no table of its own.
      var link = makeNode(
        doc,
        'a',
        'btn btn-sm ptv-runs-link',
        runs.length + (runs.length === 1 ? ' run' : ' runs') + ' of this procedure \u2192',
      )
      link.setAttribute('data-procedure-runs-link', '')
      link.setAttribute('href', procedureRunsHref(entry.file))
      wrap.appendChild(link)
      wrap.appendChild(
        makeNode(
          doc,
          'p',
          'ptv-muted ptv-runs-hint',
          'Opens the Navigator filtered to this procedure, newest first.',
        ),
      )
      target.appendChild(wrap)
    }

    var runsCount = entry && Array.isArray(entry.runs) ? entry.runs.length : 0
    // A run prepared in this console is a draft until it is sent, but it is already a run the
    // person can open: the tab counts it.
    function unsentRunStarts() {
      if (!entry || !store || typeof store.drafts !== 'function') return []
      var file = sheetProcedurePath(entry.file || unit.modelFile || '')
      return (store.drafts() || []).filter(function (d) {
        return (
          d && d.kind === 'run_start' && d.run && d.procedure === file &&
          !(entry.runs || []).some(function (r) { return r.id === d.run })
        )
      })
    }
    var unsentRuns = unsentRunStarts().length
    if (typeof ctx.addSection === 'function' && entry) {
      ctx.addSection({
        id: 'runs',
        title: 'Runs (' + (runsCount + unsentRuns) + ')',
        hint: 'Runs recorded for this procedure',
        mount: renderProcedureRuns,
        onShow: renderProcedureRuns,
      })
      ctx.addSection({
        id: 'overview',
        title: 'Overview',
        hint: 'Procedure summary, inputs and expected outputs',
        mount: renderOverview,
      })
    }

    function render() {
      root.innerHTML = ''
      if (!entry || !entry.graph) {
        renderOverview(root)
        return
      }
      var file = sheetProcedurePath(entry.file || unit.modelFile || '')
      var drafts = store && typeof store.drafts === 'function' ? store.drafts() : []
      var localStart = drafts.slice().reverse().find(function (d) {
        return d && d.kind === 'run_start' && d.run && d.procedure === file &&
          !(entry.runs || []).some(function (r) { return r.id === d.run })
      })
      if (localStart) {
        var core = sheetResolveCore(doc)
        var runModel = { state: 'open', seq: 1, procedure: file, defRev: entry.graph.defRev, params: localStart.params || {}, steps: {}, artifacts: {}, inputs: {} }
        var state = core && core.project({ graph: entry.graph, model: runModel }, [], { defRev: entry.graph.defRev })
        if (!state) {
          var startSlug = entry.graph.start
          var provisionalSteps = {}
          provisionalSteps[startSlug] = { status: 'active', attempt: 1 }
          state = {
            status: 'open',
            currentStep: startSlug,
            path: [startSlug],
            allowedNext: [],
            steps: provisionalSteps,
            artifacts: {},
            inputs: {},
          }
        }
        if (state) {
          var provisional = { id: localStart.run, seq: 1, defRev: entry.graph.defRev, params: localStart.params || {}, model: runModel, state: state, requests: {}, provisional: true }
          var firstHuman = isHumanStep(entry.graph.steps[entry.graph.start])
          var notice = makeNode(doc, 'div', 'ptv-notice', firstHuman
            ? 'Procedure Run prepared locally. You can complete your first task now. Your work will be sent when the next participant needs it.'
            : 'Procedure Run prepared locally. The first task belongs to an agent: press Copy in the top bar to send it with your pending changes.')
          notice.setAttribute('role', 'status')
          root.appendChild(notice)
          var runPanel = makeNode(doc, 'div', 'ptv-provisional-run')
          root.appendChild(runPanel)
          mountRunSheet({ doc: doc, container: runPanel, payload: page, unitData: { name: localStart.run, fields: {} }, viewData: { entry: entry, run: provisional, embeddedInProcedure: true }, store: store })
          return
        }
        noticeText = 'This console cannot prepare the run locally. Send the start request to the domain administrator.'
      }
      var stepCount = Object.keys(entry.graph.steps || {}).length

      var bar = makeNode(doc, 'div', 'ptv-sheet-head')
      var titleWrap = makeNode(doc, 'div', 'ptv-sheet-title-wrap')
      var scopeRow = makeNode(doc, 'div', 'ptv-sheet-heading-row')
      scopeRow.appendChild(buildScopeChip(doc, 'definition', 'Definition'))
      titleWrap.appendChild(scopeRow)
      var subParts = []
      if (fields.category) subParts.push(String(fields.category))
      subParts.push(stepCount + (stepCount === 1 ? ' step' : ' steps'))
      if (runsCount) subParts.push(runsCount + (runsCount === 1 ? ' run' : ' runs'))
      titleWrap.appendChild(makeNode(doc, 'div', 'ptv-sheet-meta', subParts.join(' · ')))
      if (fields.summary && String(fields.summary).trim()) {
        titleWrap.appendChild(makeNode(doc, 'p', 'ptv-sheet-summary', String(fields.summary)))
      }
      bar.appendChild(titleWrap)

      var actions = makeNode(doc, 'div', 'ptv-sheet-actions')
      actions.appendChild(makeRunButton())
      bar.appendChild(actions)
      root.appendChild(bar)

      if (noticeText) root.appendChild(makeNode(doc, 'div', 'ptv-notice', noticeText))

      root.appendChild(
        renderSpineWorkspace({
          doc: doc,
          entry: entry,
          run: null,
          state: null,
          selected: selectedStep,
          onSelect: function (slug) {
            selectedStep = slug
            render()
          },
          model: model,
          schema: schema,
        }),
      )
    }

    render()
    return { onShow: function () {} }
  }

  /**
   * Custom sheet for `Procedure Run` (`runs/assets/console-sheet-procedure-run.js`).
   * Renders the same 3-column spine/list/step anatomy enriched with live draft projection
   * (`nnProcedureCore`), Your Turn response controls (decisions, deliverables, wait/fail, handoff),
   * untaken steps always dimmed, and run facts.
   */
  function mountRunSheet(ctx) {
    var doc = ctx.doc || ctx.container.ownerDocument
    var host = (doc && doc.defaultView) || GLOBAL
    var unit = ctx.unitData || {}
    var fields = unit.fields || {}
    var page = ctx.payload || {}
    var model = page.model || {}
    var schema = page.schema || {}
    var viewData = ctx.viewData || {}
    var surface = viewData.surface === 'view' ? 'view' : 'card'
    // True when the procedure sheet draws this run in place: it already is the procedure, so
    // the run neither links back to it nor repeats the agent note its own banner gives.
    var embedded = !!viewData.embeddedInProcedure
    var store = sheetResolveStore(ctx)
    var found = findRunForUnit(model, unit, viewData)
    var entry = found ? found.entry : null
    var run = found ? found.run : null

    var selectedStep = viewData.focusStep || null
    // Untaken steps are always dimmed: a toggle for it was noise on every run sheet.
    var dimOff = true
    var activeCardTab = 'summary'
    var actionError = ''
    // What the person typed and has not recorded yet (deliverables and notes), kept per run in
    // this browser so a step switch or a reload does not lose it.
    var typedKey =
      'nn-step-typed:' + ((model.meta && model.meta.workspaceId) || '') + ':' + (run ? run.id : '')
    var typedStore = null
    try {
      typedStore = (doc.defaultView && doc.defaultView.localStorage) || null
    } catch {
      typedStore = null
    }
    var outputDrafts = {}
    try {
      outputDrafts = JSON.parse((typedStore && typedStore.getItem(typedKey)) || '{}') || {}
    } catch {
      outputDrafts = {}
    }
    function saveTyped() {
      try {
        if (typedStore) typedStore.setItem(typedKey, JSON.stringify(outputDrafts))
      } catch {
        /* storage full or blocked: the text stays in memory */
      }
    }
    // The fills editors of the step panel on screen, or null when it draws none.
    var fillsCtl = null
    // True while a fill editor writes its draft: the store change that makes must not redraw.
    var fillCommitting = false

    ctx.container.innerHTML = ''
    var root = makeNode(doc, 'div', 'nn-proc-sheet nn-exec-sheet nn-proc-sheet-' + surface)
    root.setAttribute('data-proc-sheet', 'execution')
    ctx.container.appendChild(root)

    function allDrafts() {
      if (!store || typeof store.drafts !== 'function') return []
      var list = store.drafts()
      return Array.isArray(list) ? list : []
    }

    function liveState() {
      if (!run) return null
      var recorded = run.state || null
      if (!entry || !entry.graph) return recorded
      var drafts = draftRequestsFor(allDrafts(), run.id)
      if (!drafts.length) return recorded
      var c = sheetResolveCore(doc)
      var projected = projectRun(c, entry.graph, run, drafts)
      return projected || recorded
    }

    function stepsMap() {
      return (entry && entry.graph && entry.graph.steps) || {}
    }

    function stepNameOf(slug) {
      var s = stepsMap()[slug]
      return (s && s.name) || slug
    }

    function runSeqOf() {
      if (run && typeof run.seq === 'number') return run.seq
      if (run && run.model && typeof run.model.seq === 'number') return run.model.seq
      return Number(fields.seq || 0) || 0
    }

    function pendingRequestForStep(stepSlug) {
      if (!run || !stepSlug) return null
      var all = recordedRequestsOf(run).concat(draftRequestsFor(allDrafts(), run.id))
      for (var i = all.length - 1; i >= 0; i--) {
        if (all[i].status === 'pending' && all[i].step === stepSlug) return all[i]
      }
      return null
    }

    /**
     * The newest request made on this step when the runner refused it (rejected, or found out
     * of date), or null. A request made after it, recorded or still a draft, replaces it: the
     * person has already answered again.
     */
    function lastRefusedRequestOn(stepSlug) {
      if (!run || !stepSlug) return null
      var onStep = recordedRequestsOf(run)
        .concat(draftRequestsFor(allDrafts(), run.id))
        .filter(function (r) {
          return r.step === stepSlug
        })
      var last = onStep[onStep.length - 1]
      return last && (last.status === 'rejected' || last.status === 'stale') ? last : null
    }

    /** A runner reason as plain words: the `CODE: ` prefix and the closing full stops gone. */
    function plainReason(reason) {
      return String(reason || '')
        .replace(/^[A-Z][A-Z0-9_]+:\s*/, '')
        .replace(/[.\s]+$/, '')
    }

    /**
     * The request on `stepSlug` the runner refused because the run was paused, if one is on
     * record since the step's last accepted answer: the cause a later request on the step
     * (rejected as out of date once the run resumed) must not hide.
     */
    function pauseRefusalOn(stepSlug) {
      var onStep = recordedRequestsOf(run)
        .concat(draftRequestsFor(allDrafts(), run.id))
        .filter(function (r) {
          return r.step === stepSlug
        })
      var found = null
      for (var i = onStep.length - 1; i >= 0; i--) {
        if (onStep[i].status === 'done') break
        if (onStep[i].status === 'rejected' && /^RUN_PAUSED\b/.test(String(onStep[i].reason || '')))
          found = onStep[i]
      }
      return found
    }

    /** What the person reads when their answer on a step was refused: the real cause first. */
    function refusalSentence(refused, stepSlug) {
      var tail = '. Answer it again below.'
      var outcome = refused.outcome ? ' (' + refused.outcome + ')' : ''
      var paused = pauseRefusalOn(stepSlug)
      if (paused) {
        return (
          'Your answer on this step' +
          (paused.outcome ? ' (' + paused.outcome + ')' : outcome) +
          ' was not applied because the run was paused' +
          tail
        )
      }
      return (
        (refused.status === 'stale'
          ? 'Your answer on this step was out of date and was not applied'
          : 'Your answer on this step was not accepted') +
        outcome +
        ': ' +
        (plainReason(refused.reason) || 'no reason was recorded') +
        tail
      )
    }

    /**
     * What the run records about its pause, said to a person: who paused it and when when the
     * runner's refusal says so, and the latest request it refused because of the pause. The
     * engine stores no pause note, so this is all there is. Empty when nothing is on record.
     */
    function pauseRefusalOfRun() {
      var found = null
      recordedRequestsOf(run).forEach(function (r) {
        if (r.status === 'rejected' && /^RUN_PAUSED\b/.test(String(r.reason || ''))) found = r
      })
      return found
    }

    /**
     * The pause the runner stored with the run (`{ by, at, reason? }`), or null for a run that
     * carries none (paused before the runner stored it).
     */
    function pauseRecordOf(state) {
      var p =
        (state && state.pause) || (run && run.state && run.state.pause) || (run && run.pause) || null
      return p && typeof p === 'object' && (p.by || p.at || p.reason) ? p : null
    }

    function pauseReasonOfRun() {
      var found = pauseRefusalOfRun()
      if (!found) return ''
      var reason = String(found.reason || '')
      var by = /\bpaused by ([^\s;,()]+)/.exec(reason)
      var at = /\bat (\d{4}-\d{2}-\d{2}T[0-9:.]+Z?)/.exec(reason)
      var when = at ? plainTimestamp(at[1]) : ''
      var head = 'Run is paused' + (by ? ' by ' + by[1] : '') + (when ? ' since ' + when : '') + '.'
      var tail = ' Request ' + found.id + ' was refused while the run was paused.'
      if (/no pause reason is recorded/i.test(reason)) tail += ' No pause reason was recorded.'
      return head + tail
    }

    function nextRequestIdForRun() {
      var max = 0
      recordedRequestsOf(run)
        .concat(draftRequestsFor(allDrafts(), run.id))
        .forEach(function (r) {
          var m = /^q-(\d+)$/.exec(String(r.id))
          if (m) max = Math.max(max, Number(m[1]))
        })
      return 'q-' + String(max + 1).padStart(3, '0')
    }

    function proposeRunRequest(reqFields) {
      var name = nextRequestIdForRun()
      return store.propose({
        kind: 'new',
        knowledge_id: run.id,
        concept: 'Step Request',
        element: name,
        proposed: JSON.stringify(reqFields),
        element_slug: name,
      })
    }

    function allowedActionsFor(state) {
      if (!state || !run || run.closed || TERMINAL_RUN[state.status]) return []
      if (state.drift) return ['rebase']
      if (state.paused) return ['resume']
      var out = []
      var cur = state.currentStep
      if (cur && stepsMap()[cur]) {
        var st = state.steps && state.steps[cur] ? state.steps[cur].status : 'pending'
        if (st === 'active' || st === 'waiting') {
          if (st === 'active') out.push('wait')
          out.push('complete', 'fail')
        }
        if (st !== 'active' && st !== 'waiting') out.push('start')
      }
      return out
    }

    /**
     * The edges leaving the current step, each with its label. They are a property of the
     * procedure graph, so they do not depend on the fold that produced `state`.
     */
    function edgesOf(state) {
      var def = state && state.currentStep ? stepsMap()[state.currentStep] : null
      if (def && Array.isArray(def.edges) && def.edges.length) return def.edges
      return Array.isArray(state && state.allowedNext) ? state.allowedNext : []
    }

    function outcomeChoicesFor(state) {
      var targets = edgesOf(state)
      var choices = []
      targets.forEach(function (t) {
        if (!t.guard || t.guard.kind !== 'outcome') return
        choices.push({ outcome: t.guard.token, next: t.to, label: labelOfToken(t.guard.token) })
      })
      return choices
    }

    /** The edges that wait on an artifact: shown as information, never as a button. */
    function guardedEdgesOf(state) {
      return edgesOf(state).filter(function (t) {
        return t.guard && t.guard.kind === 'artifact'
      })
    }

    function outputDefOf(slug) {
      var defs = (entry && entry.graph && entry.graph.artifacts) || {}
      return defs[slug] || null
    }

    // ---- fills:: the fields of an element artifact a step completes ----

    /** The element address of an `element` artifact in this run, or '' while it is unknown. */
    function fillAddressOf(artifact, state) {
      var row = state && state.artifacts && state.artifacts[artifact]
      var def = outputDefOf(artifact)
      var address = row && row.value ? String(row.value) : ''
      if (!address && def && def.at) {
        var values = slotValuesOf(run)
        var unresolved = false
        address = String(def.at).replace(SLOT_RE, function (whole, name) {
          if (!Object.prototype.hasOwnProperty.call(values, name)) unresolved = true
          return values[name]
        })
        if (unresolved) address = ''
      }
      var at = address.indexOf('@')
      return at > 0 && at < address.length - 1 ? address : ''
    }

    function fillElementOf(address) {
      var at = address.indexOf('@')
      var modelPart = address.slice(0, at)
      var slug = address.slice(at + 1)
      var elements = Array.isArray(model.elements) ? model.elements : []
      var bySlug = null
      for (var i = 0; i < elements.length; i++) {
        var el = elements[i]
        if (!el) continue
        if (String(el.id) === address) return el
        if (
          !bySlug &&
          String(el.slug) === slug &&
          (String(el.modelId) === modelPart || String(el.id).split('@')[0] === modelPart)
        )
          bySlug = el
      }
      return bySlug
    }

    function fillFieldValueOf(el, field) {
      var raw = el.rawFields && typeof el.rawFields === 'object' ? el.rawFields : null
      if (raw && Object.prototype.hasOwnProperty.call(raw, field)) return raw[field]
      return el.fields && typeof el.fields === 'object' ? el.fields[field] : undefined
    }

    /** The correction drafts the person holds on one field of one element. */
    function fieldDraftsOf(el, field) {
      return allDrafts().filter(function (d) {
        return (
          d &&
          d.kind === 'correction' &&
          d.field === field &&
          String(d.element_id) === String(el.id)
        )
      })
    }

    function fillIsFilled(value) {
      if (value === undefined || value === null) return false
      if (Array.isArray(value)) return value.length > 0
      return String(value).trim() !== ''
    }

    /** The elements a `reference` field may name, as the console payload lists them. */
    var fillRefIndex = null
    function fillReferenceCandidates(def) {
      var UI = host.nnUI || GLOBAL.nnUI
      if (!UI || typeof UI.buildReferenceIndex !== 'function') return []
      if (typeof UI.referenceCandidates !== 'function') return []
      if (!fillRefIndex) {
        var elements = Array.isArray(model.elements) ? model.elements : []
        var collections =
          model.collections && typeof model.collections === 'object' ? model.collections : {}
        if (!Object.keys(collections).length) {
          collections = {}
          elements.forEach(function (e) {
            if (!e || !e.concept || !e.id) return
            var list = collections[e.concept] || (collections[e.concept] = [])
            if (list.indexOf(e.id) === -1) list.push(e.id)
          })
        }
        fillRefIndex = UI.buildReferenceIndex({
          models: model.meta && model.meta.models,
          collections: collections,
          elements: elements,
        })
      }
      return UI.referenceCandidates(fillRefIndex, def && def.target_concepts, '')
    }

    function fillValueText(value) {
      if (!fillIsFilled(value)) return ''
      return Array.isArray(value) ? value.join(', ') : String(value)
    }

    function fillSameValue(a, b) {
      return fillValueText(a) === fillValueText(b)
    }

    /** One entry per field the step fills: where it lives, its definition, and what it holds. */
    function fillViewsOf(step, state) {
      var rt = host.nnConsole || GLOBAL.nnConsole
      return ((step && step.fills) || []).map(function (f) {
        var address = fillAddressOf(f.artifact, state)
        var el = address ? fillElementOf(address) : null
        var stored = el ? fillFieldValueOf(el, f.field) : undefined
        var drafts = el ? fieldDraftsOf(el, f.field) : []
        var draft = drafts.length ? drafts[drafts.length - 1] : null
        var def = el && rt && typeof rt.fieldDefOf === 'function' ? rt.fieldDefOf(schema, el.concept, f.field) : null
        var value = draft ? draft.proposed : stored
        return {
          key: f.artifact + '.' + f.field,
          artifact: f.artifact,
          field: f.field,
          label: labelOfToken(f.field),
          address: address,
          element: el,
          def: def,
          stored: stored,
          value: value,
          current: value,
        }
      })
    }

    function fillDraftCountOf(step, state) {
      var n = 0
      fillViewsOf(step, state).forEach(function (v) {
        if (v.element) n += fieldDraftsOf(v.element, v.field).length
      })
      return n
    }

    /**
     * The editors of a step's fields, appended to `hostEl`. An edit becomes a correction draft
     * on the element field (the draft any edit of that element makes, sent with the rest in
     * one changeset); `flush()` takes what was typed but not committed yet, `missing()` lists
     * the fields that still hold nothing.
     */
    function renderFillEditors(hostEl, step, slug, state, onChange) {
      var UI = host.nnUI || GLOBAL.nnUI
      var views = fillViewsOf(step, state)
      var section = makeNode(doc, 'div', 'proc-fills')
      section.setAttribute('data-proc-fills', slug)
      var names = []
      views.forEach(function (v) {
        var who = v.element ? v.element.name || v.element.slug : v.address || v.artifact
        if (names.indexOf(who) === -1) names.push(who)
      })
      section.appendChild(makeNode(doc, 'div', 'proc-start-label', 'Fill in: ' + names.join(', ')))
      var errorLine = makeNode(doc, 'div', 'proc-action-error proc-fills-error')
      var editors = []

      function setValue(v, value) {
        // The editors already hold what was typed and `onChange` refreshes the gating, so the
        // store change this makes must not redraw the card: a redraw drops the focus from the
        // field the person is moving to, and what they type next is lost (#1737 NEW-7).
        fillCommitting = true
        try {
          fieldDraftsOf(v.element, v.field).forEach(function (d) {
            if (typeof store.remove === 'function') store.remove(d.id)
          })
          if (!fillSameValue(value, v.stored)) {
            store.propose({
              kind: 'correction',
              elementId: v.element.id,
              field: v.field,
              proposed: value,
            })
          }
        } finally {
          fillCommitting = false
        }
        v.current = value
      }

      function commit(v, res) {
        if (res.error) {
          errorLine.textContent = v.label + ': ' + res.error
          onChange()
          return
        }
        errorLine.textContent = ''
        try {
          setValue(v, res.value)
        } catch (err) {
          errorLine.textContent = String(err && err.message ? err.message : err)
        }
        onChange()
      }

      views.forEach(function (v) {
        var row = makeNode(doc, 'div', 'proc-fill proc-start-field')
        row.setAttribute('data-proc-fill', v.key)
        row.appendChild(makeNode(doc, 'div', 'proc-start-label', v.label))
        var type =
          (v.def && v.def.type) ||
          (typeof v.value === 'number' ? 'number' : typeof v.value === 'boolean' ? 'boolean' : 'string')
        var editor =
          v.element && UI && typeof UI.FieldEditor === 'function'
            ? UI.FieldEditor(
                {
                  type: type,
                  value: v.value,
                  options: v.def && v.def.options,
                  multiple: !!(v.def && v.def.multiple),
                  candidates: type === 'reference' ? fillReferenceCandidates(v.def) : [],
                  allowAddress: true,
                  modelId: v.element.modelId || (model.meta && model.meta.modelId),
                  onChange: function (res) {
                    commit(v, res)
                  },
                },
                { doc: doc },
              )
            : null
        v.type = type
        if (editor && editor.editable) {
          v.hasControl = true
          editor.node.setAttribute('data-nn-field', v.field)
          editor.node.setAttribute('aria-label', v.label)
          row.appendChild(editor.node)
          editors.push({ view: v, editor: editor })
        } else if (editor) {
          row.appendChild(editor.node)
        } else {
          row.appendChild(
            makeNode(
              doc,
              'div',
              'proc-hint',
              'The element ' + (v.address || v.artifact) + ' is not in this export.',
            ),
          )
        }
        section.appendChild(row)
      })
      section.appendChild(errorLine)
      hostEl.appendChild(section)

      return {
        views: views,
        flush: function () {
          for (var i = 0; i < editors.length; i++) {
            var res = editors[i].editor.read()
            if (res.error) return { error: editors[i].view.label + ': ' + res.error }
            if (!fillSameValue(res.value, editors[i].view.current)) {
              try {
                setValue(editors[i].view, res.value)
              } catch (err) {
                return { error: String(err && err.message ? err.message : err) }
              }
            }
          }
          return {}
        },
        missing: function () {
          // A checkbox is an explicit control: unticked it says false, and false is a value
          // (nn-mcp's FILLS_INCOMPLETE counts a stored false as filled). Completing writes the
          // false the person saw, so the element holds it when the runner reads it.
          return views.filter(function (v) {
            if (v.type === 'boolean' && v.hasControl) return false
            return !fillIsFilled(v.current)
          })
        },
      }
    }

    /** The same fields as plain values: a step that is not the person's turn, or a closed run. */
    function renderFillValues(panel, step, slug, state) {
      var views = fillViewsOf(step, state)
      if (!views.length) return
      var section = makeNode(doc, 'section', 'exec-step-card proc-fills proc-fills-values')
      section.setAttribute('data-proc-fills', slug)
      section.appendChild(makeNode(doc, 'div', 'proc-start-label', 'Fields this step fills'))
      views.forEach(function (v) {
        var row = makeNode(doc, 'div', 'proc-fill exec-step-fact')
        row.setAttribute('data-proc-fill', v.key)
        row.appendChild(makeNode(doc, 'span', 'proc-fill-label', v.label + ': '))
        var text = fillValueText(v.value)
        var value = makeNode(
          doc,
          'span',
          text ? 'proc-fill-value' : 'proc-fill-value proc-fill-empty',
          text || 'Not filled yet',
        )
        value.setAttribute('data-proc-fill-value', '')
        row.appendChild(value)
        section.appendChild(row)
      })
      panel.appendChild(section)
    }

    function outputLabelOf(slug) {
      var def = outputDefOf(slug)
      return (def && def.name) || slug
    }

    function pendingOutputsOf(state, slug) {
      var step = stepsMap()[slug]
      var rows = (state && state.artifacts) || {}
      return ((step && step.outputs) || []).filter(function (a) {
        var def = outputDefOf(a)
        if (!def || (def.kind && def.kind !== 'file')) return false
        var row = rows[a]
        return !(row && row.status === 'validated' && row.step === slug)
      })
    }

    function outputDraftOf(step, artifact) {
      return outputDrafts[step + '\u0000' + artifact] || { text: '', name: '' }
    }

    function setOutputDraft(step, artifact, patch) {
      var key = step + '\u0000' + artifact
      var cur = outputDrafts[key] || { text: '', name: '' }
      outputDrafts[key] = {
        text: patch.text !== undefined ? patch.text : cur.text,
        name: patch.name !== undefined ? patch.name : cur.name,
      }
      saveTyped()
    }

    function missingOutputsOf(state, step) {
      return pendingOutputsOf(state, step).filter(function (a) {
        var def = outputDefOf(a)
        return def && def.required !== false && !outputDraftOf(step, a).text.trim()
      })
    }

    function requestedOutputsOf(state, step) {
      var missing = missingOutputsOf(state, step)
      if (missing.length) {
        return {
          error:
            'Write or load the required deliverable before completing: ' +
            missing.map(outputLabelOf).join(', ') +
            '.',
        }
      }
      var map = {}
      var any = false
      var tooBig = []
      pendingOutputsOf(state, step).forEach(function (a) {
        var draft = outputDraftOf(step, a)
        if (!draft.text.trim()) return
        if (sheetUtf8Length(draft.text) > SHEET_OUTPUT_MAX_BYTES) tooBig.push(outputLabelOf(a))
        var item = {}
        var name = draft.name.trim()
        if (name) item.name = name
        item.text = draft.text
        map[a] = item
        any = true
      })
      if (tooBig.length) {
        return {
          error:
            'A deliverable is larger than 256 KiB and cannot be sent from the console: ' +
            tooBig.join(', ') +
            '.',
        }
      }
      return { value: any ? JSON.stringify(map) : null }
    }

    function recordStepAction(action, state, errorEl, pickedOutcome, hostEl, startFirst) {
      actionError = ''
      if (errorEl) errorEl.textContent = ''
      var step = state.currentStep
      var reqFields = {
        status: 'pending',
        action: action,
        step: step,
        base_seq: runSeqOf(),
      }
      var noteField =
        hostEl && hostEl.querySelector ? hostEl.querySelector('[data-proc-request-value]') : null
      var given = noteField && noteField.value ? String(noteField.value).trim() : ''
      if (action === 'fail' || action === 'wait') {
        if (!given) {
          if (errorEl) {
            errorEl.textContent =
              action === 'wait'
                ? 'A waiting step names who or what it waits on: write it in the note.'
                : 'A failed step names why it failed: write it in the note.'
          }
          if (noteField && noteField.focus) noteField.focus()
          return
        }
        reqFields.requested_value = given
      }
      if (action === 'complete') {
        var targets = edgesOf(state)
        if (targets.length > 1) {
          if (!pickedOutcome) {
            if (errorEl) {
              errorEl.textContent =
                'This step branches: choose which branch the outcome takes before completing it.'
            }
            return
          }
          var chosen = outcomeChoicesFor(state).filter(function (c) {
            return c.outcome === pickedOutcome
          })[0]
          if (!chosen) {
            if (errorEl) {
              errorEl.textContent =
                '"' + pickedOutcome + '" does not select a known branch of this step.'
            }
            return
          }
          reqFields.requested_outcome = chosen.outcome
        }
        if (given) reqFields.requested_value = given
        if (fillsCtl) {
          var flushed = fillsCtl.flush()
          var empty = fillsCtl.missing()
          var fillError =
            flushed.error ||
            (empty.length
              ? 'Fill these fields before completing: ' +
                empty
                  .map(function (v) {
                    return v.label
                  })
                  .join(', ') +
                '.'
              : '')
          if (fillError) {
            if (errorEl) errorEl.textContent = fillError
            return
          }
        }
        var outs = requestedOutputsOf(state, step)
        if (outs.error) {
          if (errorEl) errorEl.textContent = outs.error
          return
        }
        if (outs.value) reqFields.requested_outputs = outs.value
      }
      var saved
      var startDraft
      try {
        if (startFirst) {
          startDraft = proposeRunRequest({
            status: 'pending',
            action: 'start',
            step: step,
            base_seq: reqFields.base_seq,
          })
        }
        saved = proposeRunRequest(reqFields)
        if (!saved && startDraft && typeof store.remove === 'function') store.remove(startDraft.id)
      } catch (err) {
        if (startDraft && typeof store.remove === 'function') store.remove(startDraft.id)
        actionError =
          'The console refused this request: ' + String(err && err.message ? err.message : err)
        if (errorEl) errorEl.textContent = actionError
        return
      }
      if (!saved) {
        actionError = 'The console did not accept this request.'
        if (errorEl) errorEl.textContent = actionError
        return
      }
      var nextTargets = edgesOf(state)
      var selectedEdge = pickedOutcome
        ? nextTargets.filter(function (edge) {
            return edge.guard && edge.guard.kind === 'outcome' && edge.guard.token === pickedOutcome
          })[0]
        : nextTargets.length === 1 ? nextTargets[0] : null
      var nextStep = selectedEdge && stepsMap()[selectedEdge.to]
      Object.keys(outputDrafts).forEach(function (key) {
        if (key.indexOf(step + '\u0000') === 0) delete outputDrafts[key]
      })
      saveTyped()
      // The person's turn ends when the run moves to an agent or processor, and when their step
      // closes the walk: either way the agent continues only once the changes are sent.
      var needsHandoff =
        action === 'complete' &&
        isHumanStep(stepsMap()[step]) &&
        (!nextTargets.length || (nextStep && isSystemStep(nextStep)))
      selectedStep = null
      render()
      if (needsHandoff)
        openSendHandoff(
          doc,
          host,
          store && typeof store.drafts === 'function' ? { drafts: store.drafts() } : undefined,
        )
    }

    /** What a pending request on a step records, said as the fact it is. */
    function recordedSentence(req, step, state) {
      var edits = fillDraftCountOf(step, state)
      var what =
        req.action === 'complete'
          ? req.outcome
            ? "Decision '" + req.outcome + "'"
            : 'Completion'
          : req.action === 'start'
            ? 'Start'
            : req.action === 'wait'
              ? 'Waiting'
              : req.action === 'fail'
                ? 'Failure'
                : 'Request "' + req.action + '"'
      return (
        what +
        ' recorded as a draft' +
        (edits ? ', together with ' + edits + (edits === 1 ? ' field edit' : ' field edits') : '') +
        '. Press Copy in the top bar and paste it into your AI agent chat. This page does not update itself: reload it after the agent confirms.'
      )
    }

    /**
     * Draws the step's answer controls. True when it painted a block for the step — `panel`
     * now carries the answer (the editors on the person's turn, the drafted-answer card, the
     * system-step note or the read-only notice) — so the caller does not stack the read-only
     * "Fields this step fills" values on top of it (#1614). False only when nothing was drawn
     * and the plain values are the right thing to show.
     */
    function renderResponseCard(panel, step, slug, state) {
      fillsCtl = null
      if (!run || !state) return false
      var isCurrent = state.currentStep === slug && !TERMINAL_RUN[state.status]
      var waitingReq = pendingRequestForStep(slug)
      if (!isCurrent && !waitingReq) return false

      var box = makeNode(doc, 'section', 'exec-step-card ptv-response-card')
      box.setAttribute('data-proc-step-response', slug)

      var refused = waitingReq ? null : lastRefusedRequestOn(slug)
      if (refused) {
        var refusal = makeNode(doc, 'div', 'proc-action-error ptv-rejected', refusalSentence(refused, slug))
        refusal.setAttribute('data-proc-rejected', refused.id)
        refusal.setAttribute('role', 'alert')
        box.appendChild(refusal)
      }

      if (waitingReq) {
        var msg = waitingReq.isDraft
          ? recordedSentence(waitingReq, step, state)
          : 'Waiting for the agent: a "' + waitingReq.action + '" request on this step is pending.'
        var note = makeNode(doc, 'div', 'proc-action-waiting', msg)
        note.setAttribute('data-proc-waiting', waitingReq.action)
        box.appendChild(note)
        if (waitingReq.isDraft && store && typeof store.remove === 'function') {
          var undo = makeNode(doc, 'button', 'proc-undo ptv-undo-btn', 'Undo answer')
          undo.type = 'button'
          undo.setAttribute('data-proc-undo', waitingReq.draftId || '')
          undo.addEventListener('click', function () {
            // Remove both complete and paired start draft on this step if drafted together.
            draftRequestsFor(allDrafts(), run.id).forEach(function (d) {
              if (d.step === slug && d.draftId) store.remove(d.draftId)
            })
            render()
          })
          box.appendChild(undo)
        }
        panel.appendChild(box)
        return true
      }

      if (isSystemStep(step)) {
        if (!embedded) {
          box.appendChild(
            makeNode(
              doc,
              'div',
              'ptv-system-note',
              SYSTEM_STEP_NOTE +
                (!store
                  ? ''
                  : allDrafts().length
                    ? SYSTEM_STEP_SEND_NOTE
                    : ' You have nothing to send: ask your agent to continue run ' + run.id + ', then reload this page.'),
            ),
          )
        }
        var hint = makeNode(doc, 'details', 'proc-agent-hint')
        hint.setAttribute('data-proc-agent-hint', '')
        hint.appendChild(makeNode(doc, 'summary', null, AGENT_INSTRUCTION_SUMMARY))
        var ref = JSON.stringify({ run: run.id })
        var instruction =
          'Next action (agent): procedure_state ' +
          ref +
          ' lists the allowed actions; procedure_record ' +
          ref.slice(0, -1) +
          ', "action": ...} records the next fact of step ' +
          stepNameOf(slug) +
          '.'
        hint.appendChild(makeNode(doc, 'pre', 'proc-agent-hint-text', instruction))
        box.appendChild(hint)
        panel.appendChild(box)
        return true
      }

      if (!store) {
        box.appendChild(
          makeNode(
            doc,
            'div',
            'ptv-system-note',
            'This export is read-only. Open a writable console to answer this step.',
          ),
        )
        panel.appendChild(box)
        return true
      }

      var allowed = allowedActionsFor(state)
      var askable = allowed.filter(function (a) {
        if (a === 'start') return isHumanStep(step)
        return a === 'wait' || a === 'complete' || a === 'fail'
      })
      // A step that fills fields keeps its editors visible on the person's turn even when no
      // action is allowed yet (e.g. a waiting or downstream step): they are the editable form
      // a Step Request is made from, so the person never gets only the read-only values.
      var fillsOnly =
        !askable.length &&
        isCurrent &&
        !(run && run.closed) &&
        isHumanStep(step) &&
        (step.fills || []).length > 0
      if (!askable.length && !fillsOnly) return false

      var actionsBox = makeNode(doc, 'div', 'proc-actions')
      var headRow = makeNode(doc, 'div', 'ptv-turn-head')
      headRow.appendChild(makeNode(doc, 'span', 'ptv-turn-pill', 'Your turn'))
      headRow.appendChild(
        makeNode(doc, 'span', 'proc-actions-title', step.decision ? fillSlots(step.decision, slotValuesOf(run)) : 'Respond to this step'),
      )
      actionsBox.appendChild(headRow)

      if (step.instructions) {
        actionsBox.appendChild(stepInstructions(doc, model, schema, step, slotValuesOf(run)))
      }
      var given = slotValuesOf(run)
      var givenKeys = Object.keys(given).filter(function (k) {
        return k !== 'run' && given[k]
      })
      if (givenKeys.length) {
        var params = makeNode(doc, 'div', 'proc-hint proc-run-params')
        params.setAttribute('data-proc-run-params', '')
        params.textContent =
          'This run: ' +
          givenKeys
            .map(function (k) {
              return labelOfToken(k) + ': ' + given[k]
            })
            .join(' · ')
        actionsBox.appendChild(params)
      }
      var artifactDefs = (entry.graph && entry.graph.artifacts) || {}
      var reviewSlugs = reviewSlugsOf(step, artifactDefs)
      if (reviewSlugs.length) {
        actionsBox.appendChild(reviewDocuments(doc, model, schema, run, artifactDefs, reviewSlugs))
      }

      var err = makeNode(doc, 'div', 'proc-action-error', actionError)
      var targets = edgesOf(state)
      var choices = outcomeChoicesFor(state)
      // The person's turn on a step they can answer in one go: one labelled button per outcome,
      // or a single exit on a task or a decision. The start travels with the answer, so the
      // fills editors are there before anything was started.
      var startFirst =
        askable.indexOf('start') !== -1 &&
        (choices.length > 0 ||
          ((!step.stepType || step.stepType === 'task' || step.stepType === 'decision') && targets.length <= 1))
      var completes = startFirst || askable.indexOf('complete') !== -1
      // A human step that fills fields always shows its editors on the person's turn: the
      // fills belong to the person answering the step, including a decision whose outcomes
      // branch (#1614: a fill control none of the buttons reads is a form that takes no
      // answer). An agent-executed step whose run is waiting on a person's Step Request
      // (fillsOnly) keeps its editors too, so the person can fill them and send.
      var fillsEditors = (completes && !isSystemStep(step)) || fillsOnly
      var gated = []
      var outputHint = makeNode(doc, 'div', 'proc-hint proc-output-hint')
      outputHint.setAttribute('data-proc-output-hint', '')
      outputHint.setAttribute('aria-live', 'polite')

      var fillsHint = makeNode(doc, 'div', 'proc-hint proc-fills-hint')
      fillsHint.setAttribute('data-proc-fills-hint', '')
      fillsHint.setAttribute('aria-live', 'polite')

      function syncOutputs() {
        var missing = missingOutputsOf(state, slug)
        var unfilled = fillsCtl ? fillsCtl.missing() : []
        gated.forEach(function (b) {
          // A button that waits on a called run stays off whatever the form holds.
          b.disabled =
            missing.length > 0 || unfilled.length > 0 || b.hasAttribute('data-proc-call-wait')
        })
        outputHint.textContent = missing.length
          ? 'Write or load the required deliverable before completing: ' +
            missing.map(outputLabelOf).join(', ') +
            '.'
          : ''
        fillsHint.textContent = unfilled.length
          ? 'Fill these fields before completing: ' +
            unfilled
              .map(function (v) {
                return v.label
              })
              .join(', ') +
            '.'
          : ''
      }

      if (fillsEditors && (step.fills || []).length) {
        fillsCtl = renderFillEditors(actionsBox, step, slug, state, syncOutputs)
        actionsBox.appendChild(fillsHint)
      }

      if (completes && pendingOutputsOf(state, slug).length) {
        pendingOutputsOf(state, slug).forEach(function (a) {
          var def = outputDefOf(a)
          var draft = outputDraftOf(slug, a)
          var label = outputLabelOf(a)
          var outBox = makeNode(doc, 'div', 'proc-output proc-start-field')
          outBox.setAttribute('data-proc-output-box', a)
          outBox.appendChild(
            makeNode(
              doc,
              'div',
              'proc-start-label',
              'Your deliverable: ' + label + (def && def.required === false ? ' (optional)' : ''),
            ),
          )
          var area = makeNode(doc, 'textarea', 'proc-action-value proc-output-text')
          area.setAttribute('rows', '5')
          area.setAttribute('data-proc-output', a)
          area.setAttribute('aria-label', 'Your deliverable: ' + label)
          area.setAttribute('placeholder', 'Write the deliverable here, or load a text file.')
          area.value = draft.text
          area.addEventListener('input', function () {
            setOutputDraft(slug, a, { text: area.value })
            syncOutputs()
          })
          outBox.appendChild(area)

          var fileRow = makeNode(doc, 'div', 'proc-output-file-row')
          var pickLabel = makeNode(doc, 'label', 'proc-output-file')
          pickLabel.appendChild(makeNode(doc, 'span', null, 'Load a text file '))
          var picker = doc.createElement('input')
          picker.type = 'file'
          picker.setAttribute('accept', '.md,.txt,.csv,.json,.yaml,.yml,text/*')
          picker.setAttribute('data-proc-output-file', a)
          pickLabel.appendChild(picker)
          fileRow.appendChild(pickLabel)

          var nameInput = makeNode(doc, 'input', 'proc-action-value proc-output-name')
          nameInput.type = 'text'
          nameInput.value = draft.name
          nameInput.setAttribute('data-proc-output-name', a)
          nameInput.setAttribute('aria-label', 'File name (optional) for ' + label)
          nameInput.setAttribute('placeholder', 'File name (optional), e.g. ' + a + '.md')
          nameInput.addEventListener('input', function () {
            setOutputDraft(slug, a, { name: nameInput.value })
          })
          fileRow.appendChild(nameInput)
          outBox.appendChild(fileRow)

          picker.addEventListener('change', function () {
            var file = picker.files && picker.files[0]
            if (!file) return
            if (typeof file.size === 'number' && file.size > SHEET_OUTPUT_MAX_BYTES) {
              err.textContent =
                'The file "' + file.name + '" is larger than 256 KiB and cannot be sent.'
              return
            }
            var Reader = host && host.FileReader
            if (typeof Reader !== 'function') {
              err.textContent = 'This browser cannot read the file here: paste its text instead.'
              return
            }
            var reader = new Reader()
            reader.onload = function () {
              var text = String(reader.result || '')
              area.value = text
              nameInput.value = file.name || ''
              setOutputDraft(slug, a, { text: text, name: nameInput.value })
              err.textContent = ''
              syncOutputs()
            }
            reader.readAsText(file)
          })
          actionsBox.appendChild(outBox)
        })
        actionsBox.appendChild(outputHint)
      }

      var primary = makeNode(doc, 'div', 'proc-branches')
      // A human step that hands its work to another procedure leads with running it, whether it
      // then ends in "Mark as done" or in a decision. Once the run is asked for, the request is
      // a draft the agent has not read: say so, and keep the answer off until the run exists.
      var call = completes ? callStateOf(step, slug) : null
      var callCta = call && call.phase === 'unrequested' ? calledRunButton(call, err) : null
      var callAsked = call && call.phase === 'requested' ? requestedCallNote(call, choices.length > 0) : null
      var callOpen = call && call.phase === 'open' ? openCallNote(call, choices.length > 0) : null
      var callOver = call && call.phase === 'done' ? overCallNote(call, choices.length > 0) : null
      if (callCta) primary.appendChild(callCta)
      if (callAsked) actionsBox.appendChild(callAsked.note)
      if (callOpen) actionsBox.appendChild(callOpen)
      if (callOver) actionsBox.appendChild(callOver)
      var secondaryClass =
        call && (call.phase === 'unrequested' || call.phase === 'requested')
          ? ' proc-action-secondary'
          : ''
      // Mark as done and a decision both wait until a run of the called procedure exists
      // (see callWaitOf): the step is answered from that run.
      function holdOnCall(btn, isDecision) {
        var reason = callWaitOf(call, isDecision)
        if (!reason) return
        btn.setAttribute('data-proc-call-wait', '')
        btn.title = reason
      }
      function answerWaits(isDecision) {
        // Recomputed at the click: the drafts may have changed since the card was drawn.
        var live = completes ? callStateOf(step, slug) : null
        var reason = callWaitOf(live, isDecision)
        if (reason) err.textContent = reason
        return !!reason
      }
      if (completes && choices.length > 0) {
        choices.forEach(function (c) {
          var b = makeNode(doc, 'button', 'proc-action proc-branch-choice' + secondaryClass, c.label)
          b.type = 'button'
          b.setAttribute('data-proc-action', 'complete')
          b.setAttribute('data-proc-outcome', c.outcome)
          b.title = c.label + ' → ' + stepNameOf(c.next)
          holdOnCall(b, true)
          b.addEventListener('click', function () {
            if (answerWaits(true)) return
            recordStepAction('complete', state, err, c.outcome, actionsBox, startFirst)
          })
          gated.push(b)
          primary.appendChild(b)
        })
      } else if (completes && targets.length <= 1) {
        var doneBtn = makeNode(
          doc,
          'button',
          'proc-action proc-branch-choice' + secondaryClass,
          SHEET_ACTION_LABELS.complete,
        )
        doneBtn.type = 'button'
        doneBtn.setAttribute('data-proc-action', 'complete')
        holdOnCall(doneBtn, false)
        doneBtn.addEventListener('click', function () {
          if (answerWaits(false)) return
          recordStepAction('complete', state, err, '', actionsBox, startFirst)
        })
        gated.push(doneBtn)
        primary.appendChild(doneBtn)
      }
      syncOutputs()

      // An edge that waits on an artifact is not something the person picks: say so.
      if (completes) {
        guardedEdgesOf(state).forEach(function (t) {
          var line = makeNode(
            doc,
            'div',
            'proc-hint proc-branch-info',
            'Goes to ' +
              stepNameOf(t.to) +
              ' ' +
              guardSentence('@' + t.guard.artifact + ' validated', (entry.graph && entry.graph.artifacts) || {}) +
              '.',
          )
          line.setAttribute('data-proc-guard-info', t.guard.artifact)
          actionsBox.appendChild(line)
        })
      }

      if (!startFirst && askable.indexOf('start') !== -1) {
        var startBtn = makeNode(
          doc,
          'button',
          'proc-action proc-branch-choice',
          SHEET_ACTION_LABELS.start,
        )
        startBtn.type = 'button'
        startBtn.setAttribute('data-proc-action', 'start')
        startBtn.addEventListener('click', function () {
          recordStepAction('start', state, err, '', actionsBox, false)
        })
        primary.appendChild(startBtn)
      }
      if (primary.children.length) actionsBox.appendChild(primary)
      if (completes && choices.length > 0) {
        var leads = makeNode(doc, 'div', 'proc-hint proc-branch-leads')
        leads.setAttribute('data-proc-branch-leads', '')
        leads.textContent = choices
          .map(function (c) {
            return c.label + ' → ' + stepNameOf(c.next)
          })
          .join(' · ')
        actionsBox.appendChild(leads)
      }

      if (askable.indexOf('wait') !== -1 || askable.indexOf('fail') !== -1 || choices.length) {
        var noteField = makeNode(doc, 'textarea', 'proc-action-value')
        noteField.setAttribute('rows', '2')
        noteField.setAttribute('data-proc-request-value', '')
        noteField.setAttribute('data-proc-reason', '')
        noteField.setAttribute('aria-label', 'Note')
        noteField.setAttribute(
          'placeholder',
          'Add a note (optional; required to fail or mark waiting)',
        )
        noteField.value = outputDraftOf(slug, '#note').text
        noteField.addEventListener('input', function () {
          setOutputDraft(slug, '#note', { text: noteField.value })
        })
        actionsBox.appendChild(noteField)
      }

      var secondary = makeNode(doc, 'div', 'proc-actions-secondary')
      ;['wait', 'fail'].forEach(function (act) {
        if (askable.indexOf(act) === -1) return
        var sb = makeNode(
          doc,
          'button',
          'proc-action proc-action-secondary',
          SHEET_ACTION_LABELS[act],
        )
        sb.type = 'button'
        sb.setAttribute('data-proc-action', act)
        sb.addEventListener('click', function () {
          recordStepAction(act, state, err, '', actionsBox, false)
        })
        secondary.appendChild(sb)
      })
      if (secondary.children.length) actionsBox.appendChild(secondary)
      actionsBox.appendChild(err)
      box.appendChild(actionsBox)
      panel.appendChild(box)
      return !!fillsCtl
    }

    /**
     * Where a human step that calls a procedure stands with that call, or null when it calls
     * nothing this console can resolve. `phase` is:
     *   - `unrequested`: no run of it exists and none was asked for;
     *   - `requested`: a `run_start` draft names this step as its caller and no run of it is in
     *     the payload yet (the agent has not read the request);
     *   - `open`: a run called from this step exists and is still going;
     *   - `done`: every run called from this step is over.
     */
    function callStateOf(step, slug) {
      if (!run || !entry || !store || !isHumanStep(step) || !step.call) return null
      var called = procedureEntryForCall(model.procedureGraphs, step.call, entry.file)
      if (!called) return null
      var address = String(run.id) + '@' + slug
      var existing = runsCalledFrom(model, run.id, slug)
      var asked = allDrafts().some(function (d) {
        return d && d.kind === 'run_start' && d.caller === address
      })
      var procEl = findElementForProcedure(model, called)
      var phase = existing.length
        ? existing.some(function (c) {
            return runIsOpen(c.run)
          })
          ? 'open'
          : 'done'
        : asked
          ? 'requested'
          : 'unrequested'
      return {
        called: called,
        address: address,
        slug: slug,
        procEl: procEl,
        name: (procEl && procEl.name) || called.title || step.call,
        existing: existing,
        phase: phase,
      }
    }

    /**
     * Why the person cannot answer a call step yet, or '' when they can. A call step is answered
     * from the run it calls, so neither Mark as done nor a decision (labelled edges, which repeats
     * the choice the called run asks) is available before a run of the called procedure exists:
     * not while none was asked for, and not while the one asked for is still a draft. A call this
     * console cannot resolve has no state at all (callStateOf), so it gates nothing. Once a run
     * exists, open or over, nothing waits.
     */
    function callWaitOf(call, isDecision) {
      if (!call) return ''
      if (call.phase === 'requested')
        return 'Waiting for the requested run of ' + call.name + ': send the request first.'
      if (call.phase === 'unrequested')
        return (
          'Run ' +
          call.name +
          ' first: ' +
          (isDecision
            ? 'this decision can be made once that run exists.'
            : 'this step can be marked as done once that run exists.')
        )
      return ''
    }

    /** The note for a call whose run was asked for and has not been imported yet. */
    function requestedCallNote(call, isDecision) {
      var note = makeNode(
        doc,
        'div',
        'proc-action-waiting',
        'Run requested: ' +
          call.name +
          '. Press Copy in the top bar to send it. ' +
          (isDecision ? 'The decision' : 'Mark as done') +
          ' waits until that run exists.',
      )
      note.setAttribute('data-proc-call-requested', call.called.file)
      note.setAttribute('aria-live', 'polite')
      return { note: note, reason: callWaitOf(call, false) }
    }

    /** The hint on a call step while a run called from it is still going. */
    function openCallNote(call, isDecision) {
      var open = call.existing.filter(function (c) {
        return runIsOpen(c.run)
      })[0]
      var turn = open ? calledTurnLabel(open.entry, open.run) : ''
      var note = makeNode(
        doc,
        'div',
        'proc-hint proc-call-open',
        'The run of ' +
          call.name +
          ' is open' +
          (turn ? ' (' + turn.charAt(0).toLowerCase() + turn.slice(1) + ')' : '') +
          '. Finish it, then come back to ' +
          (isDecision ? 'answer this step.' : 'mark this step as done.'),
      )
      note.setAttribute('data-proc-call-open', open ? String(open.run.id) : '')
      note.setAttribute('aria-live', 'polite')
      return note
    }

    /**
     * The hint on a call step once every run called from it is over: said plainly, so the person
     * does not have to look in "Called runs" to learn the step is theirs to close. A run that
     * did not finish (cancelled or failed) is named as such; what to do about it is the
     * agent's handoff to say.
     */
    function overCallNote(call, isDecision) {
      var statuses = call.existing.map(function (c) {
        return c.run && c.run.state ? c.run.state.status : ''
      })
      var plural = call.existing.length > 1
      var bad = statuses.filter(function (st) {
        return st === 'cancelled' || st === 'failed'
      })
      var text
      if (bad.length) {
        text =
          'The called run of ' +
          call.name +
          ' was ' +
          (bad.every(function (st) {
            return st === 'cancelled'
          })
            ? 'cancelled'
            : bad.every(function (st) {
                  return st === 'failed'
                })
              ? 'marked as failed'
              : 'cancelled or failed') +
          '.'
      } else {
        text =
          (plural ? 'The called runs finished: ' : 'The called run finished: ') +
          (isDecision ? 'answer this step.' : 'mark this step as done.')
      }
      var note = makeNode(doc, 'div', 'proc-hint proc-call-over', text)
      note.setAttribute('data-proc-call-over', bad.length ? 'ended' : 'finished')
      note.setAttribute('aria-live', 'polite')
      return note
    }

    /**
     * "Run <called procedure>" for a human step that calls one and has no run of it yet, or
     * null. It asks for the run with this run and step as its caller; a procedure that needs
     * values nobody gave is opened instead, on its own Run button, which carries the caller.
     */
    function calledRunButton(call, errorEl) {
      var called = call.called
      var procEl = call.procEl
      var address = call.address
      var slug = call.slug
      var btn = makeNode(doc, 'button', 'proc-action proc-branch-choice proc-call-run', 'Run ' + call.name)
      btn.type = 'button'
      btn.setAttribute('data-proc-call-run', called.file)
      btn.title = 'Run the procedure this step calls, then come back to answer the step'
      btn.addEventListener('click', function () {
        var start = startValuesOf(called)
        if (start.missing.length) {
          rememberFollowedCall(called.file, run.id, slug)
          if (procEl) navigateToElementInConsole(doc, model, procEl)
          return
        }
        try {
          store.propose({
            kind: 'run_start',
            procedure: sheetProcedurePath(called.file),
            params: start.params,
            run: 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12),
            caller: address,
          })
          actionError = ''
        } catch (err) {
          actionError =
            'Could not request the run: ' + (err && err.message ? err.message : String(err))
          if (errorEl) errorEl.textContent = actionError
          return
        }
        render()
      })
      return btn
    }

    /** A completed called run: the way back to the step that called it. */
    function renderReturnToCaller(target, state) {
      var caller = run && run.caller
      var at = caller ? String(caller).indexOf('@') : -1
      if (at <= 0 || !state || state.status !== 'completed') return
      var box = makeNode(doc, 'div', 'ptv-fact ptv-run-return')
      box.setAttribute('data-run-return', String(caller))
      box.appendChild(makeNode(doc, 'div', 'ptv-fact-k', 'This run is complete. Return to'))
      var value = makeNode(doc, 'div', 'ptv-fact-v')
      var found = runInPayload(model, String(caller).slice(0, at))
      if (found) {
        value.appendChild(
          runLinkButton(doc, model, found.run, String(caller).slice(at + 1), String(caller)),
        )
      } else {
        value.appendChild(doc.createTextNode(String(caller)))
      }
      box.appendChild(value)
      target.appendChild(box)
    }

    function renderHandoffBanner(target, state) {
      if (!run || !entry || !state || state.status !== 'completed') return
      var draft = allDrafts().filter(function (d) {
        return d && d.kind === 'run_handoff' && String(d.run) === String(run.id)
      })[0]
      if (!run.handoff && !draft && !awaitsHandoff(entry, run, allDrafts())) return
      var box = makeNode(doc, 'section', 'exec-step-card nn-card proc-handoff ptv-handoff-box')
      box.setAttribute('data-proc-handoff', run.id)
      box.appendChild(makeNode(doc, 'h3', 'exec-step-title', 'Hand off this run'))
      if (run.handoff) {
        box.appendChild(
          makeNode(
            doc,
            'div',
            'exec-step-fact',
            'Handed off: ' + run.handoff.choice + (run.handoff.by ? ' (by ' + run.handoff.by + ')' : ''),
          ),
        )
      } else if (draft) {
        var row = makeNode(doc, 'div', 'exec-step-fact')
        row.appendChild(makeNode(doc, 'span', null, 'Your choice: ' + draft.choice + ' (not sent yet). '))
        if (store && typeof store.remove === 'function') {
          var undo = makeNode(doc, 'button', 'proc-undo', 'Undo')
          undo.type = 'button'
          undo.addEventListener('click', function () {
            store.remove(draft.id)
            render()
          })
          row.appendChild(undo)
        }
        box.appendChild(row)
        // The one Send dialog: the choice is a draft; the person hands it the same way
        // (Copy or Download the changeset) from here, beside the pending answer.
        var sendTo = makeNode(doc, 'button', 'proc-action proc-send-open', 'Copy changeset to the agent')
        sendTo.type = 'button'
        sendTo.setAttribute('data-proc-send-open', draft.choice)
        sendTo.addEventListener('click', function () {
          openSendHandoff(doc, host, {
            lead: 'Your choice is recorded in this console.',
          })
        })
        box.appendChild(sendTo)
      } else if (store) {
        box.appendChild(
          makeNode(
            doc,
            'div',
            'proc-hint',
            'This run is complete. Choose what happens with its result.',
          ),
        )
        var actions = makeNode(doc, 'div', 'proc-actions')
        SHEET_HANDOFF_CHOICES.forEach(function (c) {
          var b = makeNode(doc, 'button', 'proc-action', c[1])
          b.type = 'button'
          b.setAttribute('data-proc-handoff-choice', c[0])
          b.addEventListener('click', function () {
            try {
              store.propose({ kind: 'run_handoff', run: run.id, choice: c[0] })
            } catch (e) {
              actionError = String(e && e.message ? e.message : e)
            }
            render()
          })
          actions.appendChild(b)
        })
        box.appendChild(actions)
      }
      target.appendChild(box)
    }

    /**
     * The mismatch between the outcome a call step was completed with and what its completed
     * called runs decided, or null. The console's own derivation of nn-core's
     * `decisionMismatchOf` and `decidedOutcomeOf` (procedure/decision-mismatch.ts), which the
     * bundled fold does not export: test/console-decision-mismatch.test.mjs holds the two equal.
     */
    function decisionMismatchOnStep(step, slug, row) {
      if (!run || !step || !step.call || !row || row.status !== 'done' || row.outcome === undefined)
        return null
      var decided = []
      runsCalledFrom(model, run.id, slug).forEach(function (c) {
        var st = c.run && c.run.state
        if (!st || st.status !== 'completed' || !c.entry || !c.entry.graph) return
        var path = Array.isArray(st.path) ? st.path : []
        for (var i = path.length - 1; i >= 0; i--) {
          var def = c.entry.graph.steps && c.entry.graph.steps[path[i]]
          var done = st.steps && st.steps[path[i]]
          if (def && done && done.status === 'done' && done.outcome !== undefined) {
            decided.push({ run: c.run.id, outcome: done.outcome })
            return
          }
        }
      })
      if (!decided.length) return null
      var agrees = decided.some(function (d) {
        return d.outcome === row.outcome
      })
      if (agrees) return null
      var last = decided[decided.length - 1]
      return { stepOutcome: row.outcome, calledOutcome: last.outcome, calledRun: last.run }
    }

    function renderStepFacts(panel, step, slug, state) {
      var st8 = state && state.steps && state.steps[slug]
      var rows = []
      if (st8 && st8.attempt) rows.push(['Attempts', String(st8.attempt)])
      if (st8 && st8.outcome) rows.push(['Outcome', labelOfToken(st8.outcome)])
      if (st8 && st8.waitingOn) rows.push(['Waiting on', String(st8.waitingOn)])
      if (st8 && st8.failure) rows.push(['Failure', String(st8.failure)])
      var mismatch = (st8 && st8.decisionMismatch) || decisionMismatchOnStep(step, slug, st8)
      if (mismatch && (mismatch.calledOutcome || mismatch.stepOutcome)) {
        rows.push([
          'Decisions differ',
          'The called run decided ' +
            mismatch.calledOutcome +
            ', this step decided ' +
            mismatch.stepOutcome +
            '.',
        ])
      }
      if (!rows.length) return
      var facts = makeNode(doc, 'div', 'ptv-facts')
      rows.forEach(function (pair) {
        var r = makeNode(doc, 'div', 'ptv-fact')
        r.appendChild(makeNode(doc, 'div', 'ptv-fact-k', pair[0]))
        r.appendChild(makeNode(doc, 'div', 'ptv-fact-v', pair[1]))
        facts.appendChild(r)
      })
      panel.appendChild(facts)
    }

    function renderSummaryFields(target, state) {
      var wrap = makeNode(doc, 'div', 'ptv-overview')
      var stateKeys = sheetNonEmpty(fields, [
        'status',
        'step',
        'procedure',
        'attempt',
        'seq',
        'waiting_on',
        'holder',
        'base_seq',
        'def_rev',
      ])
      var stateBlock = makeNode(doc, 'section', 'ptv-overview-block')
      stateBlock.appendChild(makeNode(doc, 'h4', 'ptv-overview-heading', 'Run state'))
      if (state && state.currentStep && !fields.step) {
        var enriched = Object.assign({}, fields, {
          step: stepNameOf(state.currentStep),
          status: state.status || fields.status,
        })
        stateBlock.appendChild(
          renderUiFieldRows(
            doc,
            host,
            unit,
            schema,
            enriched,
            ['status', 'step'].concat(
              stateKeys.filter(function (k) {
                return k !== 'status' && k !== 'step'
              }),
            ),
          ),
        )
        wrap.appendChild(stateBlock)
      } else if (stateKeys.length) {
        stateBlock.appendChild(renderUiFieldRows(doc, host, unit, schema, fields, stateKeys))
        wrap.appendChild(stateBlock)
      } else {
        wrap.appendChild(makeNode(doc, 'p', 'empty-state', 'No state recorded.'))
      }
      var outputKeys = sheetNonEmpty(fields, [
        'output',
        'output_status',
        'outcome',
        'artifacts',
        'rev',
        'value',
      ])
      if (outputKeys.length) {
        var outBlock = makeNode(doc, 'section', 'ptv-overview-block')
        outBlock.appendChild(makeNode(doc, 'h4', 'ptv-overview-heading', 'Output'))
        outBlock.appendChild(renderUiFieldRows(doc, host, unit, schema, fields, outputKeys))
        wrap.appendChild(outBlock)
      }
      if (fields.failure || fields.failure_reason) {
        var failBlock = makeNode(doc, 'section', 'ptv-overview-block')
        failBlock.appendChild(makeNode(doc, 'h4', 'ptv-overview-heading', 'Failure'))
        failBlock.appendChild(
          makeNode(doc, 'div', 'ptv-alert', String(fields.failure || fields.failure_reason)),
        )
        wrap.appendChild(failBlock)
      }
      target.appendChild(wrap)
    }

    function renderFlowWorkspace(target, state) {
      var waitingForHuman = false
      if (
        state &&
        entry &&
        entry.graph &&
        state.currentStep &&
        !TERMINAL_RUN[state.status] &&
        !state.drift &&
        !state.paused &&
        isHumanStep(stepsMap()[state.currentStep]) &&
        !pendingRequestForStep(state.currentStep)
      ) {
        waitingForHuman = true
      }

      var recorded = run && run.state
      var projected = !!(state && recorded && state !== recorded)
      if (projected) {
        var projBar = makeNode(doc, 'div', 'ptv-notice ptv-projected-banner')
        projBar.setAttribute('data-proc-projected', '')
        projBar.appendChild(
          makeNode(
            doc,
            'span',
            null,
            'Showing your locally saved answers. Continue with any remaining human tasks; send them when work passes to the next participant.',
          ),
        )
        if (store && typeof store.remove === 'function') {
          var clearBtn = makeNode(doc, 'button', 'ptv-secondary-btn', 'Undo all drafts')
          clearBtn.type = 'button'
          clearBtn.addEventListener('click', function () {
            draftRequestsFor(allDrafts(), run.id).forEach(function (d) {
              if (d.draftId) store.remove(d.draftId)
            })
            render()
          })
          projBar.appendChild(clearBtn)
        }
        target.appendChild(projBar)
      }

      if (state && state.drift) {
        target.appendChild(
          makeNode(
            doc,
            'div',
            'ptv-alert',
            'Definition changed: this run is pinned to ' +
              state.drift.pinned +
              ', current procedure is ' +
              state.drift.current +
              '.',
          ),
        )
      }
      if (state && state.paused) {
        target.appendChild(makeNode(doc, 'div', 'ptv-alert', pausedSentence(state)))
      }
      if (state && state.blockedBy) {
        target.appendChild(makeNode(doc, 'div', 'ptv-alert', 'Blocked: ' + state.blockedBy))
      }

      // A link or a reload can open a step the run has already left. Say where the run is now
      // and whose turn it is, with one click to get there, instead of leaving the old step as if
      // it were current.
      var movedOn =
        !waitingForHuman &&
        state &&
        state.currentStep &&
        selectedStep &&
        selectedStep !== state.currentStep &&
        run &&
        !run.closed &&
        !TERMINAL_RUN[state.status] &&
        !state.drift &&
        !state.paused
      if (
        (waitingForHuman && selectedStep && selectedStep !== state.currentStep) ||
        movedOn
      ) {
        var jumpBar = makeNode(doc, 'div', 'ptv-turn-banner')
        var currentDef = stepsMap()[state.currentStep]
        var turnText = waitingForHuman
          ? 'Your turn is waiting on step "' + stepNameOf(state.currentStep) + '".'
          : 'The run is now on step "' +
            stepNameOf(state.currentStep) +
            '"' +
            (isHumanStep(currentDef) && !pendingRequestForStep(state.currentStep)
              ? ': your turn.'
              : isSystemStep(currentDef)
                ? ": the agent's turn."
                : '.')
        jumpBar.setAttribute('data-proc-turn', waitingForHuman ? 'you' : 'moved-on')
        jumpBar.appendChild(makeNode(doc, 'span', null, turnText))
        var jumpBtn = makeNode(doc, 'button', 'ptv-secondary-btn', 'Jump to active step')
        jumpBtn.type = 'button'
        jumpBtn.addEventListener('click', function () {
          selectedStep = state.currentStep
          render()
        })
        jumpBar.appendChild(jumpBtn)
        target.appendChild(jumpBar)
      }

      renderHandoffBanner(target, state)
      renderReturnToCaller(target, state)

      target.appendChild(
        renderSpineWorkspace({
          doc: doc,
          entry: entry,
          run: run,
          state: state,
          dimOff: dimOff,
          waitingForHuman: waitingForHuman,
          selected: selectedStep,
          onSelect: function (slug) {
            selectedStep = slug
            render()
          },
          model: model,
          schema: schema,
          renderBeforeStepCard: function (panel, step, slug, st) {
            if (!renderResponseCard(panel, step, slug, st)) renderFillValues(panel, step, slug, st)
          },
          renderAfterStepCard: function (panel, step, slug, st) {
            renderStepFacts(panel, step, slug, st)
            var calledFact = calledRunsFactOf(doc, model, run, step, slug)
            if (calledFact) {
              var calledFacts = makeNode(doc, 'div', 'ptv-facts')
              calledFacts.appendChild(calledFact)
              panel.appendChild(calledFacts)
            }
          },
        }),
      )
    }

    /**
     * The banner of a paused run, in plain words: who paused it and when, then the reason when
     * one was given. A run that stored no pause falls back to what its refused request says.
     */
    function pausedSentence(state) {
      var rec = pauseRecordOf(state)
      if (!rec) return pauseReasonOfRun() || 'Run is paused.'
      var when = rec.at ? plainTimestamp(rec.at) : ''
      var text = 'Paused' + (rec.by ? ' by ' + rec.by : '') + (when ? ' on ' + when : '') + '.'
      var reason = String(rec.reason || '')
        .trim()
        .replace(/[.\s]+$/, '')
      if (reason) text += ' Reason: ' + reason + '.'
      var refused = pauseRefusalOfRun()
      if (refused) text += ' Request ' + refused.id + ' was refused while the run was paused.'
      return text
    }

    function openParentProcedure() {
      var procEl = findElementForProcedure(model, entry)
      if (procEl && navigateToElementInConsole(doc, model, procEl)) return
      if (typeof viewData.onOpenDefinition === 'function' && entry) {
        viewData.onOpenDefinition(entry)
      }
    }

    function renderDetailsSection(target) {
      target.innerHTML = ''
      var state = liveState()
      renderSummaryFields(target, state)
      var artifacts = (state && state.artifacts) || {}
      var artKeys = Object.keys(artifacts)
      if (artKeys.length) {
        var artMap = {}
        artKeys.forEach(function (slug) {
          var row = artifacts[slug] || {}
          artMap[slug] = [row.status, row.value, row.rev ? shortHash(row.rev) : '']
            .filter(Boolean)
            .join(' · ')
        })
        var artBlock = makeNode(doc, 'section', 'ptv-overview-block ptv-overview-block--spaced')
        artBlock.appendChild(makeNode(doc, 'h4', 'ptv-overview-heading', 'Artifacts'))
        artBlock.appendChild(renderUiFieldRows(doc, host, unit, schema, artMap, artKeys))
        target.appendChild(artBlock)
      }
    }

    if (typeof ctx.addSection === 'function' && entry && run) {
      ctx.addSection({
        id: 'details',
        title: 'Details',
        hint: 'Run state fields, artifacts and failure details',
        mount: renderDetailsSection,
        onShow: renderDetailsSection,
      })
    }

    /**
     * The control the person is in, as something that survives a redraw: which fill, deliverable
     * or note it is, the text typed and the caret. A redraw builds new nodes, so the element
     * itself is gone; this is what puts the person back where they were.
     */
    function focusSnapshot() {
      var active = doc.activeElement
      if (!active || active === root || !root.contains(active)) return null
      var key = null
      var row = active.closest ? active.closest('[data-proc-fill]') : null
      if (row) {
        var inRow = row.querySelectorAll('input, select, textarea')
        key = { attr: 'data-proc-fill', value: row.getAttribute('data-proc-fill'), nth: Array.prototype.indexOf.call(inRow, active) }
      } else {
        ;['data-proc-output', 'data-proc-output-name', 'data-proc-request-value'].forEach(function (attr) {
          if (!key && active.hasAttribute && active.hasAttribute(attr))
            key = { attr: attr, value: active.getAttribute(attr), nth: -1 }
        })
      }
      if (!key || (key.nth === -1 && key.attr === 'data-proc-fill')) return null
      var snap = { key: key, text: undefined, start: null, end: null }
      if (/^(textarea|input)$/i.test(active.tagName) && !/^(checkbox|radio)$/i.test(active.type || '')) {
        snap.text = active.value
        try {
          snap.start = active.selectionStart
          snap.end = active.selectionEnd
        } catch {
          /* a number field has no caret */
        }
      }
      return snap
    }

    function restoreFocus(snap) {
      if (!snap) return
      var target = null
      var wanted = snap.key
      var candidates = root.querySelectorAll('[' + wanted.attr + ']')
      for (var i = 0; i < candidates.length && !target; i++) {
        if (candidates[i].getAttribute(wanted.attr) !== wanted.value) continue
        target =
          wanted.attr === 'data-proc-fill'
            ? candidates[i].querySelectorAll('input, select, textarea')[wanted.nth] || null
            : candidates[i]
      }
      if (!target || typeof target.focus !== 'function') return
      // What was typed and not committed yet is still on the person's screen: keep it.
      if (snap.text !== undefined && 'value' in target && target.value !== snap.text) {
        target.value = snap.text
      }
      try {
        target.focus({ preventScroll: true })
      } catch {
        target.focus()
      }
      if (snap.start !== null && typeof target.setSelectionRange === 'function') {
        try {
          target.setSelectionRange(snap.start, snap.end)
        } catch {
          /* not a text control */
        }
      }
    }

    function render() {
      var focused = focusSnapshot()
      drawSheet()
      restoreFocus(focused)
    }

    function drawSheet() {
      root.innerHTML = ''
      var state = liveState()
      var status = (state && state.status) || String(fields.status || 'open')
      if (!entry || !run || !entry.graph) {
        renderSummaryFields(root, state)
        return
      }
      var progress = runProgressOf(entry.graph, state)
      var procLabel = procedureNameOf(model, entry) || String(fields.procedure || '')

      var bar = makeNode(doc, 'div', 'ptv-sheet-head')
      var titleWrap = makeNode(doc, 'div', 'ptv-sheet-title-wrap')
      var heading = makeNode(doc, 'div', 'ptv-sheet-heading-row')
      heading.appendChild(buildScopeChip(doc, 'run', 'Run ' + run.id))
      var statusPill = makeNode(doc, 'span', 'ptv-status-pill status-' + status, status)
      var pillMark = buildStatusMark(doc, status, sheetRunStatusLabel(run))
      if (pillMark) statusPill.insertBefore(pillMark, statusPill.firstChild)
      heading.appendChild(statusPill)
      if (procLabel && !embedded) {
        var procLink = makeNode(doc, 'button', 'ptv-link-btn', procLabel)
        procLink.type = 'button'
        procLink.setAttribute('data-exec-open-definition', '')
        procLink.title = 'Open procedure definition'
        procLink.addEventListener('click', openParentProcedure)
        heading.appendChild(procLink)
      }
      titleWrap.appendChild(heading)
      var metaParts = []
      var startStamp = runStartStampOf(run)
      if (startStamp) metaParts.push('started ' + startStamp)
      if (progress.line) metaParts.push(progress.line)
      if (progress.counts) metaParts.push(progress.counts)
      var seq = runSeqOf()
      if (seq) metaParts.push('seq ' + seq)
      if (metaParts.length) titleWrap.appendChild(makeNode(doc, 'div', 'ptv-sheet-meta', metaParts.join(' · ')))
      bar.appendChild(titleWrap)

      root.appendChild(bar)
      var callerFact = callerFactOf(doc, model, run)
      if (callerFact) {
        var callerFacts = makeNode(doc, 'div', 'ptv-facts')
        callerFacts.appendChild(callerFact)
        root.appendChild(callerFacts)
      }

      var recordedArtifacts = state && state.artifacts ? Object.keys(state.artifacts) : []
      if (recordedArtifacts.length) {
        var overview = makeNode(doc, 'section', 'ptv-run-artifacts')
        overview.setAttribute('aria-label', 'Artifacts in this run')
        artifactNamesRow(doc, entry.graph.artifacts || {}, function (slug) {
          var artifact = artifactElementOf(model, entry.file, slug)
          return artifact ? function () {
            navigateToElementInConsole(doc, model, artifact, { run: run.id })
          } : null
        }, slotValuesOf(run), state)(overview, 'Artifacts in this run', recordedArtifacts)
        root.appendChild(overview)
      }

      renderFlowWorkspace(root, state)
    }

    render()

    var unsubscribe = null
    if (store && typeof store.onChange === 'function') {
      try {
        unsubscribe = store.onChange(function () {
          if (!ctx.container.isConnected) {
            if (typeof unsubscribe === 'function') unsubscribe()
            return
          }
          if (fillCommitting) return
          render()
        })
      } catch {
        unsubscribe = null
      }
    }

    return {
      onShow: function () {},
      unmount: function () {
        if (typeof unsubscribe === 'function') unsubscribe()
      },
    }
  }

  /**
   * The fields the capture step asks for (design D1a): the template's placeholders that are
   * field names of its target Concept, plus its `required` ones, in template order, with the
   * instance they fill. `null` when the run carries no template, so the step shows no button.
   */
  function captureFields(input) {
    if (!input || typeof input !== 'object') return null
    var template = input.template
    if (!template || typeof template !== 'object') return null
    var fields = Array.isArray(template.fields) ? template.fields.map(String) : []
    var placeholders = Array.isArray(template.placeholders) ? template.placeholders.map(String) : []
    var collections = Array.isArray(template.collections)
      ? template.collections.map(function (c) {
          return String(c && c.name ? c.name : '')
        })
      : []
    var required = Array.isArray(template.required) ? template.required.map(String) : []
    var filter = []
    placeholders.forEach(function (name) {
      var known = fields.indexOf(name) !== -1 || collections.indexOf(name) !== -1
      if (known && filter.indexOf(name) === -1) filter.push(name)
    })
    required.forEach(function (name) {
      if (fields.indexOf(name) !== -1 && filter.indexOf(name) === -1) filter.push(name)
    })
    return { element: String(input.instance == null ? '' : input.instance), filter: filter }
  }

  return {
    version: RENDERER_VERSION,
    RENDERER_VERSION: RENDERER_VERSION,
    SYSTEM_STEP_NOTE: SYSTEM_STEP_NOTE,
    captureFields: captureFields,
    statusTone: statusTone,
    mount: mount,
    mountStepSheet: mountStepSheet,
    mountProcedureSheet: mountProcedureSheet,
    mountRunSheet: mountRunSheet,
    navigateToElementInConsole: navigateToElementInConsole,
    fillSlots: fillSlots,
    slotValuesOf: slotValuesOf,
    shortHash: shortHash,
    inboxOf: inboxOf,
    projectRun: projectRun,
    openSendHandoff: openSendHandoff,
    spineOrderOf: spineOrderOf,
    runProgressOf: runProgressOf,
  }
})
