/**
 * Attribution for T3 Code orchestrator-MCP refusals.
 *
 * The T3 server refuses `t3_thread_send`, `delegate_task`, `create_threads` and
 * `settle` unless the calling thread has a live run of its own right now
 * (`OrchestratorMcpService.assertLiveCaller`). A refusal means ONE of several
 * things, and they need different responses:
 *
 *   caller-not-live       the caller finished its turn; a new message from the
 *                         maintainer opens a run and restores the channel;
 *   recovered             a refusal happened earlier and later sends succeeded;
 *                         the news is the dropped message, not an outage;
 *   blocked-by-question   the refusal names a pending question, which is a user
 *                         decision, never a channel failure;
 *   other                 a refusal this module does not classify.
 *
 * Keep this pure so the reading is testable and nobody re-invents it from the
 * transcript of the last session. Measured 2026-12-13: the orchestrator blamed
 * `currentThreadId`, which is not what the server checks.
 */

export const REFUSAL_CODES = [
  'parent_not_active',
  'thread_not_sendable',
  'orchestration_error',
  'thread_not_found',
  'run_not_found',
  'capability_denied',
]

const CALLER_NOT_LIVE = 'The calling provider no longer owns an active thread run'
const BLOCKED_BY_QUESTION = /waiting on a question|OrchestratorSteerBlockedByQuestionError/

/** @typedef {{ type?: string, name?: string, startTimeUnixNano?: string, durationMs?: number, attributes?: Record<string, unknown>, exit?: { _tag?: string, cause?: unknown } }} TraceSpan */

/** @param {TraceSpan} span */
export function isFailure(span) {
  return span?.type === 'effect-span' && span?.exit?._tag === 'Failure'
}

/** @param {TraceSpan} span @returns {string} */
export function failureCause(span) {
  const cause = span?.exit?.cause
  return typeof cause === 'string' ? cause : String(cause ?? '')
}

/** @param {TraceSpan} span */
export function isEmissionSpan(span) {
  return isFailure(span) || span?.exit?._tag === 'Success'
}

/**
 * Counts how a run of emission spans ends, and classifies the last refusal when
 * the run ends refused.
 * @param {TraceSpan[]} spans in the order the log holds them
 */
export function attributeRefusals(spans) {
  const ordered = Array.isArray(spans) ? spans : []
  const failures = ordered.filter(isFailure)
  const last = ordered.at(-1)
  const base = { spans: ordered, failures: failures.length }

  if (ordered.length === 0) {
    return {
      ...base,
      kind: 'no-emissions',
      summary: 'No orchestrator emission was attempted here, so this log cannot clear the channel.',
    }
  }

  if (failures.length === 0) {
    return {
      ...base,
      kind: 'clean',
      summary: `All ${ordered.length} emissions succeeded; this caller did hold a live run at each send.`,
    }
  }

  const lastCause = failureCause(ordered.find((span) => span === last) ?? failures.at(-1))
  if (
    BLOCKED_BY_QUESTION.test(lastCause) ||
    BLOCKED_BY_QUESTION.test(failureCause(failures.at(-1)))
  ) {
    return {
      ...base,
      kind: 'blocked-by-question',
      summary:
        'The thread is waiting on a question, so a message cannot reach it. Read the question and answer it; this is not a channel failure.',
    }
  }

  if (!isFailure(last)) {
    return {
      ...base,
      kind: 'recovered',
      summary: `${failures.length} emission(s) were refused earlier and the last one succeeded. The channel is open now; the news is the dropped message, not an outage.`,
    }
  }

  if (lastCause.includes(CALLER_NOT_LIVE)) {
    return {
      ...base,
      kind: 'caller-not-live',
      summary:
        'This caller had no live run of its own, so the server refused it for callers with none. Nothing about the target thread is wrong. Open a run in this thread (a message from the maintainer does it) or write the order to the ledger and let the worker read it.',
    }
  }

  return {
    ...base,
    kind: 'other',
    summary:
      'The last emission was refused for a reason this module does not classify; read the cause line.',
  }
}
