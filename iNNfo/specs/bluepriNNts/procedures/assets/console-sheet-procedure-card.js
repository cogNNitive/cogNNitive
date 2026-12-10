/* procedures/assets/console-sheet-procedure.js - the Procedure concept, read as a run.

   A Procedure is a document that says who does what in which order. The generic card
   lists five fields and a long relations list; this sheet leads with what the procedure
   is for and what it needs, and puts its works in a tab of their own, in the order the
   procedure declares them. */

/* global registerSheet */
registerSheet({
  id: 'procedure-card',
  title: 'Procedure',
  unit: 'element',
  concept: 'Procedure',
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
        if (text(fields[key]).length > 60) value.classList.add('nn-scene-sheet-token')
        list.appendChild(value)
      })
      return list
    }
    function nonEmpty(keys) {
      return keys.filter(function (key) {
        return text(fields[key]).trim() !== ''
      })
    }

    // The works are the steps that point at this procedure (`parent`), so the incoming
    // relations are the sequence, not the outgoing ones.
    var works = (ctx.incomingRelations || []).filter(function (relation) {
      return relation && relation.target
    })

    var head = el('div', 'nn-scene-sheet-headbar')
    var titleGroup = el('div', 'nn-scene-title-group')
    titleGroup.appendChild(el('span', 'nn-scene-title', text(unit.name || fields.short_name || unit.slug)))
    titleGroup.appendChild(el('span', 'nn-scene-summary', text(fields.summary).slice(0, 140) || 'No summary'))
    head.appendChild(titleGroup)
    if (text(fields.category)) head.appendChild(badge(fields.category))
    if (works.length) head.appendChild(badge(works.length + ' step(s)', 'nn-src-badge'))
    root.appendChild(head)

    var tabList = el('div', 'nn-scene-tabs')
    tabList.setAttribute('role', 'tablist')
    tabList.setAttribute('aria-label', 'Procedure details for ' + (unit.name || unit.slug))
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

    var overviewPanel = addTab('Overview', 'What the procedure is for and what it needs')
    if (text(fields.summary)) {
      var summary = el('p', 'nn-narration', text(fields.summary))
      summary.style.whiteSpace = 'pre-wrap'
      overviewPanel.appendChild(summary)
    }
    var overviewKeys = nonEmpty(['category', 'short_name', 'inputs_required', 'outputs_expected'])
    if (overviewKeys.length) overviewPanel.appendChild(grid(overviewKeys))

    var stepsPanel = addTab('Steps', 'The works in the order the procedure declares them')
    if (works.length) {
      var list = el('ol', 'nn-scene-sheet-layers')
      works.forEach(function (relation) {
        var item = doc.createElement('li')
        var label = el('span', 'nn-scene-sheet-layer-name', text(relation.targetLabel || relation.target))
        item.appendChild(label)
        if (relation.field) item.appendChild(el('span', 'nn-scene-sheet-layer-where', text(relation.field)))
        list.appendChild(item)
      })
      stepsPanel.appendChild(list)
    } else {
      stepsPanel.appendChild(el('p', 'empty-state', 'No steps in this procedure.'))
    }

    var placed = {}
    overviewKeys.concat(['summary', 'short_name']).forEach(function (k) {
      placed[k] = true
    })
    var rest = Object.keys(fields).filter(function (k) {
      return !placed[k] && k !== 'sources' && k !== 'source'
    })
    if (rest.length) {
      stepsPanel.appendChild(el('h4', 'nn-section-label font-bold text-base', 'Other'))
      stepsPanel.appendChild(grid(rest))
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
