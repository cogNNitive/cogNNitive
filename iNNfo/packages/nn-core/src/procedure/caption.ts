import Mustache from 'mustache'
import type { ArtifactState, ProcedureGraph, RunModel } from './types.js'

/**
 * Derived captions for runs and their artifacts (read side only).
 *
 * A Procedure or Artifact element may declare a `caption::` Mustache template (the same engine
 * as template rendering). The fold renders it over the run context every time it reads a run —
 * nothing is frozen into the run header and no stored row changes, so a caption follows the
 * params, caller and status the run holds *now*. Without a template the caption is the
 * procedure's `short_name` (or the artifact's name); a malformed template falls back the same
 * way instead of breaking a read.
 */

export interface CaptionOptions {
  /** The run's id, exposed as `{{run}}` / `{{run_id}}`. */
  runId?: string
  /** The step the walk is on, exposed as `{{step}}` (the producing step for an artifact). */
  step?: string | null
  /** The folded status, exposed as `{{status}}`; defaults to the stored header status. */
  status?: string
}

const oneLine = (value: string): string => value.replace(/\s+/g, ' ').trim()

/** Renders one caption template over `context`; an absent, empty or malformed template gives `fallback`. */
export function deriveCaption(
  template: string | undefined,
  fallback: string,
  context: Record<string, unknown>,
): string {
  const safeFallback = oneLine(fallback)
  if (template === undefined || template.trim() === '') return safeFallback
  try {
    const rendered = oneLine(
      Mustache.render(template, context, undefined, {
        escape: (value: string) => value,
      }),
    )
    return rendered === '' ? safeFallback : rendered
  } catch {
    return safeFallback
  }
}

/**
 * The run context a caption template reads: the run's slot values (`params`, also spread at the
 * top level and aliased as `slots`) under the reserved keys, which always win over a param of
 * the same name. `caller` is the stored `<run>@<step>` address, also split as `caller_run` /
 * `caller_step`.
 */
export function runCaptionContext(
  graph: ProcedureGraph,
  run: RunModel,
  opts: CaptionOptions = {},
): Record<string, unknown> {
  const at = run.caller?.lastIndexOf('@') ?? -1
  return {
    ...run.params,
    run: opts.runId ?? '',
    run_id: opts.runId ?? '',
    procedure: graph.procedure?.slug ?? run.procedure,
    short_name: graph.procedure?.shortName ?? '',
    name: graph.procedure?.name ?? '',
    caller: run.caller ?? '',
    caller_run: at > 0 ? run.caller!.slice(0, at) : (run.caller ?? ''),
    caller_step: at >= 0 ? run.caller!.slice(at + 1) : '',
    step: opts.step ?? '',
    status: opts.status ?? run.state,
    def_rev: run.defRev ?? '',
    params: run.params,
    slots: run.params,
  }
}

/** The readable label of one run: its procedure's caption template, else the procedure's `short_name`. */
export function deriveRunCaption(
  graph: ProcedureGraph,
  run: RunModel,
  opts: CaptionOptions = {},
): string {
  const fallback = graph.procedure?.shortName ?? graph.procedure?.name ?? run.procedure
  return deriveCaption(graph.procedure?.caption, fallback, runCaptionContext(graph, run, opts))
}

/** The readable label of one artifact of a run: its caption template, else its name. */
export function deriveArtifactCaption(
  graph: ProcedureGraph,
  run: RunModel,
  slug: string,
  state: ArtifactState,
  opts: CaptionOptions = {},
): string {
  const def = graph.artifacts[slug]
  return deriveCaption(def?.caption, def?.name ?? slug, {
    ...runCaptionContext(graph, run, opts),
    artifact: slug,
    artifact_name: def?.name ?? slug,
    kind: def?.kind ?? state.status,
    value: state.value ?? '',
    rev: state.rev ?? '',
    step: state.step ?? '',
  })
}
