import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { attributeRefusals, REFUSAL_CODES } from '../scripts/lib/t3-emission.mjs'

const span = (over) => ({
  type: 'effect-span',
  name: 'OrchestratorMcpService.sendToThread',
  startTimeUnixNano: '1797224655960115700',
  durationMs: 37.6,
  attributes: { 'orchestration_v2.thread_id': 'caller-thread' },
  exit: { _tag: 'Success' },
  ...over,
})

const refusal = (code, message) =>
  span({ exit: { _tag: 'Failure', cause: `OrchestratorMcpFailure: ${message}` } })

const questionBlock = () =>
  span({
    exit: {
      _tag: 'Failure',
      cause: 'OrchestratorMcpFailure: Nothing was sent: thread x is waiting on a question.',
    },
  })

describe('attributeRefusals', () => {
  it('says the caller had no live run when the only failure is parent_not_active', () => {
    const verdict = attributeRefusals([
      refusal('parent_not_active', 'The calling provider no longer owns an active thread run.'),
    ])
    assert.equal(verdict.kind, 'caller-not-live')
    assert.match(verdict.summary, /no live run/)
  })

  it('reports a question, not a channel failure, when the refusal names a pending question', () => {
    const verdict = attributeRefusals([questionBlock()])
    assert.equal(verdict.kind, 'blocked-by-question')
  })

  it('does not call a clean log a clean channel when nothing was sent', () => {
    const verdict = attributeRefusals([])
    assert.equal(verdict.kind, 'no-emissions')
  })

  it('treats an older refusal as a dropped message, not as a channel outage', () => {
    const verdict = attributeRefusals([
      refusal('parent_not_active', 'The calling provider no longer owns an active thread run.'),
      span({ exit: { _tag: 'Success' } }),
    ])
    assert.equal(verdict.kind, 'recovered')
    assert.equal(verdict.summary.includes('dropped'), true)
  })

  it('names every refusal shape it knows', () => {
    for (const code of [
      'parent_not_active',
      'thread_not_sendable',
      'orchestration_error',
      'thread_not_found',
    ]) {
      assert.equal(REFUSAL_CODES.includes(code), true, code)
    }
  })

  it('keeps the whole log in the verdict so a reader can cite the evidence', () => {
    const verdict = attributeRefusals([refusal('parent_not_active', 'x'), span({})])
    assert.equal(verdict.spans.length, 2)
  })
})
