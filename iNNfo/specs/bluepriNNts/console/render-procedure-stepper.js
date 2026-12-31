/* global module: writable */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./ui-kit.js'))
  } else {
    root.nnProcedureStepper = factory(root.nnUI)
  }
})(typeof self !== 'undefined' ? self : this, function (KIT) {
  'use strict'

  /*
   * Procedure, run and step sheets. They show what nn-core derived at export time:
   * `payload.model.procedureGraphs` holds one entry per procedure document, with the graph from
   * `procedureGraph` and every run of the domaiNN (`runs/<run>/`) folded by `foldRun`.
   *
   * A person runs the HUMAN steps from here (decide, complete, fail, ask for a new run). Each
   * answer is a draft (a `Step Request`, or a `run_start`), never a write to the run: the
   * console travels as a standalone file, the person saves it with the drafts inside and sends
   * it back, and the domain owner's agent imports it (`import_console`). Until then the sheet
   * projects the run "as if my answers were applied" with the same `foldRun` (the
   * `nnProcedureCore` slot), so the run visibly advances and every answer can be undone.
   * Engine and agent steps never run in the browser: the sheet says so.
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
        outputs: fields.requested_outputs,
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

  var makeNode = KIT.makeEl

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
    var composedState = doc
    var ui = (host && host.nnUI) || KIT

    var body = makeNode(doc, 'div', 'nn-dialog-pane proc-send-handoff-body')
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
        ui.copyText(prompt.value, doc).then(function (ok) {
          if (ok) status.textContent = 'Copied the agent prompt.'
          else {
            prompt.focus()
            prompt.select()
            status.textContent = 'Select the prompt and press Ctrl+C.'
          }
        })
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

    var actions = []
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
    actions.push(copy)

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
    actions.push(download)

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
    actions.push(discard)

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
      actions.push(sendFile)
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
      actions.push(review)
    }
    var close = makeNode(doc, 'button', 'nn-edit-btn nn-edit-btn-cancel', 'Close')
    close.type = 'button'
    close.setAttribute('data-proc-send-close', '')
    close.addEventListener('click', function () { dismiss() })
    actions.push(close)

    var dialog = ui.Dialog(
      {
        title: 'Copy your changes to continue',
        className: 'nn-edit-modal proc-send-handoff',
        body: [body],
        footer: actions,
      },
      { doc: doc },
    )
    dialog.setAttribute('data-proc-send-handoff', '')
    function dismiss() {
      dialog.dismiss()
    }
    dialog.present()
    if (typeof copy.focus === 'function') {
      try {
        copy.focus()
      } catch (e) {
        /* ignore */
      }
    }
    return dialog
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
        (host.nnUI || KIT).EmptyState({ message: 'The definition of ' + ((entry && entry.file) || 'this procedure') + ' is not in this export.' }, { doc: doc }),
      )
      return card
    }
    if (!order.length) {
      body.appendChild((host.nnUI || KIT).EmptyState({ message: 'This procedure has no steps.' }, { doc: doc }))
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
    body.style.setProperty('--ptv-rail', SPINE_RAIL_W + 'px')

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
      return ui.ElementCard(
          ui.elementCardData(el, {
            lookup: ui.elementLookup(model.elements),
          }),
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
        // The card shows the step's text with its references as units: it goes above the
        // answer box, which then does not print the instructions again.
        var copy = stepCardEl.querySelector('.exec-step-desc')
          ? panel.querySelector('.proc-actions [data-proc-instructions]')
          : null
        if (copy) {
          var answerBox = copy
          while (answerBox.parentNode !== panel) answerBox = answerBox.parentNode
          copy.remove()
          panel.insertBefore(stepCardEl, answerBox)
        }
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
      waiting: 'Waiting',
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

  /** Who recorded a run or a step of it, from the unit, its history or the run; '' if unknown. */
  function runActorOf(ctx) {
    var unit = ctx.unitData || {}
    var said = function (value) {
      return value === undefined || value === null ? '' : String(value).trim()
    }
    var latest = function (list, key) {
      for (var i = (Array.isArray(list) ? list.length : 0) - 1; i >= 0; i--) {
        if (list[i] && said(list[i][key])) return said(list[i][key])
      }
      return ''
    }
    var run = (ctx.viewData && ctx.viewData.run) || {}
    return (
      said((unit.fields || {}).actor) ||
      said(unit.actor) ||
      latest(unit.history, 'author') ||
      said(run.actor) ||
      latest(run.events, 'actor')
    )
  }

  /** The "Recorded by" row of a run sheet, or null when nobody is named. */
  function runActorNode(ctx) {
    var actor = runActorOf(ctx)
    if (!actor) return null
    var doc = ctx.doc || ctx.container.ownerDocument
    var wrap = makeNode(doc, 'div', 'nn-run-actor')
    wrap.setAttribute('data-nn-run-actor', '')
    wrap.appendChild(makeNode(doc, 'span', 'nn-section-label nn-run-actor-label', 'Recorded by'))
    var party = makeNode(doc, 'span', 'nn-change-party')
    var api = (doc.defaultView && doc.defaultView.nnConsole) || GLOBAL.nnConsole
    var user = api && typeof api.userNamed === 'function' ? api.userNamed(actor) : null
    var name = actor
    if (user && typeof api.renderAvatar === 'function') {
      party.setAttribute('data-nn-user', String(user.username || ''))
      party.appendChild(api.renderAvatar(doc, user, 16))
      name = String(user.name || user.username || actor)
    }
    party.appendChild(makeNode(doc, 'span', 'nn-change-party-name', name))
    wrap.appendChild(party)
    return wrap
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
        var form = makeNode(doc, 'div', 'nn-dialog-pane')
        var inputs = Object.create(null)
        missingSlots.forEach(function (slot) {
          var label = makeNode(doc, 'label', 'proc-start-field', slot.label || slot.name)
          var input = makeNode(doc, 'input', 'proc-start-input')
          input.type = 'text'
          input.required = true
          input.name = slot.name
          label.appendChild(input)
          form.appendChild(label)
          inputs[slot.name] = input
        })
        var refusal = makeNode(doc, 'p', 'proc-action-error')
        refusal.setAttribute('role', 'alert')
        form.appendChild(refusal)
        var submit = makeNode(doc, 'button', 'proc-start-submit', 'Start procedure')
        submit.type = 'button'
        submit.addEventListener('click', function () {
          var incomplete = missingSlots.some(function (slot) { return !inputs[slot.name].value.trim() })
          if (incomplete) {
            refusal.textContent = 'Fill in all required start values.'
            return
          }
          missingSlots.forEach(function (slot) { params[slot.name] = inputs[slot.name].value.trim() })
          dialog.dismiss()
          submitRun(params, path, caller)
        })
        var cancel = makeNode(doc, 'button', 'proc-start-cancel', 'Cancel')
        cancel.type = 'button'
        var dialog = (host.nnUI || KIT).Dialog(
          {
            title: 'Start ' + (unit.name || 'procedure'),
            className: 'proc-start-dialog',
            sticky: true,
            body: [form],
            footer: [submit, cancel],
          },
          { doc: doc },
        )
        dialog.setAttribute('data-proc-sheet-start', '')
        cancel.addEventListener('click', dialog.cancel)
        dialog.present()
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
        wrap.appendChild((host.nnUI || KIT).EmptyState({ message: 'No overview fields recorded.' }, { doc: doc }))
      }
      target.appendChild(wrap)
    }

    function renderProcedureRuns(target) {
      target.innerHTML = ''
      var runs = entry && Array.isArray(entry.runs) ? entry.runs : []
      var wrap = makeNode(doc, 'section', 'ptv-proc-runs-section')
      wrap.setAttribute('data-procedure-runs', '')
      if (!runs.length) {
        var emptyBox = (host.nnUI || KIT).EmptyState(
          {
            message: unsentRuns
              ? unsentRuns + (unsentRuns === 1 ? ' run is' : ' runs are') + ' prepared here and not sent yet.'
              : 'No runs recorded for this procedure yet.',
          },
          { doc: doc },
        )
        emptyBox.classList.add('ptv-empty-runs')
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

    /** Puts the deliverables a drafted request carried back into what the person typed. */
    function restoreTyped(request) {
      if (!request.outputs) return
      var items
      try {
        items = JSON.parse(request.outputs)
      } catch {
        return
      }
      Object.keys(items).forEach(function (artifact) {
        setOutputDraft(request.step, artifact, {
          text: items[artifact].text || '',
          name: items[artifact].name || '',
        })
      })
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
              if (d.step !== slug || !d.draftId) return
              restoreTyped(d)
              store.remove(d.draftId)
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
        wrap.appendChild((host.nnUI || KIT).EmptyState({ message: 'No state recorded.' }, { doc: doc }))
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
              if (!d.draftId) return
              restoreTyped(d)
              store.remove(d.draftId)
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
      var statusPill = (host.nnUI || KIT).StatusBadge(
        {
          status: status,
          label: sheetRunStatusLabel(run),
          mark: buildStatusMark(doc, status, sheetRunStatusLabel(run)),
        },
        { doc: doc },
      )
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
    mountStepSheet: mountStepSheet,
    mountProcedureSheet: mountProcedureSheet,
    mountRunSheet: mountRunSheet,
    runActorNode: runActorNode,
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
