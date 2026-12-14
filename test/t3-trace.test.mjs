import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { summarizeTrace } from '../scripts/lib/t3-trace.mjs'

const line = (name, at, exit, extra = {}) =>
  JSON.stringify({
    type: 'effect-span',
    name,
    startTimeUnixNano: String(at),
    durationMs: 12,
    attributes: {},
    exit,
    ...extra,
  })

describe('summarizeTrace', () => {
  it('reads an ndjson log and keeps only emission spans, in order', () => {
    const text = [
      line('Unrelated.thing', 1000, { _tag: 'Success' }),
      line('OrchestratorMcpService.sendToThread', 2000, { _tag: 'Success' }),
      line('OrchestratorMcpService.delegateTask', 3000, {
        _tag: 'Failure',
        cause: 'OrchestratorMcpFailure: The calling provider no longer owns an active thread run.',
      }),
      'not json at all',
    ].join('\n')
    const summary = summarizeTrace(text)
    assert.equal(summary.spans.length, 2)
    assert.equal(summary.last.kind, 'caller-not-live')
  })

  it('converts nanosecond start times to ISO timestamps', () => {
    const summary = summarizeTrace(
      line('OrchestratorMcpService.sendToThread', 1797224655960115700, { _tag: 'Success' }),
    )
    assert.match(summary.spans[0].at, /^2026-12-\d\dT\d\d:\d\d:\d\d/)
  })

  it('does not treat an unreadable log as a clean channel', () => {
    const summary = summarizeTrace('')
    assert.equal(summary.spans.length, 0)
    assert.equal(summary.last.kind, 'no-emissions')
  })
})
