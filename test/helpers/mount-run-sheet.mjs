/**
 * Mounts the sheet the console draws for a run, from a payload of procedure graphs: the run
 * sheet of the first run of the first procedure (or of `runId`).
 */
export function mountRunSheet(stepper, container, payload, ctx = {}, runId) {
  const entry = payload.model.procedureGraphs[0]
  const run = entry.runs.find((r) => !runId || r.id === runId)
  return stepper.mountRunSheet({
    doc: container.ownerDocument,
    container,
    payload,
    unitData: { name: run.id, fields: {} },
    viewData: { entry, run },
    store: ctx.store,
  })
}
