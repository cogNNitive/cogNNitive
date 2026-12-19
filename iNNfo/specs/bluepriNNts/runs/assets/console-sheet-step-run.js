/* runs/assets/console-sheet-step-run.js - the Step Run concept, read as a run log.

   A Step Run is one step of one run: what it is waiting for, what it produced,
   and why it failed. The generic card shows it as a list of unlabelled values; this
   sheet shows the state first, then the facts in the order an operator reads them.

   It also covers the other run KUs through the same shape, because they share
   the vocabulary: a run is a state, a sequence and a set of artifacts. */

/* global registerSheet */
registerSheet({
  id: 'step-run',
  title: 'Run',
  unit: 'element',
  concept: 'Step Run',
  order: 90,
  mount: function (ctx) {
    var doc = ctx.container.ownerDocument
    var unit = ctx.unitData || {}
    var fields = unit.fields || {}
    var root = doc.createElement('div')
    root.className = 'nn-scene-sheet'
    ctx.container.appendChild(root)

    function text(value) {
      if (value === undefined || value === null) return ''
      return String(value)
    }
    function el(tag, className, content) {
      var node = doc.createElement(tag)
      if (className) node.className = className
      if (content !== undefined) node.textContent = content
      return node
    }
    function badge(value, extra) {
      return el('span', 'nn-badge ' + (extra || ''), text(value))
    }
    function grid(keys) {
      var list = el('dl', 'nn-params-grid')
      keys.forEach(function (key) {
        list.appendChild(el('dt', 'nn-section-label', key))
        var value = el('dd', 'nn-cascade-value', text(fields[key]))
        if (/[/\\]/.test(text(fields[key])) || text(fields[key]).length > 50) {
          value.classList.add('nn-scene-sheet-token')
        }
        list.appendChild(value)
      })
      return list
    }
    function nonEmpty(keys) {
      return keys.filter(function (key) {
        return text(fields[key]).trim() !== ''
      })
    }
    function runActorOf() {
      var unit = ctx.unitData || {}
      if (text(fields.actor).trim()) return text(fields.actor).trim()
      if (text(unit.actor).trim()) return text(unit.actor).trim()
      var history = Array.isArray(unit.history) ? unit.history : []
      for (var i = history.length - 1; i >= 0; i--) {
        if (history[i] && text(history[i].author).trim()) return text(history[i].author).trim()
      }
      var run = ctx.viewData && ctx.viewData.run
      if (run) {
        if (text(run.actor).trim()) return text(run.actor).trim()
        var events = Array.isArray(run.events) ? run.events : []
        for (var j = events.length - 1; j >= 0; j--) {
          if (events[j] && text(events[j].actor).trim()) return text(events[j].actor).trim()
        }
      }
      return ''
    }
    function actorNode(actor) {
      var wrap = el('div', 'nn-run-actor', null)
      wrap.setAttribute('data-nn-run-actor', '')
      wrap.appendChild(el('span', 'nn-section-label nn-run-actor-label', 'Recorded by'))
      var party = el('span', 'nn-change-party', null)
      var api = typeof nnConsole !== 'undefined' ? nnConsole : null
      var user = api && typeof api.userNamed === 'function' ? api.userNamed(actor) : null
      if (user && typeof api.renderAvatar === 'function') {
        party.setAttribute('data-nn-user', String(user.username || ''))
        party.appendChild(api.renderAvatar(doc, user, 16))
        party.appendChild(el('span', 'nn-change-party-name', text(user.name || user.username || actor)))
      } else {
        party.appendChild(el('span', 'nn-change-party-name', actor))
      }
      wrap.appendChild(party)
      return wrap
    }

    var status = text(fields.status).trim()
    var failed = status === 'failed'

    var head = el('div', 'nn-scene-sheet-headbar')
    var titleGroup = el('div', 'nn-scene-title-group')
    titleGroup.appendChild(el('span', 'nn-scene-title', text(unit.name || unit.slug)))
    var sub = [text(fields.procedure), text(fields.step)].filter(Boolean).join(' · ')
    titleGroup.appendChild(el('span', 'nn-scene-summary', sub || 'No procedure recorded'))
    head.appendChild(titleGroup)
    if (status) head.appendChild(badge(status, failed ? 'nn-stale-badge' : 'nn-verdict-pill'))
    if (text(fields.attempt)) head.appendChild(badge('attempt ' + fields.attempt, 'nn-src-badge'))
    if (text(fields.seq)) head.appendChild(badge('seq ' + fields.seq))
    root.appendChild(head)

    var tabList = el('div', 'nn-scene-tabs')
    tabList.setAttribute('role', 'tablist')
    tabList.setAttribute('aria-label', 'Run details for ' + (unit.name || unit.slug))
    var panels = []
    var tabs = []
    function addTab(label, hint) {
      var panel = el('section', 'nn-scene-panel')
      panel.setAttribute('role', 'tabpanel')
      var tab = el('button', 'nn-scene-tab', label)
      tab.type = 'button'
      tab.setAttribute('role', 'tab')
      if (hint) tab.title = hint
      var index = tabs.length
      tab.addEventListener('click', function () {
        show(index)
      })
      tabList.appendChild(tab)
      tabs.push(tab)
      panels.push(panel)
      return panel
    }
    function show(index) {
      tabs.forEach(function (tab, i) {
        var on = i === index
        tab.setAttribute('aria-selected', on ? 'true' : 'false')
        panels[i].hidden = !on
      })
    }

    // State: what it is doing, and what it is waiting on.
    var statePanel = addTab('State', 'Current step, attempt and what it waits for')
    var stateKeys = nonEmpty(['status', 'step', 'procedure', 'attempt', 'seq', 'waiting_on', 'holder', 'base_seq'])
    var actor = runActorOf()
    if (actor) statePanel.appendChild(actorNode(actor))
    if (stateKeys.length) statePanel.appendChild(grid(stateKeys))
    else statePanel.appendChild(el('p', 'empty-state', 'No state recorded.'))

    // Output: what the step produced, and where it landed.
    var outputPanel = addTab('Output', 'Artifacts, revisions and the outcome')
    var outputKeys = nonEmpty(['output', 'output_status', 'outcome', 'artifacts', 'rev', 'value'])
    if (outputKeys.length) outputPanel.appendChild(grid(outputKeys))
    else outputPanel.appendChild(el('p', 'empty-state', 'No output recorded yet.'))

    // Failure: the reason, only when there is one.
    if (text(fields.failure).trim() || text(fields.failure_reason).trim()) {
      var failurePanel = addTab('Failure', 'Why it stopped')
      var failure = el('p', 'nn-narration', text(fields.failure || fields.failure_reason))
      failure.style.whiteSpace = 'pre-wrap'
      failurePanel.appendChild(failure)
    }

    var placed = {}
    stateKeys.concat(outputKeys, ['failure', 'failure_reason']).forEach(function (k) {
      placed[k] = true
    })
    var rest = Object.keys(fields).filter(function (k) {
      return !placed[k] && k !== 'sources' && k !== 'source'
    })
    if (rest.length) {
      outputPanel.appendChild(el('h4', 'nn-section-label font-bold text-base', 'Other'))
      outputPanel.appendChild(grid(rest))
    }

    root.appendChild(tabList)
    panels.forEach(function (panel) {
      root.appendChild(panel)
    })
    show(0)
    if (text(unit.location)) root.appendChild(el('p', 'nn-source-from', text(unit.location)))
    return { onShow: function () {} }
  },
})
