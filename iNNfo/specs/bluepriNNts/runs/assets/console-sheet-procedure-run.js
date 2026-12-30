/* runs/assets/console-sheet-procedure-run.js - the Procedure Run custom sheet.
   Delegates to nnProcedureStepper.mountRunSheet so opening a run inside the
   Procedures -> Runs view or opening a Procedure Run card in the Navigator renders
   the same interactive walk (spine, step list, Your Turn controls, deliverables, projection). */

/* global registerSheet */
registerSheet({
  id: 'procedure-run',
  title: 'Run',
  unit: 'element',
  concept: 'Procedure Run',
  order: 90,
  mount: function (ctx) {
    var doc = ctx.doc || ctx.container.ownerDocument
    var unit = ctx.unitData || {}
    var fields = unit.fields || {}
    function text(value) {
      return value === undefined || value === null ? '' : String(value)
    }
    function runActorOf() {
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
      var wrap = doc.createElement('div')
      wrap.className = 'nn-run-actor'
      wrap.setAttribute('data-nn-run-actor', '')
      var label = doc.createElement('span')
      label.className = 'nn-section-label nn-run-actor-label'
      label.textContent = 'Recorded by'
      wrap.appendChild(label)
      var party = doc.createElement('span')
      party.className = 'nn-change-party'
      var api = typeof nnConsole !== 'undefined' ? nnConsole : null
      var user = api && typeof api.userNamed === 'function' ? api.userNamed(actor) : null
      if (user && typeof api.renderAvatar === 'function') {
        party.setAttribute('data-nn-user', String(user.username || ''))
        party.appendChild(api.renderAvatar(doc, user, 16))
        var name = doc.createElement('span')
        name.className = 'nn-change-party-name'
        name.textContent = text(user.name || user.username || actor)
        party.appendChild(name)
      } else {
        var plain = doc.createElement('span')
        plain.className = 'nn-change-party-name'
        plain.textContent = actor
        party.appendChild(plain)
      }
      wrap.appendChild(party)
      return wrap
    }
    var stepper = typeof nnProcedureStepper !== 'undefined' ? nnProcedureStepper : null
    if (!stepper || typeof stepper.mountRunSheet !== 'function') {
      var empty = doc.createElement('p')
      empty.className = 'empty-state'
      empty.textContent = 'Procedure runtime is not available.'
      ctx.container.appendChild(empty)
      return { onShow: function () {} }
    }
    var handle = stepper.mountRunSheet(ctx) || { onShow: function () {} }
    var actor = runActorOf()
    if (actor) ctx.container.appendChild(actorNode(actor))
    return handle
  },
})
