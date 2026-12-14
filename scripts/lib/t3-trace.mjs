/**
 * Reads a T3 Code server trace log (`~/.t3/userdata/logs/server.trace.ndjson*`) and
 * reports what the emission spans say, using the attribution in `t3-emission.mjs`.
 *
 * The server writes these spans but never logs the refusal itself, so the only
 * durable evidence of a `parent_not_active` is the span's exit cause. Reading them
 * is how "the channel broke" becomes "the caller had no live run at 19:22".
 */

import { attributeRefusals } from './t3-emission.mjs'

const EMISSION =
  /^(OrchestratorMcpService\.(sendToThread|delegateTask|createThreads|waitForThread)|mcp\.tool\.(t3_thread_send|delegate_task))$/

/**
 * @param {string} text one or more ndjson lines
 */
export function summarizeTrace(text) {
  const spans = []
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim()
    if (line.length === 0) continue
    let span
    try {
      span = JSON.parse(line)
    } catch {
      continue
    }
    if (!EMISSION.test(String(span?.name ?? ''))) continue
    const nanos = Number(span.startTimeUnixNano)
    // Keep the raw exit so attributeRefusals reads the same `_tag`/`cause` shape as the log.
    spans.push({
      type: 'effect-span',
      name: span.name,
      at: Number.isFinite(nanos) ? new Date(nanos / 1e6).toISOString() : null,
      startTimeUnixNano: span.startTimeUnixNano,
      exit: span.exit ?? { _tag: undefined },
    })
  }
  return { spans, last: attributeRefusals(spans) }
}
