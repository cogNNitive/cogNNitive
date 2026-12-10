/*
 * procedures/assets/console-view-procedure.js -- the Procedure Tree view.
 *
 * The rail-and-list reading of a procedure: one row per step, a graph spine on the left,
 * the step's own prose on the right. It supersedes the accordion in
 * console-view-procedure.js: that one hides the flow inside a scroll box and repeats the
 * step name twice (toggle + card). Here the list *is* the flow.
 *
 * WHY A SPINE AND NOT A DAG
 * A procedure's `next` is a directed graph, but a person reads it as a procedure. The
 * spine keeps the reading order (top to bottom) and lets the graph live in a narrow
 * column: a lane shift is a branch, a line that comes back up is a loop, a jump too long
 * to draw is carried by a badge on the row. Nothing ever crosses, because a git graph
 * never crosses either.
 *
 * WHERE THE TRUTH COMES FROM
 * The step statuses are read from `payload.model.procedureGraphs`, the same entries the
 * stepper reads, so the two views can never disagree. The view writes nothing.
 */
registerView({
  title: 'Procedure',
  icon: 'list',
  order: 20,
  kind: 'editable',
  mount: function (ctx) {
    var doc = ctx.container.ownerDocument
    var host = doc.defaultView || (typeof globalThis !== 'undefined' ? globalThis : null)
    var model = (ctx.payload && ctx.payload.model) || {}
    var entries = Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []
    var elements = Array.isArray(model.elements) ? model.elements : []

    // One vocabulary for every row: 44px tall, name 18px, number 13px, icon 20px.
    var ROW = 44
    var RAIL_W = 168
    var SVG_NS = 'http://www.w3.org/2000/svg'

    // Lucide paths, verbatim from nnIcons so the glyph set is the console's own.
    var ICON = {
      user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />',
      bot: '<path d="M12 8V4H8" /><rect width="16" height="12" x="4" y="8" rx="2" /><path d="M2 14h2" /><path d="M20 14h2" /><path d="M15 13v2" /><path d="M9 13v2" />',
      cpu: '<path d="M12 20v2" /><path d="M12 2v2" /><path d="M17 20v2" /><path d="M17 2v2" /><path d="M2 12h2" /><path d="M2 17h2" /><path d="M2 7h2" /><path d="M20 12h2" /><path d="M20 17h2" /><path d="M20 7h2" /><path d="M7 20v2" /><path d="M7 2v2" /><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="8" y="8" width="8" height="8" rx="1" />'
    }

    var container = ctx.container
    container.innerHTML = ''
    container.classList.add('nn-procedure-tree-view')

    if (!entries.length) {
      var empty = doc.createElement('div')
      empty.className = 'empty-state'
      empty.textContent = 'No procedures in this export.'
      container.appendChild(empty)
      return { ok: true, procedures: 0 }
    }

    function makeEl(tag, cls, text) {
      var el = doc.createElement(tag)
      if (cls) el.className = cls
      if (text !== undefined && text !== null) el.textContent = String(text)
      return el
    }

    function icon(name, size) {
      var svg = doc.createElementNS(SVG_NS, 'svg')
      svg.setAttribute('viewBox', '0 0 24 24')
      svg.setAttribute('width', String(size || 20))
      svg.setAttribute('height', String(size || 20))
      svg.setAttribute('fill', 'none')
      svg.setAttribute('stroke', 'currentColor')
      svg.setAttribute('stroke-width', '2')
      svg.setAttribute('stroke-linecap', 'round')
      svg.setAttribute('stroke-linejoin', 'round')
      svg.setAttribute('aria-hidden', 'true')
      svg.innerHTML = ICON[name] || ICON.cpu
      return svg
    }

    /** The actor of a step: human, agent or engine. Default agent, as the spec says. */
    function actorOf(step) {
      var e = step && step.executor ? String(step.executor) : 'agent'
      return e === 'human' || e === 'engine' ? e : 'agent'
    }

    /**
     * The Lucide glyph of an actor. actorOf answers with the spec vocabulary
     * (human/agent/engine) while ICON is keyed by glyph name, so the two need mapping:
     * without it every lookup missed and the list drew one icon for every step.
     */
    var ACTOR_GLYPH = { human: 'user', agent: 'bot', engine: 'cpu' }
    function glyphOf(actor) { return ACTOR_GLYPH[actor] || 'cpu' }

    /** "procedures/capture_messages_procedures_NN.md" -> "Capture messages". */
    function shortProcName(file) {
      var base = String(file || '').split('/').pop().replace(/\.md$/i, '')
      base = base.replace(/_procedures_NN$/i, '').replace(/_procedures$/i, '')
      base = base.replace(/_/g, ' ').trim()
      return base ? base.charAt(0).toUpperCase() + base.slice(1) : ''
    }
    /**
     * The step label as the document wrote it. The export derives the graph name from the
     * slug, so "Resolve Entry" is that slug capitalised, not the heading. When name and
     * slug agree word for word the name is the derivation, and sentence case is what a
     * reader of the document expects.
     */
    function humanNameOf(slug, fallback) {
      var name = fallback || slug
      var a = String(slug || '').replace(/[-_]+/g, ' ').toLowerCase()
      var b = String(name || '').replace(/\s+/g, ' ').toLowerCase()
      if (!a || a !== b) return name
      return String(name).toLowerCase().replace(/^./, function (c) { return c.toUpperCase() })
    }

    // Start blank: the two selectors alone, until a procedure is chosen.
    var activeEntry = null
    var activeRun = null
    var selected = null
    var dimOff = true

    var root = makeEl('div', 'ptv-root')
    var bar = makeEl('div', 'ptv-bar')
    var card = makeEl('div', 'ptv-card')
    var body = makeEl('div', 'ptv-body')
    card.appendChild(body)
    root.appendChild(bar)
    root.appendChild(card)
    container.appendChild(root)

    function graphOf(entry) { return (entry && entry.graph) || null }
    function stepsOf(entry) {
      var g = graphOf(entry)
      return g && g.steps ? g.steps : {}
    }

    /** The fold the stepper computed for this run, or null for a definition. */
    function stateOf(entry, run) {
      if (!run) return null
      if (run.state) return run.state
      return null
    }

    /**
     * The top-to-bottom row order. A depth-first walk from the start keeps a branch's
     * steps together, which is what a person reading the document expects; steps no
     * edge reaches keep their document order at the end.
     */
    function orderOf(entry) {
      var steps = stepsOf(entry)
      var g = graphOf(entry)
      var seen = {}
      var out = []
      function walk(slug) {
        if (!slug || seen[slug] || !steps[slug]) return
        seen[slug] = true
        out.push(slug)
        ;(steps[slug].next || []).forEach(function (t) { walk(t) })
      }
      walk(g && g.start)
      Object.keys(steps).forEach(function (k) { if (!seen[k]) out.push(k) })
      return out
    }

    /** Back edges: an edge to a step already open in the depth-first walk. */
    function backEdges(entry) {
      var steps = stepsOf(entry)
      var g = graphOf(entry)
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
     * The lane of each row. A step keeps the lane of the first predecessor that reaches
     * it, so one branch runs down a straight rail instead of drifting inward. When two
     * live steps would share a lane at the same row, the rail widens.
     */
    function lanesOf(entry, order) {
      var steps = stepsOf(entry)
      var back = backEdges(entry)
      var lane = {}
      var used = {}
      var width = 1
      order.forEach(function (slug, i) {
        var preds = []
        Object.keys(steps).forEach(function (s) {
          if (back[s + '>' + slug]) return
          if ((steps[s].next || []).indexOf(slug) >= 0) preds.push(s)
        })
        var prefer
        preds.forEach(function (p) {
          if (lane[p] === undefined) return
          if (prefer === undefined || lane[p] < prefer) prefer = lane[p]
        })
        var pick = prefer === undefined ? 0 : prefer
        var key = pick + ':' + i
        while (used[key + ':' + pick]) pick++
        used[pick + ':' + i] = true
        lane[slug] = pick
        if (pick + 1 > width) width = pick + 1
      })
      return { lane: lane, width: width }
    }

    /** The opening state: the two selectors, centred, and nothing else. */
    function renderPicker() {
      card.style.display = 'none'
      var pick = makeEl('div', 'ptv-picker')
      pick.appendChild(makeEl('div', 'ptv-picker-label', 'Choose a procedure'))

      var procSel = makeEl('select', 'ptv-select ptv-select-lg')
      procSel.setAttribute('aria-label', 'Procedure')
      var blank = doc.createElement('option')
      blank.value = ''
      blank.textContent = 'Select a procedure...'
      blank.selected = true
      procSel.appendChild(blank)
      entries.forEach(function (e) {
        var o = doc.createElement('option')
        o.value = e.file || e.name || ''
        var n = Array.isArray(e.runs) ? e.runs.length : 0
        o.textContent = shortProcName(e.file) + ' (' + n + (n === 1 ? ' run' : ' runs') + ')'
        procSel.appendChild(o)
      })
      procSel.addEventListener('change', function () {
        var chosen = entries.filter(function (e) { return (e.file || e.name || '') === procSel.value })[0]
        if (!chosen) return
        activeEntry = chosen
        activeRun = (Array.isArray(chosen.runs) && chosen.runs[0]) || null
        card.style.display = ''
        render()
      })
      pick.appendChild(procSel)

      var runSel = makeEl('select', 'ptv-select ptv-select-lg')
      runSel.setAttribute('aria-label', 'Execution')
      runSel.disabled = true
      var d = doc.createElement('option')
      d.textContent = 'Definition'
      runSel.appendChild(d)
      pick.appendChild(runSel)

      body.innerHTML = ''
      var stale = root.querySelector('.ptv-picker')
      if (stale) stale.parentNode.removeChild(stale)
      root.appendChild(pick)
    }

    /** A one-line message under the bar. */
    var noticeEl = null
    function notice(text) {
      if (!noticeEl) {
        noticeEl = makeEl('div', 'ptv-notice')
        root.insertBefore(noticeEl, card)
      }
      noticeEl.textContent = text
    }

    /**
     * Asks for a run. The console cannot start one: a run is a run_start draft the domain
     * owner's agent imports with procedure_start. Mirrors the stepper so both views propose
     * the same item instead of inventing a second path.
     */
    function startRun(entry) {
      if (!ctx.store || typeof ctx.store.propose !== 'function') {
        notice('This export is read-only: ask the domain owner to start the run.')
        return
      }
      var file = entry && entry.file ? String(entry.file) : ''
      // nn-mcp wants a procedure path it can resolve, not a bare file name:
      // keep the procedures/ prefix and the .md extension.
      var path = file.replace(/^.*?(?=procedures\/)/, '')
      if (!path) path = 'procedures/' + file.split('/').pop()
      try {
        ctx.store.propose({ kind: 'run_start', procedure: path, params: {} })
        notice('Run requested for ' + (shortProcName(file) || path) + '. Send it to record the request.')
      } catch (err) {
        notice('Could not request the run: ' + (err && err.message ? err.message : String(err)))
      }
    }

    function render() {
      bar.innerHTML = ''
      body.innerHTML = ''
      if (!activeEntry) { renderPicker(); return }
      var graph = graphOf(activeEntry)
      if (!graph) {
        body.appendChild(makeEl('div', 'empty-state', 'The definition of ' + (activeEntry.file || 'this procedure') + ' is not in this export.'))
        return
      }

      var procSel = makeEl('select', 'ptv-select')
      procSel.setAttribute('aria-label', 'Procedure')
      entries.forEach(function (e) {
        var o = doc.createElement('option')
        o.value = e.file || e.name || ''
        o.textContent = e.name || e.file || 'Procedure'
        if (e === activeEntry) o.selected = true
        procSel.appendChild(o)
      })
      procSel.addEventListener('change', function () {
        var pick = entries.filter(function (e) { return (e.file || e.name || '') === procSel.value })[0]
        if (pick) { activeEntry = pick; activeRun = null; selected = null; render() }
      })
      bar.appendChild(procSel)

      var runs = Array.isArray(activeEntry.runs) ? activeEntry.runs : []
      var runSel = makeEl('select', 'ptv-select')
      runSel.setAttribute('aria-label', 'Execution')
      var defOpt = doc.createElement('option')
      defOpt.value = ''
      defOpt.textContent = 'Definition'
      runSel.appendChild(defOpt)
      runs.forEach(function (r) {
        var o = doc.createElement('option')
        o.value = r.id
        o.textContent = r.id
        if (activeRun && activeRun.id === r.id) o.selected = true
        runSel.appendChild(o)
      })
      if (!activeRun) defOpt.selected = true
      runSel.addEventListener('change', function () {
        activeRun = runs.filter(function (r) { return r.id === runSel.value })[0] || null
        selected = null
        render()
      })
      bar.appendChild(runSel)

      var state = stateOf(activeEntry, activeRun)
      var total = Object.keys(stepsOf(activeEntry)).length
      var summary = makeEl('span', 'ptv-summary')
      summary.textContent = !activeRun
        ? 'The document as defined \u00b7 ' + total + ' steps'
        : (state && state.status ? state.status : 'open') + ' \u00b7 ' +
          (state && state.path ? state.path.length : 0) + ' of ' + total + ' walked'
      bar.appendChild(summary)

      var spacer = makeEl('span', 'ptv-spacer')
      bar.appendChild(spacer)

      var runBtn = makeEl('button', 'ptv-run', 'Run')
      runBtn.setAttribute('type', 'button')
      runBtn.setAttribute('data-ptv-run', '')
      // A run already exists, so there is nothing to request from this view: the
      // button only makes sense while the definition itself is shown.
      runBtn.disabled = !!activeRun
      runBtn.title = activeRun
        ? 'This is a run, not a definition: switch back to the definition to request a new one'
        : 'Ask the domain owner to start a run of this procedure'
      if (!activeRun) runBtn.addEventListener('click', function () { startRun(activeEntry) })
      bar.appendChild(runBtn)

      var toggle = makeEl('label', 'ptv-check')
      var cb = doc.createElement('input')
      cb.type = 'checkbox'
      cb.checked = dimOff
      cb.addEventListener('change', function () { dimOff = cb.checked; render() })
      toggle.appendChild(cb)
      toggle.appendChild(doc.createTextNode('Dim untaken'))
      bar.appendChild(toggle)

      draw(state)
    }

    function draw(state) {
      var order = orderOf(activeEntry)
      var lanes = lanesOf(activeEntry, order)
      var steps = stepsOf(activeEntry)
      if (!order.length) {
        body.appendChild(makeEl('div', 'empty-state', 'This procedure has no steps.'))
        return
      }

      var walked = {}
      if (state && Array.isArray(state.path)) state.path.forEach(function (s) { walked[s] = true })

      function statusOf(slug) {
        if (!activeRun) return 'definition'
        if (state && state.steps && state.steps[slug]) return state.steps[slug].status
        return 'pending'
      }

      var rail = makeEl('div', 'ptv-rail')
      var list = makeEl('div', 'ptv-list')
      var panel = makeEl('div', 'ptv-panel')
      body.style.gridTemplateColumns = RAIL_W + 'px minmax(0,1fr) minmax(0,1fr)'

      var yOf = {}
      order.forEach(function (slug, i) { yOf[slug] = i * ROW + ROW / 2 })
      var laneGap = 24
      var centre = RAIL_W / 2 - ((lanes.width - 1) * laneGap) / 2
      function xOf(slug) { return centre + (lanes.lane[slug] || 0) * laneGap }

      var total = order.length * ROW
      var svg = doc.createElementNS(SVG_NS, 'svg')
      svg.setAttribute('viewBox', '0 0 ' + RAIL_W + ' ' + total)
      svg.setAttribute('height', String(total))
      svg.setAttribute('width', String(RAIL_W))
      rail.appendChild(svg)

      var back = backEdges(activeEntry)

      Object.keys(steps).forEach(function (from) {
        ;(steps[from].next || []).forEach(function (to) {
          if (!steps[to]) return
          if (back[from + '>' + to]) return
          var taken = !!walked[from] && !!walked[to]
          var x1 = xOf(from), y1 = yOf[from], x2 = xOf(to), y2 = yOf[to]
          var d
          if (Math.abs(x1 - x2) < 0.5) {
            d = 'M ' + x1 + ' ' + y1 + ' L ' + x2 + ' ' + y2
          } else {
            var my = (y1 + y2) / 2
            d = 'M ' + x1 + ' ' + y1 + ' C ' + x1 + ' ' + my + ', ' + x2 + ' ' + my + ', ' + x2 + ' ' + y2
          }
          var p = doc.createElementNS(SVG_NS, 'path')
          p.setAttribute('d', d)
          p.setAttribute('fill', 'none')
          p.setAttribute('stroke', taken ? 'var(--nn-status-applied, #16a34a)' : 'var(--nn-muted, #a1a1aa)')
          p.setAttribute('stroke-width', taken ? '2' : '1.5')
          p.setAttribute('stroke-opacity', taken ? '1' : dimOff ? '0.3' : '0.08')
          p.setAttribute('stroke-linecap', 'round')
          if (!taken) p.setAttribute('stroke-dasharray', '3 3')
          svg.appendChild(p)
        })
      })

      Object.keys(back).forEach(function (key) {
        var parts = key.split('>')
        var from = parts[0], to = parts[1]
        if (yOf[from] === undefined || yOf[to] === undefined) return
        var taken = !!walked[from]
        var x = xOf(from), y1 = yOf[from], y2 = yOf[to], xr = x - 16
        var d = 'M ' + x + ' ' + y1 + ' C ' + xr + ' ' + (y1 - 6) + ', ' + xr + ' ' + (y2 + 6) + ', ' + x + ' ' + y2
        var p = doc.createElementNS(SVG_NS, 'path')
        p.setAttribute('d', d)
        p.setAttribute('fill', 'none')
        p.setAttribute('stroke', taken ? 'var(--nn-concept-5, #ec4899)' : 'var(--nn-muted, #a1a1aa)')
        p.setAttribute('stroke-width', '1.8')
        p.setAttribute('stroke-dasharray', '4 3')
        p.setAttribute('stroke-opacity', taken ? '0.95' : dimOff ? '0.25' : '0')
        svg.appendChild(p)
      })

      order.forEach(function (slug) {
        var step = steps[slug]
        var st = statusOf(slug)
        var x = xOf(slug), y = yOf[slug]
        var actor = actorOf(step)
        var colour = actor === 'human'
          ? 'var(--nn-concept-7, #f97316)'
          : actor === 'engine'
            ? 'var(--nn-concept-1, #3b82f6)'
            : 'var(--nn-concept-2, #8b5cf6)'
        var off = st === 'pending' || st === 'off_path'
        var g = doc.createElementNS(SVG_NS, 'g')
        if (off) g.setAttribute('opacity', dimOff ? '0.5' : '0.14')
        if (state && state.currentStep === slug) g.setAttribute('class', 'ptv-cur')
        var shape
        if (step.stepType === 'decision') {
          shape = doc.createElementNS(SVG_NS, 'rect')
          shape.setAttribute('x', String(x - 8.5))
          shape.setAttribute('y', String(y - 8.5))
          shape.setAttribute('width', '17')
          shape.setAttribute('height', '17')
          shape.setAttribute('rx', '2')
          shape.setAttribute('transform', 'rotate(45 ' + x + ' ' + y + ')')
        } else {
          shape = doc.createElementNS(SVG_NS, 'circle')
          shape.setAttribute('cx', String(x))
          shape.setAttribute('cy', String(y))
          shape.setAttribute('r', '12')
        }
        shape.setAttribute('fill', off ? 'var(--nn-surface, #fff)' : colour)
        shape.setAttribute('stroke', colour)
        shape.setAttribute('stroke-width', '2.4')
        g.appendChild(shape)
        var glyph = doc.createElementNS(SVG_NS, 'g')
        glyph.setAttribute('transform', 'translate(' + (x - 6.5) + ' ' + (y - 6.5) + ') scale(0.54)')
        glyph.setAttribute('fill', 'none')
        glyph.setAttribute('stroke', off ? colour : 'var(--nn-surface, #fff)')
        glyph.setAttribute('stroke-width', '2.4')
        glyph.setAttribute('stroke-linecap', 'round')
        glyph.setAttribute('stroke-linejoin', 'round')
        glyph.innerHTML = ICON[glyphOf(actor)]
        g.appendChild(glyph)
        svg.appendChild(g)
      })

      rail.style.height = total + 'px'

      order.forEach(function (slug, i) {
        var step = steps[slug]
        var st = statusOf(slug)
        var row = makeEl('button', 'ptv-row' + (slug === selected ? ' sel' : ''))
        row.setAttribute('type', 'button')
        row.setAttribute('data-step', slug)
        row.setAttribute('data-status', st)
        row.style.height = ROW + 'px'
        row.appendChild(makeEl('span', 'ptv-num', String(i + 1).padStart(2, '0')))
        var ico = makeEl('span', 'ptv-ico ' + actorOf(step))
        ico.appendChild(icon(glyphOf(actorOf(step)), 20))
        row.appendChild(ico)
        var nameWrap = makeEl('span', 'ptv-name')
        nameWrap.appendChild(makeEl('span', 'ptv-name-text', humanNameOf(slug, step.name)))
        if (state && state.currentStep === slug) nameWrap.appendChild(makeEl('span', 'ptv-cur-mark', 'CURRENT'))
        row.appendChild(nameWrap)
        row.addEventListener('click', function () { selected = slug; render() })
        list.appendChild(row)
      })
      list.style.height = total + 'px'

      body.appendChild(rail)
      body.appendChild(list)
      body.appendChild(panel)

      var focus = selected || (state && state.currentStep) || order[0]
      drawPanel(panel, steps[focus], focus, state, statusOf(focus))
    }

    /** The Work element a step stands for, in the document of the open procedure. */
    function elementOfStep(slug) {
      var found = null
      elements.forEach(function (cand) {
        if (cand && cand.slug === slug && (!activeEntry.file || cand.modelFile === activeEntry.file)) found = cand
      })
      return found
    }

    /**
     * The step as its Work element card, opened the way the console opens any element: the
     * bluepriNNt's Step sheet (console-sheet-step.js) leads and the element's fields are the
     * Generic tab. The sheet reads the run's slot values from its own `viewData` entry, keyed
     * by its id, `step`. Null when the page has no UI kit or no sheet for Work.
     */
    function stepCard(el, badge) {
      var rt = host.nnConsole
      var ui = host.nnUI
      if (!el || !rt || typeof rt.elementSheetMount !== 'function') return null
      if (!ui || typeof ui.ElementCard !== 'function') return null
      var stepper = host.nnProcedureStepper
      var values = stepper && typeof stepper.slotValuesOf === 'function' ? stepper.slotValuesOf(activeRun) : {}
      var sheet = rt.elementSheetMount(doc, el, null, {
        payload: { schema: ctx.payload && ctx.payload.schema, model: model, viewData: { step: { values: values } } }
      })
      if (!sheet) return null
      var fields = el.fields && typeof el.fields === 'object' ? el.fields : {}
      return ui.ElementCard(
        {
          id: el.id,
          name: el.name,
          conceptId: el.concept,
          description: el.description,
          fields: Object.keys(fields).map(function (k) { return { name: k, value: fields[k] } }),
          relations: el.relations || [],
          citations: el.citations
        },
        { doc: doc, modelId: el.modelId || '', collapsible: false, open: true, head: [badge], sheet: sheet }
      )
    }

    function drawPanel(panel, step, slug, state, st) {
      if (!step) return
      var el = elementOfStep(slug)
      var badge = makeEl('span', 'ptv-badge ' + st, st === 'definition' ? 'in definition' : st)
      var card = stepCard(el, badge)
      if (card) {
        card.classList.add('ptv-step-card')
        card.setAttribute('data-step', slug)
        panel.appendChild(card)
      } else {
        var head = makeEl('div', 'ptv-panel-head')
        head.appendChild(makeEl('h2', 'ptv-panel-title', humanNameOf(slug, step.name)))
        head.appendChild(badge)
        panel.appendChild(head)
        panel.appendChild(makeEl('p', 'ptv-muted', 'This step has no Work element in this export.'))
      }

      // What the run adds sits under the card, never inside a sheet tab.
      var st8 = state && state.steps && state.steps[slug]
      if (st8 && st8.attempt) {
        var facts = makeEl('div', 'ptv-facts')
        var row = makeEl('div', 'ptv-fact')
        row.appendChild(makeEl('div', 'ptv-fact-k', 'Attempts'))
        row.appendChild(makeEl('div', 'ptv-fact-v', String(st8.attempt)))
        facts.appendChild(row)
        panel.appendChild(facts)
      }

      if (el) {
        var openBtn = makeEl('button', 'ptv-open-element', 'Open the element in Knowledge')
        openBtn.setAttribute('type', 'button')
        openBtn.addEventListener('click', function () {
          var fn = host.nnConsole && host.nnConsole.focusElementCard
          if (typeof fn === 'function') fn(doc, el.id || el.slug)
        })
        panel.appendChild(openBtn)
      }
    }

    render()

    return {
      ok: true,
      procedures: entries.length,
      unmount: function () { container.innerHTML = '' }
    }
  }
})
