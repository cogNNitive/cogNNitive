/* sources/assets/console-sheet-source.js - the Source concept, read as what it is.

   A Source is a document that entered a domaiNN: where it came from, whether it is
   still authoritative, and which model it became. The generic card lists seven flat
   fields; this sheet puts the status where a person decides on it and the origin as the
   thing they check. */

/* global registerSheet */
registerSheet({
  id: 'source',
  title: 'Source',
  unit: 'element',
  concept: 'Source',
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
        if (/[/\\]|^https?:/.test(text(fields[key])) || text(fields[key]).length > 50) {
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

    var head = el('div', 'nn-scene-sheet-headbar')
    var titleGroup = el('div', 'nn-scene-title-group')
    titleGroup.appendChild(el('span', 'nn-scene-title', text(unit.name || unit.slug)))
    titleGroup.appendChild(el('span', 'nn-scene-summary', text(fields.summary).slice(0, 140) || text(fields.origin_uri).slice(0, 110) || 'No summary'))
    head.appendChild(titleGroup)
    if (text(fields.type)) head.appendChild(badge(fields.type))
    if (text(fields.status)) head.appendChild(badge(fields.status, 'nn-verdict-pill'))
    if (text(fields.format)) head.appendChild(badge(fields.format, 'nn-src-badge'))
    root.appendChild(head)

    var tabList = el('div', 'nn-scene-tabs')
    tabList.setAttribute('role', 'tablist')
    tabList.setAttribute('aria-label', 'Source details for ' + (unit.name || unit.slug))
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

    var originPanel = addTab('Origin', 'Where it came from and how it was captured')
    if (text(fields.origin_uri)) {
      var link = doc.createElement('a')
      link.href = text(fields.origin_uri)
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = text(fields.origin_uri)
      link.className = 'nn-source-from nn-scene-sheet-token'
      originPanel.appendChild(link)
    }
    var originKeys = nonEmpty(['type', 'format', 'raw_path', 'source_model'])
    if (originKeys.length) originPanel.appendChild(grid(originKeys))

    var statusPanel = addTab('Status', 'Authority, summary and the model it became')
    var statusKeys = nonEmpty(['status', 'summary', 'source_model'])
    if (statusKeys.length) statusPanel.appendChild(grid(statusKeys))
    else statusPanel.appendChild(el('p', 'empty-state', 'No status recorded.'))

    var placed = {}
    originKeys.concat(statusKeys, ['origin_uri']).forEach(function (k) {
      placed[k] = true
    })
    var rest = Object.keys(fields).filter(function (k) {
      return !placed[k] && k !== 'sources' && k !== 'source'
    })
    if (rest.length) {
      statusPanel.appendChild(el('h4', 'nn-section-label font-bold text-base', 'Other'))
      statusPanel.appendChild(grid(rest))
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
