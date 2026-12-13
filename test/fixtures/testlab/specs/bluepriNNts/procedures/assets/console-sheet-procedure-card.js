/* procedures/assets/console-sheet-procedure-card.js - the Procedure custom sheet.
   Delegates to nnProcedureStepper.mountProcedureSheet so Definition inside the
   Procedures view and Procedure element cards inside Knowledge render the same
   authoritative sheet (diagram spine, step list, selected Work step, and Run action). */

/* global registerSheet */
registerSheet({
  id: 'procedure-card',
  title: 'Flow',
  unit: 'element',
  concept: 'Procedure',
  order: 90,
  mount: function (ctx) {
    var stepper = typeof nnProcedureStepper !== 'undefined' ? nnProcedureStepper : null
    if (!stepper || typeof stepper.mountProcedureSheet !== 'function') {
      var doc = ctx.doc || ctx.container.ownerDocument
      var empty = doc.createElement('p')
      empty.className = 'empty-state'
      empty.textContent = 'Procedure runtime is not available.'
      ctx.container.appendChild(empty)
      return { onShow: function () {} }
    }
    return stepper.mountProcedureSheet(ctx) || { onShow: function () {} }
  },
})
