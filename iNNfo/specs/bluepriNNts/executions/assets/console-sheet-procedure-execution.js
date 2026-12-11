/* executions/assets/console-sheet-procedure-execution.js - the Procedure Execution custom sheet.
   Delegates to nnProcedureStepper.mountExecutionSheet so opening an execution inside the
   Procedures -> Executions view or opening a Procedure Execution card in Knowledge renders
   the same interactive walk (spine, step list, Your Turn controls, deliverables, projection). */

/* global registerSheet */
registerSheet({
  id: 'procedure-execution',
  title: 'Execution',
  unit: 'element',
  concept: 'Procedure Execution',
  order: 90,
  mount: function (ctx) {
    var stepper = typeof nnProcedureStepper !== 'undefined' ? nnProcedureStepper : null
    if (!stepper || typeof stepper.mountExecutionSheet !== 'function') {
      var doc = ctx.doc || ctx.container.ownerDocument
      var empty = doc.createElement('p')
      empty.className = 'empty-state'
      empty.textContent = 'Procedure runtime is not available.'
      ctx.container.appendChild(empty)
      return { onShow: function () {} }
    }
    return stepper.mountExecutionSheet(ctx) || { onShow: function () {} }
  },
})
