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
    // A field that names a unit of this domaiNN is drawn as that unit.
    var elements = (ctx.payload && ctx.payload.model && ctx.payload.model.elements) || []
    var CONCEPT_OF_FIELD = { procedure: 'Procedure', step: 'Step' }
    function unitOfField(key) {
      var concept = CONCEPT_OF_FIELD[key]
      if (!concept) return null
      var wanted = text(fields[key])
      return (
        elements.find(function (e) {
          return e.concept === concept && (e.slug === wanted || e.name === wanted || e.id === wanted)
        }) || null
      )
    }
    function valueNode(key) {
      if (key === 'status') return ctx.ui.StatusBadge({ status: text(fields[key]) }, { doc: doc })
      var named = unitOfField(key)
      if (!named) return null
      return ctx.ui.Ku(
        'element',
        { model: named.modelId, id: named.id, label: named.name, concept: named.concept },
        { doc: doc },
      )
    }
    function grid(keys) {
      var list = el('dl', 'nn-scene-sheet-grid')
      keys.forEach(function (key) {
        list.appendChild(el('dt', 'nn-section-label', key))
        var node = valueNode(key)
        var value = el('dd', 'nn-cascade-value', node ? undefined : text(fields[key]))
        if (node) value.appendChild(node)
        else if (/[/\\]/.test(text(fields[key]))) {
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
    var stepper = typeof nnProcedureStepper !== 'undefined' ? nnProcedureStepper : null

    var panels = []
    var items = []
    function addTab(label, hint) {
      var panel = el('section', 'nn-scene-panel')
      panel.setAttribute('role', 'tabpanel')
      items.push({ id: String(panels.length), label: label, attrs: { title: hint } })
      panels.push(panel)
      return panel
    }
    function show(id) {
      panels.forEach(function (panel, i) {
        panel.hidden = String(i) !== id
      })
    }

    // State: what it is doing, and what it is waiting on.
    var statePanel = addTab('State', 'Current step, attempt and what it waits for')
    var stateKeys = nonEmpty(['status', 'step', 'procedure', 'attempt', 'seq', 'waiting_on', 'holder', 'base_seq'])
    var actor = stepper && stepper.runActorNode(ctx)
    if (actor) statePanel.appendChild(actor)
    if (stateKeys.length) statePanel.appendChild(grid(stateKeys))
    else statePanel.appendChild(ctx.ui.EmptyState({ message: 'No state recorded.' }, { doc: doc }))

    // Output: what the step produced, and where it landed.
    var outputPanel = addTab('Output', 'Artifacts, revisions and the outcome')
    var outputKeys = nonEmpty(['output', 'output_status', 'outcome', 'artifacts', 'rev', 'value'])
    if (outputKeys.length) outputPanel.appendChild(grid(outputKeys))
    else outputPanel.appendChild(ctx.ui.EmptyState({ message: 'No output recorded yet.' }, { doc: doc }))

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

    root.appendChild(
      ctx.ui.Tabs(
        {
          ariaLabel: 'Run details for ' + (unit.name || unit.slug),
          items: items,
          active: '0',
          onSelect: show,
        },
        { doc: doc },
      ),
    )
    panels.forEach(function (panel) {
      root.appendChild(panel)
    })
    show('0')
    return { onShow: function () {} }
  },
})
