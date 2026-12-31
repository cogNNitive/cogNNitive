/* procedures/assets/console-sheet-step.js — the Step sheet of a Step element
   (bluepriNNt convention: flat under assets/, prefix console-sheet-). Every card that
   opens a step, in the Procedure view or anywhere else, shows it through this sheet:
   nnProcedureStepper.mountStepSheet draws what the step defines, from the element and,
   when the export carries it, its procedure graph. */
registerSheet({
  title: 'Step',
  unit: 'element',
  concept: 'Step',
  order: 10,
  mount: function (ctx) {
    var stepper = typeof nnProcedureStepper !== 'undefined' ? nnProcedureStepper : null
    if (!stepper || typeof stepper.mountStepSheet !== 'function') {
      ctx.container.appendChild(ctx.ui.EmptyState({ message: 'Procedure runtime is not available.' }, { doc: ctx.container.ownerDocument }))
      return {}
    }
    return stepper.mountStepSheet(ctx) || {}
  },
})
