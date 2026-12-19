import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ProcedureGraph, RunState } from '@cognnitive/nn-core'

/**
 * The banner an agent shows at the top of every reply while a run is active, and the console
 * link that opens the step it is on. Both are derived from the folded run, never stored.
 */

/** Statuses after which a run takes no further step: the banner shows the status alone. */
const CLOSED_STATUSES: ReadonlySet<string> = new Set(['completed', 'failed', 'cancelled'])

/**
 * The order the console's procedure spine lists the steps in: a depth-first walk from the
 * start step along `next`, then the steps the walk never reached, in document order. It is the
 * same walk as `spineOrderOf` in `render-procedure-stepper.js`, so `step n/total` matches what
 * the person reads in the console.
 */
export function spineOrder(graph: Pick<ProcedureGraph, 'steps' | 'start'>): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const walk = (slug: string | null): void => {
    if (!slug || seen.has(slug) || !graph.steps[slug]) return
    seen.add(slug)
    out.push(slug)
    for (const target of graph.steps[slug]!.next) walk(target)
  }
  walk(graph.start)
  for (const slug of Object.keys(graph.steps)) if (!seen.has(slug)) out.push(slug)
  return out
}

export interface BannerInput {
  /** The procedure's title; falls back to its id. */
  title: string
  run: string
  graph: Pick<ProcedureGraph, 'steps' | 'start'>
  state: Pick<RunState, 'status' | 'currentStep'>
  closed: boolean
}

/** The step the banner and the link point at, or null when the run is closed or between steps. */
function activeStep(input: BannerInput): string | null {
  if (input.closed || CLOSED_STATUSES.has(input.state.status)) return null
  const step = input.state.currentStep
  return step && input.graph.steps[step] ? step : null
}

/** `▶ <Procedure title> · run <run-id> · step <n>/<total> <Step name> · <status>`. */
export function runBanner(input: BannerInput): string {
  const head = `▶ ${input.title} · run ${input.run}`
  const step = activeStep(input)
  if (step === null) return `${head} · ${input.state.status}`
  const order = spineOrder(input.graph)
  return `${head} · step ${order.indexOf(step) + 1}/${order.length} ${input.graph.steps[step]!.name} · ${input.state.status}`
}

/**
 * The `navigator-run-step` deep link of `skills/nn-navigation`: the run model is the run id, and
 * the Procedure Run element is `<run>@<run>`. A closed run links to the run alone.
 */
/** The same deep link, pointed at one named step of a run (the step a called run returns to). */
export function runStepConsoleUrl(root: string, run: string, step: string): string {
  const url = pathToFileURL(join(root, 'domaiNN_console.html')).href
  const id = encodeURIComponent(run)
  return `${url}#navigator&focus=${id}&concept=Procedure%20Run&element=${id}%40${id}&step=${encodeURIComponent(step)}`
}

export function runConsoleUrl(root: string, input: BannerInput): string {
  const url = pathToFileURL(join(root, 'domaiNN_console.html')).href
  const run = encodeURIComponent(input.run)
  const step = activeStep(input)
  return (
    `${url}#navigator&focus=${run}&concept=Procedure%20Run&element=${run}%40${run}` +
    (step === null ? '' : `&step=${encodeURIComponent(step)}`)
  )
}
