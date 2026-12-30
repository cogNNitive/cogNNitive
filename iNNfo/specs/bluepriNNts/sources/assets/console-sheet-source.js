/* sources/assets/console-sheet-source.js - the Source concept, read as what it is.

   A Source is a document that entered a domaiNN: its summary, tags, and the linked
   sidecar or kNNowledge document it points to. */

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
    titleGroup.appendChild(
      el(
        'span',
        'nn-scene-summary',
        text(fields.summary).slice(0, 140) ||
          text(fields.source_knowledge).slice(0, 110) ||
          'No summary',
      ),
    )
    head.appendChild(titleGroup)
    root.appendChild(head)

    var sourcePanel = el('section', 'nn-scene-panel')
    var sourceKeys = nonEmpty(['source_knowledge', 'summary', 'tags'])
    if (sourceKeys.length) sourcePanel.appendChild(grid(sourceKeys))
    else sourcePanel.appendChild(ctx.ui.EmptyState({ message: 'No source details recorded.' }, { doc: doc }))

    var placed = {}
    sourceKeys.forEach(function (k) {
      placed[k] = true
    })
    var rest = Object.keys(fields).filter(function (k) {
      return !placed[k] && k !== 'sources' && k !== 'source'
    })
    if (rest.length) {
      sourcePanel.appendChild(el('h4', 'nn-section-label font-bold text-base', 'Other'))
      sourcePanel.appendChild(grid(rest))
    }

    root.appendChild(sourcePanel)
    if (text(unit.location)) root.appendChild(el('p', 'nn-source-from', text(unit.location)))
    return { onShow: function () {} }
  },
})
