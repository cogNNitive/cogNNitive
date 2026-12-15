import { requestConsoleRefresh } from './console-refresh.js'
import type { RefreshOptions } from './console-refresh.js'

/**
 * Asks for the domain console to be regenerated after a runner write, WITHOUT waiting for it:
 * a whole-domain export takes minutes on a domaiNN with sources, and a run writes once per
 * step. The result carries `console_regenerating: true` (the `console_url` opens the console
 * as soon as the background worker has written it; `procedure_state` reports `console_fresh`).
 * The write already succeeded: a console that cannot even be scheduled is reported as
 * `console_warning`, never as a failure of the write. Refusals wrote nothing, so they ask for
 * nothing.
 */
export function withRunConsole<T extends { ok: boolean; run?: unknown; seq?: unknown }>(
  root: string,
  result: T,
  opts: RefreshOptions = {},
): T & { console_regenerating?: true; console_warning?: string } {
  if (!result.ok) return result
  const run = typeof result.run === 'string' ? result.run : null
  const seq = typeof result.seq === 'number' ? result.seq : 0
  if (run === null) return result
  const requested = requestConsoleRefresh(root, { run, seq }, opts)
  if (requested.regenerating) return { ...result, console_regenerating: true }
  return requested.warning ? { ...result, console_warning: requested.warning } : result
}
