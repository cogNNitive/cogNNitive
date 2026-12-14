import { regenerateConsole } from './console-regeneration.js'
import type { RegenerateOptions } from './console-regeneration.js'

/**
 * Regenerates the domain console after a runner write, so the `console_url` the result carries
 * never opens a stale state. The write already succeeded: a console that cannot be regenerated
 * is reported as `console_warning` next to the result, never as a failure of it. Refusals
 * wrote nothing, so they regenerate nothing.
 */
export async function withRunConsole<T extends { ok: boolean }>(
  root: string,
  result: T,
  opts: RegenerateOptions = {},
): Promise<T & { console_warning?: string }> {
  if (!result.ok) return result
  const outcome = await regenerateConsole(root, { scope: 'domain', open: false, ...opts })
  if (outcome.status !== 'failed') return result
  return {
    ...result,
    console_warning: `The domain console could not be regenerated (${outcome.error ?? 'unknown error'}); console_url may open a stale state. Call regenerate_console to retry once the cause is fixed.`,
  }
}
