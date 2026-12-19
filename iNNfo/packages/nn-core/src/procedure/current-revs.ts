import { isAddressError, parseAddress } from '../address/index.js'
import { elementKeyOf } from '../changelog/fold.js'
import type { ChangeLog } from '../changelog/index.js'
import { fillSlots, inputSlugOf } from './graph.js'
import type { ProcedureGraph, RunModel } from './types.js'

/**
 * Latest applied change revision for an element address (`model@element`), considering both
 * element creation and subsequent live field/body updates. Undefined when no applied change
 * records the element or when it was removed.
 */
export function elementLiveRev(log: ChangeLog, address: string): string | undefined {
  const elKey = elementKeyOf(address)
  const elOrigin = log.elementOrigin(elKey)
  if (elOrigin?.op === 'remove_element') return undefined
  const at = elKey.indexOf('@')
  if (at <= 0) return undefined
  const modelId = elKey.slice(0, at)
  let latest = elOrigin
  let latestOrder = elOrigin ? log.all.indexOf(elOrigin) : -1
  for (const unit of log.units(modelId)) {
    if (elementKeyOf(unit.key) !== elKey) continue
    const idx = log.all.indexOf(unit.origin)
    if (latest === undefined || idx > latestOrder) {
      latestOrder = idx
      latest = unit.origin
    }
  }
  return latest ? `${latest.changeset}#${latest.id}` : undefined
}

/** What a reader with a disk supplies so the revision of an external input can be read. */
export interface InputRevSources {
  /** Live revision of an element address (`model@element`), see {@link elementLiveRev}. */
  element(address: string): string | undefined
  /** sha256 of a domain-relative file (forward slashes), or undefined when it is not a safe regular file. */
  file(relativePath: string): string | undefined
}

/**
 * The live revision of an external input: an element address (`model@element`) -> its latest
 * applied change ref; a domain-relative file -> its sha256. Undefined when the value is
 * neither (an opaque scalar, a directory, an unrecorded fixture element). The one rule
 * `procedure_state` and the console export both apply.
 */
export function externalInputRevOf(value: string, sources: InputRevSources): string | undefined {
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  const parsed = parseAddress(trimmed)
  if (!isAddressError(parsed) && parsed.kind === 'unit' && parsed.model !== null) {
    return sources.element(trimmed)
  }
  return sources.file(trimmed.replace(/\\/g, '/'))
}

/**
 * The current revision of every external input a run recorded or its procedure declares, keyed
 * by input slug: what `foldRun` compares the recorded revision against to find a stale input.
 * Pass the same `revOf` (usually {@link externalInputRevOf} over the reader's sources) to every
 * reader of a run, so the runner and the console agree on `staleInputs`.
 */
export function currentInputRevsOf(
  graph: Pick<ProcedureGraph, 'inputs'>,
  run: { id: string; params: Record<string, unknown> } & Pick<RunModel, 'inputs'>,
  revOf: (value: string) => string | undefined,
): Record<string, string> {
  const currentRevs: Record<string, string> = {}
  const slots = Object.fromEntries(
    Object.entries({ ...run.params, run: run.id }).map(([k, v]) => [k, String(v)]),
  )
  for (const [slug, row] of Object.entries(run.inputs)) {
    if (row.value === undefined) continue
    const rev = revOf(row.value)
    if (rev !== undefined) currentRevs[slug] = rev
  }
  for (const rawRef of graph.inputs.artifacts) {
    const slug = inputSlugOf(rawRef)
    if (currentRevs[slug] !== undefined) continue
    const rev = revOf(fillSlots(rawRef, slots))
    if (rev !== undefined) currentRevs[slug] = rev
  }
  return currentRevs
}
