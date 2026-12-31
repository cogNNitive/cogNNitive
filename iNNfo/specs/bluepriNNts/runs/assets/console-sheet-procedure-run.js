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
    var stepper = typeof nnProcedureStepper !== 'undefined' ? nnProcedureStepper : null
    if (!stepper || typeof stepper.mountRunSheet !== 'function') {
      ctx.container.appendChild(ctx.ui.EmptyState({ message: 'Procedure runtime is not available.' }, { doc: ctx.container.ownerDocument }))
      return { onShow: function () {} }
    }
    var handle = stepper.mountRunSheet(ctx) || { onShow: function () {} }
    var actor = stepper.runActorNode(ctx)
    if (actor) ctx.container.appendChild(actor)
    return handle
  },
})
