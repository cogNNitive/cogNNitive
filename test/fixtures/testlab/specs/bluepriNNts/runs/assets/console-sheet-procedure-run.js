/* runs/assets/console-sheet-procedure-run.js - the Procedure Run custom sheet.
   Delegates to nnProcedureStepper.mountRunSheet so opening a run inside the
   Procedures -> Runs view or opening a Procedure Run card in Knowledge renders
   the same interactive walk (spine, step list, Your Turn controls, deliverables, projection). */

/* global registerSheet */
registerSheet({
  id: 'procedure-run',
  title: 'Run',
  unit: 'element',
  concept: 'Procedure Run',
  order: 90,
  mount: function (ctx) {
    var stepper = typeof nnProcedureStepper !== 'undefined' ? nnProcedureStepper : null
    if (!stepper || typeof stepper.mountRunSheet !== 'function') {
      var doc = ctx.doc || ctx.container.ownerDocument
      var empty = doc.createElement('p')
      empty.className = 'empty-state'
      empty.textContent = 'Procedure runtime is not available.'
      ctx.container.appendChild(empty)
      return { onShow: function () {} }
    }
    return stepper.mountRunSheet(ctx) || { onShow: function () {} }
  },
})
